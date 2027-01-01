"""补齐薪酬和地域工作台需要的统计量。运行 uv run python tools/export_app.py。"""
from . import APP_DATA, PROCESSED, read_app_data
import json

import numpy as np
import pandas as pd

from common import pay_patterns
from enrich import EDU_LEVEL_NAME, load_enriched


def ridgelines(frame, nation, data):
    # 在等距对数月薪轴上以高斯核平滑，各分布独立归一化。
    anchor = np.geomspace(data["dims"]["hist_edges"][0], data["dims"]["hist_edges"][-1], 84)
    edges = np.geomspace(anchor[0] ** 1.5 / anchor[1] ** 0.5, anchor[-1] ** 1.5 / anchor[-2] ** 0.5, len(anchor) + 1)
    offsets = np.arange(-7, 8)
    weights = np.exp(-0.5 * (offsets / 1.9) ** 2)
    weights /= weights.sum()

    def series(values):
        bins, _ = np.histogram(values, edges)
        smoothed = np.convolve(bins / len(values), weights, mode="same")
        return {"n": len(values), "median": round(float(values.median()), 2), "density": smoothed.round(7).tolist()}

    classified = frame.assign(pattern=pay_patterns(frame))
    patterns = {name: series(g["salary_mid_k"]) for name, g in classified.groupby("pattern")}
    reference = pd.read_csv(PROCESSED / "q3_pay_pattern_summary.csv").set_index("薪酬模式")
    for name, profile in patterns.items():
        assert profile["n"] == reference.loc[name, "记录数"], name
        assert abs(profile["median"] - reference.loc[name, "月薪中位数(千元)"]) <= 0.005, name
    cities = {name: series(g["salary_mid_k"]) for name, g in nation.groupby("city_group")}
    industry_types = {record["id"]: record["type"] for record in data["industries"] if record["type"] != "样本不足"}
    core = frame.loc[frame["batch"].isin(["B", "C"]) & frame["city"].isin(data["core"])]
    industry_group = core["company_type"].str.removeprefix("type_").map(industry_types)
    industries = {name: series(g["salary_mid_k"]) for name, g in core.groupby(industry_group)}

    def by_family(source, dimension):
        output = {}
        for (family, name), salaries in source.groupby(["job_family", dimension])["salary_mid_k"]:
            output.setdefault(family, {})[name] = series(salaries)
        return output

    family = {
        "pattern": by_family(classified, "pattern"),
        "city": by_family(core.loc[~core["is_parttime"]], "city_group"),
        "industry": by_family(core.assign(industry_type=industry_group), "industry_type"),
    }
    return {"x": anchor.round(5).tolist(), "patterns": patterns, "cities": cities, "industries": industries, "family": family}


def salary_reference(frame, groups, data):
    """矩阵各口径的整体月薪中位数，包含低样本单元的记录。"""
    core = frame.loc[frame["job_family"].notna()]
    family_groups = {f["id"]: i for i, f in enumerate(data["families"])}
    output = {}
    for code, group in [(-1, core), *[(i, core.loc[core["city_group"].eq(name)]) for i, name in enumerate(groups)]]:
        output[f"{code},-1"] = round(float(group["salary_mid_k"].median()), 2)
        for family, salaries in group.groupby("job_family")["salary_mid_k"]:
            output[f"{code},{family_groups[family]}"] = round(float(salaries.median()), 2)
    return output


def national_profile(comparable):
    """全国参考条码及可比样本数，用于对同口径的选区城市加权。"""
    tower = {
        key: (np.bincount(comparable[column].to_numpy(dtype=int), minlength=7) / len(comparable)).round(6).tolist()
        for key, column in [("edu", "edu_level"), ("exp", "exp_level")]
    }
    counts = comparable.groupby("city").size().to_dict()
    return {"tower": tower, "counts": counts}


def national_cube(nation, groups):
    rows = []
    for code, name in enumerate(groups):
        heights = nation.loc[nation["city_group"].eq(name)].groupby(["edu_level", "exp_level"])["salary_mid_k"]
        for (edu, exp), salaries in heights:
            if len(salaries) >= 30:
                q = salaries.quantile([0.25, 0.5, 0.75]).round(2).tolist()
                rows.append([code, int(edu), int(exp), -1, len(salaries), *q])
    return rows


