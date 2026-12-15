/**
 * RACKFORGE 规则库（知识组件）
 * 版本：RACK-RULES-1.0.0
 * 所有算法、校核、优化、评审智能体均从本文件读取参数；
 * 规则与代码分离，便于行业专家审阅与版本化复用。
 */

export const RULES_VERSION = 'RACK-RULES-1.0.0';

export const RULES = {
  version: RULES_VERSION,
  title: '智架工坊 · 模块化横梁式托盘货架设计规则库',
  basis: [
    'GB/T 27924-2011《工业货架 规格尺寸与额定载荷》',
    'GB 50017-2017《钢结构设计标准》（简化静态校核）',
    'FEM 9.831 / 行业通行横梁式托盘货架设计惯例'
  ],
  disclaimer:
    '本规则库用于课程项目方案比选与教学演示，采用简化力学模型；实际工程须由持证结构工程师按现行规范及厂家载荷表复核，本系统输出不替代正式设计文件。',

  geometry: {
    palletGap: 100,          // 托盘之间、托盘与立柱之间的操作间隙（mm）
    rackDepthClearance: 100, // 货架进深 = 托盘进深 + 100（前后各 50 余量）
    wallSideMargin: 100,     // 库区两侧墙边余量
    lengthEndMargin: 100,    // 库区长度方向端部余量（单侧）
    baseBeamTop: 150,        // 底层横梁顶面标高
    levelClearance: 350,     // 层间节距增量 = 200 提升净空 + 150 横梁高度余量（P_y = 货高 + 350）
    topReserve: 250,         // 顶层托盘顶面 → 立柱顶端
    ceilingMargin: 300,      // 立柱顶 → 库区净高（喷淋、吊装、安装余量）
    uprightAlongRow: 90,     // 沿排方向立柱宽度（用于组距计算）
    braceTierHeight: 1500,   // 每道框架斜撑覆盖的高度
    maxLevels: 8,
    maxBlocks: 16,
    maxBaysPerRow: 200,
    palletsPerBayOptions: [1, 2]
  },

  handling: {
    reach: { key: 'reach', name: '前移式叉车', aisleWidth: 3200 },
    counterbalance: { key: 'counterbalance', name: '平衡重叉车', aisleWidth: 4000 },
    stacker: { key: 'stacker', name: '步行堆高机', aisleWidth: 2400 },
    manual: { key: 'manual', name: '手动搬运车', aisleWidth: 2000 }
  },

  /** 横梁截面库：冷弯 C 型梁（h×b×t，mm） */
  sections: {
    beams: [
      { id: 'C100x50x2.0', label: 'C100×50×2.0', h: 100, b: 50, t: 2.0 },
      { id: 'C120x50x2.5', label: 'C120×50×2.5', h: 120, b: 50, t: 2.5 },
      { id: 'C140x60x2.5', label: 'C140×60×2.5', h: 140, b: 60, t: 2.5 },
      { id: 'C140x60x3.0', label: 'C140×60×3.0', h: 140, b: 60, t: 3.0 },
      { id: 'C160x65x3.0', label: 'C160×65×3.0', h: 160, b: 65, t: 3.0 },
      { id: 'C180x70x3.5', label: 'C180×70×3.5', h: 180, b: 70, t: 3.5 }
    ],
    /** 立柱截面库：矩形冷弯空心截面（h×b×t，mm，取弱轴惯性矩） */
    uprights: [
      { id: 'U70x50x2.0', label: 'U70×50×2.0', h: 70, b: 50, t: 2.0 },
      { id: 'U90x70x2.0', label: 'U90×70×2.0', h: 90, b: 70, t: 2.0 },
      { id: 'U90x70x2.5', label: 'U90×70×2.5', h: 90, b: 70, t: 2.5 },
      { id: 'U100x70x2.5', label: 'U100×70×2.5', h: 100, b: 70, t: 2.5 },
      { id: 'U120x80x3.0', label: 'U120×80×3.0', h: 120, b: 80, t: 3.0 }
    ]
  },

  steel: {
    E: 206000,          // 弹性模量 MPa
    density: 7850,      // kg/m³
    fy: 235,            // Q235 屈服强度 MPa
    f: 205,             // 抗弯/稳定设计强度 MPa（Q235，偏安全取值）
    shearAllow: 120,    // 抗剪允许应力 MPa
    phiCurve: 'b'       // GB 50017 b 类截面稳定曲线
  },

  loads: {
    gravity: 9.81,            // m/s²
    dynamicFactor: 1.25,      // 托盘载荷动力/不均匀系数
    deadFactor: 1.2,          // 自重分项系数
    beamSelfWeightFactor: 0.05 // 横梁自重对柱轴力的折算系数
  },

  limits: {
    beamDeflectionRatio: 200, // 横梁挠度限值 L/200
    uprightSlendernessMax: 150,
    heightDepthRatioLimit: 6.0, // 整架高宽比限值，超出需顶部拉结
    verticalityLimit: 'H/1000（施工验收项，本系统不校核）'
  },

  prices: {
    currency: 'CNY',
    uprightPerKg: 9.8,
    beamPerKg: 9.2,
    bracePerKg: 9.5,
    braceAngleSteelPerM: 2.42, // L40×4 角钢 kg/m
    anchorBoltPerSet: 6.0,
    anchorsPerUpright: 2,
    safetyPinUnit: 2.0,
    safetyPinsPerBeam: 2,
    protectorUnit: 260.0,
    protectorsPerBlock: 4,
    topTieUnit: 180.0,
    topTiesPerRow: 2
  },

  preferences: {
    balanced: { key: 'balanced', name: '均衡推荐', safetyWeight: 0.9, utilSoftCap: 0.92 },
    cost: { key: 'cost', name: '成本优先', safetyWeight: 0.0, utilSoftCap: 1.0 },
    safety: { key: 'safety', name: '安全冗余', safetyWeight: 3.5, utilSoftCap: 0.8 }
  },

  inputLimits: {
    warehouse: { length: [5000, 300000], depth: [5000, 200000], clearHeight: [3000, 30000] },
    pallet: {
      length: [600, 2000], width: [600, 2000], height: [300, 3000], weight: [50, 5000]
    },
    targetPositions: [1, 50000],
    aisleWidth: [1500, 8000]
  }
};

