import { model, Schema } from 'mongoose';

const lifecycleEventSchema = new Schema({
  organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, immutable: true },
  productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true, immutable: true },
  eventType: { type: String, enum: ['manufactured','assembled','quality-approved','dispatched','received','repair-opened','repair-completed','refurbished','retired','recycled','custody-transferred'], required: true, immutable: true },
  phaseBefore: { type: String, enum: ['untracked','manufactured','assembled','quality-approved','in-transit','in-use','under-repair','refurbished','retired','recycled'], required: true, immutable: true },
  phaseAfter: { type: String, enum: ['untracked','manufactured','assembled','quality-approved','in-transit','in-use','under-repair','refurbished','retired','recycled'], required: true, immutable: true },
  componentIds: { type: [{ type: Schema.Types.ObjectId, ref: 'Component' }], default: [], immutable: true },
  facilityId: { type: Schema.Types.ObjectId, ref: 'Facility', default: null, immutable: true },
  supplierId: { type: Schema.Types.ObjectId, ref: 'Supplier', default: null, immutable: true },
  batchCode: { type: String, trim: true, maxlength: 80, immutable: true },
  reference: { type: String, trim: true, maxlength: 120, immutable: true },
  fromCustodian: { type: String, trim: true, maxlength: 160, immutable: true },
  toCustodian: { type: String, trim: true, maxlength: 160, immutable: true },
  notes: { type: String, trim: true, maxlength: 2000, immutable: true },
  occurredAt: { type: Date, required: true, immutable: true },
  actorUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true, immutable: true },
}, { timestamps: true, versionKey: false, strict: 'throw' });

lifecycleEventSchema.index({ organizationId:  1, productId: 1, occurredAt: -1, _id: -1 });
lifecycleEventSchema.index({ organizationId: 1, eventType: 1, occurredAt: -1 });
lifecycleEventSchema.index({ organizationId: 1, batchCode: 1 });

export const ProductLifecycleEvent = model('ProductLifecycleEvent', lifecycleEventSchema);
