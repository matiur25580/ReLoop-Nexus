import { useCallback, useEffect, useState, type FormEvent } from 'react';

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:4000/api/v1';
type CaseStatus = 'draft' | 'submitted' | 'in-review' | 'approved' | 'rejected' | 'closed';
type QualityCase = {
  _id: string; caseCode: string; caseType: 'quality-inspection' | 'compliance-assessment'; title: string;
  severity: 'low' | 'medium' | 'high' | 'critical'; status: CaseStatus; standardReference?: string;
  productId?: { _id: string; sku: string; name: string } | string | null;
  criteria: Array<{ _id: string; code: string; label: string; outcome: 'pending' | 'pass' | 'fail' | 'not-applicable'; notes?: string }>;
  evidence: Array<{ _id: string; reference: string; fileName: string; mediaType: string; sizeBytes: number; sha256: string; verificationStatus: string; addedAt: string }>;
  metrics?: { total: number; passed: number; failed: number; notApplicable: number; pending: number; passRatePercent: number | null };
};
type Audit = { _id: string; action: string; occurredAt: string; details: Record<string, unknown> };
type ProductOption = { _id: string; sku: string; name: string };

async function api<T>(path: string, token: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, { ...init, headers: { ...(init.body ? { 'Content-Type': 'application/json' } : {}), Authorization: `Bearer ${token}`, ...init.headers } });
  if (!response.ok) {
    const body = await response.json().catch(() => ({})) as { error?: { message?: string } };
    throw new Error(body.error?.message ?? 'The request could not be completed.');
  }
  return response.status === 204 ? undefined as T : response.json() as Promise<T>;
}

const nextActions: Record<CaseStatus, CaseStatus[]> = {
  draft: ['submitted'], submitted: ['in-review', 'closed'], 'in-review': ['approved', 'rejected', 'closed'],
  approved: ['closed'], rejected: ['closed'], closed: [],
};
const label = (value: string) => value.replaceAll('-', ' ');

