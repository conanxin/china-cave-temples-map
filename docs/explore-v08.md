# 历史地理探索 v0.8｜在同一机位读不同年代

主站 v0.39.0。在[第一人称漫游](https://china-cave-temples-map.vercel.app/#/explore/walk)进入北京西山、北响堂山、南响堂山或孔望山。上一版的[路线行进、定位提醒与摄影档案](explore-v07.md)仍可用。

## 从一座山门开始

1. 在「环境」的方位图下选一座建筑，点击「看建筑」。程序会在建筑周围比较多个虚拟机位的坡度、视线和遮挡。开关植被与建筑，检查哪些遮挡来自山体，哪些取决于所用模型。切换试区会重置机位。
2. 暂停行进，保留站位、朝向和视高。依次选择 1989、2017、2024。在方位图下拖动「今昔分界」，比较旧图和 2024 年影像。分界沿经度移动，西侧为早期图像，东侧为 2024。若分界划过视野外，先在北向方位图上找到机位，再调到附近。西山另有 1957 年地图。
3. 年份视图隐藏现代建筑体块、树簇和相片叠加，保留现代地表与定位提示。可关闭引导线。老地图适合比较道路走向与聚落方位。要判断墙体是否仍在，需找同期照片、测绘或现场观察。
4. 选择[全景漫游](https://china-cave-temples-map.vercel.app/#/explore/pano)可用北京选集练习。要看自己的照片，可临时打开多张 JPG、PNG 或 WebP。若需重复使用，在[摄影档案](https://china-cave-temples-map.vercel.app/#/explore/photos)先保存原图和机位，选为甲图，点「全景漫游 · 甲」。本机相册可按直线距离跳转到最近的另一处已定位全景。四区范围内可点「返回机位地形」。相邻机位之间没有补拍画面。
5. 在手记里分别记录“画面可见”“模型推断”和“仍需核对”。例如 1989 年未见屋面，可能仅因 30 米像元把建筑和坡地混在一起，不能据此断定建造年代。

## 加载更精细的高程

「高程数据 → 加载 GeoTIFF → 到覆盖区」。正北向单波段，像素值须已经是米，不支持需要额外比例或偏移换算的原始编码。支持 EPSG:4326、4490 经纬度与 EPSG:32601–32660 北半球 UTM。经纬度按本地范围近似对齐，不提供不同垂直基准间的改正。导入前核对高程基准与文件标记。文件最大 300 MB，窗口上限 1650 万像元，格网间距不超过 32 m。较大的原始测区先裁切。

- 默认数据来自[四个窗口的 Copernicus GLO-30 原始 COG](explore-v03.md)，一角秒格网。漫游模块读取同一批地表模型的浮点值，按 0.1 米编码，未提高原始测量精度。地表模型可能已包含树冠和屋顶影响。
- 读取相交窗口，通过投影查找网格及双线性采样更新地形、相机、剖面和建筑基底。无效值、四邻域含 NoData 或超出有效覆盖时回到底图。界面覆盖率为抽样估算。来源之间可能出现接缝。导入数据只在当前漫游试区有效，切区或离开释放。不会改变全国地图或原有轨迹文件。
- 浏览器视图使用自适应步长和动态像素预算。贴图细度、树冠原图分辨率、地形间距和定位误差是四个不同的量。这里的视线检查不能替代实测通视分析。

## 四区资料索引

| 区域 | 完整建筑轮廓 | 1989 年 Landsat 5 | 2017 年 Sentinel-2 | 2024 年 Sentinel-2 |
| --- | ---: | --- | --- | --- |
| 北京西山 west | 118 | 10-17 · 123032 | 10-30 · 50TMK | 10-28 · 50TMK |
| 北响堂山 07A | 55 | 10-24 · 124035 | 10-30 · 50SKF | 10-03 · 50SKF |
| 南响堂山 07B | 134 | 10-24 · 124035 | 10-30 · 50SKF | 10-03 · 50SKF |
| 孔望山 20 | 74 | 10-28 · 120036 | 10-24 · 50SPD | 10-02 · 50SPD |

- 1989 年取 [USGS Landsat Collection 2 Level-2](https://www.usgs.gov/landsat-missions/landsat-collection-2-surface-reflectance)，通过 [Planetary Computer](https://planetarycomputer.microsoft.com/dataset/landsat-c2-l2) 读取 LT05_L2SP_123032_19891017_02_T1、LT05_L2SP_124035_19891024_02_T1、LT05_L2SP_120036_19891028_02_T1 的红绿蓝波段。按反射率系数换算后作显示拉伸，像元约 30 米。
- 2017 年取 [Sentinel-2 L2A COG](https://registry.opendata.aws/sentinel-2-l2a-cogs/) 的 S2B_50TMK_20171030_0_L2A、S2B_50SKF_20171030_0_L2A、S2B_50SPD_20171024_0_L2A。2024 年影像和西山 1957 年初印《北平》地图沿用[原始来源与配准方法](explore-v05.md)。Sentinel 真彩色约 10 米。Contains modified Copernicus Sentinel data 2017, 2024. 传感器、光照和色彩处理不同，显示颜色无法直接用于定量变化检测。
- 环境的植被来自 [Meta / WRI Global Canopy Height V2](https://registry.opendata.aws/dataforgood-fb-forestsv2/) 的 1 米级估计值及 [ESA WorldCover 2021 v200](https://esa-worldcover.s3.amazonaws.com/readme.html) 的 10 米地类。树冠图块依次为 1321001210、1321020100（两区共用）、1321030232 与 1321030233（孔望山拼接）。将树高聚合至约 5 米，按 3 × 3 小区的局部峰值绘出树簇，屏蔽建筑占地。模型无法判断具体树种、单株位置或旧时植被。
- 建筑来自 © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)，建筑轮廓数据按 ODbL 1.0 提供。以试区范围查询 OSM map API，仅保留完整落入的有效闭合 building way。每项保留 way ID，页面可打开原记录。未覆盖跨界、多部件关系及未标绘建筑。381 个轮廓代表本次提取结果。普通体块按最高角点再加 5 米、寺庙等按 6 米作示意。颜色与楼高均不可作建筑学判断。
- 全景样片为 Greg Zaal / Poly Haven 的 [谐趣园](https://polyhaven.com/a/xiequ_yuan)、[慕田峪长城](https://polyhaven.com/a/mutianyu)、[正阳门](https://polyhaven.com/a/zhengyang_gate)，CC0。由 2K HDR 映射亮度后转 WebP。三处独立于上表四区。照片以球面等距柱状展开图输入，宽高比 2∶1 附近只作候选筛选，普通宽幅照片会变形。全景原点为图像中央，方位未校北，回到地形时按摄影档案中的机位和原始朝向定位。个人影像和高程均由浏览器本地读取。

## 数据更新与测试

运行 `python scripts/crop_scenes.py 资料目录` 需要 numpy、rasterio、shapely。按 dem/*.json 中的格网范围裁切，源文件放在仓库外。将三组 GLO-30 与 WorldCover 分别按纬度起点命名为 39dem.tif、39wc.tif 等（36、34 同理）。树冠瓦片按上述编号加 .tif。OSM 文件按区域代码加 .osm.json。2017 TCI 用区域代码加 2017.tif，1989 数据用区域代码加 Octred.tif、Octgreen.tif、Octblue.tif，南北响堂共用 07A 影像。全景用 ImageMagick 处理，例如 `magick mutianyu.hdr -fx 'u*2.7/(1+u*2.7)' -colorspace sRGB -quality 83 mutianyu.webp`。数据更新后核对各区数量及测试期望值。

运行 `npm test` 与 `npm run build`。个人离线版沿用 `node scripts/build-explore.mjs 私有试区.json 输出.html`。请将导入文件和个人版放在仓库以外。
