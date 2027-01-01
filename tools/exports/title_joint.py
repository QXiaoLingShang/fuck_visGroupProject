"""第 17 步市场列存的高频职位倒排表。端点取原值，不从比例反推。"""
from base64 import b64decode, b64encode
from hashlib import sha256
import json

import numpy as np
import pandas as pd

from . import APP_DATA, PROCESSED, read_app_data
from enrich import load_enriched


# 只在本地提供倒排表。app/build/ 沿用仓库的 build/ 忽略规则。
DEST = APP_DATA.parent / "build/title-joint.js"


def version(market, titles, index):
    """与 studio-title-joint.js 同序。对参与关联的实际内容取摘要，不依赖时间或文件名。"""
    keys = ("n", "families", "cities", "industries", "midpoints", "ratios",
            "f", "c", "i", "e", "x", "seg", "m", "firm", "pay", "range")
    parts = [[market[k] for k in keys],
             [[t["id"], t["fam"], t["n"], t["sal"][1]] for t in titles],
             sorted(index["rows"].items()), sorted(index["ends"].items(), key=lambda p: int(p[0]))]

    # 与浏览器 JSON.stringify 的整数表示一致。金额和比例均在十进制常规表示范围内。
    def normalize(v):
        if isinstance(v, (list, tuple)):
            return [normalize(x) for x in v]
        return int(v) if isinstance(v, float) and v.is_integer() else v

    raw = json.dumps(normalize(parts), ensure_ascii=False, allow_nan=False, separators=(",", ":"))
    return sha256(raw.encode()).hexdigest()


def encode(positions):
    """升序行号差分，每字节低七位是数值，高位表示继续。"""
    out = bytearray()
    previous = 0
    for pos in positions:
        gap = int(pos) - previous
        previous = int(pos)
        while gap > 127:
            out.append((gap & 127) | 128)
            gap >>= 7
        out.append(gap)
    return b64encode(out).decode("ascii")


def main():
    market = read_app_data("explore.js", "JOBVIS_EXPLORE")
    profiles = read_app_data("enterprise-titles.js", "JOBVIS_ENTERPRISE_TITLES")
    anchors = pd.read_csv(PROCESSED / "q1_title_features.csv", dtype={"job_title": str}).set_index("job_title")
    sizes = {t["id"]: t["n"] for t in profiles["titles"]}
    if (not anchors.index.str[:8].is_unique or len(sizes) != len(profiles["titles"])
            or set(anchors.index.str[:8]) != set(sizes)):
        raise ValueError("高频职位前缀碰撞或画像缺失")
    frame = load_enriched()
    core = frame.loc[frame.job_family.notna()].sort_values("salary_mid_k", kind="stable").reset_index(drop=True)
    if len(core) != market["n"] or not core.batch.isin(["B", "C"]).all():
        raise ValueError("市场列存与核心城市样本不符")
    rows = core.loc[~core.is_parttime & core.job_title.isin(anchors.index)].copy()

    def column(key, dtype="u1"):
        raw = np.frombuffer(b64decode(market[key], validate=True), dtype=dtype)
        if len(raw) != len(core):
            raise ValueError(f"市场列长度不符 {key}")
        return raw

    # 同长度不足以证明可以连接，逐列验证引用行。
    for name, categories, expected in [
        ("c", "cities", core.city), ("f", "families", core.job_family),
        ("i", "industries", core.company_type.str.removeprefix("type_")),
        ("pay", "midpoints", core.salary_mid_k), ("range", "ratios", core.salary_ratio),
    ]:
        ids = column(name, "<u2" if name in ("pay", "range") else "u1")
        np.testing.assert_array_equal(np.asarray(market[categories])[ids], expected)
    for name, expected in [("e", core.edu_level), ("x", core.exp_level),
                           ("seg", core.query_segment.str[1:].astype(int)),
                           ("m", core.salary_months.mask(core.is_parttime, 0))]:
        np.testing.assert_array_equal(column(name), expected)
    np.testing.assert_array_equal(column("firm", "<u4"), pd.factorize(core.company, sort=True)[0])
    # H1 零档可能有其他语义，若出现则拒绝把该档整体解释为不限。
    for axis in ("edu", "exp"):
        np.testing.assert_array_equal(rows[axis + "_level"].eq(0), rows[axis + "_any"])
        print(axis, "不限原码", sorted(rows.loc[rows[axis + "_any"], axis + ("cation" if axis == "edu" else "erience")].unique()))
    keys = column("pay", "<u2").astype("int64") * len(market["ratios"]) + column("range", "<u2")
    rows["key"] = keys[rows.index]
    ends = rows[["key", "salary_min_k", "salary_max_k"]].drop_duplicates().set_index("key")
    if not ends.index.is_unique:
        raise ValueError("相同市场价格键对应多个报价区间")
    index = {}
    by_id = {t["id"]: t for t in profiles["titles"]}
    for code, group in rows.groupby("job_title", sort=True):
        t = by_id[code[:8]]
        if (not len(group) == anchors.at[code, "n"] == t["n"] or t["fam"] != anchors.at[code, "job_family"]
                or group.salary_mid_k.median() != t["sal"][1]):
            raise ValueError(f"画像与市场记录不符 {code[:8]}")
        index[code[:8]] = encode(group.index)
    if set(index) != set(sizes):
        raise ValueError("高频编码缺行")
    data = {"rows": index, "ends": {str(i): [lo, hi] for i, lo, hi in ends.itertuples()}}
    data["version"] = version(market, profiles["titles"], data)
    DEST.parent.mkdir(exist_ok=True)
    tmp = DEST.with_suffix(".tmp")
    tmp.write_text("// 本机联合索引，由 tools/export_app.py 生成\nwindow.JOBVIS_TITLE_JOINT=" +
                   json.dumps(data, separators=(",", ":"), allow_nan=False) + ";\n", encoding="utf-8", newline="\n")
    tmp.replace(DEST)
    print("本机索引", DEST.name, "SHA-256", data["version"])
    print("职位", len(index), "记录", len(rows), "端点组合", len(ends), "最大单码", max(sizes.values()),
          "月薪最大上限", rows.salary_max_k.max(), "字节", DEST.stat().st_size)
    print("已逐行核对市场列、企业序号、月薪原值、不限标志、全码总量与前缀唯一性")
