import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { asyncHandler, HttpError } from '../lib/http.js';
import { authenticate } from '../middleware/authenticate.js';
import { requireOrganizationMembership, requireOrganizationPermission } from '../middleware/organizationAccess.js';
import { Product } from '../models/Product.js';
import { Supplier } from '../models/Supplier.js';
import { Facility } from '../models/Facility.js';
import { QualityCase } from '../models/QualityCase.js';
import { QualityAuditEvent } from '../models/QualityAuditEvent.js';

const objectId = z.string().refine(mongoose.isValidObjectId, 'A valid object ID is required.');
const criterionInput = z.object({
  code: z.string().trim().min(2).max(50).regex(/^[a-zA-Z0-9_-]+$/),
  label: z.string().trim().min(2).max(240),
  outcome: z.enum(['pending', 'pass', 'fail', 'not-applicable']).optional(),
  notes: z.string().trim().max(1000).optional(),
}).strict();
const criteriaInput = z.array(criterionInput).max(100).superRefine((items, ctx) => {
  const codes = items.map((item) => item.code.toUpperCase());
  if (new Set(codes).size !== codes.length) ctx.addIssue({ code: 'custom', message: 'Criterion codes must be unique within a case.' });
});

export const qualityCaseInput = z.object({
  caseCode: z.string().trim().min(2).max(50).regex(/^[a-zA-Z0-9_-]+$/),
  caseType: z.enum(['quality-inspection', 'compliance-assessment']),
  title: z.string().trim().min(3).max(180),
  description: z.string().trim().max(3000).optional(),
  severity: z.enum(['low', 'medium', 'high', 'critical']).optional(),
  productId: objectId.optional(),
  supplierId: objectId.optional(),
  facilityId: objectId.optional(),
  standardReference: z.string().trim().max(120).optional(),
  criteria: criteriaInput.optional(),
}).strict();

export const evidenceReferenceInput = z.object({
  reference: z.string().trim().min(4).max(180).regex(/^[a-zA-Z0-9][a-zA-Z0-9/_:-]*$/).refine((value) => !value.includes('://') && !/^https?/i.test(value), 'Use an opaque storage reference, not a URL.'),
  fileName: z.string().trim().min(1).max(180),
  mediaType: z.enum(['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'text/plain', 'application/json']),
  sizeBytes: z.number().int().min(1).max(25 * 1024 * 1024),
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
}).strict();

export const qualityStatusInput = z.object({ status: z.enum(['submitted', 'in-review', 'approved', 'rejected', 'closed']) }).strict();

export const nextQualityStatus = (current: string, next: string): boolean => ({
  draft: ['submitted'],
  submitted: ['in-review', 'closed'],
  'in-review': ['approved', 'rejected', 'closed'],
  approved: ['closed'],
  rejected: ['closed'],
  closed: [],
} as Record<string, string[]>)[current]?.includes(next) ?? false;

export const criteriaCanBeApproved = (criteria: Array<{ outcome: string }>) => {
  const metrics = summarizeCriteria(criteria);
  return metrics.total > 0 && metrics.passed > 0 && metrics.failed === 0 && metrics.pending === 0;
};

export const summarizeCriteria = (criteria: Array<{ outcome: string }>) => {
  const passed = criteria.filter((item) => item.outcome === 'pass').length;
  const failed = criteria.filter((item) => item.outcome === 'fail').length;
  const notApplicable = criteria.filter((item) => item.outcome === 'not-applicable').length;
  const pending = criteria.filter((item) => item.outcome === 'pending').length;
  const assessed = passed + failed + notApplicable;
  return { total: criteria.length, passed, failed, notApplicable, pending, passRatePercent: assessed ? Math.round((passed / assessed) * 10000) / 100 : null };
};

const querySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  status: z.enum(['draft', 'submitted', 'in-review', 'approved', 'rejected', 'closed']).optional(),
  caseType: z.enum(['quality-inspection', 'compliance-assessment']).optional(),
  severity: z.enum(['low', 'medium', 'high', 'critical']).optional(),
  productId: objectId.optional(),
  search: z.string().trim().max(100).optional(),
});

const router = Router({ mergeParams: true });
router.use(authenticate, requireOrganizationMembership);

