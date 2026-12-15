# -*- coding: utf-8 -*-
"""生成 4 份个人设计报告（Word .docx）→ docs/reports/
用法: python scripts/gen_reports.py
"""
import os
from docx import Document
from docx.shared import Pt, Cm, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_LINE_SPACING, WD_TAB_ALIGNMENT
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.enum.section import WD_SECTION
from docx.oxml.ns import qn
from docx.oxml import OxmlElement

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.chdir(ROOT)
OUTDIR = "docs/reports"
os.makedirs(OUTDIR, exist_ok=True)

BLACK = RGBColor(0, 0, 0)
GRAY = RGBColor(0x59, 0x59, 0x59)
SHOT = "docs/evidence/screenshots/"


# ============================== 基础排版 ==============================
def set_run(run, size=12, bold=False, font_cn="宋体", font_en="Times New Roman", color=BLACK, italic=False):
    run.font.name = font_en
    run.font.size = Pt(size)
    run.bold = bold
    run.italic = italic
    run.font.color.rgb = color
    rPr = run._element.get_or_add_rPr()
    rFonts = rPr.find(qn("w:rFonts"))
    if rFonts is None:
        rFonts = OxmlElement("w:rFonts")
        rPr.insert(0, rFonts)
    rFonts.set(qn("w:ascii"), font_en)
    rFonts.set(qn("w:hAnsi"), font_en)
    rFonts.set(qn("w:eastAsia"), font_cn)


def init_doc(role_short):
    doc = Document()
    sec = doc.sections[0]
    sec.page_width, sec.page_height = Cm(21.0), Cm(29.7)
    sec.top_margin, sec.bottom_margin = Cm(2.54), Cm(2.54)
    sec.left_margin, sec.right_margin = Cm(3.0), Cm(2.6)
    sec.header_distance, sec.footer_distance = Cm(1.5), Cm(1.5)
    sec.different_first_page_header_footer = True

    normal = doc.styles["Normal"]
    normal.font.name = "Times New Roman"
    normal.font.size = Pt(12)
    normal.font.color.rgb = BLACK
    rpr = normal.element.get_or_add_rPr()
    rf = rpr.find(qn("w:rFonts"))
    if rf is None:
        rf = OxmlElement("w:rFonts")
        rpr.insert(0, rf)
    rf.set(qn("w:ascii"), "Times New Roman")
    rf.set(qn("w:hAnsi"), "Times New Roman")
    rf.set(qn("w:eastAsia"), "宋体")
    normal.paragraph_format.line_spacing = 1.5
    normal.paragraph_format.space_before = Pt(0)
    normal.paragraph_format.space_after = Pt(0)

    for name, size in (("Heading 1", 16), ("Heading 2", 14), ("Heading 3", 12)):
        st = doc.styles[name]
        st.font.name = "Times New Roman"
        st.font.size = Pt(size)
        st.font.bold = True
        st.font.color.rgb = BLACK
        rpr = st.element.get_or_add_rPr()
        rf = rpr.find(qn("w:rFonts"))
        if rf is None:
            rf = OxmlElement("w:rFonts")
            rpr.insert(0, rf)
        rf.set(qn("w:ascii"), "Times New Roman")
        rf.set(qn("w:hAnsi"), "Times New Roman")
        rf.set(qn("w:eastAsia"), "黑体")
        pf = st.paragraph_format
        pf.space_before = Pt(14 if size == 16 else 10 if size == 14 else 8)
        pf.space_after = Pt(6 if size >= 14 else 4)
        pf.line_spacing = 1.3
        pf.keep_with_next = True
        pf.first_line_indent = Pt(0)

    # 页眉
    hp = sec.header.paragraphs[0]
    hp.paragraph_format.tab_stops.clear_all()
    hp.paragraph_format.tab_stops.add_tab_stop(Cm(15.4), WD_TAB_ALIGNMENT.RIGHT)
    r = hp.add_run("智能设计理论与应用 · 期末大作业个人设计报告\t" + role_short)
    set_run(r, 9, color=GRAY)
    pBdr = OxmlElement("w:pBdr")
    bottom = OxmlElement("w:bottom")
    bottom.set(qn("w:val"), "single")
    bottom.set(qn("w:sz"), "4")
    bottom.set(qn("w:space"), "4")
    bottom.set(qn("w:color"), "808080")
    pBdr.append(bottom)
    hp._p.get_or_add_pPr().append(pBdr)

    # 页脚
    fp = sec.footer.paragraphs[0]
    fp.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = fp.add_run("第 ")
    set_run(r, 9, color=GRAY)
    add_field(fp, " PAGE ")
    r = fp.add_run(" 页 / 共 ")
    set_run(r, 9, color=GRAY)
    add_field(fp, " NUMPAGES ")
    r = fp.add_run(" 页")
    set_run(r, 9, color=GRAY)
    return doc


def add_field(paragraph, instr):
    run = paragraph.add_run()
    set_run(run, 9, color=GRAY)
    r = run._r
    f1 = OxmlElement("w:fldChar")
    f1.set(qn("w:fldCharType"), "begin")
    it = OxmlElement("w:instrText")
    it.set(qn("xml:space"), "preserve")
    it.text = instr
    f2 = OxmlElement("w:fldChar")
    f2.set(qn("w:fldCharType"), "separate")
    t = OxmlElement("w:t")
    t.text = "1"
    f3 = OxmlElement("w:fldChar")
    f3.set(qn("w:fldCharType"), "end")
    for e in (f1, it, f2, t, f3):
        r.append(e)


def cover(doc, course, title, subtitle, role, name_line, members, teacher, date, kind="个人设计报告"):
    for _ in range(2):
        doc.add_paragraph()
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    set_run(p.add_run(course), 16, bold=True, font_cn="黑体")
    p.paragraph_format.space_after = Pt(30)

    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    set_run(p.add_run(title), 24, bold=True, font_cn="黑体")
    p.paragraph_format.space_after = Pt(14)

    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    set_run(p.add_run(subtitle), 15, bold=True, font_cn="黑体")
    p.paragraph_format.space_after = Pt(10)

    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    set_run(p.add_run("—— " + kind + " ——"), 13, font_cn="楷体")
    p.paragraph_format.space_after = Pt(40)

    rows = [("设计题目", "智架工坊 RACKFORGE —— 模块化仓储货架多智能体智能设计系统"),
            ("团队角色", role), ("姓　　名", name_line), ("学　　号", "＿＿＿＿＿＿＿＿＿＿＿＿"),
            ("团队成员", members), ("指导教师", teacher), ("完成日期", date)]
    t = doc.add_table(rows=len(rows), cols=2)
    t.style = "Table Grid"
    t.alignment = WD_TABLE_ALIGNMENT.CENTER
    t.autofit = False
    for i, (k, v) in enumerate(rows):
        c0, c1 = t.cell(i, 0), t.cell(i, 1)
        c0.width, c1.width = Cm(3.6), Cm(10.4)
        for c in (c0, c1):
            c.vertical_alignment = 1  # center
            tcPr = c._tc.get_or_add_tcPr()
            shd = OxmlElement("w:shd")
            shd.set(qn("w:val"), "clear")
            shd.set(qn("w:fill"), "F2F4F7" if c is c0 else "FFFFFF")
            tcPr.append(shd)
        for cell, text, bold, size in ((c0, k, True, 12), (c1, v, False, 12 if i != 0 else 11)):
            para = cell.paragraphs[0]
            para.alignment = WD_ALIGN_PARAGRAPH.CENTER if c is c0 else WD_ALIGN_PARAGRAPH.LEFT
            para.paragraph_format.line_spacing = 1.35
            para.paragraph_format.space_before = Pt(4)
            para.paragraph_format.space_after = Pt(4)
            run = para.add_run(text)
            set_run(run, size, bold=bold, font_cn="黑体" if bold else "宋体")
    doc.add_page_break()


def abstract(doc, paras, keywords):
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.space_before = Pt(6)
    p.paragraph_format.space_after = Pt(12)
    set_run(p.add_run("摘　要"), 16, bold=True, font_cn="黑体")
    for t in paras:
        body(doc, t)
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(10)
    p.paragraph_format.line_spacing = 1.5
    set_run(p.add_run("关键词："), 12, bold=True, font_cn="黑体")
    set_run(p.add_run(keywords), 12)
    doc.add_page_break()


def h1(doc, text):
    return doc.add_heading(text, level=1)


def h2(doc, text):
    return doc.add_heading(text, level=2)


def h3(doc, text):
    return doc.add_heading(text, level=3)


def body(doc, text, lead=None, indent=True, size=12, align=None, sa=0, bold=False, font_cn="宋体"):
    p = doc.add_paragraph()
    pf = p.paragraph_format
    pf.first_line_indent = Pt(size * 2) if indent else Pt(0)
    pf.line_spacing = 1.5
    pf.space_after = Pt(sa)
    if align is not None:
        p.alignment = align
    if lead:
        r = p.add_run(lead)
        set_run(r, size, bold=True, font_cn="黑体")
        r2 = p.add_run(text)
        set_run(r2, size, bold=bold, font_cn=font_cn)
    else:
        r = p.add_run(text)
        set_run(r, size, bold=bold, font_cn=font_cn)
    return p


def items(doc, lst, size=12, prefix="（{i}）"):
    for i, t in enumerate(lst, 1):
        body(doc, prefix.format(i=i) + t, size=size)


def caption(doc, text):
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.space_before = Pt(6)
    p.paragraph_format.space_after = Pt(3)
    p.paragraph_format.keep_with_next = True
    set_run(p.add_run(text), 10.5, bold=True, font_cn="黑体")


def set_tbl_borders(t, color="808080", sz="4"):
    tblPr = t._tbl.tblPr
    borders = OxmlElement("w:tblBorders")
    for edge in ("top", "left", "bottom", "right", "insideH", "insideV"):
        el = OxmlElement("w:" + edge)
        el.set(qn("w:val"), "single")
        el.set(qn("w:sz"), sz)
        el.set(qn("w:space"), "0")
        el.set(qn("w:color"), color)
        borders.append(el)
    tblPr.append(borders)


def shade(cell, fill):
    tcPr = cell._tc.get_or_add_tcPr()
    shd = OxmlElement("w:shd")
    shd.set(qn("w:val"), "clear")
    shd.set(qn("w:color"), "auto")
    shd.set(qn("w:fill"), fill)
    tcPr.append(shd)


def cell_text(cell, text, size=10.5, bold=False, align=WD_ALIGN_PARAGRAPH.LEFT, color=BLACK):
    cell.vertical_alignment = 1
    para = cell.paragraphs[0]
    para.alignment = align
    para.paragraph_format.line_spacing = 1.15
    para.paragraph_format.space_before = Pt(2)
    para.paragraph_format.space_after = Pt(2)
    para.paragraph_format.first_line_indent = Pt(0)
    lines = str(text).split("\n")
    for i, ln in enumerate(lines):
        if i > 0:
            para = cell.add_paragraph()
            para.alignment = align
            para.paragraph_format.line_spacing = 1.15
            para.paragraph_format.space_before = Pt(0)
            para.paragraph_format.space_after = Pt(2)
        run = para.add_run(ln)
        set_run(run, size, bold=bold, color=color)


