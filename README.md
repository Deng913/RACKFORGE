# 智架工坊 RACKFORGE

> 模块化仓储货架智能设计系统 · 多智能体协同 · 人在回路 · 可审计追溯  
> 智能设计理论与应用课程期末大作业（真实生活 + 产业场景方向）

**在线体验**：https://rackforge-design.app.workbuddy.host/?sharecode=O73HH6MBR2
**GitHub 仓库**：https://github.com/Deng913/RACKFORGE

---

## 1. 这是什么

输入仓库净尺寸、托盘货物、搬运设备与目标库位数，**五个智能体**协同完成：

`需求解析 → 布局生成 → 结构校核 → 优化择优 → 合规评审 →（工程师审批）`

系统输出三维可交互货架方案、三套候选方案对比、逐项力学/规范校核、BOM 与造价估算、决策日志与可复现溯源包。适用场景：电商常温仓、制造业原料库、冷链周转仓、连锁门店后仓。

### 核心特性

| 模块 | 说明 |
|---|---|
| 🧠 多智能体流水线 | 5 个职责单一的确定性智能体（REQ / LAYOUT / CHECK / OPT / REVIEW），通过结构化 JSON 交接，界面上实时可视化协作过程 |
| 📐 规则即知识组件 | 16 条规则（`R-01`–`R-16`）与截面库、单价、系数集中在 `src/core/rules.js`，版本 `RACK-RULES-1.0.0`，可独立评审复用 |
| 📊 真实工程内核 | 冷弯 C 型横梁抗弯/抗剪/挠度、矩形空心立柱 GB 50017 b 类截面稳定与长细比、整架高宽比与顶部拉结、BOM 与造价模型 |
| ⚙️ 确定性优化 | 枚举全部【双排区块 × 层数 × 梁截面 × 柱截面】组合，按偏好（均衡 / 成本 / 安全）评分排序，产出推荐、成本最低、安全裕度最高等 3 套方案；同输入必得同结果 |
| 🧊 三维交互 | Three.js InstancedMesh 渲染上千货位；轴测/正视/侧视/俯视、层间展开、**应力着色**、点击构件查看截面与利用率 |
| 🔍 可追溯 | `traceId` 溯源编号 + 五步决策日志 + 交接数据 JSON + 一键导出溯源包（输入/校核/BOM/审批） |
| ✍️ 人在回路 | 工程师审批弹窗（姓名、岗位、复核确认）写入溯源包；切换方案或修改重算后审批自动失效；审批前后方案书带不同状态标识 |
| 📤 导出交付 | 方案书 Markdown、可打印 HTML（另存 PDF）、BOM CSV（带 BOM，Excel 直开）、溯源包 JSON |
| 🌐 一键演示 | 一句话自然语言需求解析回填表单；4 个场景预设；失败边界给出量化原因与改进建议 |

### 默认场景结果速览（电商常温仓 60×40×9 m，1200 托目标）

| 指标 | 推荐方案 A |
|---|---|
| 排布 | 5 个双排区块 / 10 排 × 21 组/排 × 3 层 = **1,260 托位**（达成 105%） |
| 主要截面 | 横梁 C140×60×2.5 · 立柱 U70×50×2.0 |
| 货架总高 / 高宽比 | 5.60 m / 5.09 |
| 最大承载力利用率 | **71.0%**（控制项：横梁抗弯） |
| 用钢量 / 造价 | 35.60 t（28.3 kg/托位）/ 35.12 万元（279 元/托位） |
| 评审结论 | 强制规则 6/6 通过，待工程师审批 |

> 同一场景切换「成本优先」会选 C120×50×2.5，造价降至 32.67 万元但利用率升至 99.1%；切换到「安全冗余」或重载原料库（单托 1.2 t）会升级为 C140×60×3.0，利用率降至 71.4%。偏好如何改变截面选型，可在界面上直观对比。

---

## 2. 快速开始（干净机器）

环境：Node.js ≥ 18（建议 20/22）。无需任何后端服务。

```bash
npm install          # 安装 three@0.160.0、esbuild、playwright-core（仅测试用）
npm run build        # 打包 dist/app.bundle.js 并组装 site/ 静态发布目录
npm test             # 24 条核心算法/流水线/边界测试（Node 直接运行）
npm run serve        # 本地预览 http://127.0.0.1:5173/
```

