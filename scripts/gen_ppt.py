# -*- coding: utf-8 -*-
"""生成答辩演示文稿 docs/presentation/RACKFORGE-答辩.pptx（深色工业风，16:9，15 页）。
用法: python scripts/gen_ppt.py
"""
import os
from lxml import etree
from pptx import Presentation
from pptx.util import Inches, Pt
from pptx.dml.color import RGBColor
from pptx.enum.text import PP_ALIGN, MSO_ANCHOR, MSO_AUTO_SIZE
from pptx.enum.shapes import MSO_SHAPE
from pptx.oxml.ns import qn

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.chdir(ROOT)

OUT = "docs/presentation/RACKFORGE-答辩.pptx"
SHOT = "docs/evidence/screenshots/"

# ---------- 调色板（与 assets/app.css 同源） ----------
BG = "0A0F16"
BG2 = "0D141C"
PANEL = "111A24"
PANEL2 = "16222F"
PANEL3 = "1B2A3A"
EDGE = "243546"
INK = "E9F1F8"
MUTED = "93A7BB"
DIM = "6C8095"
AMBER = "FFB020"
AMBER_D = "3A2C12"
TEAL = "35D0BA"
TEAL_D = "10332F"
GREEN = "38D39F"
GREEN_D = "113026"
RED = "FF5C4D"
RED_D = "3B1A17"
BLUE = "67A7FF"
BLUE_D = "15263F"

FONT = "Microsoft YaHei"
NUM = "Bahnschrift"
MONO = "Consolas"

TOTAL = 15


def rgb(h):
    return RGBColor.from_string(h)


# ---------- 基础绘制 ----------
def style_run(run, size=12, color=INK, bold=False, font=None, italic=False):
    f = run.font
    f.size = Pt(size)
    f.bold = bold
    f.italic = italic
    f.color.rgb = rgb(color)
    f.name = font or FONT
    rPr = run._r.get_or_add_rPr()
    for tag in ("a:ea", "a:cs"):
        el = rPr.find(qn(tag))
        if el is None:
            el = etree.SubElement(rPr, qn(tag))
        el.set("typeface", font or FONT)


def P(text="", size=12, color=INK, bold=False, font=None, align=None, sb=0, sa=0, ls=1.12, runs=None):
    return {"text": text, "size": size, "color": color, "bold": bold, "font": font,
            "align": align, "sb": sb, "sa": sa, "ls": ls, "runs": runs}


def R(text, size=12, color=INK, bold=False, font=None):
    return (text, {"size": size, "color": color, "bold": bold, "font": font})


def fill_tf(tf, paras, default_align=PP_ALIGN.LEFT, anchor=None):
    tf.word_wrap = True
    tf.auto_size = MSO_AUTO_SIZE.NONE
    if anchor is not None:
        tf.vertical_anchor = anchor
    for i, p in enumerate(paras):
        if isinstance(p, str):
            p = P(p)
        para = tf.paragraphs[0] if i == 0 else tf.add_paragraph()
        para.alignment = p["align"] if p["align"] is not None else default_align
        para.space_before = Pt(p["sb"])
        para.space_after = Pt(p["sa"])
        para.line_spacing = p["ls"]
        runs = p["runs"] or [(p["text"], {})]
        for txt, st in runs:
            r = para.add_run()
            r.text = txt
            style_run(r, size=st.get("size", p["size"]), color=st.get("color", p["color"]),
                      bold=st.get("bold", p["bold"]), font=st.get("font", p["font"]))


def tb(slide, x, y, w, h, paras, align=PP_ALIGN.LEFT, anchor=MSO_ANCHOR.TOP, margins=(0, 0, 0, 0), ls=1.12):
    box = slide.shapes.add_textbox(Inches(x), Inches(y), Inches(w), Inches(h))
    tf = box.text_frame
    tf.margin_left, tf.margin_right, tf.margin_top, tf.margin_bottom = [Inches(m) for m in margins]
    if isinstance(paras, dict):
        paras = [paras]
    fill_tf(tf, paras, default_align=align, anchor=anchor)
    return box


def shape(slide, x, y, w, h, fill=None, line=None, lw=0.75, kind="round", radius=0.06):
    kinds = {"rect": MSO_SHAPE.RECTANGLE, "round": MSO_SHAPE.ROUNDED_RECTANGLE,
             "oval": MSO_SHAPE.OVAL, "chevron": MSO_SHAPE.CHEVRON, "rarrow": MSO_SHAPE.RIGHT_ARROW}
    s = slide.shapes.add_shape(kinds[kind], Inches(x), Inches(y), Inches(w), Inches(h))
    s.shadow.inherit = False
    if fill:
        s.fill.solid()
        s.fill.fore_color.rgb = rgb(fill)
    else:
        s.fill.background()
    if line:
        s.line.color.rgb = rgb(line)
        s.line.width = Pt(lw)
    else:
        s.line.fill.background()
    if kind == "round":
        try:
            s.adjustments[0] = radius
        except Exception:
            pass
    return s


def stext(shp, paras, align=PP_ALIGN.LEFT, anchor=MSO_ANCHOR.MIDDLE, margins=(0.08, 0.04, 0.08, 0.04)):
    tf = shp.text_frame
    tf.margin_left, tf.margin_right, tf.margin_top, tf.margin_bottom = [Inches(m) for m in margins]
    if isinstance(paras, dict):
        paras = [paras]
    fill_tf(tf, paras, default_align=align, anchor=anchor)


def panel(slide, x, y, w, h, fill=PANEL, line=EDGE, radius=0.05, lw=0.75):
    return shape(slide, x, y, w, h, fill=fill, line=line, lw=lw, kind="round", radius=radius)


def pill(slide, x, y, text, size=10.5, color=INK, fill=PANEL2, line=EDGE, w=None, h=0.34, bold=False, font=None):
    if w is None:
        w = max(0.5, (len(text) * size / 72.0) * 0.98 + 0.24)
    s = shape(slide, x, y, w, h, fill=fill, line=line, kind="round", radius=0.5)
    stext(s, P(text, size=size, color=color, bold=bold, font=font), align=PP_ALIGN.CENTER, margins=(0.04, 0, 0.04, 0))
    return s


def est_w(text, size=10.5, pad=0.34, bold=False):
    units = 0.0
    for ch in text:
        if ord(ch) > 127:
            units += 1.0
        elif ch == " ":
            units += 0.32
        else:
            units += 0.56
    return units * size / 72.0 * (1.06 if bold else 1.0) + pad


def bullets(items, size=11, color=INK, bcolor=AMBER, sa=4, ls=1.15, bullet="▸ "):
    out = []
    for it in items:
        out.append(P(sa=sa, ls=ls, runs=[R(bullet, size=size, color=bcolor, bold=True), R(it, size=size, color=color)]))
    return out


def bar(slide, x, y, w, pct, color=TEAL, h=0.075, track="22323F"):
    shape(slide, x, y, w, h, fill=track, kind="round", radius=0.5)
    pct = max(0.02, min(1.0, pct))
    shape(slide, x, y, w * pct, h, fill=color, kind="round", radius=0.5)


def pic(slide, path, x, y, w, border=EDGE):
    h = w * 950.0 / 1600.0
    p = slide.shapes.add_picture(path, Inches(x), Inches(y), Inches(w), Inches(h))
    p.line.color.rgb = rgb(border)
    p.line.width = Pt(0.75)
    return p


def header(slide, kicker, title, page, title_size=26):
    shape(slide, 0.62, 0.40, 0.055, 0.86, fill=AMBER, kind="rect")
    tb(slide, 0.83, 0.34, 10.5, 0.3, P(kicker, size=11.5, color=AMBER, bold=True))
    tb(slide, 0.83, 0.62, 11.9, 0.62, P(title, size=title_size, color=INK, bold=True, ls=1.0))
    footer(slide, page)


def footer(slide, page):
    shape(slide, 0.62, 7.08, 12.09, 0.012, fill="1C2A39", kind="rect")
    tb(slide, 0.62, 7.14, 9.0, 0.24, P("智架工坊 RACKFORGE  ·  RACK-RULES-1.0.0  ·  智能设计理论与应用课程期末答辩", size=8.5, color=DIM))
    tb(slide, 10.7, 7.14, 2.0, 0.24, P(f"{page:02d} / {TOTAL}", size=9, color=DIM, font=NUM, align=PP_ALIGN.RIGHT))


def new_slide(prs):
    s = prs.slides.add_slide(prs.slide_layouts[6])
    s.background.fill.solid()
    s.background.fill.fore_color.rgb = rgb(BG)
    return s


