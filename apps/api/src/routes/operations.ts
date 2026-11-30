import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { asyncHandler, HttpError } from '../lib/http.js';
import { authenticate } from '../middleware/authenticate.js';
import { requireOrganizationMembership, requireOrganizationPermission } from '../middleware/organizationAccess.js';
import { Product } from '../models/Product.js';
import { Facility } from '../models/Facility.js';
import { Supplier } from '../models/Supplier.js';
import { ProductOperation } from '../models/ProductOperation.js';
import { ProductOperationEvent } from '../models/ProductOperationEvent.js';

const objectId = z.string().refine(mongoose.isValidObjectId, 'A valid object ID is required.');
const operationTypes = ['shipment', 'service', 'return'] as const;
const statuses = ['pending','packed','dispatched','in-transit','delivered','opened','triaged','in-repair','waiting-parts','repaired','resolved','requested','authorized','received','inspected','restocked','refurbished','recycled','rejected','cancelled'] as const;

export const operationInput = z.object({
  operationCode: z.string().trim().min(2).max(60).regex(/^[a-zA-Z0-9_-]+$/),
  operationType: z.enum(operationTypes),
  productId: objectId,
  facilityId: objectId.optional(),
  supplierId: objectId.optional(),
  priority: z.enum(['low','normal','high','urgent']).optional(),
  carrier: z.string().trim().max(120).optional(),
  trackingReference: z.string().trim().max(120).optional(),
  origin: z.string().trim().max(240).optional(),
  destination: z.string().trim().max(240).optional(),
  scheduledAt: z.iso.datetime().optional(),
  warrantyEndsAt: z.iso.datetime().optional(),
  issueSummary: z.string().trim().max(1000).optional(),
  returnReason: z.string().trim().max(1000).optional(),
  notes: z.string().trim().max(2000).optional(),
}).strict().superRefine((value, ctx) => {
  if (value.operationType === 'shipment' && !value.destination) ctx.addIssue({ code: 'custom', path: ['destination'], message: 'A destination is required for a shipment.' });
  if (value.operationType === 'service' && !value.issueSummary) ctx.addIssue({ code: 'custom', path: ['issueSummary'], message: 'A service case requires an issue summary.' });
  if (value.operationType === 'return' && !value.returnReason) ctx.addIssue({ code: 'custom', path: ['returnReason'], message: 'A return requires a reason.' });
});

export const operationStatusInput = z.object({
  status: z.enum(statuses),
  diagnosis: z.string().trim().max(2000).optional(),
  resolution: z.string().trim().max(2000).optional(),
  disposition: z.enum(['restocked','refurbished','recycled','rejected']).optional(),
  notes: z.string().trim().max(2000).optional(),
}).strict();

export const operationTransitions: Record<typeof operationTypes[number], Record<string, readonly string[]>> = {
  shipment: {
    pending: ['packed','cancelled'], packed: ['dispatched','cancelled'],
    dispatched: ['in-transit','delivered'], 'in-transit': ['delivered'], delivered: [],
    cancelled: [],
  },
  service: {
    opened: ['triaged','rejected','cancelled'], triaged: ['in-repair','waiting-parts','rejected','cancelled'],
    'in-repair': ['waiting-parts','repaired'], 'waiting-parts': ['in-repair','cancelled'],
    repaired: ['resolved'], resolved: [], rejected: [], cancelled: [],
  },
  return: {
    requested: ['authorized','rejected','cancelled'], authorized: ['in-transit','received','cancelled'],
    'in-transit': ['received'], received: ['inspected'], inspected: ['restocked','refurbished','recycled','rejected'],
    restocked: [], refurbished: [], recycled: [], rejected: [], cancelled: [],
  },
};

export const initialOperationStatus = (type: typeof operationTypes[number]) => ({ shipment: 'pending', service: 'opened', return: 'requested' })[type];
export const canTransitionOperation = (type: typeof operationTypes[number], current: string, next: string) =>
  operationTransitions[type][current]?.includes(next) ?? false;

const listQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  operationType: z.enum(operationTypes).optional(),
  status: z.enum(statuses).optional(),
  productId: objectId.optional(),
  search: z.string().trim().max(100).optional(),
  sort: z.enum(['createdAt','updatedAt','scheduledAt']).default('updatedAt'),
  order: z.enum(['asc','desc']).default('desc'),
});

const router = Router({ mergeParams: true });
router.use(authenticate, requireOrganizationMembership);

const scope = (req: Express.Request) => {
  const organizationId = req.organizationContext?.organizationId;
  const userId = req.auth?.userId;
  if (!organizationId || !userId) throw new HttpError(401, 'ORGANIZATION_CONTEXT_REQUIRED', 'An authenticated organization context is required.');
  return { organizationId: new mongoose.Types.ObjectId(organizationId), userId: new mongoose.Types.ObjectId(userId) };
};

router.get('/', requireOrganizationPermission('product:read'), asyncHandler(async (req, res) => {
  const query = listQuery.parse(req.query);
  const { organizationId } = scope(req);
  const filter: Record<string, unknown> = { organizationId };
  if (query.operationType) filter.operationType = query.operationType;
  if (query.status) filter.status = query.status;
  if (query.productId) filter.productId = new mongoose.Types.ObjectId(query.productId);
  if (query.search) {
    const escaped = query.search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    filter.$or = [{ operationCode: { $regex: escaped, $options: 'i' } }, { trackingReference: { $regex: escaped, $options: 'i' } }];
  }
  const [items, total] = await Promise.all([
    ProductOperation.find(filter).sort({ [query.sort]: query.order === 'asc' ? 1 : -1, _id: -1 })
      .skip((query.page - 1) * query.limit).limit(query.limit)
      .populate('productId', 'sku name').populate('facilityId', 'facilityCode name').populate('supplierId', 'supplierCode name').lean(),
    ProductOperation.countDocuments(filter),
  ]);
  res.json({ items, pagination: { page: query.page, limit: query.limit, total, pages: Math.ceil(total / query.limit) } });
}));

