# 技术方案：智架工坊 RACKFORGE

> 只写到「模块之间怎么配合、规则在哪执行」这一层；字段命名与契约在第 0 周冻结，改动须走变更审批（见文末）。

## 一页架构

```
用户输入（表单 / 自然语言 / 预设）
   │
   ▼
[P2 界面] ──调用纯函数──▶ [多智能体编排器]
                              │
        ┌─────────────────────┼──────────────────────┐
        ▼                     ▼                      ▼
   [P1 设计内核：规则 → 几何 → 校核 → BOM → 优化]     │
        │                     │                      │
        └─────────── 结构化结果（schemes / review / trace）
                              │
   [P2 界面] ◀────────────────┘
     │  ├─ Three.js 三维视口（只读 layout + 截面）
     │  ├─ 右侧方案 / 校核 / 清单 / 日志
     │  └─ 审批弹窗 → 导出方案书 / BOM CSV / 溯源包 / 打印
     ▼
[P3 平台]  build.mjs → dist + site/ → 静态托管发布
```

- 所有计算发生在 `src/core/` 纯函数与 `src/agents/orchestrator.js` 中，不依赖 DOM / Three.js，可在 Node 中直接单测。
- 界面层不重算几何、力学与造价；渲染层只读 `layout` 与截面参数。

## 模块与边界

| 模块 | 负责人 | 目录边界 | 职责 | 明确不做 |
|---|---|---|---|---|
| 规则库 | P1（P0 审） | `src/core/rules.js`、`docs/design/rules.md` | 16 条规则、截面库、系数、单价、输入范围、偏好权重 | 不含算法实现；不随界面改动而改 |
| 设计内核 | P1 | `src/core/sections.js` `layout.js` `mechanics.js` `bom.js` `optimizer.js` | 截面特性、几何推导、布局生成、力学/稳定校核、BOM 与造价、组合枚举与评分 | 不碰 DOM/Three.js；不生成自然语言文案（文案由界面按结果拼装） |
| 智能体编排 | P1 | `src/agents/requirementAgent.js` `orchestrator.js` | 需求解析/校验、流水线编排、评审汇总、`traceId`、决策日志 | 不访问网络、不调用 LLM、不做随机采样 |
| 交互前端 | P2 | `src/ui/app.js` `index.html` `assets/app.css` | 状态管理、表单、标签页、审批弹窗、导出动作 | 不算几何/造价；不直接改 `schemes` 数据 |
| 三维视口 | P2 | `src/ui/scene.js` | Three.js 渲染、视角、层间展开、应力着色、拾取 | 不参与校核计算；层间展开仅影响显示 |
| 报告导出 | P2/P3 | `src/ui/report.js` | 方案书 Markdown / 打印 HTML / 溯源包 JSON | 不修改结果对象；只读结构化结果 |
| 平台与数据 | P3 | `scripts/`、`docs/deploy.md`、`docs/evidence/` | 构建、静态目录、部署、测试与证据归档、可观测性 | 不引入后端、数据库与账号体系 |

## 接口契约

### 契约 1：输入需求对象（P2 → 编排器 / REQ）

```json
{
  "sceneName": "电商常温仓 · 托盘存储区",
  "warehouse": { "length": 60000, "depth": 40000, "clearHeight": 9000 },
  "pallet": { "length": 1200, "width": 1000, "height": 1500, "weight": 1000 },
  "palletsPerBay": 2,
  "handling": "reach",
  "aisleWidth": 3200,
  "targetPositions": 1200,
  "maxLevels": 6,
  "preference": "balanced"
}
```

| 字段 | 类型 | 单位 | 必填 | 取值范围 | 说明 |
|---|---|---|---|---|---|
| sceneName | string | — | 否 | ≤ 40 字符 | 场景名称，缺省用默认名 |
| warehouse.length | number | mm | 是 | 5000–300000 | 库区可用长度（沿排方向） |
| warehouse.depth | number | mm | 是 | 5000–200000 | 库区可用进深（跨排方向） |
| warehouse.clearHeight | number | mm | 是 | 3000–30000 | 库区净高 |
| pallet.length | number | mm | 是 | 600–2000 | 托盘长（沿横梁方向） |
| pallet.width | number | mm | 是 | 600–2000 | 托盘宽（沿进深方向） |
| pallet.height | number | mm | 是 | 300–3000 | 含托盘货物高度 |
| pallet.weight | number | kg | 是 | 50–5000 | 单托额定重量 |
| palletsPerBay | int | 托/跨 | 是 | 1 或 2 | 每跨托盘数 |
| handling | string | — | 是 | reach / counterbalance / stacker / manual | 搬运设备，决定默认通道宽度 |
| aisleWidth | number | mm | 是 | 1500–8000 | 通道宽度（缺省按设备取值） |
| targetPositions | int | 托 | 是 | 1–50000 | 目标库位数 |
| maxLevels | int | 层 | 是 | 1–8 | 层数上限（用户约束） |
| preference | string | — | 是 | balanced / cost / safety | 优化偏好 |

