"""核对报价端点、半千元聚集、样本门槛与分组统计，给系统导出核验数据。"""
from . import ROOT
import json
import numpy as np
import pandas as pd

from enrich import load_enriched
from city_lib import MIN_CITY_N


def on_grid(x):
    return np.abs(x - np.round(x)) < 1e-8


def profile(df):
    endpoints = on_grid(df.salary_min_k) & on_grid(df.salary_max_k)
    half = on_grid(df.salary_mid_k * 2)
    return dict(n=len(df), both=int(endpoints.sum()), half=int(half.sum()),
                whole=int(on_grid(df.salary_mid_k).sum()))


def main():
    (ROOT / "data/cache/logs").mkdir(parents=True, exist_ok=True)
    raw = load_enriched()
    d = raw.loc[raw.job_family.notna()]
    m = d.loc[~d.is_parttime]
    a = raw.loc[raw.batch.eq("A") & ~raw.batch_a_anomaly]
    cities = a.groupby("city").salary_mid_k.agg(["size","median"])
    eligible = cities.index[cities["size"] >= MIN_CITY_N]
    national = a[a.city.isin(eligible)]
    lines = []
    title = m[m.job_title.str.startswith("4453098d")]
    lines.append(f"4453098d 月薪 {len(title)} 条 本科及以上 {title.edu_level.ge(4).mean():.1%} 中位数 {title.salary_mid_k.median()} 千元")
    lines.append(title.groupby("job_family").size().to_string())
    for name, df in [("核心月薪", m), ("全国分型城市",national)]:
        info = profile(df)
        lines.append(f"{name} {info} 双整端点 {info['both']/len(df):.2%} 半千格 {info['half']/len(df):.2%}")
        lines.append(df.groupby(["salary_min_k","salary_max_k"]).size().nlargest(6).to_string())
    for k in ["job_family", "city", "company_type"]:
        med = m.groupby(k).salary_mid_k.median()
        lines.append(f"{k} 中位数半千格 {on_grid(2*med).sum()} / {len(med)} 不同值 {med.nunique()}")
        lines.append(med.value_counts().head(5).to_string())
    selected = m[m.salary_mid_k.eq(7.5)]
    lines.append(f"中点 7.5 千元 {len(selected):,} 条 · 端点分布")
    lines.append(selected.groupby(["salary_min_k","salary_max_k"]).size().sort_values(ascending=False).to_string())
    prices = m[m.salary_mid_k.le(30)].groupby(["salary_mid_k", "salary_span_k"]).size().rename("n").reset_index()
    prices.to_csv(ROOT/"data/cache/logs/quote_intervals.csv", index=False)
    levels = cities.loc[eligible,"median"]
    lines.append(f"全国分型 中位数半千格 {on_grid(levels*2).sum()} / {len(levels)} 不同值 {levels.nunique()}")
    lines.append(levels.value_counts().head().to_string())
    ind = pd.read_csv(ROOT/"data/processed/q5_industry_indicators.csv")
    for name, t in [("已分型",ind[ind.type!="样本不足"]),("未分型",ind[ind.type=="样本不足"]),("全部",ind)]:
        lines.append(f"{name} {len(t)} 行业 {t.n.sum():,} 条 份额 {t.n.sum()/ind.n.sum():.2%} "
                     f"溢价中位数 {t.premium.median():.2%} 极差端点 {t.premium.min():.2%} 至 {t.premium.max():.2%}")
    # 图中由已导出的中点和比值反解端点。逐条与清洗表比对。
    lo = d.salary_mid_k * 2 / (1 + d.salary_ratio)
    np.testing.assert_allclose(lo,d.salary_min_k)
    np.testing.assert_allclose(d.salary_mid_k * 2-lo,d.salary_max_k)
    data = {city: profile(g) for city,g in national.groupby("city")}
    # 少量稀疏格只用于按需展示，常规视图保持原有阈值。
    cells = {}
    for fam, group in [("*",m), *m.groupby("job_family")]:
        for (e,x),g in group.groupby(["edu_level","exp_level"]):
            if len(g)<30:
                cells[f"{fam},{e},{x}"]=[len(g), *g.salary_mid_k.quantile([.25,.5,.75]).tolist()]
    result = {"cities": data, "sparse": cells,
              "industryPremium": ind.set_index("company_type").premium.to_dict()}
    (ROOT/"app/data/quotes.js").write_text("window.JOBVIS_QUOTES="+json.dumps(result,separators=(",",":"))+";\n",encoding="utf8")
    log = ROOT/"data/cache/logs/quotes.log"
    log.parent.mkdir(parents=True, exist_ok=True)
    log.write_text("\n".join(lines)+"\n",encoding="utf8")
    print(log.read_text("utf8"))
