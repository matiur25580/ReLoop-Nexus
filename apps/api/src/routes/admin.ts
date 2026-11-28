import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { asyncHandler, HttpError } from '../lib/http.js';
import { authenticate } from '../middleware/authenticate.js';
import { requireOrganizationMembership, requireOrganizationPermission } from '../middleware/organizationAccess.js';
import { Organization } from '../models/Organization.js';
import { Membership } from '../models/Membership.js';
import { Supplier } from '../models/Supplier.js';
import { Facility } from '../models/Facility.js';
import { Material } from '../models/Material.js';
import { Component } from '../models/Component.js';
import { Product } from '../models/Product.js';
import { DigitalProductPassport } from '../models/DigitalProductPassport.js';
import { ProductLifecycleEvent } from '../models/ProductLifecycleEvent.js';
import { QualityCase } from '../models/QualityCase.js';
import { ProductOperation } from '../models/ProductOperation.js';
import { RecoveryCase } from '../models/RecoveryCase.js';
import { RegistryAuditEvent } from '../models/RegistryAuditEvent.js';
import { CatalogAuditEvent } from '../models/CatalogAuditEvent.js';
import { QualityAuditEvent } from '../models/QualityAuditEvent.js';
import { ProductOperationEvent } from '../models/ProductOperationEvent.js';
import { RecoveryEvent } from '../models/RecoveryEvent.js';
import { IntegrationConnection } from '../models/IntegrationConnection.js';
import { IntegrationAuditEvent } from '../models/IntegrationAuditEvent.js';

const router = Router({ mergeParams: true });
router.use(authenticate, requireOrganizationMembership);

const organizationScope = (req: Express.Request) => {
  const id = req.organizationContext?.organizationId;
  const actorId = req.auth?.userId;
  if (!id || !actorId) throw new HttpError(401, 'ORGANIZATION_CONTEXT_REQUIRED', 'An authenticated organization context is required.');
  return { organizationId: new mongoose.Types.ObjectId(id), actorUserId: new mongoose.Types.ObjectId(actorId) };
};

const integrationInputBase = z.object({
  name: z.string().trim().min(2).max(120),
  providerType: z.enum(['erp','plm','wms','shipping','recycler','object-storage','webhook','other']),
  externalSystem: z.string().trim().max(120).optional(),
  authenticationMode: z.enum(['none','api-key-reference','oauth-reference','managed-identity','other']).default('none'),
  secretReference: z.string().trim().min(3).max(180).regex(/^vault\/[a-zA-Z0-9_./:-]+$/).optional(),
  scopes: z.array(z.string().trim().min(1).max(80)).max(30).default([]),
  notes: z.string().trim().max(1000).optional(),
}).strict();
const integrationInput = integrationInputBase.superRefine((value, ctx) => {
  if (value.authenticationMode !== 'none' && !value.secretReference && !['managed-identity','other'].includes(value.authenticationMode)) {
    ctx.addIssue({ code: 'custom', path: ['secretReference'], message: 'A vault reference is required for this authentication mode.' });
  }
  if (value.authenticationMode === 'none' && value.secretReference) {
    ctx.addIssue({ code: 'custom', path: ['secretReference'], message: 'A secret reference is not valid when authentication mode is none.' });
  }
});
const integrationUpdateBase = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  externalSystem: z.string().trim().max(120).optional(),
  authenticationMode: z.enum(['none','api-key-reference','oauth-reference','managed-identity','other']).optional(),
  secretReference: z.string().trim().min(3).max(180).regex(/^vault\/[a-zA-Z0-9_./:-]+$/).optional(),
  scopes: z.array(z.string().trim().min(1).max(80)).max(30).optional(),
  notes: z.string().trim().max(1000).optional(),
  status: z.enum(['planned','configured','paused','retired']).optional(),
}).strict();
const integrationUpdate = integrationUpdateBase.superRefine((value, ctx) => {
  if (value.authenticationMode !== undefined && value.authenticationMode !== 'none' && !value.secretReference && !['managed-identity','other'].includes(value.authenticationMode)) {
    ctx.addIssue({ code: 'custom', path: ['secretReference'], message: 'Provide a vault reference when changing to this authentication mode.' });
  }
  if (value.authenticationMode === 'none' && value.secretReference) {
    ctx.addIssue({ code: 'custom', path: ['secretReference'], message: 'A secret reference is not valid when authentication mode is none.' });
  }
});
const listQuery = z.object({ limit: z.coerce.number().int().min(1).max(100).default(25) });

