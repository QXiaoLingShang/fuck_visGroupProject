"""H1 等级、代理指标及 H2 城市分组敏感性。所有替代口径只用于诊断。"""
import json
from pathlib import Path

import numpy as np
import pandas as pd
from scipy.spatial.distance import pdist
from threadpoolctl import threadpool_limits

from audit_lib import OUT, design, fit, ranks, report, score_components, screening_residual
from enrich import ROOT, TIER1_CITIES, load_enriched

DRAWS = 500
K = len(TIER1_CITIES)


def adjacent(d, field, other, minimum=5):
    """以城市、职位族、另一门槛构造共同层，取较小组样本数加权。"""
    keys = ["city", "job_family", other]
    g = d.assign(ly=np.log(d.salary_mid_k)).groupby(keys + [field]).ly
    n = g.size().unstack().fillna(0)
    means = g.mean().unstack()
    for lo, hi in zip(sorted(n.columns)[1:], sorted(n.columns)[2:]):
        w = n[[lo, hi]].min(axis=1)
        w = w[w >= minimum]
        if w.empty:
            yield dict(field=field, lo=lo, hi=hi, cells=0, weight=0)
            continue
        diff = (means[hi] - means[lo]).loc[w.index]
        yield dict(field=field, lo=lo, hi=hi, cells=len(w), weight=w.sum(),
                   cover_lo=n.loc[w.index, lo].sum()/n[lo].sum(),
                   cover_hi=n.loc[w.index, hi].sum()/n[hi].sum(),
                   log_gap=np.average(diff, weights=w),
                   relative_gap=np.expm1(np.average(diff, weights=w)),
                   positive_share=np.average(diff > 0, weights=w))


def h1(df, monthly):
    tax = json.loads((Path(ROOT)/"data/reference/platform_taxonomy.json").read_text("utf8"))
    print(tax["说明"], "经验选项", tax["经验选项"], "学历选项", tax["学历选项"])
    print("清洗后原始经验和学历编码数", df.experience.nunique(), df.education.nunique())
    for name in ("education", "experience"):
        print(df.groupby(name).is_parttime.agg(["size", "mean"]).to_string())
    rows = []
    for field, other in [("edu_level", "exp_level"), ("exp_level", "edu_level")]:
        rows.extend(adjacent(monthly, field, other))
        for label, sample in [("全国可比月薪", df[df.batch.eq("A") & ~df.batch_a_anomaly & ~df.is_parttime]),
                              ("核心可归族月薪", monthly)]:
            print(label, field, sample.groupby(field).salary_mid_k.agg(["size", "median", "mean"]).to_string())
    print(report("audit_h1_order", rows).to_string(index=False))
    # 在不解释编码含义的情况下改用原始类别，复核四维距离。
    base = pd.read_csv(OUT / "q1_family_distance.csv")
    def tv(field):
        p = pd.crosstab(monthly.job_family, monthly[field], normalize="index").sort_index()
        return pdist(p.to_numpy(), metric="cityblock") / 2
    delta = (tv("education") - tv("edu_level") + tv("experience") - tv("exp_level")) / 4
    print("改用原始编码，四维距离增量 中位、最大", np.median(delta), delta.max())
    print("最大变化", base.iloc[delta.argmax()][["family_a","family_b"]].to_dict())
    for other in ["J38", "J03"]:
        print(other, "J44 距离增量", delta[(base.family_a == other) & (base.family_b == "J44")][0])


def gap(values):
    """返回最大相邻落差的首组大小及所有并列位置。"""
    ordered = np.sort(values)[::-1]
    diffs = -np.diff(ordered)
    return np.flatnonzero(np.isclose(diffs, diffs.max(), rtol=0, atol=1e-10)) + 1


