# Milestone 8 — Distribution, Service, Repair & Returns

## Scope
Tenant-scoped product operations covering outbound shipment tracking, after-sales service and repair cases, and reverse-logistics returns. Every operation is linked to a product in the active organization and may optionally reference an organization-owned facility or supplier.

## Workflows

### Shipment
`pending → packed → dispatched → in-transit → delivered`
- Pending and packed shipments may be cancelled.
- Shipment creation requires a destination.
- Carrier, tracking reference, origin, destination and scheduled time are operational metadata, not proof of carrier events or delivery.

### Service and repair
`opened → triaged → in-repair ↔ waiting-parts → repaired → resolved`
- New cases require an issue summary.
- Diagnosis can be recorded as work progresses.
- A resolution summary is required before a case can be resolved.
- Rejected and cancelled terminal paths are available from the triage stage.

### Returns
`requested → authorized → in-transit → received → inspected → restocked|refurbished|recycled|rejected`
- Return creation requires a reason.
- A disposition must be selected when inspection is completed.
- A terminal disposition can only follow inspection.

## API
Mounted at `/api/v1/organizations/:organizationId/operations`:
- `GET /` — tenant-scoped list, filter, search, sort and pagination.
- `POST /` — create a shipment, service case or return.
- `GET /:operationId` — operation detail and chronological event history.
- `PATCH /:operationId/status` — validated state transition and optional diagnosis/resolution/disposition metadata.
- `GET /:operationId/events` — read-only event history.

All endpoints require authentication and active organization membership. Organization scope is derived from server-side membership middleware; request bodies cannot set organization, actor, status or audit fields. Product, supplier and facility references are validated against the same organization. Existing product read/write permissions are reused for access control.

## Data integrity and audit
- ProductOperation has organization-scoped unique operation codes and indexes for workflow queues, product history and tracking reference lookup.
- ProductOperationEvent captures creation and status transitions with actor, prior/next status and timestamp. Event fields are immutable at the Mongoose schema layer; no update/delete endpoint is exposed.
- The event ledger is application-level append-only, not tamper-proof/WORM storage.
- Mongoose optimistic concurrency is enabled on the operation document so stale concurrent saves fail rather than silently overwriting a newer state. A production rollout should additionally use a transaction/outbox strategy so state changes and event writes cannot diverge if event persistence fails.

## Explicit limitations
- Carrier/parcel provider APIs, webhooks, proof-of-delivery documents and live tracking are not integrated.
- Warranty end dates are stored as metadata; automated warranty entitlement, claim adjudication and SLA timers are not implemented.
- Repair parts consumption, technician scheduling, service-level analytics and customer notifications are future work.
- Returns do not yet create inventory ledger movements; restock/refurbish/recycle are workflow outcomes only.
- No payment/refund processing, external ERP integration or reverse-carrier integration is included.
- Tenant-isolation and concurrent transition integration tests against a real MongoDB instance remain necessary.
- This is operational workflow software, not a carrier guarantee, warranty determination, or verified recycling certificate.
