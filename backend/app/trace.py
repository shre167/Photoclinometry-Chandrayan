"""Step-by-step trace of the MoonTrace solvers: every intermediate array, formula input and
convergence number is returned so the web UI can show exactly how a DEM is computed.
Uses the same functions / maths as pipeline.py (Hapke loop re-implemented only to record it)."""
import base64
import cv2
import numpy as np
from numpy.fft import fft2, ifft2, fftfreq, fftshift
from scipy.ndimage import gaussian_filter
from matplotlib import colormaps

from . import pipeline as P


def _arr(a):
    a = np.ascontiguousarray(a, np.float32)
    return {"h": a.shape[0], "w": a.shape[1], "b64": base64.b64encode(a.tobytes()).decode()}

def _img(a, cmap="gray", sym=False):
    a = np.asarray(a, np.float64)
    if sym:
        m = np.percentile(np.abs(a), 99) + 1e-12
        t = (a + m) / (2 * m)
    else:
        lo, hi = np.percentile(a, [1, 99])
        t = (a - lo) / (hi - lo + 1e-12)
    rgb = (colormaps[cmap](np.clip(t, 0, 1))[..., :3] * 255).astype(np.uint8)
    return P._png_b64(rgb)

def _stats(a):
    return {k: float(f(a)) for k, f in (("min", np.min), ("max", np.max), ("mean", np.mean), ("std", np.std))}

def _hist(a, n=48):
    return np.histogram(a, bins=n, range=(0, 1))[0].tolist()


def fc_steps(p, q, legacy_sign=False):
    """Frankot-Chellappa with every stage exposed (same maths as pipeline.frankot_chellappa)."""
    H, W = p.shape
    wx = 2 * np.pi * fftfreq(W).reshape(1, W)
    wy = 2 * np.pi * fftfreq(H).reshape(H, 1)
    denom = np.broadcast_to(wx**2 + wy**2, (H, W)).copy()
    denom[0, 0] = 1.0
    Pf, Qf = fft2(p), fft2(q)
    Z = (-1j * wx * Pf - 1j * wy * Qf) / denom
    Z[0, 0] = 0
    z = np.real(ifft2(Z))
    if legacy_sign:
        z = -z
    spec = lambda F: np.log1p(np.abs(fftshift(F)))
    return dict(z=z, P=spec(Pf), Q=spec(Qf), Z=spec(Z), denom=fftshift(denom))


def _fc_block(p, q, legacy_sign, sigma, plane=True):
    fc = fc_steps(p, q, legacy_sign)
    z = fc["z"]
    block = {"Pspec": _img(fc["P"], "magma"), "Qspec": _img(fc["Q"], "magma"),
             "denom": _img(np.log1p(fc["denom"]), "viridis"), "Zspec": _img(fc["Z"], "magma"),
             "z_raw": _img(z, "terrain")}
    coef = None
    if plane:
        h, w = z.shape
        yy, xx = np.mgrid[0:h, 0:w]
        A = np.c_[xx.ravel(), yy.ravel(), np.ones(h * w)]
        coef, *_ = np.linalg.lstsq(A, z.ravel(), rcond=None)
        pl = (A @ coef).reshape(h, w)
        zd = z - pl
        block["plane"] = _img(pl, "terrain")
        block["z_detrended"] = _img(zd, "terrain")
        coef = [float(c) for c in coef]
    else:
        zd = z
    zf = gaussian_filter(zd, sigma=sigma).astype(np.float32)
    block["z_final"] = _img(zf, "terrain")
    return block, z, zf, coef


def lambertian_trace(I, sun, lam, sigma):
    sx, sy, sz = (float(v) for v in sun)
    den = sx * sx + sy * sy + lam
    p = sx * (sz - I) / den
    q = sy * (sz - I) / den
    maps, z_raw, zf, coef = _fc_block(p, q, False, sigma)
    maps.update(p=_img(p, "seismic", True), q=_img(q, "seismic", True))
    n = np.dstack((-p, -q, np.ones_like(p)))
    n /= np.linalg.norm(n, axis=2, keepdims=True) + 1e-6
    Ip = np.clip(n @ np.asarray(sun, np.float32), 0, 1)
    maps["reshade"] = P.gray_png(Ip)
    corr = float(np.corrcoef(I.ravel(), Ip.ravel())[0, 1])
    return dict(
        params=dict(lam=lam, sigma=sigma, den=den, plane=coef), maps=maps,
        stats=dict(p=_stats(p), q=_stats(q), z_raw=_stats(z_raw), z_final=_stats(zf)),
        reshade_corr=corr,
        arrays=dict(I=_arr(I), p=_arr(p), q=_arr(q), z_raw=_arr(z_raw), z_final=_arr(zf)),
    ), zf


