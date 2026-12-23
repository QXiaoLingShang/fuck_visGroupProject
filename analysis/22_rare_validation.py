"""检验未参与共现建图的低频编码。跨城复现与批次 A 的属性迁移均无职业真值。"""
import numpy as np
import pandas as pd
from threadpoolctl import threadpool_limits

from audit_lib import OUT, report
from enrich import FAMILY_MIN_TITLE_COUNT, family_input, load_enriched, load_flagged

DRAWS = 200
LOCAL = 150


def shuffles(d, fields, rng):
    """随机键只改变组内顺序，单例组保留原位。"""
    keys = d.groupby(fields, sort=False).ngroup().to_numpy()
    if pd.isna(keys).any():
        raise ValueError("置乱分层缺失")
    order = np.argsort(keys, kind="stable")
    perm = np.empty(len(d), dtype=int)
    for _ in range(DRAWS):
        perm[order] = np.argsort(keys + rng.random(len(d)))
        yield perm.copy()


def comparisons(d):
    """每个编码的所有跨城跨企业无序记录对。"""
    indexed = d.reset_index(drop=True).reset_index()
    pairs = indexed.merge(indexed, on="job_title", suffixes=("_a", "_b"))
    p = pairs[(pairs.city_a < pairs.city_b) & (pairs.company_a != pairs.company_b)].copy()
    p["same_segment"] = p.query_segment_a.eq(p.query_segment_b)
    p["both"] = p.job_family_a.notna() & p.job_family_b.notna()
    return p


def repeat(d, rng):
    cols = ["job_title", "job_family", "city", "company", "query_segment", "company_type", "local"]
    rare = d.loc[d.freq.between(2, FAMILY_MIN_TITLE_COUNT-1), cols].reset_index(drop=True)
    pairs = comparisons(rare)
    kept = rare.job_family.notna()
    lab = pd.factorize(rare.job_family, sort=True)[0]
    rows = []
    for control, fields in [("industry", ["city","query_segment","company_type"]),
                            ("local", ["city","query_segment","local"])]:
        perm = np.tile(lab, (DRAWS+1, 1))
        available = rare[kept]
        for j, idx in enumerate(shuffles(available, fields, rng), 1):
            perm[j, kept] = lab[kept][idx]
        for same, group in pairs.groupby("same_segment"):
            p = group[group.both]
            # 先按编码平均，再在各编码之间等权。拒判在两组里均保留原位。
            weights = 1 / p.groupby("job_title").job_title.transform("size")
            matches = perm[:, p.index_a] == perm[:, p.index_b]
            stat = np.average(matches, axis=1, weights=weights)
            rows.append(dict(same_segment=same, control=control, draws=DRAWS,
                             titles=group.job_title.nunique(), both_titles=p.job_title.nunique(),
                             pairs=len(group), both=len(p), agreement=stat[0], shuffled=stat[1:].mean(),
                             q975=np.quantile(stat[1:], .975), null_max=stat[1:].max()))
    print(report("audit_rare_repeat", rows).to_string(index=False))


def brier_matrix(train, test, field, families):
    """每条测试记录在每个候选族下的多类别 Brier 损失，类别为原码。"""
    cols = pd.Index(pd.unique(pd.concat([train[field], test[field]])))
    p = pd.crosstab(train.anchor, train[field], normalize="index").reindex(
        index=families, columns=cols, fill_value=0).to_numpy()
    np.testing.assert_allclose(p.sum(axis=1), 1)
    return 1 + (p*p).sum(axis=1) - 2*p.T[cols.get_indexer(test[field])]


def gain_interval(real, naive, group, rng, draws=500):
    """固定画像，用配对的损失对同一批簇重抽，比较两种预测的相对损失。"""
    key = pd.factorize(group)[0]
    a = np.bincount(key, weights=real)
    b = np.bincount(key, weights=naive)
    gains = []
    for _ in range(draws):
        index = rng.integers(len(a), size=len(a))
        gains.append(1 - a[index].sum() / b[index].sum())
    return np.quantile(gains, [.025,.975])


