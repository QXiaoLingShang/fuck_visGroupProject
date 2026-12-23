"""S2 具体职位复核。仅导出汇总，不下发企业标识。"""
import json

import pandas as pd

from . import APP_DATA, PROCESSED
from enrich import load_enriched


def read(key):
    return pd.read_csv(PROCESSED / f"q5_title_{key}.csv", dtype={"title":str})


def lookup(frame, key, columns):
    result = {}
    for (title, value), row in frame.set_index(["title", key])[columns].iterrows():
        result.setdefault(title, {})[int(value)] = {
            k: None if pd.isna(v) else int(v) if k in ("matched","outside_matched") else round(v, 7)
            for k, v in row.items()
        }
    return result


def main():
    support = read("support")
    breadth = read("breadth")
    peers = read("peers")
    base = support.drop_duplicates("title").set_index("title")
    scenarios = lookup(support, "minimum", ["matched","gap","higher","outside_matched","outside_gap"])
    spans = lookup(breadth, "draw_firms", ["industries","cities"])
    paired = lookup(peers, "minimum", ["matched","gap","family_gap"])
    anchors = pd.read_csv(PROCESSED/"q1_title_features.csv")
    families = dict(zip(anchors.job_title, anchors.job_family))
    df = load_enriched()
    d = df.loc[df.query_segment.eq("S2") & ~df.is_parttime].copy()
    d["title"] = d.job_title.str[:8]
    d = d[d.title.isin(base.index)].copy()
    assert d.groupby("title").job_title.nunique().eq(1).all()
    # 面板中两组的记录数、明示门槛和企业数使用同一段同一码，不限制主族。
    d["industry"] = d.company_type.str.removeprefix("type_")
    d["degree"] = d.edu_level.ge(4)
    d["senior"] = d.exp_level.ge(4)
    sectors = d.groupby(["title", "industry"]).agg(
        companies=("company", "nunique"), degree=("degree", "sum"), records=("industry", "size")
    ).reset_index().sort_values(["companies", "industry"], ascending=[False, True])
    by_code = {code: part[["industry","companies","degree","records"]].values.tolist()
               for code, part in sectors.groupby("title")}
    out = {}
    for code, part in d.groupby("title"):
        row = base.loc[code]
        full = part.job_title.iloc[0]
        leading = row.leading.split("|")
        by = part.industry.isin(leading)
        assert len(part) == row.records and part.company.nunique() == row.firms
        assert set(scenarios[code]) == {1,5,10} and set(spans[code]) == {10,20,30}
        groups = []
        for mask in [by, ~by]:
            subset = part[mask]
            groups.append(dict(n=len(subset), companies=subset.company.nunique(),
                               industries=subset.industry.nunique(), degree=int(subset.degree.sum()),
                               senior=int(subset.senior.sum())))
        assert groups[1]["companies"] == row.outside
        assert [r[0] for r in by_code[code][:2]] == leading
        out[code] = dict(fam=families.get(full), firms=int(row.firms), records=len(part),
                         cities=int(row.cities), industries=int(row.industries), leading=leading,
                         groups=groups, sectors=by_code[code], match=scenarios[code],
                         span=spans[code], peer=paired.get(code))
    assert set(out) == set(base.index) == set(spans)
    assert all(out[code]["fam"] == "J44" for code in paired)
    print("S2 企业数达标编码", len(out), "有全段画像", sum(bool(t["fam"]) for t in out.values()))
    print("同族复核", sorted(paired))
    for code in sorted(paired):
        print(code, out[code]["groups"])
    payload = json.dumps(out, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
    (APP_DATA / "title-checks.js").write_text(
        "// 由 tools/export_app.py 生成，请勿手工编辑\nwindow.JOBVIS_TITLE_CHECKS = " + payload + ";\n",
        "utf8", newline="\n")
