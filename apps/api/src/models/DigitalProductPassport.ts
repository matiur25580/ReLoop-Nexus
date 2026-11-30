import { model, Schema } from 'mongoose';

const passportSchema = new Schema({
  organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, immutable: true, index: true },
  productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true, immutable: true },
  version: { type: Number, required: true, min: 1, immutable: true },
  status: { type: String, enum: ['published', 'revoked'], required: true, default: 'published' },
  tokenHash: { type: String, required: true, unique: true, immutable: true, select: false },
  snapshot: { type: Schema.Types.Mixed, required: true, immutable: true },
  issuedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true, immutable: true },
  issuedAt: { type: Date, required: true, immutable: true },
  revokedAt: { type: Date, default: null },
  revokedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
}, { timestamps: true, versionKey: false, strict: 'throw' });

passportSchema.index({ organizationId: 1, productId: 1, version: -1 }, { unique: true });
passportSchema.index({ organizationId: 1, status: 1, issuedAt: -1 });

export const DigitalProductPassport = model('DigitalProductPassport', passportSchema);