def return_model(frame, references, contrasts):
    """分类固定效应 OLS，按企业聚类的稳健区间，沿用阶段分析的对数月薪模型设定。"""
    response = np.log(frame["salary_mid_k"].to_numpy())
    columns = [np.zeros(len(frame), dtype=int)]
    levels = {}
    size = 1
    for key, reference in references.items():
        categories = sorted(set(frame[key]) - {reference})
        level = dict(zip(categories, range(size, size + len(categories))))
        levels[key] = level
        columns.append(frame[key].map(level).fillna(-1).to_numpy(dtype=int))
        size += len(categories)

    # 每行只在截距和至多四个虚拟变量上非零。最后一列用于暂存基准水平。
    design = np.column_stack(columns)
    design[design < 0] = size
    gram = np.zeros((size + 1, size + 1))
    np.add.at(gram, (design[:, :, None], design[:, None, :]), 1)
    cross = np.bincount(design.ravel(), weights=np.repeat(response, design.shape[1]), minlength=size + 1)[:size]
    inverse = np.linalg.pinv(gram[:size, :size], hermitian=True)
    beta = inverse @ cross
    residuals = response - np.append(beta, 0)[design].sum(axis=1)
    cluster, _ = pd.factorize(frame["company"])

    result = {}
    for factor, label in contrasts:
        if label not in levels[factor]:
            continue
        i = levels[factor][label]
        weights = np.append(inverse[i], 0)[design].sum(axis=1)
        score = np.bincount(cluster, weights=residuals * weights)
        se = np.linalg.norm(score)
        log_effects = np.array([beta[i], beta[i] - 1.96 * se, beta[i] + 1.96 * se])
        result[label] = (np.expm1(log_effects) * 100).round(2).tolist()
    return result


def national_returns(nation, groups, data):
    refs = {"edu": "大专", "exp_label": "1-3年"}
    contrasts = []
    for row in data["pay"]["interaction"]:
        label, reference = row["回报"].removesuffix("）").split("（相对")
        contrasts.append(("edu" if reference == refs["edu"] else "exp_label", label))

    results = []
    conditions = [~nation["city_group"].isin(groups), nation["city_group"].eq(groups[1]), nation["city_group"].eq(groups[0])]
    for name, condition in zip(["其他城市", groups[1], groups[0]], conditions):
        frame = nation.loc[condition].copy()
        frame["edu"] = frame["edu_level"].map(dict(enumerate(EDU_LEVEL_NAME)))
        refs["city"] = frame["city"].mode().iloc[0]
        refs["company_type"] = frame["company_type"].mode().iloc[0]
        results.append({"group": name, "n": len(frame), "values": return_model(frame, refs, contrasts)})
    return results


