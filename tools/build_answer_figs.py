"""为答卷绘制可印刷的配图。沿用分析表和职位差异日志，按相同样本核对城市分布。"""
from pathlib import Path
import re
import sys

import numpy as np
import pandas as pd
from matplotlib.ticker import PercentFormatter

root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root / "analysis"))
from common import apply_style, PALETTE, INK_2

from enrich import load_enriched

plt = apply_style()
plt.rcParams.update({"font.size": 12, "xtick.labelsize": 11, "ytick.labelsize": 11,
                     "axes.labelsize": 12, "legend.fontsize": 11})
dest = root / "reports/final/figs"
dest.mkdir(parents=True, exist_ok=True)
blue, orange, green = PALETTE[:3]


def read(name):
    return pd.read_csv(root / "data/processed" / (name + ".csv"))


def pair(ratio=(1, 1), height=4.35):
    fig, axes = plt.subplots(1, 2, figsize=(10, height), constrained_layout=True,
                             gridspec_kw={"width_ratios": ratio, "wspace": .09})
    for ax in axes:
        ax.tick_params(length=0)
        ax.spines[:].set_visible(False)
    return fig, *axes


def save(fig, i):
    fig.savefig(dest / f"q{i}.png", dpi=235, facecolor="white", pad_inches=.04)
    plt.close(fig)


def bars(ax, labels, values, xlabel, limit, color, fmt):
    y = np.arange(len(labels))
    rects = ax.barh(y, values, height=.55, color=color)
    ax.bar_label(rects, fmt=fmt, padding=4, fontsize=11)
    ax.set_yticks(y, labels)
    ax.set_xlim(0, limit)
    ax.set_xlabel(xlabel)
    ax.invert_yaxis()
    ax.grid(axis="y", visible=False)


logs = root / "data/cache/logs"
log = (logs / "09_q1_job_distance.log").read_text(encoding="utf8")
titles = read("q1_title_features")
titles.index = titles.job_title.str[:8]
assert titles.index.is_unique
codes = ["63c630be", "df25af9b", "4453098d"]
cases = titles.loc[codes]
first, second, third = codes
df = load_enriched()
monthly = df[df.job_family.notna() & ~df.is_parttime]
audit = []
for code, row in cases.iterrows():
    counts = monthly.loc[monthly.job_title == row.job_title, "city"].value_counts()
    assert counts.sum() == row.n
    audit.append(f"{code} {row.n} 条，首位城市 {counts.index[0]} {counts.iloc[0]} 条，占 {counts.iloc[0]/row.n:.1%}")

# 另取“月薪中位数相等”作为好理解的参照条件，区别于原案例按薪酬分布距离筛选。
# 使用还原的记录数计算比例，以免四位小数的舍入影响同值排序。
def pair_gaps(minimum):
    t = titles[titles.n >= minimum]
    i, j = np.triu_indices(len(t), 1)
    sal = t.salary_median.to_numpy()
    group = t.job_family.to_numpy()
    mask = (sal[i] == sal[j]) & (group[i] == group[j])
    shares = (t.n * t.bachelor_share).round() / t.n
    gaps = np.abs(shares.to_numpy()[i[mask]] - shares.to_numpy()[j[mask]]) * 100
    ref = abs(shares[first] - shares[second]) * 100
    audit.append(f"至少 {minimum} 条，共 {len(t)} 种。主组相同且月薪中位数相等 {len(gaps)} 对，"
                 f"本科及以上占比差中位数 {np.median(gaps):.1f} 个百分点，甲乙 {ref:.1f}，"
                 f"达到甲乙差距 {sum(gaps >= ref)} 对，严格超过 {sum(gaps > ref)} 对。")
    return gaps, ref


pair_gaps(30)
gaps, ref = pair_gaps(100)
fig, a, b = pair((1, 1.1), 2.4)
line, = [line for line in log.splitlines() if f"{first} vs {second}" in line]
assert log.split("案例 同族·薪酬相同·学历差异大:")[1].strip().startswith(line.strip())
scores = dict(re.findall(r"(综合|薪酬|经验|学历|行业)\s*([0-9.]+)", line))
dims = ["薪酬", "经验", "学历", "行业", "综合"]
bars(a, dims, [float(scores[k]) for k in dims], "甲与乙的差异度", 1, [blue]*4 + [INK_2], "%.3f")
ys = np.arange(1, len(gaps)+1)
b.plot(np.sort(gaps), ys, "o", color=blue, ms=3.8)
b.scatter(ref, sum(gaps <= ref), color=orange, s=60, zorder=3)
b.set(xlim=(-1, 63), ylim=(0, len(gaps)*1.14), xlabel="本科及以上占比差（百分点）", ylabel="职位对序号（差距从小到大）")
save(fig, 1)

