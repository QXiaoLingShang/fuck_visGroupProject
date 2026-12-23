"""行业结构与专业化。企业在每个城市×查询段内各投一票。"""
import numpy as np
import pandas as pd
from scipy.spatial.distance import pdist, squareform

from audit_lib import report
from enrich import load_enriched

DRAWS = 99
BLOCK = ["city", "query_segment"]
MAIN = ["BLfSmG", "CbBLwi"]


def rate(x, total):
    return np.divide(x, total, out=np.full_like(x, np.nan, dtype=float), where=total > 0)


def variation(matrix, expected, axis):
    """按行或列比较条件期望和观察分布，边际和相同。"""
    return rate(np.abs(matrix - expected).sum(axis=axis), 2 * matrix.sum(axis=axis))


def matrices(d, sectors, families):
    # 同一企业在同一行业、同一块内有几个族，就在几个族之间平分。
    u = d.dropna(subset=["job_family"]).drop_duplicates(["sector", "company", "job_family"])
    firm, ids = pd.factorize(pd.MultiIndex.from_frame(u[["sector", "company"]]))
    sector = sectors.get_indexer(ids.get_level_values(0))
    family = families.get_indexer(u.job_family)
    w = 1 / np.bincount(firm)[firm]
    shape = (len(sectors), len(families))

    def tally(labels):
        cell = labels[firm] * shape[1] + family
        return np.bincount(cell, weights=w, minlength=np.prod(shape)).reshape(shape)

    return sector, tally


def replicated_counts(d, sectors, rng, draws, stratify=False):
    """独立企业同码复现。块内至少四家企业的编码才可能在两个行业各有两家。"""
    u = d.drop_duplicates(["company", "job_title"])
    owners, firm = pd.factorize(u.company)
    labels = sectors.get_indexer(u.drop_duplicates("company").sector)
    assert len(labels) == len(firm)
    code = pd.factorize(u.job_title)[0]
    keep = np.bincount(code)[code] >= 4
    owners, code = owners[keep], pd.factorize(code[keep])[0]
    k = len(sectors)
    out = np.zeros((draws+1, k, k), dtype=np.int32)
    sizes = u.groupby("company", sort=False).size().to_numpy()
    strata = [np.flatnonzero(sizes == n) for n in np.unique(sizes)] if stratify else []
    for i in range(draws+1):
        if not i:
            sector = labels
        elif stratify:
            sector = labels.copy()
            for ids in strata:
                sector[ids] = rng.permutation(labels[ids])
        else:
            sector = rng.permutation(labels)
        values, freq = np.unique(code*k + sector[owners], return_counts=True)
        hits = values[freq >= 2]
        if not len(hits):
            continue
        # 各码分别枚举行业对，仅枚举有至少两个达标行业的码。
        row, col = np.divmod(hits, k)
        starts = np.flatnonzero(np.r_[True, np.diff(row) != 0])
        sizes = np.diff(np.r_[starts, len(row)])
        for n in np.unique(sizes[sizes > 1]):
            c = col[starts[sizes == n, None] + np.arange(n)]
            a, b = np.triu_indices(n, 1)
            np.add.at(out[i], (c[:, a], c[:, b]), 1)
    return out