router.get('/overview', requireOrganizationPermission('organization:read'), asyncHandler(async (req, res) => {
  const { organizationId } = organizationScope(req);
  const [organization, activeMembers, suspendedMembers, suppliers, facilities, materials, components, products, passports, lifecycleEvents, qualityCases, operations, recoveryCases, integrations] = await Promise.all([
    Organization.findById(organizationId).select('name slug status createdAt').lean(),
    Membership.countDocuments({ organizationId, status: 'active' }),
    Membership.countDocuments({ organizationId, status: 'suspended' }),
    Supplier.countDocuments({ organizationId }),
    Facility.countDocuments({ organizationId }),
    Material.countDocuments({ organizationId }),
    Component.countDocuments({ organizationId }),
    Product.countDocuments({ organizationId }),
    DigitalProductPassport.countDocuments({ organizationId, status: 'published' }),
    ProductLifecycleEvent.countDocuments({ organizationId }),
    QualityCase.countDocuments({ organizationId }),
    ProductOperation.countDocuments({ organizationId }),
    RecoveryCase.countDocuments({ organizationId }),
    IntegrationConnection.countDocuments({ organizationId, status: { $ne: 'retired' } }),
  ]);
  if (!organization) throw new HttpError(404, 'ORGANIZATION_NOT_FOUND', 'The organization was not found.');
  const [qualityByStatus, operationsByType, recoveryByStatus, productsByStatus] = await Promise.all([
    QualityCase.aggregate([{ $match: { organizationId } }, { $group: { _id: '$status', count: { $sum: 1 } } }]),
    ProductOperation.aggregate([{ $match: { organizationId } }, { $group: { _id: '$operationType', count: { $sum: 1 } } }]),
    RecoveryCase.aggregate([{ $match: { organizationId } }, { $group: { _id: '$status', count: { $sum: 1 } } }]),
    Product.aggregate([{ $match: { organizationId } }, { $group: { _id: '$lifecycleStatus', count: { $sum: 1 } } }]),
  ]);
  const toMap = (rows: Array<{ _id: string; count: number }>) => Object.fromEntries(rows.map(row => [row._id, row.count]));
  res.json({
    generatedAt: new Date().toISOString(),
    organization,
    access: { activeMembers, suspendedMembers },
    registry: { suppliers, facilities },
    catalog: { materials, components, products, productsByStatus: toMap(productsByStatus) },
    traceability: { publishedPassports: passports, lifecycleEvents },
    assurance: { qualityCases, qualityByStatus: toMap(qualityByStatus) },
    operations: { total: operations, byType: toMap(operationsByType) },
    recovery: { total: recoveryCases, byStatus: toMap(recoveryByStatus) },
    integrations: { registrations: integrations },
    dataBoundary: 'Operational counts are derived from current tenant records; this overview is not an external-system health check or a compliance attestation.',
  });
}));

router.get('/activity', requireOrganizationPermission('organization:read'), asyncHandler(async (req, res) => {
  const { organizationId } = organizationScope(req);
  const { limit } = listQuery.parse(req.query);
  const [registry, catalog, lifecycle, quality, operations, recovery, integrations] = await Promise.all([
    RegistryAuditEvent.find({ organizationId }).sort({ occurredAt: -1, _id: -1 }).limit(limit + 1).select('actorUserId entityType entityId action changedFields occurredAt').lean(),
    CatalogAuditEvent.find({ organizationId }).sort({ occurredAt: -1, _id: -1 }).limit(limit + 1).select('actorUserId entityType entityId action changedFields occurredAt').lean(),
    ProductLifecycleEvent.find({ organizationId }).sort({ occurredAt: -1, _id: -1 }).limit(limit + 1).select('actorUserId productId eventType phaseBefore phaseAfter occurredAt').lean(),
    QualityAuditEvent.find({ organizationId }).sort({ occurredAt: -1, _id: -1 }).limit(limit + 1).select('actorUserId qualityCaseId action occurredAt').lean(),
    ProductOperationEvent.find({ organizationId }).sort({ occurredAt: -1, _id: -1 }).limit(limit + 1).select('actorUserId operationId action fromStatus toStatus occurredAt').lean(),
    RecoveryEvent.find({ organizationId }).sort({ occurredAt: -1, _id: -1 }).limit(limit + 1).select('actorUserId recoveryCaseId action fromStatus toStatus occurredAt').lean(),
    IntegrationAuditEvent.find({ organizationId }).sort({ occurredAt: -1, _id: -1 }).limit(limit + 1).select('actorUserId integrationId action changedFields occurredAt').lean(),
  ]);
  const events = [
    ...registry.map(e => ({ id: String(e._id), domain: 'registry', action: e.action, entityType: e.entityType, entityId: String(e.entityId), actorUserId: String(e.actorUserId), occurredAt: e.occurredAt, changedFields: e.changedFields })),
    ...catalog.map(e => ({ id: String(e._id), domain: 'catalog', action: e.action, entityType: e.entityType, entityId: String(e.entityId), actorUserId: String(e.actorUserId), occurredAt: e.occurredAt, changedFields: e.changedFields })),
    ...lifecycle.map(e => ({ id: String(e._id), domain: 'lifecycle', action: e.eventType, entityType: 'product', entityId: String(e.productId), actorUserId: String(e.actorUserId), occurredAt: e.occurredAt, phaseBefore: e.phaseBefore, phaseAfter: e.phaseAfter })),
    ...quality.map(e => ({ id: String(e._id), domain: 'quality', action: e.action, entityType: 'quality-case', entityId: String(e.qualityCaseId), actorUserId: String(e.actorUserId), occurredAt: e.occurredAt })),
    ...operations.map(e => ({ id: String(e._id), domain: 'operations', action: e.action, entityType: 'operation', entityId: String(e.operationId), actorUserId: String(e.actorUserId), occurredAt: e.occurredAt, fromStatus: e.fromStatus, toStatus: e.toStatus })),
    ...recovery.map(e => ({ id: String(e._id), domain: 'recovery', action: e.action, entityType: 'recovery-case', entityId: String(e.recoveryCaseId), actorUserId: String(e.actorUserId), occurredAt: e.occurredAt, fromStatus: e.fromStatus, toStatus: e.toStatus })),
    ...integrations.map(e => ({ id: String(e._id), domain: 'integrations', action: e.action, entityType: 'integration', entityId: String(e.integrationId), actorUserId: String(e.actorUserId), occurredAt: e.occurredAt, changedFields: e.changedFields })),
  ].sort((a,b) => new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime());
  const hasMore = events.length > limit;
  res.json({ items: events.slice(0, limit), limit, hasMore, note: 'Activity includes only recorded events from the supported domain audit streams.' });
}));

