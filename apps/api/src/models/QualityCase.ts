import { model, Schema } from 'mongoose';

const criterionSchema = new Schema({
  code: { type: String, required: true, trim: true, uppercase: true, maxlength: 50 },
  label: { type: String, required: true, trim: true, maxlength: 240 },
  outcome: { type: String, enum: ['pending', 'pass', 'fail', 'not-applicable'], default: 'pending', required: true },
  notes: { type: String, trim: true, maxlength: 1000 },
}, { _id: true, strict: 'throw' });

const evidenceReferenceSchema = new Schema({
  reference: { type: String, required: true, trim: true, maxlength: 180 },
  fileName: { type: String, required: true, trim: true, maxlength: 180 },
  mediaType: { type: String, required: true, enum: ['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'text/plain', 'application/json'] },
  sizeBytes: { type: Number, required: true, min: 1, max: 25 * 1024 * 1024 },
  sha256: { type: String, required: true, match: /^[a-f0-9]{64}$/ },
  addedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true, immutable: true },
  addedAt: { type: Date, required: true, immutable: true },
  verificationStatus: { type: String, enum: ['unverified-reference'], default: 'unverified-reference', immutable: true },
}, { _id: true, strict: 'throw' });

const qualityCaseSchema = new Schema({
  organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, immutable: true },
  caseCode: { type: String, required: true, trim: true, uppercase: true, maxlength: 50 },
  caseType: { type: String, enum: ['quality-inspection', 'compliance-assessment'], required: true, immutable: true },
  title: { type: String, required: true, trim: true, maxlength: 180 },
  description: { type: String, trim: true, maxlength: 3000 },
  severity: { type: String, enum: ['low', 'medium', 'high', 'critical'], default: 'medium', required: true },
  status: { type: String, enum: ['draft', 'submitted', 'in-review', 'approved', 'rejected', 'closed'], default: 'draft', required: true },
  productId: { type: Schema.Types.ObjectId, ref: 'Product', default: null },
  supplierId: { type: Schema.Types.ObjectId, ref: 'Supplier', default: null },
  facilityId: { type: Schema.Types.ObjectId, ref: 'Facility', default: null },
  standardReference: { type: String, trim: true, maxlength: 120 },
  criteria: { type: [criterionSchema], default: [] },
  evidence: { type: [evidenceReferenceSchema], default: [] },
  createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true, immutable: true },
  updatedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  submittedAt: { type: Date, default: null },
  reviewedAt: { type: Date, default: null },
  closedAt: { type: Date, default: null },
}, { timestamps: true, strict: 'throw' });

qualityCaseSchema.index({ organizationId: 1, caseCode: 1 }, { unique: true });
qualityCaseSchema.index({ organizationId: 1, status: 1, caseType: 1, updatedAt: -1 });
qualityCaseSchema.index({ organizationId: 1, productId: 1, createdAt: -1 });
qualityCaseSchema.index({ organizationId: 1, supplierId: 1, createdAt: -1 });
qualityCaseSchema.index({ organizationId: 1, facilityId: 1, createdAt: -1 });

export const QualityCase = model('QualityCase', qualityCaseSchema);
