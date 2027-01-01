# 石佛村 · 2011 年影像判读与沿路漫游

[直接打开](https://china-cave-temples-map.vercel.app/#/explore/valley)　·　[文献推演、造像与戒台寺](https://china-cave-temples-map.vercel.app/#/explore/shifo)　·　[数据文件](../src/features/explore/shifo2011.json)

## 从原图查一个院落

1. 在「夹道」处点「放大图幅」，拖动地图或用加减号看屋顶。点屋面可查看编号、近似尺寸与色调，三维机位移动到最近的道路并朝向它。点图上的空白位置可换路，点「跟随」退出平移并重新请求缺失的瓦片。
2. 影像图层上浅色框表示可辨屋面，橙色虚框表示把握较低的候选，绿色面表示疑似院内空地，金色线表示道路。隐藏「旧村轮廓」可直接看原片。打开「含待核」时导出 283 个要素，关闭时导出 235 个。选择「记入手记」可保存当前机位、里程和选中编号的草稿。
3. 顶部时期按钮在原机位换景。滑动图底的卷帘可单独改动卫星图，左边为 2011 年，右边为 2016 年。叠加的轮廓始终属于 2011 年。选「全图」与「配准点」查看两组同名点，再切换「校正后图」辨别位移。
4. 点「东南口」和「步行」，选择「自动行进」。主线约 1532 米，六条支线独立起步。W/S 进退，A/D 转向，按住 Shift 可加大进退步长。拖动画面转头，滚轮在俯瞰时调距离，在步行时沿路移动。大屏模式按 Esc 返回。

## 影像与坐标

| 采集日 | Esri Wayback 归档 | DigitalGlobe | 源像素 | SRC_ACC |
| --- | --- | --- | --- | --- |
| [2011-02-01](https://metadata.maptiles.arcgis.com/arcgis/rest/services/World_Imagery_Metadata_2014_r01/MapServer/6/query?geometry=116.09%2C39.871&geometryType=esriGeometryPoint&inSR=4326&spatialRel=esriSpatialRelIntersects&outFields=%2A&returnGeometry=false&f=json) | 2014-02-20 · 10 | WV02 | 0.50 m | 10.20 |
| [2016-10-31](https://metadata.maptiles.arcgis.com/arcgis/rest/services/World_Imagery_Metadata_2018_r04/MapServer/6/query?geometry=116.09%2C39.871&geometryType=esriGeometryPoint&inSR=4326&spatialRel=esriSpatialRelIntersects&outFields=%2A&returnGeometry=false&f=json) | 2018-03-28 · 7072 | WV03_VNIR | 0.31 m | 10.16 |

[Wayback 查看器](https://livingatlas.arcgis.com/wayback/#active=10&mapCenter=116.0900%2C39.8710%2C17)。在寺院、旧村、东南侧共七个位置查询第 17 级元数据，两个版本内分别得到同一采集日。源影像分辨率、服务切片的像素大小与地面定位精度是三种不同的量。上表精度字段取自服务，不能直接作为本次测绘精度。公开网页按视窗向 Esri 读取瓦片，网络不通时仍可使用三维和矢量。个人离线文件包含两期图幅。

- 两期均取 Web Mercator 第 17 级，列 107799–107806，行 49680–49685，每块 256 × 256。原点在左上，向右为 x 正向，向下为 y 正向。村中约 0.916635 m/px。2011 年原图保持不动。坐标按全球像素位置反算 WGS84，再导出 GeoJSON，未做 GCJ-02 转换。
- 2011 年人工按可见屋脊、屋檐与阴影辨认，按中心、长边、短边、从图面向右顺时针的角度及色调记录旋转包围框。r 为红褐，s 为灰，t 为土褐，p 为浅色，问号为待核。人工勾画道路中线和院内空地，复查交叠、去掉冲突候选，空地扣除重叠屋面。道路局部遮挡处采用相邻可见段之间的短线连接。没有用现状地图中心线替代旧街。
- 配准采用双向 SIFT 匹配与人工读点。对候选去重并核看路口、道路弯折、建筑及岩面。9 点参与仿射拟合，另留 7 点作检查。两组各行是 [x11, y11, x16, y16]。矩阵按 Canvas 顺序 [a,b,c,d,e,f] 保存，x11 = a × x16 + c × y16 + e，y11 = b × x16 + d × y16 + f。程序只对 2016 年底图应用一次变换。
- 训练点平面 RMSE 1.78 m。留出的检查点从 2.41 m 降到 1.57 m，其中 K2、K7 的偏差增大。山地视差、冠层与季节、采石和拆迁会改变特征位置。检查点以道路等少量可辨地物为主，不能推到每个屋角。没有独立外业定位。
- 三维沿程采用同一现代 Copernicus GLO-30 地表和 2011 年中心线。四档图面明暗只辅助地形着色，不构成地类判读。屋高、立面、门窗、树木与路宽为程序示意。2016 年仅画两处大屋面作为参照，空地不构成逐户拆除证明，保留的导览线不指示当年通行状态。
- 可核的是图上相对位置与排列关系。242 个屋面候选中 48 个待核，可能含附房或棚顶。34 处空地不是完整院界，不以此推定户数。[2015 年 B 地块批复](https://fgw.beijing.gov.cn/fgwzwgk/ysqzzdgk/202004/t20200417_1811576.htm)及[分区规划](https://ghzrzyw.beijing.gov.cn/zhengwuxinxi/ghcg/fqgh/202002/P020200213610913448356.pdf#page=127)未用于旧村宅界。未找到覆盖旧村且可复核比例尺和年代的独立航摄正射影像或村级拆前规划原图。

## 核验

`node --experimental-strip-types --test src/features/explore/valley.node.test.ts` 检查配准、图元导出、全路段逐米采样与两期几何。代码与公开衍生矢量随仓库分发，私人图版和本地资料路径未纳入。
