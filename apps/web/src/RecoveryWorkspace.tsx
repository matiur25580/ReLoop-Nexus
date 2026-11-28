import { useCallback, useEffect, useState, type FormEvent } from 'react';

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:4000/api/v1';
type Material = { _id: string; materialCode: string; name: string; category: string; unitOfMeasure: string };
type Product = { _id: string; sku: string; name: string };
type RecoveryMaterial = { materialId: string; quantity: string; recoveryRoute: string; qualityGrade: string; contaminationStatus: string; notes: string };
type Recovery = { _id: string; recoveryCode: string; status: string; reason: string; productId: Product | string; recoveryMaterials: Array<{ _id: string; materialId: Material | string; quantity: number; unitOfMeasure: string; recoveryRoute: string; qualityGrade: string; contaminationStatus: string; notes?: string }>; notes?: string; recoveredAt?: string };
type Event = { _id: string; action: string; fromStatus?: string; toStatus?: string; occurredAt: string };

async function api<T>(path: string, token: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, { ...init, headers: { ...(init.body ? { 'Content-Type': 'application/json' } : {}), Authorization: `Bearer ${token}`, ...init.headers } });
  if (!response.ok) {
    const body = await response.json().catch(() => ({})) as { error?: { message?: string } };
    throw new Error(body.error?.message ?? 'The request could not be completed.');
  }
  return response.json() as Promise<T>;
}
const pretty = (value: string) => value.replaceAll('-', ' ');

