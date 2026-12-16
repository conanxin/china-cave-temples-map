"""Generate the four local elevation grids. Requires rasterio and numpy.
Pass a directory with the unpacked Copernicus GLO-30 GeoTIFFs, never a private package.
"""
import base64
import json
import sys
from pathlib import Path

import numpy as np
import rasterio
from rasterio.windows import Window

areas = [
    ('west', '西山 · 石佛村一带', 39, 116, 116.09, 39.87),
    ('20', '孔望山', 34, 119, 119.166, 34.567),
    ('07A', '北响堂山', 36, 114, 114.155, 36.533),
    ('07B', '南响堂山', 36, 114, 114.190, 36.427),
]
out = Path(__file__).resolve().parents[1] / 'src/features/explore/dem'
out.mkdir(exist_ok=True)
for code, label, lat, lng, cx, cy in areas:
    name = f'Copernicus_DSM_COG_10_N{lat}_00_E{lng:03}_00_DEM'
    with rasterio.open(Path(sys.argv[1]) / (name + '.tif')) as src:
        assert src.crs.to_epsg() == 4326 and src.width == src.height == 3600
        r, c = src.index(cx, cy)
        w, h = 161, 91
        x, y = c - w // 2, r - h // 2
        data = src.read(1, window=Window(x, y, w, h), masked=True)
        assert data.shape == (h, w) and not np.any(data.mask) and np.isfinite(data).all()
        a = np.rint(data).astype('<i2')
        west, north = src.xy(y, x)
        grid = dict(label=label, tile=name, west=round(west, 10), north=round(north, 10),
                    w=w, h=h, min=int(a.min()), max=int(a.max()),
                    data=base64.b64encode(a.tobytes()).decode('ascii'))
        (out / (code + '.json')).write_text(json.dumps(grid, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
        print(label, int(a.min()), int(a.max()))
