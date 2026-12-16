import { useEffect, useMemo, useState } from "react";
import { traceImage } from "../api.js";
import DemViewer3D from "./DemViewer3D.jsx";
import { Line, Hist, Scatter } from "./Plot.jsx";

const f = (v, d = 4) => (typeof v === "number" && isFinite(v) ? v.toFixed(d) : "–");
const sg = (v, d = 4) => (v < 0 ? `(${f(v, d)})` : f(v, d));

function decode(a) {
  try {
    const bin = atob(a.b64), u = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    return { w: a.w, h: a.h, d: new Float32Array(u.buffer) };
  } catch (e) {
    console.error("Failed to decode array:", a, e);
    throw e;
  }
}

function MapView({ title, src, note, n, probe, setProbe, spatial = true }) {
  const click = (e) => {
    if (!spatial) return;
    const r = e.currentTarget.getBoundingClientRect();
    setProbe({ x: Math.min(n - 1, Math.floor(((e.clientX - r.left) / r.width) * n)), y: Math.min(n - 1, Math.floor(((e.clientY - r.top) / r.height) * n)) });
  };
  return (
    <figure className="map">
      <div className="mapbox" onClick={click} style={{ cursor: spatial ? "crosshair" : "default" }}>
        <img src={src} alt={title} />
        {spatial && <i className="cross" style={{ left: `${((probe.x + 0.5) / n) * 100}%`, top: `${((probe.y + 0.5) / n) * 100}%` }} />}
      </div>
      <figcaption>{title}{note && <small>{note}</small>}</figcaption>
    </figure>
  );
}

const Step = ({ n, title, children }) => <section className="step"><h2><span>{n}</span>{title}</h2>{children}</section>;
const Formula = ({ children }) => <pre className="formula">{children}</pre>;
const Row = ({ children }) => <div className="maprow">{children}</div>;
const Note = ({ kind = "info", children }) => <p className={`callout ${kind}`}>{children}</p>;

function SunDial({ az, el }) {
  const a = (az * Math.PI) / 180, r = 40 * Math.cos((el * Math.PI) / 180);
  return (
    <svg viewBox="-50 -50 100 100" className="dial">
      <circle r="42" fill="none" stroke="#3a4356" /><text y="-44" textAnchor="middle" fontSize="7" fill="#8b94a7">+y</text>
      <text x="44" y="2" fontSize="7" fill="#8b94a7">+x</text>
      <line x1="0" y1="0" x2={r * Math.cos(a)} y2={-r * Math.sin(a)} stroke="#ffb86b" strokeWidth="3" />
      <circle cx={r * Math.cos(a)} cy={-r * Math.sin(a)} r="4" fill="#ffd27a" />
    </svg>
  );
}

function Probe({ data, A, probe, iterFrame }) {
  const n = data.size, i = probe.y * n + probe.x, at = (k) => A[k].d[i];
  const [sx, sy, sz] = data.sun.vec, I = at("I");
  const L = [`pixel (x=${probe.x}, y=${probe.y})        I = ${f(I)}`, `sun s = (${f(sx)}, ${f(sy)}, ${f(sz)})`, ""];
  if (data.model === "Lambertian") {
    const lam = data.lambertian.params.lam, den = sx * sx + sy * sy + lam;
    const p = (sx * (sz - I)) / den, q = (sy * (sz - I)) / den;
    L.push(`den = sx² + sy² + λ = ${f(sx)}² + ${f(sy)}² + ${lam} = ${f(den)}`,
      `p = sx·(sz − I)/den = ${f(sx)}·(${f(sz)} − ${f(I)})/${f(den)} = ${f(p)}    [backend ${f(at("p"))}]`,
      `q = sy·(sz − I)/den = ${f(sy)}·(${f(sz)} − ${f(I)})/${f(den)} = ${f(q)}    [backend ${f(at("q"))}]`, "",
      `z_raw  = ${f(at("z_raw"))}   (needs the whole image: FFT is global)`,
      `z_final = ${f(at("z_final"))}   (after plane removal + Gaussian blur)`);
  } else {
    const h = data.hapke.params, th = h.theta_rad;
    const a = at("sx"), b = at("sy"), nn = Math.hypot(a, b, 1);
    const n3 = [-a / nn, -b / nn, 1 / nn], ci = Math.min(1, Math.max(0, n3[0] * sx + n3[1] * sy + n3[2] * sz));
    const R = ((h.w * ci) / (ci + 0.01)) * (1 + th * th), res = I - R;
    L.push(`after ${iterFrame} iterations (final DEM shown):`,
      `slopes  sx = ${f(a)}   sy = ${f(b)}      (finite differences of the DEM)`,
      `normal  n = (−sx, −sy, 1)/‖·‖ = (${f(n3[0])}, ${f(n3[1])}, ${f(n3[2])})`,
      `cos_i = n·s = ${f(ci)}    [backend ${f(at("cos_i"))}]`,
      `R = w·cos_i/(cos_i+0.01)·(1+θ²) = ${h.w}·${f(ci)}/(${f(ci)}+0.01)·${f(1 + th * th)} = ${f(R)}    [backend ${f(at("R"))}]`,
      `residual = I − R = ${f(I)} − ${f(R)} = ${f(res)}    [backend ${f(at("res"))}]`,
      `next update:  dem += lr·residual = ${h.lr}·${sg(res)} = ${sg(h.lr * res)}`, "",
      `z_raw = ${f(at("z_raw"))}   z_final = ${f(at("z_final"))}`);
  }
  return <div className="probe"><b>🔬 Pixel probe</b> <small>click any map to move it</small><pre>{L.join("\n")}</pre></div>;
}

