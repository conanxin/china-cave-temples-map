import type { Site } from './village.ts'
export type Stop = {
  d: number
  name: string
  title: string
  body: string
  limit: string
  turn: number
  plates: string[]
}
export const stops: Record<Site, Stop[]> = {
  street: [
    {
      d: 18,
      name: '小桥',
      title: '沿沟过桥，开始入村',
      turn: 0,
      body: '从大灰厂方向进沟，沿废弃公路走到小桥，才开始进村。书中先见桥，再见两株古槐。',
      limit: '桥的位置、跨度、栏板和坡度均为示意。桥下水系未作复原。',
      plates: ['village', 'diagram'],
    },
    {
      d: 44,
      name: '双槐',
      title: '两株古槐与石路',
      turn: 0,
      body: '《京西古道》记，在两株古槐之后能看见铺石古道。作者在拆迁后的叙述中仍提到古槐。',
      limit: '分列两侧只是为了看清先后关系，没有树位测量。',
      plates: ['village', 'route'],
    },
    {
      d: 80,
      name: '神仙洞',
      title: '路南坡上的龙王庙遗址',
      turn: -1.52,
      body: '洞旁万历四十二年（1614）题刻与井泉龙王有关，碑西另有佛字刻石。路北坡脚还记有另一处洞穴。',
      limit: '年份只用于洞旁题刻。南坡保留洞口、石刻和台地的示意，不补画庙门与大殿。北洞未定位。',
      plates: ['village'],
    },
    {
      d: 161,
      name: '村街',
      title: '沿沟两侧，散列成带',
      turn: 0,
      body: '地名志记村落南北约 2,500 米、宽 20 米。村中一条南北向土石街长 2,000 米、宽 3 米。当时记录 53 户、187 人。',
      limit: '这里截取一段弯道，示意沿街的疏密。院落数量、间距、立面和屋脊方向均待核。',
      plates: ['villageEntry', 'town', 'village'],
    },
    {
      d: 244,
      name: '造像崖',
      title: '面西的十六龛',
      turn: 1.54,
      body: '按《门头沟文物志》从北向南排列 16 龛，第二龛有三尊，共 18 尊崖上造像。另有两尊圆雕，未并入崖面。',
      limit:
        '齐鸿浩记第 3 龛打破第 4、5 龛。模型只按编号等距展开，高低和间隔未测。永庆庵与造像崖的对应仍待查，未在此添加庵堂。',
      plates: ['ydb335', 'ydb336', 'ydb337', 'ydb338', 'ydb339', 'ydb1', 'niches', 'dates'],
    },
    {
      d: 320,
      name: '石路',
      title: '向西去往石牌坊',
      turn: 0,
      body: '《京西古道》记村至坊一段约宽 5 米。中间铺大块石，两侧卵石，外缘立牙石。旧图可帮助辨认进山方向。',
      limit: '3 米村街与 5 米石路在此分段展示。交界、石材尺寸和实际重叠范围未定。',
      plates: ['route', 'gate', 'ydb333', 'bre'],
    },
  ],
  temple: [
    {
      d: 12,
      name: '山门',
      title: '出山道，望山门',
      turn: 0,
      body: '《门头沟文物志》彩图 4 可见红墙沿山坡转折。把山门、天王殿和大雄宝殿放在同一视线中，观察院落高差。',
      limit: '借当代轮廓安排视线。牌楼旧照片不能单独证明石佛村西石牌坊的身份。',
      plates: ['plate11', 'campus', 'gateView'],
    },
    {
      d: 47,
      name: '钟鼓楼',
      title: '一对楼阁夹着院落',
      turn: 0,
      body: '过山门，朝天王殿看，钟楼与鼓楼分列两边。切到俯瞰视角，观察两座楼与山门的间距。',
      limit: '平面取自当代图形。开间、楼高与檐口均为体量推演。',
      plates: ['plate12', 'campus'],
    },
    {
      d: 95,
      name: '大殿',
      title: '沿山坡逐级入院',
      turn: -0.08,
      body: '对照寺院全景，看主殿、后部院落和山脊的关系。模型沿今日地表逐级抬升。',
      limit: '远景提供屋脊层次，不能量取殿基。图面取向按现代轮廓拟合。',
      plates: ['plate12', 'plate11', 'campus'],
    },
    {
      d: 145,
      name: '千佛阁',
      title: '旧阁、阁址与今天的轮廓',
      turn: -1.85,
      body: '《门头沟文物志》第 35 页记旧阁三层，宽 27 米，进深 24 米，高 30 余米。民国场景画出体量，1993 年只示阁址。',
      limit: '旧阁层高与屋面曲线是假设。搬迁后借用当代地图中的同名建筑轮廓，两者没有直接套叠。',
      plates: ['wm69', 'campus'],
    },
    {
      d: 184,
      name: '北院',
      title: '离开主轴，转入北院',
      turn: 0,
      body: '从主轴转向北侧院落，退远可以比较戒台殿和大雄宝殿的朝向。',
      limit: '这条参观线为观察建筑而设，不能当作历史香客路线。',
      plates: ['wen13', 'plate72', 'campus'],
    },
    {
      d: 227,
      name: '戒台殿',
      title: '从永庆庵到戒坛',
      turn: -0.24,
      body: '《帝京景物略》卷七先记永庆庵，再记万寿戒坛，相隔一里。这个次序可与今人所画古道图对读。',
      limit:
        '关闭推测建筑，可查看《门头沟文物志》第 37 页所记三层方坛，通高 3.25 米。示意现存形制，不据此断定明代坛面。相隔一里不能反算庵址。',
      plates: ['wm70', 'wm71', 'plate72', 'campus'],
    },
  ],
}
export function nearest(site: Site, d: number) {
  return stops[site].reduce((a, b) => (Math.abs(d - b.d) < Math.abs(d - a.d) ? b : a))
}
