"""区分模型设定、企业间抽样、城市依赖和指标选择造成的不确定性。"""
import numpy as np
import pandas as pd
from scipy.stats import rankdata
from threadpoolctl import threadpool_limits

from audit_lib import OUT, FEATURES, contrast, design, fit, report, score
from enrich import load_enriched, TIER1_CITIES

DRAWS = 500


def specifications(core):
    monthly = core[~core.is_parttime]
    common = set.intersection(*(set(monthly.loc[monthly.job_family.eq(k), "query_segment"])
                                for k in ["J44", "J38"]))
    rows = [contrast(core, "base"),
            contrast(core, "raw_codes", ["education", "experience", *FEATURES[2:]]),
            contrast(core, "without_industry", [k for k in FEATURES if k != "company_type"]),
            contrast(monthly, "monthly"),
            contrast(monthly, "lower_endpoint", response="salary_min_k"),
            contrast(monthly, "upper_endpoint", response="salary_max_k"),
            contrast(monthly, "annual_quote", response="salary_annual_k"),
            contrast(monthly[monthly.query_segment.isin(common)], "shared_segment_monthly")]
    print("两族共同查询段", sorted(common))
    print(report("audit_q3_contrast", rows).to_string(index=False))
    ref = pd.read_csv(OUT / "q3_premium_family.csv", index_col=0)["溢价(%)"]
    np.testing.assert_allclose(rows[0]["effect"], (100+ref.J44)/(100+ref.J38)-1, atol=1e-5)


def prediction(core):
    """按企业划分互斥测试集。固定 H3，不用留出企业的薪酬拟合回归系数。"""
    rng = np.random.default_rng(2001)
    firms, levels = pd.factorize(core.company, sort=True)
    split = (rng.permutation(len(levels)) % 5)[firms]
    y = np.log(core.salary_mid_k.to_numpy())
    out = []
    for name, fields in [("requirements", FEATURES[:2]), ("without_family", FEATURES[:-1]),
                         ("base", FEATURES)]:
        x, _ = design(core, fields)
        pred = np.empty_like(y)
        for k in range(5):
            test = split == k
            train = ~test
            if (np.asarray(x[train].sum(axis=0)) == 0).any():
                raise ValueError("训练折缺少类别")
            b, _ = fit(x[train], y[train])
            pred[test] = x[test] @ b
        residual = y - pred
        out.append(dict(model=name, n=len(core), folds=5,
                        pooled_r2=1 - np.mean(residual**2)/y.var(),
                        log_mae=np.mean(np.abs(residual)),
                        median_factor=np.exp(np.median(np.abs(residual)))))
    print(report("audit_q3_prediction", out).to_string(index=False))


