# Milestone 5 — Product Lifecycle & Genealogy Engine

## Purpose
Record a tenant-scoped, chronological product history from manufacturing through assembly, quality release, distribution, use, repair, refurbishment and end-of-life. The event ledger links product records to catalog components, suppliers and operational facilities.

## Data model
`ProductLifecycleEvent` is an append-only event record containing:
- organization and product references;
- event type, server-derived phase before/after, and occurrence timestamp;
- optional component, supplier and facility references;
- batch/lot code, external reference, custody destination and operator notes;
- authenticated actor and persistence timestamps.

The API exposes no update or delete route for lifecycle events. Mongoose immutable fields provide an application-level guard; they are not a substitute for database-level write restrictions or tamper-evident storage.

## Phase transition rules
- `untracked → manufactured → assembled → quality-approved → in-transit → in-use`
- `in-use → under-repair → in-use`
- `in-use → refurbished → under-repair → in-use`
- `in-use/refurbished → retired → recycled`
- A custody transfer preserves the current phase and is disallowed before tracking begins or after retirement/recycling.

The server derives phase values; clients cannot submit tenant, actor, or phase fields. An event earlier than the most recent event timestamp is rejected. Assembly requires at least one component reference. Custody transfer requires a destination custodian.

## API
All routes are mounted below `/api/v1/organizations/:organizationId/lifecycle` and require authenticated organization membership plus the relevant product permission.
- GET `/events` — paginated tenant event feed; optional `productId` and `eventType` filters.
- GET `/products/:productId/timeline` — chronological event history for a tenant-owned product.
- POST `/products/:productId/events` — append a validated event.

Pagination defaults to 25 and is capped at 100. Product, component, facility and supplier references are verified against the active organization before insertion. The frontend adds a product selector, event composer and chronological timeline.

## Security and integrity
- Organization scope is derived from authenticated membership middleware, never request-body tenant identifiers.
- Product and referenced entities are looked up with organization scope.
- Read and write operations use the existing `product:read` and `product:write` permissions.
- Event fields are immutable in the Mongoose schema; no API mutation endpoint is provided.
- State transitions are derived on the server and invalid transitions return HTTP 409.

## Validation boundaries and follow-up work
- Unit tests cover event payload validation, tenant-field rejection, required genealogy/custody fields and deterministic phase transitions.
- Database-backed integration tests for tenant isolation, event ordering under concurrent writes, and append-only database permissions remain required.
- The current last-event read followed by insert is not a concurrency-safe sequence allocator. Production deployment should add transactional/serialized per-product event sequencing or optimistic concurrency control.
- This is traceability infrastructure, not a verified certification, regulatory compliance statement, cryptographic proof, or certified chain-of-custody service.
- Facility/supplier links are optional metadata; no external ERP, IoT, shipping or quality-system integrations are implied.
