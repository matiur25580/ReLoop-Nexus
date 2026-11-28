import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { asyncHandler, HttpError } from '../lib/http.js';
import { authenticate } from '../middleware/authenticate.js';
import { requireOrganizationMembership, requireOrganizationPermission } from '../middleware/organizationAccess.js';
import { Product } from '../models/Product.js';
import { ProductOperation } from '../models/ProductOperation.js';
import { Facility } from '../models/Facility.js';
import { Component } from '../models/Component.js';
import { Material } from '../models/Material.js';
import { RecoveryCase } from '../models/RecoveryCase.js';
import { RecoveryEvent } from '../models/RecoveryEvent.js';

const objectId = z.string().refine(mongoose.isValidObjectId, 'A valid object ID is required.');
const units = ['kg','g','tonne','litre','m2','m3','piece'] as const;
const routes = ['reuse','remanufacture','recycle','energy-recovery','disposal'] as const;
const materialInput = z.object({
  materialId: objectId,
  quantity: z.number().positive().finite(),
  unitOfMeasure: z.enum(units),
  recoveryRoute: z.enum(routes),
  qualityGrade: z.enum(['A','B','C','ungraded']).optional(),
  contaminationStatus: z.enum(['not-assessed','clear','requires-treatment','contaminated']).optional(),
  notes: z.string().trim().max(500).optional(),
}).strict();

export const recoveryInput = z.object({
  recoveryCode: z.string().trim().min(2).max(60).regex(/^[a-zA-Z0-9_-]+$/),
  productId: objectId,
  sourceOperationId: objectId.optional(),
  facilityId: objectId.optional(),
  componentIds: z.array(objectId).max(100).optional(),
  reason: z.string().trim().min(3).max(1000),
  recoveryMaterials: z.array(materialInput).min(1).max(100),
  notes: z.string().trim().max(2000).optional(),
}).strict();

export const recoveryStatusInput = z.object({
  status: z.enum(['approved','processing','completed','rejected','cancelled']),
  notes: z.string().trim().max(2000).optional(),
}).strict();

export const recoveryTransitions: Record<string, readonly string[]> = {
  assessment: ['approved','rejected','cancelled'],
  approved: ['processing','cancelled'],
  processing: ['completed','cancelled'],
  completed: [], rejected: [], cancelled: [],
};
export const canTransitionRecovery = (current: string, next: string) => recoveryTransitions[current]?.includes(next) ?? false;

const listQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  status: z.enum(['assessment','approved','processing','completed','rejected','cancelled']).optional(),
  recoveryRoute: z.enum(routes).optional(),
  productId: objectId.optional(),
  search: z.string().trim().max(100).optional(),
  sort: z.enum(['createdAt','updatedAt']).default('updatedAt'),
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
  if (query.status) filter.status = query.status;
  if (query.productId) filter.productId = new mongoose.Types.ObjectId(query.productId);
  if (query.recoveryRoute) filter['recoveryMaterials.recoveryRoute'] = query.recoveryRoute;
  if (query.search) {
    const escaped = query.search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    filter.$or = [{ recoveryCode: { $regex: escaped, $options: 'i' } }, { reason: { $regex: escaped, $options: 'i' } }];
  }
  const [items, total] = await Promise.all([
    RecoveryCase.find(filter).sort({ [query.sort]: query.order === 'asc' ? 1 : -1, _id: -1 })
      .skip((query.page - 1) * query.limit).limit(query.limit)
      .populate('productId', 'sku name').populate('facilityId', 'facilityCode name')
      .populate('sourceOperationId', 'operationCode operationType status').populate('recoveryMaterials.materialId', 'materialCode name category unitOfMeasure').lean(),
    RecoveryCase.countDocuments(filter),
  ]);
  res.json({ items, pagination: { page: query.page, limit: query.limit, total, pages: Math.ceil(total / query.limit) } });
}));

