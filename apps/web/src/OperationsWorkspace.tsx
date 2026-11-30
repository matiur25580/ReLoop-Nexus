import { useCallback, useEffect, useState, type FormEvent } from 'react';

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:4000/api/v1';
type OperationType = 'shipment' | 'service' | 'return';
type Operation = {
  _id: string; operationCode: string; operationType: OperationType; status: string; priority: string;
  productId: { _id: string; sku: string; name: string } | string; destination?: string; origin?: string;
  carrier?: string; trackingReference?: string; issueSummary?: string; diagnosis?: string; resolution?: string;
  returnReason?: string; disposition?: string; warrantyEndsAt?: string; scheduledAt?: string; completedAt?: string;
};
type Product = { _id: string; sku: string; name: string };
type Event = { _id: string; action: string; fromStatus?: string; toStatus?: string; occurredAt: string; details?: Record<string, unknown> };

async function api<T>(path: string, token: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, { ...init, headers: { ...(init.body ? { 'Content-Type': 'application/json' } : {}), Authorization: `Bearer ${token}`, ...init.headers } });
  if (!response.ok) {
    const body = await response.json().catch(() => ({})) as { error?: { message?: string } };
    throw new Error(body.error?.message ?? 'The request could not be completed.');
  }
  return response.json() as Promise<T>;
}

const transitions: Record<OperationType, Record<string, string[]>> = {
  shipment: { pending: ['packed','cancelled'], packed: ['dispatched','cancelled'], dispatched: ['in-transit','delivered'], 'in-transit': ['delivered'] },
  service: { opened: ['triaged','rejected','cancelled'], triaged: ['in-repair','waiting-parts','rejected','cancelled'], 'in-repair': ['waiting-parts','repaired'], 'waiting-parts': ['in-repair','cancelled'], repaired: ['resolved'] },
  return: { requested: ['authorized','rejected','cancelled'], authorized: ['in-transit','received','cancelled'], 'in-transit': ['received'], received: ['inspected'], inspected: ['restocked','refurbished','recycled','rejected'] },
};
const pretty = (value: string) => value.replaceAll('-', ' ');

