import { useCallback, useEffect, useState, type FormEvent } from 'react';

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:4000/api/v1';
type Material = { _id: string; materialCode: string; name: string; category: string; recycledContentPercent: number; status: string };
type ComponentItem = { _id: string; componentCode: string; name: string; category: string; materialId: string; status: string };
type Product = { _id: string; sku: string; name: string; productType: string; lifecycleStatus: string; version: number };
type Page<T> = { items: T[] };

async function request<T>(path: string, token: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, { ...init, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}`, ...init?.headers } });
  if (!response.ok) {
    const body = await response.json().catch(() => null) as { error?: { message?: string } } | null;
    throw new Error(body?.error?.message ?? 'Catalog request failed.');
  }
  return response.status === 204 ? undefined as T : response.json() as Promise<T>;
}

export default function CatalogWorkspace({ organizationId, accessToken }: { organizationId: string; accessToken: string }) {
  const [tab, setTab] = useState<'products' | 'components' | 'materials'>('products');
  const [materials, setMaterials] = useState<Material[]>([]);
  const [components, setComponents] = useState<ComponentItem[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [search, setSearch] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [materialForm, setMaterialForm] = useState({ materialCode: '', name: '', category: 'polymer', unitOfMeasure: 'kg', recycledContentPercent: '0' });
  const [componentForm, setComponentForm] = useState({ componentCode: '', name: '', category: 'mechanical', materialId: '' });
  const [productForm, setProductForm] = useState({ sku: '', name: '', productType: 'consumer', componentId: '', quantity: '1' });
  const root = `/organizations/${organizationId}/catalog`;

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const query = new URLSearchParams({ page: '1', limit: '50', sort: 'updatedAt', order: 'desc' });
      if (search.trim()) query.set('search', search.trim());
      const [m, c, p] = await Promise.all([
        request<Page<Material>>(`${root}/materials?${query}`, accessToken),
        request<Page<ComponentItem>>(`${root}/components?${query}`, accessToken),
        request<Page<Product>>(`${root}/products?${query}`, accessToken),
      ]);
      setMaterials(m.items); setComponents(c.items); setProducts(p.items);
    } catch (e) { setError(e instanceof Error ? e.message : 'Unable to load catalog.'); }
    finally { setLoading(false); }
  }, [accessToken, root, search]);

  useEffect(() => { void load(); }, [load]);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setError('');
    try {
      if (tab === 'materials') {
        await request(`${root}/materials`, accessToken, { method: 'POST', body: JSON.stringify({ ...materialForm, recycledContentPercent: Number(materialForm.recycledContentPercent) }) });
        setMaterialForm({ materialCode: '', name: '', category: 'polymer', unitOfMeasure: 'kg', recycledContentPercent: '0' });
      } else if (tab === 'components') {
        await request(`${root}/components`, accessToken, { method: 'POST', body: JSON.stringify(componentForm) });
        setComponentForm({ componentCode: '', name: '', category: 'mechanical', materialId: '' });
      } else {
        const componentsPayload = productForm.componentId ? [{ componentId: productForm.componentId, quantity: Number(productForm.quantity), unitOfMeasure: 'piece' }] : [];
        await request(`${root}/products`, accessToken, { method: 'POST', body: JSON.stringify({ sku: productForm.sku, name: productForm.name, productType: productForm.productType, components: componentsPayload }) });
        setProductForm({ sku: '', name: '', productType: 'consumer', componentId: '', quantity: '1' });
      }
      setShowCreate(false); setNotice('Catalog record created.'); await load();
    } catch (e) { setError(e instanceof Error ? e.message : 'Unable to create catalog record.'); }
  };

  const discontinue = async (productId: string) => {
    try { await request(`${root}/products/${productId}`, accessToken, { method: 'DELETE' }); setNotice('Product discontinued.'); await load(); }
    catch (e) { setError(e instanceof Error ? e.message : 'Unable to discontinue product.'); }
  };

  return (
    <section className="registry-section">
      <div className="registry-heading"><div><p className="eyebrow">PRODUCT INTELLIGENCE</p><h2>Materials & product catalog</h2><p className="muted">Connect material definitions, engineered components and product bills of materials.</p></div><button className="registry-primary" onClick={() => setShowCreate(v => !v)}>＋ Add {tab === 'materials' ? 'material' : tab === 'components' ? 'component' : 'product'}</button></div>
      <div className="registry-toolbar"><div className="registry-tabs">
        <button className={tab === 'products' ? 'active' : ''} onClick={() => { setTab('products'); setShowCreate(false); }}>Products <span>{products.length}</span></button>
        <button className={tab === 'components' ? 'active' : ''} onClick={() => { setTab('components'); setShowCreate(false); }}>Components <span>{components.length}</span></button>
        <button className={tab === 'materials' ? 'active' : ''} onClick={() => { setTab('materials'); setShowCreate(false); }}>Materials <span>{materials.length}</span></button>
      </div><input aria-label="Search catalog" placeholder="Search SKU, name or code…" value={search} onChange={e => setSearch(e.target.value)} /></div>
      {error && <p className="form-error" role="alert">{error}</p>}{notice && <p className="registry-notice" role="status">{notice}</p>}
      {showCreate && <form className="registry-form" onSubmit={submit}>
        {tab === 'materials' && <>
          <label>Material code<input required value={materialForm.materialCode} onChange={e => setMaterialForm({ ...materialForm, materialCode: e.target.value })} /></label>
          <label>Name<input required value={materialForm.name} onChange={e => setMaterialForm({ ...materialForm, name: e.target.value })} /></label>
          <label>Category<select value={materialForm.category} onChange={e => setMaterialForm({ ...materialForm, category: e.target.value })}>{['metal','polymer','textile','glass','paper','wood','chemical','electronic','other'].map(v => <option key={v}>{v}</option>)}</select></label>
          <label>Unit<select value={materialForm.unitOfMeasure} onChange={e => setMaterialForm({ ...materialForm, unitOfMeasure: e.target.value })}>{['kg','g','tonne','litre','m2','m3','piece'].map(v => <option key={v}>{v}</option>)}</select></label>
          <label>Recycled content %<input type="number" min="0" max="100" value={materialForm.recycledContentPercent} onChange={e => setMaterialForm({ ...materialForm, recycledContentPercent: e.target.value })} /></label>
        </>}
        {tab === 'components' && <>
          <label>Component code<input required value={componentForm.componentCode} onChange={e => setComponentForm({ ...componentForm, componentCode: e.target.value })} /></label>
          <label>Name<input required value={componentForm.name} onChange={e => setComponentForm({ ...componentForm, name: e.target.value })} /></label>
          <label>Category<select value={componentForm.category} onChange={e => setComponentForm({ ...componentForm, category: e.target.value })}>{['mechanical','electrical','packaging','structural','textile','chemical','other'].map(v => <option key={v}>{v}</option>)}</select></label>
          <label>Material<select required value={componentForm.materialId} onChange={e => setComponentForm({ ...componentForm, materialId: e.target.value })}><option value="">Select material</option>{materials.map(m => <option key={m._id} value={m._id}>{m.materialCode} · {m.name}</option>)}</select></label>
        </>}
        {tab === 'products' && <>
          <label>SKU<input required value={productForm.sku} onChange={e => setProductForm({ ...productForm, sku: e.target.value })} /></label>
          <label>Product name<input required value={productForm.name} onChange={e => setProductForm({ ...productForm, name: e.target.value })} /></label>
          <label>Product type<select value={productForm.productType} onChange={e => setProductForm({ ...productForm, productType: e.target.value })}>{['consumer','industrial','packaging','electronic','textile','other'].map(v => <option key={v}>{v}</option>)}</select></label>
          <label>Initial BOM component<select value={productForm.componentId} onChange={e => setProductForm({ ...productForm, componentId: e.target.value })}><option value="">No component yet</option>{components.map(c => <option key={c._id} value={c._id}>{c.componentCode} · {c.name}</option>)}</select></label>
          {productForm.componentId && <label>Quantity<input type="number" min="0.000001" step="any" value={productForm.quantity} onChange={e => setProductForm({ ...productForm, quantity: e.target.value })} /></label>}
        </>}
        <button className="registry-primary" type="submit">Create {tab === 'materials' ? 'material' : tab === 'components' ? 'component' : 'product'}</button>
      </form>}
      {loading ? <p className="muted">Loading catalog…</p> : tab === 'materials' ? <div className="registry-list">{materials.map(m => <article className="registry-card" key={m._id}><div><span className="registry-code">{m.materialCode}</span><h3>{m.name}</h3><p className="muted">{m.category} · {m.recycledContentPercent}% recycled content · {m.status}</p></div></article>)}{!materials.length && <p className="muted">No materials found.</p>}</div> : tab === 'components' ? <div className="registry-list">{components.map(c => <article className="registry-card" key={c._id}><div><span className="registry-code">{c.componentCode}</span><h3>{c.name}</h3><p className="muted">{c.category} · {c.status}</p></div></article>)}{!components.length && <p className="muted">No components found.</p>}</div> : <div className="registry-list">{products.map(p => <article className="registry-card" key={p._id}><div><span className="registry-code">{p.sku} · REV {p.version}</span><h3>{p.name}</h3><p className="muted">{p.productType} · {p.lifecycleStatus}</p></div><div className="registry-actions"><button className="text-button" onClick={() => void discontinue(p._id)}>Discontinue</button></div></article>)}{!products.length && <p className="muted">No products found.</p>}</div>}
    </section>
  );
}
