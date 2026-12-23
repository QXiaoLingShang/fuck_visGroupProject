"""不用真实记录即可运行的边界测试。"""
import math
import io
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "analysis"))
import common
from enrich import anomalous_blocks, infer_batches, BATCH_A_ANOMALY_EDUANY_MAX
import run_all
from tools.check_match import compare


class SalaryTests(unittest.TestCase):
    def test_pay_pattern_priority(self):
        rows = pd.DataFrame(dict(salary_ratio=[1.25, 1.5, 2, 2, 2],
                                 salary_months=[12, 12, 12, 13, 13],
                                 is_parttime=[False] * 4 + [True]))
        self.assertEqual(list(common.pay_patterns(rows)), common.PATTERNS)

    def test_units_and_bonus(self):
        for unit, scale in common._UNIT_FACTOR.items():
            with self.subTest(unit=unit):
                *_, lo, hi = common.parse_salary_str(f"100-200元/{unit}")
                self.assertAlmostEqual(lo, 100 * scale)
                self.assertAlmostEqual(hi, 200 * scale)
        row = common.add_salary_features(pd.DataFrame({"salary": [" 5.5-10.5K·13薪 "]})).iloc[0]
        self.assertEqual((row.salary_mid_k, row.salary_annual_k), (8, 104))

    def test_no_invented_midpoints(self):
        for salary in ["面议", "5K以上", "1-5元/单", "", None, "5-10K·薪"]:
            with self.subTest(salary=salary):
                self.assertTrue(math.isnan(common.parse_salary_str(salary)[-1]))

    def test_inclusive_limits_duplicates_and_missing(self):
        cases = ["1-1K", "100-100K", "1-4K", "1-4.1K", "5-3K", "0-2K",
                 "0.5-0.8K", "100-101K", None, "面议"]
        size = max(common.RARE_CATEGORY_MIN, common.RARE_INDUSTRY_MIN) + len(cases)
        raw = pd.DataFrame({col: ["same"] * size for col in common.COLUMNS_CN})
        raw["company"] = range(size)
        raw["salary"] = cases + ["5-8K"] * (size - len(cases))
        raw.loc[len(cases), "education"] = None
        raw.loc[size - 1] = raw.iloc[0]
        f = common.flag_records(raw)
        self.assertFalse(f.flag_any.iloc[:3].any())
        self.assertTrue(f.flag_any.iloc[3:len(cases)+1].all())
        self.assertTrue(f.flag_duplicate.iloc[-1])
        self.assertFalse(f.flag_any.iloc[-2])


class PipelineTests(unittest.TestCase):
    def test_incomplete_batches_and_anomaly_threshold(self):
        for cities in [[], ["A"], ["A"] + ["B"] * 1100]:
            with self.assertRaises(ValueError):
                infer_batches(pd.DataFrame({"city": cities}))
        self.assertFalse(anomalous_blocks(99, 0))
        self.assertFalse(anomalous_blocks(100, BATCH_A_ANOMALY_EDUANY_MAX))
        self.assertTrue(anomalous_blocks(100, 0))

    def test_rebuild_ignores_both_caches(self):
        with tempfile.TemporaryDirectory() as d, patch.object(common, "CACHE_DIR", d), \
                patch.object(common, "RAW_XLSX", __file__), \
                patch.object(pd, "read_excel", return_value=pd.DataFrame({"salary": ["1-2K"]})) as read, \
                patch.object(common, "flag_records", side_effect=lambda df: df):
            common.load_flagged()
            common.load_flagged()
            self.assertEqual(read.call_count, 1)
            common.load_flagged(rebuild=True)
            self.assertEqual(read.call_count, 2)

    def test_unknown_step_does_not_run_subset(self):
        with patch.object(run_all.subprocess, "run") as run, patch("sys.stderr", io.StringIO()):
            self.assertNotEqual(run_all.main(["00", "99"]), 0)
            run.assert_not_called()

    def test_empty_and_disjoint_strata(self):
        df = pd.DataFrame(dict(job_family=["J44", "J38"], x=[1, 2], salary_mid_k=[8., 4.]))
        for frame in [df.iloc[:0], df.iloc[:1], df]:
            text = " ".join(compare(frame, ["x"], 1))
            self.assertNotIn("nan", text)
            self.assertRegex(text, "无法比较|不可估计")
        for invalid in [0, -1, 0.5, True]:
            with self.assertRaises(ValueError):
                compare(df, ["x"], invalid)
        self.assertIn("调整差距 4.00", " ".join(compare(df.assign(x=1), ["x"], 1)))