可选：`npm run ui-check` 用本机 Chrome 做 21 项真实页面交互冒烟测试（需已启动 `npm run serve`，截图写入 `docs/evidence/screenshots/`）；`npm run evidence` 依据任务清单与测试结果重新生成 24 份验收证据卡 `docs/evidence/T-0xx.md`。

> 也可以 `npm run build` 后直接双击 `site/index.html` 打开——打包产物为单文件 IIFE，无跨域模块加载依赖；或直接访问在线地址。
>
> **离线包**：`npm run pack:offline` 把 `site/` 打成 `dist/RACKFORGE-离线版.zip`（解压后双击 `index.html` 即可在无网络电脑上完整使用，含导出与打印）；已用 file:// 实测，见 `docs/evidence/screenshots/17_offline_file_protocol.png`。

---

## 3. 系统架构

```
┌──────────────────────── 交互前端 P2（浏览器） ────────────────────────┐
│ 设计任务书表单 / 一句话需求      三维视口（Three.js InstancedMesh）      │
│ 方案卡片 · 校核 · 清单 · 日志      应力着色 · 层间展开 · 构件拾取        │
└───────────────▲──────────────────────────────────┬──────────────────┘
                │ 渲染结构化结果                     │ 调用（纯函数）
┌───────────────┴──────────────────────────────────▼──────────────────┐
│                    多智能体编排器（Orchestrator）                      │
│  REQ 需求解析 → LAYOUT 布局生成 → CHECK 结构校核 → OPT 优化 → REVIEW   │
└───────────────┬─────────────────────────────────────────────────────┘
                │ 读取
┌───────────────▼─────────────────────────────────────────────────────┐
│            P1 设计内核（纯函数，可脱离界面单测）                        │
│  rules.js 规则库 → sections.js 截面 → layout.js 几何 → mechanics.js   │
│  校核 → bom.js 清单造价 → optimizer.js 枚举择优                         │
└─────────────────────────────────────────────────────────────────────┘
                │ 构建 / 部署（P3）
        esbuild 打包 → site/ 静态目录 → 在线发布
```

目录结构（详见 `docs/design/design.md`）：

```
rackforge/
├── index.html / assets/app.css / dist/app.bundle.js   # 可运行站点
├── src/
│   ├── core/      rules.js sections.js layout.js mechanics.js bom.js optimizer.js
│   ├── agents/    requirementAgent.js orchestrator.js
│   └── ui/        scene.js app.js report.js
├── tests/run_tests.mjs            # 24 条 Node 测试
├── scripts/       build.mjs serve.mjs ui_check.mjs gen_evidence.mjs gen_ppt.py gen_reports.py pack_offline.py
├── docs/          specs / design / tasks / evidence / review / handoffs / reports / presentation
├── 项目说明.md · README.md · LICENSE
```

---

## 4. 多智能体协作

| 智能体 | 角色 | 输入 | 输出 | 诉求 |
|---|---|---|---|---|
| `REQ` 需求解析 | P0 | 表单/自然语言 | 归一化需求 + 几何派生常量 | 边界校验，非法即终止，不静默截断 |
| `LAYOUT` 布局生成 | P1 | 几何常量 | 可布置上限（组数/区块/层数）与容量极限 | 空间放不下给量化原因 |
| `CHECK` 结构校核 | P1 | 布局 × 截面库 | 弯曲/挠度/抗剪/稳定/长细比利用率 | 全部中间量可追溯 |
| `OPT` 优化决策 | P1 | 可行组合 | 按偏好评分的 3 套方案 | 确定性、无随机 |
| `REVIEW` 合规评审 | P4 | 仅结构化结果 | 强制规则通过数、提示项、审批结论 | 只审不改，移交人工门禁 |

- **交接原则**：智能体之间只通过结构化产物（对象/JSON）交接，不依赖聊天记录；每个智能体的交接数据写入 `trace` 并在「日志」页可展开查看。
- **失败门禁**：任一智能体失败即终止，下游智能体不会在缺失前序产物时继续执行。
- **人在回路**：`REVIEW` 结论为 `pending_human_approval`，需工程师在系统内点击「工程师审批」→ 填写姓名/岗位/勾选复核确认 → 审批记录写入界面与溯源包。

