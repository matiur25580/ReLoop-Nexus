# Milestone 11 — Enterprise Analytics, Integration Governance & Administration

## API surface
Mounted at `/api/v1/organizations/:organizationId/admin`.

- `GET /overview`: organization-scoped operational counts and status distributions.
- `GET /activity?limit=25`: unified recent activity from registry, catalog, lifecycle, quality, operations, recovery and integration audit streams.
- `GET /integrations?limit=25`: list non-retired connector registrations without exposing vault reference values.
- `POST /integrations`: register a connector governance record.
- `PATCH /integrations/:integrationId`: update metadata, status or vault reference using optimistic concurrency.
- `DELETE /integrations/:integrationId`: soft-retire a connector registration.

All endpoints require authentication and active organization membership. Overview, activity and integration reads require `organization:read`; connector creation, update and retirement require `organization:update` (owner/admin roles in the current permission map). Organization scope is resolved from verified membership context, never from a body-supplied tenant ID.

## Organization analytics
The overview reports counts for active/suspended memberships, suppliers, facilities, materials, components, products, published digital passports, lifecycle events, quality cases, operations, recovery cases and non-retired integration registrations. It also returns current product lifecycle, quality workflow, operation type and recovery workflow distributions.

These values are live counts over current records. They are not persisted snapshots, throughput/latency SLAs, connector health measurements, financial KPIs or compliance attestations.

## Activity feed
The activity endpoint merges the latest recorded events from the existing domain audit streams and sorts them by occurrence time. It emits only safe event metadata (domain, action, entity identifier, actor identifier, timestamp and selected status/field names). Arbitrary event details, evidence references, notes, credentials and request payloads are not returned.

Each source is queried with a bounded limit; the combined feed is capped at the requested limit (1–100). `hasMore` indicates that at least one additional merged event was available at query time. This is a bounded recent-activity feed, not a complete export or tamper-proof audit archive.

## Integration governance registry
A registration describes a planned/configured external connector category (ERP, PLM, WMS, shipping, recycler, object storage, webhook or other), external system label, auth mode, requested scopes, notes and lifecycle status (planned/configured/paused/retired).

- The registry stores no API keys, passwords, OAuth tokens, webhook signing secrets or client secrets.
- Credential-backed auth modes accept only an opaque reference beginning with `vault/`; the reference value is never returned by API responses. Responses expose only `hasSecretReference`.
- Vault references are metadata, not proof that a secret exists or can be retrieved.
- Status `configured` is an operator-managed declaration, not a successful connection test.
- Retiring a record does not revoke credentials or delete secrets in an external vault.
- Connector changes create append-only application audit events.

## Explicit integration boundary
This milestone does not implement outbound HTTP requests, webhooks, OAuth handshakes, scheduled synchronization, message queues, retries, data mapping, remote health checks, secret retrieval, credential rotation or external data transfer. No user-provided destination URL is accepted, avoiding an SSRF-capable arbitrary callback mechanism. Provider-specific connectors require a separate implementation, network policy, secret-manager integration and contract tests.

## Validation and remaining work
- Focused validation tests cover provider/auth modes, vault-reference requirements, untrusted tenant/actor/status fields, scope bounds and update restrictions.
- No local typecheck, build or test execution is claimed unless separately reported.
- Database-backed tenant isolation, role-permission integration tests, audit retention/immutability controls, activity-feed load testing and connector provider contract tests remain outstanding.
- Aggregation query plans and supporting indexes should be reviewed with production-like data before scale-up.
