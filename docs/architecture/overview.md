# Architecture overview

## Milestone 1 boundary

This milestone establishes the delivery skeleton only. It does not yet implement authentication, tenant membership, product records, supplier records, lifecycle events, digital passports, or sustainability calculations.

## Runtime topology

- React/Vite web client communicates with the versioned Express API.
- Express validates process configuration before startup and connects to MongoDB through Mongoose.
- MongoDB runs locally through Docker Compose with a persistent named volume.
- API middleware provides security headers, an explicit CORS origin, bounded JSON parsing, and request logging.

## Architectural constraints for later milestones

1. Derive tenant scope from verified server-side identity and membership, never from an untrusted request body or query parameter.
2. Keep lifecycle history append-only; corrections should be represented as compensating events with actor and timestamp metadata.
3. Keep evidence storage behind an adapter. Persist metadata and opaque object references, not public filesystem paths.
4. Make sustainability calculations versioned and explainable, preserving input provenance and calculation timestamps.
5. Keep public passport verification separate from authenticated enterprise APIs and expose only explicitly approved fields.

## Initial API

- GET /api/v1/health — process health response.

A later milestone will add dependency-aware readiness and operational probes.
