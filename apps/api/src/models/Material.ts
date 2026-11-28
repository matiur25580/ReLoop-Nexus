import { model, Schema } from 'mongoose';

const materialSchema = new Schema({
  organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, immutable: true },
  materialCode: { type: String, required: true, trim: true, uppercase: true, maxlength: 40 },
  name: { type: String, required: true, trim: true, maxlength: 160 },
  category: { type: String, enum: ['metal', 'polymer', 'textile', 'glass', 'paper', 'wood', 'chemical', 'electronic', 'other'], required: true },
  grade: { type: String, trim: true, maxlength: 80 },
  description: { type: String, trim: true, maxlength: 2000 },
  recycledContentPercent: { type: Number, min: 0, max: 100, default: 0 },
  renewableContentPercent: { type: Number, min: 0, max: 100, default: 0 },
  recycledContentDeclared: { type: Boolean, default: false },
  renewableContentDeclared: { type: Boolean, default: false },
  densityKgM3: { type: Number, min: 0 },
  unitOfMeasure: { type: String, enum: ['kg', 'g', 'tonne', 'litre', 'm2', 'm3', 'piece'], required: true },
  regulatoryReferences: { type: [String], default: [] },
  status: { type: String, enum: ['active', 'under-review', 'inactive'], default: 'under-review' },
  createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true, immutable: true },
  updatedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
}, { timestamps: true, strict: 'throw' });
materialSchema.index({ organizationId: 1, materialCode: 1 }, { unique: true });
materialSchema.index({ organizationId: 1, category: 1, status: 1, name: 1 });
export const Material = model('Material', materialSchema);
