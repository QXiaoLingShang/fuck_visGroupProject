# -*- coding: utf-8 -*-
"""为可视分析系统导出数据：把结果表与少量按需补算的分布汇成一个 app/data/data.js。

对应文档：—（系统的数据层，不产出图表）
数据口径：结果表沿用各自脚本的口径；本脚本补算的分布全部在核心城市口径下（剔除兼职类），
          与 09_q1_job_distance.py 的差异度口径一致，并核对两者算出的差异度相同。
需先运行 00~14。系统直接读取 data.js，不要手工编辑它。
"""
import sys, os, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from enrich import *  # noqa

APP_DATA = os.path.join(ROOT, "app", "data")
os.makedirs(APP_DATA, exist_ok=True)


def csv(name, **kw):
    return pd.read_csv(os.path.join(PROCESSED_DIR, name), **kw)


def r(x, nd=4):
    """把数值整理成适合写入 JSON 的形式（NaN -> None，按位数取整）。"""
    if x is None or (isinstance(x, float) and np.isnan(x)):
        return None
    if isinstance(x, (np.floating, float)):
        return round(float(x), nd)
    if isinstance(x, (np.integer,)):
        return int(x)
    if isinstance(x, (np.bool_,)):
        return bool(x)
    return x


def recs(d, nd=4):
    return [{k: r(v, nd) for k, v in row.items()} for row in d.to_dict("records")]


def short(ind):
    return str(ind).replace("type_", "")


df = load_enriched()
N_SAL_BIN, N_IND = 10, 30                       # 与 09_q1_job_distance.py 相同
d = df[df.job_family.notna() & ~df.is_parttime].reset_index(drop=True)
fams = sorted(d.job_family.unique())
F = len(fams)
fid = pd.Categorical(d.job_family, categories=fams).codes.astype(int)
CORE = sorted(d.city.unique(), key=lambda c: (c not in TIER1_CITIES, c))

# ---------------------------------------------------------------- 1. 职位族在各维度上的要求分布
logs = np.log(d.salary_mid_k.values)
edges = np.unique(np.quantile(logs, np.linspace(0, 1, N_SAL_BIN + 1))[1:-1])
top_ind = list(d.company_type.value_counts().index[:N_IND])
ind_cats = sorted(set(top_ind)) + ["其他"]
codes = {
    "sal": np.searchsorted(edges, logs, side="right"),
    "exp": d.exp_level.values.astype(int),
    "edu": d.edu_level.values.astype(int),
    "ind": pd.Categorical(d.company_type.where(d.company_type.isin(top_ind), "其他"), categories=ind_cats).codes.astype(int),
    "city": pd.Categorical(d.city, categories=CORE).codes.astype(int),
}
dist = {}
for k, c in codes.items():
    m = np.zeros((F, int(c.max()) + 1))
    np.add.at(m, (fid, c), 1)
    dist[k] = m / m.sum(1, keepdims=True)

# 核对：由导出的分布重算的差异度与 q1_family_distance.csv 一致
pairs = csv("q1_family_distance.csv")
ix = {f: i for i, f in enumerate(fams)}
a, b = pairs.family_a.map(ix).values, pairs.family_b.map(ix).values
for k, col in (("sal", "d_salary"), ("exp", "d_experience"), ("edu", "d_education"), ("ind", "d_industry"), ("city", "d_region")):
    tv = 0.5 * np.abs(dist[k][a] - dist[k][b]).sum(1)
    assert np.abs(tv - pairs[col].values).max() < 1e-4, (k, np.abs(tv - pairs[col].values).max())
print("差异度核对通过：由导出的分布重算与 q1_family_distance.csv 一致")

# 全体记录在各维度上的分布（画像图中的对照基准）
overall = {k: (np.bincount(c, minlength=dist[k].shape[1]) / len(d)) for k, c in codes.items()}

# ---------------------------------------------------------------- 1b. 画像口径的门槛分布与月薪直方图
# 画像描述职位结构，保留兼职类记录（差异度口径则剔除），因此与各结果表里的占比、分位数一致
HB = np.logspace(0, 2, 29)                      # 月薪直方图：对数等距 28 档，1~100 千元/月


