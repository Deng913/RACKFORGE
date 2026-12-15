# 测试策略与用例清单

> 三层验证：**内核基准测试（24 条，纯函数、无浏览器）→ 页面交互冒烟（21 项，真实 Chrome）→ 人工视觉复核（16 张截图）**。所有结果落盘到 `docs/evidence/`，任务与用例的对应关系见 `docs/tasks/tasks.json` 与 `docs/evidence/T-0xx.md`。

## 1. 如何运行

```bash
npm install
npm test                      # 24 条内核用例 → docs/evidence/test-result.json + test-run.log
npm run build && npm run serve   # 终端 A：本地 5173
npm run ui-check              # 终端 B：21 项页面交互检查 + 截图 + 导出样例 → docs/evidence/
npm run evidence              # 重新生成 24 份任务证据卡 docs/evidence/T-0xx.md
```

- 内核测试：Node ≥ 18（实测 v22.23.4），零测试框架依赖，自写 `assert` + 汇总；任一用例失败进程以非零码退出。
- 页面检查：`playwright-core` 驱动本机已安装 Chrome（`C:/Program Files/Google/Chrome/Application/chrome.exe`），无头模式启用 swiftshader 软件 WebGL；**需先启动 `npm run serve`**。
- 最近一次结果：内核 **24/24 PASS**（2026-12-15T10:30:52Z），页面 **21/21 PASS**（2026-12-15T10:29:12Z），全程 0 个未捕获页面错误。

## 2. 内核基准用例（tests/run_tests.mjs）

| 用例 | 名称 | 验证点 / 关键断言 |
|---|---|---|
| T-01 | 默认输入校验通过，几何常量符合规则库 | `validateInput(DEFAULT_INPUT).ok`；规则常量与 `rules.js` 一致 |
| T-02 | 每跨 1 托时横梁长度 = 1×L + 2×100，进深 = 托盘宽 + 100 | 改变 `palletsPerBay` 后 R-01/R-02 仍成立 |
| T-03 | 默认荷载下 C140×60×2.5 横梁抗弯/挠度/抗剪均通过 | σ=145.6 MPa、δ=6.13 mm、τ=18.2 MPa；util 0.710/0.454/0.151 |
| T-04 | 薄弱截面 C100×50×2.0 在默认荷载下被校核拦截 | σ≈319.9 MPa > 205 MPa，`checkBeam.ok === false` |
| T-05 | GB 50017 b 类截面稳定系数随长细比增大而降低 | φ(λ) 单调递减，λ=90.5 → φ≈0.618 |
| T-06 | 默认流水线成功，产出 3 个方案且决策链完整 | `traceId=RF-b3d7cb10`；5 个节点均有 trace 记录 |
| T-07 | 推荐方案容量公式自洽且不低于目标 | 1260 = 5×2×21×3×2 ≥ 1200 |
| T-08 | 推荐方案几何不超出库区边界 | `usedLength ≤ 库长`、`usedDepth ≤ 库宽`、`rackHeight + 300 ≤ 净高` |
| T-09 | BOM 数量、重量、造价与几何一致 | 7 类构件明细求和 = 总重 35602.3 kg / 总造价 ¥351,226.6 |
| T-10 | 成本优先降低造价但利用率升高 | cost 偏好成本 < 均衡，`maxUtil` ↑ |
| T-11 | 安全冗余提升安全裕度（重载原料库场景） | safety 偏好 `maxUtil` 更低 |
| T-12 | 高宽比超 6.0 时自动配置顶部拉结并写入评审提示 | 比例 > 6.0 → 拉结件计入 BOM 且 warnings 非空 |
| T-13 | 相同输入重复运行完全可复现 | 两次 `runPipeline` 的 traceId、方案、造价逐字段相等 |
| T-14 | 评审智能体独立复核 6 项强制规则并移交人工审批 | `passedCount=6`、`verdict=pending_human_approval`、`approvalRequired=true` |
| T-15 | 非法输入（负重量）被需求解析智能体拦截并终止流水线 | `code=INVALID_INPUT`，无 schemes，错误含字段名 |
| T-16 | 目标库位超出空间极限时返回 NO_LAYOUT 并给出量化建议 | `code=NO_LAYOUT`，`details` 含最大可达库位与建议 |
| T-17 | 净高不足时返回 NO_LAYOUT（不生成任何方案） | `code=NO_LAYOUT` |
| T-18 | 进深不足时返回 NO_LAYOUT（通道与双排区块放不下） | `code=NO_LAYOUT` |
| T-19 | 每跨 1 托 + 手动搬运车场景可行且走独立分支 | `palletsPerBay=1`、`handling='manual'` → 通道 2000 mm，方案可行 |
| T-20 | 一句话需求解析：仓库/托盘/重量/目标/设备/偏好 | 解析结果 6 个字段全部命中，`notes` 逐字段说明 |
| T-21 | mergeInput 只覆盖被解析字段，未识别字段保持原值 | 仅传「偏好=安全」时其余字段不变 |
| T-22 | BOM CSV 含 UTF-8 BOM、表头、明细与合计行 | 首字节 `EF BB BF`，表头 11 列，末行「合计」 |
| T-23 | 候选方案去重、均满足容量目标且不超过偏好利用率软上限 | 3 方案 id 互异、`positions ≥ target`、`maxUtil ≤ cap` |
| T-24 | 规则库版本与规则目录自洽，检查项均能映射到规则编号 | 16 条 R-01…R-16，`rulesVersion=RACK-RULES-1.0.0`，所有 checks 有 ruleId |

