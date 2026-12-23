# -*- coding: utf-8 -*-
"""为可视分析系统生成标题用的宋体子集字体 app/fonts/ja-serif.woff2。

系统的标题与图中题字使用思源宋体（Noto Serif SC，SIL OFL 1.1 许可，可再分发）。整套字体有二十多兆，
这里只保留系统里实际出现的字，得到几百 KB 的 woff2，随仓库保存，保证在没有装这套字体的机器上观感一致。

用法：
    python tools/build_app_font.py                 # 自动在系统字体目录里找 NotoSerifSC
    python tools/build_app_font.py <字体文件路径>    # 指定可变字体或静态字体文件

app/ 下的文字有增减（新的汉字）后重新运行一次。
"""
import glob
import os
import sys

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APP = os.path.join(ROOT, "app")
OUT = os.path.join(APP, "fonts", "ja-serif.woff2")
CANDIDATES = ["NotoSerifSC-VF.ttf", "NotoSerifSC[wght].ttf", "NotoSerifCJKsc-VF.otf", "SourceHanSerifSC-VF.otf"]


def find_font():
    dirs = [os.path.join(os.environ.get("WINDIR", ""), "Fonts"), os.path.expanduser("~/Library/Fonts"), "/Library/Fonts",
            "/usr/share/fonts", os.path.expanduser("~/.local/share/fonts")]
    for d in dirs:
        for name in CANDIDATES:
            hit = glob.glob(os.path.join(d, "**", name), recursive=True)
            if hit:
                return hit[0]
    raise SystemExit("没有找到 Noto Serif SC。请安装该字体，或把字体文件路径作为参数传入。")


def used_text():
    chars = set()
    files = [os.path.join(APP, "index.html")] + glob.glob(os.path.join(APP, "js", "*.js")) + glob.glob(os.path.join(APP, "css", "*.css")) \
        + [os.path.join(APP, "data", "data.js")]
    for f in files:
        chars.update(open(f, encoding="utf-8").read())
    chars.update(chr(c) for c in range(0x20, 0x7F))                       # 基本拉丁字符
    chars.update("·—–…“”‘’《》〈〉「」『』、。，；：？！（）％‰°±×÷≤≥≈→←↑↓↔≠∞·•")
    return "".join(sorted(c for c in chars if c.isprintable()))


def main(argv):
    src = argv[0] if argv else find_font()
    text = used_text()
    font = TTFont(src)
    opts = subset.Options()
    opts.flavor = "woff2"
    opts.layout_features = ["kern", "liga", "palt", "vert", "vrt2", "lnum", "tnum"]
    opts.name_IDs = [1, 2, 3, 4, 6, 13, 14]                               # 保留名称与许可信息
    opts.notdef_outline = True
    sub = subset.Subsetter(opts)
    sub.populate(text=text)
    sub.subset(font)
    if "fvar" in font:                                                    # 可变字体：先取子集，再把字重范围收窄到 400~700
        font = instancer.instantiateVariableFont(font, {"wght": (400, 700)})
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    font.flavor = "woff2"
    font.save(OUT)
    n_cjk = sum(1 for c in text if ord(c) > 0x2E80)
    print(f"已写出 {os.path.relpath(OUT, ROOT)}：{os.path.getsize(OUT) / 1024:.0f} KB，{len(text)} 个字符（其中汉字与全角符号 {n_cjk} 个）")
    print("来源字体：", os.path.basename(src))


if __name__ == "__main__":
    main(sys.argv[1:])
