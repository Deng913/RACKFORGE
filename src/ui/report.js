/**
 * P2/P3 · 导出与报告生成（方案书 Markdown / 可打印 HTML / 溯源包 JSON）
 */
import { RULES, RULE_CATALOG } from '../core/rules.js';
import { bomToCSV } from '../core/bom.js';

export const LETTERS = ['A', 'B', 'C', 'D'];

export function letterOf(index) {
  return LETTERS[index] || String(index + 1);
}

export function tagLabel(tag) {
  return (
    {
      recommended: '智能体推荐',
      cheapest: '成本最低',
      safest: '安全裕度最高',
      alternative: '备选方案'
    }[tag] || '备选方案'
  );
}

export const fmt = {
  int(n) {
    return Math.round(n).toLocaleString('en-US');
  },
  num(n, digits = 1) {
    return Number(n).toLocaleString('zh-CN', { minimumFractionDigits: digits, maximumFractionDigits: digits });
  },
  money(n) {
    return `¥${Math.round(n).toLocaleString('en-US')}`;
  },
  wan(n) {
    return `${(n / 10000).toFixed(2)} 万元`;
  },
  tons(kg) {
    return `${(kg / 1000).toFixed(2)} t`;
  },
  pct(x, digits = 1) {
    return `${(x * 100).toFixed(digits)}%`;
  },
  time(iso) {
    if (!iso) return '—';
    const d = new Date(iso);
    const p = (v) => String(v).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
  }
};

/** 方案解读：由数据自动生成，不引入任何随机或外部模型措辞 */
export function buildInsight(result, scheme) {
  const layout = scheme.layout;
  const input = result.requirement;
  const strengthChecks = scheme.checks.filter((c) => c.warn === undefined && c.id.match(/beam|upright/));
  const top = [...strengthChecks].sort((a, b) => b.util - a.util)[0];
  const parts = [];
  parts.push(
    `推荐方案采用 ${layout.blocks} 个双排区块（${layout.rows} 排）× 每排 ${layout.baysPerRow} 组 × ${layout.levels} 层，共 ${layout.positions} 个托盘位，较目标 ${input.targetPositions} 托达成 ${fmt.pct(layout.positions / input.targetPositions, 0)}。`
  );
  parts.push(
    `结构上选用 ${scheme.beam.label} 横梁与 ${scheme.upright.label} 立柱；承载力控制项为「${top.name}」，利用率 ${fmt.pct(top.util, 0)}，仍有 ${fmt.pct(Math.max(0, 1 - scheme.maxUtil), 0)} 安全裕度。`
  );
  if (layout.needsTopTie) {
    parts.push(`整架高宽比 ${layout.heightDepthRatio.toFixed(2)} 超过 6.0，已按规则自动配置顶部拉结件并计入清单，现场安装须可靠连墙或排间拉结。`);
  }
  const others = result.schemes.filter((s) => s.id !== scheme.id);
  if (others.length) {
    const cheaper = others.filter((s) => s.bom.totalCost < scheme.bom.totalCost).sort((a, b) => a.bom.totalCost - b.bom.totalCost)[0];
    if (cheaper) {
      parts.push(`相比「方案 ${letterOf(result.schemes.indexOf(cheaper))}」，本方案造价高 ${fmt.wan(scheme.bom.totalCost - cheaper.bom.totalCost)}，换取更高安全裕度或更优可实施性。`);
    } else {
      const next = others.sort((a, b) => a.bom.totalCost - b.bom.totalCost)[0];
      parts.push(`较其余候选方案最低造价低 ${fmt.wan(next.bom.totalCost - scheme.bom.totalCost)}，为当前偏好下的最优解。`);
    }
  }
  return parts.join('');
}

