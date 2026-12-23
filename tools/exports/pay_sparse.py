"""列出薪酬矩阵中少于 30 条的非空组合，仅导出记录数。"""
from . import APP_DATA, read_app_data
from enrich import load_enriched
import json


def small_cells(frame, group, family=-1):
    counts = frame.groupby(["edu_level", "exp_level"]).size()
    return [[group, int(edu), int(exp), family, int(n)] for (edu, exp), n in counts.items() if n < 30]


def main():
    data = read_app_data("data.js", "JOBVIS_DATA")
    frame = load_enriched()
    monthly = frame.loc[~frame["is_parttime"]]
    core = monthly.loc[monthly["job_family"].notna()]
    nation = monthly.loc[monthly["batch"].eq("A") & ~monthly["batch_a_anomaly"]]
    assert len(core) == data["meta"]["n_distance"]
    families = {row["id"]: i for i, row in enumerate(data["families"])}
    cities = ["一线型", "新一线型"]
    payload = {"core": [], "nation": []}
    for group, name in [(-1, None), *enumerate(cities)]:
        source = core if name is None else core.loc[core["city_group"].eq(name)]
        payload["core"].extend(small_cells(source, group))
        for family, rows in source.groupby("job_family"):
            payload["core"].extend(small_cells(rows, group, families[family]))
        if name is not None:
            payload["nation"].extend(small_cells(nation.loc[nation["city_group"].eq(name)], group))
    serialized = json.dumps(payload, separators=(",", ":"))
    (APP_DATA / "pay-sparse.js").write_text(
        "// 由 tools/export_app.py 生成，请勿手工编辑\nwindow.JOBVIS_PAY_SPARSE = " + serialized + ";\n",
        encoding="utf-8", newline="\n",
    )
