import { useCallback, useEffect, useState, type FormEvent } from 'react';

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:4000/api/v1';
type Overview = {
  generatedAt: string; organization: { name: string; slug: string; status: string };
  access: { activeMembers: number; suspendedMembers: number };
  registry: { suppliers: number; facilities: number };
  catalog: { materials: number; components: number; products: number; productsByStatus: Record<string,number> };
  traceability: { publishedPassports: number; lifecycleEvents: number };
  assurance: { qualityCases: number; qualityByStatus: Record<string,number> };
  operations: { total: number; byType: Record<string,number> };
  recovery: { total: number; byStatus: Record<string,number> };
  integrations: { activeRegistrations: number };
  dataBoundary: string;
};
type Activity = { id:string; domain:string; action:string; entityType:string; entityId:string; actorUserId:string; occurredAt:string; changedFields?:string[]; fromStatus?:string; toStatus?:string; phaseBefore?:string; phaseAfter?:string };
type Integration = { _id:string; name:string; providerType:string; externalSystem?:string; status:string; authenticationMode:string; scopes:string[]; notes?:string; hasSecretReference:boolean; updatedAt:string };
type Props = { organizationId:string; accessToken:string; canManage:boolean };
async function request<T>(path:string, token:string, init?:RequestInit):Promise<T> {
  const response=await fetch(`${API_BASE}${path}`,{...init,headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json',...(init?.headers??{})}});
  if(!response.ok){const body=await response.json().catch(()=>({})) as {error?:{message?:string}};throw new Error(body.error?.message??'The request could not be completed.');}
  if(response.status===204)return undefined as T;
  return response.json() as Promise<T>;
}
const pretty=(value:string)=>value.replaceAll('-',' ').replaceAll('_',' ');
const fmt=(value:number)=>new Intl.NumberFormat().format(value);

export default function AdminWorkspace({organizationId,accessToken,canManage}:Props){
  const [overview,setOverview]=useState<Overview|null>(null);
  const [activity,setActivity]=useState<Activity[]>([]);
  const [integrations,setIntegrations]=useState<Integration[]>([]);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  const [showForm,setShowForm]=useState(false);
  const [name,setName]=useState('');
  const [providerType,setProviderType]=useState('erp');
  const [externalSystem,setExternalSystem]=useState('');
  const [authenticationMode,setAuthenticationMode]=useState('none');
  const [secretReference,setSecretReference]=useState('');
  const [scopes,setScopes]=useState('');
  const [notes,setNotes]=useState('');
  const [saving,setSaving]=useState(false);

  const load=useCallback(async()=>{
    setLoading(true);setError('');
    try{
      const [o,a,i]=await Promise.all([
        request<{overview?:Overview}&Overview>(`/organizations/${organizationId}/admin/overview`,accessToken),
        request<{items:Activity[]}>(`/organizations/${organizationId}/admin/activity?limit=30`,accessToken),
        request<{items:Integration[]}>(`/organizations/${organizationId}/admin/integrations?limit=50`,accessToken),
      ]);
      setOverview(o as Overview);setActivity(a.items);setIntegrations(i.items);
    }catch(e){setError(e instanceof Error?e.message:'Unable to load administration workspace.');}
    finally{setLoading(false);}
  },[accessToken,organizationId]);
  useEffect(()=>{void load();},[load]);

  const createIntegration=async(event:FormEvent<HTMLFormElement>)=>{
    event.preventDefault();setSaving(true);setError('');setNotice('');
    try{
      await request(`/organizations/${organizationId}/admin/integrations`,accessToken,{method:'POST',body:JSON.stringify({
        name,providerType,externalSystem:externalSystem||undefined,authenticationMode,
        secretReference:secretReference||undefined,scopes:scopes.split(',').map(v=>v.trim()).filter(Boolean),notes:notes||undefined,
      })});
      setName('');setExternalSystem('');setSecretReference('');setScopes('');setNotes('');setAuthenticationMode('none');setShowForm(false);
      setNotice('Integration registration created. No external connection was tested.');await load();
    }catch(e){setError(e instanceof Error?e.message:'Unable to register integration.');}
    finally{setSaving(false);}
  };
  const changeStatus=async(item:Integration,status:string)=>{
    setError('');setNotice('');
    try{await request(`/organizations/${organizationId}/admin/integrations/${item._id}`,accessToken,{method:'PATCH',body:JSON.stringify({status})});setNotice(`Integration status changed to ${pretty(status)}.`);await load();}
    catch(e){setError(e instanceof Error?e.message:'Unable to update integration.');}
  };
  const retire=async(item:Integration)=>{
    if(!window.confirm(`Retire integration registration "${item.name}"? This does not revoke credentials in an external vault.`))return;
    setError('');setNotice('');
    try{await request(`/organizations/${organizationId}/admin/integrations/${item._id}`,accessToken,{method:'DELETE'});setNotice('Integration registration retired. External credentials were not changed.');await load();}
    catch(e){setError(e instanceof Error?e.message:'Unable to retire integration.');}
  };

  const metrics=overview?[
    ['Active members',overview.access.activeMembers],['Suppliers',overview.registry.suppliers],['Facilities',overview.registry.facilities],['Products',overview.catalog.products],
    ['Materials',overview.catalog.materials],['Components',overview.catalog.components],['Published passports',overview.traceability.publishedPassports],['Lifecycle events',overview.traceability.lifecycleEvents],
    ['Quality cases',overview.assurance.qualityCases],['Operations',overview.operations.total],['Recovery cases',overview.recovery.total],['Integration registrations',overview.integrations.registrations],
  ] as Array<[string,number]>:[];
  return <section className="registry-section admin-workspace">
    <div className="registry-heading"><div><p className="eyebrow">GOVERNANCE / ANALYTICS / CONNECTIVITY</p><h2>Enterprise analytics & administration</h2><p className="muted">Organization-wide operational inventory, recorded activity and integration governance.</p></div><button className="registry-primary" onClick={()=>void load()} disabled={loading}>Refresh data</button></div>
    {error&&<p className="form-error" role="alert">{error}</p>}{notice&&<p className="registry-notice" role="status">{notice}</p>}
    {loading&&!overview?<p className="muted">Loading organization analytics…</p>:overview&&<>
      <div className="admin-summary-meta"><span>{overview.organization.name} · /{overview.organization.slug}</span><span>Updated {new Date(overview.generatedAt).toLocaleString()}</span></div>
      <div className="admin-metric-grid">{metrics.map(([label,value])=><article key={label}><span>{label}</span><strong>{fmt(value)}</strong></article>)}</div>
      <div className="admin-detail-grid">
        <article className="admin-panel"><h3>Quality workflow distribution</h3>{Object.entries(overview.assurance.qualityByStatus).length?Object.entries(overview.assurance.qualityByStatus).map(([key,value])=><div className="admin-breakdown" key={key}><span>{pretty(key)}</span><strong>{fmt(value)}</strong></div>):<p className="muted">No quality cases recorded.</p>}</article>
        <article className="admin-panel"><h3>Recovery workflow distribution</h3>{Object.entries(overview.recovery.byStatus).length?Object.entries(overview.recovery.byStatus).map(([key,value])=><div className="admin-breakdown" key={key}><span>{pretty(key)}</span><strong>{fmt(value)}</strong></div>):<p className="muted">No recovery cases recorded.</p>}</article>
        <article className="admin-panel"><h3>Product lifecycle status</h3>{Object.entries(overview.catalog.productsByStatus).length?Object.entries(overview.catalog.productsByStatus).map(([key,value])=><div className="admin-breakdown" key={key}><span>{pretty(key)}</span><strong>{fmt(value)}</strong></div>):<p className="muted">No products registered.</p>}</article>
        <article className="admin-panel"><h3>Operations by type</h3>{Object.entries(overview.operations.byType).length?Object.entries(overview.operations.byType).map(([key,value])=><div className="admin-breakdown" key={key}><span>{pretty(key)}</span><strong>{fmt(value)}</strong></div>):<p className="muted">No operations recorded.</p>}</article>
      </div>
      <p className="admin-boundary">{overview.dataBoundary}</p>
    </>}
    <div className="admin-section-heading"><div><p className="eyebrow">CONNECTOR INVENTORY</p><h3>Integration governance</h3><p className="muted">Track planned and configured connector registrations, ownership and vault references.</p></div>{canManage&&<button className="registry-primary" onClick={()=>setShowForm(v=>!v)}>{showForm?'Close':'Register integration'}</button>}</div>
    {showForm&&canManage&&<form className="registry-form admin-integration-form" onSubmit={createIntegration}>
      <label>Connection name<input value={name} onChange={e=>setName(e.target.value)} minLength={2} maxLength={120} required placeholder="SAP ERP - Production" /></label>
      <label>Provider category<select value={providerType} onChange={e=>setProviderType(e.target.value)}><option value="erp">ERP</option><option value="plm">PLM</option><option value="wms">WMS</option><option value="shipping">Shipping</option><option value="recycler">Recycler</option><option value="object-storage">Object storage</option><option value="webhook">Webhook</option><option value="other">Other</option></select></label>
      <label>External system<input value={externalSystem} onChange={e=>setExternalSystem(e.target.value)} maxLength={120} placeholder="System / vendor label" /></label>
      <label>Authentication mode<select value={authenticationMode} onChange={e=>setAuthenticationMode(e.target.value)}><option value="none">No credentials</option><option value="api-key-reference">API key (vault reference)</option><option value="oauth-reference">OAuth (vault reference)</option><option value="managed-identity">Managed identity</option><option value="other">Other</option></select></label>
      {['api-key-reference','oauth-reference'].includes(authenticationMode)&&<label>Secret vault reference<input value={secretReference} onChange={e=>setSecretReference(e.target.value)} required maxLength={180} placeholder="vault/reloop/erp-prod" /></label>}
      <label>Requested scopes (comma separated)<input value={scopes} onChange={e=>setScopes(e.target.value)} placeholder="products:read, suppliers:read" /></label>
      <label>Notes<input value={notes} onChange={e=>setNotes(e.target.value)} maxLength={1000} placeholder="Purpose, owner or implementation notes" /></label>
      <button className="registry-primary" type="submit" disabled={saving}>{saving?'Saving…':'Save registration'}</button>
      <p className="field-hint admin-form-note">Enter only an opaque vault reference, never a token, password or API key. This registry does not connect to or validate the external service.</p>
    </form>}
    <div className="admin-integration-list">{integrations.length?integrations.map(item=><article className="admin-integration" key={item._id}>
      <div><span className="registry-code">{pretty(item.providerType)} · {pretty(item.status)}</span><h4>{item.name}</h4><p className="muted">{item.externalSystem||'External system not specified'} · Auth: {pretty(item.authenticationMode)} · Vault ref: {item.hasSecretReference?'registered':'not registered'}</p><p className="muted">{item.scopes.length?item.scopes.join(' · '):'No scopes declared'}</p></div>
      {canManage&&<div className="admin-integration-actions">{item.status==='planned'?<button className="text-button" onClick={()=>void changeStatus(item,'configured')}>Mark configured</button>:item.status==='paused'?<button className="text-button" onClick={()=>void changeStatus(item,'configured')}>Resume</button>:item.status==='configured'&&<button className="text-button" onClick={()=>void changeStatus(item,'paused')}>Pause</button>}<button className="text-button" onClick={()=>void retire(item)}>Retire</button></div>}
    </article>):<p className="muted">No integration registrations yet.</p>}</div>
    <div className="admin-section-heading"><div><p className="eyebrow">AUDIT / ACTIVITY</p><h3>Recent organization activity</h3><p className="muted">Recorded changes across registry, catalog, lifecycle, quality, operations, recovery and integrations.</p></div></div>
    <div className="admin-activity-list">{activity.length?activity.map(event=><article key={`${event.domain}-${event.id}`}><span className="admin-activity-domain">{pretty(event.domain)}</span><div><strong>{pretty(event.action)}</strong><p className="muted">{pretty(event.entityType)} · {event.entityId.slice(-8)} · Actor {event.actorUserId.slice(-8)}</p>{event.changedFields?.length?<p className="muted">Fields: {event.changedFields.join(', ')}</p>:event.fromStatus||event.phaseBefore?<p className="muted">{event.fromStatus??event.phaseBefore} → {event.toStatus??event.phaseAfter}</p>:null}</div><time>{new Date(event.occurredAt).toLocaleString()}</time></article>):<p className="muted">No audit activity recorded.</p>}</div>
    <p className="admin-boundary">Connector registrations are governance metadata only. No outbound webhooks, synchronization jobs, OAuth exchange, secret retrieval, health checks or external data transfers are executed by this milestone.</p>
  </section>;
}
