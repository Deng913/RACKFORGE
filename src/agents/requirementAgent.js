/**
 * 多智能体 · 需求解析智能体（P-REQ）
 * 职责：把表单/自然语言需求解析为受约束的结构化参数，并做边界校验。
 * 纯规则解析，确定性、可复现；无法识别的字段回落默认值并在 notes 中说明。
 */
import { DEFAULT_INPUT, validateInput, deriveGeometry } from '../core/layout.js';

export const SCENARIOS = [
  {
    key: 'ecommerce',
    name: '电商常温仓',
    tag: '1200 托 · 前移式叉车',
    input: {
      sceneName: '电商常温仓 · 托盘存储区',
      warehouse: { length: 60000, depth: 40000, clearHeight: 9000 },
      pallet: { length: 1200, width: 1000, height: 1500, weight: 1000 },
      palletsPerBay: 2,
      handling: 'reach',
      aisleWidth: 3200,
      targetPositions: 1200,
      maxLevels: 6,
      preference: 'balanced'
    }
  },
  {
    key: 'manufacturing',
    name: '制造业原料库',
    tag: '1500 托 · 平衡重叉车',
    input: {
      sceneName: '汽车零部件原料库',
      warehouse: { length: 80000, depth: 36000, clearHeight: 10000 },
      pallet: { length: 1200, width: 1000, height: 1200, weight: 1200 },
      palletsPerBay: 2,
      handling: 'counterbalance',
      aisleWidth: 4000,
      targetPositions: 1500,
      maxLevels: 6,
      preference: 'balanced'
    }
  },
  {
    key: 'coldchain',
    name: '冷链周转仓',
    tag: '700 托 · 前移式叉车',
    input: {
      sceneName: '冷链食品周转库',
      warehouse: { length: 45000, depth: 30000, clearHeight: 8000 },
      pallet: { length: 1200, width: 800, height: 1400, weight: 800 },
      palletsPerBay: 2,
      handling: 'reach',
      aisleWidth: 3200,
      targetPositions: 700,
      maxLevels: 5,
      preference: 'balanced'
    }
  },
  {
    key: 'micro',
    name: '门店后仓小库',
    tag: '80 托 · 堆高机',
    input: {
      sceneName: '连锁门店后仓',
      warehouse: { length: 18000, depth: 12000, clearHeight: 5000 },
      pallet: { length: 1000, width: 800, height: 1200, weight: 500 },
      palletsPerBay: 2,
      handling: 'stacker',
      aisleWidth: 2400,
      targetPositions: 80,
      maxLevels: 4,
      preference: 'cost'
    }
  }
];

const toMm = (v, unit) => {
  const n = Number(v);
  if (!Number.isFinite(n)) return null;
  return unit === 'm' || unit === '米' ? Math.round(n * 1000) : Math.round(n);
};
const toKg = (v, unit) => {
  const n = Number(v);
  if (!Number.isFinite(n)) return null;
  return unit === '吨' || unit === 't' || unit === 'T' ? Math.round(n * 1000) : Math.round(n);
};

/**
 * 自然语言 → 结构化需求补丁
 * 支持示例：「长60米 宽40米 高9米，存1200托1200×1000×1500的托盘，单托1吨，用前移式叉车，成本优先」
 */
