"""行业重叠分解与企业内部对照，只导出汇总。"""
from importlib import import_module
import json

import pandas as pd

from . import APP_DATA, PROCESSED
from enrich import load_enriched

structure = import_module("26_q5_structure")


def read(key):
    return pd.read_csv(PROCESSED / f"q5_{key}.csv", dtype={"title": str})


def profiles():
    df = load_enriched()
    d = df[df.query_segment.notna() & ~df.is_parttime].copy()
    d["sector"] = d.company_type.str.removeprefix("type_")
    clean = d[d.groupby("company").sector.transform("nunique").eq(1)]
    sectors = pd.Index(sorted(clean.sector.unique()))
    families = pd.Index(sorted(clean.job_family.dropna().unique()))
    blocks, cities = [], []
    for (city, segment), x in clean.groupby(structure.BLOCK):
        labels, tally = structure.matrices(x, sectors, families)
        matrix = tally(labels)
        data = {}
        for name, row in zip(sectors, matrix):
            n = round(row.sum())
            if n >= 10:
                data[name] = [n, {family: round(v/n, 8) for family, v in zip(families,row) if v}]
        blocks.append([segment, data])
        cities.append(city)
    return blocks, cities


def quotes():
    titles = read("internal_paired")
    high = set(read("title_support").title)
    anchors = pd.read_csv(PROCESSED/"q1_title_features.csv")
    fam = dict(zip(anchors.job_title.str[:8], anchors.job_family))
    result = {}
    for seg, part in titles.groupby("segment"):
        # 排名下限最小为五家。S2 原有复核编码即使只匹配一家也保留详情。
        keep = set(part.loc[part.matched.ge(5),"title"])
        if seg == "S2":
            keep.update(high)
        out = {}
        for r in part[part.title.isin(keep)].itertuples():
            rec = out.setdefault(r.title, dict(firms=r.firms, fam=fam.get(r.title), match={}))
            rec["match"][r.minimum] = dict(matched=r.matched, gap=r.gap, external=r.external,
                                            higher=r.higher, low=r.low, high=r.high)
        result[seg] = out
        print(seg, "对照编码", len(out))
    return result


def main():
    pairs = {}
    for r in read("sharing").itertuples():
        pairs.setdefault(r.scope, {})[r.left+"|"+r.right] = [
            r.blocks, r.weight, r.overlap, r.shared, r.null, r.size_null, r.hit_blocks]
    specialty = {}
    for r in read("specialization").itertuples():
        if r.scope != "multi":
            specialty.setdefault(r.scope, {})[r.job_family] = dict(
                value=r.excess, lead=r.lead, share=r.share, expected=r.expected)
    title = {r.title: [r.excess,r.rank,r.firms] for r in read("title_specialization").itertuples()}
    internal = {}
    for r in read("internal_family").itertuples():
        internal.setdefault(r.segment, {}).setdefault(r.job_family, {})[r.reference] = dict(
            firms=r.firms, matched=r.matched, gap=None if not r.matched else r.gap)
    blocks, cities = profiles()
    data = dict(blocks=blocks, blockCities=cities, pairs=pairs, specialty=specialty, title=title,
                families=internal, quotes=quotes())
    print("行业对", {k:len(v) for k,v in pairs.items()}, "专业化编码",len(title))
    payload = json.dumps(data, ensure_ascii=False, separators=(",",":"), allow_nan=False)
    (APP_DATA/"structure.js").write_text(
        "// 由 tools/export_app.py 生成，请勿手工编辑\nwindow.JOBVIS_STRUCTURE="+payload+";\n",
        encoding="utf8", newline="\n")

