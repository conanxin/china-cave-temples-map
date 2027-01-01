"""Build a compact 8-bit hypsometry grid from zoom 5 Mapzen Terrarium tiles.
Use Python with GDAL and numpy. No API key or network request during app use.
"""
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from subprocess import run
import sys
import numpy as np
from osgeo import gdal

gdal.UseExceptions()
cache = Path(sys.argv[1])
cache.mkdir(parents=True, exist_ok=True)
out = Path(__file__).resolve().parents[1] / "src/features/explore/relief"
out.mkdir(exist_ok=True)

def load(xy):
    x,y=xy
    path=cache / f"{x}_{y}.png"
    if not path.exists():
        url=f"https://s3.amazonaws.com/elevation-tiles-prod/terrarium/5/{x}/{y}.png"
        run(["curl","-fsSL","--max-time","30","--retry","2","-o",str(path),url],check=True)
    r,g,b=gdal.Open(str(path)).ReadAsArray()[:3].astype(np.float32)
    heights=r*256+g+b/256-32768
    assert heights.shape==(256,256)
    # Store 0 for sea level and below, denser bins over lowland.
    return np.rint(np.sqrt(np.maximum(heights,0)/8500)*255).clip(0,255).astype(np.uint8)

tiles=[(x,y) for y in range(9,16) for x in range(21,29)]
with ThreadPoolExecutor(max_workers=6) as pool:
    data=list(pool.map(load,tiles))
grid=np.vstack([np.hstack(data[i:i+8]) for i in range(0,len(data),8)])
for j in range(4):
    for i in range(2):
        arr=grid[j*448:(j+1)*448,i*1024:(i+1)*1024]
        ds=gdal.GetDriverByName("MEM").Create("",1024,448,1,gdal.GDT_Byte)
        ds.GetRasterBand(1).WriteArray(arr)
        gdal.GetDriverByName("PNG").CreateCopy(str(out / f"{j}{i}.png"),ds,options=["ZLEVEL=9"])
print("DEM",grid.shape,"land samples",np.count_nonzero(grid))
