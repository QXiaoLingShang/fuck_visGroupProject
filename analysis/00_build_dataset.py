# -*- coding: utf-8 -*-
"""第 0 步：从原始 xlsx 重建分析数据集（缓存到 data/cache/），并输出职位族的基础表。

产出：
  data/cache/raw.pkl、flagged.pkl、enriched.pkl   可重建缓存（不入库）
  data/processed/job_family_titles.csv        锚点职位 -> 职位族
  data/processed/job_family_diagnostics.csv   职位族恢复的诊断数字
  data/processed/job_family_profile.csv       职位族画像与统一名称
  data/processed/query_segments.csv           核心城市各批次所属的查询段
"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from enrich import *  # noqa

df = load_enriched(rebuild=True)
print(family_diagnostics().round(4).to_string())
print(df["batch"].value_counts().to_string())
print(df["city_group"].value_counts().to_string())
print(pd.crosstab(df["collect_group"], [df["batch"], df["query_segment"]]).to_string())
print("批次 A 异常块：", df.loc[df["batch_a_anomaly"]].groupby("city").size().to_dict())
print("job_family 覆盖：", df["job_family"].notna().sum(), f"{df['job_family'].notna().mean():.2%}")
print(family_profile()[["n", "salary_median", "family_label"]].head(12).to_string())