def table(doc, headers, rows, widths, cap=None, size=10.5, center_cols=None, first_col_center=False):
    if cap:
        caption(doc, cap)
    t = doc.add_table(rows=1 + len(rows), cols=len(headers))
    t.style = "Table Grid"
    t.alignment = WD_TABLE_ALIGNMENT.CENTER
    t.autofit = False
    set_tbl_borders(t)
    center_cols = set(center_cols or [])
    for j, h in enumerate(headers):
        c = t.cell(0, j)
        c.width = Cm(widths[j])
        shade(c, "E8EDF3")
        cell_text(c, h, size=size, bold=True, align=WD_ALIGN_PARAGRAPH.CENTER)
    for i, row in enumerate(rows, 1):
        for j, val in enumerate(row):
            c = t.cell(i, j)
            c.width = Cm(widths[j])
            al = WD_ALIGN_PARAGRAPH.CENTER if (j in center_cols or (j == 0 and first_col_center)) else WD_ALIGN_PARAGRAPH.LEFT
            cell_text(c, val, size=size, align=al)
    # 表头跨页重复；行内禁止断页
    trPr = t.rows[0]._tr.get_or_add_trPr()
    th = OxmlElement("w:tblHeader")
    th.set(qn("w:val"), "true")
    trPr.append(th)
    for row in t.rows:
        rp = row._tr.get_or_add_trPr()
        cs = OxmlElement("w:cantSplit")
        cs.set(qn("w:val"), "true")
        rp.append(cs)
    # 表后留白
    p = doc.add_paragraph()
    p.paragraph_format.space_after = Pt(4)
    p.paragraph_format.line_spacing = 1.0
    return t


def figure(doc, path, cap, width_cm=14.2):
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.space_before = Pt(6)
    p.paragraph_format.space_after = Pt(2)
    p.paragraph_format.keep_with_next = True
    p.add_run().add_picture(path, width=Cm(width_cm))
    c = doc.add_paragraph()
    c.alignment = WD_ALIGN_PARAGRAPH.CENTER
    c.paragraph_format.space_after = Pt(8)
    set_run(c.add_run(cap), 10.5, bold=True, font_cn="黑体")


def code_block(doc, lines):
    t = doc.add_table(rows=1, cols=1)
    t.alignment = WD_TABLE_ALIGNMENT.CENTER
    t.autofit = False
    set_tbl_borders(t, color="BFBFBF")
    c = t.cell(0, 0)
    c.width = Cm(15.4)
    shade(c, "F5F5F5")
    first = True
    for ln in lines:
        para = c.paragraphs[0] if first else c.add_paragraph()
        first = False
        para.paragraph_format.line_spacing = 1.15
        para.paragraph_format.space_before = Pt(1)
        para.paragraph_format.space_after = Pt(1)
        set_run(para.add_run(ln), 9.5, font_en="Consolas", font_cn="宋体")
    doc.add_paragraph().paragraph_format.space_after = Pt(4)


