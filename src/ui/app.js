/**
 * P2 交互前端 · 应用状态与界面渲染
 * 界面只负责：采集输入 → 调用智能体编排器 → 展示结构化结果。不参与任何几何/力学计算。
 */
import { RULES, RULES_VERSION, RULE_CATALOG } from '../core/rules.js';
import { DEFAULT_INPUT } from '../core/layout.js';
import { runPipeline, AGENT_CARDS } from '../agents/orchestrator.js';
import { parseRequirementText, mergeInput, SCENARIOS } from '../agents/requirementAgent.js';
import { createViewport } from './scene.js';
import {
  fmt,
  letterOf,
  buildInsight,
  buildReportMarkdown,
  buildReportHTML,
  buildTracePackage,
  downloadText
} from './report.js';
import { bomToCSV } from '../core/bom.js';

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const clone = (o) => JSON.parse(JSON.stringify(o));
const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const PIPE_LABELS = { REQ: '需求解析', LAYOUT: '布局生成', CHECK: '结构校核', OPT: '优化择优', REVIEW: '合规评审' };
const AGENT_ORDER = AGENT_CARDS.map((c) => c.code);

const state = {
  input: clone(DEFAULT_INPUT),
  result: null,
  activeIdx: 0,
  approval: null,
  tab: 'scheme',
  dirty: false,
  running: false,
  liveTrace: [],
  pipe: Array(AGENT_ORDER.length).fill('idle'),
  pick: null,
  stress: false,
  explode: 0
};

const refs = {
  form: $('#designForm'),
  leftPanel: $('#leftPanel'),
  presetGrid: $('#presetGrid'),
  nlInput: $('#nlInput'),
  nlResult: $('#nlResult'),
  nlParsedHint: $('#nlParsedHint'),
  btnParse: $('#btnParse'),
  btnReset: $('#btnReset'),
  btnRules: $('#btnRules'),
  formError: $('#formError'),
  btnRun: $('#btnRun'),
  pipeline: $('#pipeline'),
  stage: $('#stage'),
  viewportEl: $('#viewport'),
  canvas: $('#sceneCanvas'),
  vpHead: $('#vpHead'),
  vpTools: $('.vp-tools'),
  vpLegend: $('#vpLegend'),
  vpEmpty: $('#vpEmpty'),
  pickCard: $('#pickCard'),
  kpiStrip: $('#kpiStrip'),
  tabs: $('#tabs'),
  tabContent: $('#tabContent'),
  statusLeft: $('#statusLeft'),
  statusRight: $('#statusRight'),
  modalRoot: $('#modalRoot'),
  toastRoot: $('#toastRoot'),
  printRoot: $('#printRoot'),
  explodeRange: $('#explodeRange'),
  btnStress: $('#btnStress'),
  viewSeg: $('#viewSeg')
};

let viewport = null;

/* ========================= 表单读写 ========================= */

function nestedGet(obj, path) {
  return path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);
}
function setPath(obj, path, value) {
  const ks = path.split('.');
  let cur = obj;
  for (let i = 0; i < ks.length - 1; i++) {
    if (cur[ks[i]] == null || typeof cur[ks[i]] !== 'object') cur[ks[i]] = {};
    cur = cur[ks[i]];
  }
  cur[ks[ks.length - 1]] = value;
}

function readForm() {
  const out = {
    ...state.input,
    warehouse: { ...state.input.warehouse },
    pallet: { ...state.input.pallet }
  };
  $$('[data-field]', refs.form).forEach((inp) => {
    const path = inp.dataset.field;
    const scale = inp.dataset.scale ? Number(inp.dataset.scale) : 1;
    let v = inp.value;
    if (inp.type === 'number') {
      v = v === '' ? NaN : Number(v);
      if (!Number.isNaN(v)) v = v / scale;
    }
    setPath(out, path, v);
  });
  out.preference = state.input.preference;
  return out;
}

function writeForm() {
  $$('[data-field]', refs.form).forEach((inp) => {
    const path = inp.dataset.field;
    const scale = inp.dataset.scale ? Number(inp.dataset.scale) : 1;
    const v = nestedGet(state.input, path);
    if (v === undefined) return;
    if (inp.tagName === 'SELECT') inp.value = String(v);
    else if (typeof v === 'number' && Number.isFinite(v)) {
      const disp = Math.round(v * scale * 1000) / 1000;
      inp.value = String(disp);
    } else if (typeof v === 'number') {
      inp.value = '';
    } else {
      inp.value = v;
    }
  });
  syncPref();
}

function syncPref() {
  $$('#prefSeg button').forEach((b) => b.classList.toggle('active', b.dataset.pref === state.input.preference));
}

/* ========================= 预设与自然语言 ========================= */

function renderPresets() {
  refs.presetGrid.innerHTML = SCENARIOS.map(
    (sc) => `<button type="button" class="preset" data-preset="${sc.key}" title="加载并运行「${esc(sc.name)}」">
      <span class="preset-dot"></span><span class="preset-name">${esc(sc.name)}</span><span class="preset-tag">${esc(sc.tag)}</span>
    </button>`
  ).join('');
}

function applyParsedResult(parsed, notes) {
  if (!parsed.length) {
    refs.nlResult.hidden = false;
    refs.nlResult.innerHTML = `<span class="chip-note">未识别到明确参数。可试试：「长60米宽40米高9米，1200×1000×1500 托盘，单托1吨，存1200托，用前移式叉车」</span>`;
    return;
  }
  refs.nlResult.hidden = false;
  refs.nlResult.innerHTML =
    parsed.map((p) => `<span class="chip-parsed">${esc(p.field)} · <b>${esc(p.value)}</b></span>`).join('') +
    (notes.length ? `<span class="chip-note">${esc(notes.join('；'))}</span>` : '');
}

