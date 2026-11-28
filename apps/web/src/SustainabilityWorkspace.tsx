import { useCallback, useEffect, useState } from 'react';

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:4000/api/v1';
type RouteMetric = { route: string; quantityKg: number };
type Unconverted = { route: string; unitOfMeasure: string; quantity: number };
type ProductMetric = {
  productId: string; sku: string; name: string; productType: string;
  knownBillOfMaterialsMassGrams: number;
  recycledContentEstimatePercent: number | null; recycledContentCoveragePercent: number;
  renewableContentEstimatePercent: number | null; renewableContentCoveragePercent: number;
  unknownMassComponents: number; estimationBasis: string;
};
type Summary = {
  methodologyVersion: string; generatedAt: string; reportingWindow: string;
  recovery: {
    completedCaseCount: number; totalMassKg: number; materialCircularityKg: number;
    diversionRatePercent: number | null; routes: RouteMetric[];
    unconvertedQuantities: Unconverted[]; materialCategories: Array<{ category: string; quantityKg: number }>;
  };
  products: { total: number; returned: number; truncated: boolean; items: ProductMetric[] };
  methodology: { recoveryScope: string; diversionRate: string; massConversion: string; productComposition: string; exclusions: string[] };
};

async function fetchSummary(path: string, token: string): Promise<Summary> {
  const response = await fetch(`${API_BASE}${path}`, { headers: { Authorization: `Bearer ${token}` } });
  if (!response.ok) {
    const body = await response.json().catch(() => ({})) as { error?: { message?: string } };
    throw new Error(body.error?.message ?? 'Unable to load sustainability metrics.');
  }
  return response.json() as Promise<Summary>;
}
const label = (value: string) => value.replaceAll('-', ' ');
const number = (value: number) => new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 }).format(value);

