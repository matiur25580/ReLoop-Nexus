import { useCallback, useEffect, useState } from 'react';

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:4000/api/v1';
type Product = { _id: string; sku: string; name: string };
type Passport = { _id: string; productId: string; version: number; status: 'published' | 'revoked'; issuedAt: string };
type PublicData = { version: number; issuedAt: string; passport: { product: { sku: string; name: string; description: string | null; productType: string; brand: string | null; modelNumber: string | null; catalogRevision: number }; billOfMaterials: Array<{ componentCode: string; componentName: string; quantity: number; unitOfMeasure: string; material: null | { code: string; name: string; category: string; grade: string | null; unitOfMeasure: string; recycledContentPercent: number; renewableContentPercent: number; references: string[] } }>; suppliers: Array<{ code: string; name: string; category: string; status: string }>; lifecycle: Array<{ eventType: string; phaseBefore: string; phaseAfter: string; occurredAt: string; batchCode: string | null; reference: string | null; facility: null | { code: string; name: string; facilityType: string; country: string } }>; disclosure: string } };

async function request<T>(path: string, token?: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, { ...init, headers: { ...(init.body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}), ...init.headers } });
  if (!response.ok) {
    const body = await response.json().catch(() => ({})) as { error?: { message?: string } };
    throw new Error(body.error?.message ?? 'The request could not be completed.');
  }
  return response.json() as Promise<T>;
}

export default function DigitalPassportWorkspace({ organizationId, accessToken }: { organizationId: string; accessToken: string }) {
  const root = `/organizations/${organizationId}`;
  const [products, setProducts] = useState<Product[]>([]);
  const [passports, setPassports] = useState<Passport[]>([]);
  const [selectedProductId, setSelectedProductId] = useState('');
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [issuedToken, setIssuedToken] = useState('');

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const [p, d] = await Promise.all([
        request<{ items: Product[] }>(`${root}/catalog/products?limit=100&page=1&sort=name&order=asc`, accessToken),
        request<{ items: Passport[] }>(`${root}/passports`, accessToken),
      ]);
      setProducts(p.items); setPassports(d.items);
      setSelectedProductId(current => current || p.items[0]?._id || '');
    } catch (e) { setError(e instanceof Error ? e.message : 'Unable to load passports.'); }
    finally { setLoading(false); }
  }, [accessToken, root]);

  useEffect(() => { void load(); }, [load]);

  const publish = async () => {
    if (!selectedProductId) return;
    setBusyId('publish'); setError(''); setNotice(''); setIssuedToken('');
    try {
      const result = await request<{ passport: Passport; publicToken: string }>(`${root}/passports/publish`, accessToken, { method: 'POST', body: JSON.stringify({ productId: selectedProductId }) });
      setIssuedToken(result.publicToken);
      setNotice(`Passport version ${result.passport.version} published. Copy the token now; it will not be shown again.`);
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : 'Unable to publish passport.'); }
    finally { setBusyId(''); }
  };

  const revoke = async (id: string) => {
    setBusyId(id); setError(''); setNotice('');
    try {
      await request(`${root}/passports/${id}/revoke`, accessToken, { method: 'POST' });
      setNotice('Passport access revoked.'); await load();
    } catch (e) { setError(e instanceof Error ? e.message : 'Unable to revoke passport.'); }
    finally { setBusyId(''); }
  };

  return <section className="registry-section passport-section">
    <div className="registry-heading"><div><p className="eyebrow">PUBLIC PROVENANCE</p><h2>Digital Product Passports</h2><p className="muted">Publish a versioned public snapshot of product identity, material composition and lifecycle records.</p></div></div>
    <div className="registry-toolbar">
      <label className="lifecycle-product-select">Product to publish
        <select value={selectedProductId} onChange={e => setSelectedProductId(e.target.value)}><option value="">Choose a product</option>{products.map(p => <option key={p._id} value={p._id}>{p.sku} · {p.name}</option>)}</select>
      </label>
      <button className="registry-primary" disabled={!selectedProductId || busyId === 'publish'} onClick={() => void publish()}>{busyId === 'publish' ? 'Publishing…' : 'Publish new version'}</button>
    </div>
    {error && <p className="form-error" role="alert">{error}</p>}
    {notice && <p className="registry-notice" role="status">{notice}</p>}
    {issuedToken && <div className="passport-token"><strong>One-time public token</strong><code>{issuedToken}</code><p className="muted">Public page: {window.location.origin}/passport/{issuedToken} · API: {API_BASE}/public/passports/{issuedToken}</p></div>}
    {loading ? <p className="muted">Loading passport records…</p> : <div className="registry-list">
      {!passports.length && <p className="muted">No passports have been published for this organization.</p>}
      {passports.map(item => <article className="registry-card" key={item._id}>
        <div><span className="registry-code">VERSION {item.version}</span><h3>{products.find(p => p._id === item.productId)?.name ?? 'Product passport'}</h3><p className="muted">{new Date(item.issuedAt).toLocaleString()}</p></div>
        <div className="registry-actions"><span className={item.status === 'published' ? 'passport-status active' : 'passport-status'}>{item.status}</span>{item.status === 'published' && <button className="text-button" disabled={busyId === item._id} onClick={() => void revoke(item._id)}>{busyId === item._id ? 'Revoking…' : 'Revoke access'}</button>}</div>
      </article>)}
    </div>}
  </section>;
}

