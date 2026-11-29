# ReLoop Nexus

**Enterprise Product Lifecycle, Digital Product Passport & Circular Economy Intelligence Platform**

ReLoop Nexus is a multi-tenant product lifecycle platform for manufacturers, suppliers, distributors, repair organizations, and recycling teams. It provides a structured foundation for supplier and facility records, material and component catalogs, product bills of materials, lifecycle provenance, quality evidence, service/returns, recovery workflows, and explainable circularity intelligence.

> **Important data and claims boundary:** ReLoop Nexus is a portfolio software project using synthetic/demo data. Operator-declared recycled/renewable content, supplier attributes, recovery records, and calculated indicators are not independently verified environmental claims, product certifications, regulated waste manifests, or legal compliance attestations. Do not use this project as a certified sustainability, regulatory, or product-compliance system.

## Current implementation status

As of November 29, 2026:

- **M1 — MERN TypeScript foundation:** integrated into `main`.
- **M2 — Enterprise identity and tenant access:** integrated into `main`.
- **M3 — Supplier and facility registry:** integrated into `main`.
- **M4 — Materials, components and product catalog:** integrated into `main`.
- **M5–M11 — Lifecycle genealogy, Digital Product Passport, quality/compliance evidence, distribution/service/returns, recovery/recycling, sustainability intelligence, analytics and integration governance:** developed in a stacked feature chain and currently proposed in [open draft PR #14](https://github.com/matiur25580/ReLoop-Nexus/pull/14). These milestones are **not yet integrated into `main`**.

The repository's current default branch is the M1–M4 baseline. PR #14 is based on `main` and contains the M5–M11 chain; its component milestone PRs were previously merged into their feature-branch parents, not into `main`. Keep this distinction when evaluating the project.

## Product goals

- Maintain organization-scoped supplier, facility, material, component, and product records.
- Connect components to material records and finished products to component bills of materials (BOMs).
- Preserve creator/updater attribution and registry/catalog audit events.
- Build product provenance from append-only lifecycle events and controlled product passport publication.
- Coordinate quality reviews, evidence references, distribution, service, repair, returns, and material recovery.
- Calculate explainable, versioned circularity indicators while retaining source coverage and unit-conversion gaps.
- Keep tenant boundaries and permission checks foundational to every domain module.

## Dashboard concept gallery

The 12 original SVGs below are **illustrative dashboard mockups**, not screenshots of a deployed application. All product codes, suppliers, quantities, percentages, statuses, and chart values are synthetic. Views representing M5–M11 are future-facing concepts corresponding to open draft PR #14 and are not available on `main`.

### 01. Circularity Command Center

Portfolio-level concept connecting supplier, catalog, lifecycle, quality, and recovery operations.

<img src="docs/readme-dashboard/01-circularity-command-center.svg" alt="Illustrative ReLoop Nexus circularity command center" width="100%" />

### 02. Supplier & Facility Network

Implemented organization-scoped supplier and facility registry with status, category, location, and relationship data.

<img src="docs/readme-dashboard/02-supplier-and-facility-network.svg" alt="Illustrative ReLoop Nexus supplier and facility network" width="100%" />

### 03. Material Intelligence Catalog

Implemented material catalog concept with categories, units, and operator-declared recycled/renewable composition metadata.

<img src="docs/readme-dashboard/03-material-intelligence-catalog.svg" alt="Illustrative ReLoop Nexus material intelligence catalog" width="100%" />

### 04. Product & Bill of Materials

Implemented finished-product catalog linked to component records, material definitions, suppliers, and BOM quantities.

<img src="docs/readme-dashboard/04-product-and-bom-workbench.svg" alt="Illustrative ReLoop Nexus product and bill of materials workspace" width="100%" />

### 05. Product Lifecycle & Genealogy

M5 concept in PR #14: chronological lifecycle events, custody transitions, and product/component genealogy.

<img src="docs/readme-dashboard/05-product-lifecycle-genealogy.svg" alt="Illustrative ReLoop Nexus product lifecycle and genealogy" width="100%" />

### 06. Digital Product Passport

M6 concept for versioned product snapshots and controlled public disclosure/verification.

<img src="docs/readme-dashboard/06-digital-product-passport.svg" alt="Illustrative ReLoop Nexus digital product passport" width="100%" />

### 07. Quality & Compliance Evidence

M7 concept for quality cases, deterministic criteria outcomes, review controls, and secure evidence references.

<img src="docs/readme-dashboard/07-quality-compliance-evidence.svg" alt="Illustrative ReLoop Nexus quality and compliance evidence" width="100%" />

### 08. Distribution, Service & Returns

M8 concept for shipment tracking metadata, after-sales service/repair cases, and reverse logistics.

<img src="docs/readme-dashboard/08-distribution-service-returns.svg" alt="Illustrative ReLoop Nexus distribution service and returns" width="100%" />

### 09. Recovery, Reuse & Recycling

M9 concept for material recovery assessment, route classification, quality grade, and contamination controls.

<img src="docs/readme-dashboard/09-recovery-reuse-recycling.svg" alt="Illustrative ReLoop Nexus recovery reuse and recycling" width="100%" />

### 10. Sustainability & Circularity Metrics

M10 concept for versioned indicators, source coverage, unit conversions, and explicit unknown quantities.

<img src="docs/readme-dashboard/10-sustainability-metrics.svg" alt="Illustrative ReLoop Nexus sustainability and circularity metrics" width="100%" />

### 11. Analytics & Integration Governance

M11 concept for organization-scoped activity, overview metrics, and connector governance using secret references rather than stored credentials.

<img src="docs/readme-dashboard/11-analytics-and-integration-governance.svg" alt="Illustrative ReLoop Nexus analytics and integration governance" width="100%" />

### 12. Provenance & Enterprise Audit

Concept for tenant governance, actor attribution, evidence provenance, and controlled public disclosure.

<img src="docs/readme-dashboard/12-provenance-and-enterprise-audit.svg" alt="Illustrative ReLoop Nexus provenance and enterprise audit" width="100%" />

## Implemented capabilities on main

### M1 — Enterprise foundation

- npm workspaces with separate API and web applications
- TypeScript modular monolith
- React 18 and Vite 6 web client
- Node.js and Express 4 API
- MongoDB 7 development service with Mongoose 8
- Validated runtime configuration, health endpoint, and centralized error handling
- Helmet, explicit credentialed CORS, bounded request parsing, and Pino HTTP logging
- Docker Compose for local MongoDB
- ESLint, Prettier, Vitest, TypeScript checks, and GitHub Actions CI

### M2 — Identity and multi-tenancy

- Account registration and login with bcryptjs password hashing (work factor 12)
- Short-lived signed access JWTs
- Random opaque refresh tokens; only SHA-256 hashes are stored
- Refresh rotation and logout revocation
- HttpOnly, SameSite=Lax refresh cookie; Secure in production
- Registration creates an organization and owner membership
- Organization membership verification and role-based permissions
- Server-derived organization context; organization IDs in URLs are selectors, not proof of authorization
- Rate-limited registration/login and no-store authentication responses

### M3 — Supplier & facility registry

- Tenant-scoped supplier and facility CRUD
- Organization-local unique supplier and facility codes
- Supplier category, legal/contact metadata, status, and location details
- Facility type, status, location, optional coordinates, and supplier relationship
- Search, status/category/type filters, allow-listed sorting, and bounded pagination (maximum 100)
- Cross-tenant supplier-reference validation
- Soft archival and append-only registry audit events
- Strict Zod request schemas and Mongoose schema/index constraints

### M4 — Materials, components & product catalog

- Tenant-scoped material catalog with category, grade, unit of measure, optional recycled/renewable percentages, density, and regulatory reference labels
- Component registry linked to material records and optional suppliers
- Finished product catalog with SKU, product type, lifecycle status, descriptive metadata, supplier references, and component BOM lines
- Positive BOM quantities with explicit units
- Tenant-local unique codes/SKUs and cross-tenant relationship validation
- Product revision marker on updates
- Soft archival/inactivation and catalog audit-event records
- Strict Zod schemas and bounded pagination/search/filter/sort

## Main-branch API surface

All routes use the `/api/v1` prefix.

| Method | Endpoint | Purpose |
| --- | --- | --- |
| GET | `/api/v1/health` | API health |
| POST | `/api/v1/auth/register` | Register user and provision organization |
| POST | `/api/v1/auth/login` | Authenticate |
| POST | `/api/v1/auth/refresh` | Rotate refresh session |
| POST | `/api/v1/auth/logout` | Revoke refresh session |
| GET | `/api/v1/auth/me` | Authenticated profile |
| GET | `/api/v1/organizations` | List current user's organizations |
| GET | `/api/v1/organizations/:organizationId` | Read membership-authorized organization |
| GET/POST | `/api/v1/organizations/:organizationId/suppliers` | List/create suppliers |
| GET/PATCH/DELETE | `/api/v1/organizations/:organizationId/suppliers/:supplierId` | Read/update/archive supplier |
| GET/POST | `/api/v1/organizations/:organizationId/facilities` | List/create facilities |
| GET/PATCH/DELETE | `/api/v1/organizations/:organizationId/facilities/:facilityId` | Read/update/archive facility |
| GET/POST | `/api/v1/organizations/:organizationId/catalog/materials` | List/create materials |
| GET/PATCH/DELETE | `/api/v1/organizations/:organizationId/catalog/materials/:materialId` | Read/update/archive material |
| GET/POST | `/api/v1/organizations/:organizationId/catalog/components` | List/create components |
| GET/PATCH/DELETE | `/api/v1/organizations/:organizationId/catalog/components/:componentId` | Read/update/archive component |
| GET/POST | `/api/v1/organizations/:organizationId/catalog/products` | List/create products |
| GET/PATCH/DELETE | `/api/v1/organizations/:organizationId/catalog/products/:productId` | Read/update/discontinue product |

Tenant-owned endpoints require a valid bearer access token and active organization membership. The server resolves the organization context and scopes data access; the URL's organization ID is never trusted by itself.

## M5–M11 feature chain — open draft PR #14

[PR #14: Milestones 5–11 — circular product lifecycle and analytics](https://github.com/matiur25580/ReLoop-Nexus/pull/14) contains the following stacked feature work. Its branch CI and dependency-security workflows have reported success for head `5a1a13a`, but the PR remains draft and the features are not on `main`.

| Milestone | Proposed capability | Status |
| --- | --- | --- |
| M5 | Product lifecycle event ledger and component genealogy | In open draft PR #14 |
| M6 | Versioned Digital Product Passport snapshots and public token verification/revocation | In open draft PR #14 |
| M7 | Quality/compliance cases, criteria review, evidence-reference metadata and audit | In open draft PR #14 |
| M8 | Shipment, service/repair, returns and operational status transitions | In open draft PR #14 |
| M9 | Recovery assessment, reuse/remanufacturing/recycling/disposal routing and contamination checks | In open draft PR #14 |
| M10 | Versioned circularity and product-composition estimates with unit/coverage transparency | In open draft PR #14 |
| M11 | Organization overview/activity APIs and integration connector governance | In open draft PR #14 |

### Important design boundaries in the proposed chain

- Lifecycle events are designed as append-only application records; Mongoose immutability is not database-level tamper-proof storage.
- Passport publication uses immutable version snapshots and hashed public tokens. Public disclosure is limited to explicitly selected fields.
- Quality evidence is reference metadata; it does not provide a general-purpose secure file-storage service.
- Shipment carrier/tracking values are operator-entered metadata, not proof of delivery or verified external carrier events.
- Recovery records and material routes do not constitute regulated waste manifests or verified recycling certificates.
- Sustainability indicators are deterministic estimates based on available declared data and supported unit conversions. Unknown/unconverted quantities and coverage gaps must remain visible.
- Integration registrations store secret references, not raw connector credentials; no external ERP/PLM/WMS connector should be assumed live merely because its governance record exists.

## Architecture

ReLoop Nexus is a TypeScript MERN modular monolith:

- **Web:** React 18, TypeScript, Vite 6.
- **API:** Node.js, Express 4, TypeScript.
- **Persistence:** MongoDB 7, Mongoose 8.
- **Validation:** Zod at request boundaries.
- **Identity:** bcryptjs, JWT access tokens, hashed opaque refresh sessions.
- **Security:** Helmet, CORS, rate limiting, active membership checks, permission middleware.
- **Observability:** Pino HTTP logging.
- **Quality:** Vitest, Supertest, ESLint, Prettier, TypeScript.
- **Infrastructure:** Docker Compose for local MongoDB, GitHub Actions CI and dependency-security audit.

Domain boundaries are separated through API routes, models, services, and architecture documents. Microservices are intentionally deferred until a demonstrated scaling need exists.

## Local development

### Prerequisites

- Node.js 20.11 or newer
- npm 10.2 or newer
- Docker Desktop / Docker Engine

### Install and configure

```bash
git clone https://github.com/matiur25580/ReLoop-Nexus.git
cd ReLoop-Nexus
cp .env.example .env
npm install
docker compose up -d
npm run dev
```

The root `.env.example` contains the following variables:

| Variable | Purpose | Development example |
| --- | --- | --- |
| `NODE_ENV` | Runtime mode | `development` |
| `API_HOST` | API bind host | `0.0.0.0` |
| `API_PORT` | API port | `4000` |
| `WEB_ORIGIN` | Trusted frontend origin | `http://localhost:5173` |
| `MONGODB_URI` | MongoDB connection | `mongodb://127.0.0.1:27017/reloop_nexus` |
| `LOG_LEVEL` | Pino log level | `info` |
| `VITE_API_BASE_URL` | Browser API base URL | `http://localhost:4000/api/v1` |
| `JWT_ACCESS_SECRET` | Access-token signing secret | Replace with a unique random secret of at least 32 characters |
| `ACCESS_TOKEN_TTL` | Access-token lifetime | `15m` |
| `REFRESH_TOKEN_TTL_DAYS` | Refresh-session lifetime | `7` |

Docker Compose starts the MongoDB service and persists its data in a named volume. The API and web applications are started through the npm workspace scripts.

### Local URLs

- Web application: `http://localhost:5173`
- API health: `http://localhost:4000/api/v1/health`
- MongoDB: `mongodb://127.0.0.1:27017/reloop_nexus`

### Quality checks

```bash
npm run typecheck
npm run lint
npm test
npm run build
npm run format:check
```

The CI workflow runs typecheck, build, and API tests. The dependency-security workflow audits dependency advisories. Inspect the run for the exact commit before treating a change as validated.

## Security, data integrity & production boundary

1. Resolve tenant context from verified access tokens and active database membership.
2. Scope every tenant-owned read, write, relationship lookup, aggregation, and export by the verified organization.
3. Reject cross-tenant supplier, facility, material, component, and product references.
4. Validate all request bodies with strict schemas and bound pagination/search inputs.
5. Keep audit and lifecycle history attributable; application-level append-only controls are not a substitute for independently protected storage.
6. Store evidence metadata and opaque storage references only; add binary upload through a dedicated secure storage adapter.
7. Preserve provenance, methodology version, coverage, and unknown quantities in sustainability calculations.
8. Never present operator declarations or calculated estimates as independently verified certification.

Before real operational use, validate MongoDB-backed tenant-isolation integration tests, index migration strategy, backup/restore, retention, object-storage security, privacy review, observability, incident response, and production deployment controls.

## Documentation

- [Architecture overview](docs/architecture/overview.md)
- [Supplier & facility registry](docs/architecture/supplier-and-facility-registry.md)
- [Materials, components & product catalog](docs/architecture/materials-components-product-catalog.md)
- [Identity & tenancy security](docs/security/identity-and-tenancy.md)

Further M5–M11 architecture notes are present in the open draft PR #14 and should be reviewed alongside that branch rather than assumed to be part of `main`.

## Contributing

The project uses dependency-ordered milestone branches and pull requests. M1–M4 are integrated on `main`; M5–M11 remain in open draft PR #14. Keep later milestones stacked on their correct dependency branch, update architecture docs with implementation changes, and verify tenant isolation and exact-head CI before integration.

## License

No license has been selected in the current repository. All rights remain with the repository owner unless a license is added.
