# 石佛村 · 从山脊到屋面

[1967 双片](https://china-cave-temples-map.vercel.app/#/explore/corona)　·　[原位换景](https://china-cave-temples-map.vercel.app/#/explore/courts)　·　[2011 与 2016 影像说明](explore-v12.md)　·　[逐屋复核](explore-v14.md)

## 先看 Y8，再看 Y32

进入院落漫游，选 Y8 → R022 → 走近房门 → 看 2016。站位和朝向保留，停下步行，换用 2016 年的地表色调和候选体量。树木、地面与建筑高度均为模型推演，两期地形用同一现代地表，旧村模式另有局部缓坡处理。此时不绘制旧村巷线、院墙和门窗。可在配准后的影像上单独打开 2011 年屋面框，四边编号与表格对应。点 R024 对读，再返回 2011 年，观察机位仍在 R022 前。Y32 适合比较 R207 与 R208 的差别。

## 376 条边的复查

沿用 2011 年 34 处候选院地关联的 94 处不重复屋面，未扩展到所有 242 个候选。每条边中间 70% 等距取样，从两侧各 1 像素做灰度差，取绝对值的中位数。用 2016 → 2011 仿射矩阵的逆映射直接采样未重投影的 2016 原始拼图。按原位和法向 −2 至 +2 像素的五个位置分别统计。阈值为灰度差，不能对应建筑概率。

| 阈值 | 2011 原位达标 | 其中 2016 原位达标 | 2016 五个位置中至少一处达标 |
| --- | ---: | ---: | ---: |
| 10 | 300 | 159 | 262 |
| 12 | 278 | 112 | 212 |
| 16 | 243 | 58 | 131 |

将同一批旧边整体向八个方向分别平移 12 像素（约 11 米），仍以 2011 原位达标的 278 条边为分母。2016 年对照位置有 93–124 条达标，放宽到邻近搜索后有 196–211 条达标。原位 112 条落在对照范围内。邻近峰值 212 条也只比对照上限多 1 条。平移位置可能仍落在旧村构筑物上，八组之间也有重叠。这是对误读风险的检查，不能据此计算独立假阳性率或拆除户数。

- Y8 / R022 的第 1、3 边从 49.8、16.1 降到 10.6、4.2。向两侧搜索后峰值为 23.2、22.2，可能来自新地物、路缘或阴影。
- 对 2011 年至少两边达标且这些边在 2016 年邻近搜索中均未达标的屋面，得到 Y3 / R011、Y8 / R024、Y32 / R208。作为优先核看位置，不能当成拆除确认。尤其 R208 两边峰值为 11.9 和 11.6，接近阈值。
- 逐屋 GeoJSON 保留四边的 contrast_2016、offset_px_2016、peak_2016。旧边几何、门窗位置与核实状态均未改变。相隔五年多的两幅图季节、传感器、视角不同，既有配准留出点误差约 1.57 米。

## 1967 年 9 月 20 日的两次观测

[USGS 解密影像档案](https://www.usgs.gov/centers/eros/science/usgs-eros-archive-declassified-data-declassified-satellite-imagery-1)的 CORONA 1101-1、069D。两片都是同日不同视角。使用原始 1480 × 115 浏览图，左上外角为原点，像素中心在半整数。

| 片号 | 目录 | 浏览图 | 全幅下载选项 |
| --- | --- | --- | --- |
| DS1101-1069DF097 | [前视](https://earthexplorer.usgs.gov/scene/metadata/full/5e839febdccb64b3/DS1101-1069DF097/) | [JPEG](https://ims.cr.usgs.gov/browse/DIT/1101-1/069D/F/DS1101-1069DF097.jpg) | [前视入口](https://earthexplorer.usgs.gov/download/options/corona2/DS1101-1069DF097) |
| DS1101-1069DA103 | [后视](https://earthexplorer.usgs.gov/scene/metadata/full/5e839febdccb64b3/DS1101-1069DA103/) | [JPEG](https://ims.cr.usgs.gov/browse/DIT/1101-1/069D/A/DS1101-1069DA103.jpg) | [后视入口](https://earthexplorer.usgs.gov/download/options/corona2/DS1101-1069DA103) |

两个下载入口均要求 [EROS 登录](https://www.usgs.gov/centers/eros/science/eros-registration-system-ers)。未取得扫描分条，无法确定可下载产品的完整性。红青模式展示配准后各像素的亮度差，不能直接量高。

### 相对配准

将两片各放大三倍提取 SIFT 特征，双向最近邻比率小于 0.79 得到 671 对候选。排除片边、去重并在前视图中保持至少 8 像素间距，保留 322 对。按 50 × 26 像素分块，列号加两倍行号除以四余一的块留出。235 对拟合，87 对只作检查。归一化后拟合前视到后视的二维位移，采用 12 轮稳健加权，残差大于 0.45 像素时降低权重。没有用检验残差删点。

| 方法 | 中位数 | 第 90 百分位 | 平面 RMSE |
| --- | ---: | ---: | ---: |
| 仿射 | 2.316 | 7.218 | 4.171 |
| 二次 | 0.497 | 1.444 | 0.804 |

以上单位为浏览图像素，均衡量片间相对偏差。留出组用于比较方法，未额外保留盲测集。两片共同发生的地理偏移不会反映在这组误差里。

### 地形定位

参考点 116.09°E、39.871°N 仅用于在山谷附近找片。对比目录四角双线性插值与现代 Copernicus GLO-30 坡向明暗匹配。初值来自探索性平移、旋转与比例搜索。局部模型在前后视分别求六参数，以高通标准化图与方向梯度的相关系数为目标。最后拟合排除初始参考点半径 32 像素内的数据，用半径 20 像素的中心区诊断。初值和坡向权重来自同一批影像，中心区仍属内部检查。

| 视角 | 目录框推算 x, y | 地形匹配 x, y | 外区相关 | 中心区相关 | 中心区 ±6 像素内相关峰的平移 |
| --- | --- | --- | ---: | ---: | --- |
| 前视 | 783.16, 51.01 | 801.15, 63.17 | 0.399 | 0.338 | 0, 0 |
| 后视 | 780.81, 72.91 | 790.51, 76.81 | 0.322 | 0.286 | +1, −1 |

前视两种估计相距 21.72 像素。前视地形点经二次变换后与后视地形点相差 1.11 像素。两次匹配共用现代地形，相关性有限。区域粗定位约每像素 150 米，绝对误差未知。区域 GeoTIFF 只将两片分别重采样到 80 × 48 的北向网格，不含全景相机、地形视差与正射校正。三维地形没有从这两片反算。后续如取得全片，可参考 [Ames Stereo Pipeline 的 KH-4B 示例](https://stereopipeline.readthedocs.io/en/latest/examples/historical.html)重新拼接和标定，另选地面检查点，不能直接放大浏览图变换矩阵。

## 查档的三个时间层次

1. [门头沟区纪委监委 2023 年第二季度案件通报第一项](https://jjw.bjmtg.gov.cn/jjw/bgt/202308/1ec00ac03c1d4156a291895086976520.shtml)提到 2012 年石佛村宅基地证明及拆迁补偿。可以优先追查当年资格审核、调查登记与附图目录。该个案不能推定全村统一搬迁日期，未关联任何候选院号。
2. [2011 年永定镇拆迁前摄影报道](https://news.sina.cn/sa/2011-01-21/detail-ikftssap3535494.d.html)涉及区档案史志局和摄影协会，拍摄对象为 S1 线相关村庄。尚未确认其中有石佛村。另有[石佛村摄影相册](https://dp.pconline.com.cn/photo/list_2217209.html)线索，未获得可定位屋面的照片。
3. [京发改〔2015〕2131 号](https://fgw.beijing.gov.cn/fgwzwgk/ysqzzdgk/202004/t20200417_1811576.htm)、[2019 年资金监管会](https://ghzrzyw.beijing.gov.cn/zhengwuxinxi/zxzt/mtgfjzlcjwmcs/gztd/201912/t20191225_1470774.html)和[2021 年检查表第 2 页](https://fgw.beijing.gov.cn/fzggzl/sjccjgzt/jcjgxx/202204/P020220427544791513844.pdf#page=2)用于追溯项目卷。三村开发补偿费和京发改检字〔2021〕354 号仍未对应到公开的分户测绘图。待查资料以脱敏总图、附图目录和原址照片索引为主。

## 复算

依赖 NumPy、OpenCV、SciPy、Rasterio 和 Pillow。下载 [115.tif](https://copernicus-dem-30m.s3.amazonaws.com/Copernicus_DSM_COG_10_N39_00_E115_00_DEM/Copernicus_DSM_COG_10_N39_00_E115_00_DEM.tif) 与 [116.tif](https://copernicus-dem-30m.s3.amazonaws.com/Copernicus_DSM_COG_10_N39_00_E116_00_DEM/Copernicus_DSM_COG_10_N39_00_E116_00_DEM.tif)，按链接文字命名放入 dem 目录。依赖版本或插值实现改变可能影响特征数量及末位小数。两幅 2048 × 1536 的现代拼图按 v0.12 说明准备，未上传原图。

```bash
python scripts/shifo_corona.py dem results
python scripts/shifo_review.py mos10.png > results/edges2011.json
python scripts/shifo_review.py mos7072.png --2016 > results/edges2016.json
python scripts/shifo_edge_controls.py mos7072.png > results/controls.csv
```

Terrain comparison produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved. [Copernicus DEM](https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM)
