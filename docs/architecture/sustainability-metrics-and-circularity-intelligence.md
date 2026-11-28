# Milestone 10 — Sustainability Metrics & Circularity Intelligence

## Purpose
Expose explainable organization-level recovery indicators and product material-composition estimates using existing recovery records, material catalogue declarations and product bills of materials.

## API
Mounted at `/api/v1/organizations/:organizationId/sustainability`:
- `GET /summary?window=30|90|365|all&productSearch=...`
- Requires authentication, active organization membership and `product:read` permission.
- Organization scope is derived from the authenticated membership context. The client cannot select another tenant.

## Recovery metrics
Only recovery cases in `completed` state are included. The selected time window is applied to `recoveredAt`.
- Converted recovered mass: sum of material lines recorded in kg, g or tonnes, normalized to kg.
- Material circularity mass: reuse + remanufacture + recycle mass.
- Material diversion rate: material circularity mass divided by all converted recovered mass.
- Energy recovery and disposal remain visible as separate route totals but do not count as material circularity.
- Litre, square metre, cubic metre and piece quantities are not converted to mass. They are reported separately by route and unit.
- Material category totals use the tenant material catalogue category for each line; missing catalogue joins are shown as uncategorized.

## Product composition estimates
For each returned product (up to 50 matching products per request):
- Component mass estimate = catalogued component `massGrams` × BOM quantity.
- Only BOM lines expressed as `piece` or `set` are included in this calculation. Other units and components with unknown mass are excluded and counted as unknown lines.
- Recycled and renewable content percentages are weighted by component mass only when the material percentage was explicitly supplied or updated through the catalog API. Schema-default zero values are not treated as supplier declarations.
- Material records track explicit recycled/renewable declaration flags; legacy records without those flags are treated as undeclared.
- Coverage percentages disclose how much of the known BOM mass has a declared recycled/renewable content value.
- Product results are estimates from mutable catalog data, not product-specific laboratory measurements or verified supplier declarations.

## Methodology governance
- Methodology version: `1.0.0`.
- The response includes generation time, reporting window, formulas, conversion rules and explicit exclusions.
- Percentages are rounded to two decimal places.
- If no convertible mass exists, diversion rate is null rather than zero.
- Product search results are capped at 50 and the response indicates whether more matching products exist.

## Explicit non-claims and limitations
- No carbon-equivalent, avoided-emissions, energy-savings or water-savings values are calculated. No emission factors or lifecycle inventory are configured in this project.
- No product environmental footprint, life-cycle assessment, eco-label, regulatory conformity or sustainability certification is produced.
- Recovery quantities, routes and contamination statuses are operator-entered and not independently weighed or verified.
- Material recycled/renewable percentages are catalogue declarations, not independently audited evidence.
- No supplier-specific provenance assurance, chain-of-custody verification or third-party certification integration is implemented.
- No time-series snapshots are persisted; metrics are recalculated from current source records when requested.
- The product composition endpoint returns at most 50 products per request; this is not a full portfolio export facility.
- Database-backed tenant-isolation and aggregation performance tests should be added before production-scale deployment.

## Operational considerations
The aggregation is scoped by organization and completed recovery state. A compound organization/status/recoveredAt index supports the completed-recovery reporting window. Production rollout should verify compound indexes against actual query plans and consider scheduled snapshots or a reporting store if event volume grows substantially. Any future carbon calculation must introduce versioned, region/time/process-specific emission factors, source citations and uncertainty ranges before showing avoided-emissions claims.