> 团队自身的多人多 Agent 协同开发流程（P0–P4 角色卡、G1/G2/G3 门禁、分支与提交约定、证据归档）见 `docs/handoffs/`、`docs/tasks/tasks.json`、`docs/evidence/`。

---

## 5. 文档导航（课程交付物对齐）

| 文档 | 内容 |
|---|---|
| `项目说明.md` | 目标、铁律、团队、资料位置 |
| `docs/specs/spec.md` | 需求规格：使用者、能做成什么、明确不做、失败边界、成功判据 |
| `docs/specs/refs.md` | 参考与竞品分析（5 个对象及其与本项目的差异） |
| `docs/design/design.md` | 架构、模块边界、接口契约（含字段表）、状态与数据 |
| `docs/design/rules.md` | 设计规则库（16 条规则、截面库、单价、边界） |
| `docs/design/adr/` | 5 篇架构决策记录（为何这么选） |
| `docs/tasks/tasks.json` | 任务清单（唯一真相，含验收步骤与证据） |
| `docs/evidence/` | 24 份任务验收证据卡 `T-001.md…T-024.md` + 测试结果 + 真实交互截图 + 导出样例 |
| `docs/review/2026-12-15.md` | 独立评审记录（带文件行号、严重度、修复状态） |
| `docs/handoffs/` | 交接记录（启动会 / 集成验收） |
| `docs/tests.md` | 测试策略与 24 条基准用例清单 |
| `docs/deploy.md` | 干净机器部署与发布说明 |
| `docs/presentation/` | 答辩 PPT 与演示脚本 |
| `docs/reports/` | 4 份组员个人设计报告（Word） |

---

## 6. 在线地址与管理

- 在线系统：https://rackforge-design.app.workbuddy.host/?sharecode=O73HH6MBR2
- 已发布应用可在 **设置—数据管理—应用** 中管理（查看/下线）。

## 7. 团队分工（4 人）

| 角色 | 职责 | 独立产物 |
|---|---|---|
| P0 主控/架构 | 契约、任务拆解、门禁、合入、答辩与终审 | `spec.md`、`design.md`、`tasks.json`、ADR-001/003/005、`docs/presentation/` |
| P1 设计内核 | 规则、几何、校核、优化、BOM、测试 | `src/core/*`、`tests/` |
| P2 交互前端 | 三维场景、任务书、结果面板、导出/审批交互 | `src/ui/*`、`assets/app.css`、`index.html` |
| P3 平台与数据 | 构建部署、可观测性、导出/溯源包、文档站 | `scripts/*`、`docs/deploy.md`、`docs/evidence/*` |
| P4 独立评审 | 由 P0/P3 在里程碑轮值，只审不改 | `docs/review/*` |

## 8. 依据与声明

- 依据：GB/T 27924-2011《工业货架 规格尺寸与额定载荷》；GB 50017-2017《钢结构设计标准》（简化静态校核）；FEM 9.831 / 行业通行横梁式托盘货架设计惯例。
- 声明：本系统用于课程项目方案比选与教学演示，采用简化力学模型；实际工程须由持证结构工程师按现行规范及厂家载荷表复核，本系统输出不替代正式设计文件。
- 许可：MIT（见 `LICENSE`）。

---

## 9. 仓库与提交规范（GitHub）

- **分支**：`main` 为可交付主线；每次改动以任务号开头提交，例如 `T-018 test(core): 补充 24 条内核基准用例与结果落盘`。
- **提交类型**：`feat` 功能 / `fix` 缺陷 / `test` 测试 / `docs` 文档 / `chore` 构建与配置。
- **合入规则**：G1/G2/G3 门禁通过才合入；`npm test` 未全过不得合入 `src/core`；`docs/evidence/` 中的测试结果与截图随对应提交一并更新。
- **推送到 GitHub**（首次需在 GitHub 网页新建空仓库，不要勾选 README/.gitignore/License）：

```bash
cd rackforge
git remote add origin https://github.com/<你的用户名>/rackforge.git
git branch -M main
git push -u origin main
```

- 推送成功后，把本 README 顶部「在线地址」与仓库链接一并填入课程提交表。
- 可选：仓库 Settings → Pages 选择 `gh-pages` 分支（把 `npm run build` 生成的 `site/` 内容推到该分支）即可获得 GitHub Pages 镜像地址。