def city_checks(df, bc, core, monthly):
    original = df[df.city.isin(bc.city.unique())]
    means = original.groupby("city").salary_mid_k.mean()
    assert set(means.nlargest(K).index) == set(TIER1_CITIES)
    assert gap(means).tolist() == [K]
    x, names = design(core, ["edu_level", "exp_level", "job_family", "company_type", "is_parttime", "city"])
    beta, _ = fit(x, np.log(core.salary_mid_k.to_numpy()))
    effects = pd.Series(0., index=means.index)
    for (field, level), b in zip(names, beta):
        if field == "city":
            effects.loc[level] = b
    g = monthly.groupby("city").salary_mid_k
    specs = {
        "original_all_batches": means,
        "bc_mean": bc.groupby("city").salary_mid_k.mean(),
        "family_mean": core.groupby("city").salary_mid_k.mean(),
        "monthly_mean": g.mean(),
        "monthly_median": g.median(),
        "monthly_logmean": np.log(monthly.salary_mid_k).groupby(monthly.city).mean(),
        "monthly_firm_equal": monthly.groupby(["city", "company"]).salary_mid_k.mean().groupby(level=0).mean(),
        "degree_share": monthly.edu_level.ge(4).groupby(monthly.city).mean(),
        "adjusted_city_log_effect": effects,
    }
    rows = []
    for name, val in specs.items():
        ordered = val.sort_values(ascending=False)
        high = ordered.iloc[:K]
        rows.append(dict(spec=name, top=" ".join(high.index),
                         overlap=len(set(high.index) & set(TIER1_CITIES)),
                         largest_after="|".join(map(str, gap(val))),
                         boundary_gap=ordered.iloc[K-1] - ordered.iloc[K],
                         split_tied=bool(np.isclose(ordered.iloc[K-1], ordered.iloc[K]))))
    print(report("audit_h2_specs", rows).to_string(index=False))
    # 在核心城市 B、C 内按企业整体重抽，所有城市共享同一企业的抽样次数。
    rng = np.random.default_rng(1902)
    firm, firms = pd.factorize(bc.company, sort=True)
    city, cities = pd.factorize(bc.city, sort=True)
    pay = bc.salary_mid_k.to_numpy()
    top = np.isin(cities, TIER1_CITIES)
    def weighted(w):
        return np.bincount(city, weights=pay*w) / np.bincount(city, weights=w)
    boot = []
    for _ in range(DRAWS):
        counts = np.bincount(rng.integers(len(firms), size=len(firms)), minlength=len(firms))
        values = weighted(counts[firm])
        selected = np.argsort(-values)[:K]
        boot.append((top[selected].all(), gap(values)[0], values[top].min()-values[~top].max()))
    same, cut, margins = np.array(boot).T
    details = [dict(method="bootstrap", rep=i, same_top=int(a), selected_k=int(b), gap=c)
               for i, (a, b, c) in enumerate(boot)]
    print("BC 企业重抽", DRAWS, "次，固定前组大小时成员相同", same.mean(),
          "最大落差位置分布", pd.Series(cut).value_counts().sort_index().to_dict(),
          "原分组最小间隔 2.5/50/97.5 分位", np.quantile(margins, [.025,.5,.975]))
    # 重新选组，仅在互斥的企业集合上评价城市均值的分离。
    folds = rng.permutation(len(firms)) % 5
    for fold in range(5):
        test = folds[firm] == fold
        train = weighted(~test)
        held = weighted(test)
        k = gap(train)[0]
        order = np.argsort(-train)
        details.append(dict(method="heldout", rep=fold, same_top=int(top[order[:K]].all()),
                            selected_k=k, gap=held[order[:k]].min() - held[order[k:]].max()))
        print("留出企业折", fold, "训练首组", cities[order[:k]].tolist(),
              "测试组间最小间隔", held[order[:k]].min() - held[order[k:]].max())
    report("audit_h2_resampling", details)
    return means


def alternatives(bc, core, monthly, means):
    labels = bc.job_family.to_numpy()
    base = score_components(bc, labels, screening_residual(bc))
    cases = {"base": base}
    regular = bc[~bc.is_parttime]
    cases["monthly_refit"] = score_components(regular, regular.job_family, screening_residual(regular))
    for name, sample, levels in [
        ("campus_only", core, [1]), ("under_year_only", core, [2]),
        ("early_monthly", monthly, [1, 2]), ("campus_monthly", monthly, [1]),
    ]:
        cases[name] = base.assign(entry=sample.exp_level.isin(levels).groupby(sample.job_family).mean())
    for name, lo in [("degree_ge3", 3), ("degree_ge5", 5)]:
        cases[name] = base.assign(degree=core.edu_level.ge(lo).groupby(core.job_family).mean())
    for k in [K-1, K+1]:
        t = bc.city.isin(means.nlargest(k).index)
        expected = t.groupby(bc.query_segment).transform("mean")
        loc = t.groupby(bc.job_family).mean() / expected.groupby(bc.job_family).mean()
        cases[f"top{k}"] = base.assign(location=loc)
    results = []
    for name, frame in cases.items():
        rank = ranks(frame)
        if name == "base":
            ref = pd.read_csv(OUT / "q5_family_score.csv", index_col=0)
            np.testing.assert_array_equal(rank, ref.loc[rank.index, "rank"])
        results.append(dict(scenario=name, first=rank.idxmin(), rank44=rank.J44, rank38=rank.J38,
                            top10_overlap=int(((rank <= 10) & (ref.loc[rank.index, "rank"] <= 10)).sum())))
    print(report("audit_rank_scenarios", results).to_string(index=False))


def main():
    df = load_enriched()
    bc = df[df.query_segment.notna()]
    core = bc[bc.job_family.notna()]
    monthly = core[~core.is_parttime]
    h1(df, monthly)
    means = city_checks(df, bc, core, monthly)
    alternatives(bc, core, monthly, means)


if __name__ == "__main__":
    with threadpool_limits(limits=1):
        main()
