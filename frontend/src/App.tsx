const features = [
  {title: 'Frontend', detail: 'React + Vite + Typescript'},
  {title: 'Backend', detail: 'Node.js + Typescript'},
];

function App() {
  return <main className="app">
    <header className="hero">
        <span className="eyebrow">TraceLab · Milestone 1</span>
        <h1>API Incident &amp; Dependency Explorer</h1>
        <p className="lead">
          Fondasi project siap. Frontend dan backend berjalan terpisah di lingkungan lokal.
        </p>
      </header>

      <section className="status-grid" aria-label="Application status">
        {features.map((feature) => (
          <article key={feature.title} className="status-card">
            <span className="status-dot" aria-hidden="true" />
            <div>
              <h2>{feature.title}</h2>
              <p>{feature.detail}</p>
            </div>
            <span className="status-label">Ready</span>
          </article>
        ))}
      </section>

      <footer className="footer">
        Fase 1 selesai. Berikutnya: First GraphQL Server.
      </footer>
  </main>
}

export default App