export function PublicPassportPage({ token }: { token: string }) {
  const [data, setData] = useState<PublicData | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    request<PublicData>(`/public/passports/${encodeURIComponent(token)}`).then(value => { if (active) setData(value); }).catch(e => { if (active) setError(e instanceof Error ? e.message : 'Passport unavailable.'); });
    return () => { active = false; };
  }, [token]);
  if (error) return <main className="passport-public shell"><p className="eyebrow">RELOOP NEXUS / VERIFICATION</p><h1>Passport unavailable.</h1><p className="muted">{error}</p></main>;
  if (!data) return <main className="passport-public shell"><p className="muted">Verifying published passport…</p></main>;
  const p = data.passport;
  return <main className="passport-public shell">
    <nav className="nav"><a className="brand" href="/"><span className="brand-mark">R</span><span>reloop<span className="brand-light">nexus</span></span></a><span className="nav-label">PUBLIC PRODUCT PASSPORT</span></nav>
    <section className="passport-public-hero"><p className="eyebrow">VERIFIED TOKEN / VERSION {data.version}</p><h1>{p.product.name}</h1><p className="hero-copy">{p.product.description || 'Published product identity and traceability snapshot.'}</p><div className="hero-meta"><span>SKU {p.product.sku}</span><i /><span>{p.product.productType.toUpperCase()}</span><i /><span>ISSUED {new Date(data.issuedAt).toLocaleDateString()}</span></div></section>
    <section className="passport-public-grid"><article><p className="eyebrow">PRODUCT IDENTITY</p><h2>{p.product.brand || 'Brand not specified'}</h2><p className="muted">Model: {p.product.modelNumber || 'Not specified'} · Catalog revision {p.product.catalogRevision}</p></article>
      <article><p className="eyebrow">BILL OF MATERIALS</p>{p.billOfMaterials.length ? p.billOfMaterials.map((line,i)=><div className="passport-line" key={i}><strong>{line.componentName}</strong><span>{line.quantity} {line.unitOfMeasure}</span><p className="muted">{line.componentCode} · {line.material ? `${line.material.name} · recycled ${line.material.recycledContentPercent}% · renewable ${line.material.renewableContentPercent}%` : 'Material details unavailable'}</p></div>) : <p className="muted">No bill of materials disclosed.</p>}</article>
      <article><p className="eyebrow">SUPPLY NETWORK</p>{p.suppliers.length ? p.suppliers.map(s=><p key={s.code}><strong>{s.name}</strong><span className="muted"> · {s.code} · {s.category}</span></p>) : <p className="muted">No supplier references disclosed.</p>}</article>
      <article><p className="eyebrow">LIFECYCLE HISTORY</p>{p.lifecycle.length ? p.lifecycle.map((event,i)=><div className="passport-line" key={i}><strong>{event.eventType.replaceAll('-', ' ')}</strong><span>{new Date(event.occurredAt).toLocaleString()}</span><p className="muted">{event.phaseBefore} → {event.phaseAfter}{event.batchCode ? ` · Batch ${event.batchCode}` : ''}{event.facility ? ` · ${event.facility.name} (${event.facility.country})` : ''}</p></div>) : <p className="muted">No lifecycle events disclosed.</p>}</article>
    </section>
    <p className="passport-disclosure">{p.disclosure}</p><footer><span>RELOOP NEXUS / DIGITAL PRODUCT PASSPORT</span><span>VERSIONED SNAPSHOT</span></footer>
  </main>;
}
