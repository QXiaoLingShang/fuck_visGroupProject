"""用竞赛原模板、五题文稿及配图生成本地答卷和单文件交互版。"""
from base64 import b64encode
from copy import deepcopy
from datetime import datetime, timezone
from io import BytesIO
from pathlib import Path
import re
from zipfile import ZipFile, ZIP_DEFLATED
from docx import Document
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Pt, Inches, RGBColor
from docx.text.paragraph import Paragraph
from config import load_config

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "deliverables/final"
SRC = ROOT / "reports/final"
APP = ROOT / "app"


def offline_html():
    def read(name):
        return (APP / name).read_text(encoding="utf-8-sig")

    def style(match):
        css = read(match[1])
        for font in (APP / "fonts").glob("*.woff2"):
            css = css.replace("../fonts/" + font.name, "data:font/woff2;base64," + b64encode(font.read_bytes()).decode())
        return "<style>" + css + "</style>"

    html = re.sub(r'<link rel="stylesheet" href="([^"]+)">', style, read("index.html"))
    html = html.replace('data-edition="源码工作台"', 'data-edition="单文件工作台"')
    # 源码按需加载本机索引。单文件内联同一份，缺失时不生成残缺预览。
    if not (APP / "build/title-joint.js").is_file():
        raise FileNotFoundError("缺少本机联合索引，请先运行 uv run --locked python tools/export_app.py")
    html = html.replace("<!-- 本机联合索引 -->", '<script src="build/title-joint.js"></script>')
    html = re.sub(r'<script src="([^"]+)"></script>',
                  lambda m: "<script>\n" + read(m[1]).replace("</script", r"<\/script") + "\n</script>", html)
    html += "\n<!--\n" + read("fonts/OFL.txt").replace("--", "—") + "\n-->"
    return html


def remove(el):
    el.getparent().remove(el)


def fill(p, start, text):
    runs = p.runs
    for r in runs[start+1:]:
        remove(r._r)
    r = runs[start]
    r.text = text
    r.font.color.rgb = RGBColor.from_string("202733")


def add_before(target, kind, value):
    p = target.insert_paragraph_before()
    fmt = p.paragraph_format
    fmt.space_before = Pt(0)
    fmt.space_after = Pt(4)
    fmt.line_spacing = Pt(16)
    snap = OxmlElement("w:snapToGrid")
    snap.set(qn("w:val"), "0")
    p._p.get_or_add_pPr().append(snap)
    r = p.add_run()
    if kind == "image":
        p.alignment = 1
        fmt.line_spacing = 1.0
        fmt.keep_with_next = True
        fmt.space_after = Pt(1)
        shape = r.add_picture(str(SRC / value), width=Inches(6.64))
        shape._inline.docPr.set("descr", target.text)
        return
    caption = kind == "caption"
    fmt.widow_control = True
    if caption:
        p.alignment = 1
        fmt.space_after = Pt(5)
        fmt.line_spacing = Pt(14)
    r.text = value
    r.font.name = "Arial"
    r._element.rPr.rFonts.set(qn("w:eastAsia"), "微软雅黑" if caption else "宋体")
    r.font.size = Pt(9.5 if caption else 11)
    r.font.color.rgb = RGBColor.from_string("52514E" if caption else "15191F")


def answer():
    source = ROOT / "data/raw/second_answerSheet.docx"
    doc = Document(source)
    p = doc.paragraphs
    members = sorted(load_config()["members"].values(), key=lambda x: not x["leader"])
    fill(p[5], 1, "________-" + members[0]["name"] + "-赛道1")
    people = p[6:9]
    for _ in members[3:]:
        el = deepcopy(p[7]._p)
        for key in ("w14:paraId", "w14:textId"):
            el.attrib.pop(qn(key), None)
        p[9]._p.addprevious(el)
        people.append(Paragraph(el, doc._body))
    for person, entry in zip(members, people):
        fill(entry, 3, person["name"] + "，________，________________" + ("，队长" if person["leader"] else ""))
    fill(p[9], 2, "：________")
    fill(p[10], 4, "是")
    fill(p[11], 6, "Python、pandas、NumPy、NetworkX、Matplotlib。我们用 D3.js 开发 JobAtlas，联动比较职位、薪酬、城市与行业，支持调整指标权重和检验早期经验口径。")
    fill(p[12], 2, "________ 人天")
    fill(p[13], 4, "________")
    for item in p[14:18]:
        remove(item._p)
    sections = (SRC / "answer.md").read_text(encoding="utf8").split("# ")[1:]
    assert len(sections) == 5
    for i, (idx, section) in enumerate(zip([18,23,28,33,38], sections), 1):
        q = p[idx]
        for br in q._p.xpath(".//w:br"):
            remove(br)
        q.paragraph_format.page_break_before = True
        q.paragraph_format.space_after = Pt(4)
        target = p[idx+1]
        count = images = 0
        # Markdown 的题目仅供单独阅读，Word 模板已含原题。
        heading, body = section.strip().split("\n", 1)
        if not heading.startswith(f"{i}、"):
            raise ValueError(f"答卷题号与模板不符：{heading}")
        for para in body.strip().split("\n\n"):
            m = re.fullmatch(r"!\[(.*?)\]\((.*?)\)", para)
            if m:
                target.runs[0].text = m[1]
                add_before(target, "image", m[2])
                add_before(target, "caption", m[1])
                count += len(m[1])
                images += 1
            else:
                add_before(target, "text", para)
                count += len(para)
        for item in p[idx+1:(idx+5 if i<5 else len(p))]:
            remove(item._p)
        print(f"Q{i} {count} 字符（含图题） {images} 图")
        assert count <= (800 if i < 5 else 500) and 1 <= images <= (5 if i < 5 else 3)
    doc.core_properties.author = "JobAtlas"
    doc.core_properties.last_modified_by = "JobAtlas"
    doc.core_properties.title = "职数洞见 · 多变量招聘数据可视分析"
    # 当前答卷使用生成时间，避免沿用竞赛空白模板的日期。
    generated = datetime.now(timezone.utc)
    doc.core_properties.created = generated
    doc.core_properties.modified = generated
    buf = BytesIO()
    doc.save(buf)
    # 仅更换正文、媒体关系和元数据，其余模板部件原样保留。
    with ZipFile(source) as ref, ZipFile(buf) as new, ZipFile(OUT / "职数洞见-答卷.docx","w", ZIP_DEFLATED) as result:
        for part in new.namelist():
            changed = part in {"[Content_Types].xml", "word/document.xml", "word/_rels/document.xml.rels", "docProps/core.xml"}
            result.writestr(part, (new if changed or part not in ref.namelist() else ref).read(part))


if __name__ == "__main__":
    import argparse
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--preview", action="store_true", help="写入 build/preview，保留正式提交件")
    parser.add_argument("--app-only", action="store_true", help="仅生成工作台预览，不写答卷或正式提交件")
    parser.add_argument("--check-preview", action="store_true", help="核对单文件预览与当前工作台是否一致")
    args = parser.parse_args()
    if args.preview or args.app_only or args.check_preview:
        OUT = ROOT / "build/preview"
    target = OUT / "JobAtlas.html"
    html = offline_html()
    if args.check_preview:
        if not target.exists() or target.read_text(encoding="utf-8") != html:
            raise SystemExit("预览缺失或过期，请运行 uv run --locked python tools/build_answer.py --app-only")
        print("工作台预览与当前源码一致")
        raise SystemExit(0)
    OUT.mkdir(parents=True, exist_ok=True)
    target.write_text(html, encoding="utf-8")
    if not args.app_only:
        answer()
