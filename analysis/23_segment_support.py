"""检查职位族比较的共同采集范围、同城跨段异质性和条件报价对样本的依赖。"""
from itertools import combinations

import numpy as np
import pandas as pd
from threadpoolctl import threadpool_limits
from scipy import sparse

from audit_lib import FEATURES, OUT, contrast, report
from enrich import family_input, load_enriched, load_flagged

DRAWS = 100
TRIO = ["J03", "J38", "J44"]


def cohire_support(core):
    """与第 17 步一致，包含短期计酬。各层都按企业去重，区分同城和同段。"""
    families = pd.Index(sorted(core.job_family.unique()))
    i, j = np.triu_indices(len(families), 1)
    rows = pd.DataFrame(dict(family_a=families[i], family_b=families[j]))
    d = core[["company","city","query_segment","job_family"]].drop_duplicates()
    for label, keys in [("anywhere", []), ("same_city", ["city"]),
                        ("same_segment", ["query_segment"]), ("same_block", ["city","query_segment"])]:
        # 在同一个分层内生成企业的族对，再跨分层按企业、族对去重。
        groups = d.groupby(["company"]+keys).ngroup().to_numpy()
        positions = families.get_indexer(d.job_family)
        firms = pd.factorize(d.company)[0]
        matrix = sparse.csr_matrix((np.ones(len(d)), (groups, positions)))
        matrix.data[:] = 1
        # 同企业可能在不同城市有同一组合，采用企业集合并集。
        owner = np.empty(matrix.shape[0], dtype=int)
        owner[groups] = firms
        labels = matrix.tocsc()
        sets = [labels.indices[a:b] for a,b in zip(labels.indptr[:-1], labels.indptr[1:])]
        rows[label] = [np.unique(owner[np.intersect1d(sets[a], sets[b], assume_unique=True)]).size
                       for a,b in zip(i,j)]
    ref = pd.read_csv(OUT / "q1_cohire.csv")
    keys = ["family_a","family_b"]
    np.testing.assert_array_equal(rows.anywhere, ref.set_index(keys).loc[pd.MultiIndex.from_frame(rows[keys]),"shared"])
    report("audit_segment_cohire", rows)
    print(rows[(rows.family_a=="J32") & (rows.family_b=="J37")].to_string(index=False))


def dimensions(d):
    """固定第 09 步全体可归族月薪口径的分箱，避免每次限制样本就改变刻度。"""
    y = np.log(d.salary_mid_k)
    edges = np.unique(np.quantile(y, np.linspace(0, 1, 11))[1:-1])
    top = d.company_type.value_counts().head(30).index
    return [np.searchsorted(edges, y, side="right"), d.exp_level.to_numpy(), d.edu_level.to_numpy(),
            pd.factorize(d.company_type.where(d.company_type.isin(top), "其他"))[0].astype(int)]


def counts(cell, n_cells, fields, weights=None):
    parts = []
    for field in fields:
        k = int(field.max()) + 1
        parts.append(np.bincount(cell*k + field, weights=weights, minlength=n_cells*k).reshape(n_cells, k))
    return np.hstack(parts)


def distance(a, b):
    # 拼接的四个概率分布分别归一，每项 TV 取半，再做四维平均。
    return np.abs(a-b).sum(axis=-1)/8


def compare(n, hist, i, j, minimum, required=None):
    """同一城市同一查询段两侧各达门槛，按最小条数统一权重。"""
    w = n[[i, j] if required is None else required].min(axis=0)
    keep = w >= minimum
    result = dict(blocks=keep.sum(), weight=w[keep].sum(),
                  cover_a=n[i, keep].sum()/n[i].sum(), cover_b=n[j, keep].sum()/n[j].sum(),
                  balanced=np.nan, within=np.nan)
    if not keep.any():
        return result
    a = hist[i, keep] / n[i, keep, None]
    b = hist[j, keep] / n[j, keep, None]
    weights = w[keep]/w[keep].sum()
    result.update(balanced=distance(weights @ a, weights @ b), within=weights @ distance(a, b))
    return result


