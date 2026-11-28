const capabilities = [
  { number: '01', title: 'Know every origin', detail: 'Connect suppliers, facilities, materials, and components to a trusted product record.' },
  { number: '02', title: 'Trace every transition', detail: 'Build a time-ordered history from manufacturing and distribution to repair and recovery.' },
  { number: '03', title: 'Prove every claim', detail: 'Attach controlled evidence metadata to quality, compliance, and sustainability assertions.' }
];
export default function App() {
  return (
    <main className="shell">
      <nav className="nav">
        <a className="brand" href="/" aria-label="ReLoop Nexus home"><span className="brand-mark">R</span><span>reloop<span className="brand-light">nexus</span></span></a>
        <span className="nav-label">PRODUCT INTELLIGENCE PLATFORM</span>
      </nav>
      <section className="hero">
        <p className="eyebrow"><span className="pulse" /> THE CIRCULAR PRODUCT ECONOMY</p>
        <h1>Every product has a story.<br /><em>Make yours traceable.</em></h1>
        <p className="hero-copy">A connected intelligence layer for product provenance, lifecycle accountability, digital passports, and circular operations.</p>
        <div className="hero-meta"><span>PROVENANCE</span><i /><span>LIFECYCLE</span><i /><span>CIRCULARITY</span></div>
      </section>
      <section className="capabilities" aria-label="Platform principles">
        {capabilities.map((item) => <article className="capability" key={item.number}>
          <span className="cap-number">{item.number}</span><h2>{item.title}</h2><p>{item.detail}</p>
        </article>)}
      </section>
      <footer><span>RELOOP NEXUS <span className="footer-muted">/ FOUNDATION</span></span><span>BUILDING TRUST ACROSS THE PRODUCT LIFECYCLE</span></footer>
    </main>
  );
}