router.post('/', requireOrganizationPermission('product:write'), asyncHandler(async (req, res) => {
  const input = recoveryInput.parse(req.body);
  const { organizationId, userId } = scope(req);
  if (!await Product.exists({ _id: input.productId, organizationId })) throw new HttpError(400, 'INVALID_PRODUCT_REFERENCE', 'The product must belong to the active organization.');
  if (input.facilityId && !await Facility.exists({ _id: input.facilityId, organizationId })) throw new HttpError(400, 'INVALID_FACILITY_REFERENCE', 'The facility must belong to the active organization.');
  if (input.sourceOperationId) {
    const source = await ProductOperation.findOne({ _id: input.sourceOperationId, organizationId, operationType: 'return', productId: input.productId, status: { $in: ['received','inspected','restocked','refurbished','recycled'] } });
    if (!source) throw new HttpError(400, 'INVALID_RETURN_REFERENCE', 'The source must be a return for this product in the active organization that has been received.');
  }
  if (input.componentIds?.length) {
    const count = await Component.countDocuments({ _id: { $in: input.componentIds }, organizationId });
    if (count !== new Set(input.componentIds).size) throw new HttpError(400, 'INVALID_COMPONENT_REFERENCE', 'Every component must belong to the active organization and be unique.');
  }
  const materialIds = [...new Set(input.recoveryMaterials.map(item => item.materialId))];
  const materials = await Material.find({ _id: { $in: materialIds }, organizationId }).select('_id unitOfMeasure').lean();
  const byId = new Map(materials.map(item => [String(item._id), item]));
  for (const line of input.recoveryMaterials) {
    const material = byId.get(line.materialId);
    if (!material) throw new HttpError(400, 'INVALID_MATERIAL_REFERENCE', 'Every recovered material must belong to the active organization.');
    if (material.unitOfMeasure !== line.unitOfMeasure) throw new HttpError(400, 'MATERIAL_UNIT_MISMATCH', 'Recovered quantity units must match the material catalogue unit.');
  }
  const recovery = await RecoveryCase.create({
    ...input, organizationId, createdBy: userId, updatedBy: userId,
    sourceOperationId: input.sourceOperationId ?? null, facilityId: input.facilityId ?? null,
    componentIds: input.componentIds ?? [], status: 'assessment',
  });
  await RecoveryEvent.create({ organizationId, recoveryCaseId: recovery._id, actorUserId: userId, action: 'created', toStatus: 'assessment', details: { recoveryCode: recovery.recoveryCode, materialLineCount: recovery.recoveryMaterials.length } });
  res.status(201).json({ recovery });
}));

router.get('/:recoveryId', requireOrganizationPermission('product:read'), asyncHandler(async (req, res) => {
  const recoveryId = req.params.recoveryId;
  if (!recoveryId || !mongoose.isValidObjectId(recoveryId)) throw new HttpError(400, 'INVALID_RECOVERY_ID', 'A valid recovery ID is required.');
  const { organizationId } = scope(req);
  const recovery = await RecoveryCase.findOne({ _id: recoveryId, organizationId })
    .populate('productId', 'sku name').populate('facilityId', 'facilityCode name')
    .populate('sourceOperationId', 'operationCode operationType status').populate('componentIds', 'componentCode name')
    .populate('recoveryMaterials.materialId', 'materialCode name category unitOfMeasure').lean();
  if (!recovery) throw new HttpError(404, 'RECOVERY_NOT_FOUND', 'The recovery case was not found.');
  const events = await RecoveryEvent.find({ organizationId, recoveryCaseId: recovery._id }).sort({ occurredAt: 1, _id: 1 }).lean();
  res.json({ recovery, events });
}));