const context = (req: Express.Request) => {
  const organizationId = req.organizationContext?.organizationId;
  const userId = req.auth?.userId;
  if (!organizationId || !userId) throw new HttpError(401, 'ORGANIZATION_CONTEXT_REQUIRED', 'An authenticated organization context is required.');
  return { organizationId: new mongoose.Types.ObjectId(organizationId), userId: new mongoose.Types.ObjectId(userId) };
};

router.get('/cases', requireOrganizationPermission('product:read'), asyncHandler(async (req, res) => {
  const query = querySchema.parse(req.query);
  const { organizationId } = context(req);
  const filter: Record<string, unknown> = { organizationId };
  if (query.status) filter.status = query.status;
  if (query.caseType) filter.caseType = query.caseType;
  if (query.severity) filter.severity = query.severity;
  if (query.productId) filter.productId = new mongoose.Types.ObjectId(query.productId);
  if (query.search) filter.$or = [
    { caseCode: { $regex: query.search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' } },
    { title: { $regex: query.search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' } },
  ];
  const [items, total] = await Promise.all([
    QualityCase.find(filter).sort({ updatedAt: -1, _id: 1 }).skip((query.page - 1) * query.limit).limit(query.limit)
      .populate('productId', 'sku name').populate('supplierId', 'supplierCode name').populate('facilityId', 'facilityCode name').lean(),
    QualityCase.countDocuments(filter),
  ]);
  res.json({ items: items.map((item) => ({ ...item, metrics: summarizeCriteria(item.criteria) })), pagination: { page: query.page, limit: query.limit, total, pages: Math.ceil(total / query.limit) } });
}));

router.post('/cases', requireOrganizationPermission('product:write'), asyncHandler(async (req, res) => {
  const input = qualityCaseInput.parse(req.body);
  const { organizationId, userId } = context(req);
  if (input.productId && !await Product.exists({ _id: input.productId, organizationId })) throw new HttpError(400, 'INVALID_PRODUCT_REFERENCE', 'The product must belong to the active organization.');
  if (input.supplierId && !await Supplier.exists({ _id: input.supplierId, organizationId })) throw new HttpError(400, 'INVALID_SUPPLIER_REFERENCE', 'The supplier must belong to the active organization.');
  if (input.facilityId && !await Facility.exists({ _id: input.facilityId, organizationId })) throw new HttpError(400, 'INVALID_FACILITY_REFERENCE', 'The facility must belong to the active organization.');
  const caseRecord = await QualityCase.create({ ...input, organizationId, createdBy: userId, updatedBy: userId });
  await QualityAuditEvent.create({ organizationId, qualityCaseId: caseRecord._id, actorUserId: userId, action: 'created', details: { caseType: caseRecord.caseType, caseCode: caseRecord.caseCode } });
  res.status(201).json({ qualityCase: caseRecord, metrics: summarizeCriteria(caseRecord.criteria) });
}));

router.get('/cases/:caseId', requireOrganizationPermission('product:read'), asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.caseId)) throw new HttpError(400, 'INVALID_CASE_ID', 'A valid case ID is required.');
  const { organizationId } = context(req);
  const item = await QualityCase.findOne({ _id: req.params.caseId, organizationId })
    .populate('productId', 'sku name').populate('supplierId', 'supplierCode name').populate('facilityId', 'facilityCode name').lean();
  if (!item) throw new HttpError(404, 'QUALITY_CASE_NOT_FOUND', 'The quality or compliance case was not found.');
  const audit = await QualityAuditEvent.find({ organizationId, qualityCaseId: item._id }).sort({ occurredAt: 1, _id: 1 }).lean();
  res.json({ qualityCase: item, metrics: summarizeCriteria(item.criteria), audit });
}));