def portrait(g):
    """一组记录的门槛塔（学历、经验各 7 级的占比）与月薪直方图。"""
    n = len(g)
    e = np.bincount(g.edu_level.values.astype(int), minlength=7) / n
    x = np.bincount(g.exp_level.values.astype(int), minlength=7) / n
    hb = np.clip(np.searchsorted(HB, g.salary_mid_k.values, side="right") - 1, 0, 27)
    return {"edu": [r(v) for v in e], "exp": [r(v) for v in x]}, [r(v) for v in np.bincount(hb, minlength=28) / n]


fp = df[df.job_family.notna()]                                  # 职位族画像口径
bc = df[df.batch.isin(["B", "C"]) & df.city.isin(CORE)]          # 核心城市、行业画像口径
na = df[df.batch.eq("A") & ~df.batch_a_anomaly]                 # 全国可比口径
fam_portrait = {f: portrait(g) for f, g in fp.groupby("job_family")}
city_portrait = {c: portrait(g) for c, g in bc.groupby("city")}
nat_portrait = {c: portrait(g)[0] for c, g in na.groupby("city")}
ind_portrait = {short(k): portrait(g)[0] for k, g in bc.groupby("company_type")}
overall_tower, hist_all = portrait(fp)

# ---------------------------------------------------------------- 2. 职位族主表
prof = family_profile()
types = csv("q2_family_types.csv").set_index("job_family")
prem = csv("q3_premium_family.csv").set_index("职位族")
gap = csv("q3_family_tier_gap.csv").set_index("职位族")
score = csv("q5_family_score.csv").set_index("job_family")
pat = csv("q3_pay_pattern_by_group.csv")
PATTERNS = ["常规区间型", "宽带浮动型", "固定窄带型", "多薪激励型", "日结时薪型"]
pat_fam = pat[pat["维度"] == "职位族"].set_index("分组")
lq = csv("q4_core_family_lq.csv", index_col=0)
SCORE_PARTS = ["薪酬溢价", "本科及以上占比", "应届友好度", "一线集中度", "招聘企业数"]

families = []
for i, f in enumerate(fams):
    p, t = prof.loc[f], types.loc[f]
    label = p["family_label"]
    assert abs(sum(fam_portrait[f][0]["edu"][4:]) - p["bachelor_share"]) < 2e-3, f     # 门槛塔与画像表一致
    families.append({
        "id": f, "label": label, "desc": label.split(" ", 1)[1], "type": t["type"],
        "n": int(p["n"]), "n_title": int(p["n_title"]), "n_company": int(p["n_company"]),
        "sal": [r(p["salary_p25"], 2), r(p["salary_median"], 2), r(p["salary_p75"], 2)],
        "bachelor": r(p["bachelor_share"]), "edu_any": r(p["edu_any_share"]), "exp_any": r(p["exp_any_share"]),
        "senior": r(p["senior_share"]), "fresh": r(p["fresh_share"]), "bonus": r(p["bonus_share"]),
        "parttime": r(p["parttime_share"]),
        "top_ind": short(p["top_industry"]), "top_ind_share": r(p["top_industry_share"]),
        "tier1_lq": r(t["tier1_lq"], 3), "ind_entropy": r(t["industry_entropy"], 3),
        "premium": [r(prem.loc[f, "溢价(%)"], 1), r(prem.loc[f, "下限(%)"], 1), r(prem.loc[f, "上限(%)"], 1)],
        "tier_gap": [r(gap.loc[f, "控制后差距(%)"], 1), r(gap.loc[f, "下限(%)"], 1), r(gap.loc[f, "上限(%)"], 1),
                     r(gap.loc[f, "一线型中位数(千元)"], 2), r(gap.loc[f, "新一线型中位数(千元)"], 2)],
        "pattern": [r(pat_fam.loc[f, k], 2) for k in PATTERNS],
        "score": {"z": [r(score.loc[f, k], 3) for k in SCORE_PARTS], "rank": int(score.loc[f, "rank"]),
                  "top10": r(score.loc[f, "top10_freq"], 3), "rank_naive": int(score.loc[f, "rank_naive"]),
                  "raw": [r(score.loc[f, "premium"]), r(score.loc[f, "bachelor_share"]), r(score.loc[f, "fresh_share"]),
                          r(score.loc[f, "tier1_lq"], 3), int(score.loc[f, "n_company"])]},
        "dist": {k: [r(v) for v in dist[k][i]] for k in dist},
        "tower": fam_portrait[f][0], "hist": fam_portrait[f][1],
        "lq": [r(lq.loc[c, f], 3) if f in lq.columns else None for c in CORE],
    })

