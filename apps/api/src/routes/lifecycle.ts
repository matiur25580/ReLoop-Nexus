import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { asyncHandler, HttpError } from '../lib/http.js';
import { authenticate } from '../middleware/authenticate.js';
import { requireOrganizationMembership, requireOrganizationPermission } from '../middleware/organizationAccess.js';
import { Product } from '../models/Product.js';
import { Component } from '../models/Component.js';
import { Facility } from '../models/Facility.js';
import { Supplier } from '../models/Supplier.js';
import { ProductLifecycleEvent } from '../models/ProductLifecycleEvent.js';

const objectId = z.string().refine(mongoose.isValidObjectId, 'A valid object ID is required.');
const eventTypes = ['manufactured','assembled','quality-approved','dispatched','received','repair-opened','repair-completed','refurbished','retired','recycled','custody-transferred'] as const;
const phases = ['untracked','manufactured','assembled','quality-approved','in-transit','in-use','under-repair','refurbished','retired','recycled'] as const;
type Phase = typeof phases[number];
export const resolveNextPhase: Record<typeof eventTypes[number], (current: Phase) => Phase | null> = {
  manufactured: (p) => p === 'untracked' ? 'manufactured' : null,
  assembled: (p) => p === 'manufactured' ? 'assembled' : null,
  'quality-approved': (p) => p === 'assembled' ? 'quality-approved' : null,
  dispatched: (p) => p === 'quality-approved' ? 'in-transit' : null,
  received: (p) => p === 'in-transit' ? 'in-use' : null,
  'repair-opened': (p) => p === 'in-use' || p === 'refurbished' ? 'under-repair' : null,
  'repair-completed': (p) => p === 'under-repair' ? 'in-use' : null,
  refurbished: (p) => p === 'in-use' ? 'refurbished' : null,
  retired: (p) => p === 'in-use' || p === 'refurbished' ? 'retired' : null,
  recycled: (p) => p === 'retired' || p === 'refurbished' ? 'recycled' : null,
  'custody-transferred': (p) => p !== 'untracked' && p !== 'retired' && p !== 'recycled' ? p : null,
};

export const lifecycleEventInput = z.object({
  eventType: z.enum(eventTypes),
  occurredAt: z.iso.datetime().optional(),
  componentIds: z.array(objectId).max(250).optional(),
  facilityId: objectId.optional(),
  supplierId: objectId.optional(),
  batchCode: z.string().trim().min(1).max(80).optional(),
  reference: z.string().trim().min(1).max(120).optional(),
  fromCustodian: z.string().trim().min(1).max(160).optional(),
  toCustodian: z.string().trim().min(1).max(160).optional(),
  notes: z.string().trim().max(2000).optional(),
}).strict().superRefine((value, ctx) => {
  if (value.eventType === 'custody-transferred' && !value.toCustodian) {
    ctx.addIssue({ code: 'custom', path: ['toCustodian'], message: 'A destination custodian is required for a custody transfer.' });
  }
  if (value.eventType === 'assembled' && (!value.componentIds || value.componentIds.length === 0)) {
    ctx.addIssue({ code: 'custom', path: ['componentIds'], message: 'Assembly events must identify at least one component.' });
  }
});

const listQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  eventType: z.enum(eventTypes).optional(),
  productId: objectId.optional(),
  sort: z.enum(['occurredAt','createdAt']).default('occurredAt'),
  order: z.enum(['asc','desc']).default('desc'),
});

const router = Router({ mergeParams: true });
router.use(authenticate, requireOrganizationMembership);

const organizationScope = (req: Express.Request) => {
  const organizationId = req.organizationContext?.organizationId;
  const userId = req.auth?.userId;
  if (!organizationId || !userId) throw new HttpError(401, 'ORGANIZATION_CONTEXT_REQUIRED', 'An authenticated organization context is required.');
  return { organizationId: new mongoose.Types.ObjectId(organizationId), userId: new mongoose.Types.ObjectId(userId) };
};