# ============================== P0 主控 / 架构 ==============================
def build_p0():
    doc = init_doc("P0 主控 / 架构")
    cover(doc, "智能设计理论与应用", "课程个人设计报告", "智架工坊 RACKFORGE：模块化仓储货架多智能体智能设计系统",
          "P0　主控 / 架构（组长）", "＿＿＿＿＿＿＿＿＿＿＿＿", "P0（本人）、P1、P2、P3（共 4 人，P4 独立评审轮值）", "＿＿＿＿＿＿＿＿", "2026 年 12 月 15 日")
    abstract(doc, [
        "本报告为「智架工坊 RACKFORGE」课程项目的个人设计报告（P0 主控 / 架构）。项目面向仓储货架方案设计场景，把库区尺寸、托盘货物与目标库位数在分钟级转化为几何可行、结构可校核、造价可估算、决策可追溯的横梁式托盘货架方案，并强制工程师审批。",
        "团队共同成果包括在线系统、完整仓库、24 条内核基准用例、21 项真实浏览器交互检查、16 张截图与 3 份导出样例等；本人独立完成的工作集中在需求规格与范围冻结、五条接口契约与三层架构、24 项任务拆解与 G1–G3 门禁、需求解析与编排智能体的契约设计与验收、确定性溯源与人在回路审批机制，以及答辩与交付归档。报告在每一部分明确区分团队共同成果与本人独立贡献，并给出关键决策的取舍依据、验证证据与过程反思。",
    ], "智能设计；仓储货架；多智能体；确定性流水线；可追溯；人在回路")

    h1(doc, "1　项目概述与团队共同成果")
    h2(doc, "1.1　项目定位")
    body(doc, "RACKFORGE 的定位是「人机协同、机理约束、可审计追溯」的货架方案设计工作台，而不是「AI 自动出图」工具。系统针对四类真实场景——电商常温仓、制造业原料库、冷链周转仓、门店后仓小库——把方案工程师原本依赖 Excel 排布表、厂家载荷表手算与 CAD 画图的工作，压缩为可复算的分钟级流程。系统明确不做抗震、疲劳、碰撞动力分析与消防喷淋，不替代持证结构工程师签字，相关边界写入规则 R-16、校核页与方案书声明。")
    h2(doc, "1.2　团队共同成果（非本人独立完成）")
    body(doc, "以下成果由团队四人共同产出，本人在其中的贡献是组织、契约、集成、评审与交付，不应计为个人独立完成：")
    items(doc, [
        "可访问的在线系统：https://rackforge-design.app.workbuddy.host/?sharecode=O73HH6MBR2，免登录、打开即自动完成默认场景设计。",
        "完整仓库 rackforge/：src/（core、agents、ui 共 11 个源文件）、scripts/（构建、服务、页面检查、证据生成、PPT 与报告生成）、assets/app.css、index.html、tests/run_tests.mjs、docs/ 文档体系、README 与 LICENSE。",
        "验证结果：24/24 内核基准用例通过（docs/evidence/test-result.json），21/21 真实浏览器交互检查通过且 0 个未捕获页面错误（ui-check-result.json），16 张截图与方案书、BOM CSV、溯源包 JSON 三份导出样例。",
        "默认场景结果（内核与界面一致）：追溯号 RF-b3d7cb10；推荐方案 1260 托、5 区块 × 3 层、用钢 35.60 t、造价 ¥351,226.6（278.8 元/托位）、最大利用率 0.710；另有 1512 托（¥421,471.9）与 1344 托（¥368,647.4，高宽比 6.77 触发顶部拉结提示）两套备选。",
        "文档与过程资产：16 条规则的知识组件 RACK-RULES-1.0.0、5 篇 ADR、24 份任务证据卡、独立评审记录、启动会与集成验收交接记录、答辩 PPT 与演示脚本、4 份个人报告。",
    ])
    h2(doc, "1.3　团队分工")
    table(doc, ["角色", "核心职责", "独立产物"], [
        ["P0 主控 / 架构（本人）", "契约冻结、任务拆解、门禁判定、合入与终审；需求解析与编排层契约", "spec.md、design.md、tasks.json、ADR-001/003/005、答辩材料"],
        ["P1 设计内核", "规则、截面、几何、力学、优化、BOM 与内核测试", "src/core/*、tests/、rules.md、tests.md"],
        ["P2 交互前端", "三维视口、任务书表单、结果面板、导出与审批交互", "src/ui/*、index.html、assets/app.css"],
        ["P3 平台与数据", "构建部署、可观测性、导出链路、证据归档、文档站", "scripts/*、deploy.md、docs/evidence/*"],
        ["P4 独立评审（轮值）", "由 P0/P3 在里程碑轮值，只审不改，带行号问题清单", "docs/review/*、docs/handoffs/*"],
    ], [4.0, 5.6, 5.8], cap="表 1　团队角色与独立产物", size=10)
    body(doc, "需要说明的是，表 1 中 P1–P3 的产物由对应成员独立负责；本人作为组长承担集成、文档统筹、评审终审与答辩交付，并对需求解析智能体、编排器的接口与行为负责。")

    h1(doc, "2　本人角色与独立完成的工作")
    h2(doc, "2.1　职责边界与产出清单")
    body(doc, "本人担任 P0 主控 / 架构。按项目约定，P0 以契约与门禁为主，不把主要精力放在界面或内核算法实现上；但需求解析智能体（REQ）与编排器（ORCH）属于跨角色接口层，由本人设计规则与数据契约，并在 AI Agent 辅助下完成实现与核对，再由 P1 复核计算口径、P4 在评审中抽查。本人独立负责或主笔的文件如下：")
    table(doc, ["类别", "文件", "本人贡献"], [
        ["规格", "docs/specs/spec.md、docs/specs/refs.md（评审）", "主笔需求规格：使用者、痛点、7 项能力、6 项不做、失败边界、成功判据"],
        ["设计", "docs/design/design.md、docs/design/adr/001、003、005", "架构分层、5 条接口契约、结构化交接、溯源与人在回路决策"],
        ["任务", "docs/tasks/tasks.json、scripts/gen_evidence.mjs（验收）", "24 项任务、3 道门禁、验收标准与证据映射"],
        ["智能体", "src/agents/requirementAgent.js、src/agents/orchestrator.js", "确定性需求解析规则、合并策略、五智能体编排、traceId 与失败门禁"],
        ["交付", "README.md、项目说明.md、docs/handoffs/*、docs/presentation/*", "仓库门面、交接记录、答辩 PPT（15 页）与演示脚本、终审"],
    ], [1.8, 6.4, 7.2], cap="表 2　P0 独立完成或主笔的文件", size=10)
    h2(doc, "2.2　需求规格与范围冻结")
    body(doc, "本人首先把「真实痛点」转成可验收的规格。目标用户是中小仓储集成商的方案工程师、制造与电商企业的物流规划人员，以及课程评审师生；他们的真实问题不是「不会画图」，而是排布反复试算、截面选型缺乏依据、校核/清单/报价对不上、方案取舍无法复盘。据此，规格把首版能力限定为七件事：多方式输入、三维查看与构件级信息、逐项校核与规则库、三类导出与打印、工程师审批；并明确六项不做：抗震/疲劳/碰撞动力/消防喷淋、自由三维建模、账号与云端存储、自动下单、其他货架类型、真实大模型 API。")
    body(doc, "范围冻结的直接价值是抵御范围膨胀。项目中期曾有成员提出增加抗震验算与驶入式货架的设想，本人在 G1 之后按约定只做减项，将其写入待确认项与后续版本，理由是四周时间内只有聚焦横梁式托盘货架，才能把规则、校核、造价、界面与验证链路真正做透。规格同时定义了可量化的成功判据：未接触过系统的设计专业学生 8 分钟内独立完成一次完整设计；默认场景从点击到出现方案不超过 3 秒；24/24 内核用例与 21/21 页面检查全部通过；相同输入两次运行 traceId、方案与造价完全一致。")
    h2(doc, "2.3　任务拆解、证据链与三道门禁")
    body(doc, "本人把项目拆成 6 个阶段、24 项任务（T-001 至 T-024），写入 docs/tasks/tasks.json 作为唯一真相。每项任务包含：负责角色与协作角色、优先级、可检验的验收标准、关联的自动测试编号、证据文件路径。为避免「任务写了但没人验收」，本人又让平台脚本 scripts/gen_evidence.mjs 从 tasks.json、test-result.json 与 ui-check-result.json 自动生成 24 份证据卡（T-001.md 至 T-024.md），逐项核对交付物与证据文件是否真实存在；任何缺失都会让脚本以非零退出码失败，从而把「文档完整性」变成可自动检查的门禁。")
    table(doc, ["门禁", "判定标准", "达成时间"], [
        ["G1 需求与规则冻结", "规格、参考分析、规则库 16 条、截面库、ADR-001/002 完成（T-001…T-005）", "第 1 周（12-03）"],
        ["G2 内核与流水线", "24 条内核用例通过；默认场景 RF-b3d7cb10 可复现；失败路径覆盖（T-006…T-012、T-018）", "第 2 周（12-09）"],
        ["G3 交付", "页面 21 项通过、在线可访问、文档/评审/PPT/个人报告齐全", "第 4 周（12-15）"],
    ], [3.6, 8.6, 3.2], cap="表 3　三道门禁与判定标准", size=10, center_cols=[2])
    h2(doc, "2.4　接口契约与多智能体编排")
    body(doc, "架构上，系统分为交互前端、编排器与设计内核三层，规则常量集中在 src/core/rules.js（RACK-RULES-1.0.0）。本人把层与层之间的边界固化为五条可测试的契约，任何一层都不能绕过契约直接读写另一层的内部状态：")
    table(doc, ["契约", "入口函数", "输出与约束"], [
        ["C1 输入与校验", "validateInput(raw)", "返回 {ok, errors, input}；越界字段给出字段级错误，不静默截断"],
        ["C2 几何推导", "deriveGeometry(input)", "返回梁长、进深、组距、层距、每排组数、最大区块/层数等几何常量，全部来自规则库"],
        ["C3 结构校核", "checkBeam / checkUpright / evaluateChecks", "每项返回计算值、限值、利用率与规则编号，任一项超限即判组合不可行"],
        ["C4 优化决策", "optimize(rawInput)", "成功返回 3 套方案；失败返回 {ok:false, code, reason, details}（INVALID_INPUT / NO_BAYS / NO_LAYOUT / NO_SECTION）"],
        ["C5 流水线与溯源", "runPipeline(rawInput)", "返回 traceId、规则版本、三方案、评审结论与逐节点决策链"],
    ], [2.6, 4.6, 8.2], cap="表 4　五条接口契约", size=10)
    body(doc, "在此基础上，本人实现并验收了需求解析智能体与编排器。需求解析采用确定性规则而非大模型自由生成：parseRequirementText 从一句话中识别仓库长宽高（米）、托盘长宽高（毫米）、单托重量（千克或吨）、目标库位数、搬运设备、通道宽度与优化偏好，并逐字段返回解析说明；mergeInput 只覆盖识别出的字段，其余字段保持表单原值，避免「没听懂却乱改」。编排器按 REQ → LAYOUT → CHECK → OPT → REVIEW 顺序推进，五个智能体之间只通过结构化对象交接，任一失败立即短路并把失败码、量化原因与已产生的部分结果透传给界面；每个节点的摘要写入 trace，供「日志」标签页逐条查看。")
    h2(doc, "2.5　确定性溯源与人在回路审批")
    body(doc, "可追溯性由两部分构成。其一是 traceId：本人设计为「RF- + FNV-1a(规范化输入 JSON + 方案 id + 规则版本)」的 8 位十六进制短哈希，默认场景恒为 RF-b3d7cb10，相同输入重复运行逐字段一致，且不依赖时间或随机数。其二是溯源包：导出的 JSON 同时包含输入、几何、三套方案、校核中间量、BOM、决策链与审批记录，评审可脱离界面复算。")
    body(doc, "人在回路不是一句口号，而是状态机：评审智能体的结论恒为 pending_human_approval，强制规则 6/6 通过也只意味着「可提交审批」。工程师点击「工程师审批」后，须填写姓名（必填）、岗位并勾选「已复核校核结果与提示项」，提交后状态变为已审批，审批人、时间、岗位与方案写入界面徽标、方案书与溯源包；切换方案或重新设计会立即清空审批并提示重新审批。这样既保证智能体不越权替人签字，也保证审批记录始终对应当前方案，而不是历史方案。")
    figure(doc, SHOT + "12_approved.png", "图 1　工程师审批通过后的界面状态（一句话需求 50 m 仓库场景，视口徽标显示「已审批」）")
    body(doc, "图 1 为页面交互检查中「审批通过后界面更新」的真实截图（由 scripts/ui_check.mjs 自动生成）。审批按钮在已审批后禁用，防止重复提交；顶部徽标与状态栏同步更新。")

    h1(doc, "3　关键设计决策与取舍")
    h2(doc, "3.1　确定性算法而非大模型生成方案")
    body(doc, "工业设计不允许幻觉：尺寸、荷载、造价一旦由概率模型生成，就无法保证可复现与可校核。因此首版所有智能体都用确定性规则与算法实现，自然语言解析也采用规则解析器。代价是自然语言理解覆盖面有限、方案表达不如生成式模型丰富；收益是任意数字都可复算、可追溯，且为后续接入大模型预留了只读接口——用于需求解析辅助与方案解说，但不允许其生成数字。")
    h2(doc, "3.2　聚焦横梁式托盘货架")
    body(doc, "横梁式货架是仓储中标准化程度最高、使用量最大的品类，规则清晰、截面库成熟，适合在四周内做出可验证的完整闭环。代价是品类覆盖窄，驶入式、穿梭车、阁楼货架均未支持；这被明确列为后续版本方向，而不是含糊带过。")
    h2(doc, "3.3　FNV-1a 短哈希作为追溯号")
    body(doc, "相比 UUID 或时间戳，FNV-1a 短哈希有三个优点：不依赖时间与随机数，重复运行稳定复现；8 位十六进制便于人读与口头引用（如 RF-b3d7cb10）；对输入字段顺序不敏感（先做规范化 JSON 排序）。代价是 32 位哈希存在理论碰撞可能，但在单项目、单次导出的规模下可忽略；真正用于对外监管时应升级为更长哈希或签名。")
    h2(doc, "3.4　审批为硬状态机而非提示")
    body(doc, "如果审批只是「建议复核」，安全责任边界就会模糊；如果审批后修改参数仍保留批准状态，审批记录就会张冠李戴。因此本人把审批设计为硬状态机：未审批也能查看与导出待审批版，但方案书会明确标注待审批；切换方案或重新设计后审批自动失效。代价是现场演示多一步操作，但换来的是可审计的责任链条。")
    h2(doc, "3.5　四人团队 + 轮值 P4")
    body(doc, "课程建议 4–5 人各配一个 Agent。本项目为 4 人，独立评审 P4 由 P0/P3 在里程碑轮值，只审不改，并在评审记录中标注严重度、文件行号、责任人与修复状态。其局限是仍存在同组评审的视角盲区，因此又辅以自动测试与页面检查作为外部约束。")

    h1(doc, "4　验证与证据")
    body(doc, "本项目对「完成」的定义不是界面能打开，而是有自动检查与可复核证据。与 P0 职责直接相关的验证结果如下：")
    table(doc, ["验证项", "结果", "证据"], [
        ["内核基准测试", "24/24 通过，失败 0（2026-12-15T10:30:52Z）", "docs/evidence/test-result.json、test-run.log"],
        ["页面交互检查", "21/21 通过，0 个未捕获页面错误", "docs/evidence/ui-check-result.json、screenshots/01…16"],
        ["默认场景可复现", "重复运行 traceId 均为 RF-b3d7cb10，三方案逐字段一致", "T-06、T-13"],
        ["失败门禁", "负重量 → INVALID_INPUT；目标过高 / 净高不足 / 进深不足 → NO_LAYOUT", "T-15…T-18、screenshots/15、16"],
        ["需求解析", "一句话识别库长、托盘、重量、目标、设备、偏好 6 类字段；未识别字段保持原值", "T-20、T-21、screenshots/10_nl_parsed"],
        ["审批闭环", "审批写入状态与徽标；方案书含审批信息；切换方案自动失效", "ui-check「工程师审批写入状态」「导出方案书（含审批信息）」"],
        ["独立评审", "阻断 1、高 1、中 3 已修复复测；低 5 项中 2 修复、3 声明接受；阻断/高遗留 0", "docs/review/2026-12-15.md"],
    ], [3.2, 7.0, 5.2], cap="表 5　与 P0 职责相关的验证证据", size=10)
    body(doc, "评审闭环中有三项与本人直接相关：RV-04 指出 design.md 初稿的用钢量、造价、φ 等数值为估算，与运行结果不符，本人随即以 runPipeline 的实际输出逐项刷新 design.md 与 rules.md 算例，并定下「文档数值必须来自运行输出」的团队规则；RV-06 修正了 README 中 ADR 数量（4 篇→5 篇）；RV-07 统一了 BOM 构件类别口径。评审记录中的 RV-01（toast 未定义）与 RV-02（空态视口头未隐藏）由 P2 修复，RV-03（层间节距 150→350）由 P1 修复，均由评审复测。")

    h1(doc, "5　团队协作过程与反思")
    body(doc, "团队按「4 人 + 各自 AI Agent」协同：人负责目标、取舍与验收，Agent 负责实现与检查；跨角色交接以仓库内文件与结构化 JSON 为准，不依赖口头约定；提交信息以任务号开头，便于回溯。项目节奏为 G1（第 1 周，12-03）冻结需求与规则，G2（第 2 周，12-09）打通内核与流水线，G3（第 4 周，12-15）完成页面、部署、评审与答辩材料。")
    body(doc, "三条反思：第一，先冻结再开发极其重要。范围膨胀几乎一定发生，本次通过 G1 冻结与「只做减项」约定，把抗震与多品类挡在首版之外，否则内核与测试不可能在两周内稳定。第二，文档与实现最容易脱节。RV-04 的教训说明，手写进设计文档的数字很容易停留在估算阶段；改为从运行输出取值、并把算例放进 rules.md 作为交叉校验后，文档才真正成为可信依据。第三，评审要趁早、要带行号、要有复测。RV-01 这类「页面直接报错」的阻断问题，仅靠内核单测发现不了，是真实浏览器检查兜住了底；而带行号的问题清单让责任人与修复动作非常明确。")
    body(doc, "作为组长，我也犯过两个错误：一是初期想把需求文档写得面面俱到，导致待确认项过多、拖慢 G1，后来改为「首版做七件事、明确六项不做」才收敛；二是初期对 P2/P3 的进度检查偏口头，后来改为看 tasks.json 状态与证据卡是否存在，才避免了「说做完了但证据缺失」。")

    h1(doc, "6　不足与改进方向")
    items(doc, [
        "需求解析仍为规则解析器，对口语化、方言化、复合条件（如「大约」「左右」「不超过」）的覆盖有限，后续应在保留人工确认的前提下引入大模型辅助解析，而不是让其直接产出数字。",
        "P4 由 P0/P3 轮值，独立评审仍存在同组视角局限；可引入外部评审清单或自动静态检查，进一步减少自我评审偏差。",
        "任务证据卡是依据任务清单与测试结果生成的模板化卡片，验收结论中的「通过」目前依赖测试结果与人工复核；后续可把部分人工复核项也改为机器可判定的检查。",
        "交付物中个人报告、PPT 的生成脚本已入库，但姓名、学号等封面信息仍需本人填写；仓库推送到 GitHub 也需组长账号完成。",
        "若扩展到真实工程，需要接入厂家真实载荷表与报价、补齐抗震与疲劳验算，并把审批与版本管理迁移到具备持久化与权限控制的系统，这些均超出首版范围，已在规格中声明。",
    ])

    h1(doc, "附录 A　本人负责或主笔的文件清单")
    table(doc, ["文件", "说明"], [
        ["docs/specs/spec.md、docs/specs/refs.md", "需求规格（7 项能力、6 项不做、失败边界、成功判据）与参考分析"],
        ["docs/design/design.md", "总体架构、模块边界、5 条接口契约、状态与数据流"],
        ["docs/design/adr/001、003、005", "范围取舍、结构化交接、溯源与人在回路三篇决策记录"],
        ["docs/tasks/tasks.json", "24 项任务、3 道门禁、验收标准与证据映射（唯一真相）"],
        ["src/agents/requirementAgent.js、src/agents/orchestrator.js", "确定性需求解析、字段合并、五智能体编排、traceId 与失败门禁"],
        ["docs/handoffs/2026-12-01-kickoff.md、2026-12-15-integration.md", "启动会与集成验收交接记录"],
        ["docs/review/2026-12-15.md", "独立评审终审记录（问题清单、严重度、修复状态）"],
        ["docs/presentation/RACKFORGE-答辩.pptx、演示脚本.md", "15 页答辩演示文稿与 8 分钟逐段演示脚本、问答口径"],
        ["README.md、项目说明.md、LICENSE", "仓库门面、交付导航、在线地址与管理方式、MIT 许可"],
    ], [7.4, 8.0], size=10)
    h1(doc, "附录 B　复现与验证命令")
    code_block(doc, [
        "npm install",
        "npm test                 # 24 条内核基准用例 -> docs/evidence/test-result.json",
        "npm run build            # 打包 dist/app.bundle.js 并组装 site/",
        "npm run serve            # 本地预览 http://127.0.0.1:5173/",
        "npm run ui-check         # 另开终端：21 项真实浏览器检查 + 截图",
        "npm run evidence         # 重新生成 24 份任务证据卡",
    ])
    out = os.path.join(OUTDIR, "P0-主控架构-个人设计报告.docx")
    doc.save(out)
    return out