function handleParse() {
  const text = refs.nlInput.value.trim();
  if (!text) {
    toast('请先输入一句需求描述', 'warn');
    refs.nlInput.focus();
    return;
  }
  const { patch, parsed, notes } = parseRequirementText(text);
  if (parsed.length) {
    state.input = mergeInput(readForm(), patch);
    writeForm();
    applyParsedResult(parsed, notes);
    refs.nlParsedHint.textContent = `已识别 ${parsed.length} 项`;
    markDirty();
    toast(`需求解析完成：已把 ${parsed.length} 项参数填入表单`, 'ok');
  } else {
    refs.nlParsedHint.textContent = '未识别到参数';
    applyParsedResult(parsed, notes);
    toast('未识别到可用的参数，请参考示例描述', 'warn');
  }
}

/* ========================= 流水线与主要操作 ========================= */

function renderPipeline() {
  refs.pipeline.innerHTML = AGENT_ORDER.map((code, i) => {
    const st = state.pipe[i] || 'idle';
    const card = AGENT_CARDS[i];
    const glyph = st === 'done' ? '✓' : st === 'failed' ? '!' : String(i + 1);
    const link = i < AGENT_ORDER.length - 1 ? `<span class="pipe-link ${st === 'done' ? 'done' : ''}"></span>` : '';
    return `<div class="pipe-step ${st}" data-code="${code}" title="${esc(card.name)}：${esc(card.duty)}">
      <span class="pipe-dot">${st === 'running' ? '<i class="spin"></i>' : glyph}</span>
      <span class="pipe-text"><b>${PIPE_LABELS[code]}</b><small>${card.owner}</small></span>
    </div>${link}`;
  }).join('');
}

function pipeFromResult(r) {
  const arr = Array(AGENT_ORDER.length).fill('idle');
  if (!r) return arr;
  for (const t of r.trace) {
    const idx = AGENT_ORDER.indexOf(t.code);
    if (idx >= 0) arr[idx] = t.status === 'done' ? 'done' : 'failed';
  }
  return arr;
}

function markDirty() {
  state.dirty = true;
  refs.btnRun.classList.add('has-changes');
  if (!state.running) renderStatus();
}

async function executeDesign({ animate = true } = {}) {
  if (state.running) return;
  refs.formError.hidden = true;

  const raw = readForm();
  raw.preference = state.input.preference;
  const result = runPipeline(raw);

  if (!animate) {
    finalize(result);
    return;
  }

  state.running = true;
  state.result = null;
  state.approval = null;
  state.liveTrace = [];
  state.pick = null;
  state.pipe = Array(AGENT_ORDER.length).fill('idle');
  state.tab = 'log';
  state.dirty = false;
  hidePick();
  refs.stage.classList.add('is-running');
  refs.btnRun.classList.add('is-running');
  refs.btnRun.disabled = true;
  $('.btn-run-text', refs.btnRun).textContent = '智能体协同运算中…';
  refs.vpHead.hidden = true;
  refs.vpEmpty.hidden = true;
  renderPipeline();
  renderTabs();
  renderStatus();
  renderKpi();

  const trace = result.trace;
  for (let i = 0; i < trace.length; i++) {
    const t = trace[i];
    const idx = AGENT_ORDER.indexOf(t.code);
    state.pipe = Array(AGENT_ORDER.length).fill('idle');
    for (let k = 0; k < idx; k++) state.pipe[k] = 'done';
    state.pipe[idx] = 'running';
    renderPipeline();
    renderLiveLog();
    await sleep(330 + (idx === 2 ? 160 : 0));
    state.pipe[idx] = t.status === 'done' ? 'done' : 'failed';
    state.liveTrace.push(t);
    renderPipeline();
    renderLiveLog();
    if (t.status === 'failed') break;
  }
  await sleep(200);

  state.running = false;
  refs.stage.classList.remove('is-running');
  refs.btnRun.classList.remove('is-running');
  refs.btnRun.disabled = false;
  $('.btn-run-text', refs.btnRun).textContent = '启动智能设计';
  finalize(result);
}

function finalize(result) {
  state.result = result;
  state.activeIdx = 0;
  state.approval = null;
  state.pick = null;
  state.dirty = false;
  state.liveTrace = [];
  state.pipe = pipeFromResult(result);
  state.tab = result.ok ? 'scheme' : 'log';
  refs.btnRun.classList.remove('has-changes');
  hidePick();

  if (result.ok) {
    refs.formError.hidden = true;
    state.input = clone(result.requirement);
    writeForm();
    state.explode = 0;
    if (refs.explodeRange) refs.explodeRange.value = '0';
    if (viewport) viewport.setExplode(0);
    viewport.setScheme(result.schemes[0], result.requirement, result.geo, { resetCamera: true });
    refs.vpEmpty.hidden = true;
    refs.btnRun.classList.remove('has-changes');
  } else {
    refs.formError.hidden = false;
    refs.formError.innerHTML =
      `<b>未生成方案：</b>${esc(result.reason)}` +
      (result.details?.length ? `<ul>${result.details.map((d) => `<li>${esc(d)}</li>`).join('')}</ul>` : '');
    if (viewport) viewport.setEmpty();
    renderVpEmpty(result);
  }
  renderAll();
}

function switchScheme(idx) {
  if (!state.result?.ok || idx === state.activeIdx) return;
  if (state.approval) {
    state.approval = null;
    toast('切换方案后原审批自动失效，请重新审批', 'warn');
  }
  state.activeIdx = idx;
  state.pick = null;
  hidePick();
  const r = state.result;
  viewport.setScheme(r.schemes[idx], r.requirement, r.geo, { resetCamera: false });
  renderAll();
}

