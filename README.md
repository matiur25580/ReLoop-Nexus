# ReLoop Nexus

**Enterprise Product Lifecycle, Digital Passport & Circular Economy Intelligence Platform**

ReLoop Nexus is a multi-tenant product lifecycle platform for manufacturers, suppliers, distributors, and sustainability teams. It connects supplier and facility records with material, component, and finished-product catalogs to establish a structured foundation for evidence-backed product provenance and Digital Product Passports.

> **Project status:** Milestones 1–4 are implemented on the default branch: TypeScript MERN foundation, enterprise identity and tenant membership, supplier/facility registry, and material/component/product catalog. Product genealogy, append-only lifecycle events, public passport verification, quality/compliance evidence, and circularity workflows remain planned. This is not a production-certified compliance or sustainability system.

## Product goals

- Maintain organization-scoped supplier, facility, material, component, and product records.
- Connect components to material records and finished products to component bills of materials.
- Preserve creator/updater attribution and audit events for registry/catalog changes.
- Establish secure tenant boundaries before adding lifecycle and public-verification workflows.
- Avoid unsupported recycled-content, carbon, compliance, or sustainability claims; data is operator-entered and not independently verified.

## Delivered milestones

### 01 — Enterprise foundation
- npm workspaces with React, TypeScript, Vite, Express and MongoDB/Mongoose.
- Validated runtime configuration, health endpoint, security headers, explicit CORS and bounded request parsing.
- Docker Compose, ESLint, Prettier, Vitest and GitHub Actions CI.

### 02 — Identity and multi-tenancy
- bcrypt password hashing, short-lived access JWTs and rotating opaque refresh sessions.
- Organization provisioning, membership roles and active-membership verification.
- Server-derived organization context and permission-based access middleware.
- Authenticated organization workspace and session endpoints.

### 03 — Supplier and facility registry
- Tenant-scoped supplier and facility CRUD with organization-local unique codes.
- Supplier categories, lifecycle statuses, contact/location metadata and facility coordinate validation.
- Search, filtering, sorting and bounded pagination.
- Cross-tenant relationship checks, soft archival and immutable registry audit events.

### 04 — Materials, components and product catalog
- Tenant-scoped material catalog with category, grade, unit of measure and optional recycled/renewable content metadata.
- Component registry linked to material records and optional suppliers.
- Finished product catalog with SKU, product type, lifecycle status, supplier links and component quantity/BOM lines.
- Strict Zod input schemas, organization-local records, catalog audit events and validation tests.

## Architecture

- **Web:** React, TypeScript, Vite.
- **API:** Node.js, Express, TypeScript.
- **Persistence:** MongoDB and Mongoose.
- **Validation:** Zod at request boundaries.
- **Security:** bcrypt, JWT/refresh-session rotation, active membership checks and permission middleware.
- **Quality:** Vitest, Supertest, ESLint, Prettier and GitHub Actions.
- **Local infrastructure:** Docker Compose.

The implementation is a modular monolith. Domain boundaries are separated by routes, models, services and documentation; microservices are intentionally deferred until there is a demonstrated scaling need.

## Local development

Prerequisites: Node.js 20.11+, npm 10.2+ and Docker.

```bash
cp .env.example .env
docker compose up -d
npm install
npm run dev
```

Run quality checks:

```bash
npm run typecheck
npm run lint
npm test
npm run build
npm run format:check
```

## Security and data integrity

- Tenant-owned reads and writes must include the organization derived from authenticated membership.
- Client-supplied organization identifiers are selectors only and are checked against active membership.
- Supplier, facility, material, component and product references must resolve within the same tenant.
- Codes are unique within an organization; updates and archival preserve audit attribution.
- Evidence upload and public passport publication are not implemented in the current milestones.

## Roadmap

5. Product genealogy and append-only lifecycle event ledger.
6. Digital Product Passport with field-level public disclosure controls.
7. Quality, compliance and evidence metadata workflows.
8. Distribution, service, repair and returns.
9. Recovery, reuse, recycling and circularity workflows.
10. Versioned, explainable sustainability metrics with provenance.
11. Analytics, integrations and enterprise administration.
12. Security hardening, tenant-isolation integration tests, observability and release readiness.

## Production readiness boundary

The repository has automated unit/API tests and CI, but MongoDB-backed cross-tenant isolation, index migration, backup/restore, retention, object-storage security, privacy review and production deployment controls must be validated before handling real supplier or product compliance data.

## License

License selection is deferred until distribution and contribution expectations are defined.
