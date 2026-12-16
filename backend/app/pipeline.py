"""MoonTrace pipeline: image enhancement + Lambertian / Hapke shape-from-shading + metrics.
Extracted from MoonTrace_Combined_Colab.ipynb (no notebook / Colab dependencies)."""
import base64
import cv2
import numpy as np
from numpy.fft import fft2, ifft2, fftfreq
from scipy import ndimage
from scipy.ndimage import gaussian_filter
from matplotlib import cm
from matplotlib.colors import LightSource

# --------------------------------------------------------------------------- enhancement
def _norm01(a):
    a = a.astype(np.float32)
    return (a - a.min()) / (a.max() - a.min() + 1e-12)

def _clahe(u8, clip, tile):
    return cv2.createCLAHE(clipLimit=clip, tileGridSize=tile).apply(u8).astype(np.float32) / 255.0

ENHANCERS = {
    "Original":                     lambda u8: u8.astype(np.float32) / 255.0,
    "CLAHE":                        lambda u8: _clahe(u8, 2.0, (8, 8)),
    "CLAHE strong (clip 4)":        lambda u8: _clahe(u8, 4.0, (8, 8)),
    "CLAHE coarse tiles (4x4)":     lambda u8: _clahe(u8, 2.0, (4, 4)),
    "CLAHE fine tiles (16x16)":     lambda u8: _clahe(u8, 2.0, (16, 16)),
    "Histogram equalisation":       lambda u8: cv2.equalizeHist(u8).astype(np.float32) / 255.0,
    "Gamma 0.7 (brighten shadows)": lambda u8: (u8.astype(np.float32) / 255.0) ** 0.7,
    "Unsharp mask":                 lambda u8: _norm01(cv2.addWeighted(u8, 1.8, cv2.GaussianBlur(u8, (0, 0), 2), -0.8, 0)),
    "Denoise + CLAHE":              lambda u8: _clahe(cv2.bilateralFilter(u8, 9, 50, 50), 2.0, (8, 8)),
    "Retinex (single-scale)":       lambda u8: _norm01(np.log1p(u8.astype(np.float32)) -
                                                       np.log1p(cv2.GaussianBlur(u8.astype(np.float32), (0, 0), 20))),
}

# --------------------------------------------------------------------------- shape from shading
def sun_vector(az, el):
    az, el = np.deg2rad(az), np.deg2rad(el)
    s = np.array([np.cos(el)*np.cos(az), np.cos(el)*np.sin(az), np.sin(el)], dtype=np.float32)
    return s / np.linalg.norm(s)

def frankot_chellappa(p, q, legacy_sign=False):
    H, W = p.shape
    wx = 2*np.pi*fftfreq(W).reshape(1, W)
    wy = 2*np.pi*fftfreq(H).reshape(H, 1)
    denom = wx**2 + wy**2
    denom[0, 0] = 1.0
    Z = (-1j*wx*fft2(p) - 1j*wy*fft2(q)) / denom
    Z[0, 0] = 0
    z = np.real(ifft2(Z))
    return -z if legacy_sign else z

def detrend_plane(z):
    h, w = z.shape
    yy, xx = np.mgrid[0:h, 0:w]
    A = np.c_[xx.ravel(), yy.ravel(), np.ones(h*w)]
    coef, *_ = np.linalg.lstsq(A, z.ravel(), rcond=None)
    return z - (A @ coef).reshape(h, w)

def lambertian_dem(I, sun, lam=0.02, sigma=2):
    sx, sy, sz = sun
    den = sx*sx + sy*sy + lam
    p = sx*(sz - I) / den
    q = sy*(sz - I) / den
    z = gaussian_filter(detrend_plane(frankot_chellappa(p, q)), sigma=sigma)
    return z.astype(np.float32)

def hapke_reflectance(sx, sy, sun, w=0.3, theta=20*np.pi/180):
    sunx, suny, sunz = np.float32(sun[0]), np.float32(sun[1]), np.float32(sun[2])
    inv_norm = np.float32(1.0) / np.sqrt(sx * sx + sy * sy + np.float32(1.0))
    cos_i = (-sx * sunx - sy * suny + sunz) * inv_norm
    np.clip(cos_i, 0.0, 1.0, out=cos_i)
    gain = np.float32(w * (1.0 + theta * theta))
    return gain * cos_i / (cos_i + np.float32(0.01))

