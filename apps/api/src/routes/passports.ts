import { Router } from 'express';
import mongoose from 'mongoose';
import { createHash, randomBytes } from 'node:crypto';
import { z } from 'zod';
import { asyncHandler, HttpError } from '../lib/http.js';
import { authenticate } from '../middleware/authenticate.js';
import { requireOrganizationMembership, requireOrganizationPermission } from '../middleware/organizationAccess.js';
import { Product } from '../models/Product.js';
import { Component } from '../models/Component.js';
import { Material } from '../models/Material.js';
import { Supplier } from '../models/Supplier.js';
import { Facility } from '../models/Facility.js';
import { ProductLifecycleEvent } from '../models/ProductLifecycleEvent.js';
import { DigitalProductPassport } from '../models/DigitalProductPassport.js';

const objectId = z.string().refine(mongoose.isValidObjectId, 'A valid product ID is required.');
export const publishPassportInput = z.object({ productId: objectId }).strict();
const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');
const router = Router({ mergeParams: true });

const context = (req: Express.Request) => {
  const organizationId = req.organizationContext?.organizationId;
  const userId = req.auth?.userId;
  if (!organizationId || !userId) throw new HttpError(401, 'ORGANIZATION_CONTEXT_REQUIRED', 'An authenticated organization context is required.');
  return { organizationId: new mongoose.Types.ObjectId(organizationId), userId: new mongoose.Types.ObjectId(userId) };
};

router.use(authenticate, requireOrganizationMembership);

router.get('/', requireOrganizationPermission('product:read'), asyncHandler(async (req, res) => {
  const { organizationId } = context(req);
  const items = await DigitalProductPassport.find({ organizationId }).select('-tokenHash -snapshot').sort({ issuedAt: -1 }).limit(100).lean();
  res.json({ items });
}));

router.post('/publish', requireOrganizationPermission('product:write'), asyncHandler(async (req, res) => {
  const input = publishPassportInput.parse(req.body);
  const { organizationId, userId } = context(req);
  const product = await Product.findOne({ _id: input.productId, organizationId, lifecycleStatus: { $ne: 'discontinued' } }).lean();
  if (!product) throw new HttpError(404, 'PRODUCT_NOT_FOUND', 'An active product in this organization was not found.');

  const componentIds = product.components.map((item) => item.componentId);
  const [components, suppliers, events] = await Promise.all([
    Component.find({ _id: { $in: componentIds }, organizationId }).lean(),
    Supplier.find({ _id: { $in: product.supplierIds }, organizationId }).select('supplierCode name category status').lean(),
    ProductLifecycleEvent.find({ organizationId, productId: product._id }).sort({ occurredAt: 1, _id: 1 }).lean(),
  ]);
  const materialIds = components.map((item) => item.materialId);
  const materials = await Material.find({ _id: { $in: materialIds }, organizationId }).select('materialCode name category grade unitOfMeasure recycledContentPercent renewableContentPercent regulatoryReferences').lean();
  const facilities = await Facility.find({ _id: { $in: events.map((event) => event.facilityId).filter(Boolean) }, organizationId }).select('facilityCode name facilityType country').lean();

  const materialById = new Map(materials.map((item) => [String(item._id), item]));
  const componentById = new Map(components.map((item) => [String(item._id), item]));
  const facilityById = new Map(facilities.map((item) => [String(item._id), item]));
  const snapshot = {
    schemaVersion: 1,
    product: { sku: product.sku, name: product.name, description: product.description ?? null, productType: product.productType, brand: product.brand ?? null, modelNumber: product.modelNumber ?? null, catalogRevision: product.version },
    billOfMaterials: product.components.map((line) => {
      const component = componentById.get(String(line.componentId));
      const material = component ? materialById.get(String(component.materialId)) : undefined;
      return {
        componentCode: component?.componentCode ?? 'UNAVAILABLE',
        componentName: component?.name ?? 'Unavailable component',
        quantity: line.quantity,
        unitOfMeasure: line.unitOfMeasure,
        material: material ? { code: material.materialCode, name: material.name, category: material.category, grade: material.grade ?? null, unitOfMeasure: material.unitOfMeasure, recycledContentPercent: material.recycledContentPercent, renewableContentPercent: material.renewableContentPercent, references: material.regulatoryReferences } : null,
      };
    }),
    suppliers: suppliers.map((supplier) => ({ code: supplier.supplierCode, name: supplier.name, category: supplier.category, status: supplier.status })),
    lifecycle: events.map((event) => ({
      eventType: event.eventType, phaseBefore: event.phaseBefore, phaseAfter: event.phaseAfter,
      occurredAt: event.occurredAt, batchCode: event.batchCode ?? null, reference: event.reference ?? null,
      facility: event.facilityId ? (() => { const facility = facilityById.get(String(event.facilityId)); return facility ? { code: facility.facilityCode, name: facility.name, facilityType: facility.facilityType, country: facility.country } : null; })() : null,
    })),
    issuedAt: new Date().toISOString(),
    disclosure: 'This passport is an organization-issued snapshot of supplied records. References and sustainability attributes are not independently certified or externally verified.',
  };

  const latest = await DigitalProductPassport.findOne({ organizationId, productId: product._id }).sort({ version: -1 }).select('version').lean();
  const version = (latest?.version ?? 0) + 1;
  const publicToken = randomBytes(32).toString('base64url');
  const passport = await DigitalProductPassport.create({
    organizationId, productId: product._id, version, status: 'published',
    tokenHash: hashToken(publicToken), snapshot, issuedBy: userId, issuedAt: new Date(),
  });
  res.status(201).json({
    passport: { id: passport.id, productId: String(product._id), version, status: passport.status, issuedAt: passport.issuedAt },
    publicToken,
  });
}));

router.post('/:passportId/revoke', requireOrganizationPermission('product:write'), asyncHandler(async (req, res) => {
  const passportId = Array.isArray(req.params.passportId) ? req.params.passportId[0] : req.params.passportId;
  if (!passportId || !mongoose.isValidObjectId(passportId)) throw new HttpError(400, 'INVALID_PASSPORT_ID', 'A valid passport ID is required.');
  const { organizationId, userId } = context(req);
  const passport = await DigitalProductPassport.findOneAndUpdate(
    { _id: passportId, organizationId, status: 'published' },
    { $set: { status: 'revoked', revokedAt: new Date(), revokedBy: userId } },
    { new: true },
  ).select('-tokenHash -snapshot').lean();
  if (!passport) throw new HttpError(404, 'PUBLISHED_PASSPORT_NOT_FOUND', 'A published passport was not found.');
  res.json({ passport });
}));

export { router as passportRouter };

export const publicPassportRouter = Router();
publicPassportRouter.get('/:token', asyncHandler(async (req, res) => {
  const token = Array.isArray(req.params.token) ? req.params.token[0] : req.params.token;
  if (!token || !/^[A-Za-z0-9_-]{40,60}$/.test(token)) throw new HttpError(404, 'PASSPORT_NOT_FOUND', 'This passport is unavailable.');
  const passport = await DigitalProductPassport.findOne({ tokenHash: hashToken(token), status: 'published' }).select('snapshot version issuedAt').lean();
  if (!passport) throw new HttpError(404, 'PASSPORT_NOT_FOUND', 'This passport is unavailable or has been revoked.');
  res.setHeader('Cache-Control', 'no-store');
  res.json({ version: passport.version, issuedAt: passport.issuedAt, passport: passport.snapshot });
}));