# ============================== P1 设计内核 ==============================
def build_p1():
    doc = init_doc("P1 设计内核")
    cover(doc, "智能设计理论与应用", "课程个人设计报告", "智架工坊 RACKFORGE：模块化仓储货架多智能体智能设计系统",
          "P1　设计内核", "＿＿＿＿＿＿＿＿＿＿＿＿", "P0、P1（本人）、P2、P3（共 4 人，P4 独立评审轮值）", "＿＿＿＿＿＿＿＿", "2026 年 12 月 15 日")
    abstract(doc, [
        "本报告为「智架工坊 RACKFORGE」课程项目的个人设计报告（P1 设计内核）。本人负责规则知识组件、截面库与稳定系数、输入校验与几何推导、力学校核、方案优化、BOM 与造价模型，以及 24 条可脱离界面运行的内核基准测试。",
        "报告首先说明团队共同成果与本人工作的边界，然后按「规则—截面—几何—力学—优化—BOM」的顺序说明内核实现与默认场景的真实数值（推荐方案 1260 托、用钢 35.60 t、造价 ¥351,226.6、最大利用率 0.710），再总结关键取舍（简化但保守的力学模型、确定性穷举、规则与代码分离）、测试证据与反思。",
    ], "仓储货架；规则知识组件；GB 50017；简化力学模型；确定性优化；BOM；基准测试")
    h1(doc, "1　项目概述与团队共同成果")
    body(doc, "RACKFORGE 面向电商常温仓、制造业原料库、冷链周转仓与门店后仓等真实场景，把库区尺寸、托盘货物、搬运设备与目标库位数转化为可校核、可算造价、可追溯的横梁式托盘货架方案。系统分三层：交互前端（P2）、多智能体编排器（P0）与设计内核（P1，本人负责）；规则与截面数据集中在 RACK-RULES-1.0.0，界面只负责采集输入与展示结构化结果，任何几何、力学、造价计算都不在界面中发生。")
    body(doc, "团队共同成果包括：在线系统（https://rackforge-design.app.workbuddy.host/?sharecode=O73HH6MBR2）、完整仓库与文档、24 项任务证据、答辩材料与 4 份个人报告。其中界面交互、编排与部署由 P2、P0、P3 负责；本报告所涉及的内核模块、规则手册与内核测试是本人独立完成的工作。")
    h1(doc, "2　本人角色与独立完成的工作")
    h2(doc, "2.1　负责范围与文件边界")
    table(doc, ["文件", "职责", "不负责的部分"], [
        ["src/core/rules.js", "16 条规则、6 种横梁与 5 种立柱规格、钢材参数、荷载系数、限值、单价、偏好权重、输入范围", "不含算法实现；不随界面改动而改"],
        ["src/core/sections.js", "截面特性 A/I/W/i 与单位线重；GB 50017 b 类截面稳定系数 φ(λ)", "不做截面库优化搜索"],
        ["src/core/layout.js", "输入校验、几何推导、按区块/层数生成布局", "不做截面选型与评分"],
        ["src/core/mechanics.js", "横梁抗弯/挠度/抗剪、立柱稳定与长细比，输出校核清单", "不含抗震/疲劳/二阶效应"],
        ["src/core/optimizer.js", "布局 × 截面组合枚举、偏好软上限、评分排序、三方案与失败信息", "不做界面提示文案之外的展示"],
        ["src/core/bom.js", "6 类常规构件（高宽比超限时加顶部拉结件）工程量与造价、CSV 输出", "不含真实厂家报价"],
        ["tests/run_tests.mjs、docs/tests.md、docs/design/rules.md", "24 条基准用例、测试策略、规则手册与算例", "页面级检查由 P3 的脚本负责"],
    ], [4.4, 8.0, 3.0], cap="表 1　P1 负责文件与职责边界", size=9.8)
    h2(doc, "2.2　规则知识组件 RACK-RULES-1.0.0")
    body(doc, "规则库是项目的知识资产：16 条规则按四组管理，带版本号 RACK-RULES-1.0.0 与目录 RULE_CATALOG，规则编号被校核项、评审项、界面规则库弹窗、方案书与证据卡共同引用。规则库独立于算法，使行业专家可以只审阅规则文件；替换厂家载荷表或报价时，只需修改 rules.js 并升版本、重跑基准断言。")
    table(doc, ["分组", "规则编号", "内容摘要", "数量"], [
        ["几何与布局", "R-01…R-08", "货架进深、横梁长度、层间节距、顶层余量与净高、每排组数、布局宽度、通道宽度、库位容量", "8"],
        ["结构校核", "R-09…R-13", "横梁抗弯、挠度、抗剪、立柱稳定与长细比、整架高宽比 6.0（超限配顶部拉结）", "5"],
        ["构造与造价", "R-14、R-15", "地脚螺栓、安全销、防撞护栏等构造计数；按分项重量 × 单价 + 附件计件汇总", "2"],
        ["边界声明", "R-16", "不含抗震、疲劳、叉车碰撞动力分析与消防喷淋布置；不替代正式设计文件", "1"],
    ], [2.6, 2.8, 8.4, 1.6], cap="表 2　16 条规则的分组", size=10, center_cols=[1, 3])
    body(doc, "几何规则的关键表达式：R-01 货架进深 D_rack = 托盘进深 + 100 mm；R-02 横梁长度 L_beam = n × 托盘长 + (n+1) × 100 mm；R-03 层间节距 P_y = 货物高度 + 350 mm（200 mm 提升净空 + 150 mm 横梁高度余量），底层梁顶标高 150 mm；R-04 顶层立柱余量 250 mm、梁柱顶至净高留 300 mm；R-05 每排组数 m = ⌊(L − 2×100 − 90)/(L_beam + 90)⌋；R-06 布局宽度 W_used = k×2×D_rack + (k+1)×A + 2×100 ≤ 库区进深；R-07 通道按搬运设备取值（前移式 3200、平衡重 4000、步行堆高机 2400、手动搬运车 2000 mm）；R-08 容量 N_pos = k×2×m×N层×n托/组。")
    h2(doc, "2.3　截面库、截面特性与稳定系数")
    body(doc, "截面库包括 6 种冷弯 C 型横梁（C100×50×2.0、C120×50×2.5、C140×60×2.5、C140×60×3.0、C160×65×3.0、C180×70×3.5）与 5 种矩形冷弯空心立柱（U70×50×2.0 至 U120×80×3.0），材料按 Q235 取 fy = 235 MPa、抗弯/稳定设计强度 f = 205 MPa、抗剪 120 MPa、E = 206 GPa、密度 7850 kg/m³。横梁截面特性按薄壁近似：A = t(h + 2b)，I = t·h³/12 + 2·b·t·(h/2 − t/2)²，W = I/(h/2)，腹板面积 A_w = (h − 2t)·t；立柱取矩形空心截面并取弱轴惯性矩 I_min，回转半径 i = √(I_min/A)。")
    body(doc, "立柱稳定系数按 GB 50017-2017 b 类截面曲线实现：正则化长细比 λ_n = (λ/π)·√(fy/E)；当 λ_n ≤ 0.215 时 φ = 1 − 0.65λ_n²；否则 φ = [α₂ + α₃λ_n + λ_n² − √((α₂ + α₃λ_n + λ_n²)² − 4λ_n²)] / (2λ_n²)，取 α₂ = 0.965、α₃ = 0.300。默认立柱 U70×50×2.0 的 λ = 90.5（限值 150），φ = 0.618，稳定承载力 φ·A·f 约 58.8 kN。")
    table(doc, ["截面", "A / mm²", "I 或 I_min / mm⁴", "W / mm³ 或 i / mm", "线重 / (kg·m⁻¹)"], [
        ["横梁 C140×60×2.5", "650", "1,989,635", "W = 28,423 mm³", "5.10"],
        ["立柱 U70×50×2.0", "464", "I_min = 193,859", "i = 20.44 mm", "3.64"],
    ], [3.8, 2.4, 3.4, 3.6, 3.2], cap="表 3　默认推荐方案的关键截面特性（由 sections.js 计算）", size=10, center_cols=[1, 2, 3, 4])
    h2(doc, "2.4　输入校验与几何推导")
    body(doc, "validateInput 对库区（长 5–300 m、进深 5–200 m、净高 3–30 m）、托盘（600–2000 mm、单托 50–5000 kg）、目标库位（1–50000）、通道宽度（1500–8000 mm）、最大层数（1–8）、搬运设备类型、偏好档位逐项校验，错误以字段级可读文本返回，绝不静默截断；未显式给出通道宽度时按搬运设备取规则默认值。")
    body(doc, "deriveGeometry 将输入转为几何常量。以默认场景（库区 60000×40000×9000 mm，托盘 1200×1000×1500 mm，每跨 2 托，前移式叉车通道 3200 mm，最大 6 层）为例：L_beam = 2×1200 + 3×100 = 2700 mm；D_rack = 1000 + 100 = 1100 mm；组距 = 2700 + 90 = 2790 mm；每排组数 = ⌊(60000 − 200 − 90)/2790⌋ = 21 组；层距 = 1500 + 350 = 1850 mm，净高 9000 mm 下最多 4 层；进深方向上 ⌊(40000 − 200 − 3200)/(2×1100 + 3200)⌋ = 6 个双排区块；因此空间极限库位数为 6×2×21×4×2 = 2016 托，架高由 H_rack = 150 + (N−1)×1850 + 1500 + 250 计算（N=3 时为 5600 mm，高宽比 5.09 ≤ 6.0）。")
    body(doc, "失败信息同样属于内核输出：输入非法返回 INVALID_INPUT；库长放不下一组梁返回 NO_BAYS；净高不足一层、进深放不下双排区块或空间极限库位低于目标返回 NO_LAYOUT，并附上最大可达库位与改进建议；几何可行但无截面满足强度/稳定时返回 NO_SECTION，并列出被跳过布局及原因。")
    h2(doc, "2.5　简化力学模型")
    body(doc, "横梁按简支梁计算，计算跨度取净跨 L = L_beam。单根横梁承担的标准值荷载 P_k = 每跨托盘数 × 单托重力 / 2（两侧梁均分），设计值 P_d = 1.25 × P_k（动力系数），线荷载 w_d = P_d/L；弯矩 M = w_dL²/8，剪力 V = w_dL/2，弯曲应力 σ = M/W ≤ 205 MPa；剪应力 τ = V/A_w ≤ 120 MPa；挠度采用标准值组合 δ = 5w_kL⁴/(384EI) ≤ L/200。默认 C140×60×2.5 的结果是 σ = 145.6 MPa（利用率 0.710）、δ = 6.13 mm（限值 13.5 mm，利用率 0.454）、τ = 18.2 MPa（利用率 0.151）；而薄弱截面 C100×50×2.0 的 σ 约 319.9 MPa，被内核直接判为不可行（T-04）。")
    body(doc, "立柱按轴心受压稳定计算。最不利构件取内柱：每层荷载为层数 × 每跨托盘数 × 单托重力 / 2，叠加立柱自重后 N = 1.25 × 轴力 × (1 + 0.05 梁自重系数) + 1.2 × 自重；计算长度取层间节距（K = 1.0，层间横梁提供侧向支承），λ = P_y/i ≤ 150，N/(φA) ≤ 205 MPa。默认 U70×50×2.0 的轴力约 38.9 kN，λ = 90.5，φ = 0.618，稳定利用率 0.662，最大利用率取横梁控制项 0.710。")
    h2(doc, "2.6　优化器：穷举、软上限与三套方案")
    body(doc, "优化器不采用随机搜索或启发式，而是在有限空间中做确定性穷举：先遍历区块数（1…maxBlocks）与层数（1…maxLevels），保留容量不低于目标且几何可行的布局（默认 5 个）；再对每个布局穷举 6 种横梁 × 5 种立柱共 30 个截面组合（合计 150 个组合），逐项校核并要求最大利用率不超过当前偏好的软上限；同一布局下取造价最低的可行组合作为一个候选。候选再按 score = cost × (1 + safetyWeight × maxUtil²) 排序，依次取出「推荐（评分最优）、成本最低、安全裕度最高」并去重，补足至 3 套。")
    table(doc, ["偏好", "safetyWeight", "利用率软上限", "默认场景推荐截面", "造价 / 元", "最大利用率"], [
        ["均衡（默认）", "0.9", "0.92", "C140×60×2.5 + U70×50×2.0", "351,226.6", "0.710"],
        ["成本优先", "0.0", "1.00", "C120×50×2.5 + U70×50×2.0", "326,657.3", "0.991"],
        ["安全冗余 + 单托 1.2 t", "3.5", "0.80", "C140×60×3.0 + U90×70×2.0", "434,995.4", "0.714"],
    ], [3.4, 2.2, 2.2, 4.2, 2.0, 1.6], cap="表 4　偏好如何改变截面选型（由 runPipeline 实测）", size=9.8, center_cols=[1, 2, 4, 5])
    body(doc, "默认均衡场景的三套候选为：推荐 1260 托（5 区块×3 层，35.60 t，¥351,226.6，最大利用率 0.710）；备选 1512 托（6 区块×3 层，42.72 t，¥421,471.9，0.710）；备选 1344 托（4 区块×4 层，37.34 t，¥368,647.4，0.882）。第三套因高宽比 6.77 超过 6.0，自动计入顶部拉结件并写入校核提示。成本优先比均衡省 7.0% 造价，但利用率升到 0.991；安全冗余在重载场景下升级截面并把利用率压回 0.714，说明偏好参数不是装饰，而是真实改变选型。")
    h2(doc, "2.7　BOM 与造价模型")
    body(doc, "BOM 由几何推导而非手工填写：立柱数量 = 排数 × (组数+1) × 2，横梁数量 = 排数 × 组数 × 2 × 层数，框架斜撑按每片框架 ⌈(架高−150)/1500⌉ 且不少于 2 道，单组长度按 2×进深 + √(进深² + 层距²) 估算；附件按规则计件：每立柱 2 套地脚膨胀螺栓、每梁 2 个安全销、每区块 4 个防撞护栏；高宽比超限时增加顶部拉结件（每排 2 处）。常规 6 类构件为立柱、横梁、框架斜撑组件、地脚膨胀螺栓、横梁安全销、立柱防撞护栏；重量类按元/kg，附件按元/件，合计得到总重、总造价、单托位造价与单托位用钢。默认推荐方案总重 35,602.3 kg、总造价 ¥351,226.6、单托位 278.8 元、28.3 kg/托位。bomToCSV 输出 UTF-8 BOM、11 列表头、明细与合计行，确保中文环境下 Excel 直接打开不乱码。")

    h1(doc, "3　关键设计决策与取舍")
    h2(doc, "3.1　简化但保守的力学模型")
    body(doc, "课程项目无法做完整有限元与抗震分析，因此采用简支梁 + 轴压稳定的简化模型，但通过 1.25 动力系数、1.2 永久系数、1.05 梁自重系数、L/200 挠度限值与 GB 50017 稳定曲线保持保守倾向。取舍是放弃了二阶效应、扭转、冷弯薄壁有效宽度与节点刚度，换来公式透明、每步可展示、可手算复核。实际工程仍须由持证结构工程师按规范与厂家载荷表复核，这一点写入 R-16 与方案书。")
    h2(doc, "3.2　确定性穷举而非启发式优化")
    body(doc, "可行组合规模只有 5×30＝150 个，穷举即可得到确定性的全局最优，且任何排序结果都能复算；启发式算法虽然可扩展到更大空间，但会引入参数与不可解释性，不适合「每个数字都要能对上公式」的课程场景。偏好软上限的引入使安全冗余偏好不会被「最便宜但利用率逼近 1.0」的组合破坏。")
    h2(doc, "3.3　规则与代码分离")
    body(doc, "所有系数、限值、截面与单价都集中在 rules.js，算法文件只读不写。好处是替换厂家数据只需改一处并升版本；代价是部分公式与参数分散在两个文件，评审时需要交叉核对——RV-03 正是这样发现层间节距常量曾为 150 而规则文本写 350，后统一为 350 并在 rules.md 增加算例作为交叉校验。")
    h2(doc, "3.4　BOM 与造价作为几何的纯函数")
    body(doc, "BOM 不维护独立状态，而是由布局与截面重新推导，保证界面切换方案、导出 CSV、方案书与溯源包中的数量与金额一致（T-09 断言明细求和等于合计）。代价是每次方案评估都重新计算 BOM，但组合数仅 150，性能足够。")

    h1(doc, "4　验证与证据")
    body(doc, "内核测试共 24 条（tests/run_tests.mjs），不依赖浏览器与网络，可在干净机器直接复跑，最近一次结果 24/24 通过（2026-12-15T10:30:52Z，记录于 docs/evidence/test-result.json 与 test-run.log）。测试按主题分布如下：")
    table(doc, ["主题", "用例", "关键断言"], [
        ["规则与截面", "T-01、T-02、T-05、T-24", "默认输入校验通过；每跨 1 托时梁长 = 1×L + 2×100；φ(λ) 随长细比单调下降；规则目录 16 条自洽且版本一致"],
        ["梁柱校核", "T-03、T-04", "C140×60×2.5 三项利用率 0.710/0.454/0.151 通过；C100×50×2.0 σ≈319.9 MPa 被拦截"],
        ["布局与优化", "T-06、T-07、T-08、T-10、T-11、T-12、T-23", "默认产出 3 方案且 traceId=RF-b3d7cb10；容量 1260 自洽且 ≥1200；几何不越界；成本/安全偏好改变选型；高宽比超限配顶部拉结；候选去重且不超过软上限"],
        ["BOM 与导出", "T-09、T-22", "明细合计 = 总重 35602.3 kg / 总造价 351226.6 元；CSV 含 UTF-8 BOM、11 列表头与合计行"],
        ["可复现与评审", "T-13、T-14", "重复运行逐字段一致；评审 6/6 强制规则通过、verdict=pending_human_approval"],
        ["失败与边界", "T-15…T-19", "负重量 INVALID_INPUT；目标/净高/进深不足 NO_LAYOUT 并给量化原因；每跨 1 托 + 手动搬运车走独立分支且可行"],
        ["需求解析", "T-20、T-21", "一句话解析 6 类字段；mergeInput 只覆盖识别字段"],
    ], [2.7, 3.9, 8.8], cap="表 5　24 条内核基准用例的主题分布", size=9.8)
    body(doc, "此外，本人配合 P3 的真实浏览器检查（21/21 通过）确认内核结果在界面上的呈现与导出一致；评审记录 RV-03、RV-04 均涉及内核口径与文档数值，修复后已复测。")

    h1(doc, "5　团队协作过程与反思")
    body(doc, "与 P0 的协作集中在接口契约：runPipeline 的输出对象是前端与导出层唯一的消费入口，任何新增字段先在 design.md 契约表中登记，再改内核与界面，避免「前端猜字段」。与 P2 的协作集中在数据形态：方案对象中的 layout、beamResult、uprightResult、checks、bom、metrics 与 warnings 就是界面校核页、清单页与三维拾取卡片的数据来源。与 P3 的协作集中在结果格式：test-result.json 被 P3 的证据生成脚本直接读取，因此测试输出必须保持稳定的 id/name/pass 结构。")
    body(doc, "反思有三点。第一，规则文本与常量必须单源。RV-03 说明「文档写一套、代码写另一套」的风险，后续所有规则变更都要求同步规则目录文本与 rules.md 算例。第二，测试是文档可信度的底线。RV-04 后我主动把设计文档中的估算值替换为内核真实输出，并在 rules.md 中写了默认场景完整手算算例，使任何人都能用计算器对上 2700、1850、5600、1260 等数字。第三，简化模型要明确说「不做什么」。与其让评审误以为系统能算抗震，不如把 R-16 写进规则库、校核页与方案书，诚实声明边界。")

    h1(doc, "6　不足与改进方向")
    items(doc, [
        "截面特性采用薄壁近似（忽略卷边、圆角、冷弯弯角强化与有效宽度），冷弯薄壁的畸变屈曲与扭转效应未考虑；下一步可引入厂家截面特性表与有效宽度法。",
        "立柱按内柱轴压最不利计算，未做活荷载最不利布置、偏心与水平荷载组合；抗震与风载完全在范围外（R-16）。",
        "斜撑与附件按构造经验估算（每 1500 mm 一道、每立柱 2 套螺栓等），与真实厂家构造可能有差异；单价为市场估算，仅用于方案比选。",
        "优化目标仅考虑造价与利用率，未考虑安装工期、仓库吞吐、通道数量对作业效率的影响；后续可扩展多目标权重并让用户配置。",
        "截面库仅 6 梁 + 5 柱，极端重载或超大跨度场景可能无解并返回 NO_SECTION；需要更大截面库或组合梁方案。",
    ])

    h1(doc, "附录 A　本人负责文件清单")
    table(doc, ["文件", "说明"], [
        ["src/core/rules.js", "规则知识组件 RACK-RULES-1.0.0（16 条规则、截面库、单价、限值、偏好、输入范围）"],
        ["src/core/sections.js", "截面特性与 GB 50017 b 类截面稳定系数；截面库查询"],
        ["src/core/layout.js", "validateInput、deriveGeometry、buildLayout 与失败码"],
        ["src/core/mechanics.js", "checkBeam、checkUpright、evaluateChecks、strengthUtilization"],
        ["src/core/optimizer.js", "optimize：布局 × 截面组合枚举、偏好软上限、评分与三方案"],
        ["src/core/bom.js", "buildBOM、bomToCSV"],
        ["tests/run_tests.mjs", "24 条内核基准用例与结果落盘"],
        ["docs/design/rules.md、docs/tests.md", "规则手册（含默认场景手算）与测试策略、追踪矩阵"],
        ["docs/evidence/test-result.json、test-run.log、T-006.md 等", "最近一次测试结果与任务证据卡"],
    ], [7.4, 8.0], size=10)
    h1(doc, "附录 B　复现命令与默认场景手算摘要")
    code_block(doc, [
        "npm install && npm test        # 24/24 PASS -> docs/evidence/test-result.json",
        "node -e \"import('./src/agents/orchestrator.js').then(async m=>{const l=await import('./src/core/layout.js');",
        "  console.log(m.runPipeline(l.DEFAULT_INPUT).traceId)})\"   # RF-b3d7cb10",
        "手算摘要：L_beam=2700，D_rack=1100，P_y=1850，组数=21，层数=3，",
        "  H_rack=150+2×1850+1500+250=5600 mm；库位=5×2×21×3×2=1260；",
        "  横梁 σ=145.6 MPa(0.710)；立柱 λ=90.5、φ=0.618、利用率 0.662。",
    ])
    out = os.path.join(OUTDIR, "P1-设计内核-个人设计报告.docx")
    doc.save(out)
    return out