越界/非法值 → REQ 失败，返回可读错误列表，不静默截断。

### 契约 2：几何派生对象 `geo`（P1 internal → 编排器 / 界面）

```json
{
  "beamLength": 2700, "rackDepth": 1100, "bayPitch": 2790, "levelPitch": 1850,
  "baysPerRow": 21, "maxLevels": 4, "maxBlocks": 6, "aisleWidth": 3200,
  "aisleName": "前移式叉车", "palletsPerBay": 2
}
```
（另含 `uprightAlongRow`、`levelHeights`、`usableLength`、`usableHeight`、`usableDepth`，供渲染与诊断。）

### 契约 3：方案对象 `Scheme`（P1 → P2）

```json
{
  "id": "B5-L3-C140x60x2.5-U70x50x2.0",
  "tag": "recommended",
  "label": "均衡推荐",
  "layout": {
    "blocks": 5, "rows": 10, "baysPerRow": 21, "levels": 3,
    "framesPerRow": 22, "totalFrames": 220, "uprights": 440, "beams": 1260,
    "positions": 1260, "rackHeight": 5600, "usedLength": 58680, "usedDepth": 30400,
    "heightDepthRatio": 5.09, "needsTopTie": false, "braceTiers": 4
  },
  "beam": { "id": "C140x60x2.5", "label": "C140×60×2.5", "A": 650, "I": 1989635, "W": 28423, "webArea": 337.5 },
  "upright": { "id": "U70x50x2.0", "label": "U70×50×2.0", "A": 464, "Imin": 193819, "i": 20.44 },
  "beamResult": { "sigma": 145.6, "delta": 6.13, "tau": 18.2, "utilBend": 0.710, "utilDefl": 0.454, "utilShear": 0.151, "ok": true },
  "uprightResult": { "N": 38867, "lambda": 90.5, "phi": 0.618, "capacity": 58750, "util": 0.662, "ok": true },
  "maxUtil": 0.710,
  "warnings": [],
  "checks": [
    { "id": "beam-bend", "rule": "R-09", "name": "横梁抗弯强度", "valueText": "145.6 MPa", "limitText": "≤ 205 MPa", "util": 0.710, "ok": true, "calc": "…" }
  ],
  "bom": {
    "items": [ { "key": "upright", "name": "立柱", "spec": "U70×50×2.0 · H=5600 mm", "qty": 440, "unit": "根", "unitWeight": 20.4, "totalWeight": 8976.0, "unitPrice": 9.8, "pricing": "weight", "cost": 87964.8 } ],
    "totalWeight": 35602.3, "totalCost": 351226.6, "costPerPosition": 278.8, "steelPerPosition": 28.3
  },
  "metrics": { "positions": 1260, "targetPositions": 1200, "targetRatio": 1.05, "volumeUtilization": 0.105, "floorUtilization": 0.743, "steelPerPosition": 28.3, "costPerPosition": 278.8, "maxUtil": 0.710 }
}
```

> 数值以测试/实际运行为准；上例用于说明字段结构与量纲（mm / N / MPa / kg / 元）。

| 字段 | 说明 |
|---|---|
| tag | `recommended` / `cheapest` / `safest` / `alternative` |
| layout.positions | 库位容量，恒等于 `blocks × 2 × baysPerRow × levels × palletsPerBay` |
| layout.needsTopTie | 高宽比 > 6.0 时为 true，BOM 自动增加 `topTie` |
| beamResult.utilDefl | 采用标准值（不含 1.25 动力系数）计算；其余强度项采用设计值 |
| checks[].warn | 仅提示项（R-13 高宽比）为 true；`warn === undefined` 的项计入评审强制规则数 |
| bom.items[].pricing | `weight`（元/kg）或 `piece`（元/件） |
| metrics.floorUtilization | 布局占用面积（usedLength × usedDepth）/ 库区面积 |

### 契约 4：流水线结果（编排器 → P2）

```json
{
  "ok": true,
  "traceId": "RF-b3d7cb10",
  "rulesVersion": "RACK-RULES-1.0.0",
  "generatedAt": "2026-12-15T10:30:00.000Z",
  "requirement": { },
  "geo": { },
  "preference": { "key": "balanced", "name": "均衡推荐", "safetyWeight": 0.9, "utilSoftCap": 0.92 },
  "schemes": [ ],
  "summary": { "layoutsEvaluated": 5, "combosEvaluated": 150, "feasibleLayouts": 5, "totalFeasibleSchemes": 5, "maxPositions": 2016, "skipped": 0 },
  "review": {
    "verdict": "pending_human_approval", "verdictText": "待工程师审批",
    "mandatoryCount": 6, "passedCount": 6, "failed": [], "warnings": [ "…" ],
    "approvalRequired": true
  },
  "trace": [
    { "seq": 1, "code": "REQ", "agentName": "需求解析智能体", "owner": "P0", "status": "done", "title": "需求解析与边界校验", "summary": "…", "data": { } }
  ]
}
```