router.post('/', requireOrganizationPermission('product:write'), asyncHandler(async (req, res) => {
  const input = operationInput.parse(req.body);
  const { organizationId, userId } = scope(req);
  if (!await Product.exists({ _id: input.productId, organizationId })) throw new HttpError(400, 'INVALID_PRODUCT_REFERENCE', 'The product must belong to the active organization.');
  if (input.facilityId && !await Facility.exists({ _id: input.facilityId, organizationId })) throw new HttpError(400, 'INVALID_FACILITY_REFERENCE', 'The facility must belong to the active organization.');
  if (input.supplierId && !await Supplier.exists({ _id: input.supplierId, organizationId })) throw new HttpError(400, 'INVALID_SUPPLIER_REFERENCE', 'The supplier must belong to the active organization.');
  const operation = await ProductOperation.create({
    ...input, organizationId, createdBy: userId, updatedBy: userId,
    status: initialOperationStatus(input.operationType),
    facilityId: input.facilityId ?? null, supplierId: input.supplierId ?? null,
    scheduledAt: input.scheduledAt ? new Date(input.scheduledAt) : null,
    warrantyEndsAt: input.warrantyEndsAt ? new Date(input.warrantyEndsAt) : null,
  });
  await ProductOperationEvent.create({ organizationId, operationId: operation._id, actorUserId: userId, action: 'created', toStatus: operation.status, details: { operationType: operation.operationType, operationCode: operation.operationCode } });
  res.status(201).json({ operation });
}));

router.get('/:operationId', requireOrganizationPermission('product:read'), asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.operationId)) throw new HttpError(400, 'INVALID_OPERATION_ID', 'A valid operation ID is required.');
  const { organizationId } = scope(req);
  const operation = await ProductOperation.findOne({ _id: req.params.operationId, organizationId })
    .populate('productId', 'sku name').populate('facilityId', 'facilityCode name').populate('supplierId', 'supplierCode name').lean();
  if (!operation) throw new HttpError(404, 'OPERATION_NOT_FOUND', 'The product operation was not found.');
  const events = await ProductOperationEvent.find({ organizationId, operationId: operation._id }).sort({ occurredAt: 1, _id: 1 }).lean();
  res.json({ operation, events });
}));

router.patch('/:operationId/status', requireOrganizationPermission('product:write'), asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.operationId)) throw new HttpError(400, 'INVALID_OPERATION_ID', 'A valid operation ID is required.');
  const input = operationStatusInput.parse(req.body);
  const { organizationId, userId } = scope(req);
  const operation = await ProductOperation.findOne({ _id: req.params.operationId, organizationId });
  if (!operation) throw new HttpError(404, 'OPERATION_NOT_FOUND', 'The product operation was not found.');
  if (!canTransitionOperation(operation.operationType, operation.status, input.status)) {
    throw new HttpError(409, 'INVALID_OPERATION_TRANSITION', `Cannot move ${operation.operationType} from ${operation.status} to ${input.status}.`);
  }
  if (operation.operationType === 'service' && input.status === 'resolved' && !input.resolution?.trim()) {
    throw new HttpError(400, 'RESOLUTION_REQUIRED', 'A resolution summary is required before closing a service case.');
  }
  if (operation.operationType === 'return' && input.status === 'inspected' && !input.disposition) {
    throw new HttpError(400, 'DISPOSITION_REQUIRED', 'Choose a disposition when inspection is complete.');
  }
  if (operation.operationType === 'return' && ['restocked','refurbished','recycled','rejected'].includes(input.status) && operation.status !== 'inspected') {
    throw new HttpError(409, 'RETURN_NOT_INSPECTED', 'A return must be inspected before its final disposition.');
  }
  const previousStatus = operation.status;
  operation.status = input.status;
  operation.updatedBy = userId;
  if (input.diagnosis !== undefined) operation.diagnosis = input.diagnosis;
  if (input.resolution !== undefined) operation.resolution = input.resolution;
  if (input.disposition !== undefined) operation.disposition = input.disposition;
  if (input.notes !== undefined) operation.notes = input.notes;
  if (input.status === 'delivered' || input.status === 'resolved' || ['restocked','refurbished','recycled','rejected'].includes(input.status)) operation.completedAt = new Date();
  try {
    await operation.save();
  } catch (error) {
    if (error instanceof mongoose.Error.VersionError) throw new HttpError(409, 'OPERATION_CONFLICT', 'This operation changed in another request. Reload it and retry the transition.');
    throw error;
  }
  await ProductOperationEvent.create({
    organizationId, operationId: operation._id, actorUserId: userId, action: 'status-changed',
    fromStatus: previousStatus, toStatus: input.status,
    details: { diagnosis: input.diagnosis, resolution: input.resolution, disposition: input.disposition, notes: input.notes },
  });
  res.json({ operation });
}));

router.get('/:operationId/events', requireOrganizationPermission('product:read'), asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.operationId)) throw new HttpError(400, 'INVALID_OPERATION_ID', 'A valid operation ID is required.');
  const { organizationId } = scope(req);
  if (!await ProductOperation.exists({ _id: req.params.operationId, organizationId })) throw new HttpError(404, 'OPERATION_NOT_FOUND', 'The product operation was not found.');
  const items = await ProductOperationEvent.find({ organizationId, operationId: req.params.operationId }).sort({ occurredAt: 1, _id: 1 }).lean();
  res.json({ items });
}));

export { router as operationsRouter };
