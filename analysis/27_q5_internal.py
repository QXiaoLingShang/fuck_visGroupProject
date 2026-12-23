"""全编码企业内外报价比较。每个查询段独立计算，保留未归族编码。"""
from importlib import import_module

import numpy as np
import pandas as pd

from audit_lib import report
from enrich import load_enriched

checks = import_module("25_q5_title_checks")
CELL = checks.CELL + ["company"]
CASES = ["4453098d", "5ddcf5a1"]


def internal(d, cells, exclude, pay):
    """同层排除目标的所有记录。其余记录按行平均，不把重复的目标当成同事。"""
    all_rows = d.groupby(cells)[pay]
    own_rows = d.groupby(cells+[exclude])[pay]
    n = all_rows.transform("size") - own_rows.transform("size")
    other = all_rows.transform("sum") - own_rows.transform("sum")
    return d[pay] - other.div(n.where(n > 0))


def summarize(d, key, value):
    """行内对比，先在企业内平均。删除一家目标企业的区间固定原始参照。"""
    per = d.groupby([key, "company"])[value].mean().dropna()
    g = per.groupby(level=0)
    n, total = g.size(), g.sum()
    den = (n-1).where(n > 1)
    return pd.DataFrame(dict(matched=n, gap=np.expm1(g.mean()),
                             higher=per.gt(1e-12).groupby(level=0).mean(),
                             drop_lo=np.expm1((total-g.max())/den),
                             drop_hi=np.expm1((total-g.min())/den)))


def other_family(x):
    # 排除同族或同码记录，二者交集只扣一次。
    def stats(keys):
        g = x.groupby(keys).log_pay
        return g.transform("sum"), g.transform("size")

    amount, n = stats(CELL)
    for keys, sign in [(["job_family"], -1), (["job_title"], -1), (["job_family","job_title"], 1)]:
        value, count = stats(CELL + keys)
        amount = amount + sign*value
        n = n + sign*count
    return x.log_pay - amount/n.where(n > 0)


def resample(d, key, field, seed=20241227, draws=1000):
    """目标企业共同重抽。固定原有对照集与筛选资格，保留同一企业跨组关联。"""
    g = d.groupby(["company",key])[field].mean().dropna().unstack()
    observed = g.notna().to_numpy(dtype=float)
    values = g.fillna(0).to_numpy()
    rng = np.random.default_rng(seed)
    sims = []
    for start in range(0,draws,50):
        freq = rng.multinomial(len(g), np.full(len(g), 1/len(g)), size=min(50,draws-start))
        n = freq @ observed
        sims.append((freq @ values)/np.where(n > 0,n,np.nan))
    gaps = pd.DataFrame(np.expm1(np.vstack(sims)), columns=g.columns)
    return gaps


def direct_comparison(x, family):
    """匹配同企业同条件的两族，删同码配对。层内配对等权，企业内各层等权。"""
    pairs = x[x.job_family.eq("J44")].merge(x[x.job_family.eq(family)], on=CELL, suffixes=("_a","_b"))
    pairs = pairs[pairs.job_title_a.ne(pairs.job_title_b)]
    cells = (pairs.log_pay_a - pairs.log_pay_b).groupby([pairs[c] for c in CELL]).mean()
    return cells.groupby(level="company").mean()


def sensitivity(x):
    for fam in ["J03","J38"]:
        direct = direct_comparison(x, fam)
        rng = np.random.default_rng(20241230)
        draws = np.expm1(rng.choice(direct, (1000,len(direct))).mean(axis=1))
        print("直接比较J44 对",fam,"企业",len(direct),"差值",np.expm1(direct.mean()),
              "中位数",np.expm1(direct.median()),"重抽",np.quantile(draws,[.025,.975]).tolist(),
              "正差",direct.gt(1e-12).sum(),"持平",direct.abs().le(1e-12).sum())
    case = x[x.job_family.eq("J44")]
    fixed = case[case.different.notna()].groupby("company")[["inside","different"]].mean()
    print("固定跨族目标行",len(fixed),np.expm1(fixed.mean()).to_dict())
    for field in ["inside","different"]:
        by_firm = case.groupby("company")[field].mean().dropna()
        print(field,"J44 中位数",np.expm1(by_firm.median()),"正差",by_firm.gt(1e-12).sum(),
              "相等",by_firm.abs().le(1e-12).sum(),"负差",by_firm.lt(-1e-12).sum())
        ok = x[x[field].notna()].groupby("job_family").company.nunique()
        eligible = x[x.job_family.isin(ok[ok >= 30].index)]
        sims = resample(eligible,"job_family",field)
        ranks = sims.rank(axis=1,ascending=False,method="min").J44
        print("企业重抽",len(sims),field,"J44区间",sims.J44.quantile([.025,.975]).tolist(),
              "名次",ranks.quantile([.025,.5,.975]).tolist(),"第一比例",ranks.eq(1).mean(),
              "高于J03",sims.J44.gt(sims.J03).mean())
        for label, sub in [("去掉两个主要行业",case[~case.company_type.isin(["type_BLfSmG","type_CbBLwi"])]),
                           ("去掉两个代表编码目标",case[~case.job_title.str[:8].isin(CASES)])]:
            print(field,label,summarize(sub,"job_family",field).to_string())
        for col in ["city","company_type"]:
            reduced = [summarize(case[case[col].ne(v)],"job_family",field).gap.iloc[0]
                       for v in case.loc[case[field].notna(),col].unique()]
            print(field,"逐一去掉",col,len(reduced),min(reduced),max(reduced))


