"""导出 H2 原分组统计、批次 A 异常块及行业分类基线。"""
from . import APP_DATA, PROCESSED, read_app_data
import json

import pandas as pd

from common import load_flagged
from enrich import anomalous_blocks, EDU_LABEL, infer_batches


def main():
    data = read_app_data("data.js", "JOBVIS_DATA")
    frame = load_flagged().reset_index(drop=True)
    unlimited = next(code for code, label in EDU_LABEL.items() if label == data["levels"]["edu"][0])
    blocks = (frame["city"] != frame["city"].shift()).cumsum()
    batch_a = infer_batches(frame).eq("A")
    runs = frame.assign(unlimited=frame["education"].eq(unlimited), row=frame.index).loc[batch_a]
    by_block = runs.groupby(blocks[batch_a]).agg(
        city=("city", "first"), start=("row", "min"), n=("row", "size"), edu_any=("unlimited", "mean"),
    )
    # 沿用 enrich.py 的异常块最小样本量与学历不限占比判定。
    anomalies = by_block.loc[anomalous_blocks(by_block["n"], by_block.edu_any)].round(4)
    assert len(anomalies) == 6
    comparable = batch_a & ~frame["flag_any"] & ~blocks.isin(anomalies.index)
    assert int(comparable.sum()) == data["meta"]["scopes"]["nation"]
    cities = pd.read_csv(PROCESSED / "citygroup_core_rank.csv").sort_values("salary_mean", ascending=False)
    assert set(cities.iloc[:len(data["tier1"])]["city"]) == set(data["tier1"])
    industries = pd.read_csv(PROCESSED / "q5_industry_indicators.csv")
    mean_bachelor = round(float((industries.bachelor_share * industries.n).sum() / industries.n.sum()), 6)
    output = {
        "anomalies": anomalies.to_dict("records"),
        "corePayRank": cities.to_dict("records"),
        "industryBachelor": mean_bachelor,
        "industryN": int(industries.n.sum()),
    }
    serialized = json.dumps(output, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
    (APP_DATA / "collection.js").write_text(
        "// 由 tools/export_app.py 生成，请勿手工编辑\nwindow.JOBVIS_COLLECTION = " + serialized + ";\n",
        encoding="utf-8", newline="\n",
    )
    print(f"app/data/collection.js · {len(anomalies)} 个异常块、{len(cities)} 城 H2 排序、行业本科占比 {mean_bachelor:.2%}。")