# ---------------------------------------------------------------- 3. 高频职位（职位族内下钻）
tt = csv("q1_title_features.csv")
titles = [{"id": x.job_title[:8], "fam": x.job_family, "n": int(x.n), "sal": [r(x.salary_p25, 2), r(x.salary_median, 2), r(x.salary_p75, 2)],
           "edu": x.edu_mode, "exp": x.exp_mode, "bachelor": r(x.bachelor_share), "top_ind": short(x.top_industry),
           "top_ind_share": r(x.top_industry_share), "tier1": r(x.tier1_share)} for x in tt.itertuples()]

# ---------------------------------------------------------------- 4. 薪酬：模型结果与“同条件薪酬”查询表
ev = csv("q3_explained_variance.csv", index_col=0)
coef = csv("q3_premium_coefs.csv")
core_coef = coef[coef["模型"] == "核心城市口径"]
ladder = {v: [{"level": x["水平"], "p": r(x["溢价(%)"], 1), "lo": r(x["下限(%)"], 1), "hi": r(x["上限(%)"], 1)}
              for _, x in core_coef[core_coef["变量"] == v].iterrows()] for v in ("学历", "经验")}
city_coef = coef[coef["变量"] == "城市组"]
ladder["城市组"] = [{"level": x["水平"], "model": x["模型"], "p": r(x["溢价(%)"], 1), "lo": r(x["下限(%)"], 1), "hi": r(x["上限(%)"], 1)}
                 for _, x in city_coef.iterrows()]
ind_prem = csv("q3_premium_industry.csv")
inter = csv("q3_interaction_returns.csv")
pat_sum = csv("q3_pay_pattern_summary.csv").set_index("薪酬模式").loc[PATTERNS].reset_index()

# 查询表：城市组 × 学历 × 经验 × 职位族（含“全部”）下的记录数与月薪分位数；少于 30 条的格子不导出
cube = []
d["cg"] = d.city_group.map({"一线型": 0, "新一线型": 1})
for by, famcol in ((["cg", "edu_level", "exp_level"], False), (["cg", "edu_level", "exp_level", "job_family"], True)):
    for cg_all in (False, True):
        keys = by[1:] if cg_all else by
        g = d.groupby(keys)["salary_mid_k"]
        q = pd.DataFrame({"n": g.size(), "p25": g.quantile(.25), "p50": g.median(), "p75": g.quantile(.75)}).reset_index()
        q = q[q["n"] >= 30]
        for x in q.itertuples():
            cube.append([-1 if cg_all else int(x.cg), int(x.edu_level), int(x.exp_level),
                         ix[x.job_family] if famcol else -1, int(x.n), r(x.p25, 2), r(x.p50, 2), r(x.p75, 2)])
print("同条件薪酬查询表格子数:", len(cube))

# ---------------------------------------------------------------- 5. 城市
cp = csv("q4_city_profile.csv")
nat = cp[cp["caliber"].str.startswith("全国")]
core = cp[cp["caliber"].str.startswith("核心")].set_index("city")
NAT_COLS = ["city", "n", "salary_median", "salary_gmean", "bachelor_share", "edu_any_share", "exp_any_share",
            "exp3plus_share", "bonus_share", "n_company", "city_group", "pref_industry", "region_type", "type_stability", "note"]
nation = recs(nat[NAT_COLS].rename(columns={"region_type": "type"}))
for rec in nation:
    rec["tower"] = nat_portrait.get(rec["city"])
