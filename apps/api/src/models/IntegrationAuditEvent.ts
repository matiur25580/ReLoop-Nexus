import { model, Schema } from 'mongoose';

const integrationAuditEventSchema = new Schema({
  organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, immutable: true },
  integrationId: { type: Schema.Types.ObjectId, ref: 'IntegrationConnection', required: true, immutable: true },
  actorUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true, immutable: true },
  action: { type: String, enum: ['created','updated','paused','retired'], required: true, immutable: true },
  changedFields: { type: [String], default: [], immutable: true },
  occurredAt: { type: Date, default: Date.now, immutable: true },
}, { versionKey: false, strict: 'throw' });

integrationAuditEventSchema.index({ organizationId: 1, occurredAt: -1, _id: -1 });
export const IntegrationAuditEvent = model('IntegrationAuditEvent', integrationAuditEventSchema);
