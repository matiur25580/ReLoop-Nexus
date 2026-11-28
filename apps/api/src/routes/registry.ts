import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { asyncHandler, HttpError } from '../lib/http.js';
import { authenticate } from '../middleware/authenticate.js';
import { requireOrganizationMembership, requireOrganizationPermission } from '../middleware/organizationAccess.js';
import { Supplier } from '../models/Supplier.js';
import { Facility } from '../models/Facility.js';
import { RegistryAuditEvent } from '../models/RegistryAuditEvent.js';

export const supplierInput = z.object({
  supplierCode: z.string().trim().min(2).max(40).regex(/^[a-zA-Z0-9_-]+$/),
  name: z.string().trim().min(2).max(160),
  legalName: z.string().trim().max(180).optional(),
  category: z.enum(['manufacturer', 'distributor', 'raw-material-provider', 'service-provider', 'recycler', 'other']),
  status: z.enum(['active', 'under-review', 'inactive', 'suspended']).optional(),
  email: z.email().optional(),
  phone: z.string().trim().max(40).optional(),
  website: z.url().optional(),
  country: z.string().trim().length(2).optional(),
  address: z.string().trim().max(500).optional(),
  notes: z.string().trim().max(2000).optional(),
}).strict();
const facilityInputBase = z.object({
  supplierId: z.string().refine(mongoose.isValidObjectId).optional(),
  facilityCode: z.string().trim().min(2).max(40).regex(/^[a-zA-Z0-9_-]+$/),
  name: z.string().trim().min(2).max(160),
  facilityType: z.enum(['manufacturing', 'warehouse', 'distribution', 'recycling', 'repair', 'office', 'other']),
  status: z.enum(['active', 'under-review', 'inactive', 'suspended']).optional(),
  country: z.string().trim().length(2),
  region: z.string().trim().max(120).optional(),
  city: z.string().trim().max(120).optional(),
  address: z.string().trim().max(500).optional(),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  notes: z.string().trim().max(2000).optional(),
}).strict();
export const facilityInput = facilityInputBase.refine((v) => (v.latitude === undefined) === (v.longitude === undefined), { message: 'Latitude and longitude must be provided together.' });
const updateSupplierInput = supplierInput.partial().omit({ supplierCode: true });
const updateFacilityInput = facilityInputBase.partial().omit({ facilityCode: true }).refine((v) => (v.latitude === undefined) === (v.longitude === undefined), { message: 'Latitude and longitude must be provided together.' });
const querySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(100).optional(),
  status: z.enum(['active', 'under-review', 'inactive', 'suspended']).optional(),
  category: z.string().max(40).optional(),
  sort: z.enum(['createdAt', 'name', 'updatedAt']).default('createdAt'),
  order: z.enum(['asc', 'desc']).default('desc'),
});

const escapeRegex = (value: string) => [...value].map((char) => '.*+?^${}()|[]\\'.includes(char) ? '\\' + char : char).join('');
const scope = (req: Express.Request) => {
  const organizationId = req.organizationContext?.organizationId;
  const userId = req.auth?.userId;
  if (!organizationId || !userId) throw new HttpError(401, 'ORGANIZATION_CONTEXT_REQUIRED', 'An authenticated organization context is required.');
  return { organizationId: new mongoose.Types.ObjectId(organizationId), userId: new mongoose.Types.ObjectId(userId) };
};
const actor = (req: Express.Request) => scope(req);
const registryRouter = Router({ mergeParams: true });
registryRouter.use(authenticate, requireOrganizationMembership);

registryRouter.get('/suppliers', requireOrganizationPermission('supplier:read'), asyncHandler(async (req, res) => {
  const q = querySchema.parse(req.query);
  const { organizationId } = scope(req);
  const filter: Record<string, unknown> = { organizationId };
  if (q.status) filter.status = q.status;
  if (q.category) filter.category = q.category;
  if (q.search) filter.$or = ['name', 'supplierCode', 'legalName'].map((field) => ({ [field]: { $regex: escapeRegex(q.search!), $options: 'i' } }));
  const [items, total] = await Promise.all([
    Supplier.find(filter).sort({ [q.sort]: q.order === 'asc' ? 1 : -1, _id: 1 }).skip((q.page - 1) * q.limit).limit(q.limit).lean(),
    Supplier.countDocuments(filter),
  ]);
  res.json({ items, pagination: { page: q.page, limit: q.limit, total, pages: Math.ceil(total / q.limit) } });
}));

registryRouter.post('/suppliers', requireOrganizationPermission('supplier:write'), asyncHandler(async (req, res) => {
  const input = supplierInput.parse(req.body);
  const { organizationId, userId } = actor(req);
  const supplier = await Supplier.create({ ...input, organizationId, createdBy: userId, updatedBy: userId });
  await RegistryAuditEvent.create({ organizationId, actorUserId: userId, entityType: 'supplier', entityId: supplier._id, action: 'created', changedFields: Object.keys(input) });
  res.status(201).json({ supplier });
}));

registryRouter.get('/suppliers/:supplierId', requireOrganizationPermission('supplier:read'), asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.supplierId)) throw new HttpError(400, 'INVALID_SUPPLIER_ID', 'A valid supplier ID is required.');
  const { organizationId } = scope(req);
  const supplier = await Supplier.findOne({ _id: req.params.supplierId, organizationId }).lean();
  if (!supplier) throw new HttpError(404, 'SUPPLIER_NOT_FOUND', 'The supplier was not found.');
  res.json({ supplier });
}));