/* ========================= 渲染：顶部与视口 ========================= */

function renderAll() {
  renderPipeline();
  renderVpHead();
  renderKpi();
  renderTabs();
  renderStatus();
  renderLegend();
}

function renderVpHead() {
  const r = state.result;
  if (!r || !r.ok) {
    refs.vpHead.hidden = true;
    return;
  }
  refs.vpHead.hidden = false;
  const s = r.schemes[state.activeIdx];
  const l = s.layout;
  const meta = s.metrics;
  const appr = state.approval;
  refs.vpHead.innerHTML = `
    <div class="vp-eyebrow">
      <span class="scheme-badge">方案 ${letterOf(state.activeIdx)}</span>
      <span class="eyebrow-label">${esc(s.label)}</span>
      <span class="trace-mini mono">${r.traceId}</span>
    </div>
    <h2 class="vp-title">${l.blocks} 区块 × ${l.baysPerRow} 组/排 × ${l.levels} 层</h2>
    <p class="vp-sub">横梁 ${esc(s.beam.label)} · 立柱 ${esc(s.upright.label)} · 货架高 ${(l.rackHeight / 1000).toFixed(2)} m</p>
    <div class="vp-pills">
      <span class="pill ok">合规 ${r.review.passedCount}/${r.review.mandatoryCount}</span>
      <span class="pill ${appr ? 'approved' : 'warn'}">${appr ? '已审批' : '待工程师审批'}</span>
      <span class="pill">${fmt.int(l.positions)} 托位</span>
      <span class="pill">目标达成 ${fmt.pct(meta.targetRatio, 0)}</span>
    </div>`;
}

function renderKpi() {
  const r = state.result;
  if (!r || !r.ok) {
    const labels = ['库位数', '用钢量', '估算造价', '最大利用率', '排布', '空间利用'];
    refs.kpiStrip.innerHTML = labels
      .map((l) => `<div class="kpi"><span class="kpi-label">${l}</span><div class="kpi-value dim">—</div><span class="kpi-sub">等待设计运算</span></div>`)
      .join('');
    return;
  }
  const s = r.schemes[state.activeIdx];
  const l = s.layout;
  const m = s.metrics;
  const top = [...s.checks]
    .filter((c) => ['beam-bend', 'beam-defl', 'beam-shear', 'upright-stab', 'upright-slender'].includes(c.id))
    .sort((a, b) => b.util - a.util)[0];
  const items = [
    { label: '库位数', value: fmt.int(l.positions), unit: '托', sub: `目标 ${fmt.int(m.targetPositions)} · 达成 ${fmt.pct(m.targetRatio, 0)}` },
    { label: '用钢量', value: (s.bom.totalWeight / 1000).toFixed(2), unit: 't', sub: `${m.steelPerPosition.toFixed(1)} kg/托位` },
    { label: '估算造价', value: (s.bom.totalCost / 10000).toFixed(2), unit: '万元', sub: `${fmt.int(m.costPerPosition)} 元/托位` },
    { label: '最大利用率', value: fmt.pct(s.maxUtil, 0), unit: '', sub: `控制项 · ${top.name}`, accent: s.maxUtil > 0.9 },
    { label: '排布', value: `${l.blocks}×${l.baysPerRow}×${l.levels}`, unit: '', sub: `${l.blocks} 区块 · ${l.rows} 排 · ${l.levels} 层` },
    { label: '容积利用率', value: fmt.pct(m.volumeUtilization, 1), unit: '', sub: `占地 ${fmt.pct(m.floorUtilization, 1)} · 高宽比 ${l.heightDepthRatio.toFixed(1)}` }
  ];
  refs.kpiStrip.innerHTML = items
    .map(
      (k) => `<div class="kpi ${k.accent ? 'kpi-warn' : ''}">
        <span class="kpi-label">${k.label}</span>
        <div class="kpi-value">${k.value}${k.unit ? `<span>${k.unit}</span>` : ''}</div>
        <span class="kpi-sub">${k.sub}</span>
      </div>`
    )
    .join('');
}

function renderVpEmpty(result) {
  refs.vpHead.hidden = true;
  refs.vpEmpty.hidden = false;
  refs.vpEmpty.innerHTML = `
    <div class="empty-icon">!</div>
    <div class="eyebrow">NO FEASIBLE SCHEME</div>
    <h2>未找到可行方案</h2>
    <p class="empty-reason">${esc(result.reason)}</p>
    ${result.details?.length ? `<ul class="empty-details">${result.details.map((d) => `<li>${esc(d)}</li>`).join('')}</ul>` : ''}
    <div class="empty-tips"><b>可以尝试</b><span>降低目标库位数 · 提高净高或扩大库区 · 更换通道更窄的搬运设备 · 调整优化偏好</span></div>`;
}

function renderLegend() {
  if (!refs.vpLegend) return;
  const stress = state.stress
    ? `<div class="stress-legend">
        <div class="stress-top"><span>构件利用率</span><div class="stress-bar"></div></div>
        <div class="stress-ticks"><span>0%</span><span>50%</span><span>75%</span><span>90%</span><span>≥100%</span></div>
      </div>`
    : '';
  refs.vpLegend.innerHTML = `<span class="legend-hint">拖动旋转 · 滚轮缩放 · 右键平移 · 点击构件查看信息</span>${stress}`;
}

/* ========================= 渲染：右侧标签页 ========================= */