export default function RecoveryWorkspace({ organizationId, accessToken }: { organizationId: string; accessToken: string }) {
  const root = `/organizations/${organizationId}/recovery`;
  const [items, setItems] = useState<Recovery[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [materials, setMaterials] = useState<Material[]>([]);
  const [selected, setSelected] = useState<Recovery | null>(null);
  const [events, setEvents] = useState<Event[]>([]);
  const [recoveryCode, setRecoveryCode] = useState('');
  const [productId, setProductId] = useState('');
  const [reason, setReason] = useState('');
  const [lines, setLines] = useState<RecoveryMaterial[]>([{ materialId: '', quantity: '1', recoveryRoute: 'recycle', qualityGrade: 'ungraded', contaminationStatus: 'not-assessed', notes: '' }]);
  const [nextStatus, setNextStatus] = useState('');
  const [lineAssessments, setLineAssessments] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    try {
      const [recoveryData, catalog, materialCatalog] = await Promise.all([
        api<{ items: Recovery[] }>(root, accessToken),
        api<{ items: Product[] }>(`/organizations/${organizationId}/catalog/products?limit=100&page=1`, accessToken),
        api<{ items: Material[] }>(`/organizations/${organizationId}/catalog/materials?limit=100&page=1`, accessToken),
      ]);
      setItems(recoveryData.items); setProducts(catalog.items); setMaterials(materialCatalog.items);
      if (selected) setSelected(recoveryData.items.find(item => item._id === selected._id) ?? null);
      setError('');
    } catch (e) { setError(e instanceof Error ? e.message : 'Unable to load recovery workspace.'); }
  }, [accessToken, organizationId, root, selected?._id]);

  useEffect(() => { void load(); }, [load]);

  const openRecovery = async (item: Recovery) => {
    setSelected(item); setNextStatus('');
    try {
      const data = await api<{ recovery: Recovery; events: Event[] }>(`${root}/${item._id}`, accessToken);
      setSelected(data.recovery); setEvents(data.events);
    } catch (e) { setError(e instanceof Error ? e.message : 'Unable to load recovery details.'); }
  };

  const updateLine = (index: number, patch: Partial<RecoveryMaterial>) => setLines(current => current.map((line, i) => i === index ? { ...line, ...patch } : line));
  const addLine = () => setLines(current => [...current, { materialId: '', quantity: '1', recoveryRoute: 'recycle', qualityGrade: 'ungraded', contaminationStatus: 'not-assessed', notes: '' }]);

  const create = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setBusy(true); setError(''); setNotice('');
    const payload = {
      recoveryCode, productId, reason,
      recoveryMaterials: lines.map(line => {
        const material = materials.find(item => item._id === line.materialId);
        return { materialId: line.materialId, quantity: Number(line.quantity), unitOfMeasure: material?.unitOfMeasure, recoveryRoute: line.recoveryRoute, qualityGrade: line.qualityGrade, contaminationStatus: line.contaminationStatus, notes: line.notes || undefined };
      }),
    };
    try {
      const data = await api<{ recovery: Recovery }>(root, accessToken, { method: 'POST', body: JSON.stringify(payload) });
      setRecoveryCode(''); setReason(''); setLines([{ materialId: '', quantity: '1', recoveryRoute: 'recycle', qualityGrade: 'ungraded', contaminationStatus: 'not-assessed', notes: '' }]);
      setNotice(`${data.recovery.recoveryCode} created for assessment.`);
      await load(); await openRecovery(data.recovery);
    } catch (e) { setError(e instanceof Error ? e.message : 'Unable to create recovery case.'); }
    finally { setBusy(false); }
  };

  const advance = async () => {
    if (!selected || !nextStatus) return;
    setBusy(true); setError(''); setNotice('');
    try {
      await api(`${root}/${selected._id}/status`, accessToken, { method: 'PATCH', body: JSON.stringify({ status: nextStatus }) });
      const data = await api<{ recovery: Recovery; events: Event[] }>(`${root}/${selected._id}`, accessToken);
      setSelected(data.recovery); setEvents(data.events); setNextStatus('');
      setNotice(`Recovery moved to ${pretty(nextStatus)}.`); await load();
    } catch (e) { setError(e instanceof Error ? e.message : 'Unable to update recovery.'); }
    finally { setBusy(false); }
  };

  const assessMaterial = async (lineId: string, contaminationStatus: string) => {
    if (!selected) return;
    setBusy(true); setError(''); setNotice('');
    try {
      await api(`${root}/${selected._id}/materials/${lineId}`, accessToken, { method: 'PATCH', body: JSON.stringify({ contaminationStatus }) });
      const data = await api<{ recovery: Recovery; events: Event[] }>(`${root}/${selected._id}`, accessToken);
      setSelected(data.recovery); setEvents(data.events);
      setNotice('Material assessment updated and recorded.'); setLineAssessments(current => ({ ...current, [lineId]: contaminationStatus }));
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : 'Unable to update material assessment.'); }
    finally { setBusy(false); }
  };

  const allowed: Record<string, string[]> = { assessment: ['approved','rejected','cancelled'], approved: ['processing','cancelled'], processing: ['completed','cancelled'] };
  return <section className="registry-section recovery-section">
    <div className="registry-heading"><div><p className="eyebrow">CIRCULARITY / RESOURCE RECOVERY</p><h2>Recovery & material circularity</h2><p className="muted">Assess returned products and record reuse, remanufacture and recycling outcomes.</p></div><span className="registry-code">{items.length} RECOVERY CASES</span></div>
    <form className="registry-form recovery-create" onSubmit={event => void create(event)}>
      <label>Recovery code<input required minLength={2} maxLength={60} value={recoveryCode} onChange={e => setRecoveryCode(e.target.value)} placeholder="RCV-2026-001" /></label>
      <label>Product<select required value={productId} onChange={e => setProductId(e.target.value)}><option value="">Select product</option>{products.map(item => <option key={item._id} value={item._id}>{item.sku} · {item.name}</option>)}</select></label>
      <label className="recovery-reason">Recovery reason<input required minLength={3} value={reason} onChange={e => setReason(e.target.value)} placeholder="Returned, retired, damaged or end-of-life product" /></label>
      <div className="recovery-lines">
        <div className="recovery-lines-head"><strong>Recovered material plan</strong><button type="button" className="text-button" onClick={addLine}>+ Add material</button></div>
        {lines.map((line, index) => {
          const material = materials.find(item => item._id === line.materialId);
          return <div className="recovery-line" key={index}>
            <label>Material<select required value={line.materialId} onChange={e => updateLine(index, { materialId: e.target.value })}><option value="">Select material</option>{materials.map(item => <option key={item._id} value={item._id}>{item.materialCode} · {item.name}</option>)}</select></label>
            <label>Quantity<input required type="number" min="0.000001" step="any" value={line.quantity} onChange={e => updateLine(index, { quantity: e.target.value })} /></label>
            <label>Unit<input readOnly value={material?.unitOfMeasure ?? 'Select material'} /></label>
            <label>Recovery route<select value={line.recoveryRoute} onChange={e => updateLine(index, { recoveryRoute: e.target.value })}>{['reuse','remanufacture','recycle','energy-recovery','disposal'].map(value => <option key={value} value={value}>{pretty(value)}</option>)}</select></label>
            <label>Quality grade<select value={line.qualityGrade} onChange={e => updateLine(index, { qualityGrade: e.target.value })}>{['ungraded','A','B','C'].map(value => <option key={value}>{value}</option>)}</select></label>
            <label>Contamination<select value={line.contaminationStatus} onChange={e => updateLine(index, { contaminationStatus: e.target.value })}>{['not-assessed','clear','requires-treatment','contaminated'].map(value => <option key={value} value={value}>{pretty(value)}</option>)}</select></label>
            {lines.length > 1 && <button type="button" className="text-button recovery-remove" onClick={() => setLines(current => current.filter((_, i) => i !== index))}>Remove</button>}
          </div>;
        })}
      </div>
      <button className="registry-primary" disabled={busy || !productId || !materials.length}>{busy ? 'Saving…' : 'Create recovery assessment'}</button>
    </form>
    {error && <p className="form-error" role="alert">{error}</p>}{notice && <p className="registry-notice" role="status">{notice}</p>}
    <div className="recovery-layout">
      <div className="registry-list">{items.length ? items.map(item => <button type="button" key={item._id} className={selected?._id === item._id ? 'operation-card selected' : 'operation-card'} onClick={() => void openRecovery(item)}>
        <div className="quality-case-top"><span className="registry-code">{item.recoveryCode}</span><span className="quality-status">{pretty(item.status)}</span></div>
        <strong>{typeof item.productId === 'string' ? item.productId : `${item.productId.sku} · ${item.productId.name}`}</strong><span className="muted">{item.reason}</span><span className="muted">{item.recoveryMaterials.length} material lines</span>
      </button>) : <p className="muted">No recovery cases recorded yet.</p>}</div>
      {selected && <article className="operation-detail">
        <p className="eyebrow">{selected.recoveryCode}</p><h3>Recovery assessment</h3><span className="quality-status">{pretty(selected.status)}</span><p className="muted">{selected.reason}</p>
        <h4>Material recovery breakdown</h4>
        <div className="recovery-material-list">{selected.recoveryMaterials.map(line => <div className="recovery-material-row" key={line._id}>
          <strong>{typeof line.materialId === 'string' ? line.materialId : `${line.materialId.materialCode} · ${line.materialId.name}`}</strong>
          <span>{line.quantity} {line.unitOfMeasure} · {pretty(line.recoveryRoute)}</span>
          <span className="muted">Grade {line.qualityGrade} · {pretty(line.contaminationStatus)}</span>\n          {["assessment","processing"].includes(selected.status) && <div className="recovery-line-assessment"><select aria-label="Material contamination assessment" value={lineAssessments[line._id] ?? line.contaminationStatus} onChange={e => setLineAssessments(current => ({ ...current, [line._id]: e.target.value }))}>{["not-assessed","clear","requires-treatment","contaminated"].map(value => <option key={value} value={value}>{pretty(value)}</option>)}</select><button type="button" className="text-button" disabled={busy || (lineAssessments[line._id] ?? line.contaminationStatus) === line.contaminationStatus} onClick={() => void assessMaterial(line._id, lineAssessments[line._id] ?? line.contaminationStatus)}>Save assessment</button></div>}
        </div>)}</div>
        {(allowed[selected.status] ?? []).length > 0 && <div className="operation-update"><h4>Advance recovery</h4>
          <label>Next status<select value={nextStatus} onChange={e => setNextStatus(e.target.value)}><option value="">Choose next status</option>{(allowed[selected.status] ?? []).map(status => <option key={status} value={status}>{pretty(status)}</option>)}</select></label>
          <button className="registry-primary" disabled={busy || !nextStatus} onClick={() => void advance()}>Update recovery status</button>
        </div>}
        <h4>Recovery event history</h4><div className="lifecycle-timeline">{events.map(event => <div className="lifecycle-event" key={event._id}><span className="lifecycle-dot" /><div className="lifecycle-event-head"><strong>{pretty(event.action)}</strong><time>{new Date(event.occurredAt).toLocaleString()}</time></div><p className="muted">{event.fromStatus ? `${pretty(event.fromStatus)} → ${pretty(event.toStatus ?? '')}` : pretty(event.toStatus ?? '')}</p></div>)}</div>
      </article>}
    </div>
  </section>;
}