export default function SustainabilityWorkspace({ organizationId, accessToken }: { organizationId: string; accessToken: string }) {
  const [windowDays, setWindowDays] = useState('365');
  const [productSearch, setProductSearch] = useState('');
  const [summary, setSummary] = useState<Summary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showMethodology, setShowMethodology] = useState(false);

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const params = new URLSearchParams({ window: windowDays });
      if (productSearch.trim()) params.set('productSearch', productSearch.trim());
      setSummary(await fetchSummary(`/organizations/${organizationId}/sustainability/summary?${params.toString()}`, accessToken));
    } catch (e) { setError(e instanceof Error ? e.message : 'Unable to load sustainability metrics.'); }
    finally { setLoading(false); }
  }, [accessToken, organizationId, productSearch, windowDays]);

  useEffect(() => { void load(); }, [load]);

  const maxRoute = Math.max(1, ...(summary?.recovery.routes.map(item => item.quantityKg) ?? []));
  return <section className="registry-section sustainability-section">
    <div className="registry-heading sustainability-heading">
      <div><p className="eyebrow">CIRCULARITY / PERFORMANCE INTELLIGENCE</p><h2>Sustainability & circularity metrics</h2><p className="muted">Explainable recovery indicators and catalog-based product composition estimates.</p></div>
      <label className="sustainability-window">Reporting window<select value={windowDays} onChange={e => setWindowDays(e.target.value)}><option value="30">Last 30 days</option><option value="90">Last 90 days</option><option value="365">Last 365 days</option><option value="all">All time</option></select></label>
    </div>
    {error && <p className="form-error" role="alert">{error}</p>}
    {loading && <p className="muted">Calculating organization metrics…</p>}
    {!loading && summary && <>
      <div className="sustainability-metrics">
        <article><span>Completed recovery cases</span><strong>{number(summary.recovery.completedCaseCount)}</strong><small>Completed in selected period</small></article>
        <article><span>Converted recovered mass</span><strong>{number(summary.recovery.totalMassKg)} <em>kg</em></strong><small>kg, g and tonnes only</small></article>
        <article><span>Material circularity mass</span><strong>{number(summary.recovery.materialCircularityKg)} <em>kg</em></strong><small>Reuse + remanufacture + recycle</small></article>
        <article><span>Material diversion rate</span><strong>{summary.recovery.diversionRatePercent === null ? '—' : `${number(summary.recovery.diversionRatePercent)}%`}</strong><small>Based on converted recovered mass</small></article>
      </div>
      <div className="sustainability-grid">
        <article className="sustainability-panel">
          <div className="sustainability-panel-heading"><div><h3>Recovery route breakdown</h3><p className="muted">Mass by completed recovery route</p></div><span className="registry-code">KG</span></div>
          {summary.recovery.routes.length ? <div className="sustainability-bars">{summary.recovery.routes.map(item => <div className="sustainability-bar-row" key={item.route}>
            <div><span>{label(item.route)}</span><strong>{number(item.quantityKg)} kg</strong></div><div className="sustainability-track"><i style={{ width: `${(item.quantityKg / maxRoute) * 100}%` }} /></div>
          </div>)}</div> : <p className="muted">No completed recovery mass recorded for this period.</p>}
          {summary.recovery.unconvertedQuantities.length > 0 && <div className="sustainability-unconverted"><strong>Non-mass quantities (not converted)</strong>{summary.recovery.unconvertedQuantities.map((item,index) => <span key={index}>{label(item.route)} · {number(item.quantity)} {item.unitOfMeasure}</span>)}</div>}
        </article>
        <article className="sustainability-panel">
          <div className="sustainability-panel-heading"><div><h3>Recovered material categories</h3><p className="muted">Mass by material catalogue category</p></div></div>
          {summary.recovery.materialCategories.length ? summary.recovery.materialCategories.map(item => <div className="sustainability-category" key={item.category}><span>{label(item.category)}</span><strong>{number(item.quantityKg)} kg</strong></div>) : <p className="muted">No categorized recovered mass available.</p>}
        </article>
      </div>
      <div className="sustainability-product-heading"><div><p className="eyebrow">PRODUCT COMPOSITION / ESTIMATES</p><h3>Product material intelligence</h3><p className="muted">Mass-weighted catalog estimates from available bill-of-materials component data.</p></div><input aria-label="Search products" value={productSearch} onChange={e => setProductSearch(e.target.value)} placeholder="Search SKU or product" /></div>
      {summary.products.truncated && <p className="muted">Showing the first 50 matching products. Refine the search to find a specific product.</p>}
      <div className="sustainability-product-list">{summary.products.items.length ? summary.products.items.map(product => <article className="sustainability-product" key={product.productId}>
        <div className="sustainability-product-title"><div><span className="registry-code">{product.sku}</span><h4>{product.name}</h4></div><span className="quality-status">{label(product.productType)}</span></div>
        <div className="sustainability-product-stats">
          <div><span>Known BOM mass</span><strong>{number(product.knownBillOfMaterialsMassGrams)} g</strong></div>
          <div><span>Recycled content estimate</span><strong>{product.recycledContentEstimatePercent === null ? 'Not available' : `${number(product.recycledContentEstimatePercent)}%`}</strong><small>{number(product.recycledContentCoveragePercent)}% mass coverage</small></div>
          <div><span>Renewable content estimate</span><strong>{product.renewableContentEstimatePercent === null ? 'Not available' : `${number(product.renewableContentEstimatePercent)}%`}</strong><small>{number(product.renewableContentCoveragePercent)}% mass coverage</small></div>
          <div><span>Unknown mass lines</span><strong>{number(product.unknownMassComponents)}</strong></div>
        </div>
      </article>) : <p className="muted">No products matched this search or no products are registered yet.</p>}</div>
      <div className="sustainability-methodology">
        <button type="button" className="text-button" onClick={() => setShowMethodology(value => !value)}>{showMethodology ? 'Hide methodology & limitations' : 'View methodology & limitations'} <span aria-hidden="true">{showMethodology ? '−' : '+'}</span></button>
        {showMethodology && <div className="sustainability-methodology-body">
          <p><strong>Methodology version:</strong> {summary.methodologyVersion} · <strong>Generated:</strong> {new Date(summary.generatedAt).toLocaleString()}</p>
          <p>{summary.methodology.recoveryScope}</p><p>{summary.methodology.diversionRate}</p><p>{summary.methodology.massConversion}</p><p>{summary.methodology.productComposition}</p>
          <strong>Explicit exclusions</strong><ul>{summary.methodology.exclusions.map(item => <li key={item}>{item}</li>)}</ul>
        </div>}
      </div>
    </>}
  </section>;
}
