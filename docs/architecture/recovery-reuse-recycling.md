# Milestone 9 — Recovery, Reuse & Recycling Management

## Purpose
Connect product returns and end-of-life records to a controlled recovery assessment. Record which catalogued materials are expected to be reused, remanufactured, recycled, sent to energy recovery, or disposed of. The workflow is tenant-scoped and links back to the product, optional qualifying return operation, facility, components and material catalogue.

## Recovery workflow
`assessment → approved → processing → completed`
- Assessment may be rejected or cancelled.
- Approved cases may enter processing or be cancelled.
- Processing cases may complete or be cancelled.
- Completed, rejected and cancelled are terminal states.
- Completion is blocked until every material line is explicitly marked `clear`. Lines marked not assessed, requires treatment or contaminated block completion.

## Material recovery record
Each case has one or more material lines. Authorized users can update contamination/quality assessment while the case is in assessment or processing; each change is recorded in the event history:
- Tenant-owned material catalogue reference.
- Positive recovered quantity in the exact unit configured on the material.
- Recovery route: reuse, remanufacture, recycle, energy recovery, disposal.
- Quality grade (A/B/C/ungraded).
- Contamination status (not assessed, clear, requires treatment, contaminated).
- Optional operational notes.

Optional component references and facility references must belong to the active organization. Optional source operation must be a qualifying return for the same product and tenant.

## API
Mounted at `/api/v1/organizations/:organizationId/recovery`:
- `GET /` — tenant-scoped list, status/route/product filtering, search, sort and pagination.
- `POST /` — create a recovery assessment and material plan.
- `GET /:recoveryId` — recovery detail and event history.
- `PATCH /:recoveryId/status` — validated workflow transition.\n- `PATCH /:recoveryId/materials/:lineId` — update contamination/quality assessment while the case is in assessment or processing.
- `GET /:recoveryId/events` — chronological event history.

Every endpoint requires authentication and active organization membership. Organization scope and actor identity are server-derived. Client payloads cannot set tenant, actor or initial status. Product, component, material, facility and source-return references are validated against the same organization. Existing product read/write permissions are reused.

## Data integrity
- Recovery codes are unique within an organization.
- Query indexes support organization/status, product history and source-return lookups.
- Recovery cases use optimistic concurrency to reject stale concurrent updates.
- RecoveryEvent captures creation and status transitions; event fields are Mongoose-immutable and no event update/delete route is exposed. This is application-level append-only behavior, not tamper-proof/WORM storage.
- A transaction/outbox is still required to guarantee state and event persistence are atomic under process or database failure.

## Explicit limitations
- No physical weighing, material sensor, sorting-line or facility-scale integration.
- No inventory/warehouse stock movements or financial valuation is created by recovered quantities.
- No verified recycler, downstream processor, chain-of-custody or recycling certificate integration.
- No life-cycle assessment, carbon/energy savings calculation, regulatory determination or circularity certification.
- Recovery route and contamination status are operator-entered records, not independent verification.
- No automated transformation of return dispositions into recovery cases; users create the assessment and link a qualifying return.
- Database-backed tenant-isolation and concurrency integration tests remain necessary.
