import { model, Schema } from 'mongoose';

const qualityAuditEventSchema = new Schema({
  organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, immutable: true },
  qualityCaseId: { type: Schema.Types.ObjectId, ref: 'QualityCase', required: true, immutable: true },
  actorUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true, immutable: true },
  action: { type: String, enum: ['created', 'submitted', 'review-started', 'approved', 'rejected', 'closed', 'criteria-updated', 'evidence-referenced'], required: true, immutable: true },
  details: { type: Schema.Types.Mixed, default: {}, immutable: true },
  occurredAt: { type: Date, default: Date.now, immutable: true },
}, { versionKey: false, strict: 'throw' });

qualityAuditEventSchema.index({ organizationId: 1, qualityCaseId: 1, occurredAt: 1 });
export const QualityAuditEvent = model('QualityAuditEvent', qualityAuditEventSchema);
