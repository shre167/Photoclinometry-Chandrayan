# inputs/

Everything in here shows up in the web app's **"Pick from inputs/ folder"** dropdown.
Drop any extra picture in `images/` (png / jpg / tif) and refresh the page — no code changes needed.

| folder | what it is | source in the MoonTrace repo |
|---|---|---|
| `images/tycho/` | Tycho crater, 3930x4075 (best demo image) | `Codes/tycho-crater.jpg` |
| `images/rim_rover_imager/` | 9 Chandrayaan-3 rover-imager frames, 1600x1200 | `data/rim/.../calibrated/*.jpg` |
| `images/nav_camera/` | 5 Chandrayaan-3 navigation-camera frames, 1024x1024 | `data/nav/.../raw/*.png` |
| `images/preprocessed_512/` | the team's already-preprocessed 512x512 images | `Codes/processed_output*.png` |
| `reference/tycho_reference_dem.tif` | 2000x2000 8-bit reference DEM for accuracy metrics | `Codes/IP_PROJECT_UNNATHI/moon_dem_cropped.tif` |

The reference DEM only matches the Tycho image, so only use it with `images/tycho/`.
