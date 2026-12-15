# ADR-005：可追溯与人在回路——traceId 哈希 + 审批状态机 + 三件套导出

- 状态：已接受
- 日期：2026-12-15
- 决策人：P0、P3
- 关联：`design.md` 契约 5、`src/ui/report.js`

## 背景

课程与趋势报告都强调「安全可审计、智能体行为可校验可追溯、工程师最终审批」。如果只是界面上显示一堆数字，答辩时无法证明「这套结果来自这组输入与这版规则」；如果智能体可直接导出「审批版」方案书，则违反人在回路原则。

## 决策

1. **溯源编号**：`traceId = "RF-" + fnv1a(JSON(input.warehouse, pallet, palletsPerBay, handling, aisleWidth, targetPositions, maxLevels, preference, scheme.id, rulesVersion))`，输入/规则/方案任一变化即变化，可复现。
2. **审批状态机**：`pending_human_approval →（工程师填写姓名/岗位/勾选复核）→ approved`；切换方案、修改参数重新设计后自动回到待审批并提示。审批记录 `{approver, role, time, traceId, schemeId, schemeLabel}` 写入界面、方案书、打印版与溯源包。
3. **导出三件套**：方案书 Markdown、可打印 HTML（另存 PDF，带「待审批 / 已审批」旗标与审批章）、溯源包 JSON（输入、几何、校核中间量、BOM、决策日志、审批、规则目录）。BOM CSV 独立导出便于造价核对。
4. **失败不外泄**：失败结果不产出方案、不提供导出按钮，仅在日志与空态展示原因与建议。

## 备选方案

1. 只做前端展示不导出：答辩与评审无法带走证据。
2. 用时间戳当编号：不可由输入复算，无法验证「同输入同结果」。
3. 审批只做静态文字：无法区分「谁、何时、审的哪一版」。

## 后果

- 正面：答辩可现场复现同一 `traceId` 并导出完整证据链；满足「可审计追溯、人在回路」的课程与产业要求。
- 负面：审批仅存在于当前会话（无后端账号），刷新后不保留；已在 `spec.md` 明确不做账号与云端存储。
- 注意：`traceId` 依赖 `scheme.id`（推荐方案），切换方案不会改变 `traceId`，但溯源包内 `selectedScheme` 会记录当前所选方案；审批记录绑定具体 `schemeId`，切换方案即清空审批。
