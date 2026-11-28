import { model, Schema } from 'mongoose';

const componentSchema = new Schema({
  organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, immutable: true },
  componentCode: { type: String, required: true, trim: true, uppercase: true, maxlength: 40 },
  name: { type: String, required: true, trim: true, maxlength: 160 },
  description: { type: String, trim: true, maxlength: 2000 },
  category: { type: String, enum: ['mechanical', 'electrical', 'packaging', 'structural', 'textile', 'chemical', 'other'], required: true },
  materialId: { type: Schema.Types.ObjectId, ref: 'Material', required: true },
  supplierId: { type: Schema.Types.ObjectId, ref: 'Supplier', default: null },
  massGrams: { type: Number, min: 0 },
  status: { type: String, enum: ['active', 'under-review', 'inactive'], default: 'under-review' },
  createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true, immutable: true },
  updatedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
}, { timestamps: true, strict: 'throw' });
componentSchema.index({ organizationId: 1, componentCode: 1 }, { unique: true });
componentSchema.index({ organizationId: 1, materialId: 1, status: 1 });
export const Component = model('Component', componentSchema);