router.patch('/cases/:caseId/status', requireOrganizationPermission('product:write'), asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.caseId)) throw new HttpError(400, 'INVALID_CASE_ID', 'A valid case ID is required.');
  const { status } = qualityStatusInput.parse(req.body);
  const { organizationId, userId } = context(req);
  const item = await QualityCase.findOne({ _id: req.params.caseId, organizationId });
  if (!item) throw new HttpError(404, 'QUALITY_CASE_NOT_FOUND', 'The quality or compliance case was not found.');
  if (!nextQualityStatus(item.status, status)) throw new HttpError(409, 'INVALID_QUALITY_TRANSITION', `Cannot transition a case from ${item.status} to ${status}.`);
  if (status === 'approved') {
    if (!criteriaCanBeApproved(item.criteria)) throw new HttpError(409, 'CRITERIA_NOT_APPROVABLE', 'Approval requires at least one passing criterion and no failed or pending criteria.');
  }
  item.status = status;
  item.updatedBy = userId;
  if (status === 'submitted') item.submittedAt = new Date();
  if (status === 'in-review') item.reviewedAt = new Date();
  if (status === 'closed') item.closedAt = new Date();
  await item.save();
  const action = ({ submitted: 'submitted', 'in-review': 'review-started', approved: 'approved', rejected: 'rejected', closed: 'closed' } as Record<string, string>)[status];
  await QualityAuditEvent.create({ organizationId, qualityCaseId: item._id, actorUserId: userId, action, details: { status } });
  res.json({ qualityCase: item, metrics: summarizeCriteria(item.criteria) });
}));

router.patch('/cases/:caseId/criteria', requireOrganizationPermission('product:write'), asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.caseId)) throw new HttpError(400, 'INVALID_CASE_ID', 'A valid case ID is required.');
  const criteria = criteriaInput.min(1).parse(req.body.criteria);
  const { organizationId, userId } = context(req);
  const item = await QualityCase.findOne({ _id: req.params.caseId, organizationId });
  if (!item) throw new HttpError(404, 'QUALITY_CASE_NOT_FOUND', 'The quality or compliance case was not found.');
  if (!['draft', 'in-review'].includes(item.status)) throw new HttpError(409, 'CRITERIA_LOCKED', 'Criteria can only be updated while a case is draft or in review.');
  item.set('criteria', criteria);
  item.updatedBy = userId;
  await item.save();
  await QualityAuditEvent.create({ organizationId, qualityCaseId: item._id, actorUserId: userId, action: 'criteria-updated', details: { metrics: summarizeCriteria(item.criteria) } });
  res.json({ qualityCase: item, metrics: summarizeCriteria(item.criteria) });
}));

router.post('/cases/:caseId/evidence', requireOrganizationPermission('product:write'), asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.caseId)) throw new HttpError(400, 'INVALID_CASE_ID', 'A valid case ID is required.');
  const input = evidenceReferenceInput.parse(req.body);
  const { organizationId, userId } = context(req);
  const item = await QualityCase.findOne({ _id: req.params.caseId, organizationId });
  if (!item) throw new HttpError(404, 'QUALITY_CASE_NOT_FOUND', 'The quality or compliance case was not found.');
  if (item.status === 'closed') throw new HttpError(409, 'CASE_CLOSED', 'Evidence cannot be added to a closed case.');
  if (item.evidence.some((evidence) => evidence.reference === input.reference)) throw new HttpError(409, 'EVIDENCE_ALREADY_REFERENCED', 'This evidence reference is already attached to the case.');
  item.evidence.push({ ...input, addedBy: userId, addedAt: new Date(), verificationStatus: 'unverified-reference' });
  item.updatedBy = userId;
  await item.save();
  await QualityAuditEvent.create({ organizationId, qualityCaseId: item._id, actorUserId: userId, action: 'evidence-referenced', details: { fileName: input.fileName, mediaType: input.mediaType, sha256: input.sha256 } });
  res.status(201).json({ qualityCase: item, evidence: item.evidence[item.evidence.length - 1] });
}));

router.get('/cases/:caseId/audit', requireOrganizationPermission('product:read'), asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.caseId)) throw new HttpError(400, 'INVALID_CASE_ID', 'A valid case ID is required.');
  const { organizationId } = context(req);
  if (!await QualityCase.exists({ _id: req.params.caseId, organizationId })) throw new HttpError(404, 'QUALITY_CASE_NOT_FOUND', 'The quality or compliance case was not found.');
  const items = await QualityAuditEvent.find({ organizationId, qualityCaseId: req.params.caseId }).sort({ occurredAt: 1, _id: 1 }).lean();
  res.json({ items });
}));

export { router as qualityRouter };
