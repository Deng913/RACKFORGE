/**
 * RACKFORGE 自动化测试集（Node 直接运行，无需浏览器）
 * 运行：npm test  或  node tests/run_tests.mjs
 * 覆盖：几何/校核/优化/多智能体流水线/BOM/自然语言解析/失败边界/确定性
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { RULES, RULES_VERSION, RULE_CATALOG } from '../src/core/rules.js';
import { DEFAULT_INPUT, validateInput, deriveGeometry } from '../src/core/layout.js';
import { optimize } from '../src/core/optimizer.js';
import { checkBeam } from '../src/core/mechanics.js';
import { findBeam, findUpright, stabilityFactor } from '../src/core/sections.js';
import { bomToCSV } from '../src/core/bom.js';
import { runPipeline } from '../src/agents/orchestrator.js';
import { SCENARIOS, parseRequirementText, mergeInput } from '../src/agents/requirementAgent.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const results = [];
let currentId = '';
let currentName = '';

function test(id, name, fn) {
  currentId = id;
  currentName = name;
  try {
    fn();
    results.push({ id, name, pass: true });
    console.log(`PASS  ${id}  ${name}`);
  } catch (err) {
    results.push({ id, name, pass: false, error: err.message });
    console.log(`FAIL  ${id}  ${name}\n      → ${err.message}`);
  }
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}
function eq(actual, expected, label) {
  if (actual !== expected) throw new Error(`${label}: 期望 ${JSON.stringify(expected)}，实际 ${JSON.stringify(actual)}`);
}
function approx(actual, expected, tol, label) {
  if (!(Math.abs(actual - expected) <= tol)) throw new Error(`${label}: 期望 ${expected} ± ${tol}，实际 ${actual}`);
}
const clone = (o) => JSON.parse(JSON.stringify(o));

/* -------------------- 几何与规则 -------------------- */

test('T-01', '默认输入校验通过，几何常量符合规则库', () => {
  const v = validateInput(DEFAULT_INPUT);
  assert(v.ok, '默认输入应通过校验');
  const g = deriveGeometry(v.input);
  eq(g.beamLength, 2700, '横梁长度');
  eq(g.rackDepth, 1100, '货架进深');
  eq(g.bayPitch, 2790, '组距');
  eq(g.levelPitch, 1850, '层间节距');
  eq(g.baysPerRow, 21, '每排组数');
  eq(g.maxLevels, 4, '最大层数');
  eq(g.maxBlocks, 6, '最大双排区块数');
  eq(g.aisleWidth, 3200, '前移式叉车通道');
});

test('T-02', '每跨 1 托时横梁长度 = 1×L + 2×100，进深 = 托盘宽 + 100', () => {
  const input = {
    ...clone(DEFAULT_INPUT),
    warehouse: { length: 30000, depth: 20000, clearHeight: 6000 },
    pallet: { length: 1000, width: 800, height: 1200, weight: 500 },
    palletsPerBay: 1
  };
  const v = validateInput(input);
  assert(v.ok, v.errors.join('; '));
  const g = deriveGeometry(v.input);
  eq(g.beamLength, 1200, '横梁长度');
  eq(g.rackDepth, 900, '货架进深');
  const up = findUpright('U70x50x2.0');
  approx(up.A, 464, 0.5, 'U70 截面面积');
  approx(up.i, 20.44, 0.02, 'U70 回转半径');
});

/* -------------------- 结构校核 -------------------- */

test('T-03', '默认荷载下 C140×60×2.5 横梁抗弯/挠度/抗剪均通过', () => {
  const v = validateInput(DEFAULT_INPUT);
  const g = deriveGeometry(v.input);
  const r = checkBeam(findBeam('C140x60x2.5'), g, v.input);
  approx(r.sigma, 145.6, 0.3, '抗弯应力 MPa');
  approx(r.delta, 6.13, 0.03, '挠度 mm');
  approx(r.tau, 18.2, 0.2, '剪应力 MPa');
  approx(r.utilBend, 0.71, 0.01, '抗弯利用率');
  assert(r.ok, '应通过');
});