def compare(d, scope, draws, pairs=False):
    rng = np.random.default_rng(20241226)
    sectors = pd.Index(sorted(d.sector.unique()))
    families = pd.Index(sorted(d.job_family.dropna().unique()))
    k = len(sectors)
    counts = np.zeros((draws+1, k, len(families)))
    expected = np.zeros_like(counts[0])
    shared = np.zeros((draws+1, k, k), dtype=int)
    constrained = np.zeros_like(shared)
    second_rng = np.random.default_rng(20241228)
    weight, overlap, blocks, repeated, largest = np.zeros((5, k, k))
    links = {pair: [] for pair in [tuple(MAIN), ("EALDJm","PCcrub"), ("fvIHbx","oAXCMx"), ("XqvUzw","uTAWZv")]}
    contributions = {pair: np.zeros(len(families)) for pair in links}
    for _, x in d.groupby(BLOCK):
        labels, tally = matrices(x, sectors, families)
        obs = tally(labels)
        mass = obs.sum(axis=1).round()
        expected += np.outer(mass, obs.sum(axis=0)) / len(labels)
        counts[0] += obs
        for i in range(1, draws+1):
            counts[i] += tally(rng.permutation(labels))
        if not pairs:
            continue
        profile = obs / np.maximum(1, mass[:, None])
        sim = np.clip(1 - squareform(pdist(profile, metric="cityblock"))/2, 0, 1)
        w = np.minimum.outer(mass, mass)
        ok = w >= 10
        weight += w * ok
        overlap += w * ok * sim
        blocks += ok
        hits = replicated_counts(x, sectors, rng, draws) * ok
        constrained += replicated_counts(x, sectors, second_rng, draws, stratify=True) * ok
        shared += hits
        for pair in links:
            a, b = sectors.get_indexer(pair)
            if min(a,b) < 0 or not ok[a,b]:
                continue
            contributions[pair] += w[a,b] * np.minimum(profile[a], profile[b])
            groups = [x[x.sector.eq(name)].groupby("job_title").company.nunique() for name in pair]
            both = pd.concat(groups,axis=1).fillna(0).min(axis=1)
            links[pair].extend(both.index[both >= 2])
        repeated += hits[0] > 0
        largest = np.maximum(largest, hits[0])
    obs = counts[0]
    if draws:
        assert np.allclose(counts.sum(axis=1), expected.sum(axis=0))
        assert np.allclose(counts.sum(axis=2), expected.sum(axis=1))
    for axis, key, index in [(1, "sector", sectors), (0, "job_family", families)]:
        base = obs if axis == 1 else obs.T
        exp = expected if axis == 1 else expected.T
        names = families if axis == 1 else sectors
        total = base.sum(axis=1)
        lead = (base-exp).argmax(axis=1)
        rows = np.arange(len(lead))
        frame = pd.DataFrame({key: index, "scope": scope, "mass": total,
                              "tv": variation(obs, expected, axis),
                              "lead": names[lead], "share": base[rows, lead]/total,
                              "expected": exp[rows, lead]/total})
        if draws:
            null = variation(counts[1:], expected, axis+1)
            frame["null"] = null.mean(axis=0)
            frame["excess"] = frame.tv-frame.null
            frame["p95"] = np.quantile(null, .95, axis=0)
        if axis == 1:
            sector = frame
        else:
            family = frame
    if pairs:
        a, b = np.triu_indices(k, 1)
        assert np.array_equal(shared[0], constrained[0])
        for pair, codes in links.items():
            i,j = sectors.get_indexer(pair)
            if not codes:
                continue
            assert len(codes) == shared[0,i,j]
            comp = pd.Series(contributions[pair]/weight[i,j], index=families)
            print(scope, pair, "不同编码",len(set(codes)), "最多重复块",pd.Series(codes).value_counts().max(),
                  "主要重叠",comp.nlargest(3).round(5).to_dict(), "J44",comp.get("J44",0),
                  "代表编码出现块", {v:sum(c.startswith(v) for c in codes) for v in ["4453098d","5ddcf5a1"]})
        table = pd.DataFrame(dict(left=sectors[a], right=sectors[b], scope=scope,
                                  blocks=blocks[a,b].astype(int), weight=weight[a,b].astype(int),
                                  overlap=rate(overlap[a,b], weight[a,b]), shared=shared[0,a,b],
                                  hit_blocks=repeated[a,b].astype(int), largest=largest[a,b].astype(int),
                                  null=shared[1:,a,b].mean(axis=0),
                                  size_null=constrained[1:,a,b].mean(axis=0),
                                  size_p95=np.quantile(constrained[1:,a,b], .95, axis=0),
                                  p95=np.quantile(shared[1:,a,b], .95, axis=0)))
        table = table[table.blocks.gt(0)]
        report("q5_structure_"+scope, pd.DataFrame({
            "sector": np.repeat(sectors, len(families)), "job_family": np.tile(families, k),
            "mass": obs.ravel(), "expected": expected.ravel()}).query("mass > 0 or expected > 0"))
    else:
        table = None
    return sector, family, table


