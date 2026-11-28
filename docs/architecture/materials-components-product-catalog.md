# Milestone 4 — Materials, Components & Product Catalog

## Domain model
- **Material:** tenant-unique material code, category, grade, unit of measure, recycled/renewable content percentages, density and regulatory reference labels.
- **Component:** tenant-unique component code, category, required material reference, optional supplier reference and optional mass.
- **Product:** tenant-unique SKU, product type, lifecycle status, descriptive/brand/model metadata, version counter, component bill of materials (BOM), and supplier references.

## API
All endpoints are mounted below `/api/v1/organizations/:organizationId/catalog` and require authenticated active organization membership.
- GET/POST `/materials`; GET/PATCH/DELETE `/materials/:materialId`
- GET/POST `/components`; GET/PATCH/DELETE `/components/:componentId`
- GET/POST `/products`; GET/PATCH/DELETE `/products/:productId`

Lists support pagination (maximum 100), bounded literal search, category/status filters, and sorting. Material/component deletion is a soft transition to inactive; product deletion is a soft lifecycle transition to discontinued. Product updates increment the revision marker. BOM quantities must be positive and use an explicit unit. Supplier, material, and component references are verified against the active tenant before writes.

## Security and integrity
- Organization scope is derived from the authenticated membership middleware; no client organization ID is trusted.
- All direct document lookups and writes include organizationId.
- Compound unique indexes scope codes/SKUs to an organization.
- Strict Zod request schemas reject unknown fields.
- Catalog create/update/archive operations append immutable audit-event records.
- Material recycled/renewable percentages and physical quantities are bounded.

## Deliberate boundaries
This milestone does not claim certified lifecycle assessment, regulatory compliance, carbon-factor calculations, supplier attestations, or immutable product genealogy. Those belong to later quality/compliance and lifecycle milestones. Product version is a basic revision marker, not yet an immutable revision-history ledger.
