import { model, Schema } from 'mongoose';

const registryAuditEventSchema = new Schema({
  organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, immutable: true },
  actorUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true, immutable: true },
  entityType: { type: String, enum: ['supplier', 'facility'], required: true, immutable: true },
  entityId: { type: Schema.Types.ObjectId, required: true, immutable: true },
  action: { type: String, enum: ['created', 'updated', 'archived'], required: true, immutable: true },
  changedFields: { type: [String], default: [], immutable: true },
  occurredAt: { type: Date, default: Date.now, immutable: true },
}, { versionKey: false, strict: 'throw' });
registryAuditEventSchema.index({ organizationId: 1, entityType: 1, entityId: 1, occurredAt: -1 });
export const RegistryAuditEvent = model('RegistryAuditEvent', registryAuditEventSchema);