function renderTabs() {
  $$('button', refs.tabs).forEach((b) => {
    b.classList.toggle('active', b.dataset.tab === state.tab);
    b.disabled = state.running;
  });
  const r = state.result;
  let html = '';
  if (state.tab === 'log') html = renderLogTab();
  else if (!r) html = `<div class="tab-empty">点击左侧「启动智能设计」开始。</div>`;
  else if (!r.ok) html = `<div class="tab-empty">本次运算未生成方案。切换到「日志」查看智能体交接记录。</div>`;
  else if (state.tab === 'scheme') html = renderSchemeTab();
  else if (state.tab === 'checks') html = renderChecksTab();
  else if (state.tab === 'bom') html = renderBomTab();
  refs.tabContent.innerHTML = html;
  refs.tabContent.scrollTop = 0;
}

function renderSchemeTab() {
  const r = state.result;
  const s = r.schemes[state.activeIdx];
  const l = s.layout;
  const m = s.metrics;
  const cards = r.schemes
    .map(
      (sc, i) => `<button type="button" class="scheme-card ${i === state.activeIdx ? 'active' : ''}" data-scheme="${i}">
        <span class="sc-letter">${letterOf(i)}</span>
        <span class="sc-main">
          <span class="sc-title">${esc(sc.label)}</span>
          <span class="sc-sub">${sc.layout.blocks} 区块 × ${sc.layout.baysPerRow} 组 × ${sc.layout.levels} 层 · ${esc(sc.beam.label)} / ${esc(sc.upright.label)}</span>
        </span>
        <span class="sc-right"><b>${fmt.int(sc.layout.positions)}<i>托</i></b><small>${(sc.bom.totalCost / 10000).toFixed(1)} 万元</small></span>
      </button>`
    )
    .join('');

  const kv = [
    ['库位数', `${fmt.int(l.positions)} 托`],
    ['目标达成', fmt.pct(m.targetRatio, 0)],
    ['排布', `${l.blocks} 区块 · ${l.rows} 排`],
    ['层数', `${l.levels} 层`],
    ['货架高度', `${(l.rackHeight / 1000).toFixed(2)} m`],
    ['整架高宽比', l.heightDepthRatio.toFixed(2)],
    ['单托用钢', `${m.steelPerPosition.toFixed(1)} kg/托`],
    ['单托位造价', `${fmt.int(m.costPerPosition)} 元/托`]
  ]
    .map(([k, v]) => `<div class="kv"><span>${k}</span><b>${v}</b></div>`)
    .join('');

  const specs = [
    ['横梁长度', `${Math.round(r.geo.beamLength)} mm`],
    ['货架进深', `${Math.round(r.geo.rackDepth)} mm`],
    ['组距 / 层距', `${Math.round(r.geo.bayPitch)} / ${Math.round(r.geo.levelPitch)} mm`],
    ['搬运设备 / 通道', `${r.geo.aisleName} · ${r.geo.aisleWidth} mm`],
    ['沿长占用', `${(l.usedLength / 1000).toFixed(2)} / ${(r.requirement.warehouse.length / 1000).toFixed(2)} m`],
    ['沿深占用', `${(l.usedDepth / 1000).toFixed(2)} / ${(r.requirement.warehouse.depth / 1000).toFixed(2)} m`],
    ['主要截面', `${s.beam.label} / ${s.upright.label}`],
    ['计价口径', '材料 + 加工费估算']
  ]
    .map(([k, v]) => `<div class="spec"><dt>${k}</dt><dd>${v}</dd></div>`)
    .join('');

  return `
    <div class="block">
      <div class="block-cap">候选方案 <span class="cap-right">${r.schemes.length} 个 / 共 ${r.summary.totalFeasibleSchemes} 个可行解</span></div>
      <div class="scheme-cards">${cards}</div>
    </div>
    <div class="block">
      <div class="block-cap">方案指标</div>
      <div class="kv-grid">${kv}</div>
    </div>
    <div class="block">
      <div class="block-cap">几何与布局</div>
      <dl class="spec-list">${specs}</dl>
    </div>
    <div class="block insight">
      <div class="block-cap">方案解读 <span class="cap-right">由结构化结果自动生成</span></div>
      <p>${esc(buildInsight(r, s))}</p>
    </div>`;
}

function renderChecksTab() {
  const r = state.result;
  const s = r.schemes[state.activeIdx];
  const items = s.checks
    .map((c) => {
      const cls = c.warn ? 'is-warn' : c.ok ? 'is-ok' : 'is-fail';
      const barCls = c.warn ? 'amber' : c.util > 0.9 ? 'red' : c.util > 0.75 ? 'amber' : 'green';
      return `<div class="check-item ${cls}">
        <div class="ci-head">
          <span class="rule-chip">${c.rule}</span>
          <span class="ci-name">${esc(c.name)}</span>
          <span class="ci-val">${esc(c.valueText)}</span>
        </div>
        <div class="util-bar"><i class="${barCls}" style="width:${Math.min(100, c.util * 100).toFixed(1)}%"></i></div>
        <div class="ci-foot"><span class="ci-limit">${esc(c.limitText)}</span><span class="ci-calc">${esc(c.calc)}</span></div>
      </div>`;
    })
    .join('');

  const warnBlock = s.warnings.length
    ? `<div class="warning-box"><b>评审提示（${s.warnings.length} 条）</b><ul>${s.warnings.map((w) => `<li>${esc(w)}</li>`).join('')}</ul></div>`
    : '';

  return `
    <div class="review-banner ok">
      <div class="rb-icon">✓</div>
      <div class="rb-main">
        <div class="rb-title">强制规则 ${r.review.passedCount}/${r.review.mandatoryCount} 全部通过</div>
        <div class="rb-sub">评审结论：${esc(r.review.verdictText)} · 需工程师确认后生效</div>
      </div>
    </div>
    ${warnBlock}
    <div class="block">
      <div class="block-cap">逐项校核 <span class="cap-right">${esc(s.beam.label)} / ${esc(s.upright.label)}</span></div>
      <div class="check-list">${items}</div>
    </div>
    <p class="note-note">模型假设：横梁按简支梁均布荷载，立柱按层间节距为计算长度、K=1.0，稳定系数取 GB 50017 b 类截面。抗震、疲劳、碰撞不在本版范围（R-16）。</p>
    <button type="button" class="btn btn-ghost sm full" data-action="open-rules">查看规则库全文与适用边界</button>`;
}