def segment_lq(data, frame):
    """沿用 11_q4_city_core.py 的同组同段基线，核对合并结果后保留逐段值。"""
    cities = data["core"]
    segments = sorted({block["seg"] for block in data["ribbons"]})
    groups = {block["city"]: block["group"] for block in data["ribbons"]}
    families = data["families"]
    counts = np.zeros((len(cities), len(segments), len(families)))
    sampled = {city: set() for city in cities}
    for block in data["ribbons"]:
        city, seg = block["city"], block["seg"]
        cell = counts[cities.index(city), segments.index(seg)]
        sampled[city].add(seg)
        for n, i in zip(block["runs"][::2], block["runs"][1::2]):
            if i >= 0:
                cell[i] += n

    totals = counts.sum(axis=-1)
    shares = np.divide(counts, totals[..., None], out=np.zeros_like(counts), where=totals[..., None] > 0)
    expected = np.zeros_like(counts)
    covered = np.zeros_like(counts, dtype=bool)
    for group in sorted(set(groups.values())):
        members = [i for i, city in enumerate(cities) if groups[city] == group]
        reference = [i for i in members if cities[i] not in data["tier1"]]
        expected[members] = totals[members, :, None] * shares[reference].mean(axis=0)
        pooled = counts[members].sum(axis=0) / np.maximum(totals[members].sum(axis=0), 1)[:, None]
        covered[members] = pooled >= 0.005

    raw = np.divide(counts, expected, out=np.full_like(counts, np.nan), where=expected > 0)
    valid = covered & (raw >= 0.2)
    numer = np.where(valid, counts, 0).sum(axis=1)
    denom = np.where(valid, expected, 0).sum(axis=1)
    combined = np.divide(numer, denom, out=np.full_like(numer, np.nan), where=denom > 0)
    exported = np.array([family["lq"] for family in families], dtype=float).T
    np.testing.assert_allclose(combined.round(3), exported, atol=0.001, equal_nan=True)

    main_seg = counts.sum(axis=0).argmax(axis=0)
    values = {}
    columns = {seg: [] for seg in segments}
    for i, family in enumerate(families):
        j = main_seg[i]
        columns[segments[j]].append(family["id"])
        values[family["id"]] = [round(float(raw[k, j, i]), 3) if valid[k, j, i] else None for k in range(len(cities))]
    # 保留每个实际采集段，不能用主查询段代表一座城市的全部记录。
    keys = ["city", "query_segment", "job_family"]
    assigned = frame.loc[frame["job_family"].notna()]
    degree = assigned["edu_level"].ge(EDU_LEVEL_NAME.index("本科"))
    index = pd.MultiIndex.from_product([cities, segments, [f["id"] for f in families]], names=keys)
    totals_by_cell = degree.groupby([assigned[k] for k in keys]).agg(["size", "sum"]).reindex(index, fill_value=0)
    np.testing.assert_array_equal(totals_by_cell["size"].to_numpy().reshape(counts.shape), counts)
    bachelors = totals_by_cell["sum"].to_numpy().reshape(counts.shape)

    def status(k, j, i):
        if segments[j] not in sampled[cities[k]]:
            return "未采集"
        if expected[k, j, i] <= 0:
            return "基准不足"
        if not covered[k, j, i]:
            return "小样本"
        return "可比" if valid[k, j, i] else "疑似漏采"

    diagnostics = {}
    by_segment = {}
    for i, family in enumerate(families):
        j = main_seg[i]
        diagnostics[family["id"]] = [
            [int(counts[k, j, i]), round(float(expected[k, j, i]), 3),
             round(float(raw[k, j, i]), 3) if np.isfinite(raw[k, j, i]) else None,
             status(k, j, i)]
            for k in range(len(cities))
        ]
        by_segment[family["id"]] = {
            city: {seg: [int(counts[k, t, i]), int(bachelors[k, t, i]),
                         round(float(expected[k, t, i]), 3), status(k, t, i)]
                   for t, seg in enumerate(segments) if seg in sampled[city]}
            for k, city in enumerate(cities)
        }
    from collections import Counter
    print("城市和职位族", Counter(cell[3] for col in diagnostics.values() for cell in col))
    print("分段学历：职位族、城市、查询段、记录、本科及以上、预期、覆盖")
    for family, records in by_segment.items():
        for city, blocks in records.items():
            for seg, cell in blocks.items():
                print(family, city, seg, *cell)
    return {"diagnostics": diagnostics, "columns": columns, "sampled": {city: sorted(s) for city, s in sampled.items()},
            "values": values, "bySegment": by_segment}


def main():
    data = read_app_data("data.js", "JOBVIS_DATA")
    frame = load_enriched()
    comparable = frame.loc[frame["batch"].eq("A") & ~frame["batch_a_anomaly"]]
    assert len(comparable) == data["meta"]["scopes"]["nation"]
    nation = comparable.loc[~comparable["is_parttime"]]
    groups = ["一线型", "新一线型"]
    output = {
        "nationMonthly": len(nation),
        "nationCube": national_cube(nation, groups),
        "salaryReference": salary_reference(frame.loc[~frame["is_parttime"]], groups, data),
        "nationProfile": national_profile(comparable),
        "ridgelines": ridgelines(frame, nation, data),
        "returns": national_returns(nation, groups, data),
        "lq": segment_lq(data, frame),
    }
    serialized = json.dumps(output, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
    (APP_DATA / "pay-city.js").write_text(
        "// 由 tools/export_app.py 生成，请勿手工编辑\nwindow.JOBVIS_PAY_CITY = " + serialized + ";\n",
        encoding="utf-8", newline="\n",
    )
    print(f"app/data/pay-city.js · 全国可比月薪 n={len(nation):,}，逐段区位熵已核对合并结果。")
