import { model, Schema } from 'mongoose';

const productComponentSchema = new Schema({
  componentId: { type: Schema.Types.ObjectId, ref: 'Component', required: true },
  quantity: { type: Number, required: true, min: 0.000001 },
  unitOfMeasure: { type: String, enum: ['piece', 'kg', 'g', 'metre', 'litre', 'set'], required: true },
}, { _id: false, strict: 'throw' });

const productSchema = new Schema({
  organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, immutable: true },
  sku: { type: String, required: true, trim: true, uppercase: true, maxlength: 50 },
  name: { type: String, required: true, trim: true, maxlength: 180 },
  description: { type: String, trim: true, maxlength: 3000 },
  productType: { type: String, enum: ['consumer', 'industrial', 'packaging', 'electronic', 'textile', 'other'], required: true },
  lifecycleStatus: { type: String, enum: ['draft', 'design', 'active', 'discontinued'], default: 'draft' },
  version: { type: Number, min: 1, default: 1, required: true },
  brand: { type: String, trim: true, maxlength: 120 },
  modelNumber: { type: String, trim: true, maxlength: 100 },
  components: { type: [productComponentSchema], default: [] },
  supplierIds: { type: [Schema.Types.ObjectId], ref: 'Supplier', default: [] },
  createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true, immutable: true },
  updatedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
}, { timestamps: true, strict: 'throw' });
productSchema.index({ organizationId: 1, sku: 1 }, { unique: true });
productSchema.index({ organizationId: 1, lifecycleStatus: 1, productType: 1, updatedAt: -1 });
productSchema.index({ organizationId: 1, name: 1 });
export const Product = model('Product', productSchema);
