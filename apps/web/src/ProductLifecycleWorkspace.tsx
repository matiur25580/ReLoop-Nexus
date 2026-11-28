import { useCallback, useEffect, useState, type FormEvent } from 'react';

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:4000/api/v1';
type Product = { _id: string; sku: string; name: string };
type ComponentItem = { _id: string; componentCode: string; name: string };
type LifecycleEvent = {
  _id: string; eventType: string; phaseBefore: string; phaseAfter: string;
  occurredAt: string; notes?: string; batchCode?: string; reference?: string;
  toCustodian?: string; componentIds?: Array<ComponentItem | string>;
  facilityId?: { name: string; facilityCode: string } | null;
  supplierId?: { name: string; supplierCode: string } | null;
};
const eventTypes = ['manufactured','assembled','quality-approved','dispatched','received','repair-opened','repair-completed','refurbished','retired','recycled','custody-transferred'];

async function request<T>(path: string, token: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, { ...init, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}`, ...init?.headers } });
  if (!response.ok) {
    const body = await response.json().catch(() => null) as { error?: { message?: string } } | null;
    throw new Error(body?.error?.message ?? 'Lifecycle request failed.');
  }
  return response.json() as Promise<T>;
}

export default function ProductLifecycleWorkspace({ organizationId, accessToken }: { organizationId: string; accessToken: string }) {
  const root = `/organizations/${organizationId}`;
  const [products, setProducts] = useState<Product[]>([]);
  const [components, setComponents] = useState<ComponentItem[]>([]);
  const [selectedProductId, setSelectedProductId] = useState('');
  const [events, setEvents] = useState<LifecycleEvent[]>([]);
  const [eventType, setEventType] = useState('manufactured');
  const [componentId, setComponentId] = useState('');
  const [toCustodian, setToCustodian] = useState('');
  const [batchCode, setBatchCode] = useState('');
  const [reference, setReference] = useState('');
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadProducts = useCallback(async () => {
    try {
      const [p, c] = await Promise.all([
        request<{ items: Product[] }>(`${root}/catalog/products?limit=100&page=1&sort=name&order=asc`, accessToken),
        request<{ items: ComponentItem[] }>(`${root}/catalog/components?limit=100&page=1&sort=name&order=asc`, accessToken),
      ]);
      setProducts(p.items); setComponents(c.items);
      if (!selectedProductId && p.items.length) setSelectedProductId(p.items[0]?._id ?? '');
    } catch (e) { setError(e instanceof Error ? e.message : 'Unable to load products.'); }
  }, [accessToken, root, selectedProductId]);

  const loadTimeline = useCallback(async () => {
    if (!selectedProductId) { setEvents([]); return; }
    setLoading(true); setError('');
    try {
      const result = await request<{ events: LifecycleEvent[] }>(`${root}/lifecycle/products/${selectedProductId}/timeline`, accessToken);
      setEvents(result.events);
    } catch (e) { setError(e instanceof Error ? e.message : 'Unable to load product timeline.'); }
    finally { setLoading(false); }
  }, [accessToken, root, selectedProductId]);

  useEffect(() => { void loadProducts(); }, [loadProducts]);
  useEffect(() => { void loadTimeline(); }, [loadTimeline]);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); if (!selectedProductId) return;
    setSaving(true); setError(''); setNotice('');
    const payload: Record<string, unknown> = { eventType, notes: notes.trim() || undefined, batchCode: batchCode.trim() || undefined, reference: reference.trim() || undefined };
    if (eventType === 'assembled' && componentId) payload.componentIds = [componentId];
    if (eventType === 'custody-transferred') payload.toCustodian = toCustodian.trim();
    try {
      await request(`${root}/lifecycle/products/${selectedProductId}/events`, accessToken, { method: 'POST', body: JSON.stringify(payload) });
      setNotice('Lifecycle event appended to the product history.');
      setNotes(''); setBatchCode(''); setReference(''); setToCustodian(''); setComponentId('');
      await loadTimeline();
    } catch (e) { setError(e instanceof Error ? e.message : 'Unable to append lifecycle event.'); }
    finally { setSaving(false); }
  };

  return (
    <section className="registry-section">
      <div className="registry-heading"><div><p className="eyebrow">PROVENANCE & TRACEABILITY</p><h2>Product lifecycle & genealogy</h2><p className="muted">Append operational milestones to a tenant-scoped product history. Events are not editable through this API.</p></div></div>
      <div className="registry-toolbar">
        <label className="lifecycle-product-select">Select product
          <select value={selectedProductId} onChange={e => setSelectedProductId(e.target.value)}>
            <option value="">Choose a product</option>
            {products.map(product => <option key={product._id} value={product._id}>{product.sku} · {product.name}</option>)}
          </select>
        </label>
        <span className="muted">{events.length} recorded events</span>
      </div>
      {error && <p className="form-error" role="alert">{error}</p>}
      {notice && <p className="registry-notice" role="status">{notice}</p>}
      {selectedProductId && <form className="registry-form lifecycle-form" onSubmit={submit}>
        <label>Lifecycle event<select value={eventType} onChange={e => setEventType(e.target.value)}>{eventTypes.map(type => <option key={type} value={type}>{type.replaceAll('-', ' ')}</option>)}</select></label>
        {eventType === 'assembled' && <label>Component<select required value={componentId} onChange={e => setComponentId(e.target.value)}><option value="">Select component</option>{components.map(c => <option key={c._id} value={c._id}>{c.componentCode} · {c.name}</option>)}</select></label>}
        {eventType === 'custody-transferred' && <label>New custodian<input required value={toCustodian} onChange={e => setToCustodian(e.target.value)} maxLength={160} /></label>}
        <label>Batch / lot code<input value={batchCode} onChange={e => setBatchCode(e.target.value)} maxLength={80} /></label>
        <label>External reference<input value={reference} onChange={e => setReference(e.target.value)} maxLength={120} /></label>
        <label>Notes<input value={notes} onChange={e => setNotes(e.target.value)} maxLength={2000} /></label>
        <button className="registry-primary" type="submit" disabled={saving}>{saving ? 'Recording…' : 'Append event'}</button>
      </form>}
      {!selectedProductId ? <p className="muted">Create a product in the catalog to begin recording its lifecycle.</p> : loading ? <p className="muted">Loading lifecycle history…</p> : (
        <div className="lifecycle-timeline">
          {!events.length && <p className="muted">No lifecycle events recorded yet. Start with a manufacturing event.</p>}
          {events.map(item => <article className="lifecycle-event" key={item._id}>
            <span className="lifecycle-dot" />
            <div className="lifecycle-event-head"><strong>{item.eventType.replaceAll('-', ' ')}</strong><time>{new Date(item.occurredAt).toLocaleString()}</time></div>
            <p className="muted">{item.phaseBefore.replaceAll('-', ' ')} → {item.phaseAfter.replaceAll('-', ' ')}</p>
            {item.batchCode && <span className="registry-code">BATCH {item.batchCode}</span>}
            {item.toCustodian && <p className="muted">Custody transferred to {item.toCustodian}</p>}
            {item.componentIds?.length ? <p className="muted">Components: {item.componentIds.map(c => typeof c === 'string' ? c : c.componentCode).join(', ')}</p> : null}
            {item.notes && <p className="muted">{item.notes}</p>}
            {item.reference && <p className="muted">Reference: {item.reference}</p>}
          </article>)}
        </div>
      )}
    </section>
  );
}
