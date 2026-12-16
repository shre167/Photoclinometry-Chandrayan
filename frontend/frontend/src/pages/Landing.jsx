import "../styles/landing.css";

export default function Landing({ onEnter }) {
  return (
    <div className="landing">
      <div className="landing-topline">
        <a className="landing-brand" href="#home" aria-label="MoonTrace home" onClick={(e) => e.preventDefault()}>
          <span className="brand-mark" aria-hidden="true">◐</span>
          <span>MOONTRACE</span>
        </a>
        <nav className="landing-nav" aria-label="Main navigation">
          <a href="#overview">Overview</a>
          <a href="#capabilities">Capabilities</a>
          <a href="#method">Methodology</a>
        </nav>
        <button className="nav-enter" onClick={onEnter}>Open workspace <span aria-hidden="true">↗</span></button>
      </div>

      <main className="landing-hero" id="home">
        <div className="hero-image" aria-hidden="true" />
        <div className="hero-shade" aria-hidden="true" />
        <div className="hero-content" id="overview">
          <div className="eyebrow"><span className="eyebrow-line" /> LUNAR TERRAIN INTELLIGENCE</div>
          <h1>Read the surface.<br /><span>Reveal the terrain.</span></h1>
          <p className="hero-description">
            A computational workspace for reconstructing lunar topography from orbital imagery through photoclinometry and shape-from-shading.
          </p>
          <div className="hero-actions">
            <button className="primary-cta" onClick={onEnter}>Explore MoonTrace <span aria-hidden="true">→</span></button>
            <a className="secondary-cta" href="#capabilities">Discover the platform <span aria-hidden="true">↓</span></a>
          </div>
          <div className="hero-caption"><span className="caption-dot" /> PHOTOCLINOMETRY · DIGITAL ELEVATION MODELS · 3D TERRAIN</div>
        </div>
        <div className="hero-index"><span>01</span><i /> LUNAR SURFACE ANALYSIS</div>
      </main>

      <section className="capabilities" id="capabilities">
        <div className="capabilities-intro">
          <span className="section-kicker">THE WORKSPACE</span>
          <h2>From orbital imagery<br />to surface understanding.</h2>
        </div>
        <div className="capability-grid" id="method">
          <article className="capability-card"><span className="capability-number">01</span><h3>Shape from shading</h3><p>Estimate surface relief by interpreting illumination and pixel intensity across lunar imagery.</p></article>
          <article className="capability-card"><span className="capability-number">02</span><h3>Reflectance modelling</h3><p>Compare Lambertian and Hapke models to explore different assumptions of lunar surface reflectance.</p></article>
          <article className="capability-card"><span className="capability-number">03</span><h3>Terrain visualisation</h3><p>Inspect generated elevation models, hillshades and interactive three-dimensional terrain.</p></article>
        </div>
      </section>
      <footer className="landing-footer"><span>MOONTRACE</span><span>LUNAR PHOTOMORPHOMETRY WORKSPACE</span><span>RESEARCH · ANALYSIS · VISUALISATION</span></footer>
    </div>
  );
}