def hapke_dem(I, sun, iters=50, lr=0.1, sigma=2, legacy_sign=True):
    dem = np.zeros_like(I, dtype=np.float32)
    sx = np.zeros_like(dem); sy = np.zeros_like(dem)
    for _ in range(iters):
        sx[:-1, :] = dem[1:, :] - dem[:-1, :]
        sy[:, :-1] = dem[:, 1:] - dem[:, :-1]
        res = I - hapke_reflectance(sx, sy, sun)
        dem[:-1, :-1] += lr * res[:-1, :-1]
    sx[:-1, :] = dem[1:, :] - dem[:-1, :]
    sy[:, :-1] = dem[:, 1:] - dem[:, :-1]
    z = gaussian_filter(frankot_chellappa(sx, sy, legacy_sign=legacy_sign), sigma=sigma)
    return z.astype(np.float32)

# --------------------------------------------------------------------------- metrics
def local_variance(dem, window=3):
    d = dem.astype(np.float64)
    m, m2 = ndimage.uniform_filter(d, window), ndimage.uniform_filter(d**2, window)
    return np.maximum(m2 - m*m, 0)

def roughness(dem, window=3):
    return float(np.sqrt(local_variance(dem, window)).mean())

def mean_slope_deg(dem):
    gx, gy = np.gradient(dem, axis=1), np.gradient(dem, axis=0)
    return float(np.degrees(np.arctan(np.hypot(gx, gy))).mean())

def accuracy_vs_reference(ref, dem):
    """z-score standardise both (SfS DEMs have arbitrary scale/offset), then compare."""
    zs = lambda a: (a - a.mean()) / (a.std() + 1e-12)
    r, t = zs(ref).ravel(), zs(dem).ravel()
    rmse = float(np.sqrt(np.mean((r - t)**2)))
    mae = float(np.mean(np.abs(r - t)))
    pearson = float(np.corrcoef(r, t)[0, 1])
    return dict(rmse=rmse, mae=mae, pearson=pearson, abs_pearson=abs(pearson))

# --------------------------------------------------------------------------- encoding helpers
def _png_b64(rgb_or_gray):
    a = rgb_or_gray
    if a.ndim == 3:
        a = cv2.cvtColor(a, cv2.COLOR_RGB2BGR)
    ok, buf = cv2.imencode(".png", a)
    return "data:image/png;base64," + base64.b64encode(buf.tobytes()).decode()

def gray_png(I):
    return _png_b64((np.clip(I, 0, 1) * 255).astype(np.uint8))

def terrain_png(dem):
    lo, hi = np.percentile(dem, [1, 99])
    rgb = (cm.terrain(np.clip((dem - lo) / (hi - lo + 1e-12), 0, 1))[..., :3] * 255).astype(np.uint8)
    return _png_b64(rgb)

def hillshade_png(dem, az, el):
    ls = LightSource(azdeg=az, altdeg=el)
    hs = ls.hillshade(dem, vert_exag=1.0)
    return _png_b64((hs * 255).astype(np.uint8))

def height_grid(dem, n=96):
    """Down-sampled, robustly normalised height grid for the 3D viewer (values ~[-0.5, 0.5])."""
    small = cv2.resize(dem, (n, n), interpolation=cv2.INTER_AREA)
    lo, hi = np.percentile(small, [1, 99])
    small = np.clip((small - lo) / (hi - lo + 1e-12), 0, 1) - 0.5
    return {"size": n, "data": np.round(small.ravel(), 4).tolist()}

# --------------------------------------------------------------------------- orchestration
def run_pipeline(gray_u8, enhancements, models, size, lamb_sun, hapke_sun, hapke_iters, reference=None):
    """Returns (json_result, raw_dems_dict)."""
    img = cv2.resize(gray_u8, (size, size), interpolation=cv2.INTER_AREA)
    s_l, s_h = sun_vector(**lamb_sun), sun_vector(**hapke_sun)
    ref = None
    if reference is not None:
        ref = cv2.resize(reference.astype(np.float32), (size, size), interpolation=cv2.INTER_AREA)

    enhanced, dems_out, raw = [], [], {}
    for name in enhancements:
        I = ENHANCERS[name](img)
        enhanced.append({"name": name, "image": gray_png(I)})
        for model in models:
            dem = lambertian_dem(I, s_l) if model == "Lambertian" else hapke_dem(I, s_h, hapke_iters)
            key = f"{model} + {name}"
            raw[key] = dem
            lv = local_variance(dem)
            entry = {
                "name": key, "model": model, "enhancement": name,
                "preview": terrain_png(dem),
                "hillshade": hillshade_png(dem, **(lamb_sun if model == "Lambertian" else hapke_sun)),
                "heights": height_grid(dem),
                "roughness": float(np.sqrt(lv).mean()),
                "variance": float(lv.mean()),
                "mean_slope": mean_slope_deg(dem),
            }
            if ref is not None:
                entry["accuracy"] = accuracy_vs_reference(ref, dem)
            dems_out.append(entry)

    result = {"size": size, "enhanced": enhanced, "dems": dems_out}
    if ref is not None:
        result["reference"] = {"preview": terrain_png(ref)}
    return result, raw