router.get('/events', requireOrganizationPermission('product:read'), asyncHandler(async (req, res) => {
  const query = listQuery.parse(req.query);
  const { organizationId } = organizationScope(req);
  const filter: Record<string, unknown> = { organizationId };
  if (query.eventType) filter.eventType = query.eventType;
  if (query.productId) filter.productId = new mongoose.Types.ObjectId(query.productId);
  const [items, total] = await Promise.all([
    ProductLifecycleEvent.find(filter).sort({ [query.sort]: query.order === 'asc' ? 1 : -1, _id: query.order === 'asc' ? 1 : -1 })
      .skip((query.page - 1) * query.limit).limit(query.limit)
      .populate('productId', 'sku name').populate('componentIds', 'componentCode name')
      .populate('facilityId', 'facilityCode name').populate('supplierId', 'supplierCode name').lean(),
    ProductLifecycleEvent.countDocuments(filter),
  ]);
  res.json({ items, pagination: { page: query.page, limit: query.limit, total, pages: Math.ceil(total / query.limit) } });
}));

router.get('/products/:productId/timeline', requireOrganizationPermission('product:read'), asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.productId)) throw new HttpError(400, 'INVALID_PRODUCT_ID', 'A valid product ID is required.');
  const { organizationId } = organizationScope(req);
  const product = await Product.findOne({ _id: req.params.productId, organizationId }).select('_id sku name').lean();
  if (!product) throw new HttpError(404, 'PRODUCT_NOT_FOUND', 'The product was not found.');
  const events = await ProductLifecycleEvent.find({ organizationId, productId: product._id })
    .sort({ occurredAt: 1, _id: 1 }).populate('componentIds', 'componentCode name')
    .populate('facilityId', 'facilityCode name').populate('supplierId', 'supplierCode name').lean();
  res.json({ product, events });
}));

router.post('/products/:productId/events', requireOrganizationPermission('product:write'), asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.productId)) throw new HttpError(400, 'INVALID_PRODUCT_ID', 'A valid product ID is required.');
  const input = lifecycleEventInput.parse(req.body);
  const { organizationId, userId } = organizationScope(req);
  const product = await Product.findOne({ _id: req.params.productId, organizationId }).select('_id').lean();
  if (!product) throw new HttpError(404, 'PRODUCT_NOT_FOUND', 'The product was not found.');

  const componentIds = [...new Set(input.componentIds ?? [])];
  if (componentIds.length && await Component.countDocuments({ _id: { $in: componentIds }, organizationId }) !== componentIds.length) {
    throw new HttpError(400, 'INVALID_COMPONENT_REFERENCE', 'Every component must belong to the active organization.');
  }
  if (input.facilityId && !await Facility.exists({ _id: input.facilityId, organizationId })) {
    throw new HttpError(400, 'INVALID_FACILITY_REFERENCE', 'The facility must belong to the active organization.');
  }
  if (input.supplierId && !await Supplier.exists({ _id: input.supplierId, organizationId })) {
    throw new HttpError(400, 'INVALID_SUPPLIER_REFERENCE', 'The supplier must belong to the active organization.');
  }

  const previous = await ProductLifecycleEvent.findOne({ organizationId, productId: product._id })
    .sort({ occurredAt: -1, _id: -1 }).lean();
  const phaseBefore = (previous?.phaseAfter ?? 'untracked') as Phase;
  const phaseAfter = resolveNextPhase[input.eventType](phaseBefore);
  if (!phaseAfter) throw new HttpError(409, 'INVALID_LIFECYCLE_TRANSITION', `Event "${input.eventType}" is not valid while the product is in phase "${phaseBefore}".`);
  const occurredAt = input.occurredAt ? new Date(input.occurredAt) : new Date();
  if (previous && occurredAt < previous.occurredAt) {
    throw new HttpError(409, 'EVENT_PRECEDES_LATEST', 'Lifecycle events must not be recorded before the latest event.');
  }

  const event = await ProductLifecycleEvent.create({
    ...input, organizationId, productId: product._id, componentIds,
    facilityId: input.facilityId ?? null, supplierId: input.supplierId ?? null,
    occurredAt, phaseBefore, phaseAfter, actorUserId: userId,
  });
  res.status(201).json({ event });
}));

export { router as lifecycleRouter };
