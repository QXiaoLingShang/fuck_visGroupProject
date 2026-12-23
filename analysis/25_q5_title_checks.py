"""第五问的反证检查。固定 S2，区分命名分散、跨企业复现与条件报价，不估计时间趋势。"""
import numpy as np
import pandas as pd
from scipy.stats import hypergeom

from audit_lib import OUT, report
from enrich import load_enriched

CELL = ["city", "company_type", "education", "experience"]
KEY = ["job_title", "company"]
CASES = ["J44", "J38", "J03"]


def missing_name(d, local, peers):
    """随机选一家企业和它的一个编码，另抽 peers 家无放回，计算没有同码的概率。"""
    fields = ["job_family"] + (["city"] if local else [])
    g = d.dropna(subset=["job_family"])[fields+KEY].drop_duplicates().copy()
    total = g.groupby(fields).company.transform("nunique")
    same = g.groupby(fields+["job_title"]).company.transform("size")
    use = total > peers
    z = g.loc[use].copy()
    z["absent"] = hypergeom.pmf(0, total[use]-1, same[use]-1, peers)
    # 先企业内等权，再在可用范围内企业等权。同城方案中多城企业在各城各计一次。
    rate = z.groupby(fields+["company"]).absent.mean().groupby(fields).mean()
    return rate.rename("absent").reset_index()


def dispersion(s):
    out = []
    for peers in (30, 100, 300):
        part = missing_name(s, False, peers)
        out.append(part.assign(peers=peers, scope="S2", cities=np.nan))
    for peers in (10, 30, 60):
        rates = missing_name(s[s.job_family.isin(CASES)], True, peers)
        common = rates.pivot(index="city", columns="job_family", values="absent").reindex(columns=CASES).dropna()
        if common.empty:
            raise ValueError("三族没有共同达标城市")
        print("同城另抽", peers, "家", common.round(4).to_string())
        part = common.mean().rename("absent").reset_index()
        out.append(part.assign(peers=peers, scope="common_city", cities=len(common)))
    checks = pd.concat(out, ignore_index=True)
    print(report("q5_name_overlap", checks).to_string(index=False))


def attach_reference(targets, reference, owners, tag):
    """同层基准按企业等权。排除在 S2 任何位置发布过目标编码的全部企业。"""
    per_firm = reference.groupby(CELL+["company"]).log_pay.mean().reset_index()
    totals = per_firm.groupby(CELL).log_pay.agg(["sum","size"])
    excluded = owners.merge(per_firm, on="company").groupby(["job_title"]+CELL).log_pay.agg(["sum","size"])
    total = targets.join(totals, on=CELL)[["sum","size"]].fillna(0)
    remove = targets.join(excluded, on=["job_title"]+CELL)[["sum","size"]].fillna(0)
    remaining = total - remove
    if remaining["size"].lt(0).any():
        raise ValueError("对照企业数为负")
    targets[tag+"_n"] = remaining["size"]
    targets[tag] = targets.log_pay - remaining["sum"]/remaining["size"].replace(0, np.nan)


def summary(d, field, minimum):
    use = d[d[field+"_n"].ge(minimum)]
    by_firm = use.groupby(KEY)[field].mean()
    g = by_firm.groupby(level=0)
    return pd.DataFrame(dict(matched=g.size(), gap=np.expm1(g.mean()),
                             higher=by_firm.gt(0).groupby(level=0).mean()))


def expected_categories(d, field, firms):
    """无放回抽取同样数量的企业。各类至少有一家入样的概率加总，容许企业多标签。"""
    total = d.groupby("job_title").company.nunique()
    counts = d.groupby(["job_title",field]).company.nunique().reset_index(name="count")
    counts = counts.join(total.rename("total"), on="job_title")
    if counts.total.lt(firms).any():
        raise ValueError("抽取企业数超过可用企业数")
    counts["prob"] = 1 - hypergeom.pmf(0, counts.total, counts["count"], firms)
    return counts.groupby("job_title").prob.sum()


def breadth(t, show):
    rows = []
    for firms in [10, 20, 30]:
        r = pd.DataFrame(dict(industries=expected_categories(t, "company_type", firms),
                              cities=expected_categories(t, "city", firms)))
        r.index = r.index.str[:8]
        for field in r.columns:
            print("等量抽取企业", firms, field, "编码数", len(r), "中位数", round(r[field].median(), 4),
                  "案例", r.loc[show,field].round(4).to_dict(),
                  "含自身不低于案例的编码数", {k: int(r[field].ge(r.at[k,field]).sum()) for k in show})
        rows.append(r.rename_axis("title").reset_index().assign(draw_firms=firms))
    report("q5_title_breadth", pd.concat(rows, ignore_index=True))