function renderBomTab() {
  const r = state.result;
  const s = r.schemes[state.activeIdx];
  const rows = s.bom.items
    .map(
      (it) => `<tr>
        <td><b>${esc(it.name)}</b><span class="bom-spec">${esc(it.spec)}</span></td>
        <td class="num">${fmt.int(it.qty)}<span class="bom-unit">${it.unit}${it.totalWeight ? ` · ${fmt.num(it.totalWeight, 1)} kg` : ''}</span></td>
        <td class="num money">${fmt.int(it.cost)}</td>
      </tr>`
    )
    .join('');
  return `
    <div class="bom-head">
      <div>
        <div class="block-cap" style="margin:0">工程量清单 · 估算</div>
        <div class="bom-total">用钢 <b>${(s.bom.totalWeight / 1000).toFixed(2)} t</b> · 造价 <b>${(s.bom.totalCost / 10000).toFixed(2)} 万元</b></div>
      </div>
      <button type="button" class="btn btn-ghost sm" data-action="export-csv">导出 CSV</button>
    </div>
    <table class="bom-table">
      <thead><tr><th>名称 / 规格</th><th class="num">数量 / 重量</th><th class="num">合价(元)</th></tr></thead>
      <tbody>${rows}</tbody>
      <tfoot><tr><td><b>合计</b><span class="bom-spec">${r.schemes.length} 个候选中当前方案</span></td><td class="num"><b>${fmt.num(s.bom.totalWeight, 1)} kg</b></td><td class="num money"><b>${fmt.int(s.bom.totalCost)}</b></td></tr></tfoot>
    </table>
    <div class="bom-foot">
      <div><span>单托位造价</span><b>${fmt.int(s.bom.costPerPosition)} 元/托</b></div>
      <div><span>单托位用钢</span><b>${s.bom.steelPerPosition.toFixed(1)} kg/托</b></div>
    </div>
    <p class="note-note">计价口径：立柱 ${RULES.prices.uprightPerKg} / 横梁 ${RULES.prices.beamPerKg} / 斜撑 ${RULES.prices.bracePerKg} 元·kg⁻¹，附件计件；不含运输、安装与税费，仅供方案比选。</p>`;
}

function traceItemHTML(t) {
  const statusText = t.status === 'done' ? '完成' : '失败';
  return `<div class="trace-item ${t.status}">
    <div class="ti-rail"><span class="ti-dot"></span></div>
    <div class="ti-body">
      <div class="ti-head">
        <span class="agent-chip">${t.code}</span>
        <span class="ti-agent">${esc(t.agentName)}</span>
        <span class="ti-owner">${t.owner}</span>
        <span class="ti-status">${statusText}</span>
      </div>
      <div class="ti-title">${esc(t.title)}</div>
      <div class="ti-summary">${esc(t.summary)}</div>
      <details class="ti-details"><summary>查看交接数据（JSON）</summary><pre>${esc(JSON.stringify(t.data, null, 2))}</pre></details>
    </div>
  </div>`;
}

function renderLiveLog() {
  const live = state.liveTrace.map(traceItemHTML).join('');
  const waiting = state.running
    ? `<div class="trace-item running"><div class="ti-rail"><span class="ti-dot"></span></div><div class="ti-body"><div class="ti-summary">智能体正在交接结构化产物…</div></div></div>`
    : '';
  refs.tabContent.innerHTML = `
    <div class="trace-head">
      <div><span class="eyebrow">LIVE AGENT TRACE</span><div class="trace-id mono">正在协同运算…</div></div>
      <span class="approval-pill running"><i class="spin"></i> 运行中</span>
    </div>
    <div class="timeline">${live}${waiting}</div>`;
  refs.tabContent.scrollTop = refs.tabContent.scrollHeight;
}

function renderLogTab() {
  const r = state.result;
  if (state.running) return '';
  if (!r) return `<div class="tab-empty">尚未运行设计。</div>`;
  if (!r.ok) {
    return `
      <div class="trace-head">
        <div><span class="eyebrow">AGENT TRACE · FAILED</span><div class="trace-id mono">未生成方案</div></div>
        <span class="approval-pill failed">运算终止</span>
      </div>
      <div class="timeline">${r.trace.map(traceItemHTML).join('')}</div>
      <div class="log-foot">失败即终止：后续智能体不会在缺失前序产物的情况下继续执行（门禁原则）。</div>`;
  }
  const appr = state.approval;
  return `
    <div class="trace-head">
      <div><span class="eyebrow">TRACE ID · 可追溯编号</span><div class="trace-id mono">${r.traceId}</div></div>
      <span class="approval-pill ${appr ? 'approved' : 'pending'}">${appr ? '已审批' : '待工程师审批'}</span>
    </div>
    <div class="trace-meta">
      <span>规则库 <b class="mono">${r.rulesVersion}</b></span>
      <span>生成 ${fmt.time(r.generatedAt)}</span>
      <span>${r.trace.length} 条交接记录</span>
    </div>
    <div class="timeline">${r.trace.map(traceItemHTML).join('')}</div>
    ${
      appr
        ? `<div class="approval-entry">
            <div class="block-cap">人工审批记录 · 人在回路</div>
            <div class="approval-card">
              <div class="ac-avatar">✓</div>
              <div class="ac-text">
                <b>${esc(appr.approver)}</b><span>（${esc(appr.role || '工程师')}）</span>
                <small>${fmt.time(appr.time)} · 方案 ${letterOf(state.activeIdx)} · ${esc(appr.schemeLabel || '')}</small>
                <small class="mono">审批对象 ${esc(appr.traceId)}</small>
              </div>
            </div>
          </div>`
        : `<div class="approval-note"><b>⏳ 尚未审批</b><span>智能体仅给出方案与校核依据；点击右下角「工程师审批」完成人在回路确认，审批后方案书才标注为审批版。</span></div>`
    }
    <div class="log-foot">交接约定：智能体之间只通过结构化产物（JSON）交接，不依赖聊天记录；本页全部数值可由「溯源包」复现。</div>`;
}

