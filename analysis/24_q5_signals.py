"""第五问。按企业汇总报价与门槛，检验覆盖口径、模型选择和企业重抽的影响。"""
import numpy as np
import pandas as pd
from threadpoolctl import threadpool_limits

from audit_lib import design, fit, report
from enrich import family_input, load_enriched, load_flagged

DRAWS = 500
BASE = ["education", "experience", "block", "company_type"]
KEY = ["job_family", "company"]


def frontier(x, y):
    """两项都不低且至少一项更高才构成支配。相同的点保留并列。"""
    a = np.column_stack([x, y])
    if not np.isfinite(a).all():
        raise ValueError("前沿需要完整观测")
    delta = a[:, None] - a[None, :]
    return ~((delta >= 0).all(axis=2) & (delta > 0).any(axis=2)).any(axis=0)


def residual(d, fields=BASE, pay="salary_mid_k"):
    x, _ = design(d, fields)
    y = np.log(d[pay].to_numpy())
    return y - x @ fit(x, y)[0]


def company_mean(d, col):
    return d.groupby(KEY)[col].mean().groupby(level=0).mean()


def signals(d, fields=BASE, pay="salary_mid_k", record=False):
    r = d.assign(res=residual(d, fields, pay))
    g = r.groupby("job_family")
    means = g.res.mean() if record else company_mean(r, "res")
    return pd.DataFrame(dict(premium=np.expm1(means), firms=g.company.nunique(), n=g.size()))


def profile(d):
    # “不限”保留在分母。条件分母按变量单独限制，并重新计算企业均值。
    d = d.assign(degree=d.edu_level.ge(4), senior=d.exp_level.ge(4),
                 five=d.exp_level.ge(5), college=d.edu_level.ge(3),
                 early=d.exp_level.isin([1, 2]))
    d["both"] = d.degree & d.senior
    g = d.groupby("job_family")
    p = signals(d)
    for col in ["degree", "senior", "college", "five", "both", "early"]:
        p[col] = company_mean(d, col)
    p["degree_known"] = company_mean(d[d.edu_level.gt(0)], "degree")
    p["senior_known"] = company_mean(d[d.exp_level.gt(0)], "senior")
    p["degree_record"] = g.degree.mean()
    p["senior_record"] = g.senior.mean()
    p["cities"] = g.city.nunique()
    p["blocks"] = g.block.nunique()
    p["industries"] = g.company_type.nunique()
    counts = d.groupby(KEY).size()
    p["effective"] = p.n**2 / counts.pow(2).groupby(level=0).sum()
    # 每家企业在族内分配一票，多行业均分，避免取第一条时依赖采集顺序。
    tags = d[KEY + ["company_type"]].drop_duplicates()
    weights = 1 / tags.groupby(KEY).company_type.transform("size")
    total = weights.groupby([tags.job_family, tags.company_type]).sum()
    p["sectors"] = p.firms**2 / total.pow(2).groupby(level=0).sum()
    rates = d.groupby(["job_family", "block"]).company.nunique().unstack()
    p["presence"] = rates.div(d.groupby("block").company.nunique()).mean(axis=1)
    return p


def scenarios(bc, d, p):
    raw = load_flagged()
    mask = family_input(raw)[-1]
    freq = raw.loc[mask, "job_title"].value_counts()
    sizes = d.groupby(KEY).company.transform("size")
    # 并列最大企业同时删除，未归族记录继续参与拟合。
    trim = sizes.eq(sizes.groupby(d.job_family).transform("max"))
    return dict(base=p[["premium","firms","n"]], record=signals(d, record=True),
                no_industry=signals(d, BASE[:-1]),
                city=signals(d, ["education","experience","city","company_type"]),
                assigned=signals(d[d.job_family.notna()]),
                repeated=signals(d[d.job_title.map(freq).gt(1)]),
                trim=signals(d[~trim]), short=signals(bc, BASE+["is_parttime"]),
                low=signals(d, pay="salary_min_k"), high=signals(d, pay="salary_max_k"),
                **{seg: signals(part) for seg, part in d.groupby("query_segment")},
                **{"omit_"+city: signals(d[d.city.ne(city)]) for city in sorted(d.city.unique())})


