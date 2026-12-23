"""导出共同采集块、归族稳定性及按企业等权复核的报价。只写汇总值。"""
import json

import numpy as np
import pandas as pd
from threadpoolctl import threadpool_limits

from . import APP_DATA, PROCESSED, read_app_data
from audit_lib import screening_residual
from enrich import load_enriched


def read(name):
    return pd.read_csv(PROCESSED / (name + ".csv"))


def support():
    pairs = {}
    for row in read("audit_segment_pairs").itertuples():
        key = row.family_a + row.family_b
        # 覆盖率顺序同有序键。没有共同块时不把缺失距离转换为零。
        pairs.setdefault(key, {})[int(row.minimum)] = [
            row.blocks, row.weight, round(row.cover_a, 6), round(row.cover_b, 6),
            round(row.balanced, 6) if row.blocks else None,
        ]
    for row in read("audit_segment_cohire").itertuples():
        pairs[row.family_a + row.family_b]["firms"] = [row.same_city, row.same_segment, row.same_block]
    assert all(set(r) == {5, 10, 30, "firms"} for r in pairs.values())
    return pairs


def front_mask(frame):
    values = frame.to_numpy()
    return [not ((values >= r).all(axis=1) & (values > r).any(axis=1)).any() for r in values]


def employers(bc):
    """固定第 13 步模型。先在同一族内按企业平均残差，再让每家企业权重相同。"""
    rows = bc.assign(residual=screening_residual(bc)).dropna(subset=["job_family"])
    firms = rows.groupby(["job_family", "company"]).residual.agg(["mean", "size"])
    profile = rows.groupby("job_family").residual.mean().to_frame("record")
    profile["equal"] = firms["mean"].groupby(level=0).mean()
    profile["companies"] = firms.groupby(level=0).size()
    ref = read("q5_family_indicators").set_index("job_family").loc[profile.index]
    np.testing.assert_allclose(profile.record, ref.resid_mean, atol=1e-7)
    np.testing.assert_array_equal(profile.companies, ref.n_company)
    profile[["record", "equal"]] = np.expm1(profile[["record", "equal"]])
    for key in ["record", "equal", "companies"]:
        profile[key+"Rank"] = profile[key].rank(ascending=False, method="min").astype(int)
    # 帕累托前沿。若另一族在两项上均不差且至少一项更好，此族不在前沿。
    profile["front"] = front_mask(profile[["equal","companies"]])
    print("按企业等权的报价与覆盖，含短期折算")
    print(profile.sort_values("equalRank").to_string())
    return profile.round(7).to_dict("index")


def main():
    df = load_enriched()
    bc = df[df.query_segment.notna()]
    monthly = bc[bc.job_family.notna() & ~bc.is_parttime]
    matches = read("audit_h3_matches")
    boot = read("audit_q5_bootstrap")
    titles = read("q1_title_features")
    coverage = read("audit_selection")
    bands = coverage[coverage.field.eq("band")].set_index("value")
    observed = monthly.groupby(["job_title","job_family"]).size()
    purity = {}
    for t in titles.itertuples():
        purity[t.job_title[:8]] = [int(observed.loc[t.job_title,t.job_family]), t.n]
    assert len(purity) == len(titles)
    with threadpool_limits(limits=1):
        indicators = employers(bc)
    z = pd.DataFrame.from_dict(read_app_data("entry.js","JOBVIS_CHECK")["z"], orient="index")
    base = np.array([3,1,1,1,2])
    ranks = (z @ base).rank(ascending=False,method="min")
    np.testing.assert_array_equal(ranks, read("q5_family_score").set_index("job_family").loc[z.index, "rank"])
    base[2] = 0
    print("仅去掉早期分量后的名次", (z @ base).rank(ascending=False,method="min").sort_values().head(10).to_dict())
    checks = read("q5_signal_checks")
    signals = read("q5_signals").set_index("job_family")
    # 用导出精度核对主前沿。替换横轴时保持基准报价、样本与门槛不变。
    np.testing.assert_array_equal(front_mask(signals[["premium","firms"]]), signals.front)
    breadth = {}
    for key in ["effective","sectors","presence"]:
        breadth[key] = signals.index[front_mask(signals[["premium",key]])].tolist()
        print(key, "前沿", breadth[key])
    data = {
        "breadth": breadth,
        "signals": signals[["degree", "senior", "college", "five", "degree_known", "senior_known",
                            "effective", "presence", "sectors", "blocks", "city_hits", "city_trials", "lo", "hi", "frequency",
                            "draws"]].to_dict("index"),
        "scenarios": {key: part.set_index("job_family")[["premium","firms","n","front"]].to_dict("index")
                      for key, part in checks.groupby("scenario") if not key.startswith("omit_")},
        "pairs": support(),
        "bands": bands.loc[["single","rare_repeat","low","medium","high"],
                           ["n","assigned","few","split"]].values.tolist(),
        "segments": pd.crosstab(monthly.job_family, monthly.query_segment).to_dict("index"),
        "stability": matches.groupby("family").jaccard.min().round(6).to_dict(),
        "variants": matches.scenario.nunique()-1,
        "purity": purity,
        "employers": indicators,
        "bootstrap": {key: part.set_index("family")[["rank_lo","rank_hi","first","top10"]].to_dict("index")
                      for key, part in boot.groupby("scenario")},
        "draws": int(boot.draws.iloc[0]),
    }
    text = json.dumps(data, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
    path = APP_DATA / "evidence.js"
    path.write_text("// 由 tools/export_app.py 生成，请勿手工编辑\nwindow.JOBVIS_EVIDENCE = "+text+";\n",
                    "utf8", newline="\n")
    print("族对", len(data["pairs"]), "高频编码", len(purity), "重抽", data["draws"])