失败返回：

```json
{ "ok": false, "code": "INVALID_INPUT | NO_LAYOUT | NO_SECTION", "reason": "可读原因", "details": ["可读细节"], "schemes": [], "trace": [ ] }
```

约定：
- `schemes[0]` 恒为推荐方案（`tag === "recommended"`）；最多 3 个，按 推荐 → 成本最低 → 安全裕度最高 → 备选 去重补足。
- 所有候选必须满足 `positions ≥ targetPositions` 且 `maxUtil ≤ preference.utilSoftCap`。
- 失败时 `trace` 最后一条 `status === "failed"`，其后的智能体 `code` 不得出现在 `trace` 中。

### 契约 5：溯源包（导出 JSON）

```json
{
  "schema": "rackforge.trace/1.0",
  "traceId": "RF-b3d7cb10",
  "rulesVersion": "RACK-RULES-1.0.0",
  "generatedAt": "…", "exportedAt": "…",
  "approval": { "approved": true, "approver": "张工", "role": "结构工程师", "time": "…", "traceId": "…", "schemeId": "…", "schemeLabel": "…", "schemeLetter": "A" },
  "input": { }, "geo": { }, "preference": { },
  "selectedScheme": { "id": "…", "beam": { }, "upright": { }, "layout": { }, "metrics": { }, "checks": [ ], "warnings": [ ], "bom": { } },
  "alternatives": [ { "letter": "B", "id": "…", "positions": 1512, "totalCost": 421471.9 } ],
  "review": { }, "trace": [ ], "ruleCatalog": [ ]
}
```

### 契约变更流程

任何 schema 修改 → 在 `docs/handoffs/` 记录变更申请（改什么、影响谁、谁批准）→ P0 批准 → 更新本文件与 `tasks.json` → 通知所有受影响方。**未走流程的 schema 改动，在合并时打回。**

## 关键算法说明（实现索引）

| 内容 | 位置 | 要点 |
|---|---|---|
| 截面特性 | `src/core/sections.js` | C 型梁：`I = t·h³/12 + 2·b·t·(h/2−t/2)²`，`W = I/(h/2)`；矩形空心柱取弱轴 `Imin`；GB 50017 b 类稳定系数 φ(λ) |
| 几何推导 | `src/core/layout.js` | 见 `rules.md` R-01–R-08；`validateInput` 先校验后归一化 |
| 横梁校核 | `src/core/mechanics.js` `checkBeam` | 简支梁均布荷载；设计值含 1.25 动力系数；挠度用标准值 |
| 立柱校核 | `src/core/mechanics.js` `checkUpright` | 最不利内柱：每层承担 1 托荷载/2；计算长度取层间节距，K=1.0；`N/(φAf) ≤ 1` |
| 枚举与评分 | `src/core/optimizer.js` | 枚举 `blocks ∈ [1, maxBlocks]` × `levels ∈ [1, maxLevels]` × 梁截面 × 柱截面；每个布局保留满足利用率软上限的最低造价组合；`score = cost × (1 + safetyWeight × maxUtil²)` |
| 编排 | `src/agents/orchestrator.js` | 5 个 trace 条目；`traceId = "RF-" + fnv1a(canonical(input, scheme.id, rulesVersion))` |
| 三维 | `src/ui/scene.js` | 每类构件一个 `InstancedMesh`；`instanceId → info[]` 支持射线拾取；应力着色仅重算实例颜色 |
| 导出 | `src/ui/report.js` | Markdown / 打印 HTML / 溯源包；BOM CSV 在 `src/core/bom.js` |

## 状态与数据

- **存储**：无后端、无数据库、无账号。页面状态保存在内存 `state`（输入、结果、当前方案、审批、标签页、应力/展开开关）。
- **文件**：`site/` 为构建产物（`index.html` + `assets/app.css` + `dist/app.bundle.js`），可被任意静态服务器托管。
- **结果缓存**：不缓存；每次点击重新以纯函数计算（毫秒级），保证与当前输入一致。
- **审批状态**：`state.approval = { approved, approver, role, time, traceId, schemeId, schemeLabel, schemeLetter }`；仅在当前会话内存中存在，随导出写入 Markdown/打印 HTML/溯源包。切换方案或重新设计时清空并提示。
- **可观测性**：`docs/evidence/test-result.json`、`ui-check-result.json`、`test-run.log`、`docs/evidence/exports/` 保存最近一次验证结果。

## 待定项

| 待定内容 | 需要什么实测才能定 | 负责人 |
|---|---|---|
| 是否接入真实大模型 API 做需求解析/方案解说 | 可复现性与评审口径评估（当前规则解析已覆盖 9 类字段） | P3 提议，P0 定 |
| 增加第二品类（驶入式/阁楼） | 用户访谈 + 规则库扩展工作量评估 | P1 |
| 厂家真实截面库与单价替换 | 企业提供脱敏价格与载荷表 | P3 |
