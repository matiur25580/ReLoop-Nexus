import { useEffect, useState, type FormEvent } from 'react';
import RegistryWorkspace from './RegistryWorkspace';
import CatalogWorkspace from './CatalogWorkspace';
import ProductLifecycleWorkspace from './ProductLifecycleWorkspace';
import DigitalPassportWorkspace, { PublicPassportPage } from './DigitalPassportWorkspace';
import QualityWorkspace from './QualityWorkspace';
import OperationsWorkspace from './OperationsWorkspace';
import RecoveryWorkspace from './RecoveryWorkspace';
import SustainabilityWorkspace from './SustainabilityWorkspace';
import AdminWorkspace from './AdminWorkspace';

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:4000/api/v1';
type User = { id: string; email: string; fullName: string };
type Organization = { id: string; name: string; slug: string; role: string };
type AuthResponse = { user: User; accessToken: string; organizations?: Organization[] };
type OrganizationListResponse = { organizations: Array<{ organization: Organization; role: string; membershipId: string }> };

async function readError(response: Response): Promise<string> {
  try {
    const body = await response.json() as { error?: { message?: string } };
    return body.error?.message ?? 'The request could not be completed.';
  } catch {
    return 'The request could not be completed.';
  }
}

export default function App() {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [fullName, setFullName] = useState('');
  const [organizationName, setOrganizationName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [user, setUser] = useState<User | null>(null);
  const [accessToken, setAccessToken] = useState('');
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [loading, setLoading] = useState(false);
  const [booting, setBooting] = useState(true);
  const [error, setError] = useState('');
  const [selectedOrganization, setSelectedOrganization] = useState<Organization | null>(null);

  const loadOrganizations = async (token: string) => {
    const response = await fetch(`${API_BASE}/organizations`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!response.ok) throw new Error(await readError(response));
    const data = await response.json() as OrganizationListResponse;
    setOrganizations(data.organizations.map((item) => ({
      ...item.organization,
      role: item.role,
    })));
  };

  useEffect(() => {
    let active = true;
    fetch(`${API_BASE}/auth/refresh`, { method: 'POST', credentials: 'include' })
      .then(async (response) => {
        if (!response.ok) return null;
        return await response.json() as AuthResponse;
      })
      .then(async (data) => {
        if (!active || !data) return;
        setUser(data.user);
        setAccessToken(data.accessToken);
        await loadOrganizations(data.accessToken);
      })
      .catch(() => {
        if (active) setError('');
      })
      .finally(() => {
        if (active) setBooting(false);
      });
    return () => { active = false; };
  }, []);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setLoading(true);
    setError('');
    try {
      const payload = mode === 'register'
        ? { fullName, email, password, organizationName }
        : { email, password };
      const response = await fetch(`${API_BASE}/auth/${mode}`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!response.ok) throw new Error(await readError(response));
      const data = await response.json() as AuthResponse;
      setUser(data.user);
      setAccessToken(data.accessToken);
      setOrganizations(data.organizations ?? []);
      setPassword('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setLoading(false);
    }
  };

  const signOut = async () => {
    await fetch(`${API_BASE}/auth/logout`, { method: 'POST', credentials: 'include' });
    setUser(null);
    setAccessToken('');
    setOrganizations([]);
    setSelectedOrganization(null);
  };

  const openOrganization = async (organization: Organization) => {
    setError('');
    try {
      const response = await fetch(`${API_BASE}/organizations/${organization.id}`, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (!response.ok) throw new Error(await readError(response));
      const data = await response.json() as { organization: Organization };
      setSelectedOrganization({ ...data.organization, role: organization.role });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to open workspace.');
    }
  };

  const publicPassportMatch = window.location.pathname.match(/^\/passport\/([^/]+)$/);
  const publicPassportToken = publicPassportMatch?.[1];
  if (publicPassportToken) return <PublicPassportPage token={decodeURIComponent(publicPassportToken)} />;

  if (booting) return <main className="auth-shell"><div className="auth-card"><span className="brand-mark">R</span><p className="muted">Restoring your secure session…</p></div></main>;

  if (user) return (
    <main className="workspace-shell">
      <header className="workspace-nav">
        <a className="brand" href="/"><span className="brand-mark">R</span><span>reloop<span className="brand-light">nexus</span></span></a>
        <div className="user-menu"><span>{user.fullName}</span><button className="text-button" onClick={() => void signOut()}>Sign out</button></div>
      </header>
      <section className="workspace-content">
        <p className="eyebrow"><span className="pulse" /> ENTERPRISE WORKSPACE</p>
        <h1 className="workspace-heading">Good to see you,<br /><em>{user.fullName.split(' ')[0]}.</em></h1>
        <p className="hero-copy">Your organization access is verified against your active membership.</p>
        {error && <p className="form-error" role="alert">{error}</p>}
        {selectedOrganization ? (
          <section className="org-detail">
            <button className="text-button" onClick={() => setSelectedOrganization(null)}>← All workspaces</button>
            <p className="eyebrow">WORKSPACE VERIFIED</p>
            <h2>{selectedOrganization.name}</h2>
            <p className="muted">/{selectedOrganization.slug}</p>
            <span className="role-pill">{selectedOrganization.role}</span>
            <RegistryWorkspace organizationId={selectedOrganization.id} accessToken={accessToken} />
            <CatalogWorkspace organizationId={selectedOrganization.id} accessToken={accessToken} />
            <ProductLifecycleWorkspace organizationId={selectedOrganization.id} accessToken={accessToken} />
            <DigitalPassportWorkspace organizationId={selectedOrganization.id} accessToken={accessToken} />
            <QualityWorkspace organizationId={selectedOrganization.id} accessToken={accessToken} />
            <OperationsWorkspace organizationId={selectedOrganization.id} accessToken={accessToken} />
            <RecoveryWorkspace organizationId={selectedOrganization.id} accessToken={accessToken} />
            <SustainabilityWorkspace organizationId={selectedOrganization.id} accessToken={accessToken} />
            <AdminWorkspace organizationId={selectedOrganization.id} accessToken={accessToken} canManage={['owner','admin'].includes(selectedOrganization.role)} />
          </section>
        ) : (
          <section className="org-section">
            <div className="section-heading"><h2>Your workspaces</h2><span>{organizations.length} accessible</span></div>
            {organizations.length === 0 ? <p className="muted">No active organization memberships were found.</p> : (
              <div className="org-grid">{organizations.map((organization) => (
                <button className="org-card" key={organization.id} onClick={() => void openOrganization(organization)}>
                  <span className="org-icon">↗</span><strong>{organization.name}</strong>
                  <span className="muted">/{organization.slug}</span><span className="role-pill">{organization.role}</span>
                </button>
              ))}</div>
            )}
          </section>
        )}
      </section>
      <footer><span>RELOOP NEXUS <span className="footer-muted">/ IDENTITY & ACCESS</span></span><span>SESSION PROTECTED</span></footer>
    </main>
  );

  return (
    <main className="auth-shell">
      <nav className="auth-nav"><a className="brand" href="/"><span className="brand-mark">R</span><span>reloop<span className="brand-light">nexus</span></span></a><span className="nav-label">PRODUCT INTELLIGENCE PLATFORM</span></nav>
      <section className="auth-layout">
        <div className="auth-intro">
          <p className="eyebrow"><span className="pulse" /> THE CIRCULAR PRODUCT ECONOMY</p>
          <h1>Every product has a story.<br /><em>Make yours traceable.</em></h1>
          <p className="hero-copy">A connected intelligence layer for product provenance, lifecycle accountability, digital passports, and circular operations.</p>
          <div className="hero-meta"><span>PROVENANCE</span><i /><span>LIFECYCLE</span><i /><span>CIRCULARITY</span></div>
        </div>
        <form className="auth-card" onSubmit={(event) => void submit(event)}>
          <div className="auth-tabs">
            <button type="button" className={mode === 'login' ? 'active' : ''} onClick={() => { setMode('login'); setError(''); }}>Sign in</button>
            <button type="button" className={mode === 'register' ? 'active' : ''} onClick={() => { setMode('register'); setError(''); }}>Create account</button>
          </div>
          <h2>{mode === 'login' ? 'Welcome back' : 'Create your workspace'}</h2>
          <p className="muted">{mode === 'login' ? 'Sign in to access your organization.' : 'Your account will become the first owner of a new organization.'}</p>
          {mode === 'register' && <>
            <label>Full name<input value={fullName} onChange={(e) => setFullName(e.target.value)} autoComplete="name" required minLength={2} maxLength={120} /></label>
            <label>Organization name<input value={organizationName} onChange={(e) => setOrganizationName(e.target.value)} required minLength={2} maxLength={140} /></label>
          </>}
          <label>Work email<input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required /></label>
          <label>Password<input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} required minLength={mode === 'register' ? 12 : 1} /></label>
          {mode === 'register' && <p className="field-hint">Use 12+ characters with uppercase, lowercase, number, and symbol.</p>}
          {error && <p className="form-error" role="alert">{error}</p>}
          <button className="submit-button" type="submit" disabled={loading}>{loading ? 'Please wait…' : mode === 'login' ? 'Sign in securely' : 'Create account'}</button>
          <p className="auth-footnote">Refresh sessions use HttpOnly cookies. Organization access is checked by the API.</p>
        </form>
      </section>
      <footer><span>RELOOP NEXUS <span className="footer-muted">/ IDENTITY & ACCESS</span></span><span>BUILT FOR TRACEABLE OPERATIONS</span></footer>
    </main>
  );
}