def support(d, fields):
    fam, names = pd.factorize(d.job_family, sort=True)
    block = d.groupby(["city", "query_segment"]).ngroup().to_numpy()
    k = block.max()+1
    cell = fam*k + block
    size = len(names)*k
    n = np.bincount(cell, minlength=size).reshape(-1,k)
    hist = counts(cell, size, fields).reshape(len(names), k, -1)
    profiles = hist.sum(axis=1) / n.sum(axis=1)[:,None]
    ref = pd.read_csv(OUT / "q1_family_distance.csv").set_index(["family_a","family_b"])
    rows = []
    for i, j in combinations(range(len(names)), 2):
        a,b = names[i], names[j]
        original = distance(profiles[i], profiles[j])
        np.testing.assert_allclose(original, ref.loc[(a,b), "d_overall"], atol=5.01e-5)
        for minimum in [5,10,30]:
            rows.append(dict(family_a=a, family_b=b, minimum=minimum, pooled=original,
                             **compare(n, hist, i, j, minimum)))
    table = report("audit_segment_pairs", rows)
    for minimum, t in table.groupby("minimum"):
        ok = t.cover_a.ge(.5) & t.cover_b.ge(.5)
        diff = (t.balanced - t.pooled).abs()
        print("门槛", minimum, "总对数", len(t), "零共同块", t.blocks.eq(0).sum(),
              "双方覆盖至少一半", ok.sum(), "高覆盖绝对变化中位、最大", diff[ok].median(), diff[ok].max())
    print(table[(table.minimum==10) & (((table.family_a=="J32") & (table.family_b=="J37")) |
                                      ((table.family_b=="J44") & table.family_a.isin(TRIO)))].to_string(index=False))
    trio = names.get_indexer(TRIO)
    assert (trio >= 0).all()
    active = n[trio].min(axis=0) >= 10
    print("三族共同块", d.loc[active[block], ["city", "query_segment"]].drop_duplicates().values.tolist())
    shared = []
    for minimum in [5,10,30]:
        for j in trio[:2]:
            shared.append(dict(other=names[j], minimum=minimum,
                               **compare(n, hist, trio[2], j, minimum, required=trio)))
    print(report("audit_segment_trio", shared).to_string(index=False))
    sample = d.job_family.isin(TRIO).to_numpy()
    trio_resampling(d.loc[sample], [f[sample] for f in fields], shared)


def trio_resampling(d, fields, shared, draws=500):
    """两条距离共享三族、共同采集块和重抽企业，直接比较距离差。"""
    firm, ids = pd.factorize(d.company, sort=True)
    city, cities = pd.factorize(d.city)
    fam = pd.Categorical(d.job_family, categories=TRIO).codes.astype(int)
    block = d.groupby(["city", "query_segment"]).ngroup().to_numpy()
    k = block.max()+1
    cell = fam*k + block

    def estimate(w):
        n = np.bincount(cell, weights=w, minlength=3*k).reshape(3,k)
        hist = counts(cell, 3*k, fields, w).reshape(3,k,-1)
        left, right = [compare(n, hist, 2, j, 10, [0,1,2]) for j in [0,1]]
        return left["blocks"], left["balanced"], right["balanced"], right["balanced"]-left["balanced"]

    base = estimate(np.ones(len(d)))
    np.testing.assert_allclose(base[1:3], [r["balanced"] for r in shared if r["minimum"]==10])
    rng = np.random.default_rng(2302)
    rows = []
    for j in range(draws):
        freq = np.bincount(rng.integers(len(ids), size=len(ids)), minlength=len(ids))
        rows.append(("firm", j, *estimate(freq[firm])))
    for i, label in enumerate(cities):
        rows.append(("omit_city", label, *estimate((city!=i).astype(float))))
    t = report("audit_segment_resampling", pd.DataFrame(rows, columns=[
        "method","rep","blocks","d03","d38","gap"]))
    boot = t[t.method.eq("firm")]
    print("三族基准", base, "企业重抽", draws, "有效", boot.gap.count(), "正差", boot.gap.gt(0).sum(),
          "中央区间", boot.gap.quantile([.025,.975]).tolist())
    print(t[t.method.eq("omit_city")].to_string(index=False))