export function buildReportMarkdown({ result, scheme, schemeIndex, approval }) {
  const input = result.requirement;
  const layout = scheme.layout;
  const letter = letterOf(schemeIndex);
  const approved = !!approval;
  const meta = scheme.metrics;
  const lines = [];
  lines.push(`# 智架工坊 RACKFORGE · 方案设计书`);
  lines.push('');
  lines.push(`> **项目**：${input.sceneName}`);
  lines.push(`> **方案**：方案 ${letter} · ${scheme.label}　**溯源编号**：${result.traceId}　**规则库**：${result.rulesVersion}`);
  lines.push(`> **生成时间**：${fmt.time(result.generatedAt)}　**审批状态**：${approved ? `已审批（${approval.approver}，${fmt.time(approval.time)}）` : '⚠ 待工程师审批 · 非正式设计文件'}`);
  lines.push('');
  lines.push(`## 一、需求与边界`);
  lines.push('');
  lines.push(`| 项目 | 取值 |`);
  lines.push(`|---|---|`);
  lines.push(`| 库区净尺寸（长×深×净高） | ${input.warehouse.length} × ${input.warehouse.depth} × ${input.warehouse.clearHeight} mm |`);
  lines.push(`| 托盘货物（长×宽×含货高） | ${input.pallet.length} × ${input.pallet.width} × ${input.pallet.height} mm |`);
  lines.push(`| 单托重量 | ${input.pallet.weight} kg |`);
  lines.push(`| 每跨托盘数 | ${input.palletsPerBay} 托 |`);
  lines.push(`| 搬运设备 / 通道宽度 | ${result.geo.aisleName} / ${input.aisleWidth} mm |`);
  lines.push(`| 目标库位数 | ${input.targetPositions} 托 |`);
  lines.push(`| 优化偏好 | ${result.preference.name} |`);
  lines.push(`| 明确不做 | 抗震验算、疲劳验算、叉车碰撞动力分析、消防喷淋布置（R-16） |`);
  lines.push('');
  lines.push(`## 二、推荐方案摘要（方案 ${letter} · ${scheme.label}）`);
  lines.push('');
  lines.push(`| 指标 | 数值 |`);
  lines.push(`|---|---|`);
  lines.push(`| 库位数 | ${layout.positions} 托（目标 ${input.targetPositions} 托，达成 ${fmt.pct(meta.targetRatio, 0)}） |`);
  lines.push(`| 布局 | ${layout.blocks} 个双排区块 / ${layout.rows} 排 × ${layout.baysPerRow} 组/排 × ${layout.levels} 层 |`);
  lines.push(`| 货架总高 / 高宽比 | ${(layout.rackHeight / 1000).toFixed(2)} m / ${layout.heightDepthRatio.toFixed(2)} |`);
  lines.push(`| 横梁 / 立柱截面 | ${scheme.beam.label} / ${scheme.upright.label} |`);
  lines.push(`| 最大承载力利用率 | ${fmt.pct(scheme.maxUtil, 1)} |`);
  lines.push(`| 用钢量 | ${fmt.tons(scheme.bom.totalWeight)}（${meta.steelPerPosition.toFixed(1)} kg/托位） |`);
  lines.push(`| 估算造价 | ${fmt.wan(scheme.bom.totalCost)}（${fmt.int(meta.costPerPosition)} 元/托位） |`);
  lines.push(`| 容积利用率 / 占地利用率 | ${fmt.pct(meta.volumeUtilization)} / ${fmt.pct(meta.floorUtilization)} |`);
  lines.push('');
  lines.push(`**方案解读**：${buildInsight(result, scheme)}`);
  lines.push('');
  lines.push(`## 三、结构校核结果（简化静态模型）`);
  lines.push('');
  lines.push(`| 规则 | 校核项 | 计算值 | 限值 | 利用率 | 结论 | 计算说明 |`);
  lines.push(`|---|---|---|---|---|---|---|`);
  for (const c of scheme.checks) {
    const status = c.warn ? '提示' : c.ok ? '通过' : '不通过';
    lines.push(`| ${c.rule} | ${c.name} | ${c.valueText} | ${c.limitText} | ${fmt.pct(c.util, 0)} | ${status} | ${c.calc} |`);
  }
  lines.push('');
  if (scheme.warnings.length) {
    lines.push(`**提示项**：`);
    scheme.warnings.forEach((w) => lines.push(`- ${w}`));
    lines.push('');
  }
  lines.push(`## 四、主要工程量与造价（估算）`);
  lines.push('');
  lines.push(`| 名称 | 规格 | 数量 | 总重(kg) | 单价 | 合价(元) |`);
  lines.push(`|---|---|---|---|---|---|`);
  for (const it of scheme.bom.items) {
    lines.push(
      `| ${it.name} | ${it.spec} | ${it.qty} ${it.unit} | ${it.totalWeight ? it.totalWeight.toFixed(1) : '—'} | ${it.unitPrice.toFixed(2)} ${it.pricing === 'weight' ? '元/kg' : '元/件'} | ${Math.round(it.cost)} |`
    );
  }
  lines.push(`| **合计** |  |  | **${scheme.bom.totalWeight.toFixed(1)}** |  | **${Math.round(scheme.bom.totalCost)}** |`);
  lines.push('');
  lines.push(`> 计价口径：材料 + 加工费估算，不含运输、安装、税费；仅供方案比选。`);
  lines.push('');
  lines.push(`## 五、多智能体协作与决策日志`);
  lines.push('');
  for (const t of result.trace) {
    lines.push(`- **${t.seq}. [${t.code}] ${t.agentName}（${t.owner}）— ${t.title}**：${t.summary}`);
  }
  lines.push('');
  lines.push(`## 六、可追溯与审批`);
  lines.push('');
  lines.push(`- 溯源编号：\`${result.traceId}\`（输入 + 规则库版本 + 推荐方案 的 FNV-1a 哈希）`);
  lines.push(`- 规则库版本：\`${result.rulesVersion}\``);
  lines.push(`- 评审结论：${result.review.passedCount}/${result.review.mandatoryCount} 条强制规则通过；${approved ? '已由工程师完成审批' : '待工程师审批（人在回路）'}`);
  if (approved) {
    lines.push(`- 审批记录：${approval.approver}（${approval.role || '工程师'}）· ${fmt.time(approval.time)} · 方案 ${approval.schemeLabel || scheme.label}`);
  }
  lines.push('');
  lines.push(`---`);
  lines.push(`**依据**：${RULES.basis.join('；')}。`);
  lines.push(`**声明**：${RULES.disclaimer}`);
  lines.push('');
  return lines.join('\n');
}