def hapke_trace(I, sun, iters, lr, w, theta_deg, sigma):
    theta = np.deg2rad(theta_deg)
    dem = np.zeros_like(I, dtype=np.float32)
    sx = np.zeros_like(dem); sy = np.zeros_like(dem)
    keep = set(range(0, min(10, iters) + 1)) | set(np.linspace(0, iters, 30).astype(int).tolist())
    frames = [dict(it=0, img=P.terrain_png(dem), std=0.0)]
    hist = []
    for k in range(iters):
        sx[:-1, :] = dem[1:, :] - dem[:-1, :]
        sy[:, :-1] = dem[:, 1:] - dem[:, :-1]
        res = I - P.hapke_reflectance(sx, sy, sun, w, theta)
        hist.append(dict(it=k, rmse=float(np.sqrt((res**2).mean())), mae=float(np.abs(res).mean()),
                         step=float(np.abs(lr * res[:-1, :-1]).mean())))
        dem[:-1, :-1] += lr * res[:-1, :-1]
        if (k + 1) in keep and k + 1 != 0:
            frames.append(dict(it=k + 1, img=P.terrain_png(dem), std=float(dem.std())))
    sx[:-1, :] = dem[1:, :] - dem[:-1, :]
    sy[:, :-1] = dem[:, 1:] - dem[:, :-1]
    nrm = np.dstack((-sx, -sy, np.ones_like(sx)))
    nrm /= np.linalg.norm(nrm, axis=2, keepdims=True)
    cos_i = np.clip(np.sum(nrm * sun, axis=2), 0, 1)
    R = (w * cos_i / (cos_i + 0.01)) * (1 + theta**2)
    res = I - R
    maps, z_raw, zf, _ = _fc_block(sx, sy, True, sigma, plane=False)
    maps.update(sx=_img(sx, "seismic", True), sy=_img(sy, "seismic", True), cos_i=_img(cos_i, "gray"),
                R=P.gray_png(np.clip(R, 0, 1)), res=_img(res, "seismic", True), dem=_img(dem, "terrain"))
    mu = np.linspace(0, 1, 101)
    s = np.linspace(-2, 2, 101)
    n_s = np.stack([-s, np.zeros_like(s), np.ones_like(s)], 1)
    n_s /= np.linalg.norm(n_s, axis=1, keepdims=True)
    cs = np.clip(n_s @ np.asarray(sun, np.float32), 0, 1)
    fR = lambda m: (w * m / (m + 0.01)) * (1 + theta**2)
    return dict(
        params=dict(iters=iters, lr=lr, w=w, theta_deg=theta_deg, sigma=sigma, theta_rad=float(theta),
                    R_max=float(fR(1.0)), gain=float(1 + theta**2)),
        maps=maps, history=hist, frames=frames,
        curve_mu=dict(x=mu.tolist(), y=fR(mu).tolist()),
        curve_slope=dict(x=s.tolist(), y=fR(cs).tolist()),
        stats=dict(dem=_stats(dem), res=_stats(res), R=_stats(R), z_final=_stats(zf)),
        arrays=dict(I=_arr(I), sx=_arr(sx), sy=_arr(sy), cos_i=_arr(cos_i), R=_arr(R), res=_arr(res),
                    dem=_arr(dem), z_raw=_arr(z_raw), z_final=_arr(zf)),
    ), zf


def trace_pipeline(gray_u8, enh, model, size, sun_az_el, prm, reference=None):
    img = cv2.resize(gray_u8, (size, size), interpolation=cv2.INTER_AREA)
    I = P.ENHANCERS[enh](img).astype(np.float32)
    sun = P.sun_vector(**sun_az_el)
    out = dict(model=model, enhancement=enh, size=size,
               sun=dict(**sun_az_el, vec=[float(v) for v in sun]),
               input=dict(raw=P._png_b64(img), enhanced=P.gray_png(I), hist_raw=_hist(img / 255.0),
                          hist_enh=_hist(I), stats_raw=_stats(img / 255.0), stats_enh=_stats(I)))
    if model == "Lambertian":
        out["lambertian"], dem = lambertian_trace(I, sun, prm["lam"], prm["sigma"])
    else:
        out["hapke"], dem = hapke_trace(I, sun, prm["iters"], prm["lr"], prm["w"], prm["theta"], prm["sigma"])
    out["dem3d"] = P.height_grid(dem, 64)
    out["metrics"] = dict(roughness=P.roughness(dem), variance=float(P.local_variance(dem).mean()),
                          mean_slope=P.mean_slope_deg(dem))
    if reference is not None:
        ref = cv2.resize(reference.astype(np.float32), (size, size), interpolation=cv2.INTER_AREA)
        out["metrics"]["accuracy"] = P.accuracy_vs_reference(ref, dem)
        zs = lambda a: ((a - a.mean()) / (a.std() + 1e-12)).ravel()
        idx = np.random.default_rng(0).choice(ref.size, min(700, ref.size), replace=False)
        out["scatter"] = dict(ref=zs(ref)[idx].round(3).tolist(), dem=zs(dem)[idx].round(3).tolist())
        out["reference_img"] = P.terrain_png(ref)
    return out, dem
