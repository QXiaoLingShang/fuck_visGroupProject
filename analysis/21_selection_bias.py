"""未归族的构成、邻居证据、可观测构成校准与缺失归属的情景边界。"""
import numpy as np
import pandas as pd
from threadpoolctl import threadpool_limits

from audit_lib import OUT, contrast, ranks, report, score_components, screening_residual
from enrich import FAMILY_MIN_TITLE_COUNT, FAMILY_WINDOW, family_input, load_enriched, load_flagged, valid_votes

FOCUS = ("J44", "J38")


def votes(raw, mapping):
    """沿用建图时未清洗的城市批次块，记录每行邻域中各族票数。"""
    labels = sorted(mapping.unique())
    code = pd.Categorical(raw.job_title.map(mapping), categories=labels).codes
    out = np.zeros((len(raw), len(labels)), dtype=np.int16)
    block = (raw.city.ne(raw.city.shift()) | raw.batch.ne(raw.batch.shift())).cumsum()
    for pos in raw.groupby(block).indices.values():
        hits = np.zeros((len(pos), len(labels)), dtype=np.int16)
        ok = code[pos] >= 0
        hits[ok, code[pos][ok]] = 1
        prefix = np.vstack([np.zeros((1, len(labels)), dtype=int), hits.cumsum(axis=0)])
        i = np.arange(len(pos))
        out[pos] = prefix[np.minimum(i + FAMILY_WINDOW + 1, len(pos))] - prefix[np.maximum(i - FAMILY_WINDOW, 0)]
    return pd.DataFrame(out, columns=labels)


def data():
    flagged = load_flagged()
    batch, _, _, mask = family_input(flagged)
    raw = flagged.loc[mask, ["city", "job_title", "flag_any"]].assign(batch=batch[mask])
    mapping = pd.read_csv(OUT / "job_family_titles.csv", index_col=0).job_family
    ballot = votes(raw, mapping).loc[~raw.flag_any.to_numpy()].reset_index(drop=True)
    d = load_enriched()
    d = d[d.query_segment.notna()].reset_index(drop=True)
    np.testing.assert_array_equal(raw.loc[~raw.flag_any, "job_title"], d.job_title)
    top, total = ballot.max(axis=1), ballot.sum(axis=1)
    d["assigned"] = d.job_family.notna()
    np.testing.assert_array_equal(valid_votes(top, total), d.assigned)
    # 编号取决于族规模，恰好平票时仅检查原标签有最高票。
    idx = ballot.columns.get_indexer(d.job_family)
    kept = np.flatnonzero(d.assigned)
    np.testing.assert_array_equal(ballot.to_numpy()[kept, idx[kept]], top.iloc[kept])
    d["reason"] = np.select([d.assigned, total < 2], ["assigned", "few"], default="split")
    d["freq"] = d.job_title.map(raw.job_title.value_counts())
    d["band"] = pd.cut(d.freq, [0, 1, FAMILY_MIN_TITLE_COUNT-1, 9, 29, np.inf],
                       labels=["single", "rare_repeat", "low", "medium", "high"]).astype(str)
    d["degree"] = d.edu_level.ge(4)
    d["early"] = d.exp_level.isin([1, 2])
    return d, ballot


def selection(d):
    rows = []
    missing = (~d.assigned).sum()
    for key in ["band", "query_segment", "company_type", "city", "is_parttime", "edu_level", "exp_level"]:
        for name, g in d.groupby(key):
            rows.append(dict(field=key, value=name, n=len(g), assigned=g.assigned.sum(),
                             coverage=g.assigned.mean(), few=g.reason.eq("few").sum(),
                             split=g.reason.eq("split").sum(), missing_share=(~g.assigned).sum()/missing))
    result = report("audit_selection", rows)
    print(d.reason.value_counts().to_string())
    print(result[~result.field.isin(["company_type","city"])].to_string(index=False))
    industry = result[(result.field=="company_type") & (result.n>=1000)].sort_values("coverage")
    print("至少一千条的行业极值", industry.iloc[[0,-1]].to_string(index=False))
    print("未归族中低于锚点门槛的比例", d.loc[~d.assigned, "freq"].lt(FAMILY_MIN_TITLE_COUNT).mean())


