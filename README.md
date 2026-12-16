# 🌙 MoonTrace Web

React + FastAPI web app for **lunar DEM generation from a single image** (Lambertian & Hapke shape-from-shading,
10 image-enhancement variants, roughness / slope metrics, accuracy vs a reference DEM, interactive 3D viewer).
Built from `MoonTrace_Combined_Colab.ipynb`.

## Architecture

```
 ┌────────────── React (Vite, :5173) ──────────────┐        ┌──────────── FastAPI (:8000) ────────────┐
 │ ControlsPanel  → upload, models, enhancements,  │  POST  │ main.py       routes, validation, job store│
 │                  sun angles, size, reference    │ /api/  │ pipeline.py   enhance → SfS → metrics →    │
 │ ImageGrid      → enhanced images + DEM gallery  │ process│               PNG previews + 96×96 heights │
 │ DemViewer3D    → three.js terrain (R3F)         │ ◄────► │                                            │
 │ MetricsTable   → sortable roughness / accuracy  │  GET   │ /api/config   options for the UI           │
 └─────────────────────────────────────────────────┘ /api/  │ /api/download/{id}  all DEMs as .npy zip   │
        Vite proxies /api → :8000 in dev                    └────────────────────────────────────────────┘
```

Request → `POST /api/process` (multipart): `image`, optional `reference` (.tif), `enhancements`, `models`, `size`,
sun angles, `hapke_iters`. Response → JSON with enhanced images, per-DEM colour preview, hill-shade, down-sampled
height grid (for 3D), roughness / variance / slope, and accuracy metrics when a reference is supplied.

## Run it

```bash
# 1) backend
cd backend
python -m venv .venv && source .venv/bin/activate      # Windows: .venv\Scripts\activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000

# 2) frontend (new terminal)
cd frontend
npm install
npm run dev                                             # http://localhost:5173
```

Try it with `Codes/tycho-crater.jpg` and `Codes/IP_PROJECT_UNNATHI/moon_dem_cropped.tif` from your MoonTrace repo.

## New: `inputs/` folder + Math lab

**`inputs/`** holds the pictures pulled from the MoonTrace repo (Tycho crater, 9 rover-imager frames, 5 nav-camera frames,
the 512px preprocessed images, and the Tycho reference DEM). They appear in the sidebar dropdown; drop your own
png/jpg/tif into `inputs/images/` and refresh. See `inputs/README.md`.

**Math lab tab** re-runs one model + enhancement at small size (64-256 px) and shows every step:
normalise/enhance (histograms) -> sun vector -> slopes p,q (Lambertian) or reflectance model + iteration player and
convergence chart (Hapke) -> FFT spectra & Frankot-Chellappa -> plane removal / blur -> 3D DEM -> metrics.
Click any map to move the **pixel probe**, which plugs that pixel's real numbers into the formulas and compares them
with the backend's values. Parameters (lambda, sigma, w, theta, lr, iterations) are editable. New endpoints:
`GET /api/inputs`, `GET /api/inputs/file/{path}`, `POST /api/trace`.

## Notes
* Hapke is the slow solver (iterative). Use 256–384 px and fewer enhancements while experimenting.
* SfS DEMs have arbitrary scale/offset, so accuracy is computed on z-score-standardised heights; Pearson sign shows inversion.
* Results of the last 5 runs are kept in memory for the download button.
* To deploy: `npm run build` and serve `frontend/dist` (e.g. from FastAPI `StaticFiles` or Nginx); set the CORS origin in `main.py`.
