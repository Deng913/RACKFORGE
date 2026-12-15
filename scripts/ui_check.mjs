/**
 * 交互冒烟测试（可选）：使用本机 Chrome + playwright-core 驱动真实页面
 * 运行：node scripts/ui_check.mjs
 * 产出：docs/evidence/screenshots/*.png 以及控制台结果
 */
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const shotDir = path.join(root, 'docs', 'evidence', 'screenshots');
const downloadDir = path.join(root, 'docs', 'evidence', 'exports');
fs.mkdirSync(shotDir, { recursive: true });
fs.mkdirSync(downloadDir, { recursive: true });

const CHROME = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const BASE = process.env.RF_URL || 'http://127.0.0.1:5173/';
const results = [];
const ok = (name, cond, extra = '') => {
  results.push({ name, pass: !!cond, extra });
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? ' — ' + extra : ''}`);
};

const browser = await chromium.launch({
  executablePath: CHROME,
  headless: true,
  args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--disable-gpu', '--force-device-scale-factor=1']
});
const context = await browser.newContext({ viewport: { width: 1600, height: 950 }, acceptDownloads: true });
const page = await context.newPage();
const pageErrors = [];
page.on('pageerror', (e) => pageErrors.push(e.message));
page.on('console', (m) => {
  if (m.type() === 'error') pageErrors.push('console: ' + m.text());
});

const state = () => page.evaluate(() => {
  const s = window.__rackforge.state;
  return {
    ok: s.result?.ok ?? null,
    running: s.running,
    code: s.result?.code || null,
    activeIdx: s.activeIdx,
    tab: s.tab,
    approval: s.approval,
    schemes: s.result?.ok ? s.result.schemes.map((x) => ({ tag: x.tag, label: x.label, pos: x.layout.positions, cost: x.bom.totalCost })) : [],
    warnings: s.result?.ok ? s.result.schemes[0].warnings : [],
    traceId: s.result?.traceId || null
  };
});
const waitIdle = async () => {
  await page.waitForFunction(() => {
    const s = window.__rackforge?.state;
    return s && !s.running && s.result;
  }, null, { timeout: 12000 });
  await page.waitForTimeout(350);
};
const shot = async (name) => page.screenshot({ path: path.join(shotDir, name) });
const pressMeta = async () => page.evaluate(() => window.__rackforge.state.result?.summary || null);

await page.goto(BASE, { waitUntil: 'networkidle' });
await page.waitForTimeout(1500);
let s = await state();
ok('首屏自动完成设计', s.ok === true && s.schemes.length === 3, `${s.traceId} / ${s.schemes.length} schemes`);
await shot('01_initial_overview.png');

// ---- 标签页 ----
await page.click('#tabs button[data-tab="checks"]');
await page.waitForTimeout(200);
const checksText = await page.textContent('#tabContent');
ok('校核页显示强制规则全部通过', /6\/6/.test(checksText) && checksText.includes('横梁抗弯强度'), '');
await shot('02_checks.png');

await page.click('#tabs button[data-tab="bom"]');
await page.waitForTimeout(200);
const bomText = await page.textContent('#tabContent');
ok('清单页显示 BOM 明细', bomText.includes('工程量清单') && bomText.includes('立柱') && bomText.includes('横梁'));
await shot('03_bom.png');

await page.click('#tabs button[data-tab="log"]');
await page.waitForTimeout(200);
const logText = await page.textContent('#tabContent');
ok('日志页显示 5 个智能体交接记录', (logText.match(/完成/g) || []).length >= 5 && logText.includes(s.traceId));
await shot('04_agent_log.png');

// ---- 方案切换 ----
await page.click('#tabs button[data-tab="scheme"]');
await page.waitForTimeout(150);
await page.click('.scheme-card[data-scheme="1"]');
await page.waitForTimeout(700);
s = await state();
ok('切换方案 B 生效', s.activeIdx === 1, `scheme=${JSON.stringify(s.schemes[1])}`);
await page.click('.scheme-card[data-scheme="0"]');
await page.waitForTimeout(500);

// ---- 应力着色 ----
await page.click('#btnStress');
await page.waitForTimeout(600);
ok('应力着色开启并显示图例', await page.evaluate(() => window.__rackforge.state.stress === true && !document.querySelector('.stress-legend').hidden && !!document.querySelector('.stress-legend')));
await shot('05_stress_coloring.png');
await page.click('#btnStress');
await page.waitForTimeout(400);

// ---- 层间展开 ----
await page.evaluate(() => {
  const el = document.querySelector('#explodeRange');
  el.value = '0.75';
  el.dispatchEvent(new Event('input', { bubbles: true }));
});
await page.waitForTimeout(600);
await shot('06_exploded_layers.png');
await page.evaluate(() => {
  const el = document.querySelector('#explodeRange');
  el.value = '0';
  el.dispatchEvent(new Event('input', { bubbles: true }));
});
await page.waitForTimeout(400);

// ---- 正视视角 ----
await page.click('#viewSeg [data-view="front"]');
await page.waitForTimeout(750);
await shot('07_front_view.png');
await page.click('#viewSeg [data-view="reset"]');
await page.waitForTimeout(650);

// ---- 构件拾取（点击画布中央） ----
const box = await page.locator('#sceneCanvas').boundingBox();
await page.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.56);
await page.waitForTimeout(500);
const pickVisible = await page.evaluate(() => !document.querySelector('#pickCard').hidden);
ok('点击三维构件显示拾取卡片', pickVisible, pickVisible ? (await page.textContent('#pickCard')).replace(/\s+/g, ' ').trim().slice(0, 60) : '未命中（尽力而为）');
if (pickVisible) await shot('08_member_pick.png');

// ---- 冷库预设（含高宽比提示） ----
await page.click('.preset[data-preset="coldchain"]');
await waitIdle();
s = await state();
ok('冷链预设生成方案并出现高宽比提示', s.ok === true && s.warnings.length >= 1, s.warnings[0] || '');
await shot('09_coldchain_warning.png');
await page.click('#tabs button[data-tab="checks"]');
await page.waitForTimeout(250);
await shot('09b_coldchain_checks.png');

// ---- 自然语言解析 ----
await page.click('#tabs button[data-tab="scheme"]');
await page.fill('#nlInput', '长50米宽30米高8米，存600托1200×1000×1400的托盘，单托800kg，用前移式叉车，安全优先');
await page.click('#btnParse');
await page.waitForTimeout(300);
const parsed = await page.inputValue('[data-field="warehouse.length"]');
const parsed2 = await page.inputValue('[data-field="targetPositions"]');
const prefActive = await page.evaluate(() => document.querySelector('#prefSeg button.active')?.dataset.pref);
ok('一句话需求解析并回填表单', parsed === '50' && parsed2 === '600' && prefActive === 'safety', `length=${parsed}, target=${parsed2}, pref=${prefActive}`);
await shot('10_nl_parsed.png');
await page.click('#btnRun');
await page.waitForTimeout(120);
await page.waitForFunction(() => {
  const s = window.__rackforge.state;
  return s && !s.running && s.result;
}, null, { timeout: 12000 });
await page.waitForTimeout(300);
s = await state();
ok('按解析后的需求重新运行成功', s.ok === true, `warnings=${s.warnings.length}`);

// ---- 审批流程 ----
await page.click('[data-action="approve"]');
await page.waitForSelector('#approvalForm');
await shot('11_approval_modal.png');
await page.fill('#approverName', '张工');
await page.check('#approverConfirm');
await page.click('#approvalForm button[type="submit"]');
await page.waitForTimeout(400);
s = await state();
ok('工程师审批写入状态并更新界面', s.approval?.approved === true && s.approval?.approver === '张工', s.approval?.traceId || '');
const badgeText = await page.textContent('#vpHead');
ok('视口徽标更新为已审批', badgeText.includes('已审批'));
await shot('12_approved.png');
await page.click('#tabs button[data-tab="log"]');
await page.waitForTimeout(250);
await shot('13_approved_log.png');

// ---- 导出文件 ----
const dl = async (selector, name) => {
  const [download] = await Promise.all([page.waitForEvent('download'), page.click(selector)]);
  const file = path.join(downloadDir, name);
  await download.saveAs(file);
  return { file, suggested: download.suggestedFilename() };
};
const md = await dl('[data-action="export-md"]', '方案书.md');
const mdText = fs.readFileSync(md.file, 'utf8');
ok('导出方案书 Markdown（含审批信息）', mdText.includes('已审批') && mdText.includes('智架工坊 RACKFORGE · 方案设计书') && mdText.length > 2500, `${md.suggested} / ${mdText.length} chars`);
const csv = await dl('[data-action="export-csv"]', 'BOM.csv');
const csvText = fs.readFileSync(csv.file, 'utf8');
ok('导出 BOM CSV', csvText.includes('立柱') && csvText.includes('合计') && csvText.split('\n').length >= 8, `${csv.suggested} / ${csvText.split('\n').length} lines`);
const json = await dl('[data-action="export-json"]', '溯源包.json');
const pkg = JSON.parse(fs.readFileSync(json.file, 'utf8'));
ok('导出溯源包 JSON', pkg.schema === 'rackforge.trace/1.0' && pkg.approval.approved === true && pkg.trace.length === 5 && !!pkg.selectedScheme.checks, `${json.suggested}`);

// ---- 打印版方案书（拦截 window.print） ----
await page.evaluate(() => { window.__printed = false; window.print = () => { window.__printed = true; }; });
await page.click('[data-action="print"]');
await page.waitForTimeout(300);
const printed = await page.evaluate(() => ({ printed: window.__printed, len: document.querySelector('#printRoot').innerHTML.length, hasStamp: document.querySelector('#printRoot').innerHTML.includes('p-stamp') }));
ok('生成打印版方案书并调用打印', printed.printed && printed.len > 3000 && printed.hasStamp, `${printed.len} chars`);

// ---- 规则库弹窗 ----
await page.click('#btnRules');
await page.waitForSelector('.rules-table');
const rulesRows = await page.locator('.rules-table tbody tr').count();
ok('规则库弹窗展示 16 条规则', rulesRows === 16, `rows=${rulesRows}`);
await shot('14_rules_modal.png');
await page.keyboard.press('Escape');
await page.waitForTimeout(200);

// ---- 失败路径：目标超出范围 ----
await page.click('#tabs button[data-tab="scheme"]').catch(() => {});
await page.evaluate(() => { document.querySelector('#tabs button[data-tab="scheme"]').disabled = false; });
await page.click('#tabs button[data-tab="scheme"]');
await page.fill('[data-field="targetPositions"]', '99999');
await page.click('#btnRun');
await page.waitForTimeout(120);
await page.waitForFunction(() => {
  const s = window.__rackforge.state;
  return s && !s.running && s.result;
}, null, { timeout: 12000 });
await page.waitForTimeout(300);
s = await state();
const emptyText = await page.textContent('#vpEmpty');
ok('非法输入被拦截并给出可读原因', s.ok === false && s.code === 'INVALID_INPUT' && emptyText.includes('未找到可行方案'), `code=${s.code}`);
await shot('15_invalid_input.png');

// ---- 恢复默认 ----
await page.click('#btnReset');
await page.waitForTimeout(450);
s = await state();
ok('恢复默认后重新生成可行方案', s.ok === true && s.traceId === 'RF-b3d7cb10', s.traceId || '');

// ---- 空间不足失败路径 ----
await page.fill('[data-field="warehouse.length"]', '10');
await page.fill('[data-field="warehouse.depth"]', '10');
await page.click('#btnRun');
await page.waitForTimeout(120);
await page.waitForFunction(() => {
  const s = window.__rackforge.state;
  return s && !s.running && s.result;
}, null, { timeout: 12000 });
await page.waitForTimeout(300);
s = await state();
ok('空间不足时返回 NO_LAYOUT 并给出建议', s.ok === false && s.code === 'NO_LAYOUT', `code=${s.code}`);
await shot('16_no_layout.png');

ok('全程无未捕获页面错误', pageErrors.length === 0, pageErrors.join(' | ').slice(0, 300));

const failed = results.filter((r) => !r.pass);
console.log(`\n=== UI CHECK: ${results.length - failed.length}/${results.length} passed ===`);
fs.writeFileSync(
  path.join(root, 'docs', 'evidence', 'ui-check-result.json'),
  JSON.stringify({ checkedAt: new Date().toISOString(), base: BASE, results }, null, 2)
);
await browser.close();
process.exit(failed.length ? 1 : 0);
