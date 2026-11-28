import { model, Schema } from 'mongoose';

const integrationConnectionSchema = new Schema({
  organizationId: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, immutable: true },
  name: { type: String, required: true, trim: true, maxlength: 120 },
  providerType: { type: String, enum: ['erp','plm','wms','shipping','recycler','object-storage','webhook','other'], required: true },
  externalSystem: { type: String, trim: true, maxlength: 120 },
  status: { type: String, enum: ['planned','configured','paused','retired'], default: 'planned', required: true },
  authenticationMode: { type: String, enum: ['none','api-key-reference','oauth-reference','managed-identity','other'], default: 'none', required: true },
  secretReference: { type: String, trim: true, maxlength: 180, select: false },
  scopes: { type: [String], default: [], validate: [(items: string[]) => items.length <= 30, 'At most 30 scopes are allowed.'] },
  notes: { type: String, trim: true, maxlength: 1000 },
  createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true, immutable: true },
  updatedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
}, { timestamps: true, strict: 'throw', optimisticConcurrency: true });

integrationConnectionSchema.index({ organizationId: 1, status: 1, providerType: 1, updatedAt: -1 });
integrationConnectionSchema.index({ organizationId: 1, name: 1 }, { unique: true });

export const IntegrationConnection = model('IntegrationConnection', integrationConnectionSchema);
