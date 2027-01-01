"""Reproduce the 1967 browse comparison. No full scans or cadastral control.

python scripts/shifo_corona.py <directory with 115.tif and 116.tif> <output>
Dependencies and input identifiers are listed in docs/explore-v15.md.
"""
import csv
import json
import sys
from pathlib import Path

import cv2 as cv
import numpy as np
import rasterio as rio
from scipy.optimize import minimize, root

FILM = Path(__file__).resolve().parents[1] / "src/features/explore/film"
FRAMES = json.loads((FILM.parent / "shifoFrames.json").read_text(encoding="utf8"))
SITE = np.array([116.09, 39.871])
METRES = np.array([85550, 111050])  # local linearization, not a survey grid
IDS = ("DS1101-1069DF097", "DS1101-1069DA103")


def ties(a, b):
    sift = cv.SIFT_create(nfeatures=11000, contrastThreshold=.015, edgeThreshold=14, sigma=1.1)

    def detect(im):
        up = cv.resize(im, None, fx=3, fy=3, interpolation=cv.INTER_CUBIC)
        return sift.detectAndCompute(up, None)

    def pairs(f, g):
        return {(m.queryIdx, m.trainIdx) for m, n in cv.BFMatcher().knnMatch(f, g, k=2)
                if m.distance < .79 * n.distance}

    k, d = detect(a)
    l, e = detect(b)
    f, r = pairs(d, e), pairs(e, d)
    p = np.array([[*k[x].pt, *l[y].pt] for x, y in sorted(f) if (y, x) in r])
    # Pixel edges at integers, centres at half-integers.
    clean = []
    for row in np.unique(((p + .5) / 3).round(3), axis=0):
        x, y, u, v = row
        if 8 < min(x, u) and max(x, u) < 1472 and 6 < min(y, v) and max(y, v) < 109:
            if all(np.linalg.norm(row[:2] - s[:2]) >= 8 for s in clean):
                clean.append(row)
    return len(p), np.array(clean)