def check_titles(s):
    # 比较层不使用 H1 等级或 H3 归属，含未归族。只在同族对照实验中使用 H3。
    n = s.groupby("job_title").company.nunique()
    t = s.loc[s.job_title.isin(n[n >= 30].index)].copy()
    if not t.job_title.drop_duplicates().str[:8].is_unique:
        raise ValueError("展示短码发生冲突")
    owners = t[KEY].drop_duplicates()
    attach_reference(t, s, owners, "all")
    g = t.groupby("job_title")
    base = pd.DataFrame(dict(records=g.size(), firms=g.company.nunique(), cities=g.city.nunique(),
                             industries=g.company_type.nunique(), bachelor=g.bachelor.mean()))
    counts = t.groupby(["job_title","company_type"]).company.nunique().reset_index(name="firms")
    leading = counts.sort_values(["firms","company_type"], ascending=[False,True]).groupby("job_title").head(2)
    top = leading.groupby("job_title").company_type.agg(lambda x: "|".join(k.removeprefix("type_") for k in x))
    base["leading"] = top
    flag = t.join(leading.set_index(["job_title","company_type"]).firms, on=["job_title","company_type"])
    other = t[flag.firms.isna()]
    base["outside"] = other.groupby("job_title").company.nunique().reindex(base.index, fill_value=0)
    rows = []
    for minimum in [1, 5, 10]:
        part = base.join(summary(t, "all", minimum))
        part["matched"] = part.matched.fillna(0).astype(int)
        part["coverage"] = part.matched / part.firms
        part = part.join(summary(other, "all", minimum).add_prefix("outside_"))
        part["outside_matched"] = part.outside_matched.fillna(0).astype(int)
        rows.append(part.assign(minimum=minimum))
    results = pd.concat(rows).rename_axis("title").reset_index()
    results["title"] = results.title.str[:8]
    report("q5_title_support", results)
    cases = pd.read_csv(OUT/"q5_emerging_titles.csv", dtype={"title":str})
    show = cases.loc[cases.job_family.eq("J44"), "title"]
    print("S2 月薪至少 30 家企业的编码", len(base), "明示本科起按记录计算")
    print(results[results.title.isin(show)].to_string(index=False))
    for minimum in [1, 5, 10]:
        for floor in [20, 30, 50]:
            use = results[(results.minimum == minimum) & (results.matched >= floor)]
            print("同层参考企业下限", minimum, "匹配企业下限", floor, "编码数", len(use),
                  "正差", use.gap.gt(0).sum(), "报价差中位数", round(use.gap.median(),4),
                  "案例降序名次", use.set_index("title").gap.rank(method="min", ascending=False).reindex(show).to_dict())

    # 固定案例与目标行，改变参照。较窄层无法比较时留空。
    focus = t[t.job_title.str[:8].isin(show)].copy()
    if focus.job_title.nunique() != len(show):
        raise ValueError("案例未通过 S2 企业数筛选")
    # 用未经重新归族的记录检查案例在主要行业之外是否仍有相近要求。
    groups = focus.assign(outside=focus.index.isin(other.index), senior=focus.exp_level.ge(4))
    for code, sample in groups.groupby("job_title"):
        print(code[:8], "两组都出现的企业", sample.groupby("company").outside.nunique().gt(1).sum())
        print(sample.groupby("outside").agg(records=("company","size"), firms=("company","nunique"),
              cities=("city","nunique"), industries=("company_type","nunique"),
              bachelor=("bachelor","sum"), senior=("senior","sum"),
              median=("salary_mid_k","median")).to_string())
        print("S2 月薪归属", sample.job_family.fillna("未归族").value_counts().to_dict())
    breadth(t, show)
    attach_reference(focus, s[s.job_family.eq("J44")], owners[owners.job_title.isin(focus.job_title)], "family")
    rows = []
    for minimum in [1, 5, 10]:
        matched = focus[focus.family_n.ge(minimum)]
        assert matched.all_n.ge(minimum).all()
        pair = summary(matched, "all", minimum).join(summary(matched, "family", minimum).add_prefix("family_"))
        pair = base[["firms"]].loc[focus.job_title.unique()].join(pair)
        pair["coverage"] = pair.matched/pair.firms
        rows.append(pair.assign(minimum=minimum))
    paired = pd.concat(rows).rename_axis("title").reset_index()
    paired["title"] = paired.title.str[:8]
    print(report("q5_title_peers", paired).to_string(index=False))


def main():
    df = load_enriched()
    s = df[df.query_segment.eq("S2") & ~df.is_parttime].copy()
    s["log_pay"] = np.log(s.salary_mid_k)
    s["bachelor"] = s.edu_level.ge(4)
    print("S2 月薪", len(s), "已归族", s.job_family.notna().sum(), "城市", s.city.nunique(),
          "企业", s.company.nunique(), "编码", s.job_title.nunique(), flush=True)
    dispersion(s)
    check_titles(s)


if __name__ == "__main__":
    main()
