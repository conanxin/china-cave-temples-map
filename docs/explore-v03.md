# 历史地理探索地图 v0.3

本模块随石窟寺地图 v0.34.0 发布。在首页点「历史地理探索」，或直接打开 `#/explore/bj-shifo/A1`。进入探索模式无需高德密钥。原名录、高德工作台、配准功能和坐标审核流程保留。

## 体验与研究用途

- 西山田野默认展示石佛村一带的现代地表。图下可切换孔望山、北响堂山、南响堂山。全国索引接受 07、07A、07B 等编号，未定位对象保留资料与手记。
- 点选地形两处可查看直线地表剖面。起终高差按终点减起点计算。点击「添入草稿」保留摘要与栅格位置，读完后自行保存。两点距离不足 30 米不输出剖面。示例剖面取图幅中部东西两点，供练习。
- 「叠加本地历史地图」接受 PNG、JPEG、WebP。通过平移、缩放、旋转和透明度目视对读。试叠结果未经地面控制点或残差检验。切换图幅会释放扫描图。本项目没有预置 1923 年原图或据此推断的古道轨迹。
- A0–A3 可临时并排查看两张照片。核实构图后可试用滑动比较。点「保存到本机」将这组文件放入浏览器 IndexedDB，每个机位一组，可替换或删除。手记 JSON 不包含照片。文件页和网站的浏览器存储相互独立。
- 试区 JSON 与个人手记分开导入。前者仅在当前页面中使用，刷新需重新载入。手记支持 field-note/0.1 与 0.2，存储在本机浏览器。验证资料时保留原照片和独立观察记录。草稿与手记不更新正式名录。
- 个人单文件仍可使用 `node scripts/build-explore.mjs ../pilot.json ../personal-atlas.html` 生成。个人数据和成品保留在项目外。公开站仅包含公共地形与名录。

## 数据与方法

[Copernicus GLO-30](https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM) 地表模型，每幅保留 161 × 91 个原网格点，间隔一角秒。脚本将米值四舍五入为有符号 16 位整数。高程含建筑与植被影响，不能替代路面实测。WGS84 按局部纬度近似换算米距。全国名录沿用原显示坐标，仅对选中图幅里的核验点作一次 GCJ-02 逆算。地形色带每幅按自身最低与最高值拉伸。等高线间距 25 米，剖面双线性取样，图形采用纵向放大。

使用 Python、rasterio、numpy 与下列 GeoTIFF 文件运行 `python scripts/crop_terrain.py <栅格目录>` 可重建数据。普通构建无需下载或安装这些工具。

- [北京西山 N39 E116](https://copernicus-dem-30m.s3.amazonaws.com/Copernicus_DSM_COG_10_N39_00_E116_00_DEM/Copernicus_DSM_COG_10_N39_00_E116_00_DEM.tif)
- [响堂山 N36 E114](https://copernicus-dem-30m.s3.amazonaws.com/Copernicus_DSM_COG_10_N36_00_E114_00_DEM/Copernicus_DSM_COG_10_N36_00_E114_00_DEM.tif)
- [孔望山 N34 E119](https://copernicus-dem-30m.s3.amazonaws.com/Copernicus_DSM_COG_10_N34_00_E119_00_DEM/Copernicus_DSM_COG_10_N34_00_E119_00_DEM.tif)

produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved.
