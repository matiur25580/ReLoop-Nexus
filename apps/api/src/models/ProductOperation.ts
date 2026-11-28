import { model, Schema } from 'mongoose';

const operationSchema = new Schema({
  organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, immutable: true },
  operationCode: { type: String, required: true, trim: true, uppercase: true, maxlength: 60 },
  operationType: { type: String, enum: ['shipment', 'service', 'return'], required: true, immutable: true },
  productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true, immutable: true },
  facilityId: { type: Schema.Types.ObjectId, ref: 'Facility', default: null },
  supplierId: { type: Schema.Types.ObjectId, ref: 'Supplier', default: null },
  status: { type: String, required: true, enum: ['pending','packed','dispatched','in-transit','delivered','opened','triaged','in-repair','waiting-parts','repaired','resolved','requested','authorized','received','inspected','restocked','refurbished','recycled','rejected','cancelled'] },
  priority: { type: String, enum: ['low','normal','high','urgent'], default: 'normal' },
  carrier: { type: String, trim: true, maxlength: 120 },
  trackingReference: { type: String, trim: true, maxlength: 120 },
  origin: { type: String, trim: true, maxlength: 240 },
  destination: { type: String, trim: true, maxlength: 240 },
  scheduledAt: { type: Date, default: null },
  completedAt: { type: Date, default: null },
  warrantyEndsAt: { type: Date, default: null },
  issueSummary: { type: String, trim: true, maxlength: 1000 },
  diagnosis: { type: String, trim: true, maxlength: 2000 },
  resolution: { type: String, trim: true, maxlength: 2000 },
  returnReason: { type: String, trim: true, maxlength: 1000 },
  disposition: { type: String, enum: ['restocked','refurbished','recycled','rejected'], default: null },
  notes: { type: String, trim: true, maxlength: 2000 },
  createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true, immutable: true },
  updatedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
}, { timestamps: true, strict: 'throw', optimisticConcurrency: true });

operationSchema.index({ organizationId: 1, operationCode: 1 }, { unique: true });
operationSchema.index({ organizationId: 1, operationType: 1, status: 1, updatedAt: -1 });
operationSchema.index({ organizationId: 1, productId: 1, createdAt: -1 });
operationSchema.index({ organizationId: 1, trackingReference: 1 }, { sparse: true });

export const ProductOperation = model('ProductOperation', operationSchema);