function renderStatus() {
  if (state.running) {
    refs.statusLeft.innerHTML = `<span class="approval-pill running"><i class="spin"></i> 协同运算中</span><span class="status-text">${AGENT_CARDS.length} 个智能体按契约依次交接，请稍候…</span>`;
    refs.statusRight.innerHTML = '';
    return;
  }
  const r = state.result;
  let left = '';
  if (!r) left = `<span class="approval-pill idle">未运行</span>`;
  else if (!r.ok) left = `<span class="approval-pill failed">未生成方案</span><span class="status-text">${esc(r.reason)}</span>`;
  else {
    const appr = state.approval;
    left = `<span class="approval-pill ${appr ? 'approved' : 'pending'}">${appr ? '已审批' : '待工程师审批'}</span>
      <span class="status-text">${appr ? `${esc(appr.approver)}（${esc(appr.role || '工程师')}）· ${fmt.time(appr.time)}` : '智能体方案待人工确认'} · <span class="mono">${r.traceId}</span></span>`;
    if (state.dirty) left += `<span class="dirty-flag">参数已修改，请重新设计</span>`;
  }
  refs.statusLeft.innerHTML = left;
  const ok = !!r?.ok;
  refs.statusRight.innerHTML = ok
    ? `<button type="button" class="btn btn-amber sm" data-action="approve" ${state.approval ? 'disabled' : ''}>${state.approval ? '已审批通过' : '工程师审批'}</button>
       <span class="status-sep"></span>
       <button type="button" class="btn btn-ghost sm" data-action="export-md">导出方案书</button>
       <button type="button" class="btn btn-ghost sm" data-action="print">打印 / PDF</button>
       <button type="button" class="btn btn-ghost sm" data-action="export-csv">BOM CSV</button>
       <button type="button" class="btn btn-ghost sm" data-action="export-json">溯源包</button>`
    : '';
}

/* ========================= 3D 拾取与控件 ========================= */

function hidePick() {
  refs.pickCard.hidden = true;
  refs.pickCard.innerHTML = '';
}

function renderPick(info) {
  if (!info) {
    hidePick();
    return;
  }
  state.pick = info;
  refs.pickCard.hidden = false;
  refs.pickCard.innerHTML = `
    <button type="button" class="pick-close" data-action="close-pick" title="关闭">×</button>
    <div class="pick-kind">${esc(info.kind)} · ${esc(info.code)}</div>
    <div class="pick-title">${esc(info.title)}</div>
    <div class="pick-detail">${esc(info.detail)}</div>
    <div class="pick-metric">${esc(info.metric)}</div>`;
}

function setActiveView(v) {
  $$('#viewSeg [data-view]').forEach((b) => b.classList.toggle('active', b.dataset.view === v));
}

function toast(msg, type = 'info') {
  if (!refs.toastRoot) return;
  const div = document.createElement('div');
  div.className = `toast ${type}`;
  div.textContent = msg;
  refs.toastRoot.appendChild(div);
  requestAnimationFrame(() => div.classList.add('show'));
  setTimeout(() => {
    div.classList.remove('show');
    setTimeout(() => div.remove(), 300);
  }, 3400);
}

/* ========================= 导出与审批 ========================= */

function currentScheme() {
  return state.result?.ok ? state.result.schemes[state.activeIdx] : null;
}

function doExport(kind) {
  const r = state.result;
  if (!r?.ok) {
    toast('请先完成一次可行的智能设计', 'warn');
    return;
  }
  const s = currentScheme();
  const letter = letterOf(state.activeIdx);
  const appr = state.approval;
  if (kind === 'md') {
    const md = buildReportMarkdown({ result: r, scheme: s, schemeIndex: state.activeIdx, approval: appr });
    downloadText(`RACKFORGE-方案书-${r.traceId}-方案${letter}.md`, md, 'text/markdown;charset=utf-8');
    toast(`方案书已导出${appr ? '（审批版）' : '（待审批版）'}`, 'ok');
  } else if (kind === 'csv') {
    downloadText(`RACKFORGE-BOM-${r.traceId}-方案${letter}.csv`, bomToCSV(s.bom), 'text/csv;charset=utf-8');
    toast('BOM 工程量清单已导出（CSV）', 'ok');
  } else if (kind === 'json') {
    const pkg = buildTracePackage({ result: r, scheme: s, schemeIndex: state.activeIdx, approval: appr });
    downloadText(`RACKFORGE-溯源包-${r.traceId}.json`, JSON.stringify(pkg, null, 2), 'application/json;charset=utf-8');
    toast('溯源包已导出（含输入、校核、BOM、决策日志、审批记录）', 'ok');
  }
}

