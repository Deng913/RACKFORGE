# 部署与发布说明

> 目标：任何人拿到本仓库，在一台干净机器上 3 条命令即可本地运行；`site/` 目录可直接托管为在线系统。当前在线地址：**https://rackforge-design.app.workbuddy.host/?sharecode=O73HH6MBR2**

## 1. 环境要求

| 项 | 要求 | 说明 |
|---|---|---|
| Node.js | ≥ 18（实测 v22.23.4） | 用于构建、测试、本地静态服务；ESM（`"type": "module"`） |
| npm | ≥ 9 | 安装 three / esbuild / playwright-core |
| 浏览器 | Chrome / Edge（支持 WebGL2） | 仅运行页面需要；`npm run ui-check` 额外需要本机 Chrome |
| 操作系统 | Windows / macOS / Linux | 构建脚本纯 Node，无平台专属命令 |

## 2. 本地运行（干净机器）

```bash
git clone <你的仓库地址> rackforge && cd rackforge
npm install                  # 安装依赖
npm test                     # 24 条内核基准用例（预期 24/24 PASS）
npm run build                # esbuild 打包 dist/app.bundle.js 并组装 site/
npm run serve                # 启动本地预览 http://127.0.0.1:5173/
```

- `npm run serve` 支持环境变量 `PORT`（默认 5173）与 `HOST`（默认 127.0.0.1）；零第三方依赖，仅 `node:http` + `node:fs`。
- 也可直接打开 `site/index.html`（需通过 HTTP 访问，`file://` 下 ES module 脚本会被浏览器 CORS 限制，请用 `serve`）。
- 页面交互检查（可选）：另开终端执行 `npm run ui-check`，需先 `npm run serve`；Chrome 不在默认路径时设置 `CHROME_PATH`。

## 3. 目录与产物

```
src/                 源码（core 内核纯函数 / agents 智能体 / ui 界面）
assets/app.css       界面样式
index.html           页面入口（引用 ./assets/app.css 与 ./dist/app.bundle.js，需先 build）
scripts/build.mjs    打包 → dist/ + site/
scripts/serve.mjs    本地零依赖静态服务
site/                发布产物：index.html + assets/ + dist/app.bundle.js（自包含，无外部网络请求）
docs/                规格、设计、任务、证据、评审、交接、答辩、个人报告
```

构建细节：
1. esbuild 以 IIFE、`minify`、`target=es2020` 打包 `src/main.js` → `dist/app.bundle.js`（Three.js 一并打入，单文件实测 588,143 字节）。
2. 复制 `index.html`、`assets/`、`dist/` 到 `site/`（Windows 下避开 `fs.cpSync` 递归问题，改用 `readdirSync/statSync/copyFileSync` 手写递归复制）。
3. `site/` 不依赖任何外部 CDN、字体或接口，可离线内网部署。

## 4. 发布到线上

本项目的在线系统以 `site/` 为根目录发布为静态站点（WorkBuddy 站点托管）：

| 项 | 值 |
|---|---|
| 在线地址 | https://rackforge-design.app.workbuddy.host/?sharecode=O73HH6MBR2 |
| 发布目录 | `rackforge/site/` |
| 应用名 | 智架工坊 RACKFORGE |
| 域名前缀 | `rackforge-design` |
| 访问方式 | 公开分享链接，无需登录 |
| 管理入口 | **前往「设置—数据管理—应用」中管理**（查看 / 下线 / 重新发布） |

### 重新发布（参数或界面改动后）

```bash
npm test && npm run build      # 先保证测试通过并重新生成 site/
# 在 WorkBuddy 中：将 site/ 目录重新发布为静态站点（复用同一应用/域名）
# 发布后用无痕窗口打开在线地址，确认首屏自动生成方案且底部状态为「就绪」
```

### 通用静态托管（GitHub Pages / 腾讯云 COS / Nginx）