def resample(d, index):
    """全体企业共用抽次，含未归族的拟合样本。聚合相同设计行，每次重拟合。"""
    firm, ids = pd.factorize(d.company, sort=True)
    y = np.log(d.salary_mid_k.to_numpy())
    cell = d.groupby(BASE).ngroup().to_numpy()
    x, _ = design(d[BASE].drop_duplicates().sort_values(BASE), BASE)
    family = index.get_indexer(d.job_family)
    use = family >= 0
    size = d.groupby(KEY).company.transform("size").to_numpy()[use]
    f = family[use]
    rng = np.random.default_rng(2401)
    samples, fronts = [], []
    for _ in range(DRAWS):
        copies = np.bincount(rng.integers(len(ids), size=len(ids)), minlength=len(ids))
        w = copies[firm]
        total = np.bincount(cell, weights=w)
        sy = np.bincount(cell, weights=w*y)
        beta, _ = fit(x, sy/np.maximum(total, 1), total)
        r = y[use] - (x @ beta)[cell[use]]
        # 每个被抽中的企业副本在族内合计一票。
        votes = w[use] / size
        n = np.rint(np.bincount(f, weights=votes, minlength=len(index)))
        if not n.all():
            raise ValueError("企业重抽出现空族")
        prem = np.expm1(np.bincount(f, weights=votes*r)/n)
        samples.append(prem)
        fronts.append(frontier(prem, n))
    lo, hi = np.quantile(samples, [.025,.975], axis=0)
    print("整企业重抽", DRAWS, "次，中央 95% 区间，随机种子", 2401)
    return pd.DataFrame(dict(lo=lo, hi=hi, frequency=np.mean(fronts, axis=0),
                             draws=DRAWS), index=index)


def main():
    df = load_enriched()
    bc = df[df.query_segment.notna()].copy()
    bc["block"] = bc.city + "_" + bc.query_segment
    d = bc[~bc.is_parttime]
    p = profile(d)
    print("核心月薪", len(d), "企业", d.company.nunique(), "已归族", p.n.sum(),
          "职位族", len(p), "城市", d.city.nunique(), "块", d.block.nunique(), flush=True)
    specs = scenarios(bc, d, p)
    for key in ["record","no_industry","city","assigned","repeated","trim","short","low","high"]:
        p[key] = specs[key].premium
    corr = p.corr(method="spearman")
    report("q5_signal_corr", corr.reset_index(names="metric"))
    print(corr[["premium","firms","degree","senior","sectors"]].round(4).to_string())
    for col in ["firms","n","effective","presence","sectors"]:
        print(col, "前沿", list(p.index[frontier(p.premium, p[col])]))
    rows = []
    for name, part in specs.items():
        front = frontier(part.premium, part.firms)
        rows.append(part.assign(scenario=name, front=front).reset_index())
        print(name, len(part), "报价秩相关", round(part.premium.corr(p.premium, method="spearman"),4),
              "前沿", list(part.index[front]), flush=True)
    checks = report("q5_signal_checks", pd.concat(rows, ignore_index=True))
    cities = checks[checks.scenario.str.startswith("omit_")].groupby("job_family")
    p["front"] = specs["base"].index.isin(checks.loc[checks.scenario.eq("base") & checks.front,"job_family"])
    p["city_hits"] = cities.front.sum()
    p["city_trials"] = cities.size()
    p = p.join(resample(d, p.index))
    report("q5_signals", p.reset_index())
    print(p.sort_values("premium", ascending=False).round(5).to_string())
    print(checks[checks.job_family.isin(p.index[p.front]) & ~checks.scenario.str.startswith("omit_")].to_string(index=False))


if __name__ == "__main__":
    with threadpool_limits(limits=1):
        main()
