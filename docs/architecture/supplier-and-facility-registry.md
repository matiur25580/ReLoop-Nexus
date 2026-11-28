# Milestone 3 — Supplier & Facility Registry

## Scope
Introduces organization-scoped supplier and facility records. Every registry query is constrained by the authenticated organization context populated by the membership middleware; the API never accepts an organization identifier from request bodies or query parameters.

## Supplier records
Supplier code (unique within an organization), display/legal name, category, lifecycle status, contact details, country/address, notes, creator/updater, and timestamps. Supported categories: manufacturer, distributor, raw-material provider, service provider, recycler, and other.

## Facility records
Facility code (unique within an organization), optional supplier relationship, facility type, lifecycle status, country/region/city/address, optional latitude/longitude pair, notes, creator/updater, and timestamps. Supplier references are verified against the active organization before create/update.

## API
All routes require a bearer access token and active organization membership:
- GET/POST /api/v1/organizations/:organizationId/suppliers
- GET/PATCH/DELETE /api/v1/organizations/:organizationId/suppliers/:supplierId
- GET/POST /api/v1/organizations/:organizationId/facilities
- GET/PATCH/DELETE /api/v1/organizations/:organizationId/facilities/:facilityId

List endpoints support page/limit (maximum 100), search, status, category/type, sort field, and order. DELETE is a soft archive (status becomes inactive). Create/update/archive actions append immutable registry audit events. Audit events are not currently exposed through a read API.

## Security and data integrity
- Tenant scope comes exclusively from authenticated membership context.
- Supplier/facility lookups and mutations include organizationId in the database filter.
- Compound unique indexes prevent duplicate supplier/facility codes within a tenant.
- Strict Mongoose schemas reject unknown fields; Zod rejects unknown request fields.
- Cross-tenant supplier references are rejected.
- Coordinates are range-checked and must be supplied as a pair.
- No file upload endpoint is introduced; evidence storage remains a separate secure adapter boundary.

## Validation limitations
The included unit tests exercise input-boundary invariants. End-to-end MongoDB tenant-isolation tests, audit-event read/retention controls, and deployment-level index migration verification remain required before production rollout.