registryRouter.patch('/suppliers/:supplierId', requireOrganizationPermission('supplier:write'), asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.supplierId)) throw new HttpError(400, 'INVALID_SUPPLIER_ID', 'A valid supplier ID is required.');
  const input = updateSupplierInput.parse(req.body);
  if (!Object.keys(input).length) throw new HttpError(400, 'EMPTY_UPDATE', 'At least one mutable field is required.');
  const { organizationId, userId } = actor(req);
  const supplier = await Supplier.findOneAndUpdate({ _id: req.params.supplierId, organizationId }, { $set: { ...input, updatedBy: userId } }, { new: true, runValidators: true, strict: 'throw' });
  if (!supplier) throw new HttpError(404, 'SUPPLIER_NOT_FOUND', 'The supplier was not found.');
  await RegistryAuditEvent.create({ organizationId, actorUserId: userId, entityType: 'supplier', entityId: supplier._id, action: 'updated', changedFields: Object.keys(input) });
  res.json({ supplier });
}));

registryRouter.delete('/suppliers/:supplierId', requireOrganizationPermission('supplier:write'), asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.supplierId)) throw new HttpError(400, 'INVALID_SUPPLIER_ID', 'A valid supplier ID is required.');
  const { organizationId, userId } = actor(req);
  const supplier = await Supplier.findOneAndUpdate({ _id: req.params.supplierId, organizationId }, { $set: { status: 'inactive', updatedBy: userId } }, { new: true });
  if (!supplier) throw new HttpError(404, 'SUPPLIER_NOT_FOUND', 'The supplier was not found.');
  await RegistryAuditEvent.create({ organizationId, actorUserId: userId, entityType: 'supplier', entityId: supplier._id, action: 'archived', changedFields: ['status'] });
  res.status(204).end();
}));

registryRouter.get('/facilities', requireOrganizationPermission('facility:read'), asyncHandler(async (req, res) => {
  const q = querySchema.parse(req.query);
  const { organizationId } = scope(req);
  const filter: Record<string, unknown> = { organizationId };
  if (q.status) filter.status = q.status;
  if (q.category) filter.facilityType = q.category;
  if (q.search) filter.$or = ['name', 'facilityCode', 'city', 'region'].map((field) => ({ [field]: { $regex: escapeRegex(q.search!), $options: 'i' } }));
  const [items, total] = await Promise.all([
    Facility.find(filter).sort({ [q.sort]: q.order === 'asc' ? 1 : -1, _id: 1 }).skip((q.page - 1) * q.limit).limit(q.limit).populate('supplierId', 'name supplierCode').lean(),
    Facility.countDocuments(filter),
  ]);
  res.json({ items, pagination: { page: q.page, limit: q.limit, total, pages: Math.ceil(total / q.limit) } });
}));

registryRouter.post('/facilities', requireOrganizationPermission('facility:write'), asyncHandler(async (req, res) => {
  const input = facilityInput.parse(req.body);
  const { organizationId, userId } = actor(req);
  if (input.supplierId && !await Supplier.exists({ _id: input.supplierId, organizationId })) throw new HttpError(400, 'INVALID_SUPPLIER_REFERENCE', 'The supplier must belong to the active organization.');
  const facility = await Facility.create({ ...input, supplierId: input.supplierId ?? null, organizationId, createdBy: userId, updatedBy: userId });
  await RegistryAuditEvent.create({ organizationId, actorUserId: userId, entityType: 'facility', entityId: facility._id, action: 'created', changedFields: Object.keys(input) });
  res.status(201).json({ facility });
}));

registryRouter.get('/facilities/:facilityId', requireOrganizationPermission('facility:read'), asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.facilityId)) throw new HttpError(400, 'INVALID_FACILITY_ID', 'A valid facility ID is required.');
  const { organizationId } = scope(req);
  const facility = await Facility.findOne({ _id: req.params.facilityId, organizationId }).populate('supplierId', 'name supplierCode').lean();
  if (!facility) throw new HttpError(404, 'FACILITY_NOT_FOUND', 'The facility was not found.');
  res.json({ facility });
}));

registryRouter.patch('/facilities/:facilityId', requireOrganizationPermission('facility:write'), asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.facilityId)) throw new HttpError(400, 'INVALID_FACILITY_ID', 'A valid facility ID is required.');
  const input = updateFacilityInput.parse(req.body);
  if (!Object.keys(input).length) throw new HttpError(400, 'EMPTY_UPDATE', 'At least one mutable field is required.');
  const { organizationId, userId } = actor(req);
  if (input.supplierId && !await Supplier.exists({ _id: input.supplierId, organizationId })) throw new HttpError(400, 'INVALID_SUPPLIER_REFERENCE', 'The supplier must belong to the active organization.');
  const facility = await Facility.findOneAndUpdate({ _id: req.params.facilityId, organizationId }, { $set: { ...input, updatedBy: userId } }, { new: true, runValidators: true, strict: 'throw' });
  if (!facility) throw new HttpError(404, 'FACILITY_NOT_FOUND', 'The facility was not found.');
  await RegistryAuditEvent.create({ organizationId, actorUserId: userId, entityType: 'facility', entityId: facility._id, action: 'updated', changedFields: Object.keys(input) });
  res.json({ facility });
}));

registryRouter.delete('/facilities/:facilityId', requireOrganizationPermission('facility:write'), asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.facilityId)) throw new HttpError(400, 'INVALID_FACILITY_ID', 'A valid facility ID is required.');
  const { organizationId, userId } = actor(req);
  const facility = await Facility.findOneAndUpdate({ _id: req.params.facilityId, organizationId }, { $set: { status: 'inactive', updatedBy: userId } }, { new: true });
  if (!facility) throw new HttpError(404, 'FACILITY_NOT_FOUND', 'The facility was not found.');
  await RegistryAuditEvent.create({ organizationId, actorUserId: userId, entityType: 'facility', entityId: facility._id, action: 'archived', changedFields: ['status'] });
  res.status(204).end();
}));

export { registryRouter };
