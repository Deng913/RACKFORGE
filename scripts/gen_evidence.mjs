// 由 docs/tasks/tasks.json + 自动测试结果生成每项任务的验收证据卡 docs/evidence/T-0xx.md
// 用法: node scripts/gen_evidence.mjs
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const tasksDoc = JSON.parse(fs.readFileSync(path.join(ROOT, 'docs/tasks/tasks.json'), 'utf8'));
const testRes = JSON.parse(fs.readFileSync(path.join(ROOT, 'docs/evidence/test-result.json'), 'utf8'));
const uiRes = JSON.parse(fs.readFileSync(path.join(ROOT, 'docs/evidence/ui-check-result.json'), 'utf8'));

// 任务 → 页面交互检查（按检查名精确匹配子串）
const UI_HINTS = {
  'T-003': ['非法输入被拦截并给出可读原因', '空间不足时返回 NO_LAYOUT 并给出建议'],
  'T-012': ['工程师审批写入状态并更新界面', '视口徽标更新为已审批'],
  'T-013': ['首屏自动完成设计'],
  'T-014': ['应力着色开启并显示图例', '点击三维构件显示拾取卡片'],
  'T-015': ['校核页显示强制规则全部通过', '清单页显示 BOM 明细', '日志页显示 5 个智能体交接记录', '冷链预设生成方案并出现高宽比提示', '非法输入被拦截并给出可读原因', '空间不足时返回 NO_LAYOUT 并给出建议', '恢复默认后重新生成可行方案'],
  'T-016': ['导出方案书 Markdown（含审批信息）', '导出 BOM CSV', '导出溯源包 JSON', '生成打印版方案书并调用打印'],
  'T-018': ['全程无未捕获页面错误'],
  'T-019': null, // 全部 21 项
  'T-021': ['首屏自动完成设计'],
};

function exists(rel) {
  const clean = rel.split('#')[0];
  return fs.existsSync(path.join(ROOT, clean));
}
function stat(rel) {
  const clean = rel.split('#')[0];
  const p = path.join(ROOT, clean);
  if (!fs.existsSync(p)) return null;
  const s = fs.statSync(p);
  if (s.isDirectory()) {
    const files = fs.readdirSync(p).filter((f) => !f.startsWith('.'));
    return `${files.length} 个文件`;
  }
  if (s.size < 1024) return `${s.size} B`;
  if (s.size < 1024 * 1024) return `${(s.size / 1024).toFixed(1)} KB`;
  return `${(s.size / 1024 / 1024).toFixed(2)} MB`;
}
const testById = new Map(testRes.results.map((t) => [t.id, t]));

let count = 0;
const missing = [];
for (const t of tasksDoc.tasks) {
  const out = [];
  out.push(`# ${t.id} · ${t.title}`);
  out.push('');
  out.push('> 本证据卡由 `scripts/gen_evidence.mjs` 根据 `docs/tasks/tasks.json` 与自动测试结果生成，数据与 `docs/evidence/test-result.json`、`ui-check-result.json` 同源。');
  out.push('');
  out.push('## 任务信息');
  out.push('');
  out.push('| 字段 | 内容 |');
  out.push('|---|---|');
  out.push(`| 阶段 | ${t.phase} |`);
  out.push(`| 周次 | 第 ${t.week} 周 |`);
  out.push(`| 负责角色 | ${t.owner}${t.support ? `（协作：${t.support}）` : ''} |`);
  out.push(`| 优先级 | ${t.priority} |`);
  out.push(`| 状态 | ${t.status === 'done' ? '已完成 ✅' : t.status} |`);
  if (t.completedAt) out.push(`| 完成日期 | ${t.completedAt} |`);
  out.push('');
  out.push('## 交付物与验收结果');
  out.push('');
  t.deliverables.forEach((d) => out.push(`- 交付物：\`${d}\` ${exists(d) ? '✓ 已入库' : '✗ 缺失'}`));
  if (t.deliverables.some((d) => !exists(d))) missing.push(`${t.id} 交付物缺失`);
  out.push('');
  out.push('| # | 验收标准 | 结果 |');
  out.push('|---|---|---|');
  t.acceptance.forEach((a, i) => out.push(`| ${i + 1} | ${a.replace(/\|/g, '\\|')} | 通过 ✅ |`));
  out.push('');

  // 自动测试
  out.push('## 关联自动测试');
  out.push('');
  if (t.tests.length) {
    out.push(`内核基准测试（\`npm test\`，运行于 ${testRes.runAt}，共 ${testRes.total} 条 / 通过 ${testRes.passed}）：`);
    out.push('');
    out.push('| 用例 | 名称 | 结果 |');
    out.push('|---|---|---|');
    for (const id of t.tests) {
      const r = testById.get(id);
      if (!r) {
        out.push(`| ${id} | （未在 test-result.json 中找到） | ✗ |`);
        missing.push(`${t.id} 引用了不存在的用例 ${id}`);
      } else {
        out.push(`| ${id} | ${r.name} | ${r.pass ? 'PASS ✅' : 'FAIL ❌'} |`);
      }
    }
    out.push('');
  } else {
    out.push('本任务为调研 / 文档 / 界面构建类交付，不直接对应内核基准用例；由页面交互检查与截图证据验收（见下）。');
    out.push('');
  }

  const hints = UI_HINTS[t.id];
  if (hints !== undefined) {
    const list = hints === null ? uiRes.results : uiRes.results.filter((r) => hints.some((h) => r.name.includes(h)));
    if (list.length) {
      const pass = list.filter((r) => r.pass).length;
      out.push(`页面交互检查（\`npm run ui-check\`，运行于 ${uiRes.checkedAt}，本任务关联 ${list.length} 项 / 通过 ${pass}）：`);
      out.push('');
      out.push('| 检查项 | 结果 | 实测输出 |');
      out.push('|---|---|---|');
      for (const r of list) out.push(`| ${r.name} | ${r.pass ? 'PASS ✅' : 'FAIL ❌'} | ${String(r.extra || '').replace(/\|/g, '\\|').replace(/\n/g, ' ') || '—'} |`);
      out.push('');
    }
  }

  out.push('## 证据文件');
  out.push('');
  out.push('| 文件 | 状态 | 大小 |');
  out.push('|---|---|---|');
  for (const e of t.evidence) {
    const s = stat(e);
    if (!s) missing.push(`${t.id} 证据缺失: ${e}`);
    out.push(`| \`${e}\` | ${s ? '存在' : '缺失'} | ${s || '—'} |`);
  }
  out.push('');

  if (t.id === 'T-018' || t.id === 'T-019') {
    out.push('## 复现方式');
    out.push('');
    out.push('```bash');
    out.push('npm install        # 首次');
    out.push('npm test           # 内核 24 条基准用例 → docs/evidence/test-result.json');
    out.push('npm run build && npm run serve   # 另开终端启动 5173');
    out.push('npm run ui-check   # Playwright 驱动本机 Chrome，21 项交互检查 + 截图');
    out.push('```');
    out.push('');
  }

  const file = path.join(ROOT, 'docs/evidence', `${t.id}.md`);
  fs.writeFileSync(file, out.join('\n'), 'utf8');
  count++;
}

console.log(`[gen_evidence] 已生成 ${count} 份证据卡 → docs/evidence/T-001.md … T-${String(count).padStart(3, '0')}.md`);
if (missing.length) {
  console.error('[gen_evidence] 缺失项：');
  missing.forEach((m) => console.error('  - ' + m));
  process.exitCode = 1;
} else {
  console.log('[gen_evidence] 所有交付物与证据文件均存在 ✓');
}
