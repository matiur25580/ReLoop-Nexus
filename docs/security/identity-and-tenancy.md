# Identity, sessions, and tenant isolation

## Identity

- Passwords are hashed with bcryptjs (work factor 12); plaintext passwords are never persisted.
- Access tokens are short-lived JWTs. The API secret must be at least 32 characters; production rejects the local development fallback.
- Refresh tokens are random opaque values. Only SHA-256 hashes are stored in MongoDB.
- Refresh rotates the token: the prior session is revoked before a replacement session is issued.
- The refresh token is delivered in an HttpOnly, SameSite=Lax cookie; production cookies are Secure.
- Logout revokes the presented refresh session and clears the cookie.
- Registration and login are rate-limited; authentication responses are marked no-store.

## Organizations and roles

- Registration creates an organization and an owner membership for the first user.
- Membership roles are owner, admin, and member.
- Organization access is resolved from the authenticated user plus an active membership record.
- Organization IDs in URL paths are selectors only; the server verifies membership before returning organization data.
- Members can read organization metadata and membership information; owner/admin can manage organization and product permissions as defined in the permission map.

## Tenant isolation

Every tenant-bound route must use the authenticated identity and active membership guard before reading or mutating tenant data. Never use a client-supplied organization ID as authorization evidence. Future domain services must accept a server-verified organization context and include it in every database query.

## Current scope and limitations

This milestone provides account registration/login, refresh rotation, logout, profile, organization listing and membership-guarded organization detail. It does not yet implement invitations, password reset, MFA, SSO, audit-event persistence, or domain-specific product permissions enforcement.
