"""导出市场全景的四级流向与切片画像。运行 uv run python tools/export_app.py。"""
from . import APP_DATA, read_app_data
import json

import numpy as np

from enrich import load_enriched


CITY_TIERS = ("一线型", "新一线型")
CITY_SIZES = ("核心城(一线+新一线)", "中等城市", "普通城市", "小样本城市")
EDUCATION_BANDS = ("学历不限", "高中及以下", "大专", "本科及以上")
SALARY_BANDS = ("低于 6K", "6–10K", "10–18K", "高于 18K")
INDUSTRY_UNCLASSIFIED = "未分型行业"


def top_five(series):
    counts = series.value_counts().items()
    return sorted(((str(key), int(n)) for key, n in counts), key=lambda item: (-item[1], item[0]))[:5]


def profile(frame):
    n = len(frame)
    tower = {
        key: (np.bincount(frame[column].to_numpy(dtype=int), minlength=7) / n).round(6).tolist()
        for key, column in [("edu", "edu_level"), ("exp", "exp_level")]
    }
    monthly = frame["salary_mid_k"]
    return {
        "n": n,
        "median": round(float(monthly.median()), 2),
        "mean": round(float(monthly.mean()), 2),
        "tower": tower,
        "families": top_five(frame["job_family"]),
        "industries": top_five(frame["industry_id"]),
    }


def scope(frame, data, *, national=False, periphery=False):
    industry_types = {
        row["id"]: row["type"] for row in data["industries"] if row["type"] != "样本不足"
    }
    industry_ids = frame["company_type"].str.removeprefix("type_")
    salary = frame["salary_mid_k"]
    # 6K、10K 归入右侧档位，18K 归入 10–18K。
    salary_index = (salary >= 6).astype(int) + (salary >= 10).astype(int) + (salary > 18).astype(int)
    rows = frame.assign(
        industry_id=industry_ids,
        industry=industry_ids.map(industry_types).fillna(INDUSTRY_UNCLASSIFIED),
        salary=np.asarray(SALARY_BANDS)[salary_index],
    )
    industries = [row["type"] for row in data["industry_types"]] + [INDUSTRY_UNCLASSIFIED]
    if national:
        rows["tier"] = frame["city_group"].replace(dict.fromkeys(CITY_TIERS, CITY_SIZES[0]))
        levels = frame["edu_level"]
        education_index = (levels > 0).astype(int) + (levels >= 3).astype(int) + (levels >= 4).astype(int)
        rows["education"] = np.asarray(EDUCATION_BANDS)[education_index]
        city_title, city_order = "城市规模分组", CITY_SIZES
        if periphery:
            spectrum = read_app_data("city-spectrum.js", "JOBVIS_CITY_SPECTRUM")
            groups = {r["city"]: r["type"] for r in spectrum["rows"] + spectrum["low"]}
            rows["tier"] = frame["city"].map(groups)
            assert rows["tier"].notna().all()
            city_title = "非核心城市分型"
            city_order = ["较高薪型", "中薪型", "特色行业型", "低薪型", "样本不足"]
        middle_stage = ("education", "学历门槛四档", EDUCATION_BANDS)
    else:
        family_types = {row["id"]: row["type"] for row in data["families"]}
        rows["tier"] = frame["city_group"]
        rows["family"] = frame["job_family"].map(family_types)
        city_title, city_order = "城市层级", CITY_TIERS
        middle_stage = ("family", "职位六大类", [row["type"] for row in data["family_types"]])
    columns = [
        ("tier", city_title, city_order),
        ("industry", "行业五分型", industries),
        middle_stage,
        ("salary", "薪酬四档", SALARY_BANDS),
    ]
    result = flow_table(rows, columns)
    # Raw education and experience levels, without merging the top or bottom categories.
    rows["degree"] = np.asarray(data["levels"]["edu"])[frame["edu_level"].to_numpy(dtype=int)]
    rows["experience"] = np.asarray(data["levels"]["exp"])[frame["exp_level"].to_numpy(dtype=int)]
    gates = [("degree", "学历要求", data["levels"]["edu"]),
             ("experience", "经验要求", data["levels"]["exp"]), columns[-1]]
    result["routes"] = {
        start[0]: flow_table(rows, [start, *gates]) for start in columns[:2 if national else 3]
    }
    return result


