import { model, Schema } from 'mongoose';

const recoveredMaterialSchema = new Schema({
  materialId: { type: Schema.Types.ObjectId, ref: 'Material', required: true },
  quantity: { type: Number, required: true, min: 0.000001 },
  unitOfMeasure: { type: String, enum: ['kg','g','tonne','litre','m2','m3','piece'], required: true },
  recoveryRoute: { type: String, enum: ['reuse','remanufacture','recycle','energy-recovery','disposal'], required: true },
  qualityGrade: { type: String, enum: ['A','B','C','ungraded'], default: 'ungraded' },
  contaminationStatus: { type: String, enum: ['not-assessed','clear','requires-treatment','contaminated'], default: 'not-assessed' },
  notes: { type: String, trim: true, maxlength: 500 },
}, { _id: true, strict: 'throw' });

const recoveryCaseSchema = new Schema({
  organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, immutable: true },
  recoveryCode: { type: String, required: true, trim: true, uppercase: true, maxlength: 60 },
  productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true, immutable: true },
  sourceOperationId: { type: Schema.Types.ObjectId, ref: 'ProductOperation', default: null, immutable: true },
  facilityId: { type: Schema.Types.ObjectId, ref: 'Facility', default: null },
  componentIds: { type: [{ type: Schema.Types.ObjectId, ref: 'Component' }], default: [] },
  reason: { type: String, required: true, trim: true, maxlength: 1000 },
  status: { type: String, enum: ['assessment','approved','processing','completed','rejected','cancelled'], default: 'assessment', required: true },
  recoveryMaterials: { type: [recoveredMaterialSchema], default: [] },
  recoveredAt: { type: Date, default: null },
  notes: { type: String, trim: true, maxlength: 2000 },
  createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true, immutable: true },
  updatedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
}, { timestamps: true, strict: 'throw', optimisticConcurrency: true });

recoveryCaseSchema.index({ organizationId: 1, recoveryCode: 1 }, { unique: true });
recoveryCaseSchema.index({ organizationId: 1, status: 1, updatedAt: -1 });
recoveryCaseSchema.index({ organizationId: 1, status: 1, recoveredAt: -1 });
recoveryCaseSchema.index({ organizationId: 1, productId: 1, createdAt: -1 });
recoveryCaseSchema.index({ organizationId: 1, sourceOperationId: 1 });

export const RecoveryCase = model('RecoveryCase', recoveryCaseSchema);