test('T-04', '薄弱截面 C100×50×2.0 在默认荷载下被校核拦截', () => {
  const v = validateInput(DEFAULT_INPUT);
  const g = deriveGeometry(v.input);
  const r = checkBeam(findBeam('C100x50x2.0'), g, v.input);
  assert(r.sigma > RULES.steel.f, `应力 ${r.sigma.toFixed(1)} 应大于设计强度 ${RULES.steel.f}`);
  assert(r.ok === false, '应判定不通过');
  approx(r.sigma, 319.9, 0.5, '抗弯应力 MPa');
});

test('T-05', 'GB 50017 b 类截面稳定系数随长细比增大而降低', () => {
  const p1 = stabilityFactor(56);
  const p2 = stabilityFactor(65);
  approx(p1, 0.828, 0.003, 'φ(56)');
  approx(p2, 0.780, 0.003, 'φ(65)');
  assert(p1 > p2, 'φ 应单调下降');
  const low = stabilityFactor(10);
  assert(low <= 1 && low > 0.95, '小长细比 φ 接近 1');
});

/* -------------------- 流水线与方案 -------------------- */

const baseRun = runPipeline(DEFAULT_INPUT);

test('T-06', '默认流水线成功，产出 3 个方案且决策链完整', () => {
  assert(baseRun.ok, baseRun.reason || '应成功');
  eq(baseRun.schemes.length, 3, '候选方案数');
  eq(baseRun.traceId, 'RF-b3d7cb10', '默认方案溯源编号');
  eq(baseRun.trace.map((t) => t.code).join('>'), 'REQ>LAYOUT>CHECK>OPT>REVIEW', '决策链顺序');
  assert(baseRun.trace.every((t) => t.status === 'done'), '全部智能体应完成');
  eq(baseRun.rulesVersion, RULES_VERSION, '规则库版本');
});

test('T-07', '推荐方案容量公式自洽且不低于目标', () => {
  const s = baseRun.schemes[0];
  const l = s.layout;
  eq(l.positions, l.blocks * 2 * l.baysPerRow * l.levels * baseRun.requirement.palletsPerBay, '库位容量公式');
  eq(l.positions, 1260, '推荐方案库位数');
  assert(l.positions >= baseRun.requirement.targetPositions, '应满足目标');
  eq(s.tag, 'recommended', '首选方案标记');
});

test('T-08', '推荐方案几何不超出库区边界', () => {
  const s = baseRun.schemes[0];
  const l = s.layout;
  const input = baseRun.requirement;
  assert(l.usedLength <= input.warehouse.length, '沿长占用超界');
  assert(l.usedDepth <= input.warehouse.depth, '沿深占用超界');
  assert(l.rackHeight + RULES.geometry.ceilingMargin <= input.warehouse.clearHeight, '净高不足');
  approx(l.rackHeight, 5600, 1, '货架总高 mm');
  assert(l.usedLength > 0.95 * input.warehouse.length, '沿长应充分利用');
});

test('T-09', 'BOM 数量、重量、造价与几何一致', () => {
  const s = baseRun.schemes[0];
  const l = s.layout;
  const bom = s.bom;
  const byKey = Object.fromEntries(bom.items.map((i) => [i.key, i]));
  eq(byKey.beam.qty, l.rows * l.baysPerRow * 2 * l.levels, '横梁数量');
  eq(byKey.upright.qty, l.rows * (l.baysPerRow + 1) * 2, '立柱数量');
  eq(byKey.brace.qty, l.totalFrames * l.braceTiers, '斜撑数量');
  eq(byKey.anchor.qty, l.uprights * 2, '地脚螺栓数量');
  eq(byKey.safetyPin.qty, l.beams * 2, '安全销数量');
  const sumW = bom.items.reduce((a, b) => a + b.totalWeight, 0);
  const sumC = bom.items.reduce((a, b) => a + b.cost, 0);
  approx(bom.totalWeight, sumW, 1e-6, '总重汇总');
  approx(bom.totalCost, sumC, 1e-6, '总价汇总');
  approx(bom.costPerPosition, bom.totalCost / l.positions, 1e-6, '单托位造价');
  assert(bom.totalWeight > 30000 && bom.totalWeight < 40000, `用钢量应处于合理区间，实际 ${bom.totalWeight}`);
});