def heterogeneity(d, fields):
    """同一族在同一城的两个段。保留段样本量，整行置乱以保留各字段间的相关性。"""
    eligible = d.groupby(["job_family","city","query_segment"]).size().rename("n").reset_index()
    eligible = eligible[eligible.n.ge(10)]
    pairs = eligible[eligible.groupby(["job_family","city"]).n.transform("size").eq(2)]
    use = pd.MultiIndex.from_frame(d[["job_family","city"]]).isin(
        pd.MultiIndex.from_frame(pairs[["job_family","city"]]))
    index = np.flatnonzero(use)
    g = d.iloc[index]
    seg = g.groupby(["job_family","city","query_segment"]).ngroup().to_numpy()
    code = seg // 2
    sizes = np.bincount(seg)
    w = sizes.reshape(-1, 2).min(axis=1)
    names = pairs.groupby(["job_family","city"]).size().index.get_level_values(0)
    assert np.array_equal(sizes, pairs.n.to_numpy())
    fields = [x[index] for x in fields]
    order = np.argsort(code, kind="stable")
    rng = np.random.default_rng(2301)
    reps = []
    for j in range(DRAWS+1):
        block = seg.copy()
        if j:
            block[order] = seg[np.argsort(code + rng.random(len(code)))]
        p = counts(block, len(sizes), fields)/sizes[:,None]
        reps.append(distance(p[0::2], p[1::2]))
    values = np.asarray(reps)
    rows = []
    for name in sorted(names.unique()):
        mask = names==name
        stat = np.average(values[:,mask], weights=w[mask], axis=1)
        rows.append(dict(family=name, cities=mask.sum(), weight=w[mask].sum(), observed=stat[0],
                         draws=DRAWS, shuffled=stat[1:].mean(), q975=np.quantile(stat[1:],.975)))
    result = report("audit_segment_within", rows)
    print("同城同族跨段高于置乱上分位", (result.observed > result.q975).sum(), "共", len(result))
    print(result[result.family.isin(TRIO+["J32","J37"])].to_string(index=False))


def regressions(core):
    """拆开样本限制、采集块控制和稀有编码的影响。按企业聚类。"""
    raw = load_flagged()
    freq = raw.loc[family_input(raw)[3], "job_title"].value_counts()
    d = core.assign(single=core.job_title.map(freq).eq(1), block=core.city+"_"+core.query_segment)
    common = set.intersection(*(set(d.loc[d.job_family.eq(f), "query_segment"]) for f in TRIO))
    fields = ["block" if c=="city" else c for c in FEATURES]
    rows = []
    differences = []
    for pay, sample in [("all", d), ("monthly",d[~d.is_parttime])]:
        shared = sample[sample.query_segment.isin(common)]
        pair = sample.job_family.isin(["J44","J38"])
        fits = {}
        for name, g, controls in [
            ("city", sample, FEATURES), ("block", sample, fields),
            ("pair_shared", sample[~pair | sample.query_segment.isin(common)], fields),
            ("shared", shared, fields), ("shared_pair_only", shared[shared.job_family.isin(["J44","J38"])], fields),
            ("shared_single", shared[shared.single], fields), ("shared_repeat", shared[~shared.single], fields),
            ("single", sample[sample.single], fields), ("repeat", sample[~sample.single], fields)]:
            row, influence = contrast(g, name, fields=controls, return_influence=True)
            if name.endswith(("single","repeat")):
                fits[name] = (np.log1p(row["effect"]), influence)
            rows.append(dict(pay=pay, n44=g.job_family.eq("J44").sum(), n38=g.job_family.eq("J38").sum(), **row))
        for prefix in ["", "shared_"]:
            a, x = fits[prefix+"repeat"]
            b, y = fits[prefix+"single"]
            se = np.linalg.norm(x.subtract(y, fill_value=0))
            lo, ratio, hi = np.expm1(a-b + se*np.array([-1.96,0,1.96]))
            differences.append(dict(pay=pay, scope="shared" if prefix else "all",
                                    ratio=ratio, lo=lo, hi=hi, log_se=se))
    print("共同段", sorted(common))
    print(report("audit_segment_models", rows).to_string(index=False))
    print(report("audit_segment_interaction", differences).to_string(index=False))


def main():
    df = load_enriched()
    core = df[df.job_family.notna()].reset_index(drop=True)
    d = core[~core.is_parttime].reset_index(drop=True)
    fields = dimensions(d)
    support(d, fields)
    heterogeneity(d, fields)
    cohire_support(core)
    regressions(core)


if __name__ == "__main__":
    with threadpool_limits(limits=1):
        main()
