# -*- coding: utf-8 -*-
"""把 site/ 静态站点打包为可离线双击打开的压缩包 dist/RACKFORGE-离线版.zip
用法: npm run pack:offline  （或 python scripts/pack_offline.py）
"""
from pathlib import Path
import zipfile, hashlib, os, shutil

ROOT = Path(__file__).resolve().parent.parent
SITE = ROOT / "site"
OUT = ROOT / "dist" / "RACKFORGE-离线版.zip"
BASE = "RACKFORGE-offline/"

README_TEXT = """智架工坊 RACKFORGE · 离线版（v1.0.0 / 规则库 RACK-RULES-1.0.0）
====================================================================

一、怎么打开
  1. 把压缩包完整解压到任意文件夹（不要在压缩软件里直接双击 index.html）。
  2. 双击 index.html，建议使用 Chrome 或 Edge（需支持 WebGL2 的浏览器）。
  3. 无需联网、无需安装 Node、无需账号；所有页面、样式、脚本都已在包内。

二、能做什么（与在线版同源同版本）
  · 4 个场景预设 + 一句话自然语言需求解析（长/宽/高、托盘、单托重量、目标库位、搬运设备、偏好）
  · 5 个智能体确定性流水线：需求解析 → 布局生成 → 结构校核 → 优化决策 → 合规评审
  · Three.js 三维视口：旋转/缩放、轴测/正视/侧视/俯视、层间展开、应力着色、点击构件拾取
  · 方案对比 / 校核明细（规则 R-01…R-16）/ BOM 清单 / 智能体日志
  · 导出方案书（Markdown）、BOM 清单（CSV）、溯源包（JSON）、打印 / 另存为 PDF
  · 工程师审批（姓名必填 + 复核确认），审批记录写入方案书与溯源包
  · 默认场景从点击到出现方案约 2 秒，追溯号恒为 RF-b3d7cb10（可复现）

三、数据与隐私
  · 纯本地计算：不上传任何数据，不需要网络；审批与结果只保存在当前页面内存中。
  · 关闭或刷新页面前，请先点「导出方案书 / 导出 CSV / 溯源包」保存结果。

四、打开后空白或看不到三维画面？
  1. 确认解压完整：index.html、assets 文件夹、dist 文件夹必须在同一目录下。
  2. 换用最新版 Chrome / Edge；若仍空白，可在本目录执行任一本地服务后访问：
       npx serve            （或）   python -m http.server 8080
     然后浏览器打开 http://localhost:8080/
  3. 三维视口需要 WebGL；远程桌面/极老显卡环境可能无法渲染，其余功能仍可用。

五、声明
  本系统用于课程项目方案比选与教学演示，采用简化静态力学模型；
  不含抗震、疲劳、叉车碰撞动力分析与消防喷淋布置（规则 R-16）。
  实际工程须由持证结构工程师按现行规范及厂家载荷表复核，本系统输出不替代正式设计文件。

依据：GB/T 27924-2011《工业货架 规格尺寸与额定载荷》、GB 50017-2017《钢结构设计标准》（简化静态校核）。
"""


def main():
    if not (SITE / "index.html").exists() or not (SITE / "dist" / "app.bundle.js").exists():
        raise SystemExit("site/ 尚未构建，请先执行 npm run build")
    OUT.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(OUT, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        z.write(SITE / "index.html", BASE + "index.html")
        z.write(SITE / "assets" / "app.css", BASE + "assets/app.css")
        z.write(SITE / "dist" / "app.bundle.js", BASE + "dist/app.bundle.js")
        # README-offline.txt 使用带 BOM 的 UTF-8，Windows 记事本直接打开不乱码
        z.writestr(BASE + "README-offline.txt", "\ufeff" + README_TEXT)
    data = OUT.read_bytes()
    print(f"[pack_offline] {OUT.relative_to(ROOT)}  {len(data)} bytes  sha256={hashlib.sha256(data).hexdigest()[:16]}…")
    with zipfile.ZipFile(OUT) as z:
        for i in z.infolist():
            print(f"  - {i.filename}  ({i.file_size} B)")


if __name__ == "__main__":
    main()
