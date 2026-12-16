import io, uuid, zipfile
from pathlib import Path
from collections import OrderedDict
from typing import List, Optional
import re

import cv2
import numpy as np
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.concurrency import run_in_threadpool
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response

from . import pipeline as P
from .trace import trace_pipeline

import os

app = FastAPI(title="MoonTrace API")

# CORS configuration - allow localhost for dev, production domains for deployment
cors_origins = [
    "http://localhost:5173",
    "http://localhost:5174",
    "http://127.0.0.1:5173",
    "http://127.0.0.1:5174",
]

# Allow production and preview domains
# Production: https://photoclinometry-chandrayan.vercel.app
# Preview: https://photoclinometry-chandrayan-{random_id}-shreya-samals-projects.vercel.app
cors_origin_regex = (
    r"https://(photoclinometry-chandrayan\.vercel\.app|"
    r"photoclinometry-chandrayan-[a-z0-9]+-shreya-samals-projects\.vercel\.app)"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins,
    allow_origin_regex=cors_origin_regex,
    allow_credentials=False,
    allow_methods=["*"],  # Allow all methods including OPTIONS
    allow_headers=["*"],
)

# keep the last few runs in memory so results can be downloaded as a zip
JOBS: "OrderedDict[str, dict]" = OrderedDict()
MAX_JOBS = 5
MAX_UPLOAD_MB = 20


def _read_gray(data: bytes) -> np.ndarray:
    img = cv2.imdecode(np.frombuffer(data, np.uint8), cv2.IMREAD_GRAYSCALE)
    if img is None:
        raise HTTPException(400, "Could not read the image (use PNG / JPG / TIF).")
    return img



# --------------------------------------------------------------------------- inputs/ folder
INPUT_DIR = (Path(__file__).resolve().parents[2] / "inputs").resolve()
IMG_EXT = {".png", ".jpg", ".jpeg", ".tif", ".tiff", ".webp", ".bmp"}


def _safe(rel: str) -> Path:
    p = (INPUT_DIR / rel).resolve()
    if INPUT_DIR not in p.parents or not p.is_file():
        raise HTTPException(404, f"'{rel}' not found in the inputs/ folder.")
    return p


def _scan(sub: str):
    base = INPUT_DIR / sub
    if not base.exists():
        return []
    return sorted(f.relative_to(INPUT_DIR).as_posix() for f in base.rglob("*") if f.suffix.lower() in IMG_EXT)


@app.get("/api/inputs")
def list_inputs():
    return {"images": _scan("images"), "references": _scan("reference")}


@app.get("/api/inputs/file/{rel:path}")
def input_file(rel: str):
    p = _safe(rel)
    img = cv2.imread(str(p), cv2.IMREAD_GRAYSCALE)  # thumbnail-sized PNG (browsers can't show .tif)
    if img is None:
        raise HTTPException(400, "Unreadable image.")
    img = cv2.resize(img, (400, int(400 * img.shape[0] / img.shape[1])), interpolation=cv2.INTER_AREA)
    img = cv2.normalize(img, None, 0, 255, cv2.NORM_MINMAX)
    return Response(cv2.imencode(".png", img)[1].tobytes(), media_type="image/png")


async def _get_image(upload, name: str) -> np.ndarray:
    if upload is not None and upload.filename:
        raw = await upload.read()
        if len(raw) > MAX_UPLOAD_MB * 1024 * 1024:
            raise HTTPException(413, f"Image larger than {MAX_UPLOAD_MB} MB.")
        return _read_gray(raw)
    if name:
        return _read_gray(_safe(name).read_bytes())
    raise HTTPException(400, "Upload an image or pick one from the inputs/ folder.")


async def _get_ref(upload, name: str):
    try:
        import tifffile
        if upload is not None and upload.filename:
            ref = tifffile.imread(io.BytesIO(await upload.read())).astype(np.float32)
        elif name:
            ref = tifffile.imread(str(_safe(name))).astype(np.float32)
        else:
            return None
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(400, "Could not read the reference DEM (expects a single-band .tif).")
    return ref[..., 0] if ref.ndim > 2 else ref