def cell_border(cell, color=EDGE, w=0.75):
    tc = cell._tc
    tcPr = tc.get_or_add_tcPr()
    for tag in ("a:lnL", "a:lnR", "a:lnT", "a:lnB"):
        for e in tcPr.findall(qn(tag)):
            tcPr.remove(e)
    for i, tag in enumerate(("a:lnL", "a:lnR", "a:lnT", "a:lnB")):
        ln = etree.Element(qn(tag))
        ln.set("w", str(int(w * 12700)))
        ln.set("cap", "flat")
        ln.set("cmpd", "sng")
        ln.set("algn", "ctr")
        sf = etree.SubElement(ln, qn("a:solidFill"))
        c = etree.SubElement(sf, qn("a:srgbClr"))
        c.set("val", color)
        tcPr.insert(i, ln)


def table(slide, x, y, col_widths, rows, header_row=True, header_h=0.42, row_h=0.46, size=11, header_size=10.5,
          default_fill=PANEL, accent=TEAL):
    nrows, ncols = len(rows), len(col_widths)
    total_w = sum(col_widths)
    total_h = (header_h if header_row else 0) + (nrows - (1 if header_row else 0)) * row_h
    gshape = slide.shapes.add_table(nrows, ncols, Inches(x), Inches(y), Inches(total_w), Inches(total_h))
    tbl = gshape.table
    tbl.first_row = bool(header_row)
    tbl.horz_banding = False
    for i, w in enumerate(col_widths):
        tbl.columns[i].width = Inches(w)
    for r in range(nrows):
        tbl.rows[r].height = Inches(header_h if (header_row and r == 0) else row_h)
        for c in range(ncols):
            spec = rows[r][c]
            if not isinstance(spec, dict):
                spec = {"text": str(spec)}
            cell = tbl.cell(r, c)
            is_head = header_row and r == 0
            cell.fill.solid()
            cell.fill.fore_color.rgb = rgb(spec.get("fill", PANEL2 if is_head else (default_fill if r % 2 else "0F1822")))
            cell.margin_left = Inches(spec.get("ml", 0.1))
            cell.margin_right = Inches(0.08)
            cell.margin_top = Inches(0.03)
            cell.margin_bottom = Inches(0.03)
            cell.vertical_anchor = MSO_ANCHOR.MIDDLE
            cell_border(cell, color=spec.get("border", "223242"), w=0.75)
            ftf = cell.text_frame
            ftf.word_wrap = True
            txt = spec.get("text", "")
            color = spec.get("color", MUTED if is_head else INK)
            bold = spec.get("bold", is_head)
            fs = spec.get("size", header_size if is_head else size)
            font = spec.get("font")
            para = ftf.paragraphs[0]
            para.alignment = spec.get("align", PP_ALIGN.LEFT if c == 0 else PP_ALIGN.CENTER)
            if spec.get("runs"):
                for t, st in spec["runs"]:
                    rr = para.add_run()
                    rr.text = t
                    style_run(rr, size=st.get("size", fs), color=st.get("color", color), bold=st.get("bold", bold), font=st.get("font", font))
            else:
                rr = para.add_run()
                rr.text = txt
                style_run(rr, size=fs, color=color, bold=bold, font=font)
    return gshape


prs = Presentation()
prs.slide_width = Inches(13.333)
prs.slide_height = Inches(7.5)

# =====================================================================
# S1 封面
# =====================================================================
s = new_slide(prs)
# 装饰
shape(s, 0, 0, 13.333, 0.09, fill=AMBER, kind="rect")
shape(s, 0.62, 1.28, 0.09, 3.0, fill=AMBER, kind="rect")
shape(s, 9.55, 0, 3.783, 7.5, fill=BG2, kind="rect")
shape(s, 9.55, 0, 0.015, 7.5, fill=EDGE, kind="rect")
tb(s, 0.95, 1.16, 8.2, 0.3, P("智能设计理论与应用 · 课程期末大作业答辩", size=14, color=AMBER, bold=True))
tb(s, 0.95, 1.55, 8.4, 1.05, P("智架工坊 RACKFORGE", size=52, color=INK, bold=True, ls=1.0))
tb(s, 0.95, 2.62, 8.4, 0.55, P("模块化仓储货架多智能体智能设计系统", size=24, color=INK))
tb(s, 0.95, 3.32, 8.4, 0.4, P("人机协同  ·  机理约束  ·  可审计追溯", size=16, color=TEAL, bold=True))
shape(s, 0.95, 4.02, 5.2, 0.012, fill="2B3D4F", kind="rect")
tb(s, 0.95, 4.22, 8.2, 0.34, P("4 人团队：P0 主控架构 / P1 设计内核 / P2 交互前端 / P3 平台与数据（P4 独立评审轮值）", size=12.5, color=MUTED))
tb(s, 0.95, 4.62, 8.2, 0.34, P("2026 年 12 月  ·  规则版本 RACK-RULES-1.0.0  ·  默认场景追溯号 RF-b3d7cb10", size=12.5, color=MUTED))
tb(s, 0.95, 5.55, 8.2, 0.3, P("在线系统  rackforge-design.app.workbuddy.host", size=12.5, color=TEAL, font=NUM, bold=True))

kpis = [("24 / 24", "内核基准用例通过", TEAL), ("21 / 21", "真实页面交互检查", GREEN),
        ("5", "确定性流水线", BLUE), ("16", "条规则知识组件", AMBER)]
