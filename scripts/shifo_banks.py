"""Rebuild the bridge readings using the three z17 tiles. Python + Pillow + NumPy.
Usage: python scripts/shifo_banks.py v10-17.jpg v18358-17.jpg v7072-17.jpg
All three tiles are row 49682, column 107803. Never resample the source pixels.
"""
from pathlib import Path
import json
import sys
from math import cos, radians, sin
import numpy as np
from PIL import Image

root = Path(__file__).resolve().parents[1] / 'src/features/explore'
source = json.loads((root / 'shifo2011.json').read_text())
scale = .91663489788
# Manual local ties, 2011 x/y then 2013 x/y. The crossing itself is excluded.
ties = np.array([[1070, 524.5, 1069, 528.5], [978.5, 624, 977, 624.5],
                 [1031, 562, 1028, 563.5]])
deltas = ties[:, :2] - ties[:, 2:]
dx, dy = np.median(deltas, axis=0)
out = dict(ties=ties.tolist(), offset=[dx, dy],
           sensitivity=np.round(scale * np.linalg.norm(deltas - np.stack([
               np.mean(np.delete(deltas, i, axis=0), axis=0) for i in range(3)]), axis=1), 3).tolist(),
           years=[])
# Entries are independent readings in each image. No common bridge anchor.
for year, path, matrix in zip([2011, 2013, 2016], sys.argv[1:], (
        [1, 0, 0, 1, 0, 0], [1, 0, 0, 1, dx, dy], source['matrix']), strict=True):
    image = np.asarray(Image.open(path).convert('L'))
    assert image.shape == (256, 256)
    y, x = np.indices(image.shape)
    x, y = x + 1024.5, y + 512.5
    a, b, c, d, e, f = matrix
    X, Y = x*a+y*c+e, x*b+y*d+f
    readings = []
    for w in [8, 7, 9]:
        h = w-1
        region = (X >= 1084-w) & (X < 1084+w) & (Y >= 654-h) & (Y < 654+h)
        for pct in [10, 15, 20]:
            cutoff = np.percentile(image[region], 100-pct)
            mask = region & (image >= cutoff)
            pts = np.array([X[mask], Y[mask]])
            values, vectors = np.linalg.eigh(np.cov(pts))
            direction = np.degrees(np.arctan2(vectors[0, 1], -vectors[1, 1])) % 180
            readings.append(dict(width=w*2, pct=pct, count=int(mask.sum()),
                level=round(float(cutoff), 2), angle=round(float(direction), 2),
                center=np.mean(pts, axis=1).round(3).tolist(),
                elongation=round(float(np.sqrt(values[1]/values[0])), 2)))
    roofs = []
    for number in [83, 84, 85, 86, 87, 88, 71, 72, 73, 91, 92, 93]:
        cx, cy, w, h, theta, _ = source['roofs'][number-1]
        u, v = cos(radians(theta)), sin(radians(theta))
        def contrast(mx, my):
            i = abs((X-mx)*u + (Y-my)*v)
            j = abs((Y-my)*u - (X-mx)*v)
            inner = (i < w/2) & (j < h/2)
            rim = (i < w/2+2) & (j < h/2+2) & ~inner
            return float(np.median(image[inner])-np.median(image[rim]))
        raw = contrast(cx, cy)
        assert np.isfinite(raw)
        # Sensitivity only. Do not move a roof to optimise its score.
        trials = [contrast(cx+i, cy+j) for i in [-2, 0, 2] for j in [-2, 0, 2]]
        roofs.append(dict(id=f'R{number:03}', delta=raw, low=min(trials), high=max(trials)))
    out['years'].append(dict(year=year, readings=readings, roofs=roofs))
(root/'bankReadings.json').write_text(json.dumps(out, indent=2, allow_nan=False)+'\n')