def transfer(bc, national, rng):
    # 核心批次出现恰好一次。A 仅用于观察同编码在别处的属性。
    single = bc[bc.freq.eq(1)].copy()
    outcomes = ["company_type", "education", "experience"]
    other = national[["job_title", "company", "city"]+outcomes].rename(
        columns={k: "target_"+k for k in ["company","city"]+outcomes})
    linked = single.merge(other, on="job_title", validate="one_to_many")
    linked = linked[(linked.company != linked.target_company) & (linked.city != linked.target_city)]
    # 只有锚点编码本身的图标签用于估计画像，剔除单次编码所属企业及 A 目标企业。
    mapping = pd.read_csv(OUT / "job_family_titles.csv", index_col=0).job_family
    train = bc[bc.job_title.isin(mapping.index) & ~bc.company.isin(single.company)
               & ~bc.company.isin(linked.target_company)].copy()
    train["anchor"] = train.job_title.map(mapping)
    families = pd.Index(sorted(mapping.unique()))
    # 另一参照直接使用同一城市同一查询段的锚点属性分布，不使用单条的族标签。
    blocks = train.assign(anchor=train.city + "_" + train.query_segment)
    block_names = pd.Index(sorted(blocks.anchor.unique()))
    rows = []
    print("画像训练锚点行", len(train), "企业", train.company.nunique(), "族最小样本", train.anchor.value_counts().min())
    for source, test in [("BC", single), ("A", linked)]:
        eligible = test.job_title.nunique()
        test = test[test.job_family.notna()].copy().reset_index(drop=True)
        codes, titles = pd.factorize(test.job_title)
        count = np.bincount(codes)
        base = test.drop_duplicates("job_title")
        labels = families.get_indexer(base.job_family)
        assert (labels >= 0).all()
        # 对 A 中重复的目标先按编码等权汇总损失，每个单次编码最终只有一票。
        losses = []
        block_loss = []
        intervals = []
        clusters = base.company if source=="BC" else base.job_title
        print(source, "配对重抽单位", clusters.name, "簇数", clusters.nunique(), "重抽次数", 500)
        for field in outcomes:
            target = test if source == "BC" else test[[f"target_{field}"]].rename(columns={f"target_{field}":field})
            loss = brier_matrix(train, target, field, families)
            block_id = block_names.get_indexer(test.city + "_" + test.query_segment)
            assert (block_id >= 0).all()
            naive = brier_matrix(blocks, target, field, block_names)[np.arange(len(test)), block_id]
            naive = np.bincount(codes, weights=naive) / count
            block_loss.append(naive.mean())
            if source == "A":
                grouped = np.zeros((len(titles), len(families)))
                np.add.at(grouped, codes, loss)
                loss = grouped / count[:, None]
            losses.append(loss)
            intervals.append(gain_interval(loss[np.arange(len(base)), labels], naive, clusters,
                                           np.random.default_rng(2202)))
        for control, fields in [("block", ["city","query_segment"]),
                                ("local", ["city","query_segment","local"]),
                                ("industry", ["city","query_segment","company_type"])]:
            sample = np.arange(len(base))
            stats = [[loss[sample, labels].mean() for loss in losses]]
            changed = []
            for idx in shuffles(base, fields, rng):
                y = labels[idx]
                changed.append(np.mean(y != labels))
                stats.append([loss[sample, y].mean() for loss in losses])
            stats = np.asarray(stats)
            for i, outcome in enumerate(outcomes):
                sim = stats[1:, i]
                rows.append(dict(source=source, control=control, outcome=outcome, eligible=eligible,
                                 assigned=len(titles), observations=len(test), draws=DRAWS,
                                 changed=np.mean(changed), loss=stats[0,i], block_loss=block_loss[i],
                                 gain_lo=intervals[i][0], gain_hi=intervals[i][1],
                                 gain_vs_block=1-stats[0,i]/block_loss[i], shuffled=sim.mean(),
                                 q025=np.quantile(sim,.025), q975=np.quantile(sim,.975),
                                 relative_gain=1-stats[0,i]/sim.mean()))
    print(report("audit_single_transfer", rows).to_string(index=False))


def main():
    df = load_enriched()
    bc = df[df.query_segment.notna()].reset_index(drop=True)
    raw = load_flagged()
    batch, _, _, mask = family_input(raw)
    r = raw.loc[mask, ["city", "job_title", "flag_any"]].assign(batch=batch[mask])
    np.testing.assert_array_equal(r.loc[~r.flag_any, "job_title"], bc.job_title)
    bc["local"] = (r.groupby(["city","batch"]).cumcount()[~r.flag_any] // LOCAL).to_numpy()
    bc["freq"] = bc.job_title.map(r.job_title.value_counts())
    rng = np.random.default_rng(2201)
    print("稀有编码上限", FAMILY_MIN_TITLE_COUNT-1, "局部置乱宽度", LOCAL, "置乱次数", DRAWS)
    repeat(bc, rng)
    transfer(bc, df[df.batch.eq("A") & ~df.batch_a_anomaly], rng)


if __name__ == "__main__":
    with threadpool_limits(limits=1):
        main()
