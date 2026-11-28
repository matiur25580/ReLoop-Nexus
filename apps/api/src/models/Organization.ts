import { model, models, Schema } from 'mongoose';

const organizationSchema = new Schema({
  name: { type: String, required: true, trim: true, maxlength: 140 },
  slug: { type: String, required: true, unique: true, lowercase: true, index: true },
  createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  status: { type: String, enum: ['active', 'suspended'], default: 'active', required: true },
}, { timestamps: true });

export const Organization = models.Organization ?? model('Organization', organizationSchema);
