"""长卷案例补充统计。只向标准输出写匿名汇总，由 run_all 留档。"""

from importlib import import_module
from itertools import combinations

import numpy as np
import pandas as pd
from threadpoolctl import threadpool_limits

import audit_lib as audit
import enrich as e
from city_lib import MIN_CITY_N, city_metrics

seg = import_module("23_segment_support")
structure = import_module("26_q5_structure")
inside = import_module("27_q5_internal")
external = inside.checks
FAMILIES = ["J44", "J38"]
BASE = ["edu_level", "exp_level"]
BA = e.EDU_LEVEL_NAME.index("本科")
EXP = e.EXP_LEVEL_NAME.index("3-5年")


def emit(name, rows):
    frame = pd.DataFrame(rows)
    print(f"@@ {name} {len(frame)}")
    print(frame.to_csv(index=False, lineterminator="\n", float_format="%.12g"), end="")
    print("@@ end", flush=True)


def read(name):
    return pd.read_csv(audit.OUT / (name + ".csv"), dtype={"title": str})


def identify(d, prefix):
    codes = d.loc[d.job_title.str.startswith(prefix), "job_title"].unique()
    if len(codes) != 1:
        raise ValueError(f"短码不唯一或缺失 {prefix}")
    return codes.item()


def pairs(m, a, b, c, fields):
    t = read("q1_title_features").set_index("job_title")
    leaders = t[t.job_family.eq("J44")].nlargest(2, "n")
    assert leaders.index[0] == c and leaders.n.iloc[0] > leaders.n.iloc[1]
    print("J44 主族前二", list(zip(leaders.index.str[:8], leaders.n)))
    t = t[t.n.ge(100)].copy()
    group = m.groupby("job_title")
    assert set(t.index) == set(group.size().loc[lambda n: n >= 100].index)
    idx = pd.Categorical(m.job_title, categories=t.index).codes.astype(int)
    use = idx >= 0
    shares = m.edu_level.ge(BA).groupby(m.job_title).mean()
    hists = []
    for field in fields:
        freq = seg.counts(idx[use], len(t), [field[use]])
        np.testing.assert_array_equal(freq.sum(1), t.n)
        hists.append(freq / t.n.to_numpy()[:, None])
    t["median"] = group.salary_mid_k.median()
    votes = pd.crosstab(m.loc[use, "job_title"], m.loc[use, "job_family"]).loc[t.index]
    assert votes.eq(votes.max(axis=1), axis=0).sum(axis=1).eq(1).all()
    assert votes.idxmax(1).eq(t.job_family).all()
    # 第 09 步选例的近薪条件独立于下方的同中位数条件。
    i, j = np.triu_indices(len(t), 1)
    same = t.job_family.to_numpy()[i] == t.job_family.to_numpy()[j]
    near = same & (np.abs(hists[0][i] - hists[0][j]).sum(1) / 2 < 0.12)
    edu = np.abs(hists[2][i[near]] - hists[2][j[near]]).sum(1) / 2
    first = edu.argmax()
    print("同主族近薪对数、学历距离首对", near.sum(),
          t.index[i[near][first]][:8], t.index[j[near][first]][:8], edu[first])
    out = []
    assert t.index.str[:8].is_unique
    for (family, med), block in t.groupby(["job_family", "median"]):
        for x, y in combinations(sorted(block.index), 2):
            i, j = t.index.get_indexer([x, y])
            tv = [np.abs(h[i] - h[j]).sum() / 2 for h in hists]
            out.append(
                dict(
                    x=x[:8],
                    y=y[:8],
                    family=family,
                    median=med,
                    nx=t.at[x, "n"],
                    ny=t.at[y, "n"],
                    bx=shares[x],
                    by=shares[y],
                    gap_pp=100 * abs(shares[x] - shares[y]),
                    D=np.mean(tv),
                    **dict(zip(["pay", "exp", "edu", "sector"], tv)),
                )
            )
    frame = pd.DataFrame(out)
    for key in ["gap_pp", "D"]:
        frame[key + "_rank"] = frame[key].rank(method="min", ascending=False).astype(int)
    emit("pairs", frame.sort_values(["gap_pp_rank", "x", "y"]))
    groups = t.groupby(["job_family", "median"]).size().rename("codes").reset_index()
    groups = groups[groups.codes >= 2]
    emit("pair_groups", groups.assign(pairs=groups.codes * (groups.codes - 1) // 2))
    print("有配对的主族与中位数组数", frame.groupby(["family", "median"]).ngroups)
    print(
        "候选码、入对码、主族数、绝对差中位数(百分点)",
        len(t),
        len(set(frame.x) | set(frame.y)),
        frame.family.nunique(),
        frame.gap_pp.median(),
    )
    chosen = m.job_title.isin([a, b]).to_numpy()
    ab = m.loc[chosen]
    block, ids = pd.factorize(pd.MultiIndex.from_frame(ab[["city", "query_segment"]]), sort=True)
    key = block + len(ids) * ab.job_title.eq(b).to_numpy(int)
    n = np.bincount(key, minlength=2 * len(ids)).reshape(2, -1)
    hist = seg.counts(key, n.size, [f[chosen] for f in fields]).reshape(2, len(ids), -1)
    emit(
        "blocks",
        pd.DataFrame(
            dict(
                city=ids.get_level_values(0),
                segment=ids.get_level_values(1),
                a=n[0],
                b=n[1],
                weight=np.where(n.min(0) >= 10, n.min(0), 0),
            )
        ),
    )
    emit(
        "balance",
        [
            dict(
                minimum=k,
                kept_a=n[0, n.min(0) >= k].sum(),
                kept_b=n[1, n.min(0) >= k].sum(),
                **seg.compare(n, hist, 0, 1, k),
            )
            for k in (5, 10, 30)
        ],
    )
    by_family = read("audit_segment_pairs").query("minimum == 10")
    print("族对数、距离中位数", len(by_family), by_family.pooled.median())
    nearest = by_family.nsmallest(1, "pooled")
    emit("nearest", nearest)
    for family in nearest[["family_a", "family_b"]].iloc[0]:
        print(family, "月薪分段", m.loc[m.job_family.eq(family), "query_segment"].value_counts().to_dict())


def profiles(m, codes):
    summaries, targets, intervals, cells = [], [], [], []
    target = m.loc[m.job_title.eq(codes[0]), "salary_mid_k"].median()
    for tag, code in zip("甲乙丙", codes):
        r = m.loc[m.job_title.eq(code)]
        q1, med, q3 = r.salary_mid_k.quantile([0.25, 0.5, 0.75])
        if tag != "丙":
            assert med == target
        degree = r.edu_level.ge(BA)
        both = r.edu_any & r.exp_any
        family, city, ind = [r[k].value_counts() for k in ["job_family", "city", "company_type"]]
        summaries.append(
            dict(
                tag=tag,
                code=code[:8],
                n=len(r),
                firm=r.company.nunique(),
                family=family.index[0],
                main=family.iloc[0],
                q1=q1,
                median=med,
                q3=q3,
                city=city.index[0],
                nc=city.iloc[0],
                sector=ind.index[0].removeprefix("type_"),
                ns=ind.iloc[0],
                degree=degree.sum(),
                high=(degree & r.exp_level.ge(EXP)).sum(),
                edu=r.edu_any.sum(),
                exp=r.exp_any.sum(),
                both=both.sum(),
                byfirm=both.groupby(r.company).mean().mean(),
            )
        )
        cells.append(r.groupby(BASE).size().reset_index(name="n").assign(tag=tag))
        keys = ["city", "salary_min_k", "salary_mid_k", "salary_max_k"]
        intervals.append(r[both].groupby(keys).size().reset_index(name="n").assign(tag=tag))
        if tag == "甲":
            print(
                "甲 K115 双不限原写法", r.loc[both & r.city.eq("K115"), "salary"].value_counts().to_dict()
            )
        for place, sample in [("全部", r), *r.groupby("city")]:
            u = sample[sample.edu_any & sample.exp_any]
            mid, low = u.salary_mid_k.ge(target), u.salary_min_k.ge(target)
            targets.append(
                dict(
                    tag=tag,
                    city=place,
                    n=len(sample),
                    target=target,
                    both=len(u),
                    mid=mid.sum(),
                    floor=low.sum(),
                    only=(mid & ~low).sum(),
                    midrate=mid.mean(),
                    lowrate=low.mean(),
                    companies=u.loc[mid, "company"].nunique(),
                )
            )
    emit("profiles", summaries)
    emit("joint", pd.concat(cells))
    emit("targets", targets)
    emit("intervals", pd.concat(intervals))
    return summaries[-1]["city"]


def common_weight(n, minimum=10):
    w = n.min(axis=1)
    return w.where(w >= minimum, 0)


def layers(d, keys):
    stats = d.groupby(keys + ["job_family"]).salary_mid_k.agg(["size", "mean"]).unstack()
    n = stats["size"].reindex(columns=FAMILIES).fillna(0).astype(int)
    mu = stats["mean"].reindex(columns=FAMILIES)
    w = common_weight(n)
    return n.join(mu.add_prefix("mu_")).assign(weight=w, gap=(mu.J44 - mu.J38).where(w.gt(0)))


def matched(m):
    pair = m[m.job_family.isin(FAMILIES)]
    common = set.intersection(*(set(g.query_segment) for _, g in pair.groupby("job_family")))
    assert common == {"S2"}
    s = pair[pair.query_segment.isin(common)]
    detail = layers(s, BASE + ["city"])
    valid = detail[detail.weight.gt(0)]
    kept = s[pd.MultiIndex.from_frame(s[BASE + ["city"]]).isin(valid.index)]
    assert len(kept) == valid[FAMILIES].to_numpy().sum() and kept.index.is_unique
    emit(
        "city_layers",
        valid.assign(contribution=valid.weight * valid.gap / valid.weight.sum()).reset_index(),
    )
    grid = valid.index.droplevel("city").unique().to_frame(index=False)
    grid = grid.merge(
        pd.DataFrame({"city": sorted(valid.index.get_level_values("city").unique())}), how="cross"
    )
    display = grid.join(detail[FAMILIES], on=BASE + ["city"]).fillna(0)
    emit("matrix", display)
    print(
        "同城 正差、负差、零差、单格不足30",
        valid.gap.gt(0).sum(),
        valid.gap.lt(0).sum(),
        valid.gap.eq(0).sum(),
        valid.weight.lt(30).sum(),
    )
    # 未在图中展示的资历和城市也进入核查，区分零条、未达标和达标零差。
    universe = pd.MultiIndex.from_product(
        [range(len(e.EDU_LEVEL_NAME)), range(len(e.EXP_LEVEL_NAME)), sorted(s.city.unique())],
        names=BASE + ["city"],
    )
    full = detail[FAMILIES].reindex(universe, fill_value=0)
    shown = universe.isin(pd.MultiIndex.from_frame(grid))
    reason = np.select(
        [full.max(axis=1).eq(0), full.J38.eq(0), full.J44.eq(0), full.max(axis=1).lt(10),
         full.J44.lt(10), full.J38.lt(10)],
        ["均无记录", "仅J44", "仅J38", "双方不足", "J44不足10", "J38不足10"], "达标",
    )
    emit("grid", full.assign(shown=shown, reason=reason).reset_index())
    print("矩阵格数", pd.crosstab(shown, reason).to_string())
    rows, strata = [], []
    for scope, sample in [("all", pair), ("S2", s), ("fixed", kept)]:
        denom = s if scope == "fixed" else sample
        tot = denom.groupby("job_family").salary_mid_k
        n = tot.size()
        for extra in [[]] if scope == "fixed" else [[], ["city"], ["city", "company_type"]]:
            h = layers(sample, BASE + extra)
            g = h[h.weight.gt(0)]
            weight = g.weight.sum()
            size = g[FAMILIES].sum()
            mu = g[["mu_J44", "mu_J38"]].to_numpy()
            kept_mu = (mu * g[FAMILIES].to_numpy()).sum(0) / size.values if len(g) else [np.nan] * 2
            x, y = np.average(mu, axis=0, weights=g.weight) if weight >= 30 else (np.nan, np.nan)
            rows.append(
                dict(
                    scope=scope,
                    keys="+".join(BASE + extra),
                    layers=len(g),
                    n44=n.J44,
                    n38=n.J38,
                    k44=size.J44,
                    k38=size.J38,
                    cover44=size.J44 / n.J44,
                    cover38=size.J38 / n.J38,
                    weight=weight,
                    raw=tot.mean().J44 - tot.mean().J38,
                    kept=kept_mu[0] - kept_mu[1] if weight >= 30 else np.nan,
                    adj44=x,
                    adj38=y,
                    gap=x - y,
                )
            )
            if not extra:
                strata.append(g.reset_index().assign(scope=scope))
            if scope == "fixed":
                # 同一批原行，分别合城取小和分城取小再加总。
                fixed = g.join(valid.weight.groupby(level=BASE).sum().rename("by_city"))
                emit("fixed", fixed.reset_index())
    emit("layers", pd.concat(strata))
    emit("overlap", rows)
    for family, g in pair.groupby("job_family"):
        print("月薪", family, len(g), "中位数", g.salary_mid_k.median(),
              "几何均值", np.exp(np.log(g.salary_mid_k).mean()), "本科单档", g.edu_level.eq(BA).mean())
    bachelor = pair.edu_level.eq(BA).groupby(pair.job_family).mean()
    print("本科单档差(百分点)", 100 * (bachelor.J44 - bachelor.J38))
    distances = read("q1_family_distance")
    checks = []
    for key in ["d_salary", "d_education"]:
        rankings = []
        for f in FAMILIES:
            rankings.append(distances[(distances.family_a == f) | (distances.family_b == f)].sort_values(key))
        for k in (8, 12, 18, 19):
            bins = []
            for f, near in zip(FAMILIES, rankings):
                # 正式距离表只保留四位小数，截点并列时不能从该表判定名单。
                assert near[key].iat[k - 1] < near[key].iat[k]
                bins.append(set(near.head(k)[["family_a", "family_b"]].to_numpy().ravel()) - {f})
            shared = sorted(set.intersection(*bins))
            if k == 8:
                print(key, "前八交集", shared)
            else:
                checks.append(dict(metric=key, k=k, count=len(shared), shared=" ".join(shared)))
    return checks


def balanced_rates(blocks, denominator, minimum):
    """同城同段内比较交集率。换条件时重新筛块并取小，不能沿用另一方向的权重。"""
    by_family = blocks.set_index(structure.BLOCK + ["job_family"])
    n = by_family[denominator].unstack().reindex(columns=FAMILIES).fillna(0).astype(int)
    hits = by_family.joint.unstack().reindex(columns=FAMILIES)
    w = common_weight(n, minimum)
    w = w[w.gt(0)]
    kept = n.loc[w.index]
    rates = hits.loc[w.index] / kept
    adjusted = rates.mul(w, axis=0).sum() / w.sum() if len(w) else pd.Series(np.nan, index=FAMILIES)
    return dict(denominator=denominator, minimum=minimum, blocks=len(w), weight=w.sum(),
                kept44=kept.J44.sum(), kept38=kept.J38.sum(),
                rate44=adjusted.J44, rate38=adjusted.J38, gap_pp=100 * (adjusted.J44 - adjusted.J38))


def pay_cells(m, band, city):
    """全段已归族月薪。固定精确资历，沿用全市场薪档，城市和查询段分开汇总。"""
    band = pd.Series(band, index=m.index, name="band")
    pair = m[m.job_family.isin(FAMILIES)]
    edu, exp = pair.edu_level.eq(BA), pair.exp_level.eq(EXP)
    cutoff = pair.loc[pair.job_family.eq(FAMILIES[0]), "salary_mid_k"].median()
    assert m.salary_mid_k.ge(cutoff).equals(band.eq(band.max())), "主族中位数与最高薪档不再对应"
    high = band.loc[pair.index].eq(band.max())
    d = pair.assign(band=band, edu=edu, exp=exp, combo=edu & exp, high=high, joint=edu & exp & high)
    bands = d.groupby(["job_family", "band"]).agg(
        band_n=("combo", "size"), edu_n=("edu", "sum"), exp_n=("exp", "sum"), joint=("combo", "sum")
    )
    bands["combo_n"] = bands.groupby(level="job_family").joint.transform("sum")
    bands["in_band"] = bands.joint / bands.band_n
    bands["in_combo"] = bands.joint / bands.combo_n.replace(0, np.nan)
    print("全段月薪 精确学历、经验等级", BA, EXP, "最高档中点下限(千元)", cutoff)
    emit("pay_bands", bands.reset_index().join(m.salary_mid_k.groupby(band).min().rename("market_min"), on="band"))

    blocks = d.groupby(structure.BLOCK + ["job_family"]).agg(
        n=("high", "size"), high=("high", "sum"), combo=("combo", "sum"), joint=("joint", "sum")
    ).reset_index()
    emit("pay_blocks", blocks)
    totals = []
    for place, sample in [("all", blocks), (city, blocks[blocks.city.eq(city)])]:
        counts = sample.groupby(["job_family", "query_segment"])[["n", "high", "combo", "joint"]].sum()
        totals.append(counts.reset_index().assign(city=place))
        totals.append(counts.groupby(level="job_family").sum().reset_index().assign(city=place, query_segment="all"))
    emit("pay_scope", pd.concat(totals))
    emit("pay_balance", [balanced_rates(blocks, key, minimum)
                         for key in ("high", "combo") for minimum in (10, 20)])


def terms(core):
    for family, g in core[core.job_family.isin(FAMILIES)].groupby("job_family"):
        print(family, "含短期", len(g), "计酬构成", pd.Series(e.pay_patterns(g)).value_counts().to_dict())
    x, names = audit.design(core, audit.FEATURES)
    beta, _ = audit.fit(x, np.log(core.salary_mid_k.to_numpy()))
    diff = np.array([x[core.job_family.eq(j).values].mean(0).A1 for j in FAMILIES])
    contributions = pd.Series(beta * (diff[0] - diff[1])).groupby([k for k, _ in names]).sum()
    avg = np.log(core.salary_mid_k).groupby(core.job_family).mean()
    np.testing.assert_allclose(contributions.sum(), avg.J44 - avg.J38)
    emit("terms", contributions.rename_axis("term").reset_index(name="log_points"))
    print("未调整相对差", np.expm1(avg.J44 - avg.J38))
    full = read("audit_q3_contrast").query("model in ['base', 'without_industry']").copy()
    for family in FAMILIES:
        full["n" + family[1:]] = core.job_family.eq(family).sum()
    shared = read("audit_segment_models").query("pay == 'all' and model == 'shared'")
    emit("models", pd.concat([full.assign(pay="all"), shared]))


def cities(d):
    a = city_metrics(d[d.batch.eq("A") & ~d.batch_a_anomaly])
    fields = [
        "salary_gmean",
        "bachelor_share",
        "edu_any_share",
        "exp3plus_share",
        "bonus_share",
        "industry_hhi",
    ]
    v = a.loc[a.n.ge(MIN_CITY_N), fields]
    print("全国可比条数、城市数、达标城市数", a.n.sum(), len(a), len(v))
    z = (v - v.mean()) / v.std(ddof=0)
    rows = []
    for c in ["Y633", "S542"]:
        dist = np.linalg.norm(z - z.loc[c], axis=1)
        nearest = pd.Series(dist, index=z.index).drop(c).nsmallest(2)
        rows.append(
            dict(
                city=c,
                total=len(v),
                n=a.at[c, "n"],
                nearest=nearest.index[0],
                distance=nearest.iloc[0],
                second=nearest.index[1],
                d2=nearest.iloc[1],
                **v.loc[c],
            )
        )
    emit("nation", rows)
    g = d[d.city.isin(["Y633", "S542"]) & d.query_segment.notna()]
    emit(
        "barcode",
        g.assign(j31=g.job_family.eq("J31"))
        .groupby(["city", "query_segment"])
        .j31.agg(["size", "sum", "mean"])
        .reset_index(),
    )


def industry_cases(d, code):
    """图 20 与图 37 分开取块。复用第 26 步的企业票，置换参照直接读正式表。"""
    monthly = d[d.query_segment.notna() & ~d.is_parttime]
    clean = monthly[monthly.groupby("company").company_type.transform("nunique").eq(1)]
    clean = clean.assign(sector=clean.company_type.str.removeprefix("type_"))
    sharing = read("q5_sharing").set_index(["scope", "left", "right"])
    rows, totals = [], []
    for scope, names in [("core", ["EALDJm", "PCcrub"]), ("S2", structure.MAIN)]:
        sectors = pd.Index(names)
        part = clean[clean.sector.isin(sectors)]
        if scope == "S2":
            part = part[part.query_segment.eq(scope)]
        families = pd.Index(sorted(part.job_family.dropna().unique()))
        codes = set()
        for (city, segment), block in part.groupby(structure.BLOCK):
            labels, tally = structure.matrices(block, sectors, families)
            votes = tally(labels)
            n = np.bincount(labels, minlength=2)
            if n.min() < 10:
                continue
            common = (votes / n[:, None]).min(axis=0)
            owners = block.groupby(["job_title", "sector"]).company.nunique().unstack(fill_value=0)
            hits = owners.index[owners.min(axis=1).ge(2)]
            codes.update(hits)
            rows.append(dict(scope=scope, city=city, segment=segment, left=names[0], right=names[1],
                             n_left=n[0], n_right=n[1], weight=n.min(), overlap=common.sum(),
                             J10=common[families.get_loc("J10")], hits=len(hits), focus=int(code in hits)))
        g = pd.DataFrame([row for row in rows if row["scope"] == scope])
        ref = sharing.loc[(scope, *names)]
        assert (len(g), g.weight.sum(), g.hits.sum()) == (ref.blocks, ref.weight, ref.shared)
        np.testing.assert_allclose(np.average(g.overlap, weights=g.weight), ref.overlap)
        totals.append(dict(scope=scope, left=names[0], right=names[1], **ref.to_dict(),
                           unique_codes=len(codes), focus_blocks=g.focus.sum(),
                           without_J10=np.average(g.overlap - g.J10, weights=g.weight)))
    emit("industry_blocks", rows)
    emit("sharing", totals)


def offers():
    checks = read("q5_signal_checks").pivot(index="job_family", columns="scenario")
    rows = []
    for scenario in ["base", "no_industry", "S2"]:
        premium = checks.premium[scenario].dropna()
        base = checks.premium.base.loc[premium.index]
        rows.append(pd.DataFrame(dict(
            scenario=scenario, families=len(premium), premium=premium, firms=checks.firms[scenario],
            n=checks.n[scenario], rank=premium.rank(ascending=False, method="min"),
            base_rank=base.rank(ascending=False, method="min"),
        )).loc[FAMILIES].reset_index())
    emit("offers", pd.concat(rows))


def eligibility(rows, minima):
    # 同行先取交集，再按企业取最大资格。只保留联合频数。
    status = {}
    for k in minima:
        ok = rows.ref_n.ge(k)
        status[f"m{k}"] = (ok.astype(int) + (ok & rows.own.notna()).astype(int)).groupby(rows.company).max()
    names = list(status)[::-1]
    return pd.DataFrame(status).value_counts().reset_index(name="firms").sort_values(names, ascending=False)


def focus(d, m, c):
    all_rows = m[m.job_title.eq(c)]
    s = d[d.query_segment.eq("S2") & ~d.is_parttime].copy()
    s["log_pay"] = np.log(s.salary_mid_k)
    t = s[s.job_title.eq(c)].copy()
    same = all_rows.index.intersection(t.index)
    print(
        "丙 全段已归/S2/交集 记录",
        len(all_rows),
        len(t),
        len(same),
        "企业",
        all_rows.company.nunique(),
        t.company.nunique(),
        len(set(all_rows.company) & set(t.company)),
    )
    print("丙 并集 记录", len(all_rows.index.union(t.index)), "企业", len(set(all_rows.company) | set(t.company)))
    for name, sample in [("共同", t.loc[same]), ("仅画像", all_rows.drop(same)), ("仅S2", t.drop(same))]:
        print(name, sample.groupby(["query_segment", "job_family"], dropna=False).size().to_dict())
    firms = t.groupby("company_type").company.nunique().nlargest(2)
    print("丙 S2 主要行业企业数", firms.to_dict())
    assert set(firms.index.str.removeprefix("type_")) == set(structure.MAIN)
    top = t.company_type.isin(firms.index)
    print("主要行业与其余行业企业交集", len(set(t.loc[top, "company"]) & set(t.loc[~top, "company"])))
    degree, senior = t.edu_level.ge(BA), t.exp_level.ge(EXP)
    thresholds = t.assign(degree=degree, exp3=senior, both=degree & senior, part=np.where(top, "top", "other"))
    for key in ["company_type", "part"]:
        summary = thresholds.groupby(key).agg(
            n=("company", "size"), firms=("company", "nunique"), industries=("company_type", "nunique"),
            degree=("degree", "sum"), exp3=("exp3", "sum"), both=("both", "sum"), median=("salary_mid_k", "median"),
        )
        emit("thresholds_" + key, summary.reset_index())
    external.attach_reference(t, s, t[external.KEY].drop_duplicates(), "ref")
    t["own"] = inside.internal(s, inside.CELL, "job_title", "log_pay")
    minima = [1, 5, 10]
    emit("eligibility", eligibility(t, minima))
    paired = read("q5_internal_paired").query("segment == 'S2' and matched >= 10")
    support = read("q5_title_support").set_index(["title", "minimum"])
    rows = []
    for k in minima:
        r = t[t.ref_n.ge(k)]
        p = r[r.own.notna()]
        ranked = paired[paired.minimum.eq(k)].set_index("title")
        case = ranked.loc[c[:8]]
        outside = support.loc[(c[:8], k)]
        assert (outside.matched, case.matched) == (r.company.nunique(), p.company.nunique())
        np.testing.assert_allclose(
            [np.expm1(x.groupby("company")[field].mean().mean()) for x, field in
             [(r, "ref"), (p, "ref"), (p, "own")]], [outside.gap, case.external, case.gap],
        )
        rows.append(
            dict(
                minimum=k,
                eligible=r.company.nunique(),
                external_rows=len(r),
                paired=p.company.nunique(),
                paired_rows=len(p),
                firms=t.company.nunique(),
                outside_gap=outside.gap,
                external=case.external,
                internal=case.gap,
                codes=len(ranked),
                external_rank=ranked.external.rank(ascending=False, method="min").loc[c[:8]],
                internal_rank=ranked.gap.rank(ascending=False, method="min").loc[c[:8]],
            )
        )
    emit("support", rows)


def main():
    d = e.load_enriched()
    assert d.index.is_unique
    core = d[d.job_family.notna()]
    m = core[~core.is_parttime]
    codes = [identify(d, p) for p in ["63c630be", "df25af9b", "4453098d"]]
    print("清洗、已归族、已归族月薪", len(d), len(core), len(m))
    fields = seg.dimensions(m)
    pairs(m, *codes, fields)
    city = profiles(m, codes)
    neighbors = matched(m)
    terms(core)
    cities(d)
    offers()
    industry_cases(d, codes[-1])
    focus(d, m, codes[-1])
    emit("neighbor_checks", neighbors)
    pay_cells(m, fields[0], city)


if __name__ == "__main__":
    with threadpool_limits(1):
        main()