export function parseRequirementText(text) {
  const patch = { warehouse: {}, pallet: {} };
  const parsed = [];
  const notes = [];
  const t = String(text || '').replace(/，/g, '，').replace(/\s+/g, ' ');

  // 1) 仓库三围：60m×40m×9m 或 长60米 宽40米 高9米
  const tripleM = t.match(/(\d+(?:\.\d+)?)\s*(?:m|米)\s*[×xX*乘]\s*(\d+(?:\.\d+)?)\s*(?:m|米)?\s*[×xX*乘]\s*(\d+(?:\.\d+)?)\s*(?:m|米)?/);
  if (tripleM) {
    patch.warehouse.length = toMm(tripleM[1], 'm');
    patch.warehouse.depth = toMm(tripleM[2], 'm');
    patch.warehouse.clearHeight = toMm(tripleM[3], 'm');
    parsed.push({ field: '仓库 长×宽×高', value: `${tripleM[1]}×${tripleM[2]}×${tripleM[3]} m`, raw: tripleM[0] });
  } else {
    const labeled = [
      ['length', /(?:长(?:度)?|库(?:区)?长)\s*(?:为|是|:|：)?\s*(\d+(?:\.\d+)?)\s*(m|米)/],
      ['depth', /(?:宽(?:度)?|进深|库(?:区)?宽)\s*(?:为|是|:|：)?\s*(\d+(?:\.\d+)?)\s*(m|米)/],
      ['clearHeight', /(?:净高|高(?:度)?|层高)\s*(?:为|是|:|：)?\s*(\d+(?:\.\d+)?)\s*(m|米)/]
    ];
    for (const [key, re] of labeled) {
      const m = t.match(re);
      if (m) {
        patch.warehouse[key] = toMm(m[1], m[2]);
        parsed.push({ field: `仓库${{ length: '长度', depth: '进深', clearHeight: '净高' }[key]}`, value: `${m[1]} ${m[2]}`, raw: m[0] });
      }
    }
  }

  // 2) 托盘三围（mm 级数字，与以米为单位的仓库三围区分）
  const palletTriple = t.match(/(\d{3,4})\s*(?:mm|毫米)?\s*[×xX*]\s*(\d{3,4})(?:\s*(?:mm|毫米)?\s*[×xX*]\s*(\d{3,4}))?/);
  if (palletTriple) {
    const a = Number(palletTriple[1]);
    const b = Number(palletTriple[2]);
    if (a >= 600 && a <= 2000 && b >= 600 && b <= 2000) {
      patch.pallet.length = a;
      patch.pallet.width = b;
      parsed.push({ field: '托盘 长×宽', value: `${a}×${b} mm`, raw: palletTriple[0] });
      if (palletTriple[3]) {
        const c = Number(palletTriple[3]);
        if (c >= 300 && c <= 3000) {
          patch.pallet.height = c;
          parsed.push({ field: '货物高度（含托盘）', value: `${c} mm`, raw: palletTriple[0] });
        }
      }
    }
  }
  const palletHeight = t.match(/(?:货高|货物高(?:度)?|含托盘高(?:度)?|托盘高(?:度)?)\s*(?:为|是|:)?\s*(\d+(?:\.\d+)?)\s*(mm|毫米|m|米)/);
  if (palletHeight) {
    patch.pallet.height = toMm(palletHeight[1], palletHeight[2]);
    parsed.push({ field: '货物高度（含托盘）', value: `${patch.pallet.height} mm`, raw: palletHeight[0] });
  }

  // 3) 单托重量
  const weight = t.match(/(?:单托(?:重|载重|载荷)?|每托(?:重)?|单件(?:重)?|每托盘?重?)\s*(?:为|是|:)?\s*(\d+(?:\.\d+)?)\s*(kg|公斤|千克|吨|t|T)/i);
  if (weight) {
    patch.pallet.weight = toKg(weight[1], weight[2].toLowerCase() === 't' ? 't' : weight[2]);
    parsed.push({ field: '单托重量', value: `${patch.pallet.weight} kg`, raw: weight[0] });
  } else {
    const weightAlt = t.match(/(\d+(?:\.\d+)?)\s*(吨|t|T)\s*(?:每托|\/托)/);
    if (weightAlt) {
      patch.pallet.weight = toKg(weightAlt[1], 't');
      parsed.push({ field: '单托重量', value: `${patch.pallet.weight} kg`, raw: weightAlt[0] });
    }
  }

  // 4) 目标库位数
  const target = t.match(/(\d{2,5})\s*(?:个)?\s*(?:托盘位|托位|库位|托盘位|托盘|托)(?!盘)/);
  if (target) {
    patch.targetPositions = Number(target[1]);
    parsed.push({ field: '目标库位数', value: `${patch.targetPositions} 托`, raw: target[0] });
  }

  // 5) 搬运设备
  let handling = null;
  if (/前移/.test(t)) handling = 'reach';
  else if (/堆高|堆垛/.test(t)) handling = 'stacker';
  else if (/手动|地牛|搬运车/.test(t) && !/堆高/.test(t)) handling = 'manual';
  else if (/平衡重|叉车/.test(t)) handling = 'counterbalance';
  if (handling) {
    patch.handling = handling;
    parsed.push({ field: '搬运设备', value: handling, raw: t.match(/前移式?|平衡重式?|堆高机?|手动搬运车?|叉车/)?.[0] || handling });
  }

  // 6) 通道宽度（显式指定时覆盖设备默认值）
  const aisle = t.match(/通道(?:宽度?)?\s*(?:为|是|:)?\s*(\d+(?:\.\d+)?)\s*(mm|毫米|m|米)/);
  if (aisle) {
    patch.aisleWidth = toMm(aisle[1], aisle[2]);
    parsed.push({ field: '通道宽度', value: `${patch.aisleWidth} mm`, raw: aisle[0] });
  }

  // 7) 优化偏好
  if (/安全|保守|冗余/.test(t)) {
    patch.preference = 'safety';
    parsed.push({ field: '优化偏好', value: 'safety', raw: '安全' });
  } else if (/成本|省钱|经济|便宜|低价/.test(t)) {
    patch.preference = 'cost';
    parsed.push({ field: '优化偏好', value: 'cost', raw: '成本' });
  } else if (/均衡|推荐/.test(t)) {
    patch.preference = 'balanced';
    parsed.push({ field: '优化偏好', value: 'balanced', raw: '均衡' });
  }

  if (!parsed.length) notes.push('未识别到有效字段，保留当前表单值');
  if (!Object.keys(patch.warehouse).length) delete patch.warehouse;
  if (!Object.keys(patch.pallet).length) delete patch.pallet;
  return { patch, parsed, notes };
}

export function mergeInput(base, patch) {
  return {
    ...base,
    ...patch,
    warehouse: { ...base.warehouse, ...(patch.warehouse || {}) },
    pallet: { ...base.pallet, ...(patch.pallet || {}) }
  };
}

/** 需求解析智能体主函数 */
export function analyzeRequirement(rawInput) {
  const validation = validateInput(rawInput);
  if (!validation.ok) {
    return {
      ok: false,
      errors: validation.errors,
      summary: `输入校验未通过（${validation.errors.length} 项）：${validation.errors[0]}`
    };
  }
  const input = validation.input;
  const geo = deriveGeometry(input);
  const handling = { reach: '前移式叉车', counterbalance: '平衡重叉车', stacker: '步行堆高机', manual: '手动搬运车' }[input.handling];
  return {
    ok: true,
    input,
    geo,
    summary: `库区 ${input.warehouse.length / 1000}×${input.warehouse.depth / 1000}×${input.warehouse.clearHeight / 1000} m；托盘 ${input.pallet.length}×${input.pallet.width}×${input.pallet.height} mm / ${input.pallet.weight} kg；目标 ${input.targetPositions} 托；${handling}通道 ${input.aisleWidth} mm；偏好「${input.preference}」。`
  };
}
