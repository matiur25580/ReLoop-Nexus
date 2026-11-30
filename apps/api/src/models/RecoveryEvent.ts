import { model, Schema } from 'mongoose';

const recoveryEventSchema = new Schema({
  organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, immutable: true },
  recoveryCaseId: { type: Schema.Types.ObjectId, ref: 'RecoveryCase', required: true, immutable: true },
  actorUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true, immutable: true },
  action: { type: String, enum: ['created','status-changed','material-recorded','note-added'], required: true, immutable: true },
  fromStatus: { type: String, maxlength: 32, immutable: true },
  toStatus: { type: String, maxlength: 32, immutable: true },
  details: { type: Schema.Types.Mixed, default: {}, immutable: true },
  occurredAt: { type: Date, required: true, default: Date.now, immutable: true },
}, { timestamps: true, versionKey: false, strict: 'throw' });

recoveryEventSchema.index({ organizationId: 1, recoveryCaseId: 1, occurredAt: 1, _id: 1 });
recoveryEventSchema.index({ organizationId: 1, action: 1, occurredAt: -1 });

export const RecoveryEvent = model('RecoveryEvent', recoveryEventSchema);