labels = ["甲", "乙", "丙", "中位数"]
med = titles[["salary_median", "bachelor_share", "senior_share", "n_city"]].median()
audit.append("每种职位等权，各列中位数 " + str(med.round(4).to_dict()))
audit.append(f"月薪中位数四分位点（千元） {titles.salary_median.quantile([.25,.75]).tolist()}")
breadth = read("q5_title_breadth").query("draw_firms == 30").set_index("title").industries
audit.append(f"同段抽取 30 家企业的预期行业数，丙 {breadth.at[third]:.2f}，{len(breadth)} 种职位的中位数 {breadth.median():.2f}")
for code in codes:
    salary = cases.loc[code, "salary_median"]
    count = sum(titles.salary_median >= salary)
    audit.append(f"{code} 月薪中位数 ≥ {salary:g} 千元的职位有 {count}/{len(titles)}，占 {count/len(titles):.1%}")
top = df.loc[df.job_family == cases.loc[third, "job_family"], "job_title"].value_counts()
assert top.index[0] == cases.loc[third, "job_title"]
audit.append(f"丙所在组含短期计酬 {top.sum()} 条，丙 {top.iloc[0]} 条，占 {top.iloc[0]/top.sum():.1%}")
p = pd.concat([cases[med.index], med.to_frame().T], ignore_index=True)
fig, a, b = pair((.9, 1.15), 2.8)
bars(a, labels, p.salary_median, "月薪中位数（千元）", 28, [blue]*3+[INK_2], "%g")
for k, (field, name) in enumerate([("bachelor_share","本科及以上"), ("senior_share","三年及以上经验")]):
    rects = b.barh(np.arange(4)+(k-.5)*.34, p[field]*100, height=.29, color=PALETTE[k], label=name)
    b.bar_label(rects, fmt="%.1f%%", padding=4, fontsize=10)
b.set_yticks(range(4), labels)
b.invert_yaxis()
b.set_xlim(0, 118)
b.set_xticks(range(0,101,25))
b.grid(axis="y",visible=False)
b.legend(loc="lower center", bbox_to_anchor=(.5, .96), ncol=2)
save(fig, 2)

fig, a, b = pair(height=2.36)
pay = read("q3_pay_pattern_summary").sort_values("占比(%)", ascending=False)
bars(a, pay["薪酬模式"], pay["占比(%)"], "全部有效记录中的占比", 65, blue, "%.1f%%")
a.xaxis.set_major_formatter(PercentFormatter(100))
ind = read("q3_premium_industry").nlargest(5, "记录数")
y = np.arange(len(ind))
b.hlines(y, ind["下限(%)"], ind["上限(%)"], color=blue, lw=3)
b.scatter(ind["溢价(%)"], y, color=blue, s=48)
b.set_yticks(y, ind["行业"])
b.set_ylim(4.6, -.6)
b.axvline(0, color=INK_2, linestyle=":")
b.grid(axis="y", visible=False)
b.set_xlabel("核心城市的行业报价差（%）")
save(fig, 3)

cities = read("q4_city_profile")
types = read("q4_nation_types")
fig, a, b = pair((1.15, 1), 2.55)
for i, kind in enumerate(types["类型"]):
    d = cities[cities.region_type == kind]
    a.scatter(100*d.bachelor_share, d.salary_gmean, color=PALETTE[i], s=16, alpha=.8)
a.set_ylabel("月薪几何均值（千元）")
a.set_xlabel("本科及以上占比（%）")
bars(b, types["类型"], types["城市数"], "城市数", 190, PALETTE[:4], "%d")
save(fig, 4)

fig, a, b = pair((1.18, 1), 2.75)
ind = read("q5_industry_indicators")
valid = ind[ind.type != "样本不足"]
a.scatter(valid.bachelor_share*100, valid.premium*100, s=24, color=blue, alpha=.78)
a.axhline(0, color=INK_2, lw=.9)
a.set_xlabel("行业本科及以上占比（%）")
a.set_ylabel("调整后行业报价差（%）")
signals = read("q5_signals").set_index("job_family")
assert signals.premium.idxmax() == cases.loc[third, "job_family"]
for j, fam in enumerate(["J44","J38"]):
    vals = signals.loc[fam, ["premium", "no_industry"]].to_numpy(dtype=float)*100
    b.plot([0,1], vals, color=PALETTE[j], lw=2, marker="o", ms=7)
    for k, val in enumerate(vals):
        b.text(k + (.05 if k else -.05), val, (fam+"  " if not k else "")+f"{val:.1f}%",
               ha="left" if k else "right", va="center", color=PALETTE[j])
b.set_xticks([0,1], ["控制行业", "不控制行业"])
b.set(xlim=(-.80,1.48), ylim=(16,57), ylabel="职位组报价差（%）")
b.grid(axis="x", visible=False)
save(fig, 5)
(logs / "answer_profiles.log").write_text("\n".join(audit) + "\n", encoding="utf8")
