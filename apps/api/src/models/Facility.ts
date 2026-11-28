import { model, Schema } from 'mongoose';

const facilitySchema = new Schema({
  organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, immutable: true },
  supplierId: { type: Schema.Types.ObjectId, ref: 'Supplier', default: null },
  facilityCode: { type: String, required: true, trim: true, uppercase: true, maxlength: 40 },
  name: { type: String, required: true, trim: true, maxlength: 160 },
  facilityType: { type: String, enum: ['manufacturing', 'warehouse', 'distribution', 'recycling', 'repair', 'office', 'other'], required: true },
  status: { type: String, enum: ['active', 'under-review', 'inactive', 'suspended'], default: 'under-review', required: true },
  country: { type: String, trim: true, uppercase: true, maxlength: 2, required: true },
  region: { type: String, trim: true, maxlength: 120 },
  city: { type: String, trim: true, maxlength: 120 },
  address: { type: String, trim: true, maxlength: 500 },
  latitude: { type: Number, min: -90, max: 90 },
  longitude: { type: Number, min: -180, max: 180 },
  notes: { type: String, trim: true, maxlength: 2000 },
  createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true, immutable: true },
  updatedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
}, { timestamps: true, strict: 'throw' });
facilitySchema.index({ organizationId: 1, facilityCode: 1 }, { unique: true });
facilitySchema.index({ organizationId: 1, status: 1, facilityType: 1, createdAt: -1 });
facilitySchema.index({ organizationId: 1, supplierId: 1 });
facilitySchema.index({ organizationId: 1, name: 1 });
export const Facility = model('Facility', facilitySchema);
