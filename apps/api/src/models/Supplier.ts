import { model, Schema } from 'mongoose';

const supplierSchema = new Schema({
  organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, immutable: true },
  supplierCode: { type: String, required: true, trim: true, uppercase: true, maxlength: 40 },
  name: { type: String, required: true, trim: true, maxlength: 160 },
  legalName: { type: String, trim: true, maxlength: 180 },
  category: { type: String, enum: ['manufacturer', 'distributor', 'raw-material-provider', 'service-provider', 'recycler', 'other'], required: true },
  status: { type: String, enum: ['active', 'under-review', 'inactive', 'suspended'], default: 'under-review', required: true },
  email: { type: String, trim: true, lowercase: true, maxlength: 254 },
  phone: { type: String, trim: true, maxlength: 40 },
  website: { type: String, trim: true, maxlength: 240 },
  country: { type: String, trim: true, uppercase: true, maxlength: 2 },
  address: { type: String, trim: true, maxlength: 500 },
  notes: { type: String, trim: true, maxlength: 2000 },
  createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true, immutable: true },
  updatedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
}, { timestamps: true, strict: 'throw' });
supplierSchema.index({ organizationId:  1, supplierCode: 1 }, { unique: true });
supplierSchema.index({ organizationId: 1, status: 1, category: 1, createdAt: -1 });
supplierSchema.index({ organizationId: 1, name: 1 });
export const Supplier = model('Supplier', supplierSchema);
