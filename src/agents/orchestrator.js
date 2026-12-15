/**
 * 多智能体 · 编排器（Orchestrator）
 * 流水线：需求解析 → 布局生成 → 结构校核 → 优化择优 → 合规评审 →（人工审批门禁）
 * 每个智能体通过结构化文件/对象交接，不依赖聊天记录；全过程写入可追溯决策日志。
 */
import { RULES_VERSION, RULE_CATALOG } from '../core/rules.js';
import { validateInput, deriveGeometry } from '../core/layout.js';
import { optimize } from '../core/optimizer.js';

export const AGENT_CARDS = [
  { code: 'REQ', name: '需求解析智能体', owner: 'P0', stage: '契约期', duty: '把表单/自然语言需求解析为受约束的结构化参数并做边界校验' },
  { code: 'LAYOUT', name: '布局生成智能体', owner: 'P1', stage: '垂直切片', duty: '按规则库枚举满足容量目标的（区块×层数）几何布局' },
  { code: 'CHECK', name: '结构校核智能体', owner: 'P1', stage: '并行开发', duty: '对每个布局×截面组合执行抗弯/挠度/抗剪/稳定/长细比校核' },
  { code: 'OPT', name: '优化决策智能体', owner: 'P1', stage: '并行开发', duty: '按优化偏好对可行方案评分排序，生成推荐/最低成本/最高安全裕度方案' },
  { code: 'REVIEW', name: '合规评审智能体', owner: 'P4', stage: '里程碑', duty: '独立复核强制规则与提示项，输出评审意见并移交人工审批门禁' }
];