def title_specialization(d):
    """单行业企业，S2 各城市内打乱行业，保留企业整套编码。"""
    rng = np.random.default_rng(20241229)
    sector = pd.Index(sorted(d.sector.unique()))
    n = d.groupby("job_title").company.nunique()
    codes = n[n >= 30].index
    short = codes.str[:8]
    if not short.is_unique:
        raise ValueError("展示短码冲突")
    counts = np.zeros((DRAWS+1, len(codes), len(sector)))
    expected = np.zeros(counts.shape[1:])
    for _, x in d.groupby("city"):
        firms = x.drop_duplicates("company").set_index("company")
        labels = sector.get_indexer(firms.sector)
        u = x[x.job_title.isin(codes)].drop_duplicates(["company","job_title"])
        owners = firms.index.get_indexer(u.company)
        title = codes.get_indexer(u.job_title)
        expected += np.outer(np.bincount(title,minlength=len(codes)),
                             np.bincount(labels,minlength=len(sector))) / len(labels)
        for i in range(DRAWS+1):
            tags = labels if not i else rng.permutation(labels)
            np.add.at(counts[i],(title, tags[owners]),1)
    tv = variation(counts, expected, 2)
    table = pd.DataFrame(dict(title=short, firms=n.loc[codes].values, mass=counts[0].sum(axis=1),
                              tv=tv[0], null=tv[1:].mean(axis=0), excess=tv[0]-tv[1:].mean(axis=0)))
    table["rank"] = table.excess.rank(ascending=False, method="min").astype(int)
    print("S2 单行业至少30家编码",len(table),"中位数",table.excess.median())
    print(table[table.title.isin(["4453098d","5ddcf5a1"])].to_string(index=False))
    report("q5_title_specialization",table)


def main(df):
    d = df[df.query_segment.notna() & ~df.is_parttime].copy()
    d["sector"] = d.company_type.str.removeprefix("type_")
    clean = d[d.groupby("company").sector.transform("nunique").eq(1)]
    print("月薪记录、企业、单行业记录、企业、置换次数", len(d), d.company.nunique(),
          len(clean), clean.company.nunique(), DRAWS, flush=True)
    title_specialization(clean[clean.query_segment.eq("S2")])
    results = []
    for scope, part, draws in [("core", clean, DRAWS), ("S2", clean[clean.query_segment.eq("S2")], DRAWS),
                               ("multi", d, 0)]:
        sector, family, pairs = compare(part, scope, draws, pairs=bool(draws))
        raw = part.assign(degree=part.edu_level.ge(4), senior=part.exp_level.ge(4),
                          assigned=part.job_family.notna())
        grouped = raw.groupby("sector")
        stats = grouped.company.nunique().rename("firms").to_frame()
        stats["coverage"] = grouped.assigned.mean()
        for col in ["degree", "senior"]:
            stats[col] = raw.groupby(["sector", "company"])[col].mean().groupby(level=0).mean()
        sector = sector.join(stats, on="sector")
        results.append((sector, family, pairs))
        print(scope, len(part), part.company.nunique(), part.job_family.notna().mean())
        print(family[family.job_family.isin(["J03", "J44", "J38"])].to_string(index=False))
        print(sector[sector.sector.isin(MAIN)].to_string(index=False))
        if draws:
            valid = sector[sector.firms >= 300]
            print("行业至少300家", len(valid), "TV、净差中位数", valid[["tv","excess"]].median().to_dict())
            print(valid.nlargest(4, "excess").to_string(index=False))
            print("族净差降序", family.excess.rank(ascending=False)[family.job_family.eq("J44")].item(),
                  len(family), "中位数", family.excess.median())
            print(family.nlargest(4, "excess").to_string(index=False))
            ok = pairs[(pairs.weight >= 300) & (pairs.blocks >= 5)]
            print("共同权重至少300、至少5块", len(ok), "中位数", ok[["overlap","shared","null"]].median().to_dict())
            print(ok.nlargest(4, "overlap").to_string(index=False))
            print(ok.nlargest(4, "shared").to_string(index=False))
            print(pairs[pairs.left.isin(MAIN) & pairs.right.isin(MAIN)].to_string(index=False), flush=True)
    for i, key in [(0,"sector"), (1,"job_family")]:
        a,b,c = [r[i].set_index(key) for r in results]
        if i == 0:
            a = a[a.firms.ge(300)]
            b = b[b.firms.ge(300)]
        print(key, "纳入多标签前后TV秩相关",a.tv.corr(c.tv,method="spearman"),
              "S2与全段净差秩相关",a.excess.corr(b.excess,method="spearman"))
    for name, tables in zip(["sectors", "specialization", "sharing"], zip(*results)):
        report("q5_"+name, pd.concat([x for x in tables if x is not None], ignore_index=True))


if __name__ == "__main__":
    main(load_enriched())