def calibrate(d):
    """同层已归族行代表同层全部行，仅用于观察能否还原未作为分层变量的属性。"""
    rows = []
    keys = ["city", "query_segment"]
    for field in [None, "band", "company_type"]:
        if field:
            keys.append(field)
        g = d.groupby(keys).assigned
        n, kept = g.transform("size"), g.transform("sum")
        supported = kept.gt(0)
        weights = (n[d.assigned] / kept[d.assigned]).to_numpy()
        for col in ["salary_mid_k", "degree", "early", "is_parttime"]:
            x = d[col].astype(float)
            rows.append(dict(strata="+".join(keys), metric=col, excluded=(~supported).sum(),
                             max_weight=weights.max(), ess=weights.sum()**2 / (weights @ weights),
                             full=x.mean(), target=x[supported].mean(), observed=x[d.assigned].mean(),
                             calibrated=np.average(x[d.assigned], weights=weights),
                             missing=x[~d.assigned].mean()))
    print(report("audit_selection_calibration", rows).to_string(index=False))


def bounds(observed, optional):
    """可任取候选子集时的均值极值，允许一个都不选。"""
    values = np.sort(np.asarray(optional, dtype=float))
    if not len(observed):
        raise ValueError("目标族缺少已归族样本")
    def means(x):
        return (np.sum(observed) + np.r_[0., x.cumsum()]) / (len(observed) + np.arange(len(x)+1))
    return means(values).min(), means(values[::-1]).max()


def envelopes(d, ballot):
    rows = []
    shared = set.intersection(*(set(d.loc[d.job_family.eq(f), "query_segment"]) for f in FOCUS))
    for metric in ["salary_mid_k", "degree", "early"]:
        scope = d.query_segment.isin(shared)
        if metric == "salary_mid_k":
            scope &= ~d.is_parttime
        for threshold, rule in enumerate(["any_missing", "one_vote", "two_votes"]):
            for f in FOCUS:
                obs = d.loc[scope & d.job_family.eq(f), metric].astype(float)
                use = scope & ~d.assigned & ballot[f].ge(threshold)
                lo, hi = bounds(obs, d.loc[use, metric])
                rows.append(dict(metric=metric, rule=rule, family=f, n=len(obs), optional=use.sum(),
                                 mean=obs.mean(), lo=lo, hi=hi))
    print("共同段", sorted(shared))
    print(report("audit_selection_bounds", rows).to_string(index=False))
    # 只给 J44 补入非早期记录，保持 J38 不变，检验能否构造一个翻转示例。
    prior = d[d.query_segment.isin(shared)]
    a = prior[prior.job_family.eq("J44")]
    b = prior[prior.job_family.eq("J38")]
    available = (~prior.assigned & ~prior.early & ballot.loc[prior.index, "J44"].ge(2)).sum()
    flip = np.flatnonzero(a.early.sum() / (len(a)+np.arange(available+1)) < b.early.mean())
    print("两票非早期候选", available, "J44 早期数", a.early.sum(), "J38 早期数", b.early.sum(),
          "仅补 J44 首次反转所需", flip[0] if len(flip) else "无法翻转")


def alternatives(d, ballot):
    top = ballot.max(axis=1)
    unique = ballot.eq(top, axis=0).sum(axis=1).eq(1)
    relaxed = d.job_family.mask(~d.assigned & unique & top.gt(0), ballot.idxmax(axis=1))
    strict = d.job_family.where(valid_votes(top, ballot.sum(axis=1), strict=True))
    cases = {"base": d.job_family, "strict": strict, "unique_plurality": relaxed,
             "no_single": d.job_family.where(d.freq.gt(1)),
             "frequent_only": d.job_family.where(d.freq.ge(FAMILY_MIN_TITLE_COUNT))}
    residual = screening_residual(d)
    rows = []
    for name, labels in cases.items():
        sample = d.assign(job_family=labels).dropna(subset=["job_family"])
        result = contrast(sample, name)
        components = score_components(d, labels, residual)
        rank = ranks(components)
        rows.append(dict(scenario=name, n=len(sample), families=len(rank), first=rank.idxmin(),
                         rank44=rank.J44, rank38=rank.J38, n44=labels.eq("J44").sum(),
                         n38=labels.eq("J38").sum(), entry44=components.entry.J44,
                         entry38=components.entry.J38, effect=result["effect"], lo=result["lo"], hi=result["hi"]))
    print(report("audit_selection_scenarios", rows).to_string(index=False))


def main():
    d, ballot = data()
    selection(d)
    calibrate(d)
    envelopes(d, ballot)
    alternatives(d, ballot)


if __name__ == "__main__":
    with threadpool_limits(limits=1):
        main()