# ============================== P2 交互前端 ==============================
def build_p2():
    doc = init_doc("P2 交互前端")
    cover(doc, "智能设计理论与应用", "课程个人设计报告", "智架工坊 RACKFORGE：模块化仓储货架多智能体智能设计系统",
          "P2　交互前端", "＿＿＿＿＿＿＿＿＿＿＿＿", "P0、P1、P2（本人）、P3（共 4 人，P4 独立评审轮值）", "＿＿＿＿＿＿＿＿", "2026 年 12 月 15 日")
    abstract(doc, [
        "本报告为「智架工坊 RACKFORGE」课程项目的个人设计报告（P2 交互前端）。本人负责页面结构与视觉样式、Three.js 三维视口、任务书表单与一句话需求交互、结果面板（方案/校核/清单/日志）、审批与规则库弹窗、导出与打印交互，以及前端状态管理。",
        "报告先说明团队共同成果与本人独立工作的边界，再介绍三栏式界面与数据单向流、实例化渲染与构件拾取、应力着色与层间展开的实现，结合 21 项真实浏览器检查、16 张截图与两个真实缺陷（toast 未定义、空态视口头未隐藏）的修复过程进行总结与反思。",
    ], "三维可视化；Three.js；InstancedMesh；交互设计；人在回路；可追溯")
    h1(doc, "1　项目概述与团队共同成果")
    body(doc, "RACKFORGE 把库区尺寸、托盘货物、搬运设备与目标库位数转化为可校核、可算造价、可追溯的横梁式托盘货架方案。系统采用三层架构：P1 的纯函数内核负责全部几何、力学、优化与 BOM 计算；P0 编排五个智能体并生成溯源；P2 负责浏览器中的全部呈现与交互；P3 负责构建、部署与自动化证据。我的工作原则是：交互层只采集输入与展示结构化结果，不在界面中做任何工程计算，也不维护第二套业务规则。")
    body(doc, "团队共同成果包括在线系统（https://rackforge-design.app.workbuddy.host/?sharecode=O73HH6MBR2）、完整仓库、24 条内核测试、21 项页面检查、16 张截图、3 份导出样例、5 篇 ADR、24 份任务证据卡、答辩材料与 4 份个人报告。规则、内核与测试（P1）、编排与规格（P0）、构建与部署（P3）属于队友的独立产物；本报告只展开本人负责的界面与交互部分。")
    h1(doc, "2　本人角色与独立完成的工作")
    h2(doc, "2.1　负责范围与文件清单")
    table(doc, ["文件", "规模", "职责"], [
        ["index.html", "176 行", "三栏布局骨架：左侧任务书表单与预设、中部三维视口与 KPI、右侧四标签页、底部状态栏、弹窗与打印容器"],
        ["assets/app.css", "976 行", "深色工业控制台主题：CSS 变量、栅格布局、组件样式、响应式退化、@media print 打印版式"],
        ["src/ui/scene.js", "599 行", "Three.js 视口：相机/灯光/轨道控制、实例化构件渲染、应力着色、层间分解、视角切换、Raycaster 拾取"],
        ["src/ui/app.js", "1050 行", "状态管理、表单读写、预设与一句话解析交互、流水线动画、标签页与面板渲染、审批与规则库弹窗、导出/打印触发"],
        ["src/ui/report.js", "314 行", "方案书 Markdown / 打印版 HTML、溯源包 JSON、示例 CSV 的生成（与 P3 共同验收数据一致性）"],
    ], [3.4, 1.6, 10.4], cap="表 1　P2 负责文件与规模", size=10, center_cols=[1])
    h2(doc, "2.2　信息架构与视觉语言")
    body(doc, "页面采用三栏工作台布局：左栏是「设计任务书」，包含 4 个场景预设卡片、一句话需求输入框与解析按钮、分组参数表单、偏好三档切换与「启动智能设计」主按钮；中栏是三维视口，左上角悬浮视角工具（轴测/正视/侧视/俯视/重置）、层间展开滑杆与应力着色开关，顶部有流水线五节点进度条与方案徽标，视口下方是 KPI 条（库位数、用钢量、造价、最大利用率、高宽比）；右栏是四个标签页（方案、校核、清单、日志）与底部操作条（工程师审批、导出方案书、打印/PDF、溯源包）。")
    body(doc, "视觉上采用深色工业控制台风格：石墨底（#0A0F16 系）、琥珀色（#FFB020）作主强调、青绿（#35D0BA）作数据强调、红色仅用于风险与超限，所有颜色由 CSS 变量统一管理。这样处理的原因有二：三维场景在深色背景下线条与应力色更清晰；琥珀与青绿在色觉缺陷下仍可区分，而应力色阶（绿→黄→橙→红）不会与界面主色混淆。")
    h2(doc, "2.3　Three.js 视口与实例化渲染")
    body(doc, "视口基于 Three.js 0.160 构建：WebGLRenderer 开启抗锯齿、像素比上限 2、ACES Filmic 色调映射（曝光 1.12），场景加指数雾；透视相机视场 36°，OrbitControls 开启阻尼（0.085）、限制最大俯仰角与缩放范围（2.5–340）。灯光由半球光与三盏方向光（主光、冷色补光、暖色轮廓光）组成，保证琥珀色横梁与灰蓝立柱有层次。")
    body(doc, "构件渲染采用按类别实例化：立柱、横梁、斜撑、托盘、货物各用一个 InstancedMesh，视口顶部拉结按需创建；每个实例通过矩阵写入位置与缩放，通过 setColorAt 写入逐实例颜色。与「每个构件一个 Mesh」相比，实例化把默认方案的数百至数千个构件压缩为少量绘制调用，既降低内存占用，也保证轨道旋转与缩放流畅。库区边界用线框标出，通道以半透明琥珀条带与两侧警戒线表示，地面网格提供尺度参照。")
    table(doc, ["实例网格", "数量来源（默认推荐方案）", "颜色与作用"], [
        ["立柱 uprightMesh", "排数 × (组数+1) × 2 = 10 × 22 × 2 = 440", "灰蓝；左右立柱片，拾取可定位到区块/排/轴线"],
        ["横梁 beamMesh", "排数 × 组数 × 2 × 层数 = 10 × 21 × 2 × 3 = 1260", "琥珀；每层前后两根，控制利用率 0.710"],
        ["斜撑 braceMesh", "排数 × 框架片数 × 道数 × 2", "深灰蓝；框架斜撑与横撑，不参与拾取卡片"],
        ["托盘 palletMesh", "库位数 × 1 = 1260", "木色；托盘底座，颜色带确定性微差避免整块"],
        ["货物 loadMesh", "库位数 × 1 = 1260", "浅木色；托盘上货物，按层错开颜色"],
        ["顶部拉结 topTieMesh", "条件创建：高宽比 > 6.0 时 rows 个", "浅灰；四层方案或冷链场景出现，并带提示"],
    ], [3.4, 5.4, 6.6], cap="表 2　实例化网格与默认场景规模", size=9.8)
    h2(doc, "2.4　构件拾取、应力着色与层间分解")
    body(doc, "拾取使用 Raycaster：pointerdown 记录起点，pointerup 时若位移超过 5 px 判定为拖拽旋转并忽略，否则对可拾取网格求交，取最近命中实例的 instanceId 反查构件信息（类型、规格、区块/排/组/层、跨度、利用率），弹出拾取卡片。这个 5 px 阈值解决了「想旋转视角却误触拾取」的常见问题。")
    body(doc, "应力着色按构件最大利用率映射到连续色阶：0.0 绿 → 0.5 黄绿 → 0.75 黄 → 0.9 橙 → 1.0 红 → 1.3 深红，开启时视口右下角显示图例。横梁使用其抗弯/挠度/抗剪三项利用率的较大值，立柱使用稳定利用率；开启后每个实例的 setColorAt 被重写并标记 needsUpdate。层间分解只修改各层在渲染矩阵中的纵向偏移量（exploded view），不改变内核给出的几何、校核与 BOM，并在界面上以提示说明「仅影响三维显示」。")
    figure(doc, SHOT + "01_initial_overview.png", "图 1　默认场景首屏：三维视口、流水线进度、方案卡片与 KPI 条")
    figure(doc, SHOT + "05_stress_coloring.png", "图 2　应力着色：按利用率分档着色并显示图例（控制项为横梁抗弯）")
    h2(doc, "2.5　状态管理与交互流程")
    body(doc, "前端只有一个状态对象：当前输入、当前结果（含三套方案与 traceId）、活动方案下标、审批记录、解析说明、当前标签页、流水线动画阶段与表单「脏」标记。表单字段通过 data-field 与 data-scale 统一读写，避免手写几十个 getter；切换预设、一句话解析结果、恢复默认都走同一套 writeForm。")
    body(doc, "点击「启动智能设计」后，界面先锁定按钮与标签页（防止并发覆盖），再按 REQ→LAYOUT→CHECK→OPT→REVIEW 的节拍点亮顶部节点并实时追加日志，约 2 秒后调用 finalize 统一刷新视口、KPI、方案卡片、校核、清单与状态栏。若结果失败，则清空方案与视口，表单顶部与视口空态同时显示原因与建议，不保留上一方案的半成品数字。切换方案会同步更新三维视口、KPI 与各标签页，并清空审批记录、提示「切换方案后原审批自动失效」；修改参数或重新设计同样使审批失效。")
    body(doc, "审批弹窗要求填写审批人姓名（必填校验）、岗位/专业（默认「结构工程师」）并勾选「我已复核本方案的校核结果与提示项」，提交后记录审批人、岗位、时间与方案，写入界面徽标、方案卡片、日志页、方案书与溯源包；已审批后按钮禁用并显示「已审批通过」。规则库弹窗读取内核的 RULE_CATALOG，逐条展示 16 条规则的编号、名称与表达式。")
    h2(doc, "2.6　导出与打印交互")
    body(doc, "导出入口集中在底部操作条与清单页：「导出方案书」生成 Markdown（含输入、三方案对比、推荐理由、校核算式、BOM 汇总、审批信息、依据与免责声明）；「导出 CSV」生成 BOM 清单；「溯源包」生成完整 JSON；「打印 / PDF」把打印版方案书 HTML 注入 printRoot，在 @media print 下隐藏应用界面、仅输出文档。导出文件名统一带 traceId 与方案字母，便于归档与对照。")

    h1(doc, "3　关键设计决策与取舍")
    h2(doc, "3.1　实例化渲染而非逐构件网格")
    body(doc, "默认方案有 440 根立柱、1260 根横梁、1260 个托盘与 1260 个货物，若逐构件创建 Mesh，对象数与绘制调用会急剧上升。实例化后每类构件只有一个 Mesh 与一份几何体，仅矩阵与颜色不同，性能与内存都更可控。代价是拾取与逐实例着色需要自己维护 instanceId 到语义信息的映射，代码复杂度高于「一个 Mesh 一个 userData」；这部分复杂度被封装在 scene.js 内，对外仍只暴露 setScheme / setStress / setExplode / setView 等少量方法。")
    h2(doc, "3.2　视口只渲染、不计算")
    body(doc, "视口的所有尺寸、位置与颜色都来自内核输出的 layout 与 scheme，前端不重新推导任何几何常量。这样做的收益是：界面显示的与测试验证的、导出文件里的数字必然同源；代价是前端对后端数据结构有较强依赖，需要 P0 在 contract 变更时同步通知，并在 design.md 登记字段。")
    h2(doc, "3.3　展示偏移与真实参数隔离")
    body(doc, "层间展开若直接改层距，会让人误以为方案参数发生了变化；因此它只作用于渲染矩阵的展示偏移，不进入 BOM、校核或导出。同理，应力着色只改材质颜色，不改变任何数据。这条「展示不污染数据」的原则也写在视口工具提示里（「仅影响三维显示，用于查看各层构造」）。")
    h2(doc, "3.4　审批与失败态的交互约束")
    body(doc, "审批是安全相关动作，所以交互上做了三重防错：姓名必填、复核确认必须勾选、切换方案或重新设计后自动失效；失败态则要求同时给出可读原因与改进建议，并在视口与表单两处提示，避免用户只看到空白画布。代价是演示路径更长，但换来责任边界清晰与更少的误操作。")

    h1(doc, "4　验证与证据")
    body(doc, "真实浏览器检查由 P3 的 scripts/ui_check.mjs 驱动本机 Chrome 完成，共 21 项，全部通过，且全程无未捕获页面错误；检查同时产出 16 张截图（docs/evidence/screenshots/01…16）与 3 份导出样例。与前端直接相关的检查包括：")
    table(doc, ["检查项", "实测输出", "对应实现"], [
        ["首屏自动完成设计", "RF-b3d7cb10 / 3 schemes", "boot 自动以默认输入运行并 finalize"],
        ["校核页显示强制规则全部通过", "6/6 通过", "renderChecksTab 消费 checks 与 ruleId"],
        ["清单页显示 BOM 明细 / 日志页 5 个智能体交接", "—", "renderBomTab / renderLogTab 消费 bom 与 trace"],
        ["切换方案 B 生效", "备选方案 1512 托", "switchScheme 同步视口、KPI 并清审批"],
        ["应力着色开启并显示图例", "—", "setStress → 图例渲染"],
        ["点击三维构件显示拾取卡片", "C140×60×2.5 横梁 · 区块4·后排·第13组·第3层", "Raycaster + 5 px 位移阈值"],
        ["冷链预设生成方案并出现高宽比提示", "高宽比 7.83 > 6.0，提示顶部拉结", "方案切换后 warnings 渲染"],
        ["一句话需求解析并回填表单 / 重新运行成功", "length=50, target=600, pref=safety；warnings=0", "handleParse → writeForm → executeDesign"],
        ["工程师审批写入状态 / 导出三类文件 / 打印", "RF-14b6bb74；方案书 2994 字符；CSV 8 行；打印 5644 字符", "submitApproval、doExport、doPrint"],
        ["规则库弹窗 / 非法输入 / NO_LAYOUT / 恢复默认", "16 条；INVALID_INPUT；NO_LAYOUT；RF-b3d7cb10", "规则库弹窗、renderVpEmpty 与表单错误"],
    ], [5.0, 5.2, 5.2], cap="表 3　与前端直接相关的 21 项页面检查（节选）", size=9.6)
    body(doc, "检查过程中发现并修复了两个真实缺陷：RV-01，事件处理器多处调用 toast 但未定义，每次触发即抛 ReferenceError，补齐 toast 函数后页面错误归零；RV-02，空态渲染函数误写不存在的 refs.vpHidden，导致非法输入时视口顶部仍显示上一方案指标条，改为隐藏 vpHead 后复核截图 15 正常。这两个问题都无法被内核单测发现，说明页面级检查对交互层是必要的。")

    h1(doc, "5　团队协作过程与反思")
    body(doc, "前端是集成冲突最集中的一层：P1 的方案对象字段、P0 的 trace 与审批结构、P3 的构建与页面检查都会汇聚到 src/ui。我的做法是先与 P0 确认契约字段，再搭静态布局与占位数据，最后接入真实结果；导出与打印的数据形态与 P3 共同验收，确保方案书、CSV、溯源包与界面一致。页面检查脚本由 P3 维护，但检查项与操作路径由我配合确认，出现失败时先定位是脚本选择器还是界面缺陷。")
    body(doc, "反思有三条。第一，交互层不能只靠肉眼验收：RV-01 这种「每次点按钮都报错」的问题，在没有页面错误监听时很容易被忽略，接入 pageerror 计数后发现并修复。第二，三维视觉的第一版并不好：托盘与货物初始尺寸偏大、彼此遮挡，看起来像整块橙色积木；后来把托盘底座与货物缩小留缝、给实例加确定性色差、增加通道条带对比，才获得清晰的层次感。第三，空态与失败态需要与成功态同样认真设计：失败时同时清空视口与指标、在表单与画布两处说明原因，能显著减少用户「是不是坏了」的困惑。")

    h1(doc, "6　不足与改进方向")
    items(doc, [
        "仅适配桌面端大屏，未针对平板与手机做触控布局；窄屏下三栏会挤压，需要折叠为标签切换。",
        "无障碍支持不完整：部分按钮有 aria-label 与焦点样式，但弹窗焦点陷阱、屏幕阅读器语义与键盘全流程操作尚未系统测试。",
        "三维材质为基础 MeshStandardMaterial，没有使用贴图或环境反射；构件造型为简化长方体，未做真实 C 型钢截面轮廓。",
        "当前仅有应力着色一种分析视图，缺少变形放大、尺寸标注、剖切与构件隐藏等工程查看功能。",
        "性能只在桌面 Chrome（含 SwiftShader 软件渲染）验证，未测试低端集显、大屏 4K 或超大仓库（数万实例）下的帧率。",
        "导出文件名与格式较固定，后续可提供字段选择、批量导出与直接生成 PDF 文件（当前依赖浏览器打印另存为 PDF）。",
    ])

    h1(doc, "附录 A　本人负责文件清单")
    table(doc, ["文件", "说明"], [
        ["index.html", "页面结构、表单字段、视口工具、标签页、弹窗与打印容器"],
        ["assets/app.css", "深色工业主题、三栏栅格、全部组件样式、@media print"],
        ["src/ui/scene.js", "Three.js 视口、实例化渲染、拾取、应力着色、层间分解、视角切换"],
        ["src/ui/app.js", "状态、表单、预设与解析交互、流水线动画、面板渲染、弹窗、导出/打印"],
        ["src/ui/report.js", "方案书 Markdown / 打印 HTML、溯源包 JSON、示例 CSV"],
        ["docs/evidence/screenshots/01…16_*.png", "由页面检查自动生成的界面证据截图"],
        ["docs/design/adr/004-rendering-and-instancing.md", "渲染与实例化决策记录（参与撰写与验收）"],
    ], [7.4, 8.0], size=10)
    h1(doc, "附录 B　前端验证命令")
    code_block(doc, [
        "npm run build && npm run serve     # 打包并在 http://127.0.0.1:5173/ 启动",
        "npm run ui-check                   # 21 项页面交互检查 -> docs/evidence/ui-check-result.json",
        "# 截图输出：docs/evidence/screenshots/；导出样例：docs/evidence/exports/",
    ])
    out = os.path.join(OUTDIR, "P2-交互前端-个人设计报告.docx")
    doc.save(out)
    return out


