// Get API_URL from environment or show configuration error
const rawApiUrl = import.meta.env.API_URL;
if (!rawApiUrl) {
  throw new Error("API_URL environment variable is not configured. Set it in your environment before building.");
}
// Remove trailing slash to prevent duplicate slashes
const API_URL = rawApiUrl.endsWith("/") ? rawApiUrl.slice(0, -1) : rawApiUrl;

export async function getConfig() {
  const r = await fetch(`${API_URL}/config`);
  if (!r.ok) throw new Error("Backend not reachable – is it running on :8000?");
  return r.json();
}

export async function getInputs() {
  try { const r = await fetch(`${API_URL}/inputs`); return r.ok ? r.json() : { images: [], references: [] }; }
  catch { return { images: [], references: [] }; }
}

// an image / reference is either a File (upload) or a string (path relative to the inputs/ folder)
export const inputUrl = (rel) => `${API_URL}/inputs/file/${encodeURI(rel)}`;
function addSources(fd, image, reference) {
  if (typeof image === "string") fd.append("input_name", image); else if (image) fd.append("image", image);
  if (typeof reference === "string") fd.append("reference_name", reference); else if (reference) fd.append("reference", reference);
}
async function post(url, fd) {
  const r = await fetch(url, { method: "POST", body: fd });
  if (!r.ok) {
    let msg = `Request failed (${r.status})`;
    try { msg = (await r.json()).detail || msg; } catch {}
    throw new Error(msg);
  }
  return r.json();
}

export function processImage({ image, reference, params }) {
  const fd = new FormData();
  addSources(fd, image, reference);
  fd.append("enhancements", params.enhancements.join(","));
  fd.append("models", params.models.join(","));
  fd.append("size", params.size);
  fd.append("lamb_az", params.lambSun.az);
  fd.append("lamb_el", params.lambSun.el);
  fd.append("hapke_az", params.hapkeSun.az);
  fd.append("hapke_el", params.hapkeSun.el);
  fd.append("hapke_iters", params.hapkeIters);
  return post(`${API_URL}/process`, fd);
}

export function traceImage({ image, reference, model, enhancement, size, sun, lab }) {
  const fd = new FormData();
  addSources(fd, image, reference);
  fd.append("model", model);
  fd.append("enhancement", enhancement);
  fd.append("size", size);
  fd.append("az", sun.az);
  fd.append("el", sun.el);
  for (const k of ["lam", "sigma", "w", "theta", "lr", "iters"]) fd.append(k, lab[k]);
  return post(`${API_URL}/trace`, fd);
}

export const downloadUrl = (id) => `${API_URL}/download/${id}`;
