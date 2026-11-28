# Architecture overview

## Implemented runtime boundary

ReLoop Nexus is a TypeScript MERN modular monolith. The React/Vite web client communicates with a versioned Express API. Express validates runtime configuration, verifies access tokens and active organization membership, and uses Mongoose to persist tenant-scoped records in MongoDB. Docker Compose provides local development services.

## Identity and tenant context

The API verifies the access token and active membership before attaching organization context to the request. Supplier, facility, material, component and product routes scope database queries to that server-derived organization. Organization identifiers in route paths are checked against the authenticated user's membership; they are not trusted as authorization by themselves.

## Domain modules

- Identity: users, organizations, memberships, password hashing, access tokens and refresh sessions.
- Registry: suppliers and facilities with tenant-local codes, relationship checks, pagination and audit events.
- Catalog: materials, components and finished products. Components reference tenant-owned materials and optional suppliers; products reference tenant-owned components and suppliers.
- Audit: registry and catalog changes record actor, entity, action and changed fields.

## Architectural constraints

1. Tenant scope must always come from verified server-side identity and active membership.
2. Cross-tenant references must be rejected before writes.
3. Registry/catalog history must remain attributable; destructive changes use soft archival or explicit future lifecycle events.
4. Evidence storage must remain behind a secure storage adapter. Persist metadata and opaque object references, not public filesystem paths.
5. Public passport verification must be separated from authenticated enterprise APIs and expose only explicitly approved fields.
6. Sustainability calculations must be versioned, explainable and preserve source provenance; operator-entered values are not independently verified claims.

## Current API capabilities

- Health and readiness endpoints.
- Registration, login, refresh rotation, logout and authenticated profile/organization access.
- Organization membership and permission middleware.
- Supplier and facility list/create/update/archive APIs.
- Material, component and product list/create/update/archive APIs with tenant-validated references.

See the module-specific documents for route contracts, constraints and known limitations.

## Verification status

Unit tests cover schema validation, permissions, token behavior and registry/catalog rules; CI runs typecheck, tests and build. MongoDB-backed cross-tenant integration tests, index migration verification, backup/restore exercises and production security review remain required before real operational use.
