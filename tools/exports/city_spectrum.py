"""导出全国批次 A 可比城市的六指标连续谱。"""
from . import APP_DATA, ROOT, read_app_data
from enrich import load_enriched
import json

import numpy as np
import pandas as pd

from city_lib import MIN_CITY_N, city_metrics, short

from .pay_city import national_profile


def main():
    app = read_app_data("data.js", "JOBVIS_DATA")
    frame = load_enriched()
    # 工作台沿用批次 A 可比样本，再按分析的最少样本要求取分型城市。
    sample = frame.loc[frame["batch"].eq("A") & ~frame["batch_a_anomaly"]]
    assert len(sample) == app["meta"]["scopes"]["nation"]
    cities = city_metrics(sample).loc[lambda metrics: metrics["n"].ge(MIN_CITY_N)]
    classified = {row["city"]: row for row in app["cities"]["nation"] if row.get("type")}
    assert set(cities.index) == set(classified)
    published = pd.read_csv(ROOT / "data/processed/q4_city_profile.csv")
    published = published.loc[published["caliber"].eq("全国口径（批次A）") & published["region_type"].notna()].set_index("city")
    assert set(published.index) == set(cities.index)
    groups = sample.groupby("city")
    industries = pd.crosstab(sample["city"], sample["company_type"])
    shares = industries.div(industries.sum(axis=1), axis=0)
    location = shares.div(industries.sum(axis=0) / industries.values.sum(), axis=1)
    kinds = pd.read_csv(ROOT / "data/processed/q5_industry_indicators.csv").dropna(subset=["type"]).set_index("company_type")["type"].to_dict()

    metrics = cities[["salary_gmean", "bachelor_share", "edu_any_share", "exp3plus_share", "bonus_share", "industry_hhi"]]
    z = ((metrics - metrics.mean()) / metrics.std(ddof=0)).to_numpy()
    distances = np.linalg.norm(z[:, None, :] - z[None, :, :], axis=2)
    np.fill_diagonal(distances, np.inf)

    # 取原分析的六个薪酬与门槛变量。含行业的九变量布局是另一组主轴。
    features = cities[["salary_gmean", "bachelor_share", "edu_any_share", "exp_any_share",
                       "exp3plus_share", "bonus_share"]].copy()
    features["salary_gmean"] = np.log(features["salary_gmean"])
    standardized = (features - features.mean()) / features.std()
    eigenvalues, eigenvectors = np.linalg.eigh(np.corrcoef(standardized.T))
    axis = eigenvectors[:, -1]
    if axis[0] < 0:
        axis = -axis
    pc1 = standardized @ axis
    explained = float(eigenvalues[-1] / eigenvalues.sum())
    core = set(app["core"])

    rows = []
    for i, (city, stats) in enumerate(cities.iterrows()):
        prior = classified[city]
        profile = published.loc[city]
        assert stats.n == prior["n"] and np.isclose(stats.salary_median, prior["salary_median"])
        assert abs(stats.bachelor_share - prior["bachelor_share"]) <= .00005 + 1e-12
        assert abs(stats.salary_gmean - prior["salary_gmean"]) <= .00005 + 1e-12
        top = sorted(shares.columns[shares.loc[city].ge(.03)], key=lambda key: (-location.at[city, key], key))[:3]
        frame = groups.get_group(city)
        tower = {key: (np.bincount(frame[col].to_numpy(dtype=int), minlength=7) / len(frame)).round(8).tolist()
                 for key, col in (("edu", "edu_level"), ("exp", "exp_level"))}
        neighbors = [{"city": cities.index[j], "distance": round(float(distances[i, j]), 8)}
                     for j in np.argsort(distances[i], kind="stable")[:3]]
        rows.append({
            "city": city, "n": int(stats.n), "type": prior["type"], "core": city in core,
            "median": float(stats.salary_median), "gmean": round(float(stats.salary_gmean), 8),
            "bachelor": round(float(stats.bachelor_share), 8), "pc1": round(float(pc1.loc[city]), 8),
            "eduAny": round(float(stats.edu_any_share), 8), "exp3plus": round(float(stats.exp3plus_share), 8),
            "bonus": round(float(stats.bonus_share), 8), "hhi": round(float(stats.industry_hhi), 8),
            "companies": int(stats.n_company), "group": profile.city_group, "stability": float(profile.type_stability),
            "tower": tower, "neighbors": neighbors,
            "industries": [{"id": short(key), "type": kinds.get(short(key), "未分型"), "lq": round(float(location.at[city, key]), 8),
                            "share": round(float(shares.at[city, key]), 8)} for key in top],
        })

    # Only observations from comparable blocks can enter the optional low-n layer.
    low = []
    for city, stats in city_metrics(sample).drop(cities.index).iterrows():
        top = sorted(shares.columns[shares.loc[city].ge(.03)], key=lambda key: (-location.at[city, key], key))[:3]
        low.append({
            "city": city, "n": int(stats.n), "type": "样本不足", "core": city in core,
            "median": float(stats.salary_median), "gmean": round(float(stats.salary_gmean), 8),
            "bachelor": round(float(stats.bachelor_share), 8), "exp3plus": round(float(stats.exp3plus_share), 8),
            "companies": int(stats.n_company), "neighbors": [], "industries": [],
            "pref": "、".join(short(key) for key in top),
        })
    assert sum(row["n"] for row in rows + low) == len(sample)
    print("可比小样本", len(low), "城", sum(row["n"] for row in low), "条")
    output = {"low": low, "n": len(sample), "explained": round(explained, 8), "tower": national_profile(sample)["tower"], "rows": rows}
    serialized = json.dumps(output, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
    (APP_DATA / "city-spectrum.js").write_text(
        "// 由 tools/export_app.py 生成，请勿手工编辑\nwindow.JOBVIS_CITY_SPECTRUM = " + serialized + ";\n",
        encoding="utf-8", newline="\n",
    )
    print(f"全国可比口径 n={len(sample):,} · {len(rows)} 城 · 六指标 PC1 解释率 {explained:.3%}")
    print("缺少可比分型样本的核心城：", ", ".join(sorted(core - set(cities.index))))