/** 可打印的 HTML 报告（写入 #printRoot，由浏览器「打印 → 另存为 PDF」） */
export function buildReportHTML({ result, scheme, schemeIndex, approval }) {
  const input = result.requirement;
  const layout = scheme.layout;
  const letter = letterOf(schemeIndex);
  const approved = !!approval;
  const meta = scheme.metrics;
  const checkRows = scheme.checks
    .map((c) => {
      const st = c.warn ? '提示' : c.ok ? '通过' : '不通过';
      const cls = c.warn ? 'warn' : c.ok ? 'ok' : 'fail';
      return `<tr><td>${c.rule}</td><td>${c.name}</td><td>${c.valueText}</td><td>${c.limitText}</td><td>${fmt.pct(c.util, 0)}</td><td class="${cls}">${st}</td><td class="calc">${c.calc}</td></tr>`;
    })
    .join('');
  const bomRows = scheme.bom.items
    .map(
      (it) =>
        `<tr><td><b>${it.name}</b><br/><small>${it.spec}</small></td><td>${it.qty} ${it.unit}</td><td>${it.totalWeight ? it.totalWeight.toFixed(1) : '—'}</td><td>${it.unitPrice.toFixed(2)} ${it.pricing === 'weight' ? '元/kg' : '元/件'}</td><td class="num">${Math.round(it.cost).toLocaleString('en-US')}</td></tr>`
    )
    .join('');
  const traceRows = result.trace
    .map((t) => `<tr><td>${t.seq}</td><td>${t.code} · ${t.agentName}（${t.owner}）</td><td><b>${t.title}</b><br/><small>${t.summary}</small></td><td>${t.status === 'done' ? '完成' : '失败'}</td></tr>`)
    .join('');
  const warnings = scheme.warnings.length
    ? `<div class="p-warn"><b>提示项：</b>${scheme.warnings.join('；')}</div>`
    : '';

  return `
  <div class="print-doc">
    <header class="p-head">
      <div class="p-brand">智架工坊 <b>RACKFORGE</b><span>方案设计书</span></div>
      <div class="p-flag ${approved ? 'ok' : 'pending'}">${approved ? '已审批' : '待工程师审批 · 非正式设计文件'}</div>
    </header>
    <h1>${input.sceneName}</h1>
    <div class="p-meta">方案 ${letter} · ${scheme.label}　|　溯源编号 ${result.traceId}　|　规则库 ${result.rulesVersion}　|　生成时间 ${fmt.time(result.generatedAt)}</div>
    ${approved ? `<div class="p-stamp"><b>审批通过</b><span>${approval.approver}（${approval.role || '工程师'}）</span><span>${fmt.time(approval.time)}</span></div>` : ''}
    <h2>一、需求与边界</h2>
    <table class="p-kv">
      <tr><th>库区净尺寸</th><td>${input.warehouse.length} × ${input.warehouse.depth} × ${input.warehouse.clearHeight} mm</td><th>托盘货物</th><td>${input.pallet.length} × ${input.pallet.width} × ${input.pallet.height} mm</td></tr>
      <tr><th>单托重量</th><td>${input.pallet.weight} kg</td><th>每跨托盘数</th><td>${input.palletsPerBay} 托</td></tr>
      <tr><th>搬运设备 / 通道</th><td>${result.geo.aisleName} / ${input.aisleWidth} mm</td><th>目标库位数</th><td>${input.targetPositions} 托</td></tr>
      <tr><th>优化偏好</th><td>${result.preference.name}</td><th>明确不做</th><td>抗震、疲劳、碰撞动力分析、消防喷淋（R-16）</td></tr>
    </table>
    <h2>二、推荐方案摘要（方案 ${letter} · ${scheme.label}）</h2>
    <table class="p-kv">
      <tr><th>库位数</th><td><b>${layout.positions} 托</b>（目标 ${input.targetPositions}，达成 ${fmt.pct(meta.targetRatio, 0)}）</td><th>布局</th><td>${layout.blocks} 区块 / ${layout.rows} 排 × ${layout.baysPerRow} 组 × ${layout.levels} 层</td></tr>
      <tr><th>货架总高 / 高宽比</th><td>${(layout.rackHeight / 1000).toFixed(2)} m / ${layout.heightDepthRatio.toFixed(2)}</td><th>主要截面</th><td>${scheme.beam.label} / ${scheme.upright.label}</td></tr>
      <tr><th>最大利用率</th><td>${fmt.pct(scheme.maxUtil, 1)}</td><th>用钢量</th><td>${fmt.tons(scheme.bom.totalWeight)}（${meta.steelPerPosition.toFixed(1)} kg/托位）</td></tr>
      <tr><th>估算造价</th><td><b>${fmt.wan(scheme.bom.totalCost)}</b>（${Math.round(meta.costPerPosition).toLocaleString('en-US')} 元/托位）</td><th>空间利用</th><td>容积 ${fmt.pct(meta.volumeUtilization)} / 占地 ${fmt.pct(meta.floorUtilization)}</td></tr>
    </table>
    <p class="p-insight">${buildInsight(result, scheme)}</p>
    <h2>三、结构校核结果（简化静态模型）</h2>
    <table class="p-table">
      <thead><tr><th>规则</th><th>校核项</th><th>计算值</th><th>限值</th><th>利用率</th><th>结论</th><th>计算说明</th></tr></thead>
      <tbody>${checkRows}</tbody>
    </table>
    ${warnings}
    <h2>四、主要工程量与造价（估算）</h2>
    <table class="p-table">
      <thead><tr><th>名称 / 规格</th><th>数量</th><th>总重(kg)</th><th>单价</th><th>合价(元)</th></tr></thead>
      <tbody>${bomRows}<tr class="p-total"><td>合计</td><td></td><td>${scheme.bom.totalWeight.toFixed(1)}</td><td></td><td class="num">${Math.round(scheme.bom.totalCost).toLocaleString('en-US')}</td></tr></tbody>
    </table>
    <p class="p-small">计价口径：材料 + 加工费估算，不含运输、安装、税费；仅供方案比选。</p>
    <h2>五、多智能体协作与决策日志</h2>
    <table class="p-table">
      <thead><tr><th>#</th><th>智能体（负责人）</th><th>阶段结论</th><th>状态</th></tr></thead>
      <tbody>${traceRows}</tbody>
    </table>
    <h2>六、可追溯与审批</h2>
    <table class="p-kv">
      <tr><th>溯源编号</th><td>\`${result.traceId}\`（输入 + 规则库版本 + 推荐方案 的 FNV-1a 哈希）</td><th>规则库版本</th><td>${result.rulesVersion}</td></tr>
      <tr><th>评审结论</th><td>${result.review.passedCount}/${result.review.mandatoryCount} 条强制规则通过</td><th>审批状态</th><td>${approved ? `已审批 · ${approval.approver} · ${fmt.time(approval.time)}` : '待工程师审批（人在回路）'}</td></tr>
    </table>
    <div class="p-sign">
      <div>编制：多智能体协同设计流水线（${result.trace.map((t) => t.code).join(' → ')}）</div>
      <div>审核：${approved ? approval.approver : '________________'}　日期：${approved ? fmt.time(approval.time) : '________________'}</div>
    </div>
    <footer class="p-foot">
      <div><b>依据</b>：${RULES.basis.join('；')}。</div>
      <div><b>声明</b>：${RULES.disclaimer}</div>
    </footer>
  </div>`;
}