const DEFAULT_LAB = { lam: 0.02, sigma: 2, w: 0.3, theta: 20, lr: 0.1, iters: 50 };

export default function MathLab({ image, reference, config, params }) {
  const [model, setModel] = useState("Lambertian");
  const [enh, setEnh] = useState("CLAHE");
  const [size, setSize] = useState(128);
  const [lab, setLab] = useState(DEFAULT_LAB);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [probe, setProbe] = useState({ x: 64, y: 64 });
  const [fi, setFi] = useState(0);
  const [playing, setPlaying] = useState(false);
  const setL = (k) => (e) => setLab({ ...lab, [k]: +e.target.value });

  async function run() {
    setError(""); setLoading(true); setPlaying(false);
    try {
      const d = await traceImage({ image, reference, model, enhancement: enh, size, lab,
        sun: model === "Lambertian" ? params.lambSun : params.hapkeSun });
      console.log("Trace data received:", d);
      setData(d); setProbe({ x: size >> 1, y: size >> 1 }); setFi(0);
    } catch (e) { 
      console.error("Trace error:", e);
      setError(e.message); 
    } finally { 
      setLoading(false); 
    }
  }

  const key = data && (data.model === "Lambertian" ? "lambertian" : "hapke");
  const A = useMemo(() => data && Object.fromEntries(Object.entries(data[key].arrays).map(([k, v]) => [k, decode(v)])), [data]);
  const frames = data?.hapke?.frames;
  useEffect(() => {
    if (!playing || !frames) return;
    const t = setInterval(() => setFi((i) => { if (i + 1 >= frames.length) { setPlaying(false); return i; } return i + 1; }), 250);
    return () => clearInterval(t);
  }, [playing, frames]);

  const n = data?.size, mv = (title, src, o = {}) => <MapView title={title} src={src} n={n} probe={probe} setProbe={setProbe} {...o} />;
  const sun = data?.sun;

  return (
    <div className="lab">
      <div className="labbar">
        <label>Model <select value={model} onChange={(e) => setModel(e.target.value)}>{config.models.map((m) => <option key={m}>{m}</option>)}</select></label>
        <label>Enhancement <select value={enh} onChange={(e) => setEnh(e.target.value)}>{config.enhancements.map((m) => <option key={m}>{m}</option>)}</select></label>
        <label>Trace size <select value={size} onChange={(e) => setSize(+e.target.value)}>{[64, 96, 128, 192, 256].map((s) => <option key={s} value={s}>{s}²</option>)}</select></label>
        {model === "Lambertian" ? (<>
          <label>λ <input type="number" step="0.005" value={lab.lam} onChange={setL("lam")} /></label>
          <label>blur σ <input type="number" step="0.5" value={lab.sigma} onChange={setL("sigma")} /></label>
        </>) : (<>
          <label>albedo w <input type="number" step="0.05" value={lab.w} onChange={setL("w")} /></label>
          <label>θ° <input type="number" value={lab.theta} onChange={setL("theta")} /></label>
          <label>lr <input type="number" step="0.02" value={lab.lr} onChange={setL("lr")} /></label>
          <label>iters <input type="number" min="1" max="300" value={lab.iters} onChange={setL("iters")} /></label>
          <label>blur σ <input type="number" step="0.5" value={lab.sigma} onChange={setL("sigma")} /></label>
        </>)}
        <button className="run inline" disabled={!image || loading} onClick={run}>{loading ? "Tracing…" : data ? "Re-run trace" : "Trace this DEM"}</button>
      </div>
      <p className="hint">Uses the image, reference and sun angles chosen in the sidebar. The trace is a small-size re-run of one model + enhancement so every intermediate array can be shown.</p>
      {!image && <div className="empty small">Pick an image in the sidebar first.</div>}
      {error && <div className="error">{error}</div>}

      {data && A && (<>
        <Probe data={data} A={A} probe={probe} iterFrame={data.model === "Hapke" ? data.hapke.params.iters : 0} />

        <Step n="1" title="Image → normalised intensity I ∈ [0, 1]">
          <Formula>{`I = pixel / 255            then enhancement: "${data.enhancement}"`}</Formula>
          <Row>
            {mv("resized input", data.input.raw)}{mv("enhanced  I", data.input.enhanced)}
            <div><Hist a={data.input.hist_raw} b={data.input.hist_enh} labelA="before" labelB="after" />
              <p className="hint">mean I: {f(data.input.stats_raw.mean, 3)} → {f(data.input.stats_enh.mean, 3)} · std: {f(data.input.stats_raw.std, 3)} → {f(data.input.stats_enh.std, 3)}</p></div>
          </Row>
          <p className="why">Shape-from-shading reads brightness as a clue to surface tilt, so the enhancement changes the DEM directly: it re-spreads the histogram, which changes every slope in step 3.</p>
        </Step>

        <Step n="2" title="Sun direction vector s">
          <Row>
            <SunDial az={sun.az} el={sun.el} />
            <Formula>{`s = ( cos(el)·cos(az),  cos(el)·sin(az),  sin(el) )
az = ${sun.az}°   el = ${sun.el}°
s = (${f(sun.vec[0])}, ${f(sun.vec[1])}, ${f(sun.vec[2])})        ‖s‖ = 1`}</Formula>
          </Row>
          <p className="why">Which side the light comes from decides which tilts look bright. The dial shows the horizontal direction (az); a lower elevation means longer shadows and stronger relief.</p>
        </Step>

        {data.model === "Lambertian" && (() => {
          const L = data.lambertian, pr = L.params;
          const [sx, sy, sz] = sun.vec;
          return (<>
            <Step n="3" title="Intensity → surface slopes p = ∂z/∂x, q = ∂z/∂y">
              <Formula>{`den = sx² + sy² + λ = ${f(sx)}² + ${f(sy)}² + ${pr.lam} = ${f(pr.den)}
p = sx·(sz − I) / den          q = sy·(sz − I) / den`}</Formula>
              <Row>{mv("p  (slope in x)", L.maps.p, { note: `range ${f(L.stats.p.min, 2)} … ${f(L.stats.p.max, 2)}` })}{mv("q  (slope in y)", L.maps.q, { note: `range ${f(L.stats.q.min, 2)} … ${f(L.stats.q.max, 2)}` })}</Row>
              <p className="why">Small-slope Lambertian approximation used in the repo: pixels brighter than sz are treated as tilted away from the sun, darker as tilted towards it. λ stops the division blowing up. Red/blue = positive/negative slope.</p>
            </Step>

            <Step n="4" title="Slopes → height with Frankot–Chellappa (FFT integration)">
              <Formula>{`P = FFT2{p}     Q = FFT2{q}
Ẑ(ωx,ωy) = ( −i·ωx·P − i·ωy·Q ) / ( ωx² + ωy² ),    Ẑ(0,0) = 0
z_raw = Re{ IFFT2{Ẑ} }`}</Formula>
              <Row>
                {mv("log|P|  spectrum of p", L.maps.Pspec, { spatial: false })}{mv("log|Q|  spectrum of q", L.maps.Qspec, { spatial: false })}
                {mv("1/(ωx²+ωy²) weight", L.maps.denom, { spatial: false, note: "log scale; centre = low freq" })}{mv("log|Ẑ|", L.maps.Zspec, { spatial: false })}
                {mv("z_raw (height)", L.maps.z_raw)}
              </Row>
              <p className="why">p and q are noisy estimates of the same surface, so they are not perfectly consistent. FC finds the height whose slopes are closest (least squares) to them, in the frequency domain. Dividing by ω² is what makes low frequencies (broad shape) dominate. ωx=ωy=0 is the unknown height offset, so it's set to 0.</p>
            </Step>

            <Step n="5" title="Remove tilted plane, then Gaussian smooth">
              <Formula>{`plane: z ≈ a·x + b·y + c   →  a = ${f(pr.plane[0], 5)}, b = ${f(pr.plane[1], 5)}, c = ${f(pr.plane[2], 4)}   (least squares)
z_final = GaussianBlur( z_raw − plane , σ = ${pr.sigma} )`}</Formula>
              <Row>{mv("fitted plane", L.maps.plane)}{mv("z_raw − plane", L.maps.z_detrended)}{mv("z_final  (DEM)", L.maps.z_final, { note: `std ${f(L.stats.z_final.std, 3)}` })}</Row>
              <p className="why">FFT integration leaves a large artificial tilt/bowl; subtracting the best-fit plane removes it. The blur then suppresses pixel noise.</p>
            </Step>

            <Step n="6" title="Sanity check: re-light the slopes and compare to the input">
              <Formula>{`n = (−p, −q, 1)/‖·‖      I_pred = clip(n·s, 0, 1)      corr(I, I_pred) = ${f(L.reshade_corr, 4)}`}</Formula>
              <Row>{mv("input I", data.input.enhanced)}{mv("I_pred from slopes", L.maps.reshade)}</Row>
            </Step>
          </>);
        })()}

        {data.model === "Hapke" && (() => {
          const H = data.hapke, pr = H.params, fr = frames[Math.min(fi, frames.length - 1)];
          const first = H.history[0].rmse, last = H.history[H.history.length - 1].rmse;
          return (<>
            <Step n="3" title="Reflectance model R(slope)  (simplified Hapke)">
              <Formula>{`n = (−sx, −sy, 1)/‖·‖            cos_i = clip(n·s, 0, 1)
R = w · cos_i / (cos_i + 0.01) · (1 + θ²)
  = ${pr.w} · cos_i / (cos_i + 0.01) · (1 + ${f(pr.theta_rad, 4)}²)     θ = ${pr.theta_deg}° = ${f(pr.theta_rad, 4)} rad
max R (cos_i = 1) = ${f(pr.R_max)}`}</Formula>
              <Row>
                <div><Line series={[{ x: H.curve_mu.x, y: H.curve_mu.y }]} xlabel="cos_i" ylabel="R" /><p className="hint">brightness vs incidence cosine</p></div>
                <div><Line series={[{ x: H.curve_slope.x, y: H.curve_slope.y }]} xlabel="slope sx (sy = 0)" ylabel="R" /><p className="hint">brightness vs slope for this sun</p></div>
              </Row>
              <Note kind={data.input.stats_enh.mean > pr.R_max ? "warn" : "info"}>
                The model can never be brighter than <b>{f(pr.R_max)}</b>, but the image has mean brightness <b>{f(data.input.stats_enh.mean, 3)}</b> and max {f(data.input.stats_enh.max, 2)}.
                {data.input.stats_enh.mean > pr.R_max ? " Most pixels are therefore brighter than anything the model can produce — the residual can't reach zero. Try a larger w." : " The model's range covers most of the image."}
              </Note>
            </Step>

            <Step n="4" title={`Iterative solver — ${pr.iters} iterations, lr = ${pr.lr}`}>
              <Formula>{`start:  dem = 0 (flat)
repeat:  sx = dem[y+1,x] − dem[y,x]      sy = dem[y,x+1] − dem[y,x]
         res = I − R(sx, sy)
         dem += lr · res`}</Formula>
              <div className="player">
                <button onClick={() => { if (fi + 1 >= frames.length) setFi(0); setPlaying(!playing); }}>{playing ? "⏸" : "▶"}</button>
                <input type="range" min="0" max={frames.length - 1} value={fi} onChange={(e) => { setPlaying(false); setFi(+e.target.value); }} />
                <b>iteration {fr.it} / {pr.iters}</b><small>dem std {f(fr.std, 4)}</small>
              </div>
              <Row>
                <figure className="map"><div className="mapbox"><img src={fr.img} alt="dem frame" /></div><figcaption>DEM after {fr.it} iterations<small>auto-scaled per frame</small></figcaption></figure>
                <div><Line series={[{ x: H.history.map((h) => h.it + 1), y: H.history.map((h) => h.rmse), label: "RMSE |I−R|" }, { x: H.history.map((h) => h.it + 1), y: H.history.map((h) => h.mae), label: "MAE" }]}
                  xlabel="iteration" ylabel="residual" marker={fr.it} />
                  <p className="hint">residual first → last: {f(first)} → {f(last)}</p></div>
              </Row>
              <Note kind={last > first * 1.02 ? "warn" : "info"}>
                {last > first * 1.02
                  ? <>The residual <b>rises</b> ({f(first, 3)} → {f(last, 3)}) instead of shrinking: with these settings the update <code>dem += lr·res</code> is not a descent step on |I − R|, so the DEM is shaped by the update rule's smoothing/edge response more than by a converged fit. Compare against a reference DEM before trusting it.</>
                  : <>The residual falls from {f(first, 3)} to {f(last, 3)}: the iteration is fitting the model to the image.</>}
              </Note>
            </Step>

            <Step n="5" title="Final per-pixel quantities (after the last iteration)">
              <Row>
                {mv("sx", H.maps.sx)}{mv("sy", H.maps.sy)}{mv("cos_i", H.maps.cos_i)}{mv("R  (model brightness)", H.maps.R)}{mv("residual I − R", H.maps.res)}
              </Row>
            </Step>

            <Step n="6" title="Slopes → height (Frankot–Chellappa) → smooth">
              <Formula>{`P = FFT2{sx}   Q = FFT2{sy}
Ẑ = ( −i·ωx·P − i·ωy·Q ) / ( ωx² + ωy² ),   Ẑ(0,0) = 0
z_raw = − Re{ IFFT2{Ẑ} }        (sign flipped, as in the notebooks)
z_final = GaussianBlur( z_raw , σ = ${pr.sigma} )`}</Formula>
              <Row>
                {mv("log|P|", H.maps.Pspec, { spatial: false })}{mv("log|Q|", H.maps.Qspec, { spatial: false })}{mv("log|Ẑ|", H.maps.Zspec, { spatial: false })}
                {mv("z_raw", H.maps.z_raw)}{mv("z_final  (DEM)", H.maps.z_final)}
              </Row>
            </Step>
          </>);
        })()}

        <Step n={7} title="Final DEM in 3D">
          {data.dem3d ? (
            <>
              {console.log("Rendering DemViewer3D with data:", data.dem3d)}
              <div style={{ position: "relative", width: "100%", minHeight: "400px" }}>
                <DemViewer3D heights={data.dem3d} />
              </div>
            </>
          ) : (
            <div className="error">Failed to load 3D viewer - DEM height data is missing</div>
          )}
        </Step>

        <Step n={8} title="Metrics computed on this DEM">
          <Formula>{`roughness  = mean( sqrt( local variance over 3×3 window ) )      = ${f(data.metrics.roughness)}
variance   = mean( local variance, 3×3 )                           = ${f(data.metrics.variance, 6)}
mean slope = mean( atan(‖∇z‖) ) in degrees                         = ${f(data.metrics.mean_slope, 3)}°${data.metrics.accuracy ? `
vs reference (both z-score standardised):
  RMSE = ${f(data.metrics.accuracy.rmse)}   MAE = ${f(data.metrics.accuracy.mae)}   Pearson r = ${f(data.metrics.accuracy.pearson)}` : ""}`}</Formula>
          {data.scatter && <Row>{mv("reference DEM", data.reference_img)}<div><Scatter x={data.scatter.ref} y={data.scatter.dem} xlabel="reference (z-score)" ylabel="our DEM (z-score)" /><p className="hint">700 random pixels; dashed line = perfect agreement. A negative r means the DEM came out upside-down.</p></div></Row>}
          {!data.scatter && <p className="hint">Pick a reference DEM in the sidebar (e.g. inputs/reference/tycho_reference_dem.tif with the Tycho image) to see accuracy here.</p>}
        </Step>
      </>)}
    </div>
  );
}
