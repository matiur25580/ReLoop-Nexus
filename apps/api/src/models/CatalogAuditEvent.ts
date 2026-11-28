import { model, Schema } from 'mongoose';

const catalogAuditEventSchema = new Schema({
  organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, immutable: true },
  actorUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true, immutable: true },
  entityType: { type: String, enum: ['material', 'component', 'product'], required: true, immutable: true },
  entityId: { type: Schema.Types.ObjectId, required: true, immutable: true },
  action: { type: String, enum: ['created', 'updated', 'archived', 'bom-updated'], required: true, immutable: true },
  changedFields: { type: [String], default: [], immutable: true },
  occurredAt: { type: Date, default: Date.now, immutable: true },
}, { versionKey: false, strict: 'throw' });
catalogAuditEventSchema.index({ organizationId: 1, entityType: 1, entityId: 1, occurredAt: -1 });
export const CatalogAuditEvent = model('CatalogAuditEvent', catalogAuditEventSchema);