function doPrint() {
  const r = state.result;
  if (!r?.ok) return;
  refs.printRoot.innerHTML = buildReportHTML({
    result: r,
    scheme: currentScheme(),
    schemeIndex: state.activeIdx,
    approval: state.approval
  });
  toast('已生成打印版方案书，在打印对话框中选择「另存为 PDF」', 'info');
  setTimeout(() => window.print(), 60);
}

function openModal(html, cls = '') {
  refs.modalRoot.innerHTML = `<div class="modal-backdrop" data-backdrop="1"><div class="modal ${cls}" role="dialog" aria-modal="true">${html}</div></div>`;
  refs.modalRoot.classList.add('open');
  document.body.classList.add('modal-open');
}

function closeModal() {
  refs.modalRoot.classList.remove('open');
  refs.modalRoot.innerHTML = '';
  document.body.classList.remove('modal-open');
}

function openApprovalModal() {
  const r = state.result;
  if (!r?.ok) return;
  if (state.approval) {
    toast('当前方案已审批通过', 'info');
    return;
  }
  const s = currentScheme();
  const l = s.layout;
  const warns = s.warnings.length
    ? `<div class="warning-box in-modal"><b>评审提示（${s.warnings.length} 条）</b><ul>${s.warnings.map((w) => `<li>${esc(w)}</li>`).join('')}</ul></div>`
    : '';
  openModal(
    `<form id="approvalForm" novalidate>
      <button type="button" class="modal-x" data-action="close-modal" aria-label="关闭">×</button>
      <div class="eyebrow">HUMAN-IN-THE-LOOP · 人在回路</div>
      <h3>工程师审批 · 方案 ${letterOf(state.activeIdx)}</h3>
      <p class="modal-sub">${l.blocks} 区块 × ${l.baysPerRow} 组 × ${l.levels} 层 · ${s.beam.label} / ${s.upright.label} · ${fmt.int(l.positions)} 托位 · ${(s.bom.totalCost / 10000).toFixed(2)} 万元</p>
      <div class="approval-grid">
        <div><span>强制规则</span><b>${r.review.passedCount}/${r.review.mandatoryCount} 通过</b></div>
        <div><span>最大利用率</span><b>${fmt.pct(s.maxUtil, 0)}</b></div>
        <div><span>用钢量</span><b>${(s.bom.totalWeight / 1000).toFixed(2)} t</b></div>
        <div><span>溯源编号</span><b class="mono">${r.traceId}</b></div>
      </div>
      ${warns}
      <label class="modal-field"><span>审批人姓名 <i>*</i></span><input id="approverName" type="text" maxlength="20" placeholder="如：张工" autocomplete="name" /></label>
      <label class="modal-field"><span>岗位 / 专业</span><input id="approverRole" type="text" maxlength="30" value="结构工程师" /></label>
      <label class="modal-check"><input id="approverConfirm" type="checkbox" /><span>我已复核本方案的校核结果与提示项，确认其可作为下一阶段设计输入。</span></label>
      <p class="modal-note">审批记录与时间将写入溯源包；修改参数、切换方案或重新设计后需重新审批。智能体不替代工程师签字负责。</p>
      <div class="modal-actions">
        <button type="button" class="btn btn-ghost" data-action="close-modal">取消</button>
        <button type="submit" class="btn btn-amber">确认审批通过</button>
      </div>
    </form>`,
    'modal-narrow'
  );
  setTimeout(() => $('#approverName')?.focus(), 30);
}

function openRulesModal() {
  const rows = RULE_CATALOG.map(
    (r) => `<tr><td><span class="rule-chip">${r.id}</span></td><td><b>${esc(r.name)}</b></td><td>${esc(r.expr)}</td></tr>`
  ).join('');
  const limits = RULES.inputLimits;
  openModal(
    `<button type="button" class="modal-x" data-action="close-modal" aria-label="关闭">×</button>
    <div class="eyebrow">KNOWLEDGE COMPONENT · 可复用知识组件</div>
    <h3>设计规则库 <span class="mono rules-ver">${RULES_VERSION}</span></h3>
    <p class="modal-sub">规则与代码分离：工程参数、限值、单价集中在规则库中，可独立评审、版本化复用。</p>
    <div class="rules-scroll">
      <table class="rules-table"><thead><tr><th>编号</th><th>规则</th><th>表达式 / 约定</th></tr></thead><tbody>${rows}</tbody></table>
    </div>
    <div class="rules-limits">
      <div><span>库区尺寸范围</span><b>${limits.warehouse.length[0] / 1000}–${limits.warehouse.length[1] / 1000} m（长）· ${limits.warehouse.depth[0] / 1000}–${limits.warehouse.depth[1] / 1000} m（深）· ${limits.warehouse.clearHeight[0] / 1000}–${limits.warehouse.clearHeight[1] / 1000} m（净高）</b></div>
      <div><span>托盘范围</span><b>长/宽 ${limits.pallet.length[0]}–${limits.pallet.length[1]} mm · 高 ${limits.pallet.height[0]}–${limits.pallet.height[1]} mm · 单托 ${limits.pallet.weight[0]}–${limits.pallet.weight[1]} kg</b></div>
      <div><span>目标库位范围</span><b>${limits.targetPositions[0]}–${limits.targetPositions[1]} 托</b></div>
    </div>
    <div class="modal-note"><b>依据</b>：${RULES.basis.join('；')}。<br/><b>声明</b>：${RULES.disclaimer}</div>`,
    'modal-wide'
  );
}