router.patch('/:recoveryId/status', requireOrganizationPermission('product:write'), asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.recoveryId)) throw new HttpError(400, 'INVALID_RECOVERY_ID', 'A valid recovery ID is required.');
  const input = recoveryStatusInput.parse(req.body);
  const { organizationId, userId } = scope(req);
  const recovery = await RecoveryCase.findOne({ _id: req.params.recoveryId, organizationId });
  if (!recovery) throw new HttpError(404, 'RECOVERY_NOT_FOUND', 'The recovery case was not found.');
  if (!canTransitionRecovery(recovery.status, input.status)) throw new HttpError(409, 'INVALID_RECOVERY_TRANSITION', `Cannot move recovery from ${recovery.status} to ${input.status}.`);
  if (input.status === 'completed' && recovery.recoveryMaterials.some(item => item.contaminationStatus !== 'clear')) {
    throw new HttpError(409, 'MATERIAL_ASSESSMENT_REQUIRED', 'All material lines must be assessed and no line may remain contaminated before completion.');
  }
  const fromStatus = recovery.status;
  recovery.status = input.status;
  recovery.updatedBy = userId;
  if (input.notes !== undefined) recovery.notes = input.notes;
  if (input.status === 'completed') recovery.recoveredAt = new Date();
  try { await recovery.save(); }
  catch (error) {
    if (error instanceof mongoose.Error.VersionError) throw new HttpError(409, 'RECOVERY_CONFLICT', 'This recovery case changed in another request. Reload it and retry.');
    throw error;
  }
  await RecoveryEvent.create({ organizationId, recoveryCaseId: recovery._id, actorUserId: userId, action: 'status-changed', fromStatus, toStatus: input.status, details: { notes: input.notes } });
  res.json({ recovery });
}));

const materialAssessmentInput = z.object({
  contaminationStatus: z.enum(['not-assessed','clear','requires-treatment','contaminated']),
  qualityGrade: z.enum(['A','B','C','ungraded']).optional(),
  notes: z.string().trim().max(500).optional(),
}).strict();

router.patch('/:recoveryId/materials/:lineId', requireOrganizationPermission('product:write'), asyncHandler(async (req, res) => {
  const recoveryId = Array.isArray(req.params.recoveryId) ? req.params.recoveryId[0] : req.params.recoveryId;
  const lineId = Array.isArray(req.params.lineId) ? req.params.lineId[0] : req.params.lineId;
  if (!recoveryId || !lineId || !mongoose.isValidObjectId(recoveryId) || !mongoose.isValidObjectId(lineId)) throw new HttpError(400, 'INVALID_RECOVERY_REFERENCE', 'Valid recovery and material line IDs are required.');
  const input = materialAssessmentInput.parse(req.body);
  const { organizationId, userId } = scope(req);
  const recovery = await RecoveryCase.findOne({ _id: req.params.recoveryId, organizationId });
  if (!recovery) throw new HttpError(404, 'RECOVERY_NOT_FOUND', 'The recovery case was not found.');
  if (!['assessment','processing'].includes(recovery.status)) throw new HttpError(409, 'RECOVERY_NOT_EDITABLE', 'Material assessments can only change during assessment or processing.');
  const line = recovery.recoveryMaterials.id(lineId);
  if (!line) throw new HttpError(404, 'RECOVERY_MATERIAL_NOT_FOUND', 'The recovered material line was not found.');
  line.contaminationStatus = input.contaminationStatus;
  if (input.qualityGrade !== undefined) line.qualityGrade = input.qualityGrade;
  if (input.notes !== undefined) line.notes = input.notes;
  recovery.updatedBy = userId;
  try { await recovery.save(); }
  catch (error) {
    if (error instanceof mongoose.Error.VersionError) throw new HttpError(409, 'RECOVERY_CONFLICT', 'This recovery case changed in another request. Reload it and retry.');
    throw error;
  }
  await RecoveryEvent.create({ organizationId, recoveryCaseId: recovery._id, actorUserId: userId, action: 'material-recorded', details: { lineId: req.params.lineId, contaminationStatus: input.contaminationStatus, qualityGrade: input.qualityGrade } });
  res.json({ recovery });
}));

router.get('/:recoveryId/events', requireOrganizationPermission('product:read'), asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.recoveryId)) throw new HttpError(400, 'INVALID_RECOVERY_ID', 'A valid recovery ID is required.');
  const { organizationId } = scope(req);
  if (!await RecoveryCase.exists({ _id: req.params.recoveryId, organizationId })) throw new HttpError(404, 'RECOVERY_NOT_FOUND', 'The recovery case was not found.');
  const items = await RecoveryEvent.find({ organizationId, recoveryCaseId: req.params.recoveryId }).sort({ occurredAt: 1, _id: 1 }).lean();
  res.json({ items });
}));

export { router as recoveryRouter };