router.get('/integrations', requireOrganizationPermission('organization:read'), asyncHandler(async (req, res) => {
  const { organizationId } = organizationScope(req);
  const { limit } = listQuery.parse(req.query);
  const items = await IntegrationConnection.find({ organizationId, status: { $ne: 'retired' } })
    .select('+secretReference').sort({ updatedAt: -1, _id: -1 }).limit(limit).lean();
  res.json({ items: items.map(({ secretReference, ...item }) => ({ ...item, hasSecretReference: Boolean(secretReference) })), limit });
}));

router.post('/integrations', requireOrganizationPermission('organization:update'), asyncHandler(async (req, res) => {
  const input = integrationInput.parse(req.body);
  const { organizationId, actorUserId } = organizationScope(req);
  const connection = await IntegrationConnection.create({ ...input, organizationId, createdBy: actorUserId, updatedBy: actorUserId });
  await IntegrationAuditEvent.create({ organizationId, integrationId: connection._id, actorUserId, action: 'created', changedFields: Object.keys(input) });
  const { secretReference, ...safeIntegration } = connection.toObject();
  res.status(201).json({ integration: { ...safeIntegration, hasSecretReference: Boolean(secretReference) } });
}));

router.patch('/integrations/:integrationId', requireOrganizationPermission('organization:update'), asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.integrationId)) throw new HttpError(400, 'INVALID_INTEGRATION_ID', 'A valid integration ID is required.');
  const input = integrationUpdate.parse(req.body);
  if (!Object.keys(input).length) throw new HttpError(400, 'EMPTY_UPDATE', 'At least one mutable field is required.');
  const { organizationId, actorUserId } = organizationScope(req);
  const connection = await IntegrationConnection.findOne({ _id: req.params.integrationId, organizationId, status: { $ne: 'retired' } }).select('+secretReference');
  if (!connection) throw new HttpError(404, 'INTEGRATION_NOT_FOUND', 'The integration registration was not found.');
  const nextAuthenticationMode = input.authenticationMode ?? connection.authenticationMode;
  const nextSecretReference = input.secretReference ?? connection.secretReference;
  if (['api-key-reference','oauth-reference'].includes(nextAuthenticationMode) && !nextSecretReference) {
    throw new HttpError(400, 'VAULT_REFERENCE_REQUIRED', 'A vault reference is required for the selected authentication mode.');
  }
  if (nextAuthenticationMode === 'none' && nextSecretReference) {
    throw new HttpError(400, 'UNEXPECTED_VAULT_REFERENCE', 'Remove the vault reference before disabling authentication.');
  }
  Object.assign(connection, input, { updatedBy: actorUserId });
  await connection.save();
  await IntegrationAuditEvent.create({ organizationId, integrationId: connection._id, actorUserId, action: input.status === 'paused' ? 'paused' : input.status === 'retired' ? 'retired' : 'updated', changedFields: Object.keys(input) });
  const { secretReference, ...safeIntegration } = connection.toObject();
  res.json({ integration: { ...safeIntegration, hasSecretReference: Boolean(secretReference) } });
}));

router.delete('/integrations/:integrationId', requireOrganizationPermission('organization:update'), asyncHandler(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.integrationId)) throw new HttpError(400, 'INVALID_INTEGRATION_ID', 'A valid integration ID is required.');
  const { organizationId, actorUserId } = organizationScope(req);
  const connection = await IntegrationConnection.findOneAndUpdate(
    { _id: req.params.integrationId, organizationId, status: { $ne: 'retired' } },
    { $set: { status: 'retired', updatedBy: actorUserId } },
    { new: true },
  );
  if (!connection) throw new HttpError(404, 'INTEGRATION_NOT_FOUND', 'The integration registration was not found.');
  await IntegrationAuditEvent.create({ organizationId, integrationId: connection._id, actorUserId, action: 'retired', changedFields: ['status'] });
  res.status(204).end();
}));

export { router as adminRouter, integrationInput, integrationUpdate };