# ============================== P3 平台与数据 ==============================
def build_p3():
    doc = init_doc("P3 平台与数据")
    cover(doc, "智能设计理论与应用", "课程个人设计报告", "智架工坊 RACKFORGE：模块化仓储货架多智能体智能设计系统",
          "P3　平台与数据", "＿＿＿＿＿＿＿＿＿＿＿＿", "P0、P1、P2、P3（本人）（共 4 人，P4 独立评审轮值）", "＿＿＿＿＿＿＿＿", "2026 年 12 月 15 日")
    abstract(doc, [
        "本报告为「智架工坊 RACKFORGE」课程项目的个人设计报告（P3 平台与数据）。本人负责构建与依赖管理、零依赖静态预览服务、静态站点组装与在线发布、真实浏览器交互检查脚本、验收证据自动生成、导出/溯源包数据链路的验收、部署文档与复现说明。",
        "报告说明本人如何把「能运行」升级为「可复现、可验证、可发布」：esbuild 单文件 IIFE 打包与 Windows 兼容的手写递归复制、site/ 自包含静态产物、公开在线地址、Playwright-core 驱动本机 Chrome 的 21 项检查与 16 张截图、24 份任务证据卡自动生成，以及过程中遇到的 cpSync 静默退出 127、无头 WebGL 空白画布等问题与修复。",
    ], "构建打包；静态部署；Playwright；证据自动化；可复现性；可观测性")
    h1(doc, "1　项目概述与团队共同成果")
    body(doc, "RACKFORGE 是一个纯前端、确定性计算的货架方案设计系统：P1 提供规则与算法内核，P0 负责规格、契约与编排，P2 负责界面与三维交互，P3（本人）负责把源码变成可运行、可检查、可发布、可复核的交付物。系统的在线地址为 https://rackforge-design.app.workbuddy.host/?sharecode=O73HH6MBR2，打开即自动完成默认场景设计。")
    body(doc, "团队共同成果包括：在线系统、完整仓库（src、scripts、assets、tests、docs）、24 条内核测试、21 项页面检查、16 张截图、3 份导出样例、24 份任务证据卡、5 篇 ADR、答辩材料与 4 份个人报告。内核算法与规则属于 P1，界面与交互属于 P2，规格与契约属于 P0；本报告只展开本人独立负责的平台、数据与证据链路。")
    h1(doc, "2　本人角色与独立完成的工作")
    h2(doc, "2.1　负责范围与文件清单")
    table(doc, ["文件", "职责"], [
        ["scripts/build.mjs", "esbuild 打包 dist/app.bundle.js；手写递归复制组装 site/（index.html + assets/ + dist/）"],
        ["scripts/serve.mjs", "零依赖 Node HTTP 静态服务（PORT/HOST 可配，默认 5173）"],
        ["scripts/ui_check.mjs", "Playwright-core 驱动本机 Chrome 的 21 项页面交互检查，输出结果 JSON、16 张截图与 3 份导出样例"],
        ["scripts/gen_evidence.mjs", "由 tasks.json 与测试/页面结果生成 24 份证据卡，并校验交付物与证据文件存在性"],
        ["scripts/gen_ppt.py、scripts/gen_reports.py", "答辩 PPT 与 4 份个人报告的可复现生成脚本（本次交付新增）"],
        ["package.json、.gitignore、LICENSE", "依赖与脚本、忽略规则、MIT 许可"],
        ["docs/deploy.md、docs/evidence/*", "部署与发布说明、全部测试与证据产物"],
    ], [4.6, 10.8], cap="表 1　P3 负责文件与职责", size=10)
    h2(doc, "2.2　构建流水线与静态站点组装")
    body(doc, "构建脚本使用 esbuild 0.24 把 src/main.js 打包为 IIFE 单文件：minify、target=es2020、输出 dist/app.bundle.js，Three.js 0.160 一并打入，实测产物 588,143 字节。IIFE 单文件的好处是页面只需一个 script 标签、无模块跨域问题、无外部 CDN 请求，可直接由任意静态托管或本地文件服务提供。构建随后重建 site/ 目录，只复制 index.html、assets/、dist/ 三项，保证发布目录「纯净、自包含、与源码构建一一对应」。")
    body(doc, "这里遇到并解决了一个 Windows 兼容性问题：初版使用 fs.cpSync 递归复制 assets/，在当前环境脚本静默以退出码 127 结束，dist 已生成但 site/ 未组装完整。由于错误不抛异常、只在退出码上体现，最初很难察觉。修复方案是手写 copyDir：readdirSync 遍历、statSync 判断目录、copyFileSync 复制文件、mkdirSync 递归建目录，构建结束打印 site/ 就绪信息，并在部署文档的验收清单中核对三个目录均存在。该问题记录为评审项 RV-05。")
    h2(doc, "2.3　本地服务、在线发布与运维")
    body(doc, "scripts/serve.mjs 仅使用 node:http、node:fs、node:path：按请求路径映射到仓库根目录下的静态文件，默认 127.0.0.1:5173，可通过 PORT 与 HOST 覆盖；用于本地预览与页面检查的基地址。发布时以 site/ 为根目录发布为静态站点（WorkBuddy 站点托管）：应用名「智架工坊 RACKFORGE」，域名前缀 rackforge-design，公开分享链接无需登录。管理入口为「设置—数据管理—应用」，可查看状态、下线或重新发布。")
    body(doc, "docs/deploy.md 写明了干净机器的环境要求（Node ≥ 18、npm ≥ 9、支持 WebGL2 的 Chrome/Edge）、5 条命令的本地运行流程、构建细节、重新发布步骤、GitHub Pages / Nginx 等通用静态托管方式、回滚策略（重新发布上一个通过验收的 site/ 或 git revert 后重建；规则回退必须与测试断言和版本号一并回退）以及上线验收清单与常见问题（file:// CORS、无头环境 WebGL、端口占用、CHROME_PATH、RF_URL、规则改动的测试同步）。")
    h2(doc, "2.4　可观测性与自动化检查")
    body(doc, "项目的「可观测性」不依赖后端日志，而是由三层证据构成：内核测试结果、真实浏览器检查结果、任务证据卡。本人编写了后两层的自动化脚本。")
    body(doc, "scripts/ui_check.mjs 使用 playwright-core 1.49.1 启动本机已安装的 Chrome（默认 C:/Program Files/Google/Chrome/Application/chrome.exe，可用 CHROME_PATH 覆盖），无头模式附加 --enable-unsafe-swiftshader 与 --use-angle=swiftshader 以在没有 GPU 的环境里完成 WebGL 渲染；基地址默认 http://127.0.0.1:5173/，可用 RF_URL 覆盖。脚本监听 pageerror 与 console.error，先检查首屏、标签页、方案切换、应力着色、构件拾取、冷链预设高宽比提示、一句话需求解析与重跑、审批、三类导出、打印、规则库弹窗，再检查非法输入与 NO_LAYOUT 两个失败路径，最后恢复默认并断言无未捕获页面错误。每完成一个关键界面状态即截图到 docs/evidence/screenshots/，导出的方案书、BOM CSV、溯源包 JSON 保存到 docs/evidence/exports/（通过下载事件捕获）。")
    body(doc, "scripts/gen_evidence.mjs 读取 docs/tasks/tasks.json、test-result.json 与 ui-check-result.json，为 T-001…T-024 各生成一份 Markdown 证据卡：任务信息、交付物与验收标准、关联自动测试（含 PASS/FAIL 与名称）、关联页面检查（含实测输出）、证据文件存在性与大小。生成时若发现交付物或证据缺失，脚本以非零退出码结束并列出缺失项——在开发过程中它确实抓到了 T-020 交付物路径写错、T-023/T-024 文件尚未生成等问题，使「证据完整」成为可自动校验的门禁。")
    table(doc, ["产物", "内容", "位置"], [
        ["test-result.json / test-run.log", "24 条内核用例的逐条名称与通过状态、运行时间、Node 版本", "docs/evidence/"],
        ["ui-check-result.json", "21 项页面检查的名称、结果与实测输出（如 RF-b3d7cb10、RF-14b6bb74）", "docs/evidence/"],
        ["screenshots/01…16_*.png", "首屏、校核、清单、日志、应力、分解、正视、拾取、冷链警告、NL 解析、审批弹窗、已审批、已审批日志、规则库、非法输入、NO_LAYOUT", "docs/evidence/screenshots/"],
        ["exports/方案书.md、BOM.csv、溯源包.json", "经审批的方案书（2994 字符）、BOM CSV（8 行、UTF-8 BOM、11 列）、溯源包 JSON", "docs/evidence/exports/"],
        ["T-001.md…T-024.md", "24 份任务证据卡（由脚本从任务清单与结果生成）", "docs/evidence/"],
    ], [4.4, 7.6, 3.4], cap="表 2　可观测性与证据产物", size=9.8)
    figure(doc, SHOT + "03_bom.png", "图 1　清单页：BOM 工程量与造价（导出 CSV 与界面同源）", 13.6)
    h2(doc, "2.5　导出与溯源包数据链路验收")
    body(doc, "导出由 P2 的 report.js 实现，本人负责数据链路与文件级验收：方案书 Markdown 必须包含输入、三方案对比、推荐理由、校核算式、BOM 汇总、审批信息与依据声明；BOM CSV 必须以 UTF-8 BOM 开头、表头 11 列（序号、名称、规格、数量、单位、单重、总重、单价、计价方式、合价、备注）、末行合计，且明细求和等于方案总重与总造价；溯源包 JSON 必须能独立解析，包含 traceId、规则版本、输入、几何、三套方案、决策链与审批记录。页面检查脚本通过下载捕获实际导出文件并检查行数与大小（如方案书 2994 字符、CSV 8 行、溯源包 JSON 可解析），确保「界面显示、导出文件、内核结果」三者一致。")

    h1(doc, "3　关键设计决策与取舍")
    h2(doc, "3.1　单文件 IIFE 打包而非多模块或重型框架")
    body(doc, "项目本身是纯前端本地计算工具，没有后端与路由需求。选择 esbuild 单文件 IIFE 使页面只需一个脚本标签、可通过任意静态托管甚至本地文件服务访问、发布只需复制 site/。代价是产物约 588 KB（含 Three.js），首次加载略大；但相比引入打包服务器、开发服务器与框架运行时，交付复杂度显著降低，也更适合课程评委在任意机器直接打开。")
    h2(doc, "3.2　零依赖静态服务与自动化证据")
    body(doc, "本地预览服务只依赖 Node 标准库，避免「换个环境还要装 serve 包」；页面检查选 Playwright-core（仅驱动库，不下载浏览器），直接使用本机已安装的 Chrome，减少安装体积但需要本机有 Chrome 并可配置路径。证据生成选纯 Node 脚本而不是手工整理：可重复、可校验、可被评审抽查。代价是检查依赖端口 5173 与 Chrome 路径，部署文档中给出了 RF_URL 与 CHROME_PATH 两个环境变量作为兜底。")
    h2(doc, "3.3　发布为静态站点而非容器服务")
    body(doc, "系统无数据库、无用户系统、无服务端计算，发布为静态站点即可免运维、零成本、访问稳定。代价是审批记录只存在于当前浏览器会话与导出文件中，不能跨设备持久化；这与规格「首版不做账号与云端存储」一致，若未来需要多人协作与审批留痕持久化，应增加后端服务与权限控制。")
    h2(doc, "3.4　证据与任务编号显式绑定")
    body(doc, "证据卡不是简单罗列测试结果，而是按任务编号映射到对应验收标准和交付物；任务清单变更时重新运行 npm run evidence 即可同步。代价是任务描述、测试编号与 UI 检查项之间需要人工维护映射（如 T-012 对应审批类页面检查），若映射写错会出现「证据卡列出不相关检查」的问题，本次通过脚本的缺失检查与人工通读双向兜底。")

    h1(doc, "4　验证与证据")
    table(doc, ["验证项", "命令 / 方法", "结果"], [
        ["内核基准测试", "npm test", "24/24 PASS，失败 0（2026-12-15T10:30:52Z）"],
        ["页面交互检查", "npm run ui-check（需先 npm run serve）", "21/21 PASS，0 个未捕获页面错误（2026-12-15T10:29:12Z）"],
        ["构建产物", "npm run build", "dist/app.bundle.js 588,143 字节；site/ 自包含（index.html + assets + dist）"],
        ["静态站点发布", "以 site/ 发布为静态站点", "公开链接可访问，免登录，首屏自动生成 RF-b3d7cb10 三方案"],
        ["证据完整性", "npm run evidence", "24 份证据卡生成成功；所有交付物与证据文件存在性校验通过"],
        ["导出数据一致性", "页面检查下载捕获 + 人工核对", "方案书 2994 字符含审批信息；BOM CSV 8 行含合计；溯源包 JSON 可解析；三类文件与界面一致"],
    ], [3.2, 4.8, 7.4], cap="表 3　平台与数据相关验证结果", size=9.8)
    body(doc, "过程中解决了两个与平台相关的典型问题：RV-05，Windows 下 fs.cpSync 静默退出 127 导致 site/ 不完整，改为手写递归复制并在文档中核对构建产物；以及无头渲染问题——最早使用无头 Chrome 直接截图时 WebGL 画布偶发空白，改用 Playwright-core 驱动本机 Chrome 并显式启用 SwiftShader 软件渲染后，截图稳定且渲染正确。这也说明：对于含 WebGL 的前端项目，验证必须在真实浏览器完成，不能只依赖单元测试或 DOM 断言。")

    h1(doc, "5　团队协作过程与反思")
    body(doc, "平台层是各角色交付物的汇合点：P1 的测试输出格式、P2 的界面与导出、P0 的任务清单与证据映射都会进入我的脚本。协作方式是把约定写进文件：test-result.json 固定 id/name/pass 结构；ui_check 通过页面可见文本与稳定选择器操作，不依赖内部实现；gen_evidence 只读任务清单与结果文件，不改上游内容。出现失败时，先判断是界面真缺陷（如 toast 未定义、空态未隐藏视口头）还是脚本选择器问题，再决定修复归属。两个真实界面缺陷的修复建议也是由页面检查结果推动 P2 完成的。")
    body(doc, "反思有三条。第一，环境差异是自动化最大的敌人：Windows 路径、退出码、无 GPU 环境都会让「在我电脑上能跑」失效，因此构建脚本必须打印关键产物、验收清单必须核对目录与字节数。第二，自动化不是做完开发后的附加项：证据生成脚本在开发过程中就抓到了交付物路径写错、文件缺失等问题，越早接入越能防止「文档说完成了但实际没有」。第三，部署文档要写成可执行的检查表，而不是概念说明；把管理入口、回滚方式、常见故障与对应环境变量写清楚，交接给队友或下届同学时才能真的复现。")

    h1(doc, "6　不足与改进方向")
    items(doc, [
        "当前测试与页面检查为本地手动执行（npm test / npm run ui-check），尚未接入持续集成；可增加 GitHub Actions 在推送时自动跑构建、测试、页面检查与证据生成。",
        "页面检查依赖本机 Chrome 路径与 5173 端口，换机器需设置 CHROME_PATH / RF_URL；可改为自动探测常见浏览器路径或在文档中提供一键脚本。",
        "证据卡与检查项的映射在脚本中以任务编号手工维护，任务调整后需同步修改脚本；可改为在 tasks.json 中直接声明页面检查关键词。",
        "静态站点发布依赖平台操作，尚未脚本化为一键发布命令；管理入口与下线流程已写入文档，后续可封装部署脚本。",
        "系统无后端，审批记录不持久化、无访问统计与错误上报；作为课程演示工具满足需求，但若用于真实协作需引入后端与权限。",
        "PPT 与报告由 Python 脚本生成，封面姓名/学号需本人填写；推送 GitHub 也需组长账号授权。",
    ])

    h1(doc, "附录 A　本人负责文件清单")
    table(doc, ["文件", "说明"], [
        ["scripts/build.mjs", "esbuild 打包 + 手写递归复制组装 site/"],
        ["scripts/serve.mjs", "零依赖静态服务（PORT/HOST 可配）"],
        ["scripts/ui_check.mjs", "21 项页面交互检查、截图与导出样例落盘"],
        ["scripts/gen_evidence.mjs", "24 份任务证据卡生成与存在性校验"],
        ["scripts/gen_ppt.py、scripts/gen_reports.py", "答辩 PPT 与个人报告生成脚本"],
        ["docs/deploy.md", "部署、发布、回滚、验收清单与故障排查"],
        ["docs/evidence/", "test-result.json、ui-check-result.json、screenshots、exports、T-001…T-024"],
        ["package.json、.gitignore、LICENSE", "脚本与依赖、忽略规则、MIT 许可"],
    ], [6.6, 8.8], size=10)
    h1(doc, "附录 B　复现命令")
    code_block(doc, [
        "npm install",
        "npm test                 # 24 条内核用例 -> docs/evidence/test-result.json",
        "npm run build            # -> dist/app.bundle.js (588,143 B) + site/",
        "npm run serve            # http://127.0.0.1:5173/",
        "npm run ui-check         # 需另开终端保持 serve 运行",
        "npm run evidence         # -> docs/evidence/T-001.md … T-024.md",
        "python scripts/gen_ppt.py && python scripts/gen_reports.py   # 可选：重建 PPT 与报告",
    ])
    out = os.path.join(OUTDIR, "P3-平台数据-个人设计报告.docx")
    doc.save(out)
    return out


if __name__ == "__main__":
    outs = [build_p0(), build_p1(), build_p2(), build_p3()]
    for o in outs:
        print(f"[gen_reports] saved {o} ({os.path.getsize(o)} bytes)")
