"""Clip public source rasters and OSM footprints to the four existing field windows.
Usage: python scripts/crop_scenes.py path/to/sources. See docs/explore-v08.md.
"""
import json
import sys
from pathlib import Path

import numpy as np
import rasterio
from rasterio.warp import Resampling, reproject, transform_bounds
from rasterio.windows import from_bounds
from shapely.geometry import Polygon, box

source = Path(sys.argv[1])
root = Path(__file__).resolve().parents[1] / 'src/features/explore'
dest = root / 'scenes'
dest.mkdir(exist_ok=True)
assets = {}
canopy = {'west': [1321001210], '07A': [1321020100], '07B': [1321020100], '20': [1321030232, 1321030233]}

def subset(path, bounds, w, h, method, band=1):
    with rasterio.open(source / path) as src:
        area = from_bounds(*transform_bounds(4326, src.crs, *bounds), src.transform)
        pad = rasterio.windows.Window(int(area.col_off)-12, int(area.row_off)-12,
                                      int(area.width)+26, int(area.height)+26)
        pad = pad.intersection(rasterio.windows.Window(0, 0, src.width, src.height))
        data = src.read(band, window=pad)
        out = np.zeros((h,w), np.float32)
        reproject(data, out, src_transform=src.window_transform(pad), src_crs=src.crs,
                  dst_transform=rasterio.transform.from_bounds(*bounds, w, h),
                  dst_crs='EPSG:4326', resampling=method)
        return out

def save(k, name, values, fmt='PNG'):
    arr=np.atleast_3d(values) if values.ndim==3 else values[None,:,:]
    with rasterio.open(dest / (k+'-'+name+'.'+fmt.lower()),'w', driver=fmt, count=arr.shape[0],
                       width=arr.shape[2],height=arr.shape[1],dtype='uint8',
                       **({'QUALITY':90} if fmt=='WEBP' else {'ZLEVEL':9})) as dst:
        dst.write(np.uint8(arr))

def buildings(k, bounds):
    raw=json.loads((source/(k+'.osm.json')).read_text())['elements']
    points={n['id']:(n['lon'],n['lat']) for n in raw if n['type']=='node'}
    buildings=[]
    for e in raw:
        tags=e.get('tags',{})
        if e['type']!='way' or not tags.get('building') or tags['building']=='no': continue
        nodes=e['nodes']
        if len(nodes)<4 or nodes[0]!=nodes[-1]: continue
        poly=Polygon([points[n] for n in nodes])
        if not poly.is_valid or not box(*bounds).covers(poly): continue
        buildings.append({'id':e['id'],'name':tags.get('name',''),'type':tags['building'],
                          'outline':[[round(x,7),round(y,7)] for x,y in poly.exterior.coords[:-1]]})
    return buildings

for k,tiles in canopy.items():
    d=json.loads((root/'dem'/(k+'.json')).read_text())
    x,y=d['west'],d['north']
    bounds=(x,y-.025,x+160/3600,y)
    width={'west':380,'07A':398,'07B':398,'20':408}[k]
    tile=str(int(y))
    trees=np.maximum.reduce([subset(str(t)+'.tif',bounds,width*2,556,Resampling.average) for t in tiles])
    cover=subset(tile+'wc.tif',bounds,width*2,556,Resampling.nearest)
    # 0..63 m, plus two high bits for cover class.
    cls=np.select([cover==10, np.isin(cover,[20,30,40,90]),cover==50],[1,2,3],default=0)
    heights=np.rint(trees).clip(0,63)
    save(k,'canopy',heights+cls*64)
    with rasterio.open(source/(tile+'dem.tif')) as src:
        r,c=src.index(x,y)
        z=src.read(1,window=rasterio.windows.Window(c,r,161,91))
        assert z.shape==(91,161) and z.min()>-100 and z.max()<1000
        # Preserve sub-metre source values without changing the support of the grid.
        decimetres=np.rint(z*10+1000).astype('uint16')
        save(k,'surface',np.stack([decimetres//256,decimetres%256,np.zeros_like(decimetres)]))
    key=k.replace('07B','07A')
    rgb=np.stack([subset(key+'2017.tif',bounds,width,278,Resampling.bilinear,b) for b in (1,2,3)])
    assert np.min(rgb)>0
    save(k,'2017',rgb,'WEBP')
    rgb=np.stack([subset(key+'Oct'+b+'.tif',bounds,round(width/3),93,Resampling.bilinear)
                  for b in ['red','green','blue']])
    assert np.min(rgb)>0
    scaled=np.clip((rgb*0.0000275-0.2)/0.32,0,1)**.72*255
    save(k,'1989',scaled,'WEBP')
    assets[k]=buildings(k,bounds)
    print(k,len(assets[k]),'footprints, canopy >=3m pixels',int(np.sum(heights>=3)), 'max',int(heights.max()))
(dest/'buildings.json').write_text(json.dumps({'source':'© OpenStreetMap contributors, ODbL 1.0',
    'url':'https://www.openstreetmap.org/copyright','areas':assets},ensure_ascii=False,separators=(',',':'))+'\n')
