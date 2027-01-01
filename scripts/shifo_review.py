"""Recompute image diagnostics from a z17 release-10 or release-7072 mosaic (not shipped)."""
from pathlib import Path
from math import cos, sin, radians, floor
from statistics import median
import json
import sys
from PIL import Image

HERE = Path(__file__).resolve().parents[1] / "src" / "features" / "explore"


def audit(image, roofs, courts, matrix=None):
    if image.size != (2048, 1536):
        raise ValueError("Expected 8 x 6 original 256px tiles, no resampling")
    grey = image.convert("L").load()

    def sample(x, y):
        # x and y refer to pixel edges, the sample centres are at half integers.
        if matrix is not None:
            # Canvas maps 2016 to 2011. Pull the sample back into the original 2016 raster.
            a, b, c, d, e, f = matrix
            det = a*d - b*c
            x, y = ((x-e)*d - (y-f)*c)/det, ((y-f)*a - (x-e)*b)/det
        x -= .5
        y -= .5
        i, j = floor(x), floor(y)
        a, b = x - i, y - j
        return ((1-a)*grey[i,j] + a*grey[i+1,j])*(1-b) + ((1-a)*grey[i,j+1] + a*grey[i+1,j+1])*b

    def cross_edge(pair, end):
        x, y = pair
        dx, dy = end[0]-x, end[1]-y
        size = (dx*dx + dy*dy)**.5
        nx, ny = -dy/size, dx/size
        # Trim noisy corners. Compare median absolute grey changes at five offsets.
        def contrast(k):
            vals = []
            for j in range(max(3, round(size*.7))):
                t = .15 + .7*(j+.5)/max(3, round(size*.7))
                a, b = x+dx*t+nx*k, y+dy*t+ny*k
                vals.append(abs(sample(a+nx,b+ny)-sample(a-nx,b-ny)))
            return median(vals)
        values = [contrast(k) for k in (0,-1,1,-2,2)]
        peak = max(values)
        return [round(values[0],1), (0,-1,1,-2,2)[values.index(peak)], round(peak,1)]

    out = {}
    for n in sorted({r for c in courts for r in c["roofs"]}):
        x,y,w,h,d,_ = roofs[n-1]
        u,v = cos(radians(d)), sin(radians(d))
        corners = [(x+(i*w*u-j*h*v)/2,y+(i*w*v+j*h*u)/2)
                   for i,j in [(-1,-1),(1,-1),(1,1),(-1,1)]]
        out[f"R{n:03d}"] = [cross_edge(p,corners[(i+1)%4]) for i,p in enumerate(corners)]
    return out


if __name__ == "__main__":
    data = json.loads((HERE/"shifo2011.json").read_text(encoding="utf8"))
    plan = json.loads((HERE/"shifoCourts.json").read_text(encoding="utf8"))
    if sys.argv[2:] not in ([], ["--2016"]):
        raise SystemExit("Usage: shifo_review.py mosaic.png [--2016]")
    with Image.open(sys.argv[1]) as source:
        scores = audit(source, data["roofs"], plan, data["matrix"] if "--2016" in sys.argv else None)
    print("{\n"+",\n".join(f'  "{r}": {json.dumps(s)}' for r,s in scores.items())+"\n}")