sim = csv("q4_core_similarity.csv")
S = np.eye(len(CORE)) * np.nan
detail = {}
cix = {c: i for i, c in enumerate(CORE)}
for x in sim.itertuples():
    i, j = cix[x.city_a], cix[x.city_b]
    S[i, j] = S[j, i] = x.similarity
    detail[f"{min(i, j)}-{max(i, j)}"] = [r(x.ci_low, 3), r(x.ci_high, 3), r(x.d_family, 3), r(x.d_industry, 3), r(x.d_structure, 3)]
core_cities = []
for c in CORE:
    x = core.loc[c]
    core_cities.append({"city": c, "group": x["city_group"], "crawl": x["crawl_group"], "n": int(x["n"]),
                        "sal": [r(x["salary_p25"], 2), r(x["salary_median"], 2), r(x["salary_p75"], 2)],
                        "bachelor": r(x["bachelor_share"]), "edu_any": r(x["edu_any_share"]), "exp_any": r(x["exp_any_share"]),
                        "exp3plus": r(x["exp3plus_share"]), "bonus": r(x["bonus_share"]), "n_company": int(x["n_company"]),
                        "pref_family": x["pref_family"], "pref_industry": x["pref_industry"],
                        "nearest": x["nearest_city"], "nearest_stability": r(x["nearest_stability"], 3),
                        "tower": city_portrait[c][0], "hist": city_portrait[c][1]})
    assert abs(sum(city_portrait[c][0]["edu"][4:]) - x["bachelor_share"]) < 2e-3, c
nat_types = recs(csv("q4_nation_types.csv"))
segs = recs(csv("q4_core_segments.csv"))

# ---------------------------------------------------------------- 6. 行业
ind = csv("q5_industry_indicators.csv")
industries = [{"id": short(x.company_type), "n": int(x.n), "n_company": int(x.n_company), "share": r(x.share),
               "premium": r(x.premium), "bachelor": r(x.bachelor_share), "senior": r(x.senior_share),
               "edu_any": r(x.edu_any_share), "fresh": r(x.fresh_share), "tier1_lq": r(x.tier1_lq, 3),
               "bonus": r(x.bonus_share), "sal": r(x.salary_median, 2), "type": r(x.type),
               "tower": ind_portrait.get(short(x.company_type))} for x in ind.itertuples()]
ind_types = recs(csv("q5_industry_types.csv"))

# ---------------------------------------------------------------- 7. 采集块内的职位族色带（假设 H3 的证据）
# 每个核心城市在批次 B、C 各有一个采集块；沿原始行序把连续的同族记录记为一段，导出 [行数, 职位族序号]（-1 为未归族）
ribbons = []
code = bc.job_family.map(ix).fillna(-1).astype(int).values
key = (bc.city + bc.batch).values
cut = np.flatnonzero((key[1:] != key[:-1]) | (code[1:] != code[:-1])) + 1
st = np.r_[0, cut]
ln = np.diff(np.r_[st, len(bc)])
segv = bc.query_segment.values
grpv = bc.collect_group.values
cur = None
for s0, l0 in zip(st, ln):
    if cur is None or cur["key"] != key[s0]:
        cur = {"key": key[s0], "city": key[s0][:-1], "batch": key[s0][-1], "seg": segv[s0], "group": grpv[s0], "n": 0, "runs": []}
        ribbons.append(cur)
    cur["n"] += int(l0)
    cur["runs"] += [int(l0), int(code[s0])]
assert len(ribbons) == 28 and len({b["key"] for b in ribbons}) == 28, len(ribbons)
for b in ribbons:
    del b["key"]
