# 历史地理探索 v0.5 · 读图、行走与复盘

主站 v0.36.0。保留 [v0.4 的剖面、配准、任务与到访记录](explore-v04.md)。原有个人手记和足迹沿用本地存储。

## 两分钟体验

1. 在[西山古今对照](https://china-cave-temples-map.vercel.app/#/explore/bj-shifo/A1/1957)展开《北平》图，先在较大的局部图上寻找 Shih-fo，再收起图幅，拖动旧图占比。先问聚落与山口的相对关系有何变化，暂不判断具体路面。
2. 打开[三维回放演示](https://china-cave-temples-map.vercel.app/#/explore/bj-shifo/A1/replay)，点「开始漫游」。切换探索迷雾、等高线与高度倍率。示例是数学曲线，不能作为实际路线，亦不进入个人档案。
3. 打开[田野档案](https://china-cave-temples-map.vercel.app/#/explore/archive)导入自己的 GPX。有采样点落在试区内即可切换到图面。若存在长度超过 2 米的连续片段，还可三维回放。轨迹在窗口外的部分仍保留在总览和文件中。

## 影像和图幅

地图在浏览器本地叠合，卫星图和旧图均随应用交付。地表模型和名称定位方式见 [v0.3 说明](explore-v03.md)。

| 试区 | Sentinel-2 L2A 真彩色 | 公开数据文件 |
| --- | --- | --- |
| [北京西山](https://china-cave-temples-map.vercel.app/#/explore/bj-shifo/A1/sat) | 2024-10-28 | [S2A 50TMK](https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/50/T/MK/2024/10/S2A_50TMK_20241028_0_L2A/TCI.tif) |
| [北响堂山](https://china-cave-temples-map.vercel.app/#/explore/caves/07A/sat)、[南响堂山](https://china-cave-temples-map.vercel.app/#/explore/caves/07B/sat) | 2024-10-03 | [S2B 50SKF](https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/50/S/KF/2024/10/S2B_50SKF_20241003_0_L2A/TCI.tif) |
| [孔望山](https://china-cave-temples-map.vercel.app/#/explore/caves/20/sat) | 2024-10-02 | [S2A 50SPD](https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/50/S/PD/2024/10/S2A_50SPD_20241002_0_L2A/TCI.tif) |

Contains modified Copernicus Sentinel data 2024. 通过 [Earth Search](https://earth-search.aws.element84.com/) 选择场景，数据来自 [Sentinel-2 Cloud-Optimized GeoTIFFs](https://registry.opendata.aws/sentinel-2-l2a-cogs/)，访问于 2026-12-16。10 米级 TCI 在 WGS84 下按 DEM 范围双线性重采样，实际三维起伏仍由约 30 米格网决定。卫星图也可以作为自带扫描件配准时的参考层。

[得州大学奥斯汀分校 Perry-Castañeda 地图馆藏目录](https://maps.lib.utexas.edu/maps/ams/china/)中的 [NJ 50-2 PEI-P’ING《北平》正面扫描](https://maps.lib.utexas.edu/maps/ams/china/txu-oclc-10552568-nj50-2.jpg)，AMS L500，1∶250,000，1954 年编绘，1957 年 9 月初印。图边注明地形等高距 100 米，部分补充等高距 50 米。与待核的 1923 图册分别标注。

- 原图 5000 × 3851 像素，使用黑色 10 公里方格网，UTM 50 带、International 椭球。以东距 420000、430000 米和北距 4420000、4410000 米的四个交点做局部仿射变换。读取的图像列行为 (1825,430)、(2102,431)、(1829,707)、(2107,708)。
- 西山部分约 106 × 78 像素，另留 660 × 456 像素局部原图供查地名。未求取当地基准与 WGS84 的转换参数，未做独立地物检验。网格约束只用于粗配。不可据图上文字、聚落符号或地形叠图确定旧机位、古道线位、边界或通行条件。
- 使用 GDAL 3 和 curl 运行 `python scripts/crop_explore_layers.py` 可重建上述公开裁片。常规构建无需重新获取原始数据。

## 田野记录

- 点「开始 GPS 记录」才请求设备定位。浏览器需允许定位。建议保持 HTTPS 页面在前台。锁屏、切后台或退出可能中断。刷新后只恢复本机待收录数据，需要自行继续记录。定位取自浏览器，按 WGS84 处理。
- 跳过精度半径大于 80 米的点。连续位置变化小于 4 米时忽略。主动暂停后重新开始一段。相邻点距离超过 350 米、时间倒退或相隔超过 5 分钟，以及间距超过 60 米且速度高于 20 米每秒时分段。这些经验阈值面向步行，稀疏轨迹可能拆得较细。
- GPX 采用原始 trkseg 分段并应用上述断点规则。只有 rte 时按计划路线处理。导入限制为 16 MB、5 万个点。导出保留轨迹点经纬、可用高程与时间。原文件中的其他扩展字段或独立航点需另存原文件。
- 按分段折线汇总水平距离，段内时间取相邻点正时间差之和。三维回放按距离匀速，分段按长度降序选择，窗口边界和记录中断处不跨段连线。
- 每幅图划分为 40 × 28 格，仅点亮有采样点的格子。可以选全部已记录轨迹或单条查看。覆盖格不代表走遍区域，GPS 或 GPX 都不会自动登记到访。只有明确录入的实地日期才用于复访任务。

## 个人资料

轨迹用本机 IndexedDB 存储，手记和足迹沿用原存储。改名后等新名称显示再离开。按日归档采用首个轨迹点的设备本地日期，未提供时间时用收录日。手记优先使用观察日期。档案按时间关联展示，不能由同日记录推断因果。

通过「导出档案」和「合并档案」迁移已收录的轨迹、足迹和已保存手记。格式为 atlas-fieldbook/1，带 private 标记。相同轨迹跳过，日期备注或同编号内容有冲突时提示。模拟曲线、未结束的记录、草稿、照片与配准材料不在该文件中。档案含精确位置，请留在个人设备上。