export default function QualityWorkspace({ organizationId, accessToken }: { organizationId: string; accessToken: string }) {
  const root = `/organizations/${organizationId}/quality`;
  const [items, setItems] = useState<QualityCase[]>([]);
  const [products, setProducts] = useState<ProductOption[]>([]);
  const [productId, setProductId] = useState('');
  const [selected, setSelected] = useState<QualityCase | null>(null);
  const [audit, setAudit] = useState<Audit[]>([]);
  const [caseCode, setCaseCode] = useState('');
  const [title, setTitle] = useState('');
  const [caseType, setCaseType] = useState<'quality-inspection' | 'compliance-assessment'>('quality-inspection');
  const [severity, setSeverity] = useState<'low' | 'medium' | 'high' | 'critical'>('medium');
  const [standardReference, setStandardReference] = useState('');
  const [criterionCode, setCriterionCode] = useState('CHECK-01');
  const [criterionLabel, setCriterionLabel] = useState('');
  const [evidenceReference, setEvidenceReference] = useState('');
  const [evidenceFileName, setEvidenceFileName] = useState('');
  const [evidenceType, setEvidenceType] = useState('application/pdf');
  const [evidenceSize, setEvidenceSize] = useState('1024');
  const [evidenceHash, setEvidenceHash] = useState('');
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const [data, catalog] = await Promise.all([
        api<{ items: QualityCase[] }>(`${root}/cases?limit=100&page=1`, accessToken),
        api<{ items: ProductOption[] }>(`/organizations/${organizationId}/catalog/products?limit=100&page=1`, accessToken),
      ]);
      setItems(data.items); setProducts(catalog.items);
      if (selected) {
        const fresh = data.items.find(item => item._id === selected._id);
        if (fresh) setSelected(fresh);
      }
    } catch (e) { setError(e instanceof Error ? e.message : 'Unable to load quality cases.'); }
    finally { setLoading(false); }
  }, [accessToken, root, selected?._id]);

  useEffect(() => { void load(); }, [load]);

  const selectCase = async (item: QualityCase) => {
    setSelected(item); setError('');
    try {
      const data = await api<{ qualityCase: QualityCase; metrics: QualityCase['metrics']; audit: Audit[] }>(`${root}/cases/${item._id}`, accessToken);
      setSelected({ ...data.qualityCase, ...(data.metrics ? { metrics: data.metrics } : {}) }); setAudit(data.audit);
    } catch (e) { setError(e instanceof Error ? e.message : 'Unable to load case history.'); }
  };

  const createCase = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setBusy(true); setError(''); setNotice('');
    try {
      const criteria = criterionLabel.trim() ? [{ code: criterionCode, label: criterionLabel, outcome: 'pending' }] : [];
      const data = await api<{ qualityCase: QualityCase }>(`${root}/cases`, accessToken, {
        method: 'POST', body: JSON.stringify({ caseCode, caseType, title, severity, standardReference: standardReference || undefined, productId: productId || undefined, criteria }),
      });
      setCaseCode(''); setTitle(''); setStandardReference(''); setCriterionLabel(''); setProductId('');
      setNotice(`Case ${data.qualityCase.caseCode} created.`); await load(); await selectCase(data.qualityCase);
    } catch (e) { setError(e instanceof Error ? e.message : 'Unable to create case.'); }
    finally { setBusy(false); }
  };

  const transition = async (status: CaseStatus) => {
    if (!selected) return; setBusy(true); setError(''); setNotice('');
    try {
      await api(`${root}/cases/${selected._id}/status`, accessToken, { method: 'PATCH', body: JSON.stringify({ status }) });
      setNotice(`Case moved to ${label(status)}.`); await load();
      const data = await api<{ qualityCase: QualityCase; metrics: QualityCase['metrics']; audit: Audit[] }>(`${root}/cases/${selected._id}`, accessToken);
      setSelected({ ...data.qualityCase, ...(data.metrics ? { metrics: data.metrics } : {}) }); setAudit(data.audit);
    } catch (e) { setError(e instanceof Error ? e.message : 'Unable to update case status.'); }
    finally { setBusy(false); }
  };

  const updateCriteria = async () => {
    if (!selected) return; setBusy(true); setError(''); setNotice('');
    try {
      const criteria = selected.criteria.map(({ code, label: criterion, outcome, notes }) => ({ code, label: criterion, outcome, notes }));
      await api(`${root}/cases/${selected._id}/criteria`, accessToken, { method: 'PATCH', body: JSON.stringify({ criteria }) });
      setNotice('Assessment criteria saved.'); await load();
      const data = await api<{ qualityCase: QualityCase; metrics: QualityCase['metrics']; audit: Audit[] }>(`${root}/cases/${selected._id}`, accessToken);
      setSelected({ ...data.qualityCase, ...(data.metrics ? { metrics: data.metrics } : {}) }); setAudit(data.audit);
    } catch (e) { setError(e instanceof Error ? e.message : 'Unable to save criteria.'); }
    finally { setBusy(false); }
  };

  const addEvidence = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); if (!selected) return; setBusy(true); setError(''); setNotice('');
    try {
      await api(`${root}/cases/${selected._id}/evidence`, accessToken, { method: 'POST', body: JSON.stringify({
        reference: evidenceReference, fileName: evidenceFileName, mediaType: evidenceType,
        sizeBytes: Number(evidenceSize), sha256: evidenceHash,
      }) });
      setEvidenceReference(''); setEvidenceFileName(''); setEvidenceHash('');
      setNotice('Evidence reference recorded as unverified metadata.'); await load();
      const data = await api<{ qualityCase: QualityCase; metrics: QualityCase['metrics']; audit: Audit[] }>(`${root}/cases/${selected._id}`, accessToken);
      setSelected({ ...data.qualityCase, ...(data.metrics ? { metrics: data.metrics } : {}) }); setAudit(data.audit);
    } catch (e) { setError(e instanceof Error ? e.message : 'Unable to add evidence reference.'); }
    finally { setBusy(false); }
  };

  return <section className="registry-section quality-section">
    <div className="registry-heading"><div><p className="eyebrow">QUALITY / COMPLIANCE / EVIDENCE</p><h2>Assurance workspace</h2><p className="muted">Track inspections, compliance assessments, review decisions and evidence references.</p></div><span className="registry-code">{items.length} CASES</span></div>
    <form className="registry-form quality-create-form" onSubmit={event => void createCase(event)}>
      <label>Case code<input required minLength={2} maxLength={50} value={caseCode} onChange={e => setCaseCode(e.target.value)} placeholder="QA-2026-001" /></label>
      <label>Case type<select value={caseType} onChange={e => setCaseType(e.target.value as typeof caseType)}><option value="quality-inspection">Quality inspection</option><option value="compliance-assessment">Compliance assessment</option></select></label>
      <label>Title<input required minLength={3} maxLength={180} value={title} onChange={e => setTitle(e.target.value)} placeholder="Incoming materials review" /></label>
      <label>Severity<select value={severity} onChange={e => setSeverity(e.target.value as typeof severity)}>{['low','medium','high','critical'].map(value => <option key={value}>{value}</option>)}</select></label>
      <label>Linked product<select value={productId} onChange={e => setProductId(e.target.value)}><option value="">No product link</option>{products.map(product => <option key={product._id} value={product._id}>{product.sku} · {product.name}</option>)}</select></label>
      <label>Standard / reference<input maxLength={120} value={standardReference} onChange={e => setStandardReference(e.target.value)} placeholder="Internal SOP / standard ref" /></label>
      <label>First criterion (optional)<input maxLength={240} value={criterionLabel} onChange={e => setCriterionLabel(e.target.value)} placeholder="Material specification verified" /></label>
      <button className="registry-primary" disabled={busy}>{busy ? 'Saving…' : 'Create assurance case'}</button>
    </form>
    {error && <p className="form-error" role="alert">{error}</p>}
    {notice && <p className="registry-notice" role="status">{notice}</p>}
    <div className="quality-layout">
      <div className="registry-list">
        {loading ? <p className="muted">Loading assurance cases…</p> : items.length ? items.map(item => <button type="button" className={selected?._id === item._id ? 'quality-case-card selected' : 'quality-case-card'} key={item._id} onClick={() => void selectCase(item)}>
          <div className="quality-case-top"><span className="registry-code">{item.caseCode}</span><span className={`quality-status status-${item.status}`}>{label(item.status)}</span></div>
          <strong>{item.title}</strong><span className="muted">{label(item.caseType)} · {item.severity} severity</span>
          <span className="muted">{item.metrics?.passed ?? 0} passed · {item.metrics?.failed ?? 0} failed · {item.metrics?.pending ?? 0} pending</span>
        </button>) : <p className="muted">No quality or compliance cases yet.</p>}
      </div>
      {selected && <article className="quality-detail">
        <div className="quality-case-top"><div><p className="eyebrow">{selected.caseCode}</p><h3>{selected.title}</h3></div><span className={`quality-status status-${selected.status}`}>{label(selected.status)}</span></div>
        <p className="muted">{label(selected.caseType)} · {selected.severity} severity {selected.standardReference ? `· ${selected.standardReference}` : ''}</p>
        <div className="quality-metrics"><div><strong>{selected.metrics?.passRatePercent == null ? '—' : `${selected.metrics.passRatePercent}%`}</strong><span>Pass rate</span></div><div><strong>{selected.criteria.length}</strong><span>Criteria</span></div><div><strong>{selected.evidence.length}</strong><span>Evidence refs</span></div></div>
        <h4>Assessment criteria</h4>
        {selected.criteria.length ? selected.criteria.map((criterion,index) => <div className="quality-criterion" key={criterion._id}>
          <div><strong>{criterion.code}</strong><p className="muted">{criterion.label}</p></div>
          <select value={criterion.outcome} disabled={!['draft','in-review'].includes(selected.status)} onChange={e => setSelected(current => current ? ({ ...current, criteria: current.criteria.map((item,i) => i === index ? { ...item, outcome: e.target.value as typeof item.outcome } : item) }) : current)}>
            {['pending','pass','fail','not-applicable'].map(value => <option key={value} value={value}>{label(value)}</option>)}
          </select>
        </div>) : <p className="muted">No assessment criteria added. Approval requires at least one criterion.</p>}
        {selected.criteria.length > 0 && ['draft','in-review'].includes(selected.status) && <button className="text-button" disabled={busy} onClick={() => void updateCriteria()}>Save criterion outcomes</button>}
        <h4>Evidence references</h4>
        {selected.evidence.map(item => <div className="quality-evidence" key={item._id}><strong>{item.fileName}</strong><span className="muted">{item.mediaType} · {Math.ceil(item.sizeBytes / 1024)} KB · {item.verificationStatus}</span><code>{item.reference}</code></div>)}
        {selected.status !== 'closed' && <form className="quality-evidence-form" onSubmit={event => void addEvidence(event)}>
          <label>Opaque storage reference<input required value={evidenceReference} onChange={e => setEvidenceReference(e.target.value)} placeholder="vault/object-123" /></label>
          <label>File name<input required value={evidenceFileName} onChange={e => setEvidenceFileName(e.target.value)} placeholder="inspection.pdf" /></label>
          <label>Media type<select value={evidenceType} onChange={e => setEvidenceType(e.target.value)}>{['application/pdf','image/jpeg','image/png','image/webp','text/plain','application/json'].map(value => <option key={value}>{value}</option>)}</select></label>
          <label>Size in bytes<input type="number" min="1" max="26214400" value={evidenceSize} onChange={e => setEvidenceSize(e.target.value)} /></label>
          <label>SHA-256 checksum<input required minLength={64} maxLength={64} value={evidenceHash} onChange={e => setEvidenceHash(e.target.value)} placeholder="64 lowercase hex characters" /></label>
          <button className="registry-primary" disabled={busy}>Add metadata reference</button>
          <p className="field-hint">No file is uploaded here. References remain unverified until a trusted storage integration validates the object and checksum.</p>
        </form>}
        <h4>Workflow actions</h4>
        <div className="registry-actions">{nextActions[selected.status].map(status => <button className="text-button" key={status} disabled={busy} onClick={() => void transition(status)}>{label(status)}</button>)}</div>
        <h4>Audit history</h4>
        {audit.map(event => <div className="quality-audit" key={event._id}><strong>{label(event.action)}</strong><span className="muted">{new Date(event.occurredAt).toLocaleString()}</span></div>)}
      </article>}
    </div>
  </section>;
}