def overlap_checks(core):
    """直接比较共同层内的月薪中点算术均值。重抽时重选满足门槛的层。"""
    pair = core[~core.is_parttime & core.job_family.isin(["J44", "J38"])]
    segments = set.intersection(*(set(g.query_segment) for _, g in pair.groupby("job_family")))
    rows = []
    rng = np.random.default_rng(2003)
    for scope, d in [("all", pair), ("shared_segment", pair[pair.query_segment.isin(segments)])]:
        firm, firms = pd.factorize(d.company, sort=True)
        side = d.job_family.eq("J38").to_numpy(int)
        pay = d.salary_mid_k.to_numpy()
        for extra in [[], ["city"], ["city", "company_type"]]:
            fields = ["edu_level", "exp_level"] + extra
            code = 2*d.groupby(fields).ngroup().to_numpy() + side
            size = 2*(code.max()//2 + 1)

            def estimate(w):
                counts = np.bincount(code, weights=w, minlength=size).reshape(-1, 2)
                totals = np.bincount(code, weights=pay*w, minlength=size).reshape(-1, 2)
                keep = counts.min(axis=1) >= 10
                weights = counts[keep].min(axis=1)
                coverage = counts[keep].sum(axis=0)/counts.sum(axis=0)
                if not keep.any():
                    return np.nan, 0, *coverage
                a, b = np.average(totals[keep]/counts[keep], axis=0, weights=weights)
                return a-b, weights.sum(), *coverage

            gap, weight, ca, cb = estimate(np.ones(len(d)))
            samples = []
            for _ in range(DRAWS):
                w = np.bincount(rng.integers(len(firms), size=len(firms)), minlength=len(firms))
                samples.append(estimate(w[firm]))
            samples = np.asarray(samples)
            usable = samples[:, 1] >= 30
            # 不为基准或多数重抽样都缺乏共同支持的比较给出区间。
            lo, hi = (np.quantile(samples[usable, 0], [.025, .975])
                      if weight >= 30 and usable.mean() >= .95 else (np.nan, np.nan))
            rows.append(dict(scope=scope, fields="+".join(fields), n44=(side==0).sum(), n38=side.sum(),
                             weight=weight, cover44=ca, cover38=cb, usable_share=usable.mean(),
                             gap=gap if weight >= 30 else np.nan, lo=lo, hi=hi))
    print(report("audit_q3_overlap", rows).to_string(index=False))


class Ranking:
    """企业整簇有放回抽样。每次重拟合残差模型、重算段基准、企业数及标准化分数。

    相同设计行先合并以加速加权最小二乘。企业被抽中多次，视作独立副本，
    每个副本在一个职位族只计一家，跨城、跨族使用相同的企业权重。
    """
    def __init__(self, d):
        fields = ["education", "experience", "city", "is_parttime"]
        self.cell = d.groupby(fields, sort=True).ngroup().to_numpy()
        compact = d[fields].drop_duplicates().sort_values(fields)
        self.x, _ = design(compact, fields)
        self.firm, firms = pd.factorize(d.company, sort=True)
        self.n_firms = len(firms)
        self.y = np.log(d.salary_mid_k.to_numpy())
        self.tier = d.city.isin(TIER1_CITIES).to_numpy()
        self.seg = pd.factorize(d.query_segment, sort=True)[0]
        self.fam, self.names = pd.factorize(d.job_family, sort=True)
        self.fam += 1  # 0 保存未归族的记录，参与回归和段基准
        self.once = ~d.duplicated(["company", "job_family"]).to_numpy()
        self.early = d.exp_level.isin([1, 2]).to_numpy()
        self.monthly = ~d.is_parttime.to_numpy()
        self.degree = d.edu_level.ge(4).to_numpy()

    def draw(self, w):
        n = np.bincount(self.cell, weights=w)
        total = np.bincount(self.cell, weights=w*self.y)
        means = np.divide(total, n, out=np.zeros_like(total), where=n>0)
        beta, _ = fit(self.x, means, n)
        residual = self.y - (self.x @ beta)[self.cell]
        p = np.bincount(self.seg, weights=w*self.tier) / np.bincount(self.seg, weights=w)

        def sums(value):
            return np.bincount(self.fam, weights=w*value)[1:]

        count = sums(1)
        features = np.column_stack([sums(residual)/count, sums(self.degree)/count,
                                    sums(self.early)/count, sums(self.tier)/sums(p[self.seg]),
                                    np.log(sums(self.once))])
        base = score(features)
        features[:, 2] = sums(self.monthly & self.early)/sums(self.monthly)
        return np.stack([base, score(features)])


def bootstrap(bc):
    model = Ranking(bc)
    point = model.draw(np.ones(len(bc)))
    checks = pd.read_csv(OUT / "q5_entry_sensitivity.csv", index_col=0).loc[model.names]
    np.testing.assert_array_equal(rankdata(-point, axis=1), checks[["rank_before", "rank_after"]].T)
    rng = np.random.default_rng(2002)
    draws = []
    for _ in range(DRAWS):
        counts = np.bincount(rng.integers(model.n_firms, size=model.n_firms), minlength=model.n_firms)
        draws.append(model.draw(counts[model.firm]))
    scores = np.stack(draws)
    ranks = rankdata(-scores, axis=2, method="min")
    rows = []
    gaps = []
    a, b = model.names.get_loc("J44"), model.names.get_loc("J38")
    for j, scenario in enumerate(["base", "early_monthly"]):
        gap = scores[:, j, a] - scores[:, j, b]
        lo, med, hi = np.quantile(gap, [.025,.5,.975])
        gaps.append(dict(scenario=scenario, draws=DRAWS, gap=point[j,a]-point[j,b],
                         lo=lo, median=med, hi=hi, ahead=(gap>0).mean()))
        print(scenario, "企业重抽", DRAWS, "J44-J38 原始分差", point[j,a]-point[j,b],
              "重抽分差分位", np.quantile(gap, [.025,.5,.975]), "J44 领先频率", (gap>0).mean())
        for i, family in enumerate(model.names):
            r = ranks[:, j, i]
            lo, mid, hi = np.quantile(r, [.025,.5,.975], method="inverted_cdf")
            rows.append(dict(scenario=scenario, family=family, draws=DRAWS,
                             rank=rankdata(-point[j])[i], rank_lo=lo, median=mid, rank_hi=hi,
                             first=(r==1).mean(), top10=(r<=10).mean()))
    report("audit_q5_gap", gaps)
    table = report("audit_q5_bootstrap", rows)
    print(table[table["rank"]<=5].to_string(index=False))


def leave_city(bc):
    rows = []
    for city in sorted(bc.city.unique()):
        reduced = bc[bc.city.ne(city)]
        sample = reduced[reduced.job_family.notna()]
        result = contrast(sample, "omit_city")
        model = Ranking(reduced)
        assert len(model.names) == bc.job_family.nunique()
        rank = rankdata(-model.draw(np.ones(len(reduced))), axis=1)
        rows.append(dict(omitted=city, effect=result["effect"], lo=result["lo"], hi=result["hi"],
                         first=model.names[rank[0].argmin()], monthly_first=model.names[rank[1].argmin()],
                         rank44=rank[0, model.names.get_loc("J44")], rank38=rank[0, model.names.get_loc("J38")]))
    print(report("audit_leave_city", rows).to_string(index=False))


def main():
    df = load_enriched()
    bc = df[df.query_segment.notna()]
    core = bc[bc.job_family.notna()]
    specifications(core)
    prediction(core)
    overlap_checks(core)
    leave_city(bc)
    bootstrap(bc)


if __name__ == "__main__":
    with threadpool_limits(limits=1):
        main()