test('T-10', '优化偏好影响截面选择：成本优先降低造价但利用率升高', () => {
  const cost = runPipeline({ ...clone(DEFAULT_INPUT), preference: 'cost' });
  assert(cost.ok, cost.reason);
  const sb = baseRun.schemes[0];
  const sc = cost.schemes[0];
  eq(sc.beam.label, 'C120×50×2.5', '成本优先横梁');
  assert(sc.bom.totalCost < sb.bom.totalCost, '成本优先方案应更便宜');
  assert(sc.maxUtil > sb.maxUtil, '成本优先方案利用率应更高');
  approx(sc.maxUtil, 0.991, 0.01, '成本优先利用率');
  assert(sc.bom.totalCost < 330000 && sb.bom.totalCost > 350000, '价格区间');
  assert(cost.traceId !== baseRun.traceId, '不同偏好的溯源编号应不同');
});

test('T-11', '安全冗余偏好提升安全裕度（重载原料库场景）', () => {
  const mfg = SCENARIOS.find((s) => s.key === 'manufacturing').input;
  const balanced = runPipeline(mfg);
  const safety = runPipeline({ ...clone(mfg), preference: 'safety' });
  assert(balanced.ok && safety.ok, '两种偏好均应可行');
  eq(balanced.schemes[0].beam.label, 'C140×60×2.5', '均衡推荐横梁');
  eq(safety.schemes[0].beam.label, 'C140×60×3.0', '安全冗余横梁');
  approx(balanced.schemes[0].maxUtil, 0.852, 0.01, '均衡利用率');
  approx(safety.schemes[0].maxUtil, 0.714, 0.01, '安全利用率');
  assert(safety.schemes[0].maxUtil <= 0.8 + 1e-9, '安全方案应低于 80% 软上限');
  assert(safety.schemes[0].bom.totalCost > balanced.schemes[0].bom.totalCost, '安全方案应更贵');
});

test('T-12', '高宽比超 6.0 时自动配置顶部拉结并写入评审提示', () => {
  const cold = SCENARIOS.find((s) => s.key === 'coldchain').input;
  const r = runPipeline(cold);
  assert(r.ok, r.reason);
  const s = r.schemes[0];
  assert(s.layout.needsTopTie, '应触发顶部拉结');
  approx(s.layout.heightDepthRatio, 7.83, 0.02, '高宽比');
  assert(s.warnings.length >= 1 && s.warnings[0].includes('高宽比'), '应有高宽比提示');
  const tie = s.bom.items.find((i) => i.key === 'topTie');
  assert(!!tie, 'BOM 应含顶部拉结件');
  eq(tie.qty, s.layout.rows * RULES.prices.topTiesPerRow, '顶部拉结件数量');
  assert(r.review.warnings.length >= 1, '评审对象应包含提示项');
});

test('T-13', '相同输入重复运行完全可复现', () => {
  const a = runPipeline(clone(DEFAULT_INPUT));
  const b = runPipeline(clone(DEFAULT_INPUT));
  eq(a.traceId, b.traceId, '溯源编号');
  eq(a.schemes[0].id, b.schemes[0].id, '方案编号');
  eq(a.schemes[0].layout.positions, b.schemes[0].layout.positions, '库位数');
  eq(a.schemes[0].bom.totalCost, b.schemes[0].bom.totalCost, '造价');
  eq(a.generatedAt === b.generatedAt, false, '生成时间应不同（仅时间戳不同）');
});

test('T-14', '评审智能体独立复核通过 6 项强制规则并移交人工审批', () => {
  const rev = baseRun.review;
  eq(rev.mandatoryCount, 6, '强制规则数');
  eq(rev.passedCount, 6, '通过数');
  eq(rev.failed.length, 0, '阻断项');
  eq(rev.verdict, 'pending_human_approval', '审批状态');
  eq(rev.verdictText, '待工程师审批', '审批文案');
  assert(rev.approvalRequired === true, '必须人工审批');
  const last = baseRun.trace[baseRun.trace.length - 1];
  eq(last.code, 'REVIEW', '末位智能体');
  assert(last.data.verdict === 'pending_human_approval', '评审交接数据');
});

