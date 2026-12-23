"""H3：重建社区、匹配同一批记录、整城留出及城市块内乱序对照。"""
import numpy as np
import pandas as pd
from scipy.cluster.hierarchy import linkage, cut_tree
from scipy.spatial.distance import squareform
from sklearn.metrics import adjusted_rand_score, silhouette_score
from threadpoolctl import threadpool_limits

from audit_lib import OUT, contrast, ranks, report, score_components, screening_residual
from enrich import (_build_families, FAMILY_WINDOW, FAMILY_MIN_TITLE_COUNT, family_input, load_enriched,
                    load_flagged, valid_votes)

SCENARIOS = {
    "base": {}, "seed1": dict(seed=1), "seed2": dict(seed=2), "seed3": dict(seed=3),
    "width30": dict(width=30), "width50": dict(width=50),
    "window10": dict(window=10), "window20": dict(window=20),
    "resolution0.8": dict(resolution=.8), "resolution1.2": dict(resolution=1.2),
    "anchors8": dict(min_count=8), "co4": dict(min_co=4),
    "weight0.10": dict(min_weight=.10), "strict_vote": dict(strict=True),
}
SHUFFLES = 10
LOCAL_WIDTH = 150


def segment_checks(raw, bc):
    """用不同锚点子集独立划分采集块，比较分组数量与稳定性。"""
    anchors = raw.job_title.value_counts()
    d = raw[raw.job_title.isin(anchors[anchors >= FAMILY_MIN_TITLE_COUNT].index)]
    presence = pd.crosstab([d.city, d.batch], d.job_title).gt(0).to_numpy(dtype=float)
    keys = d.groupby(["city", "batch"]).size().index
    expected = bc.groupby(["city", "batch"]).query_segment.first().loc[keys].to_numpy()
    target = len(np.unique(expected))
    candidates = np.arange(2, 7)
    rng = np.random.default_rng(1802)
    results = []
    for rep in range(51):
        z = presence if rep == 0 else presence[:, rng.permutation(presence.shape[1])[:presence.shape[1]//2]]
        inter = z @ z.T
        sizes = z.sum(axis=1)
        distance = 1 - inter / (sizes[:, None]+sizes[None, :]-inter)
        tree = linkage(squareform(distance), method="average")
        cuts = cut_tree(tree, n_clusters=candidates)
        scores = [silhouette_score(distance, lab, metric="precomputed") for lab in cuts.T]
        ari = adjusted_rand_score(expected, cuts[:, list(candidates).index(target)])
        results.append(dict(rep=rep, selected=candidates[np.argmax(scores)], ari=ari,
                            **{f"silhouette_{k}": s for k, s in zip(candidates, scores)}))
    frame = report("audit_h3_segments", results)
    print("查询段全锚点", frame.iloc[0].to_dict(), "半数锚点", frame.iloc[1:].selected.value_counts().to_dict(),
          "最小 ARI", frame.iloc[1:].ari.min())


def overlap(base, changed):
    """每个基准族独立找行集合 Jaccard 最大的候选。分裂、合并和失去归属均计入。"""
    a, b = pd.Series(base), pd.Series(changed)
    na, nb = a.value_counts().sort_index(), b.value_counts().sort_index()
    cross = pd.crosstab(a, b).reindex(index=na.index, columns=nb.index, fill_value=0)
    union = na.to_numpy()[:, None] + nb.to_numpy()[None, :] - cross.to_numpy()
    jaccard = cross / union
    for family, candidate in jaccard.idxmax(axis=1).items():
        shared = cross.at[family, candidate]
        yield dict(family=family, candidate=candidate if shared else None, n=na[family],
                   candidate_n=nb[candidate] if shared else 0, shared=shared,
                   jaccard=jaccard.at[family, candidate], recall=shared / na[family],
                   precision=shared / nb[candidate] if shared else np.nan)


def downstream(bc, labels, found, scenario):
    """重新估计第 09 步的分档、分布和第 10 步的回归，追踪基准族而非编号。"""
    match = {m["family"]: m["candidate"] for m in found}
    a, b, c = (match[k] for k in ("J44", "J38", "J03"))
    core = bc.assign(job_family=labels).dropna(subset=["job_family"])
    row = dict(scenario=scenario, match44=a, match38=b, match03=c)
    if not a or not b or a == b:
        return row
    result = contrast(core, scenario, pair=(a, b))
    row.update({k: result[k] for k in ("effect", "lo", "hi")})
    d = core[~core.is_parttime]
    log_pay = np.log(d.salary_mid_k)
    edges = np.unique(np.quantile(log_pay, np.linspace(0, 1, 11))[1:-1])
    sector = d.company_type
    fields = [np.searchsorted(edges, log_pay, side="right"), d.exp_level, d.edu_level,
              sector.where(sector.isin(sector.value_counts().head(30).index), "其他")]
    tables = [pd.crosstab(d.job_family, f, normalize="index") for f in fields]
    for other, key in [(b, "d38"), (c, "d03")]:
        if other and other != a:
            row[key] = np.mean([abs(t.loc[a] - t.loc[other]).sum()/2 for t in tables])
    return row


def sensitivity(raw, bc):
    residual = screening_residual(bc)
    ref = bc.job_family.to_numpy()
    rows, matches, effects = [], [], []
    print("未归族与归族的记录构成")
    print(bc.assign(degree=bc.edu_level.ge(4), early=bc.exp_level.isin([1, 2]))
          .groupby(bc.job_family.notna()).agg(n=("job_title", "size"), median=("salary_mid_k", "median"),
               short=("is_parttime", "mean"), degree=("degree", "mean"), early=("early", "mean")).to_string())
    for name, options in SCENARIOS.items():
        labels, _, info = _build_families(raw, **options)
        labels = labels[~raw.flag_any.to_numpy()]
        if name == "base":
            assert pd.Series(labels).equals(pd.Series(ref))
        common = pd.notna(labels) & pd.notna(ref)
        ari = adjusted_rand_score(ref[common], labels[common])
        rank = ranks(score_components(bc, labels, residual))
        if name == "base":
            benchmark = pd.read_csv(OUT / "q5_family_score.csv", index_col=0)
            np.testing.assert_array_equal(rank, benchmark.loc[rank.index, "rank"])
        found = list(overlap(ref, labels))
        effects.append(downstream(bc, labels, found, name))
        for m in found:
            m.update(scenario=name, rank=rank.get(m["candidate"], np.nan))
        matches.extend(found)
        j = pd.Series({m["family"]: m["jaccard"] for m in found})
        rows.append(dict(scenario=name, families=len(rank), coverage=pd.notna(labels).mean(),
                         common_n=common.sum(), ari=ari, median_j=j.median(), min_j=j.min(),
                         below_half=j.lt(.5).sum(), modularity=info["modularity"]))
        print(name, "ARI", round(ari, 4), "J44/J38", j.loc[["J44", "J38"]].round(3).tolist(), flush=True)
    report("audit_h3_stability", rows)
    report("audit_h3_matches", matches)
    print(report("audit_h3_effects", effects).to_string(index=False))


def masked_votes(titles, own, k, *, sides=False):
    """仅接收同一城市同一批次。当前行及窗口内所有相同编码都不能投票。"""
    n = len(own)
    counts = np.zeros((2, n, k), dtype=np.int16)
    for lag in range(1, min(n, FAMILY_WINDOW + 1)):
        left = np.flatnonzero(titles[:-lag] != titles[lag:])
        right = left + lag
        for side, (to, source) in enumerate(((left, right), (right, left))):
            labels = own[source]
            use = labels >= 0
            counts[side, to[use], labels[use]] += 1
    if not sides:
        counts = counts[0] + counts[1]
    best = counts.argmax(axis=-1)
    accept = valid_votes(counts.max(axis=-1), counts.sum(axis=-1), strict=True)
    return np.where(accept, best, -1)


def holdout(raw):
    rng = np.random.default_rng(1801)
    results = []
    for city, test in raw.groupby("city"):
        # 训练图不含该城市任何批次。测试城市的锚点族只能通过训练图查得。
        _, mapping, _ = _build_families(raw.loc[raw.city.ne(city)])
        codes = pd.Series(pd.factorize(mapping)[0], index=mapping.index)
        for batch, block in test.groupby("batch"):
            own = block.job_title.map(codes).fillna(-1).to_numpy(int)
            titles = pd.factorize(block.job_title)[0]
            eligible = (own >= 0) & ~block.flag_any.to_numpy()
            unseen = (own < 0) & ~block.flag_any.to_numpy()
            local_rng = np.random.default_rng(1810 + len(results))
            for rep in range(SHUFFLES + 2):
                local = rep > SHUFFLES
                order = rng.permutation(len(block)) if 0 < rep <= SHUFFLES else np.arange(len(block))
                if local:
                    order = np.argsort(order // LOCAL_WIDTH + local_rng.random(len(block)))
                pred = masked_votes(titles[order], own[order], codes.nunique())
                keep = eligible[order] & (pred >= 0)
                hit = pred[keep] == own[order][keep]
                macro = pd.Series(hit).groupby(titles[order][keep]).mean().mean()
                sides = {}
                if local or not rep:
                    left, right = masked_votes(titles[order], own[order], codes.nunique(), sides=True)
                    both = unseen[order] & (left >= 0) & (right >= 0)
                    sides = dict(unmapped=unseen.sum(), both=both.sum(), agree=(left[both]==right[both]).sum())
                results.append(dict(city=city, batch=batch, shuffle=-1 if local else rep, clean=(~block.flag_any).sum(),
                                    eligible=eligible.sum(), accepted=keep.sum(), hits=hit.sum(),
                                    macro_accuracy=macro, **sides))
        print("留出", city, flush=True)
    frame = report("audit_h3_holdout", results)
    counts = frame.groupby("shuffle")[["clean", "eligible", "accepted", "hits"]].sum()
    counts["coverage"] = counts.accepted / counts.eligible
    counts["accuracy"] = counts.hits / counts.accepted
    counts["hit_rate"] = counts.hits / counts.eligible
    counts["macro_block"] = frame.groupby("shuffle").macro_accuracy.mean()
    print(counts.to_string())
    real = frame[frame.shuffle.eq(0)].groupby("city")[["eligible", "accepted", "hits"]].sum()
    print("留城范围", (real.hits / real.accepted).agg(["min", "max"]).to_dict())
    print("整块乱序均值", counts.loc[1:].mean().to_dict())
    print("局部乱序块宽", LOCAL_WIDTH)
    audit = frame[frame.shuffle.le(0)].groupby("shuffle")[["unmapped","both","agree"]].sum()
    print(audit.assign(coverage=audit.both/audit.unmapped, agreement=audit.agree/audit.both).to_string())


def main():
    df = load_enriched()
    bc = df[df.query_segment.notna()].reset_index(drop=True)
    flagged = load_flagged()
    batch, _, _, mask = family_input(flagged)
    raw = flagged.loc[mask, ["city", "job_title", "flag_any"]].assign(batch=batch[mask])
    np.testing.assert_array_equal(raw.loc[~raw.flag_any, "job_title"], bc.job_title)
    segment_checks(raw, bc)
    sensitivity(raw, bc)
    holdout(raw)


if __name__ == "__main__":
    with threadpool_limits(limits=1):
        main()