`site/` 是纯静态目录，直接上传即可：
- **GitHub Pages**：将 `site/` 推到 `gh-pages` 分支，或在仓库 Settings → Pages 选择 `gh-pages` 目录。
- **Nginx**：`root` 指向 `site/`；`index.html` 由构建产出，无需 SPA 重写规则。
- 若部署在子路径（如 `https://user.github.io/rackforge/`），需将 `site/index.html` 中 `./assets/...`、`./dist/...` 保持相对路径——当前实现已全部使用相对路径，无需修改。

### 回滚

- 线上：在管理入口下线当前版本，或重新发布上一个通过验收的 `site/` 产物。
- 代码：`git revert <commit>` 后重新 `npm run build` 并发布；历史提交按 `T-xxx` 编号可精确定位。
- 规则版本回退：`docs/design/adr/002` 约定规则变更必须升版本号并同步更新测试，禁止静默改常量；回滚时 `RULES_VERSION` 与测试断言一并回退。

## 5. 上线验收清单

- [ ] 在线地址无痕窗口可直接打开，首屏 3 秒内出现默认场景（RF-b3d7cb10）三套方案
- [ ] 切换方案、查看校核 / 清单 / 日志三个标签页正常
- [ ] 应力着色、层间分解、点击构件拾取正常
- [ ] 一句话需求解析、审批、三类导出（方案书 md / BOM csv / 溯源包 json）正常
- [ ] 非法输入与空间不足场景给出可读原因（不白屏）
- [ ] 浏览器控制台无未捕获错误

## 6. 离线使用（免服务器 / 无网络）

适合没有网络或不允许安装 Node 的答辩电脑、评审电脑：

```bash
npm run build && npm run pack:offline   # 产出 dist/RACKFORGE-离线版.zip
```

- 压缩包内容（解压后目录 `RACKFORGE-offline/`）：`index.html`、`assets/app.css`、`dist/app.bundle.js`（588,143 B 单文件 IIFE）、`README-offline.txt`（使用说明与声明）。整包约 170 KB。
- 使用方式：完整解压后双击 `index.html`，推荐 Chrome / Edge（需 WebGL2）。无需联网、无需 Node、无需账号；所有计算、三维视口、审批、导出方案书 / CSV / 溯源包与打印均在本地完成。
- 数据只保存在当前页面内存：关闭或刷新前先导出；离线包不含任何外部请求，`docs/evidence/screenshots/17_offline_file_protocol.png` 为 `file://` 直接打开（未开启任何放宽标志）的实测截图，首屏 `RF-b3d7cb10`、三方案、0 页面错误，并成功导出 `RACKFORGE-方案书-RF-b3d7cb10-方案A.md`。
- 若双击空白：确认 `index.html`、`assets/`、`dist/` 位于同一目录；或在该目录执行 `npx serve` / `python -m http.server 8080` 后访问 `http://localhost:8080/`。
- `site/`、`dist/` 在 `.gitignore` 中，离线包不进版本库，任何时候都可由 `npm run build && npm run pack:offline` 重建。

## 7. 常见问题

| 现象 | 原因 | 处理 |
|---|---|---|
| 打开页面空白、控制台提示 CORS / module | 以 `file://` 直接打开 `index.html` | 用 `npm run serve` 或静态服务通过 HTTP 访问 `site/` |
| 无头环境 `npm run ui-check` 截图全黑 / WebGL 报错 | 无 GPU | 已默认加 `--enable-unsafe-swiftshader --use-angle=swiftshader`；仍失败请改 `CHROME_PATH` 指向完整版 Chrome |
| `npm run ui-check` 连接失败 | 未启动本地服务或端口不是 5173 | 先 `npm run serve`；或设置 `RF_URL` 环境变量（如 `RF_URL=http://127.0.0.1:5180/`） |
| 端口被占用 | 5173 已使用 | `PORT=5180 npm run serve` |
| `npm test` 失败 T-03/T-09 | 修改了截面库/单价但未同步测试基准 | 按 `docs/design/rules.md` 重新计算并更新断言，同时升 `RULES_VERSION` |
| 构建后线上仍是旧版 | 只 build 未重新发布 | 执行第 4 节「重新发布」 |