export default function OperationsWorkspace({ organizationId, accessToken }: { organizationId: string; accessToken: string }) {
  const root = `/organizations/${organizationId}/operations`;
  const [items, setItems] = useState<Operation[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [selected, setSelected] = useState<Operation | null>(null);
  const [events, setEvents] = useState<Event[]>([]);
  const [operationType, setOperationType] = useState<OperationType>('shipment');
  const [operationCode, setOperationCode] = useState('');
  const [productId, setProductId] = useState('');
  const [priority, setPriority] = useState('normal');
  const [destination, setDestination] = useState('');
  const [origin, setOrigin] = useState('');
  const [carrier, setCarrier] = useState('');
  const [trackingReference, setTrackingReference] = useState('');
  const [issueSummary, setIssueSummary] = useState('');
  const [returnReason, setReturnReason] = useState('');
  const [warrantyEndsAt, setWarrantyEndsAt] = useState('');
  const [nextStatus, setNextStatus] = useState('');
  const [diagnosis, setDiagnosis] = useState('');
  const [resolution, setResolution] = useState('');
  const [disposition, setDisposition] = useState('restocked');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      const [operations, catalog] = await Promise.all([
        api<{ items: Operation[] }>(root, accessToken),
        api<{ items: Product[] }>(`/organizations/${organizationId}/catalog/products?limit=100&page=1`, accessToken),
      ]);
      setItems(operations.items); setProducts(catalog.items);
      if (selected) setSelected(operations.items.find(item => item._id === selected._id) ?? null);
    } catch (e) { setError(e instanceof Error ? e.message : 'Unable to load product operations.'); }
  }, [accessToken, organizationId, root, selected?._id]);

  useEffect(() => { void load(); }, [load]);

  const selectOperation = async (item: Operation) => {
    setSelected(item); setNextStatus(''); setError('');
    try {
      const data = await api<{ operation: Operation; events: Event[] }>(`${root}/${item._id}`, accessToken);
      setSelected(data.operation); setEvents(data.events);
    } catch (e) { setError(e instanceof Error ? e.message : 'Unable to load operation details.'); }
  };

  const createOperation = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setBusy(true); setError(''); setNotice('');
    const payload: Record<string, unknown> = { operationCode, operationType, productId, priority };
    if (operationType === 'shipment') Object.assign(payload, { destination, origin: origin || undefined, carrier: carrier || undefined, trackingReference: trackingReference || undefined });
    if (operationType === 'service') Object.assign(payload, { issueSummary, warrantyEndsAt: warrantyEndsAt ? new Date(warrantyEndsAt).toISOString() : undefined });
    if (operationType === 'return') Object.assign(payload, { returnReason });
    try {
      const data = await api<{ operation: Operation }>(root, accessToken, { method: 'POST', body: JSON.stringify(payload) });
      setOperationCode(''); setDestination(''); setOrigin(''); setCarrier(''); setTrackingReference(''); setIssueSummary(''); setReturnReason(''); setWarrantyEndsAt('');
      setNotice(`${data.operation.operationCode} created in ${data.operation.status}.`);
      await load(); await selectOperation(data.operation);
    } catch (e) { setError(e instanceof Error ? e.message : 'Unable to create operation.'); }
    finally { setBusy(false); }
  };

  const updateStatus = async () => {
    if (!selected || !nextStatus) return; setBusy(true); setError(''); setNotice('');
    try {
      await api(`${root}/${selected._id}/status`, accessToken, { method: 'PATCH', body: JSON.stringify({
        status: nextStatus, diagnosis: diagnosis || undefined, resolution: resolution || undefined,
        disposition: selected.operationType === 'return' && nextStatus === 'inspected' ? disposition : undefined,
      }) });
      setNotice(`Operation moved to ${pretty(nextStatus)}.`); setDiagnosis(''); setResolution('');
      const data = await api<{ operation: Operation; events: Event[] }>(`${root}/${selected._id}`, accessToken);
      setSelected(data.operation); setEvents(data.events); setNextStatus('');
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : 'Unable to update operation.'); }
    finally { setBusy(false); }
  };

  const allowed = selected ? transitions[selected.operationType][selected.status] ?? [] : [];
  return <section className="registry-section operations-section">
    <div className="registry-heading"><div><p className="eyebrow">DISTRIBUTION / SERVICE / RETURNS</p><h2>Product operations</h2><p className="muted">Coordinate deliveries, after-sales service, repairs and reverse logistics.</p></div><span className="registry-code">{items.length} OPERATIONS</span></div>
    <form className="registry-form operations-create" onSubmit={event => void createOperation(event)}>
      <label>Operation code<input required minLength={2} maxLength={60} value={operationCode} onChange={e => setOperationCode(e.target.value)} placeholder="SHP-2026-001" /></label>
      <label>Workflow<select value={operationType} onChange={e => setOperationType(e.target.value as OperationType)}><option value="shipment">Shipment</option><option value="service">Service / repair</option><option value="return">Product return</option></select></label>
      <label>Product<select required value={productId} onChange={e => setProductId(e.target.value)}><option value="">Select product</option>{products.map(product => <option key={product._id} value={product._id}>{product.sku} · {product.name}</option>)}</select></label>
      <label>Priority<select value={priority} onChange={e => setPriority(e.target.value)}>{['low','normal','high','urgent'].map(value => <option key={value}>{value}</option>)}</select></label>
      {operationType === 'shipment' && <>
        <label>Origin<input value={origin} onChange={e => setOrigin(e.target.value)} placeholder="Dispatch facility" /></label>
        <label>Destination<input required value={destination} onChange={e => setDestination(e.target.value)} placeholder="Customer / destination" /></label>
        <label>Carrier<input value={carrier} onChange={e => setCarrier(e.target.value)} placeholder="Carrier name" /></label>
        <label>Tracking reference<input value={trackingReference} onChange={e => setTrackingReference(e.target.value)} placeholder="Tracking ID" /></label>
      </>}
      {operationType === 'service' && <>
        <label>Issue summary<input required value={issueSummary} onChange={e => setIssueSummary(e.target.value)} placeholder="Describe the reported issue" /></label>
        <label>Warranty end (optional)<input type="date" value={warrantyEndsAt} onChange={e => setWarrantyEndsAt(e.target.value)} /></label>
      </>}
      {operationType === 'return' && <label>Return reason<input required value={returnReason} onChange={e => setReturnReason(e.target.value)} placeholder="Reason for return" /></label>}
      <button className="registry-primary" disabled={busy || !productId}>{busy ? 'Saving…' : 'Create operation'}</button>
    </form>
    {error && <p className="form-error" role="alert">{error}</p>}{notice && <p className="registry-notice" role="status">{notice}</p>}
    <div className="operations-layout">
      <div className="registry-list">{items.length ? items.map(item => <button type="button" key={item._id} className={selected?._id === item._id ? 'operation-card selected' : 'operation-card'} onClick={() => void selectOperation(item)}>
        <div className="quality-case-top"><span className="registry-code">{item.operationCode}</span><span className="quality-status">{pretty(item.status)}</span></div>
        <strong>{pretty(item.operationType)}</strong><span className="muted">{typeof item.productId === 'string' ? item.productId : `${item.productId.sku} · ${item.productId.name}`}</span><span className="muted">Priority: {item.priority}</span>
      </button>) : <p className="muted">No shipment, service or return operations yet.</p>}</div>
      {selected && <article className="operation-detail">
        <p className="eyebrow">{selected.operationCode}</p><h3>{pretty(selected.operationType)} workflow</h3><span className="quality-status">{pretty(selected.status)}</span>
        {selected.trackingReference && <p className="muted">Tracking: {selected.trackingReference}{selected.carrier ? ` · ${selected.carrier}` : ''}</p>}
        {selected.destination && <p className="muted">{selected.origin ? `${selected.origin} → ` : 'Destination: '}{selected.destination}</p>}
        {selected.issueSummary && <p className="muted">Issue: {selected.issueSummary}</p>}
        {selected.returnReason && <p className="muted">Return reason: {selected.returnReason}</p>}
        {selected.diagnosis && <p className="muted">Diagnosis: {selected.diagnosis}</p>}
        {selected.resolution && <p className="muted">Resolution: {selected.resolution}</p>}
        {selected.disposition && <p className="muted">Disposition: {selected.disposition}</p>}
        {allowed.length > 0 && <div className="operation-update">
          <h4>Advance workflow</h4>
          <label>Next status<select value={nextStatus} onChange={e => setNextStatus(e.target.value)}><option value="">Choose next status</option>{allowed.map(status => <option key={status} value={status}>{pretty(status)}</option>)}</select></label>
          {selected.operationType === 'service' && ['triaged','in-repair','waiting-parts','repaired','resolved'].includes(nextStatus) && <label>Diagnosis / resolution<input value={nextStatus === 'resolved' ? resolution : diagnosis} onChange={e => nextStatus === 'resolved' ? setResolution(e.target.value) : setDiagnosis(e.target.value)} placeholder={nextStatus === 'resolved' ? 'Required resolution summary' : 'Technician diagnosis / work note'} /></label>}
          {selected.operationType === 'return' && nextStatus === 'inspected' && <label>Inspection disposition<select value={disposition} onChange={e => setDisposition(e.target.value)}>{['restocked','refurbished','recycled','rejected'].map(value => <option key={value}>{value}</option>)}</select></label>}
          <button className="registry-primary" disabled={busy || !nextStatus} onClick={() => void updateStatus()}>Update status</button>
        </div>}
        <h4>Operation event history</h4>
        <div className="lifecycle-timeline">{events.map(event => <div className="lifecycle-event" key={event._id}><span className="lifecycle-dot" /><div className="lifecycle-event-head"><strong>{pretty(event.action)}</strong><time>{new Date(event.occurredAt).toLocaleString()}</time></div><p className="muted">{event.fromStatus ? `${pretty(event.fromStatus)} → ${pretty(event.toStatus ?? '')}` : pretty(event.toStatus ?? '')}</p></div>)}</div>
      </article>}
    </div>
  </section>;
}