def flow_table(rows, columns):
    stages = [key for key, _, _ in columns]
    nodes = []
    lookup = {}
    for stage, _, order in columns:
        column = {}
        grouped = rows.groupby(stage, sort=False)
        assert set(grouped.groups).issubset(order), stage
        for label in order:
            if label not in grouped.groups:
                continue
            key = len(nodes)
            column[label] = key
            subset = grouped.get_group(label)
            nodes.append({
                "stage": stage, "label": label, "profile": profile(subset),
                **({"cities": int(subset["city"].nunique())} if stage == "tier" else {}),
            })
        lookup[stage] = column

    paths = [
        [*(lookup[stage][label] for stage, label in zip(stages, labels)), int(n)]
        for labels, n in rows.groupby(stages, sort=True).size().items()
    ]
    links = []
    for left, right in zip(stages, stages[1:]):
        for (a, b), subset in rows.groupby([left, right], sort=True):
            links.append({"source": lookup[left][a], "target": lookup[right][b], "profile": profile(subset)})
    assert sum(path[-1] for path in paths) == len(rows)
    for stage in stages:
        assert sum(node["profile"]["n"] for node in nodes if node["stage"] == stage) == len(rows)
    for key, node in enumerate(nodes):
        assert sum(path[-1] for path in paths if key in path[:-1]) == node["profile"]["n"]
    for link in links:
        assert sum(path[-1] for path in paths if {link["source"], link["target"]}.issubset(path[:-1])) == link["profile"]["n"]
    # A highlighted ribbon is an intersection of two endpoints and a selected node.
    # Group original rows to retain exact quantiles for each such intersection.
    cross = {}
    for skip in range(len(stages)):
        keys = [stage for i, stage in enumerate(stages) if i != skip]
        stats = rows.groupby(keys, sort=True).agg(
            n=("salary_mid_k", "size"), median=("salary_mid_k", "median"),
            bachelor=("edu_level", lambda x: x.ge(4).mean()),
            exp3=("exp_level", lambda x: x.ge(4).mean()))
        for labels, (n, med, bachelor, exp) in stats.iterrows():
            ids = [lookup[stage][label] for stage, label in zip(keys, labels)]
            assert sum(p[4] for p in paths if set(ids).issubset(p[:4])) == n
            cross[",".join(map(str, ids))] = [int(n), round(med, 4), round(bachelor, 6), round(exp, 6)]
    return {
        "cross": cross,
        "stages": [(key, title) for key, title, _ in columns],
        "profile": profile(rows), "nodes": nodes, "links": links, "paths": paths,
    }


def main():
    data = read_app_data("data.js", "JOBVIS_DATA")
    reference = read_app_data("pay-city.js", "JOBVIS_PAY_CITY")
    frame = load_enriched()
    monthly = frame.loc[~frame["is_parttime"]]
    core = monthly.loc[monthly["job_family"].notna()]
    nation = monthly.loc[monthly["batch"].eq("A") & ~monthly["batch_a_anomaly"]]
    assert core["batch"].isin(["B", "C"]).all() and core["city"].isin(data["core"]).all()
    assert len(core) == data["meta"]["n_distance"] and len(nation) == reference["nationMonthly"]
    assert nation["job_family"].isna().all()
    assert monthly["salary_mid_k"].gt(0).all()
    result = {"core": scope(core, data), "nation": scope(nation, data, national=True)}
    noncore = nation.loc[~nation["city"].isin(data["core"])]
    result["noncore"] = scope(noncore, data, national=True, periphery=True)
    print("非核心城市月薪样本", noncore["city"].nunique(), len(noncore))
    for key in ("nation", "noncore"):
        print(key, [(n["label"], n["cities"], n["profile"]["n"]) for n in result[key]["nodes"] if n["stage"] == "tier"])
    for region, scope_data in result.items():
        for key, route in scope_data["routes"].items():
            assert route["profile"]["n"] == scope_data["profile"]["n"]
            print(region, key, "学历与经验路径", len(route["paths"]), "交集", len(route["cross"]))
    payload = json.dumps(result, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
    (APP_DATA / "overview.js").write_text(
        "// 由 tools/export_app.py 生成，请勿手工编辑\nwindow.JOBVIS_OVERVIEW = " + payload + ";\n",
        encoding="utf-8", newline="\n",
    )
    print(f"核心城市（月薪）{len(core):,} 条，全国可比（月薪）{len(nation):,} 条。四级流向、节点与流带计数核对一致。")
