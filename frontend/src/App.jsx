import { useEffect, useState } from "react";
import { getConfig, getInputs, processImage, downloadUrl } from "./api.js";
import ControlsPanel from "./components/ControlsPanel.jsx";
import ImageGrid from "./components/ImageGrid.jsx";
import DemViewer3D from "./components/DemViewer3D.jsx";
import MetricsTable from "./components/MetricsTable.jsx";
import MathLab from "./components/MathLab.jsx";
import MoonHeader from "./components/MoonHeader.jsx";
import Landing from "./pages/Landing.jsx";

const TABS = ["Math lab", "Enhanced images", "DEMs", "3D viewer", "Metrics"];

export default function App() {
  const [config, setConfig] = useState(null);
  const [params, setParams] = useState(null);
  const [image, setImage] = useState(null);
  const [reference, setReference] = useState(null);
  const [results, setResults] = useState(null);
  const [tab, setTab] = useState("Math lab");
  const [inputs, setInputs] = useState({ images: [], references: [] });
  const [selected, setSelected] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [showLanding, setShowLanding] = useState(true);

  useEffect(() => { getInputs().then(setInputs); }, []);

  useEffect(() => {
    getConfig()
      .then((c) => {
        setConfig(c);
        setParams({
          enhancements: ["Original", "CLAHE", "CLAHE strong (clip 4)", "Histogram equalisation", "Retinex (single-scale)"],
          models: ["Lambertian", "Hapke"],
          size: c.defaults.size,
          lambSun: c.defaults.lamb_sun,
          hapkeSun: c.defaults.hapke_sun,
          hapkeIters: c.defaults.hapke_iters,
        });
      })
      .catch((e) => setError(e.message));
  }, []);

  async function run() {
    if (!image) return setError("Choose an image first.");
    setError(""); setLoading(true);
    try {
      const res = await processImage({ image, reference, params });
      setResults(res);
      setSelected(res.dems[0]?.name ?? null);
      setTab("DEMs");
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }

  const selectedDem = results?.dems.find((d) => d.name === selected);

  if (showLanding) {
    return <Landing onEnter={() => setShowLanding(false)} />;
  }

  return (
    <div className="app">
      <header className="workspace-header">
        <button className="home-return" onClick={() => setShowLanding(true)} aria-label="Return to landing page" title="Return to landing page">
          <span aria-hidden="true">←</span> Home
        </button>
        <MoonHeader />
        <div className="workspace-brand">
          <h1>MoonTrace</h1>
          <p>Lunar Topography <span>·</span> Photoclinometry Analysis</p>
        </div>
        <div className="workspace-status"><span /> ANALYSIS WORKSPACE</div>
      </header>

      <aside>
        {params && (
          <ControlsPanel
            inputs={inputs} config={config} params={params} setParams={setParams}
            image={image} setImage={setImage}
            reference={reference} setReference={setReference}
            onRun={run} loading={loading}
          />
        )}
        {error && <div className="error">{error}</div>}
      </aside>

      <main>
        <nav className="tabs">
          {TABS.map((t) => (
            <button key={t} className={t === tab ? "on" : ""} onClick={() => setTab(t)}>{t}</button>
          ))}
          {results && <a className="dl" href={downloadUrl(results.id)}>⬇ Download .npy zip</a>}
        </nav>

        {tab === "Math lab" && params && <MathLab image={image} reference={reference} config={config} params={params} />}

        {tab !== "Math lab" && !results && !loading && <div className="empty">Pick an image and press <b>Generate DEMs</b> — or open the <b>Math lab</b> tab to watch one DEM being computed step by step.</div>}
        {tab !== "Math lab" && loading && <div className="empty">Running the pipeline… Hapke runs are the slow part.</div>}
        {tab !== "Math lab" && results && (
          <>
            {tab === "Enhanced images" && (
              <ImageGrid items={results.enhanced.map((e) => ({ title: e.name, src: e.image }))} />
            )}

            {tab === "DEMs" && (
              <>
                <ImageGrid
                  items={results.dems.map((d) => ({ title: d.name, src: d.preview, hill: d.hillshade, id: d.name }))}
                  selected={selected}
                  onSelect={(id) => { setSelected(id); }}
                  showHillshadeToggle
                />
                <p className="hint">Click a DEM to select it, then open the <b>3D viewer</b> tab.</p>
              </>
            )}

            {tab === "3D viewer" && (
              <>
                <select value={selected ?? ""} onChange={(e) => setSelected(e.target.value)}>
                  {results.dems.map((d) => <option key={d.name}>{d.name}</option>)}
                </select>
                {selectedDem && <DemViewer3D heights={selectedDem.heights} />}
              </>
            )}

            {tab === "Metrics" && <MetricsTable dems={results.dems} hasRef={!!results.reference} />}
          </>
        )}
      </main>
    </div>
  );
}
