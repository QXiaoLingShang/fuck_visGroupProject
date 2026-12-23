"""导出企业集中度和同查询段的职位画像。运行 uv run python tools/export_app.py。"""
from . import APP_DATA, ROOT, read_app_data
import json
import os

import numpy as np
import pandas as pd

from enrich import load_enriched


LOW_CONFIDENCE = 200
HEAD_COMPANIES = 10


def concentration(rows, column, ids):
    result = {}
    for key, group in rows.loc[rows[column].isin(ids)].groupby(column, sort=True):
        # 记录数相同时按企业编码决胜，固定十家并保证重复导出一致。
        counts = group.groupby("company", sort=True).size().sort_values(ascending=False, kind="stable")
        head = group["company"].isin(counts.head(HEAD_COMPANIES).index)
        head_pay = float(group.loc[head, "salary_mid_k"].median())
        tail_pay = float(group.loc[~head, "salary_mid_k"].median()) if (~head).any() else None
        n = len(group)
        companies = len(counts)
        gini = np.dot(2 * np.arange(1, companies + 1) - companies - 1, counts.to_numpy()[::-1]) / (companies * n)
        result[key] = {
            "n": n, "companies": companies, "cr10": round(float(head.mean()), 8),
            "headMedian": round(head_pay, 4), "tailMedian": round(tail_pay, 4) if tail_pay is not None else None,
            "payGap": round(head_pay - tail_pay, 4) if tail_pay is not None else None,
            "premium": round(head_pay / tail_pay - 1, 8) if tail_pay else None,
            "gini": round(float(gini), 8),
        }
    assert set(result) == set(ids)
    return result


def requirements(group):
    n = len(group)
    tower = {
        name: (np.bincount(group[column].to_numpy(dtype=int), minlength=7) / n).round(6).tolist()
        for name, column in [("edu", "edu_level"), ("exp", "exp_level")]
    }
    return {
        "n": n, "low": n < LOW_CONFIDENCE,
        "sal": group["salary_mid_k"].quantile([.25, .5, .75]).round(4).tolist(),
        "bachelor": round(float(group["edu_level"].ge(4).mean()), 6), "tower": tower,
    }


def title_profiles(core, data, industries):
    anchors = pd.read_csv(ROOT / "data" / "processed" / "q1_title_features.csv").set_index("job_title")
    observed = core.groupby("job_title").size()
    assert observed[observed.ge(int(anchors["n"].min()))].sort_index().equals(anchors["n"].sort_index())
    anchors = anchors.sort_index()
    short_ids = anchors.index.str[:8]
    assert short_ids.is_unique and set(short_ids) == {row["id"] for row in data["titles"]}
    cities = data["core"]
    sampled = {
        segment: {city for city in cities if any(
            block["city"] == city and block["seg"] == segment for block in data["ribbons"]
        )}
        for segment in sorted(core["query_segment"].unique())
    }
    # 同段同采集组内，两类城市都有样本才构成对照。
    reference = core.groupby(["query_segment", "collect_group"])["tier1"].agg(["sum", "size"])
    reference = {(segment, group): n / size for (segment, group), (n, size) in
                 reference.iterrows() if 0 < n < size}
    records = []
    for title, rows in core.loc[core["job_title"].isin(anchors.index)].groupby("job_title", sort=True):
        totals = requirements(rows)
        mid = rows["salary_mid_k"]
        endpoints = rows[["salary_min_k", "salary_max_k"]].to_numpy()
        assert (mid > 0).all()
        totals.update(
            gmean=round(float(np.exp(np.log(mid).mean())), 6),
            half=int(np.isclose(mid * 2, np.round(mid * 2), rtol=0, atol=1e-7).sum()),
            whole=int(np.isclose(endpoints, np.rint(endpoints), rtol=0, atol=1e-7).all(axis=1).sum()),
            offers=[[float(lo), float(hi), int(n)] for (lo, hi), n in
                    rows.groupby(["salary_min_k", "salary_max_k"]).size().nlargest(3).items()],
        )
        dominant = rows.groupby("industry").size().sort_values(ascending=False, kind="stable").index[0]
        segments = {}
        for segment, group in rows.groupby("query_segment", sort=True):
            counts = group.groupby("city").size().to_dict()
            actual, expected, comparable = 0, 0, 0
            for key, part in group.groupby("collect_group", sort=True):
                baseline = reference.get((segment, key))
                if baseline is None:
                    continue
                comparable += len(part)
                actual += int(part["tier1"].sum())
                expected += len(part) * baseline
            assert set(counts).issubset(sampled[segment])
            segments[segment] = {
                **requirements(group),
                "cities": [int(counts.get(city, 0)) if city in sampled[segment] else None for city in cities],
                "tier1Share": round(float(group["tier1"].mean()), 6),
                "lean": round((actual - expected) / comparable, 6) if comparable else None,
                "compared": comparable,
            }
        assert sum(item["n"] for item in segments.values()) == totals["n"]
        primary = max(segments, key=lambda name: segments[name]["n"])
        records.append({
            "id": title[:8], "fam": anchors.at[title, "job_family"], "industry": dominant,
            "industryCr10": industries.get(dominant, {}).get("cr10"),
            "primary": primary, **totals, "segments": segments,
        })
    return records


def main():
    data = read_app_data("data.js", "JOBVIS_DATA")
    frame = load_enriched()
    core = frame.loc[frame["job_family"].notna() & ~frame["is_parttime"]].copy()
    assert len(core) == data["meta"]["n_distance"] and core["batch"].isin(["B", "C"]).all()
    core["industry"] = core["company_type"].str.removeprefix("type_")
    core["tier1"] = core["city"].isin(data["tier1"])
    industries = concentration(core, "industry", {row["id"] for row in data["industries"] if row["type"] != "样本不足"})
    families = concentration(core, "job_family", {row["id"] for row in data["families"]})
    titles = title_profiles(core, data, industries)
    print("中位数为半千整数倍", sum(row["sal"][1] * 2 % 1 == 0 for row in titles), "/", len(titles))
    print("不同中位数、几何均值", len({row["sal"][1] for row in titles}), len({row["gmean"] for row in titles}))
    result = {
        "scope": {"n": len(core), "companies": int(core["company"].nunique())},
        "lowConfidence": LOW_CONFIDENCE, "cities": data["core"],
        "industries": industries, "families": families, "titles": titles,
    }
    payload = json.dumps(result, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
    target = APP_DATA / "enterprise-titles.js"
    temporary = target.with_suffix(".tmp")
    temporary.write_text(
        "// 由 tools/export_app.py 生成，请勿手工编辑\nwindow.JOBVIS_ENTERPRISE_TITLES = " + payload + ";\n",
        encoding="utf-8", newline="\n",
    )
    os.replace(temporary, target)
    print(f"核心城市 B/C 有效月薪 {len(core):,} 条、{result['scope']['companies']:,} 家企业；"
          f"{len(industries)} 行业、{len(families)} 职位族、{len(titles)} 高频职位。"
          f"全口径职位样本 n<{LOW_CONFIDENCE}：{sum(row['low'] for row in titles)} 个。")