@app.get("/api/health")
def health():
    return {"ok": True}


@app.get("/api/config")
def config():
    return {
        "enhancements": list(P.ENHANCERS.keys()),
        "models": ["Lambertian", "Hapke"],
        "defaults": {"size": 384, "lamb_sun": {"az": 135, "el": 45}, "hapke_sun": {"az": 45, "el": 30}, "hapke_iters": 50},
    }


@app.post("/api/process")
async def process(
    image: Optional[UploadFile] = File(None),
    reference: Optional[UploadFile] = File(None),
    input_name: str = Form(""), reference_name: str = Form(""),
    enhancements: str = Form("Original,CLAHE"),
    models: str = Form("Lambertian,Hapke"),
    size: int = Form(384),
    lamb_az: float = Form(135), lamb_el: float = Form(45),
    hapke_az: float = Form(45), hapke_el: float = Form(30),
    hapke_iters: int = Form(50),
):
    enh = [e for e in enhancements.split(",") if e in P.ENHANCERS]
    mods = [m for m in models.split(",") if m in ("Lambertian", "Hapke")]
    if not enh or not mods:
        raise HTTPException(400, "Pick at least one enhancement and one model.")
    if not 128 <= size <= 768:
        raise HTTPException(400, "size must be between 128 and 768.")

    gray = await _get_image(image, input_name)
    ref = await _get_ref(reference, reference_name)

    result, dems = await run_in_threadpool(
        P.run_pipeline,
        gray, enh, mods, size,
        dict(az=lamb_az, el=lamb_el), dict(az=hapke_az, el=hapke_el), hapke_iters, ref,
    )
    job_id = uuid.uuid4().hex[:12]
    JOBS[job_id] = dems
    while len(JOBS) > MAX_JOBS:
        JOBS.popitem(last=False)
    result["id"] = job_id
    return result


@app.post("/api/trace")
async def trace(
    image: Optional[UploadFile] = File(None),
    reference: Optional[UploadFile] = File(None),
    input_name: str = Form(""), reference_name: str = Form(""),
    enhancement: str = Form("CLAHE"), model: str = Form("Lambertian"),
    size: int = Form(128), az: float = Form(135), el: float = Form(45),
    lam: float = Form(0.02), sigma: float = Form(2.0),
    w: float = Form(0.3), theta: float = Form(20.0), lr: float = Form(0.1), iters: int = Form(50),
):
    """Re-runs ONE (enhancement, model) combination and returns every intermediate step."""
    if enhancement not in P.ENHANCERS or model not in ("Lambertian", "Hapke"):
        raise HTTPException(400, "Unknown enhancement or model.")
    if size not in (64, 96, 128, 192, 256):
        raise HTTPException(400, "trace size must be 64, 96, 128, 192 or 256.")
    if not 1 <= iters <= 300:
        raise HTTPException(400, "iterations must be 1-300.")
    gray = await _get_image(image, input_name)
    ref = await _get_ref(reference, reference_name)
    out, _ = await run_in_threadpool(
        trace_pipeline,
        gray, enhancement, model, size, dict(az=az, el=el),
        dict(lam=lam, sigma=sigma, w=w, theta=theta, lr=lr, iters=iters), ref,
    )
    return out


@app.get("/api/download/{job_id}")
def download(job_id: str):
    dems = JOBS.get(job_id)
    if dems is None:
        raise HTTPException(404, "Run not found (results are kept for the last few runs only).")
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
        for name, d in dems.items():
            b = io.BytesIO(); np.save(b, d)
            z.writestr(name.lower().replace(" + ", "_").replace(" ", "_").replace("(", "").replace(")", "") + "_dem.npy", b.getvalue())
    return Response(buf.getvalue(), media_type="application/zip",
                    headers={"Content-Disposition": f'attachment; filename="moontrace_{job_id}.zip"'})
