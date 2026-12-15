/**
 * P1 设计内核 · 几何与布局
 * 输入：归一化需求对象；输出：可布置的货架几何参数与布局。
 * 所有约束来自 rules.js，禁止在界面层重算几何。
 */
import { RULES } from './rules.js';

export const DEFAULT_INPUT = {
  sceneName: '电商常温仓 · 托盘存储区',
  warehouse: { length: 60000, depth: 40000, clearHeight: 9000 },
  pallet: { length: 1200, width: 1000, height: 1500, weight: 1000 },
  palletsPerBay: 2,
  handling: 'reach',
  aisleWidth: 3200,
  targetPositions: 1200,
  maxLevels: 6,
  preference: 'balanced'
};

const num = (v) => (typeof v === 'number' ? v : Number(v));
const inRange = (v, [lo, hi]) => Number.isFinite(v) && v >= lo && v <= hi;

/** 输入校验与归一化：越界必须报错，不做静默截断 */
export function validateInput(raw) {
  const errors = [];
  const src = raw || {};
  const L = RULES.inputLimits;
  const input = {
    sceneName: typeof src.sceneName === 'string' && src.sceneName.trim() ? src.sceneName.trim().slice(0, 40) : DEFAULT_INPUT.sceneName,
    warehouse: {
      length: num(src.warehouse?.length),
      depth: num(src.warehouse?.depth),
      clearHeight: num(src.warehouse?.clearHeight)
    },
    pallet: {
      length: num(src.pallet?.length),
      width: num(src.pallet?.width),
      height: num(src.pallet?.height),
      weight: num(src.pallet?.weight)
    },
    palletsPerBay: num(src.palletsPerBay ?? 2),
    handling: src.handling || 'reach',
    aisleWidth: src.aisleWidth === '' || src.aisleWidth == null ? undefined : num(src.aisleWidth),
    targetPositions: num(src.targetPositions),
    maxLevels: num(src.maxLevels ?? 6),
    preference: src.preference || 'balanced'
  };

  for (const key of ['length', 'depth', 'clearHeight']) {
    const v = input.warehouse[key];
    if (!inRange(v, L.warehouse[key])) {
      errors.push(`仓库${key === 'length' ? '长度' : key === 'depth' ? '进深' : '净高'}需在 ${L.warehouse[key][0]}–${L.warehouse[key][1]} mm 之间，当前为 ${v}`);
    }
  }
  for (const key of ['length', 'width', 'height', 'weight']) {
    const v = input.pallet[key];
    if (!inRange(v, L.pallet[key])) {
      errors.push(`托盘${key === 'length' ? '长度' : key === 'width' ? '宽度' : key === 'height' ? '含货高度' : '单托重量'}需在 ${L.pallet[key][0]}–${L.pallet[key][1]}${key === 'weight' ? ' kg' : ' mm'} 之间，当前为 ${v}`);
    }
  }
  if (!inRange(input.targetPositions, L.targetPositions)) {
    errors.push(`目标库位数需在 ${L.targetPositions[0]}–${L.targetPositions[1]} 之间，当前为 ${input.targetPositions}`);
  }
  if (![1, 2].includes(input.palletsPerBay)) {
    errors.push('每跨托盘数仅支持 1 或 2');
  }
  if (!RULES.handling[input.handling]) {
    errors.push(`不支持的搬运设备类型：${input.handling}`);
  }
  if (input.aisleWidth !== undefined && !inRange(input.aisleWidth, L.aisleWidth)) {
    errors.push(`通道宽度需在 ${L.aisleWidth[0]}–${L.aisleWidth[1]} mm 之间，当前为 ${input.aisleWidth}`);
  }
  if (!Number.isFinite(input.maxLevels) || input.maxLevels < 1 || input.maxLevels > RULES.geometry.maxLevels) {
    errors.push(`最大层数需在 1–${RULES.geometry.maxLevels} 之间，当前为 ${input.maxLevels}`);
  }
  if (!RULES.preferences[input.preference]) {
    errors.push(`不支持的优化偏好：${input.preference}`);
  }
  if (input.aisleWidth === undefined && RULES.handling[input.handling]) {
    input.aisleWidth = RULES.handling[input.handling].aisleWidth;
  }
  return { ok: errors.length === 0, errors, input };
}

