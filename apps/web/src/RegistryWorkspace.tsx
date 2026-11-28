import { useCallback, useEffect, useState, type FormEvent } from 'react';

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:4000/api/v1';
type Supplier = { _id: string; supplierCode: string; name: string; category: string; status: string; country?: string };
type Facility = { _id: string; facilityCode: string; name: string; facilityType: string; status: string; country: string; city?: string; supplierId?: { name: string } | null };
type Page<T> = { items: T[]; pagination: { page: number; limit: number; total: number; pages: number } };

async function api<T>(path: string, token: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}`, ...init?.headers },
  });
  if (!response.ok) {
    const body = await response.json().catch(() => null) as { error?: { message?: string } } | null;
    throw new Error(body?.error?.message ?? 'Registry request failed.');
  }
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

export default function RegistryWorkspace({ organizationId, accessToken }: { organizationId: string; accessToken: string }) {
  const [tab, setTab] = useState<'suppliers' | 'facilities'>('suppliers');
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [facilities, setFacilities] = useState<Facility[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [supplierForm, setSupplierForm] = useState({ supplierCode: '', name: '', category: 'manufacturer', country: '' });
  const [facilityForm, setFacilityForm] = useState({ facilityCode: '', name: '', facilityType: 'manufacturing', country: '', city: '', supplierId: '' });
  const root = `/organizations/${organizationId}`;

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const query = new URLSearchParams({ page: '1', limit: '50', sort: 'name', order: 'asc' });
      if (search.trim()) query.set('search', search.trim());
      const [supplierData, facilityData] = await Promise.all([
        api<Page<Supplier>>(`${root}/suppliers?${query}`, accessToken),
        api<Page<Facility>>(`${root}/facilities?${query}`, accessToken),
      ]);
      setSuppliers(supplierData.items);
      setFacilities(facilityData.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load registry.');
    } finally {
      setLoading(false);
    }
  }, [accessToken, root, search]);

  useEffect(() => { void load(); }, [load]);

  const createSupplier = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    try {
      await api(`${root}/suppliers`, accessToken, { method: 'POST', body: JSON.stringify({ ...supplierForm, country: supplierForm.country || undefined }) });
      setSupplierForm({ supplierCode: '', name: '', category: 'manufacturer', country: '' });
      setShowCreate(false);
      setNotice('Supplier created.');
      await load();
    } catch (err) { setError(err instanceof Error ? err.message : 'Unable to create supplier.'); }
  };

  const createFacility = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    try {
      const payload = { ...facilityForm, supplierId: facilityForm.supplierId || undefined };
      await api(`${root}/facilities`, accessToken, { method: 'POST', body: JSON.stringify(payload) });
      setFacilityForm({ facilityCode: '', name: '', facilityType: 'manufacturing', country: '', city: '', supplierId: '' });
      setShowCreate(false);
      setNotice('Facility created.');
      await load();
    } catch (err) { setError(err instanceof Error ? err.message : 'Unable to create facility.'); }
  };

  const archive = async (kind: 'suppliers' | 'facilities', id: string) => {
    if (!window.confirm('Archive this registry record? It will remain in the audit trail.')) return;
    try {
      await api(`${root}/${kind}/${id}`, accessToken, { method: 'DELETE' });
      setNotice('Record archived.');
      await load();
    } catch (err) { setError(err instanceof Error ? err.message : 'Unable to archive record.'); }
  };

  return (
    <section className="registry-section">
      <div className="registry-heading">
        <div><p className="eyebrow">SUPPLY NETWORK</p><h2>Supplier & facility registry</h2><p className="muted">Verified organization-scoped partners and operating locations.</p></div>
        <button className="registry-primary" onClick={() => setShowCreate((value) => !value)}>＋ Add {tab === 'suppliers' ? 'supplier' : 'facility'}</button>
      </div>
      <div className="registry-toolbar">
        <div className="registry-tabs">
          <button className={tab === 'suppliers' ? 'active' : ''} onClick={() => { setTab('suppliers'); setShowCreate(false); }}>Suppliers <span>{suppliers.length}</span></button>
          <button className={tab === 'facilities' ? 'active' : ''} onClick={() => { setTab('facilities'); setShowCreate(false); }}>Facilities <span>{facilities.length}</span></button>
        </div>
        <input aria-label="Search registry" placeholder="Search by name, code, city…" value={search} onChange={(event) => setSearch(event.target.value)} />
      </div>
      {error && <p className="form-error" role="alert">{error}</p>}
      {notice && <p className="registry-notice" role="status">{notice}</p>}
      {showCreate && tab === 'suppliers' && <form className="registry-form" onSubmit={(event) => void createSupplier(event)}>
        <label>Supplier code<input required minLength={2} maxLength={40} value={supplierForm.supplierCode} onChange={(e) => setSupplierForm({ ...supplierForm, supplierCode: e.target.value })} /></label>
        <label>Supplier name<input required minLength={2} maxLength={160} value={supplierForm.name} onChange={(e) => setSupplierForm({ ...supplierForm, name: e.target.value })} /></label>
        <label>Category<select value={supplierForm.category} onChange={(e) => setSupplierForm({ ...supplierForm, category: e.target.value })}><option value="manufacturer">Manufacturer</option><option value="distributor">Distributor</option><option value="raw-material-provider">Raw material provider</option><option value="service-provider">Service provider</option><option value="recycler">Recycler</option><option value="other">Other</option></select></label>
        <label>Country code<input maxLength={2} placeholder="IN" value={supplierForm.country} onChange={(e) => setSupplierForm({ ...supplierForm, country: e.target.value.toUpperCase() })} /></label>
        <button className="registry-primary" type="submit">Create supplier</button>
      </form>}
      {showCreate && tab === 'facilities' && <form className="registry-form" onSubmit={(event) => void createFacility(event)}>
        <label>Facility code<input required minLength={2} maxLength={40} value={facilityForm.facilityCode} onChange={(e) => setFacilityForm({ ...facilityForm, facilityCode: e.target.value })} /></label>
        <label>Facility name<input required minLength={2} maxLength={160} value={facilityForm.name} onChange={(e) => setFacilityForm({ ...facilityForm, name: e.target.value })} /></label>
        <label>Type<select value={facilityForm.facilityType} onChange={(e) => setFacilityForm({ ...facilityForm, facilityType: e.target.value })}><option value="manufacturing">Manufacturing</option><option value="warehouse">Warehouse</option><option value="distribution">Distribution</option><option value="recycling">Recycling</option><option value="repair">Repair</option><option value="office">Office</option><option value="other">Other</option></select></label>
        <label>Country code<input required maxLength={2} placeholder="IN" value={facilityForm.country} onChange={(e) => setFacilityForm({ ...facilityForm, country: e.target.value.toUpperCase() })} /></label>
        <label>City<input maxLength={120} value={facilityForm.city} onChange={(e) => setFacilityForm({ ...facilityForm, city: e.target.value })} /></label>
        <label>Supplier (optional)<select value={facilityForm.supplierId} onChange={(e) => setFacilityForm({ ...facilityForm, supplierId: e.target.value })}><option value="">No linked supplier</option>{suppliers.map((supplier) => <option key={supplier._id} value={supplier._id}>{supplier.name}</option>)}</select></label>
        <button className="registry-primary" type="submit">Create facility</button>
      </form>}
      {loading ? <p className="muted">Loading registry…</p> : tab === 'suppliers' ? (
        <div className="registry-list">{suppliers.map((supplier) => <article className="registry-card" key={supplier._id}><div><span className="registry-code">{supplier.supplierCode}</span><h3>{supplier.name}</h3><p className="muted">{supplier.category.replaceAll('-', ' ')} · {supplier.country ?? 'Country not set'}</p></div><div className="registry-actions"><span className="role-pill">{supplier.status}</span><button className="text-button" onClick={() => void archive('suppliers', supplier._id)}>Archive</button></div></article>)}{suppliers.length === 0 && <p className="muted">No suppliers match this view.</p>}</div>
      ) : (
        <div className="registry-list">{facilities.map((facility) => <article className="registry-card" key={facility._id}><div><span className="registry-code">{facility.facilityCode}</span><h3>{facility.name}</h3><p className="muted">{facility.facilityType.replaceAll('-', ' ')} · {[facility.city, facility.country].filter(Boolean).join(', ')}{facility.supplierId?.name ? ` · ${facility.supplierId.name}` : ''}</p></div><div className="registry-actions"><span className="role-pill">{facility.status}</span><button className="text-button" onClick={() => void archive('facilities', facility._id)}>Archive</button></div></article>)}{facilities.length === 0 && <p className="muted">No facilities match this view.</p>}</div>
      )}
    </section>
  );
}