/** 溯源包 JSON：完整的可复现数据（不含中间讨论过程，仅结构化交接产物） */
export function buildTracePackage({ result, scheme, schemeIndex, approval }) {
  return {
    schema: 'rackforge.trace/1.0',
    traceId: result.traceId,
    rulesVersion: result.rulesVersion,
    generatedAt: result.generatedAt,
    exportedAt: new Date().toISOString(),
    approval: approval || { approved: false, status: 'pending_human_approval' },
    input: result.requirement,
    geo: result.geo,
    preference: result.preference,
    selectedScheme: {
      letter: letterOf(schemeIndex),
      id: scheme.id,
      tag: scheme.tag,
      label: scheme.label,
      beam: scheme.beam,
      upright: scheme.upright,
      layout: scheme.layout,
      metrics: scheme.metrics,
      checks: scheme.checks,
      beamResult: scheme.beamResult,
      uprightResult: scheme.uprightResult,
      warnings: scheme.warnings,
      bom: scheme.bom
    },
    alternatives: result.schemes.map((s, i) => ({
      letter: letterOf(i),
      id: s.id,
      tag: s.tag,
      label: s.label,
      positions: s.layout.positions,
      totalCost: s.bom.totalCost,
      totalWeight: s.bom.totalWeight,
      maxUtil: s.maxUtil
    })),
    review: result.review,
    trace: result.trace,
    ruleCatalog: RULE_CATALOG
  };
}

export function buildDemoCSV(scheme) {
  return bomToCSV(scheme.bom);
}

/** 浏览器端下载文本文件 */
export function downloadText(filename, text, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, 200);
}
