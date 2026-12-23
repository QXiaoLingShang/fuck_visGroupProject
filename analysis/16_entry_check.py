"""检验早期经验信号：分离短期计酬，并将行业与职位族连回同一批记录。"""
import json
from pathlib import Path

import numpy as np
import pandas as pd

from enrich import PROCESSED_DIR, ROOT, load_enriched


def main():
    out = Path(PROCESSED_DIR)
    df = load_enriched()
    core = df.loc[df.job_family.notna()].copy()
    # 与步骤 13 的应届友好度定义一致。不限要求不据此判为面向新人。
    early = core.exp_level.isin([1, 2])
    regular = ~core.is_parttime
    masks = {
        "all": core.index.notna(), "regular": regular, "early": early,
        "early_regular": early & regular,
        "campus_regular": core.exp_level.eq(1) & regular,
        "junior_regular": core.exp_level.eq(2) & regular,
        "experienced": core.exp_level.ge(4) & regular,
    }
    groups = core.groupby("job_family").size()
    frames = []
    for name, mask in masks.items():
        g = core.loc[mask].groupby("job_family")
        salary = g.salary_mid_k
        frame = pd.DataFrame({
            "n": g.size(), "companies": g.company.nunique(),
            "p25": salary.quantile(.25), "median": salary.median(),
            "p75": salary.quantile(.75),
        }).reindex(groups.index)
        for col in ("n", "companies"):
            frame[col] = frame[col].fillna(0).astype(int)
        frame["share_all"] = frame.n / groups
        frame["group"] = name
        frames.append(frame.reset_index())
    table = pd.concat(frames, ignore_index=True).round(6)
    table.to_csv(out / "q2_entry_check.csv", index=False, encoding="utf-8-sig")
    cross = pd.crosstab(core.job_family, core.company_type)
    assert cross.sum(axis=1).equals(groups)
    cross.to_csv(out / "q5_family_industry.csv", encoding="utf-8-sig")
    scores = pd.read_csv(out / "q5_family_score.csv", index_col=0).sort_index()
    pivot = table.pivot(index="job_family", columns="group", values="n")
    assert np.allclose(pivot.early / groups, scores.fresh_share, atol=.000051)
    assert (pivot.campus_regular + pivot.junior_regular == pivot.early_regular).all()
    assert pivot.regular.sum() == len(core.loc[regular])
    print(table[table.job_family.isin(["J03", "J38", "J44"])].to_string(index=False))
    for fam in ["J44", "J38", "J03"]:
        r = pivot.loc[fam]
        print(fam, "早期经验中短期计酬", r.early - r.early_regular,
              f"{1 - r.early_regular/r.early:.1%}", "剔除短期计酬后早期经验占比",
              f"{r.early_regular/r.regular:.1%}", "主要行业", cross.loc[fam].nlargest(4).to_dict())
    print("早期经验占比，剔除短期计酬前后名次")
    ranks = pd.DataFrame({"before": pivot.early / groups, "after": pivot.early_regular / pivot.regular})
    print(ranks.rank(ascending=False, method="min").loc[["J44", "J38", "J03"]])
    print("早期经验基准", f"{pivot.early.sum()/groups.sum():.1%}",
          "剔除短期计酬", f"{pivot.early_regular.sum()/pivot.regular.sum():.1%}")
    # 单分量敏感性检验。反推基准综合得分中的其余四项，保留其原样本与权重。
    indicators = pd.read_csv(out / "q5_family_indicators.csv", index_col=0).sort_index()
    values = pd.DataFrame({
        "premium": indicators.resid_mean, "degree": indicators.bachelor_share,
        "entry": indicators.fresh_share, "location": indicators.tier1_lq,
        "companies": np.log(indicators.n_company),
    })
    z = (values - values.mean()) / values.std()
    def rank(frame):
        emerging = frame[["premium", "degree", "entry", "location"]].mean(axis=1)
        urgent = frame[["premium", "companies"]].mean(axis=1)
        return (emerging + urgent).rank(ascending=False, method="min").astype(int)

    assert rank(z).eq(scores["rank"]).all()
    revised = (ranks.after - ranks.after.mean()) / ranks.after.std()
    sensitivity = ranks.copy()
    sensitivity["rank_before"] = scores["rank"]
    sensitivity["rank_after"] = rank(z.assign(entry=revised))
    sensitivity["z_after"] = revised
    print("仅替换早期经验分量后的综合排名")
    print(sensitivity.sort_values("rank_before").head(10).to_string())
    sensitivity.to_csv(out / "q5_entry_sensitivity.csv", encoding="utf-8-sig")
    # 避免对前端已四舍五入的分布再做距离运算。自定义权重使用原始分量。
    pairs = pd.read_csv(out / "q1_family_distance.csv")
    distance = {a+b: list(v) for a, b, *v in pairs.itertuples(index=False, name=None)}
    result = {"entry": {}, "industry": {}, "distance": distance,
              "sensitivity": json.loads(sensitivity.to_json(orient="index")),
              "z": dict(zip(z.index, z.values.tolist()))}
    for fam, rows in table.groupby("job_family"):
        result["entry"][fam] = json.loads(rows.set_index("group").to_json(orient="index"))
        result["industry"][fam] = {i.removeprefix("type_"): int(n)
                                   for i, n in cross.loc[fam].items() if n}
    dest = Path(ROOT) / "app/data/entry.js"
    dest.parent.mkdir(exist_ok=True, parents=True)
    dest.write_text("window.JOBVIS_CHECK = " + json.dumps(result, separators=(",", ":"),
                    allow_nan=False) + ";\n", encoding="utf-8", newline="\n")


if __name__ == "__main__":
    main()