function submitApproval() {
  const nameEl = $('#approverName');
  const roleEl = $('#approverRole');
  const confirmEl = $('#approverConfirm');
  if (!nameEl || !confirmEl) return;
  const name = nameEl.value.trim();
  if (!name) {
    nameEl.classList.add('invalid');
    nameEl.focus();
    toast('请填写审批人姓名', 'warn');
    return;
  }
  if (!confirmEl.checked) {
    toast('请先勾选「已复核校核结果」确认项', 'warn');
    return;
  }
  const r = state.result;
  const s = currentScheme();
  if (!r?.ok || !s) return;
  state.approval = {
    approved: true,
    approver: name,
    role: roleEl?.value.trim() || '工程师',
    time: new Date().toISOString(),
    traceId: r.traceId,
    schemeId: s.id,
    schemeLabel: s.label,
    schemeLetter: letterOf(state.activeIdx)
  };
  closeModal();
  renderAll();
  toast(`已记录审批：${name} · 方案 ${letterOf(state.activeIdx)} · 溯源 ${r.traceId}`, 'ok');
}

/* ========================= 事件绑定 ========================= */

function bindEvents() {
  // 预设
  refs.presetGrid.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-preset]');
    if (!btn || state.running) return;
    const sc = SCENARIOS.find((x) => x.key === btn.dataset.preset);
    if (!sc) return;
    state.input = clone(sc.input);
    writeForm();
    refs.nlInput.value = '';
    refs.nlResult.hidden = true;
    refs.nlParsedHint.textContent = '';
    state.dirty = false;
    executeDesign({ animate: true });
  });

  // 表单输入
  const onFormChange = (e) => {
    if (e.target.dataset?.field === 'handling') {
      const h = RULES.handling[e.target.value];
      if (h) {
        const aisle = $('[data-field="aisleWidth"]', refs.form);
        aisle.value = String(h.aisleWidth);
      }
    }
    state.input = readForm();
    if (state.input.preference) syncPref();
    markDirty();
  };
  refs.form.addEventListener('input', (e) => {
    state.input = readForm();
    markDirty();
  });
  refs.form.addEventListener('change', onFormChange);

  refs.form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (state.running) return;
    executeDesign({ animate: true });
  });

  // 优化偏好
  $('#prefSeg').addEventListener('click', (e) => {
    const b = e.target.closest('[data-pref]');
    if (!b || state.running) return;
    state.input.preference = b.dataset.pref;
    syncPref();
    markDirty();
  });

  // 自然语言解析
  refs.btnParse.addEventListener('click', handleParse);
  refs.nlInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleParse();
    }
  });

  // 恢复默认
  refs.btnReset.addEventListener('click', () => {
    if (state.running) return;
    state.input = clone(DEFAULT_INPUT);
    writeForm();
    refs.nlInput.value = '';
    refs.nlResult.hidden = true;
    refs.nlParsedHint.textContent = '';
    executeDesign({ animate: false });
    toast('已恢复默认参数并重新设计', 'info');
  });

  // 规则库
  refs.btnRules.addEventListener('click', openRulesModal);

  // 标签页切换
  refs.tabs.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-tab]');
    if (!b || state.running) return;
    state.tab = b.dataset.tab;
    renderTabs();
  });

  // 右侧标签内容：方案卡片
  refs.tabContent.addEventListener('click', (e) => {
    const card = e.target.closest('[data-scheme]');
    if (card) switchScheme(Number(card.dataset.scheme));
  });

  // 视图按钮
  refs.viewSeg.addEventListener('click', (e) => {
    const b = e.target.closest('[data-view]');
    if (!b || state.running) return;
    const v = b.dataset.view;
    if (v === 'reset') {
      viewport.setView('iso', true);
      setActiveView('iso');
    } else {
      viewport.setView(v, true);
      setActiveView(v);
    }
  });

  // 层间展开
  refs.explodeRange.addEventListener('input', (e) => {
    state.explode = Number(e.target.value);
    viewport.setExplode(state.explode);
  });

  // 应力着色
  refs.btnStress.addEventListener('click', () => {
    state.stress = !state.stress;
    refs.btnStress.classList.toggle('active', state.stress);
    refs.btnStress.setAttribute('aria-pressed', String(state.stress));
    viewport.setStress(state.stress);
    renderLegend();
  });

  // 全局点击：data-action
  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-action]');
    if (!el) return;
    const action = el.dataset.action;
    if (action === 'close-modal') closeModal();
    else if (action === 'open-rules') openRulesModal();
    else if (action === 'approve') openApprovalModal();
    else if (action === 'export-md') doExport('md');
    else if (action === 'export-csv') doExport('csv');
    else if (action === 'export-json') doExport('json');
    else if (action === 'print') doPrint();
    else if (action === 'close-pick') hidePick();
  });

  // 弹窗背景关闭
  refs.modalRoot.addEventListener('mousedown', (e) => {
    if (e.target.dataset?.backdrop) closeModal();
  });

  // 审批表单
  refs.modalRoot.addEventListener('submit', (e) => {
    if (e.target.id === 'approvalForm') {
      e.preventDefault();
      submitApproval();
    }
  });
  refs.modalRoot.addEventListener('change', (e) => {
    if (e.target.id === 'approverConfirm' || e.target.id === 'approverName') {
      e.target.closest('label')?.classList.remove('invalid');
      e.target.classList.remove('invalid');
    }
  });

  // 键盘
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && refs.modalRoot.classList.contains('open')) closeModal();
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && !state.running) {
      executeDesign({ animate: true });
    }
  });
}

/* ========================= 启动 ========================= */

function boot() {
  renderPresets();
  writeForm();
  renderPipeline();

  viewport = createViewport({
    canvas: refs.canvas,
    container: refs.viewportEl,
    onPick: (info) => renderPick(info)
  });

  bindEvents();
  executeDesign({ animate: false });

  // 调试/自动化钩子（只读引用，不参与业务逻辑）
  window.__rackforge = {
    state,
    get viewport() {
      return viewport;
    }
  };
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
else boot();