print("采集块 28 个；色带段数", sum(len(b["runs"]) // 2 for b in ribbons))

# ---------------------------------------------------------------- 8. 数据概况与采集结构
blocks = csv("structure_city_blocks.csv")
sem = csv("codes_semantics.csv")
rules = load_flagged()[list(FLAG_COLUMNS)].sum().astype(int)
raw_n = len(load_flagged())
scopes = {
    "nation": int((df.batch.eq("A") & ~df.batch_a_anomaly).sum()),
    "core": int((df.batch.isin(["B", "C"]) & df.job_family.notna()).sum()),
    "all": int(len(df)),
}
batch_tab = csv("structure_batch_summary.csv")
out = {
    "meta": {"n_raw": raw_n, "n_clean": len(df), "n_city": int(df.city.nunique()), "n_industry": int(df.company_type.nunique()),
             "n_company": int(df.company.nunique()), "n_title": int(df.job_title.nunique()), "n_family": F,
             "n_distance": len(d), "scopes": scopes, "bachelor_all": r((d.edu_level >= 4).mean()),
             "sal_median_all": r(df.salary_mid_k.median(), 2), "sal_median_core": r(d.salary_mid_k.median(), 2)},
    "levels": {"edu": EDU_LEVEL_NAME, "exp": EXP_LEVEL_NAME},
    "codes": recs(sem[["code", "kind", "label", "level", "n", "share", "salary_median", "salary_p25", "salary_p75"]]),
    "rules": [{"name": FLAG_COLUMNS[k], "n": int(v)} for k, v in rules.items()],
    "blocks": [[x.batch, x.city, int(x.start), int(x.rows)] for x in blocks.itertuples()],
    "batches": [{"batch": x["批次"], "rows": int(x["行数"]), "cities": int(x["城市数"])} for _, x in batch_tab.iterrows()],
    "segments": segs,
    "tier1": TIER1_CITIES, "core": CORE,
    "dims": {"sal_edges": [r(v, 2) for v in np.exp(edges)], "ind": [short(x) for x in ind_cats], "hist_edges": [r(v, 3) for v in HB]},
    "overall": {k: [r(v) for v in overall[k]] for k in overall} | {"hist": hist_all, "tower": overall_tower},
    "ribbons": ribbons,
    "families": families,
    "family_types": recs(csv("q2_type_summary.csv")[["type", "rule", "n_family", "record_share", "salary_median", "bachelor_share"]]),
    "titles": titles,
    "pay": {
        "explained": [{"factor": k, "single": r(ev.loc[k, "单因素方差比例(%)_核心城市口径"], 2)} for k in ("经验", "学历", "职位族", "行业", "城市")],
        "cumulative": [{"step": k, "r2": r(ev.loc[k, "累计R2_核心城市口径"])} for k in ev.index if not np.isnan(ev.loc[k, "累计R2_核心城市口径"])],
        "ladder": ladder,
        "industry": [{"id": short(x["行业"]), "n": int(x["记录数"]), "p": r(x["溢价(%)"], 1), "lo": r(x["下限(%)"], 1), "hi": r(x["上限(%)"], 1)}
                     for _, x in ind_prem.iterrows()],
        "patterns": PATTERNS,
        "pattern_summary": [{"name": x["薪酬模式"], "share": r(x["占比(%)"], 2), "sal": r(x["月薪中位数(千元)"], 2),
                             "ratio": r(x["带宽倍数中位数"], 2), "rel": r(x["控制后相对常规区间型(%)"], 1)} for _, x in pat_sum.iterrows()],
        "pattern_groups": [{"group": x["分组"], "v": [r(x[k], 2) for k in PATTERNS]} for _, x in pat[pat["维度"] == "城市组"].iterrows()],
        "interaction": recs(inter, 1),
        "cube": cube,
    },
    "cities": {"nation": nation, "core": core_cities, "sim": [[r(v, 4) for v in row] for row in S], "sim_detail": detail,
               "types": nat_types},
    "industries": industries, "industry_types": ind_types,
    "score_parts": SCORE_PARTS,
}
path = os.path.join(APP_DATA, "data.js")
with open(path, "w", encoding="utf-8", newline="\n") as f:
    f.write("// 由 analysis/15_export_app_data.py 生成，请勿手工编辑\nwindow.JOBVIS_DATA = ")
    json.dump(out, f, ensure_ascii=False, separators=(",", ":"))
    f.write(";\n")
print(f"已写出 {os.path.relpath(path, ROOT)}：{os.path.getsize(path) / 1024:.0f} KB；"
      f"职位族 {F}，高频职位 {len(titles)}，城市 {len(nation)} + {len(core_cities)}，行业 {len(industries)}")
