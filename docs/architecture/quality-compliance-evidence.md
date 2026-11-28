# Milestone 7 — Quality, Compliance & Evidence Management

## Scope
Tenant-scoped quality inspections and compliance assessments linked optionally to a product, supplier and/or facility. Cases contain explicit criteria, deterministic outcome metrics, a controlled review lifecycle, evidence-reference metadata and append-only audit events.

## Workflow
- Case types: `quality-inspection` and `compliance-assessment`.
- Status transitions: `draft → submitted → in-review → approved|rejected → closed`; submitted and in-review cases may also be closed where allowed by the API transition table.
- Approval is blocked unless at least one criterion exists and every criterion is assessed as pass or not-applicable. A failed or pending criterion prevents approval.
- Criteria can be updated only while draft or in review. Every criteria update is recorded in the audit event stream.
- Pass rate is deterministic: passed / (passed + failed + not-applicable), rounded to two decimal places. Pending criteria are excluded from the denominator and separately reported.

## Tenant and authorization boundaries
- Organization scope comes from the authenticated membership middleware; the API ignores client-supplied organization IDs.
- Product, supplier and facility references are checked against the active organization before case creation.
- Every case and audit query is scoped by organization ID.
- Existing product read/write permissions guard case access and mutation.

## Evidence integration boundary
- This milestone records evidence metadata and opaque storage references only. It does not accept file bytes, issue upload credentials, proxy uploads, or expose public URLs.
- Evidence references must be opaque non-URL identifiers; media type is allowlisted, size is capped at 25 MiB, and SHA-256 metadata is syntax-validated.
- Evidence is always marked `unverified-reference`. A metadata record does not prove that an object exists, that its checksum matches, or that its contents are authentic.
- A trusted object-storage integration must create and verify the object, compute the checksum server-side, enforce malware scanning/access controls/retention, and only then issue a reference. Do not accept client assertions as proof of verification.

## Audit and data integrity
- QualityAuditEvent records case creation, workflow transitions, criteria changes and evidence references. Event fields are immutable at the Mongoose schema layer; no update/delete API is exposed.
- This is application-level append-only behavior, not tamper-proof/WORM storage. Database roles, retention controls and immutable backup policy are deployment responsibilities.

## Limitations / next hardening
- Add database-backed tests for cross-tenant access, workflow races, evidence reference authorization and audit immutability.
- Add atomic/optimistic concurrency control for simultaneous review actions.
- Add trusted object-storage integration, server-side checksum verification, malware scanning and signed/short-lived access flows.
- Regulatory standards and certification claims require jurisdiction-specific mapping and competent review. A case outcome is an internal workflow result, not legal certification or proof of regulatory compliance.