/* -------------------- 失败与边界 -------------------- */

test('T-15', '非法输入（负重量）被需求解析智能体拦截并终止流水线', () => {
  const bad = clone(DEFAULT_INPUT);
  bad.pallet.weight = -5;
  const r = runPipeline(bad);
  eq(r.ok, false, '应失败');
  eq(r.code, 'INVALID_INPUT', '失败码');
  assert(r.details.length >= 1 && r.details[0].includes('单托重量'), '应给出可读原因');
  eq(r.trace.length, 1, '仅记录到失败步骤');
  eq(r.trace[0].status, 'failed', '失败状态');
  eq(r.schemes.length, 0, '不得输出方案');
});

test('T-16', '目标库位超出空间极限时返回 NO_LAYOUT 并给出量化建议', () => {
  const input = { ...clone(DEFAULT_INPUT), targetPositions: 9999 };
  const r = runPipeline(input);
  eq(r.ok, false, '应失败');
  eq(r.code, 'NO_LAYOUT', '失败码');
  assert(r.reason.includes('2016'), `原因应含空间极限 2016：${r.reason}`);
  assert(r.details.some((d) => d.includes('建议')), '应给出建议');
  assert(!r.trace.some((t) => ['OPT', 'REVIEW'].includes(t.code)), '失败后不得继续执行下游智能体');
});

test('T-17', '净高不足时返回 NO_LAYOUT（不生成任何方案）', () => {
  const input = clone(DEFAULT_INPUT);
  input.warehouse.clearHeight = 3000;
  input.pallet.height = 3000;
  const r = runPipeline(input);
  eq(r.ok, false, '应失败');
  eq(r.code, 'NO_LAYOUT', '失败码');
  assert(r.reason.includes('净高'), `原因应指向净高：${r.reason}`);
});

test('T-18', '进深不足时返回 NO_LAYOUT（通道与双排区块放不下）', () => {
  const input = clone(DEFAULT_INPUT);
  input.warehouse.depth = 5000;
  input.pallet.width = 2000;
  const r = runPipeline(input);
  eq(r.ok, false, '应失败');
  eq(r.code, 'NO_LAYOUT', '失败码');
  assert(r.reason.includes('进深'), `原因应指向进深：${r.reason}`);
});

test('T-19', '每跨 1 托 + 手动搬运车场景可行且走独立分支', () => {
  const one = {
    sceneName: '单托测试',
    warehouse: { length: 30000, depth: 20000, clearHeight: 6000 },
    pallet: { length: 1200, width: 1000, height: 1200, weight: 600 },
    palletsPerBay: 1,
    handling: 'manual',
    aisleWidth: 2000,
    targetPositions: 100,
    maxLevels: 4,
    preference: 'balanced'
  };
  const r = runPipeline(one);
  assert(r.ok, r.reason || '应成功');
  eq(r.geo.beamLength, 1400, '横梁长度');
  eq(r.geo.aisleWidth, 2000, '通道宽度');
  eq(r.schemes[0].layout.positions, 114, '推荐库位数');
  eq(r.schemes[0].beam.label, 'C100×50×2.0', '推荐横梁');
});

/* -------------------- 自然语言与工具函数 -------------------- */

