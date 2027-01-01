# 历史地理探索 v0.6｜全国山河与京西古道

从[全国山河](https://china-cave-temples-map.vercel.app/#/explore/atlas)、[穿过石佛村](https://china-cave-temples-map.vercel.app/#/explore/roads)或[摄影档案](https://china-cave-temples-map.vercel.app/#/explore/photos)进入。原工作台与[四处局部地形、旧图、轨迹和配准工具](explore-v05.md)继续使用。

## 三种读法

1. 在山河页选择「黄河与太行」，检索「响堂」。分别从 07A 和 07B 进入局部三维，再返回对照。两处均有浏览或到访记录后，打开「一山两面」，把问题带入 07 全组的草稿。浏览操作不会生成实地到访。
2. 在京西时间轴选 1957 年，辨认 Shih-fo 附近谷地，再切到 2024 年查看卫星图。到「古道关系图」选择石佛村，对读沿线地名、现存路段和 1921 年修路录文的端点。把现场能看清的铺装记入 H2a，历史连续性另记 H2b。材料日期不等于道路形成年份。
3. 从 A2 的「摄影档案」批量选择照片，填写实际拍摄日期和参照物。点两张照片后拖动分界线对照，再用「按日回顾」检索同日轨迹和手记。日期可以留空。旧版 A0–A3 已保存的图像须主动选择「复制旧机位已存照片」，原来的对照图继续保留。

## 数据与读图限制

- [Mapzen Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) · [来源及署名](https://github.com/tilezen/joerd/blob/master/docs/attribution.md)。地形数据来自 USGS、NOAA 等，含 SRTM、GMTED 与 ETOPO 等来源。56 张 Terrarium 瓦片按 Web Mercator 连续拼接，z=5, x=21…28, y=9…15，共 2048 × 1792 个采样。格距随纬度变化，在中国大部分地区约为 3–5 千米。正射投影可平移、转向、俯仰和缩放。高度以 0–8500 米的平方根量化为 8 位，显示时有纵向夸张。海平面及以下共用最低色阶，不据此判读水系、步行路线或边界。放大不会增加数据分辨率。
- 原石窟名录 112 处，46 处具备 52 个核验点，另外 66 处仅列文字。沿用项目的坐标转换和组成点编号。没有给遗址群编造中心位置。西山、北响堂山、南响堂山、孔望山各有约 30 米级地表，可从相应条目打开。主题分组只表示地貌对读的选点。
- 年代读取原名录 84 条已有记录。27 条缺项据国务院公布表的[第一批](https://zh.wikisource.org/wiki/国务院关于公布第一批全国重点文物保护单位名单的通知)、[第二批](https://zh.wikisource.org/wiki/国务院关于公布第二批全国重点文物保护单位的通知)、[第三批](https://zh.wikisource.org/wiki/国务院关于公布第三批全国重点文物保护单位名单的通知)转录补入，另 1 条按[鄂托克旗的阿尔寨介绍](https://eq.gov.cn/zjetk1/whly/xyetk/202512/t20251201_1574302.html)标出始凿和兴盛时期。补充字段仅用于探索页，不覆盖工作台数据。某朝至某朝覆盖期间的年代组，顿号分列的朝代只选对应组。石钟山依据 649–1094 年的范围归组。各年代会重叠，不能相加求总数，也不等于连续开凿时间或逐年遗存。
- [北京旅游网的沿线叙述](https://www.visitbeijing.com.cn/article/4NJtSTbE45D)提供 13 个地名顺序，[保存段资料](https://s.visitbeijing.com.cn/gallery/6162)与 1921 年项目录文甲、乙各自独立。图中只表示邻接关系。罗锅岭与罗睺岭暂分列，图中没有推定的古道几何线。1791 年卡片依据[《北京文物》石刻记录](https://wwj.beijing.gov.cn/bjww/resource/cms/article/bjww_362761/515795/2024120516365283697.pdf#page=2)。[1923 图册](https://lbezone.hkust.edu.hk/bib/b563234)仍待核原图。1957 年可用的是《北平》图的粗配局部，2024 年为 Sentinel-2 影像，详见[图幅、署名与误差](explore-v05.md)。[2026 年复函](https://wwj.beijing.gov.cn/bjww/362679/362680/482911/744008857/index.html)用于对读工程要求。
- 五组发现由已有浏览、到访记录计算，清除相应记录后进度也会变化。点击「把问题带入草稿」会保留原稿，需手动保存。关联手记数按目标条目统计，不代表问题已解决。

## 摄影包与本机数据

原图存于当前浏览器 IndexedDB。支持 JPEG、PNG 和 WebP，按共同的地点和日期收录后可逐张修改。应用不读取 EXIF 定位，导出的原图仍可能带定位信息。照片对照按原画幅居中，不提供自动配准。照片仅按手填拍摄日显示在档案页，日期空缺排在末尾。相同日期只能作为检索线索。

换浏览器、切换到新版离线文件或清除浏览器数据前，请用「导出全部摄影包」保存原图与说明。新环境选择「合并摄影包」。文件采用四字节小端目录长度、UTF-8 JSON 目录和原图字节顺序排列，扩展名为 .atlasphotos。同编号以本机记录为准，再次直接添加同一张原图会生成新编号。轨迹、足迹和手记仍用原来的「导出档案」JSON。私人摄影包、试区资料和离线 HTML 保留在个人设备。

## 复现

仓库已提供压缩地形。常规开发只需 npm ci、npm test 和 npm run build。需要从源数据重建时，使用带 GDAL、NumPy 与 curl 的环境运行下列命令。临时目录中保留瓦片以供复用。

```sh
python3 scripts/build_national_relief.py /tmp/terrain-tiles
```

离线田野版使用已有个人试区 JSON 构建。两个路径均放在仓库外。

```sh
node scripts/build-explore.mjs ../private-pilot.json ../field-v06.html
```