## 3. 页面交互检查（scripts/ui_check.mjs，21 项）

| # | 检查项 | 实测输出摘要 |
|---|---|---|
| 1 | 首屏自动完成设计 | `RF-b3d7cb10 / 3 schemes` |
| 2 | 校核页显示强制规则全部通过 | — |
| 3 | 清单页显示 BOM 明细 | — |
| 4 | 日志页显示 5 个智能体交接记录 | — |
| 5 | 切换方案 B 生效 | 备选方案 pos=1512 |
| 6 | 应力着色开启并显示图例 | — |
| 7 | 点击三维构件显示拾取卡片 | 拾取到 C140×60×2.5 横梁（区块4·后排·第13组·第3层） |
| 8 | 冷链预设生成方案并出现高宽比提示 | 高宽比 7.83 > 6.0 提示顶部拉结 |
| 9 | 一句话需求解析并回填表单 | `length=50, target=600, pref=safety` |
| 10 | 按解析后的需求重新运行成功 | warnings=0 |
| 11 | 工程师审批写入状态并更新界面 | `RF-14b6bb74` |
| 12 | 视口徽标更新为已审批 | — |
| 13 | 导出方案书 Markdown（含审批信息） | 方案书 2994 字符 |
| 14 | 导出 BOM CSV | 8 行 |
| 15 | 导出溯源包 JSON | — |
| 16 | 生成打印版方案书并调用打印 | 5644 字符 |
| 17 | 规则库弹窗展示 16 条规则 | rows=16 |
| 18 | 非法输入被拦截并给出可读原因 | `code=INVALID_INPUT` |
| 19 | 恢复默认后重新生成可行方案 | `RF-b3d7cb10` |
| 20 | 空间不足时返回 NO_LAYOUT 并给出建议 | `code=NO_LAYOUT` |
| 21 | 全程无未捕获页面错误 | — |

截图与导出样例：`docs/evidence/screenshots/01…16_*.png`、`docs/evidence/exports/{方案书.md,BOM.csv,溯源包.json}`。

## 4. 规则 → 用例追踪矩阵

| 规则 | 含义 | 覆盖用例 |
|---|---|---|
| R-01 / R-02 / R-05 | 进深、横梁长度、每排组数 | T-01、T-02、T-08 |
| R-03 / R-04 | 层间节距、顶层余量与净高 | T-01、T-07、T-17 |
| R-06 / R-07 | 布局宽度、通道宽度 | T-18、T-19 |
| R-08 | 库位容量 | T-07、T-16 |
| R-09 / R-10 / R-11 | 横梁抗弯 / 挠度 / 抗剪 | T-03、T-04、T-10 |
| R-12 / R-13 | 立柱稳定 / 长细比 | T-05、T-11 |
| R-14 / R-15 | 高宽比顶部拉结 / 构造措施 | T-12 |
| R-16 | 边界声明（不替代正式设计） | T-24、人工复核 |
| 造价 / BOM 约定 | 工程量与合价 | T-09、T-22 |

## 5. 未覆盖与已知限制

- **不做**：抗震/疲劳/碰撞动力分析、多浏览器矩阵（仅在 Chrome 实测）、移动端触控、无障碍（WCAG）审计、真实厂家载荷表比对 —— 均已写入 `docs/specs/spec.md` 范围外。
- 截面库与单价为公开常用规格与市场估算价，换厂家数据只需改 `src/core/rules.js` 并重跑 `npm test`（T-01/T-03 断言值需同步更新）。
- 无头软件渲染帧率不代表真实 GPU 表现；性能结论以桌面 Chrome + 独立显卡/核显为准。
- 页面检查依赖本机已安装 Chrome 路径，换机器需改 `scripts/ui_check.mjs` 中 `CHROME_CANDIDATES`。
