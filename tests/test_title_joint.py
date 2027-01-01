"""从全码记录独立回读联合视图的市场行、端点、门槛和企业分母。"""
from base64 import b64decode, b64encode
from contextlib import redirect_stdout
import io
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

import numpy as np
import pandas as pd

from tools.exports import PROCESSED, read_app_data, title_joint
from enrich import load_enriched


def positions(encoded):
    row = shift = 0
    for byte in b64decode(encoded, validate=True):
        row += (byte & 127) << shift
        if byte < 128:
            yield row
            shift = 0
        else:
            shift += 7
    if shift:
        raise ValueError("行号编码截断")


class TitleJoint(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.market = read_app_data("explore.js", "JOBVIS_EXPLORE")
        cls.titles = read_app_data("enterprise-titles.js", "JOBVIS_ENTERPRISE_TITLES")["titles"]
        with TemporaryDirectory() as folder, redirect_stdout(io.StringIO()):
            # 新克隆也能验证导出器，不在测试中改写工作台或要求预先公开索引。
            path = Path(folder) / "title-joint.js"
            with patch.object(title_joint, "DEST", path):
                title_joint.main()
            cls.generated = path.read_bytes()
            cls.data = json.loads(cls.generated.decode().split("JOBVIS_TITLE_JOINT=")[1].strip().removesuffix(";"))
        frame = load_enriched()
        cls.core = frame.loc[frame.job_family.notna()].sort_values("salary_mid_k", kind="stable").reset_index(drop=True)

    def test_all_records(self):
        m, data = self.market, self.data
        self.assertEqual(set(data), {"rows", "ends", "version"})
        if title_joint.DEST.exists():
            self.assertEqual(self.generated, title_joint.DEST.read_bytes(), "请更新本机联合索引")
        codes = pd.read_csv(PROCESSED / "q1_title_features.csv", dtype={"job_title": str}).job_title
        self.assertTrue(codes.str[:8].is_unique)
        self.assertEqual(set(codes.str[:8]), set(data["rows"]))
        sample = self.core.loc[~self.core.is_parttime & self.core.job_title.isin(codes)]
        for code, group in sample.groupby("job_title"):
            self.assertEqual(list(positions(data["rows"][code[:8]])), list(group.index), code[:8])
        col = lambda key, dtype="u1": np.frombuffer(b64decode(m[key]), dtype=dtype)[sample.index]
        keys = col("pay", "<u2").astype(int) * len(m["ratios"]) + col("range", "<u2")
        self.assertEqual(set(map(str, keys)), set(data["ends"]))
        np.testing.assert_array_equal([data["ends"][str(k)] for k in keys], sample[["salary_min_k", "salary_max_k"]])
        np.testing.assert_array_equal(np.take(m["midpoints"], col("pay", "<u2")), sample.salary_mid_k)
        np.testing.assert_array_equal(np.take(m["cities"], col("c")), sample.city)
        np.testing.assert_array_equal(col("e") == 0, sample.edu_any)
        np.testing.assert_array_equal(col("x") == 0, sample.exp_any)
        np.testing.assert_array_equal(col("firm", "<u4"), np.searchsorted(sorted(self.core.company.unique()), sample.company))

    def test_joint_denominators(self):
        def counts(code, city="", target=12.5):
            group = self.core.iloc[list(positions(self.data["rows"][code]))]
            if city:
                group = group.loc[group.city.eq(city)]
            both = group[group.edu_any & group.exp_any]
            above = both[both.salary_mid_k.ge(target)]
            lower = both[both.salary_min_k.ge(target)]
            self.assertTrue(lower.index.isin(above.index).all())
            return len(group), len(both), len(above), len(lower), above.company.nunique()

        self.assertEqual(counts("63c630be"), (920, 368, 214, 78, 213))
        self.assertEqual(counts("63c630be", "K115"), (215, 92, 62, 23, 62))
        self.assertEqual(counts("df25af9b"), (397, 3, 1, 0, 1))
        self.assertEqual(counts("df25af9b", target=12.51), (397, 3, 0, 0, 0))
        self.assertEqual(counts("df25af9b", "K115")[:2], (5, 0))
        self.assertEqual(counts("df25af9b", "R892")[:3], (18, 1, 0))
        self.assertEqual(counts("63c630be", "S542")[0], 0)

    def test_version_and_same_length_mismatch(self):
        m, t, d = self.market, self.titles, self.data
        self.assertEqual(title_joint.version(m, t, d), d["version"])
        cities = bytearray(b64decode(m["c"]))
        cities[0] = (cities[0] + 1) % len(m["cities"])
        mixed = dict(m, c=b64encode(cities).decode())
        self.assertEqual(len(m["c"]), len(mixed["c"]))
        for market, titles, index in [
            (mixed, t, d), (dict(m, cities=m["cities"][::-1]), t, d),
            (m, t[::-1], d), (m, t, dict(d, rows={})), (m, t, dict(d, ends={})),
        ]:
            self.assertNotEqual(title_joint.version(market, titles, index), d["version"])
        with TemporaryDirectory() as folder, patch.object(title_joint, "DEST", Path(folder) / "bad.js"):
            with patch.object(title_joint, "read_app_data", side_effect=[mixed, {"titles": t}]):
                with self.assertRaises(AssertionError):
                    title_joint.main()
            self.assertFalse(title_joint.DEST.exists())