/** 规则清单（用于系统「规则库」展示与评审可追溯引用） */
export const RULE_CATALOG = [
  { id: 'R-01', name: '货架进深', expr: 'D_rack = 托盘进深 + 100 mm' },
  { id: 'R-02', name: '横梁长度', expr: 'L_beam = n × 托盘长 + (n+1) × 100 mm' },
  { id: 'R-03', name: '层间节距', expr: 'P_y = 货物高度 + 350 mm（200 提升净空 + 150 横梁高度余量）；z_i = 150 + (i-1)P_y' },
  { id: 'R-04', name: '顶层立柱余量', expr: 'H_rack = z_N + 货物高度 + 250 mm；H_rack + 300 ≤ 净高' },
  { id: 'R-05', name: '每排组数', expr: 'm = ⌊(L - 2×100 - 90) / (L_beam + 90)⌋' },
  { id: 'R-06', name: '布局宽度', expr: 'W_used = k×2×D_rack + (k+1)×A + 2×100 ≤ 库区进深' },
  { id: 'R-07', name: '通道宽度', expr: '按搬运设备取值：前移式 3200 / 平衡重 4000 / 堆高机 2400 / 手动 2000 mm' },
  { id: 'R-08', name: '库位容量', expr: 'N_pos = k × 2排 × m组 × N层 × n托/组' },
  { id: 'R-09', name: '横梁抗弯', expr: 'σ = M/W ≤ 205 MPa，M = wL²/8，荷载含 1.25 动力系数' },
  { id: 'R-10', name: '横梁挠度', expr: 'δ = 5w_kL⁴/(384EI) ≤ L/200（采用标准值）' },
  { id: 'R-11', name: '横梁抗剪', expr: 'τ = V/(h_w·t) ≤ 120 MPa' },
  { id: 'R-12', name: '立柱稳定', expr: 'N/(φ·A) ≤ 205 MPa，φ 按 GB 50017 b 类截面；λ = P_y/i ≤ 150' },
  { id: 'R-13', name: '整架高宽比', expr: 'H_rack / D_rack ≤ 6.0，超出则须设顶部拉结（自动计入 BOM 并提示）' },
  { id: 'R-14', name: '连接与锚固', expr: '每立柱 2 套地脚螺栓；每根横梁 2 个安全销；每区块 4 个防撞护栏' },
  { id: 'R-15', name: '造价估算', expr: '按分项重量×加工单价 + 附件计件单价汇总' },
  { id: 'R-16', name: '适用范围（明确不做）', expr: '不含抗震验算、疲劳验算、叉车碰撞动力分析、消防喷淋布置' }
];
