# Milestone 6 — Digital Product Passport

## Purpose
Publish a controlled, versioned public view of a product's catalog, bill of materials, material attributes, supplier references and recorded lifecycle events. Each publication is an immutable snapshot: later catalog or event changes require a new version.

## Publishing and lifecycle
- Authenticated organization members with `product:write` may publish a passport for a non-discontinued product.
- The API resolves product, component, material, supplier, facility and lifecycle references using the active server-derived organization context.
- Each publication receives a monotonically increasing product-scoped version and a cryptographically random public token. Only its SHA-256 hash is persisted; the raw token is returned once at publication.
- A published passport may be revoked. Revocation is terminal for that token; publish again to create a new version and token.
- Organization list responses omit both the token hash and the passport snapshot.

## Public verification boundary
- `GET /api/v1/public/passports/:token` returns only the stored public snapshot for an active token.
- The public response is read-only and sends `Cache-Control: no-store`.
- The snapshot intentionally excludes organization IDs, internal Mongo IDs, user identities, private notes, contact details, raw evidence links and internal custody names.
- Public tokens are bearer credentials: anyone holding a valid token can read that published snapshot. Treat them as confidential and distribute intentionally.

## Snapshot contents
Product identity and catalog revision; BOM component/material descriptors; supplier codes/names/categories/status; lifecycle event type, phase, timestamp, batch/reference and limited facility descriptors; issue timestamp and disclosure notice.

## Trust and compliance limitations
This feature publishes organization-supplied records. Regulatory reference labels are not certifications; recycled/renewable percentages are not independently verified; no carbon footprint or lifecycle assessment is calculated. The passport is not a regulatory compliance determination, cryptographic chain-of-custody proof, or standards-conformance claim.

## Remaining production hardening
- Add database-backed integration tests for tenant isolation, token revocation, publication concurrency and snapshot immutability.
- Add a transactional or atomic per-product version allocator to prevent concurrent publication version collisions.
- Add explicit retention, key rotation/expiry policy, public endpoint rate limiting/abuse monitoring and external evidence-storage integration before production exposure.
- Review privacy/legal disclosure requirements and align the snapshot schema with applicable jurisdictional Digital Product Passport standards before claiming conformance.