def relative(p, n):
    x, y = ((p[:, :2] - [740, 57.5]) / [740, 57.5]).T
    m = np.stack([np.ones_like(x), x, y, x*y, x*x, y*y], axis=1)[:, :n]
    v = p[:, 2:] - p[:, :2]
    test = (p[:, 0] // 50 + 2 * (p[:, 1] // 26)) % 4 == 1
    w = np.ones((len(p), 1))
    for _ in range(12):
        w[test] = 0
        c = np.linalg.lstsq(m*w, v*w, rcond=None)[0]
        err = np.linalg.norm(m @ c - v, axis=1)
        w = np.sqrt(.45 / np.maximum(.45, err))[:, None]
    print(n, 'terms, check median / P90 / RMS', *np.percentile(err[test], [50, 90]),
          np.sqrt(np.mean(err[test]**2)))
    return c, test, err


def nominal(tag):
    corners = np.array(next(f for f in FRAMES if f['id'] == tag)['corners'])

    def distance(f):
        u, v = f / [1480, 115]
        return corners.T @ np.array([(1-u)*(1-v), u*(1-v), u*v, (1-u)*v]) - SITE

    return root(distance, [780, 55]).x


def ground(folder):
    tiles = []
    for k in (115, 116):
        with rio.open(folder / f"{k}.tif") as d:
            assert d.width == d.height == 3600 and d.crs.to_epsg() == 4326
            assert np.allclose(d.xy(0, 0), [k, 40], atol=1.e-7, rtol=0)
            tiles.append(d.read(1, out_shape=(1800, 1800), resampling=rio.enums.Resampling.average))
    return np.hstack(tiles)


def normalize(im):
    v = im.astype('f')
    v -= cv.GaussianBlur(v, (0, 0), 2.5)
    return v / np.sqrt(np.maximum(.01, cv.GaussianBlur(v*v, (0, 0), 5)))


def local_fit(im, dem, seed):
    # DC-corrected directional gradient of the modern DSM; weights chosen
    # during exploratory search. The centre window is a diagnostic only.
    y, x = np.mgrid[0:115, 640:860].astype('f') + .5
    q = normalize(im)[:, 640:860]
    inside = (x > 650) & (x < 846) & (y >= 10) & (y <= 101)
    r2 = (x-seed[0])**2 + (y-seed[1])**2
    fit = inside & (r2 > 32**2)
    core = inside & (r2 < 20**2)

    def shade(params):
        cx, cy, ux, uy, vx, vy = params
        east = (x-cx)*ux + (y-cy)*vx
        north = (x-cx)*uy + (y-cy)*vy
        mx = (1.09 + east / METRES[0])*1800 - .25
        my = (.129 - north / METRES[1])*1800 - .25
        d = cv.remap(dem, mx.astype('f'), my.astype('f'), cv.INTER_LINEAR)
        dy, dx = np.gradient(cv.GaussianBlur(d, (0, 0), .65))
        return normalize(-dy) + .37*normalize(-dx)

    def loss(delta):
        return -np.corrcoef(q[fit], shade(seed+delta)[fit])[0, 1]

    result = minimize(loss, np.zeros(6), method='Powell',
                      options={'ftol': 1e-6, 'xtol': .004, 'maxiter': 40})
    params = seed + result.x
    frame = shade(params)
    def corr(dx, dy):
        return np.corrcoef(q[core], np.roll(frame, (dy, dx), (0, 1))[core])[0, 1]
    peak = max((corr(i, j), i, j) for i in range(-6, 7) for j in range(-6, 7))
    print('Local fit / centre / peak and shift', params.round(3), -result.fun, corr(0, 0), peak)
    return dict(transform=params.round(6).tolist(), correlation=round(-result.fun, 5),
                centre=round(corr(0, 0), 5), peak=[round(peak[0], 5), *peak[1:]]), frame


def export_preview(out, images, local):
    # Resample separately, never upsample to the 2011 grid.
    rows, cols = 48, 80
    y, x = np.mgrid[0:rows, 0:cols] + .5
    off = np.stack([(x-cols/2)*150, (rows/2-y)*150]).reshape(2, -1)
    dx, dy = 150 / METRES
    matrix = rio.transform.from_origin(SITE[0]-dx*cols/2, SITE[1]+dy*rows/2, dx, dy)
    with rio.open(out / 'regional-only.tif', 'w', driver='GTiff', crs='EPSG:4326',
                  dtype='uint8', transform=matrix, width=cols, height=rows, count=2) as ds:
        ds.update_tags(scope='Approximate browse imagery, not orthorectified. No parcel use.')
        for i, (im, info) in enumerate(zip(images, local)):
            cx, cy, ux, uy, vx, vy = info['transform']
            ij = np.linalg.solve([[ux, vx], [uy, vy]], off)
            uv = (ij.T + [cx-.5, cy-.5]).reshape(rows, cols, 2).astype('f')
            assert np.all((uv[:, :, 1] > 4) & (uv[:, :, 1] < 111))
            ds.write(cv.remap(im, uv, None, cv.INTER_LINEAR), i+1)
            ds.set_band_description(i+1, IDS[i] + ' browse / regional approximation')


def main(folder, out):
    cv.setNumThreads(1)
    out.mkdir(parents=True, exist_ok=True)
    images = [cv.imread(str(FILM / (tag+'.jpg')), 0) for tag in IDS]
    assert all(im.shape == (115, 1480) for im in images)
    count, p = ties(*images)
    a, _, base = relative(p, 3)
    c, test, err = relative(p, 6)
    print('Raw, retained, check', count, len(p), int(test.sum()))
    with (out / 'pairs.csv').open('w', newline='') as f:
        w = csv.writer(f)
        w.writerow(['id','role','fx','fy','ax','ay','affine_px','quadratic_px'])
        for i, row in enumerate(p):
            w.writerow([i+1, 'check' if test[i] else 'fit', *row, round(base[i], 5), round(err[i], 5)])
    dem = ground(folder)
    local = []
    for i, seed in enumerate(([802, 61, 141, 25, 26, -151], [792, 74, 141, 25, 26, -151])):
        info, shade = local_fit(images[i], dem, np.array(seed, dtype=float))
        info['catalogue'] = nominal(IDS[i]).round(5).tolist()
        local.append(info)
        if i == 0:
            cv.imwrite(str(out / 'slope.png'), np.clip(125+shade*47, 0, 255).astype('uint8'))
    data = dict(ids=IDS, raw=count, affine=a.round(9).tolist(), quadratic=c.round(9).tolist(),
                pairs=p.tolist(), local=local)
    (out / 'registration.json').write_text(json.dumps(data, separators=(',', ':'))+'\n')
    export_preview(out, images, local)


if __name__ == '__main__':
    main(Path(sys.argv[1]), Path(sys.argv[2]))