def family_check(d):
    x = d.dropna(subset=["job_family"]).copy()
    x["different"] = other_family(x)
    if x.query_segment.eq("S2").all():
        sensitivity(x)
    firms = x.groupby("job_family").company.nunique().rename("firms")
    rows = []
    for kind in ["inside", "different"]:
        v = firms.to_frame().join(summarize(x, "job_family", kind))
        v["matched"] = v.matched.fillna(0).astype(int)
        v["coverage"] = v.matched/v.firms
        rows.append(v.assign(reference=kind))
    return pd.concat(rows).reset_index()


def title_check(d):
    key = "job_title"
    n = d.groupby(key).company.nunique().rename("firms")
    t = d[d.inside.notna()].copy()
    # 仅预筛有内部对照的目标行。外部排除名单仍取该段完整的编码企业集合。
    owners = d.loc[d.job_title.isin(t.job_title), checks.KEY].drop_duplicates()
    checks.attach_reference(t, d, owners, "external")
    full = summarize(t, key, "inside").join(n)
    full["coverage"] = full.matched/full.firms
    for pay in ["salary_min_k", "salary_max_k"]:
        d["endpoint"] = np.log(d[pay])
        t[pay] = internal(d, CELL, key, "endpoint")
    rows = []
    for m in [1, 5, 10]:
        use = t[t.external_n.ge(m)]
        pair = summarize(use, key, "inside")
        if m == 5 and d.query_segment.eq("S2").all():
            valid = pair.index[pair.matched >= 10]
            fixed = use[use.job_title.isin(valid)]
            sims = resample(fixed,key,"inside")
            code = next(v for v in sims if v.startswith(CASES[0]))
            print("固定达标编码企业重抽",len(sims),len(valid),code[:8],
                  "内部区间",sims[code].quantile([.025,.975]).tolist(),
                  "内部名次",sims.rank(axis=1, ascending=False)[code].quantile([.025,.5,.975]).tolist())
            print("头部内部报价",pair.loc[valid].nlargest(3,"gap").rename(index=lambda v:v[:8]).to_string())
            print("匹配层实际企业数",fixed.company.nunique(),
                  "主案例主要行业目标企业数",fixed[fixed.job_title.eq(code) &
                  fixed.company_type.isin(["type_BLfSmG","type_CbBLwi"])].company.nunique())
        for field, name in [("external", "external"), ("salary_min_k", "low"), ("salary_max_k", "high")]:
            pair[name] = summarize(use, key, field).gap
        pair = pair.join(n)
        pair["coverage"] = pair.matched/pair.firms
        rows.append(pair.assign(minimum=m))
    return full.reset_index(), pd.concat(rows).reset_index()


def describe(a, b, seg):
    a = a.set_index("title")
    print(seg, "有内部参照的编码", len(a), "正差", a.gap.gt(1e-12).sum())
    for cutoff in [5, 10, 20, 30]:
        use = a[a.matched.ge(cutoff)]
        print("仅内部", cutoff, len(use), "中位数", use.gap.median(),
              "正差", use.gap.gt(1e-12).sum(), "案例降序", use.gap.rank(ascending=False).reindex(CASES).to_dict())
    for m, x in b.groupby("minimum"):
        print("外部下限", m, "配对编码", len(x))
        for cutoff in [3, 5, 10, 20, 30]:
            w = x[x.matched.ge(cutoff)].set_index("title")
            print("企业下限", cutoff, len(w), "正差", w.gap.gt(1e-12).sum(),
                  "内外中位数", w.gap.median(), w.external.median(),
                  "秩相关", w.gap.corr(w.external, method="spearman"),
                  "外正内非正", (w.external.gt(1e-12) & w.gap.le(1e-12)).sum())
            if seg == "S2":
                for field in ["external", "gap"]:
                    print(field, "案例降序", w[field].rank(ascending=False, method="min").reindex(CASES).to_dict())
    if seg == "S2":
        print(a.loc[CASES].to_string())
        print(b[b.title.isin(CASES)].to_string(index=False))


def main(df):
    monthly = df[df.query_segment.notna() & ~df.is_parttime].copy()
    names = monthly.job_title.drop_duplicates()
    short = names.str[:8]
    # 少量短码冲突。仅冲突者延长，实际对照始终用完整编码。
    short = short.mask(short.duplicated(keep=False), names.str[:16])
    if not short.is_unique:
        raise ValueError("展示短码冲突")
    label = dict(zip(names, short))
    print("月薪编码", len(names), "须延长短码", short.str.len().gt(8).sum())
    results = []
    for seg, x in monthly.groupby("query_segment"):
        d = x.copy()
        d["log_pay"] = np.log(d.salary_mid_k)
        d["inside"] = internal(d, CELL, "job_title", "log_pay")
        print(seg, "总行、企业、编码", len(d), d.company.nunique(), d.job_title.nunique(),
              "有内部参照行、企业", d.inside.notna().sum(), d.loc[d.inside.notna(),"company"].nunique())
        families = family_check(d)
        if seg == "S2":
            print(families[families.job_family.isin(["J03","J44","J38"])].to_string(index=False))
            for ref, block in families.groupby("reference"):
                ok = block[block.matched.ge(30)].set_index("job_family")
                print(ref, "至少30家", len(ok), "中位数", ok.gap.median(),
                      "J44降序", ok.gap.rank(ascending=False).get("J44"))
        a, b = title_check(d)
        for table in [a,b]:
            table["title"] = table.pop("job_title").map(label)
        describe(a, b, seg)
        results.append([t.assign(segment=seg) for t in [families,a,b]])
    print("至少一次内部对照的不同编码",pd.concat([r[1] for r in results]).title.nunique())
    for name, tables in zip(["family", "title", "paired"], zip(*results)):
        report("q5_internal_"+name, pd.concat(tables, ignore_index=True))


if __name__ == "__main__":
    main(load_enriched())
