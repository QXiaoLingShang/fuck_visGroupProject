# -*- coding: utf-8 -*-
"""城市分析的公共函数：采集块 / 查询段的标注与城市画像指标（供 04、11、12 共用）。"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from enrich import *  # noqa: F401,F403

# 已提交图表的显示顺序。分组、查询段与异常标记均从 enrich 读取。
CORE = ["F047", "P949", "F379", "O198", "S959", "K115", "B170",
        "N806", "R892", "V449", "Y232", "Y633", "S542", "V932"]
SEGS = ["S1", "S2", "S3"]
MIN_CITY_N = 200           # 少于 200 条的城市只展示、不参与分型


def load_d2():
    """load_enriched() + 批次 A 的块编号与异常块标记 + 核心城市批次的采集组、查询段。"""
    df = load_enriched().copy()
    a = df["batch"].eq("A")
    df["a_block"] = np.where(a, (df["city"] != df["city"].shift()).cumsum(), -1)   # 清洗不改变行序
    df["a_anomaly"] = df["batch_a_anomaly"]
    df["seg"] = df["query_segment"]
    df["crawl_group"] = df["collect_group"].where(df["seg"].notna())
    if set(df.loc[df.seg.notna(), "city"]) != set(CORE):
        raise ValueError("核心城市集合已变化，请检查采集结构与图表顺序")
    return df


def city_metrics(d: pd.DataFrame) -> pd.DataFrame:
    """按城市汇总画像指标（d 为某一口径下的记录）。"""
    g = d.groupby("city")
    ci = pd.crosstab(d["city"], d["company_type"])
    sh = ci.div(ci.sum(1), axis=0)
    return pd.DataFrame({
        "n": g.size(),
        "salary_median": g["salary_mid_k"].median(),
        "salary_p25": g["salary_mid_k"].quantile(.25),
        "salary_p75": g["salary_mid_k"].quantile(.75),
        "salary_gmean": np.exp(g["salary_mid_k"].apply(lambda s: np.log(s).mean())),   # 几何均值
        "bachelor_share": g["edu_level"].apply(lambda s: (s >= 4).mean()),
        "edu_any_share": g["edu_any"].mean(),
        "exp_any_share": g["exp_any"].mean(),
        "exp3plus_share": g["exp_level"].apply(lambda s: (s >= 4).mean()),             # 3-5 年及以上
        "bonus_share": g["has_bonus_months"].mean(),
        "parttime_share": g["is_parttime"].mean(),
        "n_company": g["company"].nunique(),
        "industry_hhi": (sh ** 2).sum(1),
    })


def short(ind: str) -> str:
    return ind.replace("type_", "")