/** FNV-1a 32 位哈希，用于生成可复现的溯源编号 */
export function fnv1a(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

export function buildTraceId(input, scheme, rulesVersion = RULES_VERSION) {
  const canonical = JSON.stringify({
    w: input.warehouse,
    p: input.pallet,
    ppb: input.palletsPerBay,
    h: input.handling,
    aisle: input.aisleWidth,
    target: input.targetPositions,
    maxLevels: input.maxLevels,
    pref: input.preference,
    scheme: scheme ? scheme.id : null,
    rules: rulesVersion
  });
  return `RF-${fnv1a(canonical)}`;
}

const AGENT_DEF = Object.fromEntries(AGENT_CARDS.map((a) => [a.code, a]));

function entry(code, status, title, summary, data = {}) {
  const card = AGENT_DEF[code];
  return {
    seq: 0,
    code,
    agentName: card.name,
    owner: card.owner,
    stage: card.stage,
    status, // done | failed
    title,
    summary,
    data
  };
}

function makeResultFailure({ trace, code, reason, details = [], requirement = null, geo = null }) {
  return {
    ok: false,
    traceId: null,
    rulesVersion: RULES_VERSION,
    generatedAt: new Date().toISOString(),
    code,
    reason,
    details,
    requirement,
    geo,
    schemes: [],
    summary: null,
    review: null,
    trace: trace.map((t, i) => ({ ...t, seq: i + 1 }))
  };
}

/**
 * 运行多智能体设计流水线
 * @param rawInput 原始需求
 * @returns 结果对象（成功含 schemes[0..2]、review、trace；失败含 reason/details/trace）
 */
export function runPipeline(rawInput) {
  const trace = [];

  // ① 需求解析智能体
  const validation = validateInput(rawInput);
  if (!validation.ok) {
    trace.push(entry('REQ', 'failed', '需求解析与边界校验', `输入校验未通过（${validation.errors.length} 项）：${validation.errors[0]}`, { errors: validation.errors }));
    return makeResultFailure({ trace, code: 'INVALID_INPUT', reason: '输入参数未通过校验', details: validation.errors });
  }
  const input = validation.input;
  const geo = deriveGeometry(input);
  const handling = RULES_HANDLING_NAME(input.handling);
  trace.push(entry(
    'REQ',
    'done',
    '需求解析与边界校验',
    `库区 ${input.warehouse.length / 1000}×${input.warehouse.depth / 1000}×${input.warehouse.clearHeight / 1000} m；托盘 ${input.pallet.length}×${input.pallet.width}×${input.pallet.height} mm / ${input.pallet.weight} kg；目标 ${input.targetPositions} 托；${handling}通道 ${input.aisleWidth} mm；偏好「${input.preference}」。`,
    {
      input,
      derived: {
        beamLength: geo.beamLength,
        rackDepth: geo.rackDepth,
        bayPitch: geo.bayPitch,
        levelPitch: geo.levelPitch,
        baysPerRow: geo.baysPerRow,
        maxLevels: geo.maxLevels,
        maxBlocks: geo.maxBlocks
      }
    }
  ));

  // ② 布局生成智能体（几何可行性预判）
  if (geo.baysPerRow < 1 || geo.maxLevels < 1 || geo.maxBlocks < 1) {
    const reason = geo.baysPerRow < 1
      ? `库区长度 ${input.warehouse.length} mm 放不下一组横梁（横梁长 ${geo.beamLength} mm）`
      : geo.maxLevels < 1
        ? `库区净高 ${input.warehouse.clearHeight} mm 不足以布置一层货架`
        : `库区进深 ${input.warehouse.depth} mm 在通道 ${geo.aisleWidth} mm 下放不下一个双排货架区块`;
    trace.push(entry('LAYOUT', 'failed', '布局空间可行性', reason, { geo }));
    return makeResultFailure({ trace, code: 'NO_LAYOUT', reason, details: [], requirement: input, geo });
  }
  const maxPositions = geo.maxBlocks * 2 * geo.baysPerRow * geo.maxLevels * input.palletsPerBay;
  trace.push(entry(
    'LAYOUT',
    'done',
    '布局空间枚举',
    `每排可布 ${geo.baysPerRow} 组（横梁 ${geo.beamLength} mm、组距 ${geo.bayPitch} mm），最多 ${geo.maxBlocks} 个双排区块 × ${geo.maxLevels} 层；理论极限 ${maxPositions} 托位。`,
    {
      baysPerRow: geo.baysPerRow,
      maxBlocks: geo.maxBlocks,
      maxLevels: geo.maxLevels,
      maxPositions,
      formula: `N_max = ${geo.maxBlocks} × 2 × ${geo.baysPerRow} × ${geo.maxLevels} × ${input.palletsPerBay} = ${maxPositions}`
    }
  ));

  // ③④⑤ 结构校核 / 优化 / 评审（核心内核统一执行）
  const opt = optimize(input);
  if (!opt.ok) {
    const failedAt = opt.code === 'NO_LAYOUT' ? 'LAYOUT' : opt.code === 'NO_SECTION' ? 'CHECK' : 'REQ';
    trace.push(entry(failedAt, 'failed', failedAt === 'CHECK' ? '结构校核与截面匹配' : '布局生成', opt.reason, { details: opt.details }));
    return makeResultFailure({ trace, code: opt.code, reason: opt.reason, details: opt.details, requirement: input, geo });
  }

  const recommendedIdx = opt.schemes.findIndex((s) => s.tag === 'recommended');
  // 约定：schemes 中推荐方案排第一（便于界面默认展示）
  if (recommendedIdx > 0) {
    const [rec] = opt.schemes.splice(recommendedIdx, 1);
    opt.schemes.unshift(rec);
  }
  const top = opt.schemes[0];

  trace.push(entry(
    'CHECK',
    'done',
    '结构校核与截面匹配',
    `枚举 ${opt.summary.layoutsEvaluated} 个容量达标布局，评估 ${opt.summary.combosEvaluated} 组【梁×柱】截面组合；${opt.summary.feasibleLayouts} 个布局存在满足利用率上限（≤${Math.round(opt.preference.utilSoftCap * 100)}%）的组合。`,
    {
      layoutsEvaluated: opt.summary.layoutsEvaluated,
      combosEvaluated: opt.summary.combosEvaluated,
      feasibleLayouts: opt.summary.feasibleLayouts,
      totalFeasibleSchemes: opt.summary.totalFeasibleSchemes,
      utilSoftCap: opt.preference.utilSoftCap
    }
  ));

  trace.push(entry(
    'OPT',
    'done',
    `方案择优（${opt.preference.name}）`,
    `推荐「${top.layout.blocks} 区块 × ${top.layout.baysPerRow} 组 × ${top.layout.levels} 层」+ ${top.beam.label} / ${top.upright.label}：${top.layout.positions} 托位、用钢 ${(top.bom.totalWeight / 1000).toFixed(2)} t、估算造价 ${(top.bom.totalCost / 10000).toFixed(2)} 万元、单托位 ${top.bom.costPerPosition.toFixed(0)} 元。`,
    {
      preference: opt.preference,
      schemeCount: opt.schemes.length,
      recommended: {
        id: top.id,
        blocks: top.layout.blocks,
        baysPerRow: top.layout.baysPerRow,
        levels: top.layout.levels,
        positions: top.layout.positions,
        beam: top.beam.label,
        upright: top.upright.label,
        steelWeight: top.bom.totalWeight,
        totalCost: top.bom.totalCost,
        maxUtil: top.maxUtil
      }
    }
  ));

  // 评审智能体：独立复核（只看结构化结果，不看讨论过程）
  const mandatory = top.checks.filter((c) => c.warn === undefined);
  const failedMandatory = mandatory.filter((c) => !c.ok);
  const warningItems = top.checks.filter((c) => c.warn === true);
  const warnings = [...top.warnings];
  const review = {
    verdict: 'pending_human_approval',
    verdictText: '待工程师审批',
    mandatoryCount: mandatory.length,
    passedCount: mandatory.length - failedMandatory.length,
    failed: failedMandatory.map((c) => `${c.rule} ${c.name}：${c.valueText}（${c.limitText}）`),
    warnings,
    warningItems: warningItems.map((c) => `${c.rule} ${c.name}：${c.calc}`),
    approvalRequired: true,
    approverNote: '安全相关设计方案坚持「人在回路」：智能体仅提供方案与校核依据，须由工程师在系统内审批后方可导出审批版方案书。',
    ruleCatalog: RULE_CATALOG
  };
  trace.push(entry(
    'REVIEW',
    failedMandatory.length ? 'failed' : 'done',
    '独立合规评审',
    failedMandatory.length
      ? `强制规则 ${mandatory.length - failedMandatory.length}/${mandatory.length} 通过，存在阻断项：${failedMandatory[0].name}`
      : `强制规则 ${mandatory.length}/${mandatory.length} 通过${warnings.length ? `；${warnings.length} 条提示：${warnings[0]}` : ''}；结论：待工程师审批（人在回路）。`,
    {
      verdict: review.verdict,
      mandatoryCount: review.mandatoryCount,
      passedCount: review.passedCount,
      warnings: review.warnings
    }
  ));

  const traceId = buildTraceId(input, top, RULES_VERSION);
  return {
    ok: true,
    traceId,
    rulesVersion: RULES_VERSION,
    generatedAt: new Date().toISOString(),
    requirement: input,
    geo: opt.geo,
    preference: opt.preference,
    schemes: opt.schemes,
    summary: opt.summary,
    review,
    trace: trace.map((t, i) => ({ ...t, seq: i + 1 }))
  };
}

function RULES_HANDLING_NAME(key) {
  return { reach: '前移式叉车', counterbalance: '平衡重叉车', stacker: '步行堆高机', manual: '手动搬运车' }[key] || key;
}