for i, (val, lab, col) in enumerate(kpis):
    cx = 9.95 + (i % 2) * 1.62
    cy = 1.35 + (i // 2) * 2.25
    panel(s, cx, cy, 1.48, 2.0, fill=PANEL, line="223243", radius=0.08)
    shape(s, cx + 0.14, cy + 0.2, 0.36, 0.045, fill=col, kind="rect")
    tb(s, cx + 0.12, cy + 0.5, 1.28, 0.5, P(val, size=25 if len(val) < 6 else 21, color=col, bold=True, font=NUM, align=PP_ALIGN.LEFT))
    tb(s, cx + 0.12, cy + 1.02, 1.24, 0.8, P(lab, size=10.5, color=MUTED, ls=1.15))
footer(s, 1)

# =====================================================================
# S2 真实场景与痛点
# =====================================================================
s = new_slide(prs)
header(s, "01 · 背景与真实场景", "真实场景：一次货架方案比选，为什么还要半天到一天？", 2)

# 左侧现状
panel(s, 0.62, 1.55, 4.0, 3.75, fill=PANEL, line=EDGE)
tb(s, 0.9, 1.76, 3.5, 0.3, P("现在怎么做", size=12, color=AMBER, bold=True))
for i, t in enumerate(["Excel 排布表逐格试算", "厂家载荷表手算截面", "AutoCAD 手工画布置图", "拍脑袋选截面 + 口头报价"]):
    yy = 2.18 + i * 0.42
    tb(s, 0.9, yy, 0.3, 0.3, P(f"0{i+1}", size=11, color=DIM, bold=True, font=NUM))
    tb(s, 1.32, yy - 0.025, 3.1, 0.32, P(t, size=12.5, color=INK))
shape(s, 0.9, 4.0, 3.44, 0.012, fill="2B3D4F", kind="rect")
tb(s, 0.9, 4.12, 3.44, 0.28, P("一次方案比选耗时", size=10.5, color=MUTED))
tb(s, 0.9, 4.4, 3.6, 0.72, P(runs=[R("半天 ～ 1 天", size=28, color=AMBER, bold=True), R("   且改动即重来", size=11, color=MUTED)]))

# 右侧 2x2 痛点
pains = [
    ("01", "改一个参数就要重排", "库长、托盘、搬运设备任一变化，整张排布表与工程量全部重算。"),
    ("02", "截面选型凭经验", "要么过设计浪费钢材，要么利用率逼近 100% 而不自知，缺少校核依据。"),
    ("03", "校核 / 清单 / 报价对不上", "三张表分散在不同人手里，库位数、用钢量、造价口径互相对不上。"),
    ("04", "为什么这么选说不清", "方案取舍没有记录，事后无法复盘，评审时拿不出可追溯的证据。"),
]
for i, (num, t, d) in enumerate(pains):
    cx = 4.85 + (i % 2) * 3.94
    cy = 1.55 + (i // 2) * 1.95
    panel(s, cx, cy, 3.8, 1.8, fill=PANEL, line=EDGE)
    shape(s, cx, cy + 0.22, 0.045, 0.62, fill=AMBER, kind="rect")
    tb(s, cx + 0.22, cy + 0.16, 0.7, 0.3, P(num, size=12, color=AMBER, bold=True, font=NUM))
    tb(s, cx + 0.72, cy + 0.15, 2.95, 0.34, P(t, size=14.5, color=INK, bold=True))
    tb(s, cx + 0.22, cy + 0.66, 3.42, 0.95, P(d, size=11, color=MUTED, ls=1.25))

# 底部场景带
panel(s, 0.62, 5.52, 12.09, 1.3, fill=BG2, line=EDGE)
tb(s, 0.9, 5.68, 1.3, 0.3, P("落地场景", size=10.5, color=DIM, bold=True))
scenes = ["电商常温仓 60×40×9 m", "制造业原料库", "冷链周转仓", "门店后仓小库"]
sx = 0.9
for t in scenes:
    w = est_w(t, 11, pad=0.36, bold=True)
    pill(s, sx, 6.02, t, size=11, color=INK, fill=PANEL2, line="2A3E50", w=w, h=0.42, bold=True)
    sx += w + 0.16
tb(s, 6.75, 6.06, 5.8, 0.36, P("目标：分钟级生成  ·  强制校核  ·  造价可算  ·  决策可追溯", size=13, color=TEAL, bold=True, align=PP_ALIGN.RIGHT))

# =====================================================================
# S3 系统定位
# =====================================================================
s = new_slide(prs)
header(s, "02 · 定位与参考", "系统定位：不做「AI 自动出图」，做「可审计的设计工作台」", 3)

comp = [
    ("通用生成式 AI", "自然语言出方案、出效果图，表达快", ["存在幻觉，尺寸与荷载不可信", "输出不可复现、不可校核"], "不可直接用于工业设计", RED, RED_D, False),
    ("厂家手册 + Excel + CAD", "权威、符合工程习惯，当前主流做法", ["静态查表：换约束靠人重算", "不自动寻优，不留决策日志"], "权威但静态", MUTED, PANEL2, False),
    ("RACKFORGE 智架工坊", "规则组件 + 确定性内核 + 多智能体 + 人在回路", ["可复现：同输入同 traceId 同方案", "可校核、可算造价、可追溯审批"], "人机协同 · 机理约束", TEAL, TEAL_D, True),
]
for i, (t, sub, pts, tag, col, tagfill, hi) in enumerate(comp):
    cx = 0.62 + i * 4.07
    panel(s, cx, 1.55, 3.9, 3.05, fill=PANEL if not hi else "0F1E22", line=col if hi else EDGE, lw=1.75 if hi else 0.75, radius=0.045)
    tb(s, cx + 0.24, 1.74, 3.4, 0.36, P(t, size=15.5, color=col if hi else INK, bold=True))
    tb(s, cx + 0.24, 2.14, 3.44, 0.64, P(sub, size=11, color=MUTED, ls=1.2))
    yy = 2.86
    for pt in pts:
        tb(s, cx + 0.24, yy, 3.46, 0.34, P(runs=[R("· ", size=13, color=col, bold=True), R(pt, size=11.5, color=INK)]))
        yy += 0.4
    pill(s, cx + 0.24, 3.86, tag, size=10.5, color=col, fill=tagfill, line=col, w=min(3.4, 0.3 + len(tag) * 0.16), h=0.4, bold=True)

tb(s, 0.62, 4.86, 6.0, 0.28, P("从 5 类参考对象吸收的设计原则", size=11, color=DIM, bold=True))
refs = [
    ("厂家手册", "→ 版本化规则库", "R-01…R-16 · RACK-RULES-1.0.0"),
    ("仿真 / CAD", "→ 三维视口", "InstancedMesh · 应力着色 · 拾取"),
    ("参数化工具", "→ 输入即所见", "4 预设 · 一句话需求解析"),
    ("生成式 AI 教训", "→ 可追溯 + 审批", "traceId · 溯源包 · 人在回路"),
    ("产业趋势报告", "→ 知识组件复用", "规则 / 算法 / 证据 分层解耦"),
]
for i, (a, b, c) in enumerate(refs):
    cx = 0.62 + i * 2.445
    panel(s, cx, 5.2, 2.32, 1.58, fill=BG2, line=EDGE)
    tb(s, cx + 0.16, 5.32, 2.0, 0.28, P(a, size=10, color=DIM, bold=True))
    tb(s, cx + 0.16, 5.64, 2.05, 0.3, P(b, size=13, color=TEAL, bold=True))
    tb(s, cx + 0.16, 6.04, 2.05, 0.6, P(c, size=9.5, color=MUTED, ls=1.18))

# =====================================================================
# S4 总体架构
# =====================================================================
s = new_slide(prs)
header(s, "03 · 系统架构", "总体架构：三层解耦，规则 / 计算 / 展示各归其位", 4)

def band(y, h, tag, color, tagw=2.35):
    panel(s, 0.62, y, 12.09, h, fill=PANEL, line=EDGE)
    shape(s, 0.62, y, 0.07, h, fill=color, kind="rect")
    tb(s, 0.86, y + 0.14, tagw, 0.32, P(tag, size=11.5, color=color, bold=True))

# 交互前端
band(1.5, 1.36, "交互前端 P2 · 浏览器", BLUE)
fe = ["任务书表单 + 一句话需求", "Three.js 三维视口\nInstancedMesh", "方案 / 校核 / 清单 / 日志", "导出方案书·BOM·溯源包\n+ 工程师审批"]
for i, t in enumerate(fe):
    cx = 3.2 + i * 2.34
    sh = shape(s, cx, 1.72, 2.2, 0.9, fill=PANEL2, line="2A3E50", kind="round", radius=0.1)
    stext(sh, [P(line, size=11, color=INK, align=PP_ALIGN.CENTER, bold=(i == 1)) for line in t.split("\n")], align=PP_ALIGN.CENTER, margins=(0.05, 0.02, 0.05, 0.02))

# 编排器
band(3.03, 1.52, "编排器 · 多智能体确定性流水线", TEAL, tagw=2.9)
agents = [("REQ", "需求解析", "P0"), ("LAYOUT", "布局生成", "P1"), ("CHECK", "结构校核", "P1"), ("OPT", "优化决策", "P1"), ("REVIEW", "合规评审", "P4")]
for i, (code, name, own) in enumerate(agents):
    cx = 3.3 + i * 1.88
    sh = shape(s, cx, 3.22, 1.52, 0.66, fill=TEAL_D, line=TEAL, kind="round", radius=0.12)
    stext(sh, [P(code, size=13, color=TEAL, bold=True, font=NUM, align=PP_ALIGN.CENTER, ls=1.0),
               P(f"{name} · {own}", size=9.5, color=INK, align=PP_ALIGN.CENTER, ls=1.0)], align=PP_ALIGN.CENTER, margins=(0.02, 0.02, 0.02, 0.02))
    if i < 4:
        shape(s, cx + 1.55, 3.45, 0.28, 0.2, fill=AMBER, kind="rarrow")
tb(s, 3.3, 4.02, 9.1, 0.34, P("结构化 JSON 交接  ·  任一智能体失败即短路  ·  每个节点写入 trace 决策链  ·  评审结论恒为待人工审批", size=10.5, color=MUTED))

# 设计内核
band(4.7, 1.38, "设计内核 P1 · 纯函数（可脱离界面单测）", AMBER, tagw=3.1)
mods = ["rules.js", "sections.js", "layout.js", "mechanics.js", "optimizer.js", "bom.js"]
for i, m in enumerate(mods):
    cx = 3.95 + i * 1.42
    sh = shape(s, cx, 4.94, 1.22, 0.44, fill=AMBER_D, line="7A5A1E", kind="round", radius=0.14)
    stext(sh, P(m, size=10.5, color="FFD58A", bold=True, font=MONO, align=PP_ALIGN.CENTER), align=PP_ALIGN.CENTER, margins=(0.02, 0.01, 0.02, 0.01))
    if i < len(mods) - 1:
        shape(s, cx + 1.245, 5.09, 0.14, 0.14, fill="7A5A1E", kind="oval")
tb(s, 3.95, 5.5, 8.4, 0.34, P("规则常量全部来自 RACK-RULES-1.0.0；24 条基准用例守门；无随机数、无时间依赖", size=10.5, color=MUTED))

# 平台与数据带
panel(s, 0.62, 6.24, 12.09, 0.62, fill=BG2, line=EDGE)
tb(s, 0.86, 6.38, 11.7, 0.34, P(runs=[
    R("平台与数据 P3  ", size=11, color=GREEN, bold=True),
    R("esbuild 单文件打包 → site/ → 在线发布   ·   Playwright 驱动真实 Chrome 21 项检查   ·   24 份证据卡与 16 张截图自动落盘", size=11, color=MUTED),
]))

# =====================================================================
# S5 规则库
# =====================================================================
s = new_slide(prs)
header(s, "04 · 规则知识组件", "RACK-RULES-1.0.0：把行业知识从代码里拿出来", 5)

cats = [
    ("几何与布局", "R-01 … R-08", "进深 · 梁长 · 层距 · 净高 · 组数 · 通道 · 容量", TEAL, 8),
    ("结构校核", "R-09 … R-13", "抗弯 · 挠度 · 抗剪 · 立柱稳定 · 高宽比 6.0", AMBER, 5),
    ("构造与造价", "R-14 · R-15", "螺栓 · 安全销 · 护角；重量 × 单价", BLUE, 2),
    ("边界声明", "R-16", "不含抗震 · 疲劳 · 碰撞动力 · 喷淋", RED, 1),
]
for i, (name, codes, desc, col, cnt) in enumerate(cats):
    yy = 1.55 + i * 1.03
    panel(s, 0.62, yy, 5.95, 0.9, fill=PANEL, line=EDGE)
    shape(s, 0.62, yy + 0.18, 0.05, 0.54, fill=col, kind="rect")
    tb(s, 0.84, yy + 0.11, 1.55, 0.32, P(name, size=13.5, color=INK, bold=True))
    tb(s, 0.84, yy + 0.48, 2.0, 0.28, P(codes, size=10.5, color=col, bold=True, font=NUM))
    tb(s, 2.75, yy + 0.1, 3.1, 0.7, P(desc, size=10.5, color=MUTED, ls=1.2), anchor=MSO_ANCHOR.MIDDLE)
    tb(s, 5.9, yy + 0.14, 0.55, 0.5, P(f"{cnt}", size=20, color=col, bold=True, font=NUM, align=PP_ALIGN.RIGHT))

panel(s, 6.78, 1.55, 5.93, 1.98, fill=PANEL, line=EDGE)
tb(s, 7.0, 1.68, 5.5, 0.3, P("截面库与材料（独立于算法，可整体替换）", size=11, color=TEAL, bold=True))
tb(s, 7.0, 2.02, 5.55, 1.4, [
    P(runs=[R("横梁 6 种  ", size=11.5, color=AMBER, bold=True), R("冷弯 C 型：C100×50×2.0 … C180×70×3.5", size=11.5, color=INK)], sa=5),
    P(runs=[R("立柱 5 种  ", size=11.5, color=AMBER, bold=True), R("矩形空心：U70×50×2.0 … U120×80×3.0（弱轴）", size=11.5, color=INK)], sa=5),
    P(runs=[R("Q235 钢材  ", size=11.5, color=AMBER, bold=True), R("fy 235 MPa · f 205 MPa · τ 120 MPa · E 206 GPa", size=11.5, color=INK)], sa=5),
    P("单价：立柱 9.8 / 横梁 9.2 / 斜撑 9.5 元·kg⁻¹；护角 260 元·个；螺栓 6 元·套", size=10, color=MUTED),
])

panel(s, 6.78, 3.66, 5.93, 2.02, fill=BG2, line=EDGE)
tb(s, 7.0, 3.78, 5.5, 0.3, P("两条代表公式（校核页与方案书逐项展示）", size=11, color=TEAL, bold=True))
tb(s, 7.0, 4.14, 5.55, 0.72, P(runs=[R("R-02  ", size=10.5, color=AMBER, bold=True, font=MONO), R("L_beam = n×L_p + (n+1)×100", size=12.5, color=INK, font=MONO)], sa=2))
tb(s, 7.25, 4.48, 5.3, 0.38, P("= 2×1200 + 3×100 = 2700 mm", size=11.5, color=TEAL, font=MONO))
shape(s, 7.0, 4.95, 5.45, 0.01, fill="223242", kind="rect")
tb(s, 7.0, 5.05, 5.55, 0.42, P(runs=[R("R-09  ", size=10.5, color=AMBER, bold=True, font=MONO), R("σ = M / W ≤ 205 MPa，M = wL²/8", size=12.5, color=INK, font=MONO)]))
tb(s, 7.25, 5.42, 5.3, 0.3, P("荷载含 1.25 动力系数；标准值验挠度", size=10.5, color=MUTED))

panel(s, 0.62, 5.8, 12.09, 1.04, fill="101A12", line="2C4A3A")
tb(s, 0.88, 5.93, 11.6, 0.78, [
    P(runs=[R("规则与代码分离  ", size=11.5, color=GREEN, bold=True), R("换厂家载荷表或报价，只改 ", size=11.5, color=INK), R("src/core/rules.js", size=11.5, color=TEAL, font=MONO), R(" + 升版本号 + 重跑 24 条基准断言；规则编号被校核项、评审项、方案书与溯源包共同引用。", size=11.5, color=INK)], sa=4),
    P("界面「规则库」弹窗可直接查看全部 16 条规则原文；规则编号贯穿校核项、评审项与证据卡。", size=10.5, color=MUTED),
])

# =====================================================================
# S6 多智能体流水线
# =====================================================================
s = new_slide(prs)
header(s, "05 · 多智能体协作", "多智能体流水线：结构化交接，失败即门禁", 6)

agents = [
    ("REQ", "需求解析", "P0", "输入：表单 / 一句话需求", "输出：归一化需求 + 几何常量", "越界输入即终止", "INVALID_INPUT"),
    ("LAYOUT", "布局生成", "P1", "输入：几何常量", "输出：可达组数 / 区块 / 层数", "算容量极限与上限", "可达容量"),
    ("CHECK", "结构校核", "P1", "输入：布局 × 6 梁 × 5 柱", "输出：抗弯 / 挠度 / 抗剪 / 稳定", "逐项利用率判定", "30 组合/布局"),
    ("OPT", "优化决策", "P1", "输入：可行组合 + 偏好", "输出：按评分选 3 套方案", "确定性排序", "5 布局 × 30 组合"),
    ("REVIEW", "合规评审", "P4轮值", "输入：仅结构化结果", "输出：6 项强制复核结论", "待人工审批", "pending"),
]
for i, (code, name, own, l1, l2, l3, out) in enumerate(agents):
    cx = 0.62 + i * 2.445
    panel(s, cx, 1.55, 2.32, 3.32, fill=PANEL, line=EDGE)
    shape(s, cx + 0.18, 1.74, 0.5, 0.5, fill=TEAL_D if i < 4 else AMBER_D, kind="round", radius=0.2)
    tb(s, cx + 0.18, 1.85, 0.5, 0.28, P(str(i + 1), size=14, color=TEAL if i < 4 else AMBER, bold=True, font=NUM, align=PP_ALIGN.CENTER))
    tb(s, cx + 0.8, 1.72, 1.45, 0.3, P(code, size=12.5, color=TEAL if i < 4 else AMBER, bold=True, font=NUM))
    tb(s, cx + 0.8, 2.02, 1.45, 0.28, P(f"{name} · {own}", size=10, color=MUTED))
    shape(s, cx + 0.18, 2.42, 1.96, 0.012, fill="223242", kind="rect")
    tb(s, cx + 0.16, 2.55, 2.02, 1.0, [P(l1, size=10, color=INK, ls=1.2, sa=3), P(l2, size=10, color=INK, ls=1.2, sa=3), P(l3, size=10, color=MUTED, ls=1.2)])
    pill(s, cx + 0.16, 4.18, out, size=9.5, color=TEAL if i < 4 else AMBER, fill="0F1D22" if i < 4 else AMBER_D, line="22424A" if i < 4 else "6B4E17", w=1.98, h=0.36, bold=True, font=MONO)

# 三条底线
items = [
    ("交接契约", "智能体之间只通过对象 / JSON 交接，不依赖聊天记录；每个节点输入输出写入 trace，日志页可逐条展开。", TEAL),
    ("失败门禁", "INVALID_INPUT · NO_BAYS · NO_LAYOUT · NO_SECTION 任一命中即终止，透传量化原因，下游不执行。", RED),
    ("确定性溯源", "traceId = RF- + fnv1a(输入 + 方案 id + 规则版本)；默认场景恒为 RF-b3d7cb10，重复运行逐字段一致。", AMBER),
]
for i, (t, d, col) in enumerate(items):
    cx = 0.62 + i * 4.07
    panel(s, cx, 5.1, 3.9, 1.72, fill=BG2, line=EDGE)
    tb(s, cx + 0.22, 5.24, 3.45, 0.32, P(t, size=13, color=col, bold=True))
    tb(s, cx + 0.22, 5.62, 3.48, 1.1, P(d, size=11, color=MUTED, ls=1.28))

# =====================================================================
# S7 内核与优化
# =====================================================================
s = new_slide(prs)
header(s, "06 · 确定性内核", "确定性内核：5 个可行布局 × 30 种截面组合的穷举与择优", 7)

steps = [
    ("①", "输入校验 → 几何推导", "默认：L_beam 2700 mm · D_rack 1100 mm · 21 组/排 · 层距 1850 mm；越界即 INVALID_INPUT"),
    ("②", "遍历 blocks × levels", "保留容量 ≥ 目标且几何可行的布局 → 默认 5 个；放不下给 NO_LAYOUT + 量化建议"),
    ("③", "每个布局穷举 6 梁 × 5 柱", "共 150 个组合；横梁抗弯/挠度/抗剪 + 立柱稳定逐项校核，再受偏好利用率软上限约束"),
    ("④", "同布局取最低造价 → 偏好评分 → 3 套方案", "推荐（评分最优）· 成本最低 · 安全裕度最高；按方案 id 去重，无随机数"),
]
for i, (num, t, d) in enumerate(steps):
    yy = 1.55 + i * 1.08
    panel(s, 0.62, yy, 7.15, 0.95, fill=PANEL, line=EDGE)
    tb(s, 0.8, yy + 0.14, 0.4, 0.4, P(num, size=17, color=AMBER, bold=True, font=NUM))
    tb(s, 1.3, yy + 0.11, 6.2, 0.32, P(t, size=13, color=INK, bold=True))
    tb(s, 1.3, yy + 0.46, 6.3, 0.42, P(d, size=10.5, color=MUTED, ls=1.18))
tb(s, 0.62, 6.02, 7.2, 0.5, P(runs=[R("默认场景统计  ", size=11, color=DIM, bold=True), R("5 个可行布局 · 150 个截面组合 · 0 个跳过", size=11.5, color=TEAL, bold=True)]))

panel(s, 8.0, 1.55, 4.71, 2.25, fill="0F1E22", line=TEAL, lw=1.25)
tb(s, 8.24, 1.7, 4.2, 0.3, P("评分函数（确定性、可解释）", size=11, color=TEAL, bold=True))
tb(s, 8.24, 2.06, 4.3, 0.62, P("score = cost × (1 + w_s × maxUtil²)", size=16, color=INK, bold=True, font=MONO))
tb(s, 8.24, 2.72, 4.3, 0.9, P("造价越低、最大利用率越低，得分越优；w_s 由偏好决定，成本优先时退化为纯造价排序。", size=10.5, color=MUTED, ls=1.22))

panel(s, 8.0, 3.95, 4.71, 2.32, fill=PANEL, line=EDGE)
tb(s, 8.24, 4.08, 4.2, 0.3, P("三档偏好：权重与利用率软上限", size=11, color=AMBER, bold=True))
prefs = [("均衡 balanced", "0.9 / 0.92", TEAL, "默认推荐"), ("成本优先 cost", "0.0 / 1.00", AMBER, "造价最低"), ("安全冗余 safety", "3.5 / 0.80", GREEN, "裕度优先")]
for i, (n, v, col, note) in enumerate(prefs):
    yy = 4.46 + i * 0.5
    tb(s, 8.24, yy, 2.5, 0.3, P(n, size=11, color=INK, bold=True))
    tb(s, 10.8, yy, 0.95, 0.3, P(v, size=11, color=col, bold=True, font=NUM))
    tb(s, 11.72, yy, 0.9, 0.3, P(note, size=9.5, color=MUTED))
    shape(s, 8.24, yy + 0.34, 4.25, 0.008, fill="223242", kind="rect")

panel(s, 0.62, 6.42, 12.09, 0.46, fill=BG2, line=EDGE)
tb(s, 0.86, 6.5, 11.8, 0.3, P(runs=[
    R("偏好真的会改变选型  ", size=10.5, color=AMBER, bold=True),
    R("成本优先 → C120×50×2.5：造价 ¥326,657（省 7.0%），但利用率升到 0.991；安全冗余 + 单托 1.2 t → C140×60×3.0：利用率 0.714、造价 ¥434,995", size=10.5, color=MUTED),
]))

# =====================================================================
# S8 默认场景三方案
# =====================================================================
s = new_slide(prs)
header(s, "07 · 默认场景结果", "60×40×9 m 电商仓，目标 1200 托 → 三套可行方案", 8)

# 输入条
chips = ["托盘 1200×1000×1500 mm · 1 t", "每跨 2 托", "前移式叉车 · 通道 3200 mm", "偏好：均衡", "RACK-RULES-1.0.0"]
sx = 0.62
for t in chips:
    w = est_w(t, 10, pad=0.32)
    pill(s, sx, 1.48, t, size=10, color=INK, fill=PANEL2, line="2A3E50", w=w, h=0.36)
    sx += w + 0.12

rows = [
    ["方案", "库位数（目标达成）", "布局", "用钢量", "造价（元/托位）", "最大利用率", "提示"],
    [{"text": "推荐 · 均衡推荐", "color": TEAL, "bold": True, "align": PP_ALIGN.LEFT},
     {"runs": [R("1260", size=12, color=INK, bold=True, font=NUM), R("（105%）", size=10, color=MUTED)]},
     "5 区块 × 3 层", "35.60 t", {"runs": [R("¥351,227", size=12, color=INK, bold=True, font=NUM), R("（279）", size=10, color=MUTED)]},
     {"text": "0.710", "color": TEAL, "bold": True, "font": NUM}, "—"],
    [{"text": "备选 · 高容量", "color": INK, "align": PP_ALIGN.LEFT},
     {"runs": [R("1512", size=12, color=INK, bold=True, font=NUM), R("（126%）", size=10, color=MUTED)]},
     "6 区块 × 3 层", "42.72 t", {"runs": [R("¥421,472", size=12, color=INK, bold=True, font=NUM), R("（279）", size=10, color=MUTED)]},
     {"text": "0.710", "color": INK, "font": NUM}, "—"],
    [{"text": "备选 · 四层", "color": INK, "align": PP_ALIGN.LEFT},
     {"runs": [R("1344", size=12, color=INK, bold=True, font=NUM), R("（112%）", size=10, color=MUTED)]},
     "4 区块 × 4 层", "37.34 t", {"runs": [R("¥368,647", size=12, color=INK, bold=True, font=NUM), R("（274）", size=10, color=MUTED)]},
     {"text": "0.882", "color": AMBER, "bold": True, "font": NUM}, {"text": "高宽比 6.77 → 顶部拉结", "color": AMBER, "size": 9.5}],
]
table(s, 0.62, 2.06, [1.62, 1.85, 1.55, 1.2, 2.05, 1.45, 2.37], rows, row_h=0.62, size=11.5, header_size=10.5)

# 方案对比视觉条
panel(s, 0.62, 4.56, 7.3, 1.95, fill=PANEL, line=EDGE)
tb(s, 0.86, 4.68, 6.8, 0.3, P("推荐方案评价（相对三套方案）", size=11, color=AMBER, bold=True))
metrics = [("库位达成率", "105%", 0.53, TEAL), ("平面利用率", "74.3%", 0.743, BLUE), ("最大利用率", "0.710", 0.71, GREEN), ("单托位用钢", "28.3 kg", 0.57, AMBER)]
for i, (lab, val, pct, col) in enumerate(metrics):
    yy = 5.08 + i * 0.345
    tb(s, 0.86, yy - 0.04, 1.6, 0.28, P(lab, size=10, color=MUTED))
    bar(s, 2.42, yy + 0.06, 3.6, pct, color=col, h=0.095)
    tb(s, 6.15, yy - 0.04, 1.55, 0.28, P(val, size=11, color=col, bold=True, font=NUM, align=PP_ALIGN.RIGHT))

panel(s, 8.12, 4.56, 4.59, 1.95, fill="101A12", line="2C4A3A")
tb(s, 8.34, 4.68, 4.1, 0.3, P("为什么推荐它", size=11, color=GREEN, bold=True))
tb(s, 8.34, 5.02, 4.15, 1.4, bullets([
    "满足 1200 托目标（+5%），不浪费库区",
    "三套中造价最低：¥351,227，278.8 元/托位",
    "最大利用率 0.710，保留 29% 安全裕度",
    "6/6 强制规则通过 → 待工程师审批",
], size=10.5, bcolor=GREEN, sa=4))

panel(s, 0.62, 6.62, 12.09, 0.3, fill=BG2, line=None)
tb(s, 0.62, 6.63, 12.09, 0.28, P("注：三套方案均为 C140×60×2.5 + U70×50×2.0；四层方案高宽比 6.77 超 6.0，自动计入顶部拉结并在评审提示。", size=9.5, color=DIM))

# =====================================================================
# S9 校核与可信
# =====================================================================
s = new_slide(prs)
header(s, "08 · 工程校核", "工程可信：每一项结论都有公式、限值与规则编号", 9)

# 横梁
panel(s, 0.62, 1.55, 5.95, 3.45, fill=PANEL, line=EDGE)
tb(s, 0.88, 1.7, 5.4, 0.34, P("横梁  C140×60×2.5  ·  L = 2700 mm", size=14, color=AMBER, bold=True))
tb(s, 0.88, 2.06, 5.4, 0.3, P("简支梁 · 含 1.25 动力系数 · Q235 f = 205 MPa", size=10.5, color=MUTED))
beam_rows = [("R-09 抗弯", "σ = 145.6 / 205 MPa", 0.710, TEAL), ("R-10 挠度", "δ = 6.13 / 13.5 mm (L/200)", 0.454, BLUE), ("R-11 抗剪", "τ = 18.2 / 120 MPa", 0.151, GREEN)]
for i, (lab, val, pct, col) in enumerate(beam_rows):
    yy = 2.56 + i * 0.78
    tb(s, 0.88, yy, 1.6, 0.3, P(lab, size=11, color=INK, bold=True))
    tb(s, 2.45, yy, 3.0, 0.3, P(val, size=11, color=MUTED, font=NUM))
    tb(s, 5.55, yy, 0.75, 0.3, P(f"{pct:.3f}", size=12, color=col, bold=True, font=NUM, align=PP_ALIGN.RIGHT))
    bar(s, 0.88, yy + 0.36, 5.4, pct, color=col)
tb(s, 0.88, 4.74, 5.4, 0.26, P("控制项：抗弯利用率 0.710 ＜ 偏好软上限 0.92", size=10, color=DIM))

# 立柱
panel(s, 6.76, 1.55, 5.95, 3.45, fill=PANEL, line=EDGE)
tb(s, 7.02, 1.7, 5.4, 0.34, P("立柱  U70×50×2.0  ·  H = 5300 mm", size=14, color=TEAL, bold=True))
tb(s, 7.02, 2.06, 5.4, 0.3, P("轴压 + GB 50017 b 类截面稳定 · 弱轴 i", size=10.5, color=MUTED))
up_rows = [("N / (φ·A)", "38,867 / (0.618 × 690) = 91.1 MPa", 0.662, GREEN), ("长细比 λ", "90.5 ≤ 150", 0.603, BLUE), ("稳定系数 φ", "0.618（b 类截面）", 0.618, AMBER)]
for i, (lab, val, pct, col) in enumerate(up_rows):
    yy = 2.56 + i * 0.78
    tb(s, 7.02, yy, 1.6, 0.3, P(lab, size=11, color=INK, bold=True))
    tb(s, 8.55, yy, 3.05, 0.3, P(val, size=10.5, color=MUTED, font=NUM))
    tb(s, 11.7, yy, 0.75, 0.3, P(f"{pct:.3f}", size=12, color=col, bold=True, font=NUM, align=PP_ALIGN.RIGHT))
    bar(s, 7.02, yy + 0.36, 5.4, pct, color=col)
tb(s, 7.02, 4.74, 5.4, 0.26, P("控制项：立柱稳定利用率 0.662；最大利用率取横梁 0.710", size=10, color=DIM))

# 底部：流程与边界
panel(s, 0.62, 5.2, 12.09, 1.62, fill=BG2, line=EDGE)
tb(s, 0.88, 5.34, 3.0, 0.3, P("校核链路", size=11, color=AMBER, bold=True))
flow = ["规则常量", "截面特性 A/I/W/i", "荷载 w（1.25 动力）", "梁三项 + 柱稳定", "利用率 / 限值", "任一超限 → 不可行并记录"]
sx = 0.88
for i, t in enumerate(flow):
    w = 0.26 + len(t) * 0.135
    pill(s, sx, 5.7, t, size=10, color=INK, fill=PANEL2, line="2A3E50", w=w, h=0.4, bold=True)
    sx += w + 0.1
    if i < len(flow) - 1:
        tb(s, sx - 0.04, 5.74, 0.22, 0.3, P("›", size=15, color=AMBER, bold=True, align=PP_ALIGN.CENTER))
        sx += 0.2
tb(s, 0.88, 6.28, 11.6, 0.42, P(runs=[
    R("诚实边界  ", size=10.5, color=RED, bold=True),
    R("简化静态模型，不含抗震、疲劳、叉车碰撞动力分析与消防喷淋（R-16）；实际工程须由持证结构工程师按现行规范与厂家载荷表复核。", size=10.5, color=MUTED),
]))

# =====================================================================
# S10 三维可视化
# =====================================================================
s = new_slide(prs)
header(s, "09 · 三维可视化与交互", "三维视口：看得见的方案，点得中的构件", 10)

shot_w = 3.78
pic(s, SHOT + "01_initial_overview.png", 0.62, 1.5, shot_w)
pic(s, SHOT + "05_stress_coloring.png", 0.62 + shot_w + 0.12, 1.5, shot_w)
ph = shot_w * 950 / 1600
row2 = 1.5 + ph + 0.36
pic(s, SHOT + "06_exploded_layers.png", 0.62, row2, shot_w)
pic(s, SHOT + "08_member_pick.png", 0.62 + shot_w + 0.12, row2, shot_w)

caps = [("轴测总览：库区边界 / 通道条带 / 方案即时切换", 0.62, 1.5),
        ("应力着色：按利用率分档 + 图例", 0.62 + shot_w + 0.12, 1.5),
        ("层间分解：展示偏移，不改几何与 BOM", 0.62, row2),
        ("构件拾取：类型 · 规格 · 区块/排/组/层", 0.62 + shot_w + 0.12, row2)]
for t, cx, cy in caps:
    tb(s, cx, cy + ph + 0.05, shot_w, 0.24, P(t, size=9.5, color=MUTED))

px = 9.0
panel(s, px, 1.5, 3.71, 5.3, fill=PANEL, line=EDGE)
tb(s, px + 0.22, 1.64, 3.2, 0.32, P("交互与渲染要点", size=12.5, color=TEAL, bold=True))
feats = [
    ("实例化渲染", "立柱 / 横梁 / 斜撑 / 托盘 / 货物 / 顶部拉结按类别各用一个 InstancedMesh，单场景数千构件流畅旋转缩放"),
    ("5 个标准视角", "轴测 / 正视 / 侧视 / 俯视 / 重置，一键切换"),
    ("应力着色", "按构件最大利用率分档着色并显示图例，控制项一目了然"),
    ("层间分解", "滑杆仅做展示偏移，不改变几何、校核与 BOM"),
    ("精确拾取", "Raycaster 命中实例；拖拽位移 > 5 px 不触发拾取"),
    ("WebGL 降级", "不可用时显示空态提示而非白屏"),
]
yy = 2.04
for t, d in feats:
    tb(s, px + 0.22, yy, 3.25, 0.26, P(t, size=10.5, color=AMBER, bold=True))
    tb(s, px + 0.22, yy + 0.26, 3.3, 0.55, P(d, size=9.5, color=MUTED, ls=1.18))
    yy += 0.78

# =====================================================================
# S11 可追溯与人在回路
# =====================================================================
s = new_slide(prs)
header(s, "10 · 可追溯与人在回路", "可追溯 + 人在回路：智能体只给方案，签字的是工程师", 11)

panel(s, 0.62, 1.55, 6.15, 2.2, fill=PANEL, line=EDGE)
tb(s, 0.86, 1.68, 5.6, 0.3, P("确定性溯源", size=11.5, color=TEAL, bold=True))
tb(s, 0.86, 2.02, 5.7, 0.4, P("traceId = RF- + fnv1a(输入 + 方案 id + 规则版本)", size=13, color=INK, bold=True, font=MONO))
tb(s, 0.86, 2.48, 5.7, 1.15, [
    P(runs=[R("默认场景  ", size=10.5, color=MUTED), R("RF-b3d7cb10", size=11, color=TEAL, bold=True, font=MONO), R("；同输入重复运行逐字段一致", size=10.5, color=MUTED)], sa=5),
    P(runs=[R("溯源包 JSON  ", size=10.5, color=AMBER, bold=True), R("输入 · 几何 · 三方案 · 校核算式 · 决策链 · 审批记录", size=10.5, color=INK)], sa=5),
    P(runs=[R("方案书  ", size=10.5, color=AMBER, bold=True), R("2,994 字符（样例），含依据与免责声明", size=10.5, color=INK), R("   BOM CSV  ", size=10.5, color=AMBER, bold=True), R("11 列 + UTF-8 BOM", size=10.5, color=INK)]),
])

panel(s, 0.62, 3.9, 6.15, 2.92, fill=BG2, line=EDGE)
tb(s, 0.86, 4.02, 5.6, 0.3, P("人在回路：审批状态机", size=11.5, color=AMBER, bold=True))
# 状态流
st1 = shape(s, 0.86, 4.45, 1.62, 0.62, fill=AMBER_D, line=AMBER, kind="round", radius=0.14)
stext(st1, [P("待工程师审批", size=10, color=AMBER, bold=True, align=PP_ALIGN.CENTER, ls=1.0), P("pending_human_approval", size=7.5, color=MUTED, font=MONO, align=PP_ALIGN.CENTER, ls=1.0)], align=PP_ALIGN.CENTER, margins=(0.02, 0.02, 0.02, 0.02))
shape(s, 2.58, 4.64, 0.34, 0.22, fill=AMBER, kind="rarrow")
st2 = shape(s, 3.02, 4.45, 1.6, 0.62, fill=GREEN_D, line=GREEN, kind="round", radius=0.14)
stext(st2, [P("已审批", size=10, color=GREEN, bold=True, align=PP_ALIGN.CENTER, ls=1.0), P("approved", size=8, color=MUTED, font=MONO, align=PP_ALIGN.CENTER, ls=1.0)], align=PP_ALIGN.CENTER, margins=(0.02, 0.02, 0.02, 0.02))
tb(s, 2.48, 4.22, 1.2, 0.24, P("填写姓名/岗位", size=8, color=MUTED, align=PP_ALIGN.CENTER))
tb(s, 4.78, 4.42, 1.8, 0.7, P("切换方案 / 重新设计 → 审批自动失效，须重新审批", size=9, color=RED, ls=1.15))
tb(s, 0.86, 5.22, 5.65, 0.3, P("工程师在系统内点击「工程师审批」→ 填写姓名 + 岗位 + 勾选复核确认 → 审批记录写入界面徽标、方案书与溯源包。", size=10, color=MUTED, ls=1.2))
tb(s, 0.86, 5.72, 5.65, 0.9, P("智能体仅提供方案与校核依据，不对安全签章负责；审批记录贯穿界面徽标、方案书与溯源包，切换方案或重新设计即失效。", size=10.5, color=INK, ls=1.25))

# 右侧两张截图
pic(s, SHOT + "11_approval_modal.png", 7.02, 1.55, 2.78)
tb(s, 7.02, 1.55 + 2.78 * 950 / 1600 + 0.03, 2.78, 0.24, P("审批弹窗：姓名 / 岗位 / 复核确认", size=9, color=MUTED))
pic(s, SHOT + "13_approved_log.png", 9.94, 1.55, 2.78)
tb(s, 9.94, 1.55 + 2.78 * 950 / 1600 + 0.03, 2.78, 0.24, P("审批记录写入日志与方案书", size=9, color=MUTED))

panel(s, 7.02, 4.3, 5.7, 1.62, fill="0F1E22", line=TEAL)
tb(s, 7.24, 4.44, 5.3, 0.3, P("交付闭环", size=11.5, color=TEAL, bold=True))
tb(s, 7.24, 4.82, 5.35, 0.9, P("方案书 Markdown / 打印 PDF   ·   BOM CSV   ·   溯源包 JSON", size=11, color=INK, ls=1.3, sa=4))
tb(s, 7.24, 5.46, 5.35, 0.3, P("三类文件库位数、用钢量、造价、审批人逐一对应一致", size=10, color=MUTED))

# =====================================================================
# S12 失败边界与范围
# =====================================================================
s = new_slide(prs)
header(s, "11 · 失败边界与范围声明", "敢说「不」：失败有原因，范围有边界", 12)

fails = [
    ("INVALID_INPUT", "输入越界 / 非法", "如单托重量为负、库长 < 5 m、目标库位为 0", "字段级错误提示，不静默截断；流水线立即终止", RED),
    ("NO_LAYOUT", "空间放不下", "长度放不下一组横梁 / 净高不足一层 / 进深放不下双排区块 + 通道 / 空间极限 < 目标", "返回最大可达库位数与改进建议（降目标、换设备、提净高）", AMBER),
    ("NO_SECTION", "无截面满足", "几何可行但标准截面库中没有满足强度 / 稳定 / 利用率上限的组合", "列出被跳过的布局与逐项原因，不降标准放行", BLUE),
]
for i, (code, t, cond, resp, col) in enumerate(fails):
    yy = 1.55 + i * 1.62
    panel(s, 0.62, yy, 7.3, 1.48, fill=PANEL, line=EDGE)
    shape(s, 0.62, yy, 0.07, 1.48, fill=col, kind="rect")
    tb(s, 0.88, yy + 0.13, 2.4, 0.3, P(code, size=12.5, color=col, bold=True, font=MONO))
    tb(s, 3.25, yy + 0.12, 4.4, 0.32, P(t, size=14, color=INK, bold=True))
    tb(s, 0.88, yy + 0.52, 6.8, 0.4, P(runs=[R("触发：", size=10.5, color=DIM, bold=True), R(cond, size=10.5, color=INK)]))
    tb(s, 0.88, yy + 0.98, 6.8, 0.38, P(runs=[R("响应：", size=10.5, color=col, bold=True), R(resp, size=10.5, color=MUTED)]))

panel(s, 8.14, 1.55, 4.57, 4.72, fill=BG2, line=EDGE)
tb(s, 8.38, 1.68, 4.0, 0.32, P("明确不做（首版范围外）", size=12.5, color=RED, bold=True))
nots = [
    ("抗震 / 疲劳 / 碰撞动力 / 消防喷淋", "R-16 显式声明；校核页、方案书、溯源包三处标注"),
    ("自由三维建模 / 异形货架", "聚焦横梁式托盘货架，保证内核可验证"),
    ("账号体系 / 云端存储 / 多人实时协作", "纯前端本地计算，无数据上传"),
    ("自动下单 / 替代持证工程师签字", "合规与安全责任边界"),
    ("其他货架类型（驶入式 / 穿梭车 / 阁楼）", "留作后续版本"),
    ("真实大模型 API", "首版用确定性规则解析器，保证可复现"),
]
yy = 2.12
for t, d in nots:
    tb(s, 8.38, yy, 4.1, 0.28, P(runs=[R("✕ ", size=10, color=RED, bold=True), R(t, size=10.5, color=INK, bold=True)]))
    tb(s, 8.6, yy + 0.26, 3.9, 0.3, P(d, size=9.5, color=MUTED, ls=1.15))
    yy += 0.67

panel(s, 0.62, 6.45, 12.09, 0.44, fill="1B1210", line="5A2A24")
tb(s, 0.86, 6.51, 11.75, 0.32, P(runs=[
    R("声明  ", size=10.5, color=RED, bold=True),
    R("本系统采用简化力学模型，仅用于课程方案比选与教学演示；实际工程须由持证结构工程师按现行规范及厂家载荷表复核，输出不替代正式设计文件。", size=10.5, color=MUTED),
]))

# =====================================================================
# S13 验证与交付
# =====================================================================
s = new_slide(prs)
header(s, "12 · 验证与交付", "验证与交付：24/24 · 21/21 · 已上线", 13)

kpis = [("24 / 24", "内核基准用例", "Node 直接运行 · test-result.json", TEAL),
        ("21 / 21", "真实页面交互检查", "Playwright 驱动本机 Chrome", GREEN),
        ("0", "未捕获页面错误", "全程 21 项检查期间", BLUE),
        ("16 + 3", "截图 + 导出样例", "docs/evidence/ 自动落盘", AMBER)]
for i, (v, t, d, col) in enumerate(kpis):
    cx = 0.62 + (i % 2) * 3.1
    cy = 1.55 + (i // 2) * 1.52
    panel(s, cx, cy, 2.95, 1.38, fill=PANEL, line=EDGE)
    shape(s, cx + 0.18, cy + 0.18, 0.34, 0.045, fill=col, kind="rect")
    tb(s, cx + 0.18, cy + 0.3, 2.6, 0.5, P(v, size=26, color=col, bold=True, font=NUM))
    tb(s, cx + 0.18, cy + 0.86, 2.6, 0.26, P(t, size=11, color=INK, bold=True))
    tb(s, cx + 0.18, cy + 1.1, 2.62, 0.24, P(d, size=9, color=MUTED))

panel(s, 6.95, 1.55, 5.76, 2.9, fill=BG2, line=EDGE)
tb(s, 7.18, 1.68, 5.2, 0.3, P("验证覆盖", size=11.5, color=TEAL, bold=True))
tb(s, 7.18, 2.02, 2.6, 2.3, [
    P("内核 24 条", size=10.5, color=AMBER, bold=True, sa=3),
] + bullets(["规则常量 / 几何推导 / 梁柱校核", "优化偏好 / BOM / CSV", "可复现性 / 失败路径", "NL 解析 / 规则自洽"], size=9.8, bcolor=TEAL, sa=3))
tb(s, 9.95, 2.02, 2.55, 2.3, [
    P("页面 21 项", size=10.5, color=AMBER, bold=True, sa=3),
] + bullets(["首屏自动设计 / 四页签", "方案切换 / 应力 / 拾取", "冷链高宽比提示 / NL 解析", "审批 / 导出 / 打印 / 规则库", "非法输入 / NO_LAYOUT"], size=9.8, bcolor=TEAL, sa=3))

panel(s, 0.62, 4.64, 6.2, 2.18, fill=PANEL, line=EDGE)
tb(s, 0.86, 4.76, 5.7, 0.3, P("在线系统与一键复现", size=11.5, color=TEAL, bold=True))
tb(s, 0.86, 5.08, 5.8, 0.34, P("rackforge-design.app.workbuddy.host", size=13, color=GREEN, bold=True, font=NUM))
tb(s, 0.86, 5.44, 5.75, 0.3, P("免登录公开分享链接 · 首屏 3 秒内完成默认场景设计", size=10, color=MUTED))
tb(s, 0.86, 5.8, 5.75, 1.0, P("npm install → npm test → npm run build → npm run serve → npm run ui-check → npm run evidence", size=10, color=INK, font=MONO, ls=1.3))
tb(s, 0.86, 6.42, 5.75, 0.3, P("site/ 自包含静态产物（单文件 bundle 588,143 字节，无外部 CDN 请求）", size=9.5, color=MUTED))

panel(s, 7.0, 4.64, 5.71, 2.18, fill=BG2, line=EDGE)
tb(s, 7.24, 4.76, 5.2, 0.3, P("交付物清单", size=11.5, color=AMBER, bold=True))
dels = ["在线系统链接（公开可访问）", "完整仓库：src / scripts / assets / tests / docs", "答辩 PPT + 演示脚本 + 16 张截图证据", "4 份个人设计报告（Word，区分团队与个人）", "任务清单 24 项 + 证据卡 24 份 + 评审记录"]
for i, d in enumerate(dels):
    yy = 5.12 + i * 0.33
    tb(s, 7.24, yy, 0.3, 0.26, P("✓", size=11, color=GREEN, bold=True))
    tb(s, 7.56, yy - 0.01, 5.0, 0.28, P(d, size=10, color=INK))

# =====================================================================
# S14 团队分工与过程
# =====================================================================
s = new_slide(prs)
header(s, "13 · 团队协作与过程", "4 人 × 多 Agent：角色、门禁与独立评审", 14)

rows = [
    ["角色", "核心职责", "独立产物"],
    [{"text": "P0 主控 / 架构", "color": TEAL, "bold": True, "align": PP_ALIGN.LEFT}, "契约冻结 · 任务拆解 · 门禁合入 · 终审", "spec.md · design.md · tasks.json · ADR-001/003/005 · PPT"],
    [{"text": "P1 设计内核", "color": BLUE, "bold": True, "align": PP_ALIGN.LEFT}, "规则 · 几何 · 力学 · 优化 · BOM · 测试", "src/core/* · tests/ · rules.md · tests.md"],
    [{"text": "P2 交互前端", "color": AMBER, "bold": True, "align": PP_ALIGN.LEFT}, "三维场景 · 任务书 · 结果面板 · 导出审批交互", "src/ui/* · index.html · assets/app.css"],
    [{"text": "P3 平台与数据", "color": GREEN, "bold": True, "align": PP_ALIGN.LEFT}, "构建部署 · 可观测性 · 证据归档 · 文档站", "scripts/* · deploy.md · docs/evidence/*"],
    [{"text": "P4 独立评审（轮值）", "color": "D9A7FF", "bold": True, "align": PP_ALIGN.LEFT}, "P0 / P3 在里程碑轮值，只审不改", "docs/review/* · docs/handoffs/*"],
]
table(s, 0.62, 1.55, [2.25, 4.3, 5.54], rows, row_h=0.62, size=10.8, header_size=10.2)

# 门禁
panel(s, 0.62, 5.2, 6.0, 1.62, fill=BG2, line=EDGE)
tb(s, 0.86, 5.32, 5.4, 0.3, P("三道门禁", size=11.5, color=AMBER, bold=True))
gates = [("G1", "需求与规则冻结（第 1 周）", "12-03 达成"), ("G2", "内核 24/24 + 流水线可复现（第 2 周）", "12-09 达成"), ("G3", "页面 21/21 + 部署 + 文档评审齐全（第 4 周）", "12-15 达成")]
for i, (g, d, st) in enumerate(gates):
    yy = 5.66 + i * 0.36
    tb(s, 0.86, yy, 0.5, 0.28, P(g, size=11, color=TEAL, bold=True, font=NUM))
    tb(s, 1.38, yy - 0.01, 3.9, 0.28, P(d, size=10, color=INK))
    tb(s, 5.2, yy - 0.01, 1.2, 0.28, P(st, size=9.5, color=GREEN, bold=True, align=PP_ALIGN.RIGHT))

# 评审闭环
panel(s, 6.78, 5.2, 5.93, 1.62, fill="101A12", line="2C4A3A")
tb(s, 7.02, 5.32, 5.4, 0.3, P("独立评审闭环：问题带行号、严重度、责任人", size=11.5, color=GREEN, bold=True))
items = ["RV-01 阻断：toast 未定义 → 补齐后 21/21 通过", "RV-03 中：层间节距 150 → 350，与 R-03 对齐", "RV-05 中：fs.cpSync 退出 127 → 手写递归复制"]
for i, t in enumerate(items):
    tb(s, 7.02, 5.68 + i * 0.34, 5.5, 0.28, P(runs=[R("✓ ", size=10, color=GREEN, bold=True), R(t, size=9.8, color=INK)]))

# =====================================================================
# S15 反思与结尾
# =====================================================================
s = new_slide(prs)
header(s, "14 · 反思与下一步", "做对了什么、踩过什么坑、下一步往哪走", 15)

cols = [
    ("做对了什么", GREEN, [
        "规则即知识组件：16 条规则集中、带版本，可独立评审",
        "确定性内核：纯函数 + 24 条断言，任何数字可复算",
        "证据自动化：证据卡、截图、导出样例可一键重建",
        "人在回路：评审恒为待审批，签字的是工程师",
    ]),
    ("踩过的坑", AMBER, [
        "文档初稿数值为估算，与运行输出不符 → 定下「数值必须来自运行输出」",
        "UI 冒烟暴露 toast 未定义等 2 个真实缺陷 → 先跑检查再宣称完成",
        "Windows 下 fs.cpSync 静默退出 127 → 手写递归复制并纳入构建",
        "范围膨胀冲动：想加抗震与多品类 → G1 冻结后只做减项",
    ]),
    ("下一步", TEAL, [
        "替换为厂家真实载荷表与报价，按版本化流程升级规则库",
        "扩展驶入式 / 穿梭车品类与抗震、疲劳验算接口",
        "预留只读接口接入大模型：做需求解析与方案解说，不生成数字",
        "积累多项目数据，做方案推荐与造价预测的辅助决策",
    ]),
]
for i, (t, col, its) in enumerate(cols):
    cx = 0.62 + i * 4.07
    panel(s, cx, 1.55, 3.9, 3.55, fill=PANEL, line=EDGE)
    shape(s, cx + 0.22, 1.76, 0.42, 0.05, fill=col, kind="rect")
    tb(s, cx + 0.22, 1.9, 3.4, 0.34, P(t, size=14.5, color=col, bold=True))
    tb(s, cx + 0.22, 2.36, 3.5, 2.6, bullets(its, size=10.5, bcolor=col, sa=7, ls=1.22))

# 结尾带
panel(s, 0.62, 5.35, 12.09, 1.5, fill="0F1E22", line=TEAL, lw=1.5)
tb(s, 0.95, 5.52, 6.0, 0.34, P("谢谢聆听 · 欢迎提问", size=20, color=INK, bold=True))
tb(s, 0.95, 5.98, 6.4, 0.3, P("智架工坊 RACKFORGE · 人机协同 · 机理约束 · 可审计追溯", size=11, color=TEAL, bold=True))
tb(s, 0.95, 6.36, 7.5, 0.3, P("在线系统  https://rackforge-design.app.workbuddy.host/?sharecode=O73HH6MBR2", size=10.5, color=MUTED, font=NUM))
tb(s, 8.6, 5.6, 3.9, 0.9, [
    P("演示环境", size=10, color=DIM, bold=True, align=PP_ALIGN.RIGHT, sa=3),
    P("在线链接 + 本地 npm run serve 双备份", size=10.5, color=INK, align=PP_ALIGN.RIGHT, sa=3),
    P("规则版本 RACK-RULES-1.0.0 · 2026-12", size=10, color=MUTED, align=PP_ALIGN.RIGHT),
])

os.makedirs(os.path.dirname(OUT), exist_ok=True)
prs.save(OUT)
print(f"[gen_ppt] saved {OUT} ({os.path.getsize(OUT)} bytes, {len(prs.slides)} slides)")
