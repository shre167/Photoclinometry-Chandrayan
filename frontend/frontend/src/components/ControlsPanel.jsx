import { useMemo } from "react";
import { inputUrl } from "../api.js";

function toggle(list, v) {
  return list.includes(v) ? list.filter((x) => x !== v) : [...list, v];
}

function Sun({ label, value, onChange }) {
  return (
    <div className="sun-settings">
      <div className="sun-title">{label}</div>
      <div className="sun-fields">
        <label className="sun-field">
          <span>Azimuth</span><input type="number" min="0" max="360" value={value.az} style={{ width: "76px" }}
            onChange={(e) => onChange({ ...value, az: +e.target.value })} />
        </label>
        <label className="sun-field">
          <span>Elevation</span><input type="number" min="1" max="90" value={value.el} style={{ width: "76px" }}
            onChange={(e) => onChange({ ...value, el: +e.target.value })} />
        </label>
      </div>
    </div>
  );
}

function FolderSelect({ files, value, onChange, placeholder }) {
  const groups = {};
  files.forEach((f) => { const g = f.split("/").slice(1, -1).join("/") || "root"; (groups[g] ||= []).push(f); });
  return (
    <select style={{ width: "100%", marginBottom: "8px" }} value={typeof value === "string" ? value : ""} onChange={(e) => onChange(e.target.value || null)}>
      <option value="">{placeholder}</option>
      {Object.entries(groups).map(([g, fs]) => (
        <optgroup key={g} label={g}>{fs.map((f) => <option key={f} value={f}>{f.split("/").pop()}</option>)}</optgroup>
      ))}
    </select>
  );
}

export default function ControlsPanel({ inputs, config, params, setParams, image, setImage, reference, setReference, onRun, loading }) {
  const set = (patch) => setParams({ ...params, ...patch });
  const thumbUrl = useMemo(() => (!image ? null : typeof image === "string" ? inputUrl(image) : URL.createObjectURL(image)), [image]);
  const canRun = image && params.enhancements.length && params.models.length && !loading;

  return (
    <div className="controls">
      <h3>1 · IMAGE</h3>
      <FolderSelect files={inputs.images} value={image} onChange={setImage} placeholder={`Pick from ${inputs.images.length} images`} />
      <label className="file-control">
        <input type="file" accept="image/*,.tif,.tiff" onChange={(e) => setImage(e.target.files[0] ?? null)} />
      </label>
      {thumbUrl && <img className="thumb" src={thumbUrl} alt="input" style={{ marginTop: "8px" }} />}

      <h3>2 · MODELS</h3>
      {config.models.map((m) => (
        <label key={m} className="chk">
          <input type="checkbox" checked={params.models.includes(m)} onChange={() => set({ models: toggle(params.models, m) })} />
          <span>{m}</span>
        </label>
      ))}

      <h3>3 · ENHANCEMENTS ({params.enhancements.length})</h3>
      <div className="row">
        <button className="link" onClick={() => set({ enhancements: [...config.enhancements] })}>all</button>
        <button className="link" onClick={() => set({ enhancements: ["Original", "CLAHE"] })}>basic</button>
      </div>
      {config.enhancements.map((e) => (
        <label key={e} className="chk">
          <input type="checkbox" checked={params.enhancements.includes(e)} onChange={() => set({ enhancements: toggle(params.enhancements, e) })} />
          <span>{e}</span>
        </label>
      ))}

      <h3>4 · SETTINGS</h3>
      <label className="setting-control">
        <span style={{ minWidth: "90px" }}>DEM size:</span>
        <select value={params.size} onChange={(e) => set({ size: +e.target.value })} style={{ flex: 1 }}>
          {[256, 384, 512, 640].map((s) => <option key={s} value={s}>{s}×{s}</option>)}
        </select>
      </label>
      <label className="setting-control">
        <span style={{ minWidth: "90px" }}>Hapke iters:</span>
        <input type="number" min="5" max="300" value={params.hapkeIters} style={{ flex: 1 }} onChange={(e) => set({ hapkeIters: +e.target.value })} />
      </label>
      <Sun label="Lambertian Sun" value={params.lambSun} onChange={(v) => set({ lambSun: v })} />
      <Sun label="Hapke Sun" value={params.hapkeSun} onChange={(v) => set({ hapkeSun: v })} />

      <h3>5 · REFERENCE DEM</h3>
      <FolderSelect files={inputs.references} value={reference} onChange={setReference} placeholder="Pick from reference" />
      <label className="file-control">
        <input type="file" accept=".tif,.tiff" onChange={(e) => setReference(e.target.files[0] ?? null)} />
      </label>

      <button className="run" disabled={!canRun} onClick={onRun}>
        {loading ? "⏳ Processing" : `Generate (${params.enhancements.length}×${params.models.length})`}
      </button>
    </div>
  );
}
