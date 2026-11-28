import { model, Schema } from 'mongoose';

const operationEventSchema = new Schema({
  organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, immutable: true },
  operationId: { type: Schema.Types.ObjectId, ref: 'ProductOperation', required: true, immutable: true },
  actorUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true, immutable: true },
  action: { type: String, enum: ['created','status-changed','note-added','diagnosis-recorded','resolution-recorded'], required: true, immutable: true },
  fromStatus: { type: String, maxlength: 40, immutable: true },
  toStatus: { type: String, maxlength: 40, immutable: true },
  details: { type: Schema.Types.Mixed, default: {}, immutable: true },
  occurredAt: { type: Date, required: true, default: Date.now, immutable: true },
}, { timestamps: true, versionKey: false, strict: 'throw' });

operationEventSchema.index({ organizationId: 1, operationId: 1, occurredAt: 1, _id: 1 });
operationEventSchema.index({ organizationId: 1, action: 1, occurredAt: -1 });

export const ProductOperationEvent = model('ProductOperationEvent', operationEventSchema);