test('T-20', '一句话需求解析：仓库/托盘/重量/目标/设备/偏好', () => {
  const text = '长60米宽40米高9米，存1200托1200×1000×1500的托盘，单托1吨，用前移式叉车，成本优先';
  const { patch, parsed } = parseRequirementText(text);
  eq(patch.warehouse.length, 60000, '仓库长');
  eq(patch.warehouse.depth, 40000, '仓库进深');
  eq(patch.warehouse.clearHeight, 9000, '仓库净高');
  eq(patch.pallet.length, 1200, '托盘长');
  eq(patch.pallet.width, 1000, '托盘宽');
  eq(patch.pallet.height, 1500, '含货高');
  eq(patch.pallet.weight, 1000, '单托重量（吨→kg）');
  eq(patch.targetPositions, 1200, '目标库位');
  eq(patch.handling, 'reach', '搬运设备');
  eq(patch.preference, 'cost', '优化偏好');
  assert(parsed.length >= 8, `应识别至少 8 项，实际 ${parsed.length}`);
  const { patch: p2 } = parseRequirementText('仓库长50米宽30米高8米，600托，平衡重叉车，安全');
  eq(p2.handling, 'counterbalance', '平衡重叉车');
  eq(p2.preference, 'safety', '安全偏好');
  const { parsed: p3 } = parseRequirementText('今天天气不错');
  eq(p3.length, 0, '无参数文本不应误识别');
});

test('T-21', 'mergeInput 只覆盖被解析字段，未识别字段保持原值', () => {
  const base = clone(DEFAULT_INPUT);
  const merged = mergeInput(base, { warehouse: { length: 50000 } });
  eq(merged.warehouse.length, 50000, '覆盖字段');
  eq(merged.warehouse.depth, 40000, '保留进深');
  eq(merged.pallet.weight, 1000, '保留托盘重量');
  eq(base.warehouse.length, 60000, '不得修改原对象');
});

test('T-22', 'BOM CSV 含 UTF-8 BOM、表头、明细与合计行', () => {
  const bom = baseRun.schemes[0].bom;
  const csv = bomToCSV(bom);
  assert(csv.charCodeAt(0) === 0xfeff, '应以 UTF-8 BOM 开头');
  const lines = csv.split('\r\n');
  eq(lines.length, bom.items.length + 2, 'CSV 行数 = 表头 + 明细 + 合计');
  assert(lines[0].includes('序号') && lines[0].includes('合价(元)'), '表头字段');
  assert(lines[lines.length - 1].includes('合计'), '合计行');
  assert(csv.includes('立柱') && csv.includes('横梁'), '应包含主要构件');
});

test('T-23', '候选方案去重、均满足容量目标且不超过偏好利用率软上限', () => {
  const ids = baseRun.schemes.map((s) => s.id);
  eq(new Set(ids).size, ids.length, '方案不得重复');
  for (const s of baseRun.schemes) {
    assert(s.layout.positions >= baseRun.requirement.targetPositions, `${s.id} 未达目标`);
    assert(s.maxUtil <= baseRun.preference.utilSoftCap + 1e-9, `${s.id} 利用率 ${s.maxUtil} 超过软上限`);
  }
  eq(baseRun.schemes[0].tag, 'recommended', '推荐方案应排第一');
});

test('T-24', '规则库版本与规则目录自洽，检查项均能映射到规则编号', () => {
  eq(RULES_VERSION, RULES.version, '版本号一致');
  eq(RULE_CATALOG.length, 16, '规则条数');
  eq(new Set(RULE_CATALOG.map((r) => r.id)).size, 16, '规则编号唯一');
  const catIds = new Set(RULE_CATALOG.map((r) => r.id));
  for (const c of baseRun.schemes[0].checks) {
    assert(catIds.has(c.rule), `校核项 ${c.id} 引用了不存在的规则 ${c.rule}`);
  }
  assert(baseRun.review.ruleCatalog.length === 16, '评审对象应携带规则目录');
});

/* -------------------- 汇总 -------------------- */

const failed = results.filter((r) => !r.pass);
const summary = {
  runAt: new Date().toISOString(),
  node: process.version,
  rulesVersion: RULES_VERSION,
  total: results.length,
  passed: results.length - failed.length,
  failed: failed.length,
  results
};
fs.mkdirSync(path.join(root, 'docs', 'evidence'), { recursive: true });
fs.writeFileSync(path.join(root, 'docs', 'evidence', 'test-result.json'), JSON.stringify(summary, null, 2));

console.log(`\n=== TEST SUMMARY: ${summary.passed}/${summary.total} passed, ${summary.failed} failed ===`);
if (failed.length) {
  failed.forEach((f) => console.log(`  - ${f.id} ${f.name}: ${f.error}`));
  process.exit(1);
}
