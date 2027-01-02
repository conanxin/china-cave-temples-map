"""Produce image readings, keeping original Esri tiles outside the public project.
Pass the release 10 tile at 17/49682/107803 and a directory of the four release
7072 tiles (19/198729..198730/431212..431213), named 0-0.jpg to 1-1.jpg (col-row).
"""
from pathlib import Path
from statistics import median
import sys
import json
from PIL import Image

root = Path(__file__).resolve().parents[1] / 'src/features/explore'
data = json.loads((root / 'shifo2011.json').read_text())
old = Image.open(sys.argv[1]).convert('L')
new = Image.new('L', (512, 512))
for i in range(2):
    for j in range(2):
        with Image.open(Path(sys.argv[2]) / f'{i}-{j}.jpg') as tile:
            new.paste(tile.convert('L'), (256*i, 256*j))
a,b,c,d,e,f = data['matrix']


def sample(x,y):
    # Each median covers a comparable three by three z17-pixel window.
    u = (d*(x-e)-c*(y-f))/(a*d-b*c)
    v = (a*(y-f)-b*(x-e))/(a*d-b*c)
    def window(img,x,y,k):
        i = round((x-1024)*k-1.5*k)
        j = round((y-(512 if k == 1 else 576))*k-1.5*k)
        assert 0 <= i <= img.width-3*k and 0 <= j <= img.height-3*k
        return median(img.crop((i,j,i+3*k,j+3*k)).tobytes())
    return [window(old,x,y,1),window(new,u,v,4)]


# Manual centre of a pale linear feature. The 3 x 3 medians do not classify it.
light = [1084,1083,1082,1082,1082.5,1083.5,1086,1087,1089,1091,1094,1098,1102]
rows = []
road = data['roads'][0]
for n,x in enumerate(light):
    y = 625+5*n
    left,right = next((p,q) for p,q in zip(road,road[1:]) if p[1]>=y>q[1])
    main = left[0]+(right[0]-left[0])*(y-left[1])/(right[1]-left[1])
    rows.append(dict(y=y,road=round(main,3),band=x,onRoad=sample(main,y),onBand=sample(x,y)))
out = dict(rows=rows,bridgePixels=[[213,316],[250,306]],
           corner=[1024,576],factor=4,
           # approximate junction of paved apron and cliff shadow, 2016 only
           marginPixels=[[242,286],[278,267],[316,275],[361,300],[389,336]])
(root / 'shifoCrossing.json').write_text(json.dumps(out,indent=2)+'\n')