/** 由需求推导几何常量与可布置上限 */
export function deriveGeometry(input) {
  const g = RULES.geometry;
  const beamLength = input.palletsPerBay * input.pallet.length + (input.palletsPerBay + 1) * g.palletGap;
  const rackDepth = input.pallet.width + g.rackDepthClearance;
  const bayPitch = beamLength + g.uprightAlongRow;
  const levelPitch = input.pallet.height + g.levelClearance;
  const usableLength = input.warehouse.length - 2 * g.lengthEndMargin;
  const baysByLength = usableLength < beamLength
    ? 0
    : Math.floor((usableLength - g.uprightAlongRow) / (beamLength + g.uprightAlongRow));
  const baysPerRow = Math.max(0, Math.min(RULES.geometry.maxBaysPerRow, baysByLength));
  const usableHeight = input.warehouse.clearHeight - g.ceilingMargin;
  const levelsByHeight = Math.floor(
    (usableHeight - g.topReserve - input.pallet.height - g.baseBeamTop) / levelPitch
  ) + 1;
  const maxLevels = Math.max(0, Math.min(levelsByHeight, RULES.geometry.maxLevels, input.maxLevels));
  const usableDepth = input.warehouse.depth - 2 * g.wallSideMargin;
  const blocksByDepth = Math.floor((usableDepth - input.aisleWidth) / (2 * rackDepth + input.aisleWidth));
  const maxBlocks = Math.max(0, Math.min(RULES.geometry.maxBlocks, blocksByDepth));
  const levelHeights = Array.from({ length: Math.max(0, maxLevels) }, (_, i) => g.baseBeamTop + i * levelPitch);
  const handling = RULES.handling[input.handling];

  return {
    beamLength,
    rackDepth,
    bayPitch,
    levelPitch,
    uprightAlongRow: g.uprightAlongRow,
    baysPerRow,
    maxLevels,
    maxBlocks,
    aisleWidth: input.aisleWidth,
    aisleName: handling.name,
    palletsPerBay: input.palletsPerBay,
    levelHeights,
    usableLength,
    usableHeight,
    usableDepth
  };
}

/** 按区块数 blocks 与层数 levels 生成具体布局 */
export function buildLayout(input, geo, blocks, levels) {
  const g = RULES.geometry;
  const rows = blocks * 2;
  const framesPerRow = geo.baysPerRow + 1;
  const totalFrames = rows * framesPerRow;
  const uprights = totalFrames * 2;
  const beams = rows * geo.baysPerRow * 2 * levels;
  const positions = rows * geo.baysPerRow * levels * input.palletsPerBay;
  const zTopBeam = g.baseBeamTop + (levels - 1) * geo.levelPitch;
  const rackHeight = zTopBeam + input.pallet.height + g.topReserve;
  const usedLength = geo.baysPerRow * geo.beamLength + framesPerRow * geo.uprightAlongRow;
  const usedDepth = blocks * 2 * geo.rackDepth + (blocks + 1) * geo.aisleWidth + 2 * g.wallSideMargin;
  const heightDepthRatio = rackHeight / geo.rackDepth;
  const needsTopTie = heightDepthRatio > RULES.limits.heightDepthRatioLimit + 1e-9;
  const braceTiers = Math.max(2, Math.ceil((rackHeight - g.baseBeamTop) / g.braceTierHeight));
  const bayPositions = geo.baysPerRow * levels * input.palletsPerBay;

  return {
    key: `B${blocks}-L${levels}`,
    blocks,
    rows,
    baysPerRow: geo.baysPerRow,
    levels,
    framesPerRow,
    totalFrames,
    uprights,
    beams,
    positions,
    zTopBeam,
    minLevelHeight: g.baseBeamTop,
    rackHeight,
    usedLength,
    usedDepth,
    heightDepthRatio,
    needsTopTie,
    braceTiers,
    bayPositions,
    // 三维渲染所需的摆放参数（单位 mm，后续在渲染层统一缩放）
    spacing: {
      rowDepth: geo.rackDepth,
      aisleWidth: geo.aisleWidth,
      blockWidth: 2 * geo.rackDepth,
      wallMargin: g.wallSideMargin,
      endMargin: g.lengthEndMargin,
      bayPitch: geo.bayPitch,
      beamLength: geo.beamLength,
      levelPitch: geo.levelPitch
    }
  };
}
