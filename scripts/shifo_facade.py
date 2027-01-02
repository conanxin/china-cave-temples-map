"""Rectify a small planar detail. Run with Python 3, Pillow and numpy, passing the source directory."""
from pathlib import Path
import json
import sys

import numpy as np
from PIL import Image, ImageOps

EXPLORE = Path(__file__).resolve().parents[1] / 'src/features/explore'
OUT = EXPLORE / 'ground'
AUTO = 'https://club.autohome.com.cn/bbs/thread/b53f3eecbf159f77/50767190-1.html'
TRIP = 'https://you.yaochufa.com/funny/v_2139'
HPC = 'https://www.hpcbristol.sjtu.edu.cn/visual/Hv20-'
CDN = 'https://club2.autoimg.cn/album/'
JPG = 'https://qiniu-cdn6.jinxidao.com/uploads/201507/'
# Label dates outside the archive are publication or walk years, not EXIF timestamps.
# File, size, face, label, credit, source, media, four band corners, two check centres.
READINGS = [
    ('hv20-114.webp', (800,597), 'west', 'Hv20-114', '赫达·莫理循 / 1933–1946', HPC+'114', None,
     [(279,241),(462,241),(463,311),(280,310)], [(291,278),(449,278)]),
    ('hv20-113.webp', (522,600), 'west', 'Hv20-113', '赫达·莫理循 / 1933–1946', HPC+'113', None,
     [(109,275),(244,276),(243,327),(109,326)], [(117,302),(233,303)]),
    ('a6.jpg', (970,1293), 'west', '2016 西', '汽车之家 / 2016 年行记', AUTO,
     CDN+'g22/M03/FE/29/userphotos/2016/03/22/22/970_wKgFW1bxU8mAWO6FABs9A_dcMVs321.jpg',
     [(267,491),(747,482),(754,671),(253,671)], [(297,587),(714,584)]),
    ('g0.jpg', (400,600), 'east', '2013', '自然笔记 / 年高 摄', 'https://www.365geo.com/283.html',
     'https://ziranbiji.oss-cn-beijing.aliyuncs.com/2018/06/fa27d7a0ee243a1.jpg',
     [(102,229),(297,236),(297,308),(97,302)], [(113,269),(284,274)]),
    ('j11.jpg', (600,901), 'east', '2015', '要出发 / 问道石佛村', TRIP, JPG+'55b9c7f2605bf.jpg',
     [(175,440),(440,444),(447,538),(172,543)], [(195,496),(426,496)]),
    ('a5.jpg', (970,727), 'east', '2016 东', '汽车之家 / 2016 年行记', AUTO,
     CDN+'g19/M02/FD/C9/userphotos/2016/03/22/22/970_wKgFU1bxU2OAVNM1ABQVW40gBVA957.jpg',
     [(357,246),(710,252),(711,379),(349,374)], [(379,316),(683,321)]),
    ('l1.jpg', (900,675), 'east', '2021', '真猫天子 / 邻友圈', 'https://api.linyouquan.net/v1/threads/6056e85dedc63d34ae2d68d6',
     'https://api.linyouquan.net/uploads/2021/03/21/YQgQ2.jpeg',
     [(174,324),(728,319),(798,522),(121,532)], [(197,432),(715,424)]),
]
ROADS = [
    ('a16.jpg', '2016 行记 · 残墙与电杆', AUTO,
     CDN+'g22/M09/FD/F3/userphotos/2016/03/22/22/970_wKjBwVbxVGmAA2UzAAjRcUO_VZA895.jpg',
     '路右的断墙、树与电杆可供比较。树木和电杆可能迁改，无法据此认定院号。'),
    ('j4.jpg', '2015 游记 · 路面与石墙', TRIP, JPG+'55b9c6e6262de.jpg',
     '画面右侧为墙，地面可见铺石与草。没有足以锁定路段的连续转角。'),
]
TARGET = [(100,83),(1000,83),(1000,413),(100,413)]


def rectify(corners, checks):
    # Inverse map output pixel coordinates to the original image.
    rows = []
    for (x,y),(u,v) in zip(TARGET, corners):
        rows.extend([[x,y,1,0,0,0,-u*x,-u*y], [0,0,0,x,y,1,-v*x,-v*y]])
    coeff = np.linalg.solve(rows, np.ravel(corners))
    H = np.append(coeff, 1).reshape(3,3)
    def transform(points):
        p = np.linalg.solve(H, np.column_stack((points, np.ones(len(points)))).T)
        return (p[:2] / p[2]).T
    assert np.allclose(transform(corners), TARGET)
    return coeff.tolist(), transform(checks).round(3).tolist()


def main(folder):
    OUT.mkdir(exist_ok=True)
    plates, roads = [], []
    for f, size, face, label, credit, source, media, corners, checks in READINGS:
        image = Image.open((folder if media else EXPLORE / 'xishan') / f)
        assert image.size == size, f
        coeff, points = rectify(corners, checks)
        plate = image.convert('RGB').transform((1100,496), Image.Transform.PERSPECTIVE, coeff,
                                               resample=Image.Resampling.BILINEAR)
        name = Path(f).stem
        plate.save(OUT / (name+'.webp'), quality=88)
        plates.append(dict(id=name, file=f, size=size, face=face, label=label, credit=credit, source=source,
                           media=media, corners=corners, checks=checks, inverse=coeff, projected=points))
    for f, label, source, media, note in ROADS:
        image = ImageOps.exif_transpose(Image.open(folder / f)).convert('RGB')
        image.save(OUT / (Path(f).stem+'.webp'), quality=78)
        roads.append(dict(id=Path(f).stem, label=label, source=source, media=media, note=note))
    (EXPLORE / 'gateReadings.json').write_text(json.dumps(
        dict(target=TARGET, size=[1100,496], plates=plates, roads=roads),
        ensure_ascii=False, indent=2)+'\n', encoding='utf-8')


if __name__ == '__main__':
    main(Path(sys.argv[1]))
