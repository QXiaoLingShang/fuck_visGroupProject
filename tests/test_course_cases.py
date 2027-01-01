"""长卷补充统计的边界与真实数据回归。"""

import importlib
import io
from contextlib import redirect_stdout
from pathlib import Path
import re
import sys
import unittest

import numpy as np
import pandas as pd
from threadpoolctl import threadpool_limits

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "analysis"))
cases = importlib.import_module("28_course_cases")


def read_frames(log):
    frames = {}
    for name, count, body in re.findall(r"@@ (\w+) (\d+)\n(.*?)@@ end", log, re.S):
        frame = pd.read_csv(io.StringIO(body))
        assert len(frame) == int(count) and name not in frames
        frames[name] = frame
    return frames


class Boundary(unittest.TestCase):
    def test_prefix_collision(self):
        d = pd.DataFrame({"job_title": ["abcd1", "abcd2"]})
        with self.assertRaises(ValueError):
            cases.identify(d, "abcd")

    def test_joint_requires_same_target_row(self):
        d = pd.DataFrame(
            {"company": ["x", "x", "y", "z"], "ref_n": [10, 1, 5, 0], "own": [np.nan, 0.0, 0.0, 1.0]}
        )
        h = cases.eligibility(d, [1, 5, 10])
        self.assertEqual(set(map(tuple, h.values)), {(2, 1, 1, 1), (2, 2, 0, 1), (0, 0, 0, 1)})

    def test_layer_boundary(self):
        d = pd.DataFrame(
            {
                "job_family": ["J44"] * 10 + ["J38"] * 10,
                "salary_mid_k": [10.0] * 10 + [12.0] * 10,
                "city": "a",
            }
        )
        h = cases.layers(d, ["city"])
        self.assertEqual((h.weight.item(), h.gap.item()), (10, -2))
        for k in (10, 19):
            h = cases.layers(d.iloc[:k], ["city"])
            self.assertEqual(h.weight.item(), 0)
            self.assertTrue(pd.isna(h.gap.item()))

    def test_band_equality_exact_levels_and_empty_combo(self):
        b, x = cases.BA, cases.EXP
        d = pd.DataFrame({
            "job_family": ["J44"] * 3 + ["J38"] * 2 + ["J01"],
            "salary_mid_k": [19.99, 20, 21, 20, 20, 25],
            "edu_level": [b, b, b + 1, b, b + 1, b],
            "exp_level": [x, x, x, x + 1, x, x],
            "city": ["a", "a", "b", "a", "a", "a"], "query_segment": "S2",
        }, index=[9, 7, 6, 5, 3, 2])
        buf = io.StringIO()
        with redirect_stdout(buf):
            cases.pay_cells(d, [0, 1, 1, 1, 1, 1], "a")
        frames = read_frames(buf.getvalue())
        bands = frames["pay_bands"].set_index(["job_family", "band"])
        self.assertEqual(bands.loc[("J44", 1), ["band_n", "joint", "combo_n"]].tolist(), [2, 1, 2])
        self.assertEqual(bands.loc[("J38", 1), ["edu_n", "exp_n", "joint", "in_band"]].tolist(), [1, 1, 0, 0])
        self.assertTrue(pd.isna(bands.at[("J38", 1), "in_combo"]))
        scope = frames["pay_scope"].query("job_family == 'J44' and query_segment == 'all'")
        self.assertEqual(scope.set_index("city").n.to_dict(), {"all": 3, "a": 2})
        with self.assertRaises(AssertionError):
            cases.pay_cells(d, [0, 0, 1, 1, 1, 1], "a")

    def test_balance_changes_support_and_excludes_one_sided_blocks(self):
        blocks = pd.DataFrame([
            ("a", "S2", "J44", 10, 9, 2), ("a", "S2", "J38", 20, 12, 0),
            ("b", "S2", "J44", 9, 20, 4), ("b", "S2", "J38", 11, 10, 3),
            ("c", "S1", "J44", 20, 20, 10), ("c", "S3", "J38", 20, 20, 10),
        ], columns=["city", "query_segment", "job_family", "high", "combo", "joint"])
        for key, expected in [("high", 20), ("combo", -10)]:
            result = cases.balanced_rates(blocks.iloc[::-1], key, 10)
            self.assertEqual((result["blocks"], result["weight"]), (1, 10))
            self.assertAlmostEqual(result["gap_pp"], expected)
            empty = cases.balanced_rates(blocks, key, 11)
            self.assertEqual((empty["blocks"], empty["weight"]), (0, 0))
            self.assertTrue(np.isnan(empty["gap_pp"]))


class Real(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        buf = io.StringIO()
        with redirect_stdout(buf), threadpool_limits(1):
            cases.main()
        cls.log = buf.getvalue()
        cls.frames = read_frames(cls.log)

    def test_privacy(self):
        self.assertNotRegex(self.log, r"company_\d+|[A-Fa-f0-9]{32}[a-zA-Z]{2}")
        for t in self.frames.values():
            self.assertFalse({"company", "job_title", "index"} & set(t))

    def test_pair_and_support(self):
        p = self.frames["pairs"]
        self.assertEqual(len(p), 124)
        first = p.iloc[0]
        self.assertEqual(
            (first.x, first.y, first.gap_pp_rank, first.D_rank), ("63c630be", "df25af9b", 1, 3)
        )
        self.assertAlmostEqual(p.gap_pp.median(), 7.43747105)
        self.assertTrue((p.x < p.y).all() and not p.duplicated(["x", "y"]).any())
        np.testing.assert_allclose(p.D, p[["pay", "exp", "edu", "sector"]].mean(axis=1))
        v = self.frames["balance"].set_index("minimum").loc[10]
        self.assertEqual((v.blocks, v.kept_a, v.kept_b), (8, 635, 357))
        self.assertAlmostEqual(v.balanced, 0.579832316)
        self.assertIn("同主族近薪对数、学历距离首对 112", self.log)
        groups = self.frames["pair_groups"]
        self.assertEqual((len(groups), groups.codes.sum(), groups.pairs.sum()), (53, 136, 124))
        self.assertTrue((groups.pairs == groups.codes * (groups.codes - 1) // 2).all())

    def test_threshold_subset_missing_and_equality(self):
        v = self.frames["targets"].set_index(["tag", "city"])
        self.assertTrue((v.floor <= v.mid).all() and (v.mid <= v.both).all())
        self.assertTrue(v.midrate.isna().equals(v.both.eq(0)))
        self.assertTrue(v.lowrate.isna().equals(v.both.eq(0)))
        self.assertEqual(v.loc[("甲", "K115"), ["both", "mid", "floor"]].tolist(), [92, 62, 23])
        self.assertEqual(v.loc[("乙", "全部"), ["both", "mid", "floor"]].tolist(), [3, 1, 0])
        self.assertEqual(v.loc[("甲", "R892"), "lowrate"], 0)
        self.assertTrue(pd.isna(v.loc[("乙", "V449"), "lowrate"]))
        i = self.frames["intervals"]
        self.assertEqual(
            i.query("tag=='甲' and city=='K115' and salary_min_k==10 and salary_max_k==15").n.item(), 22
        )

    def test_title_mode_and_largest_common_layer(self):
        p = self.frames["profiles"].set_index("tag").loc["丙"]
        self.assertEqual((p.code, p.n, p.main, p.city, p.nc, p.high), ("4453098d", 84, 82, "K115", 30, 55))
        joint = self.frames["joint"].query("tag == '丙'").set_index(cases.BASE).n
        combo = (cases.BA, cases.EXP)
        self.assertEqual((joint.sum(), joint.max(), joint[joint == joint.max()].index.tolist()), (84, 35, [combo]))
        layers = self.frames["layers"].query("scope == 'all'").set_index(cases.BASE)
        self.assertEqual((len(layers), layers.weight.sum()), (16, 1043))
        self.assertEqual(layers.index[layers.weight == layers.weight.max()].tolist(), [combo])
        self.assertEqual(layers.loc[combo, ["J44", "J38", "weight"]].tolist(), [330, 227, 227])
        local = self.frames["city_layers"].set_index(cases.BASE + ["city"])
        self.assertEqual(local.loc[(*combo, p.city), ["J44", "J38", "weight"]].tolist(), [56, 22, 22])

    def test_pay_bands_both_denominators(self):
        bands = self.frames["pay_bands"]
        self.assertTrue((bands.joint <= bands[["edu_n", "exp_n"]].min(axis=1)).all())
        np.testing.assert_allclose(bands.in_band, bands.joint / bands.band_n)
        np.testing.assert_allclose(bands.in_combo, bands.joint / bands.combo_n)
        for f, n, high, combo, hit in [("J44", 1718, 867, 330, 207), ("J38", 3344, 915, 227, 108)]:
            part = bands[bands.job_family == f]
            self.assertEqual((part.band.nunique(), part.band_n.sum(), part.joint.sum()), (10, n, combo))
            self.assertTrue(part.combo_n.eq(combo).all())
            top = part.loc[part.band.idxmax()]
            self.assertEqual((top.market_min, top.band_n, top.joint), (20, high, hit))

    def test_pay_scope_and_city_reset(self):
        cols = ["n", "high", "combo", "joint"]
        blocks = self.frames["pay_blocks"]
        scope = self.frames["pay_scope"].set_index(["city", "query_segment", "job_family"])
        for (city, segment, family), row in scope.iterrows():
            b = blocks[blocks.job_family == family]
            if city != "all":
                b = b[b.city == city]
            if segment != "all":
                b = b[b.query_segment == segment]
            self.assertEqual(row[cols].tolist(), b[cols].sum().tolist())
        self.assertEqual(scope.loc[("all", "S2", "J44"), cols].tolist(), [1718, 867, 330, 207])
        for s, counts in [("S1", [704, 218, 38, 23]), ("S2", [1511, 378, 151, 66]),
                          ("S3", [1129, 319, 38, 19]), ("all", [3344, 915, 227, 108])]:
            self.assertEqual(scope.loc[("all", s, "J38"), cols].tolist(), counts)
        for s, f, combo, hit in [("all", "J44", 56, 46), ("all", "J38", 25, 13),
                                 ("S2", "J44", 56, 46), ("S2", "J38", 22, 10), ("S3", "J38", 3, 3)]:
            self.assertEqual(scope.loc[("K115", s, f), ["combo", "joint"]].tolist(), [combo, hit])

    def test_pay_balance_and_neighbors(self):
        t = self.frames["pay_balance"].set_index(["denominator", "minimum"])
        cols = ["blocks", "weight", "kept44", "kept38"]
        self.assertEqual(t.loc[("high", 10), cols].tolist(), [9, 378, 851, 378])
        self.assertEqual(t.loc[("combo", 10), cols].tolist(), [7, 133, 275, 133])
        self.assertAlmostEqual(t.at[("high", 10), "gap_pp"], 7.5650484)
        self.assertAlmostEqual(t.at[("combo", 10), "gap_pp"], 20.05203114)
        self.assertAlmostEqual(t.at[("high", 20), "gap_pp"], 6.73688864)
        self.assertIn("d_salary 前八交集 ['J03', 'J05', 'J08', 'J21', 'J37']", self.log)
        self.assertIn("d_education 前八交集 []", self.log)
        checks = self.frames["neighbor_checks"].set_index(["metric", "k"])
        self.assertEqual(checks.at[("d_salary", 12), "count"], 10)
        self.assertEqual(checks.at[("d_education", 18), "count"], 0)
        self.assertEqual(checks.at[("d_education", 19), "shared"], "J08")

    def test_repool_and_mask(self):
        z = self.frames["overlap"]
        fixed = z[z.scope == "fixed"].iloc[0]
        self.assertEqual((fixed.k44, fixed.k38, fixed.weight), (681, 511, 427))
        self.assertAlmostEqual(fixed.gap, 3.097534507)
        g = self.frames["city_layers"]
        self.assertEqual((len(g), g.weight.sum(), (g.gap < 0).sum()), (26, 426, 8))
        self.assertAlmostEqual(g.contribution.sum(), 2.869893599)
        matrix = self.frames["matrix"]
        self.assertEqual((len(matrix), matrix[["J44", "J38"]].min(axis=1).lt(10).sum()), (56, 30))
        self.assertTrue(z.gap.isna().equals(z.weight.lt(30)))

    def test_city_pool_uses_same_rows(self):
        fixed = self.frames["fixed"].set_index(cases.BASE)
        detail = self.frames["city_layers"].groupby(cases.BASE)
        for family in cases.FAMILIES:
            np.testing.assert_array_equal(fixed[family], detail[family].sum())
            col = "mu_" + family
            total = self.frames["city_layers"].eval(f"{col} * {family}")
            np.testing.assert_allclose(fixed[col] * fixed[family], total.groupby(detail.ngroup()).sum())
        np.testing.assert_array_equal(fixed.by_city, detail.weight.sum())
        changed = fixed[fixed.weight != fixed.by_city]
        self.assertEqual(changed[["weight", "by_city"]].values.tolist(), [[118, 117]])
        grid = self.frames["grid"]
        self.assertEqual((len(grid), grid.shown.sum()), (490, 56))
        self.assertEqual(grid.loc[grid.shown, "reason"].value_counts().to_dict(),
                         {"达标": 26, "J44不足10": 17, "J38不足10": 9, "双方不足": 4})

    def test_log_decomposition(self):
        z = self.frames["terms"].set_index("term").log_points
        self.assertAlmostEqual(np.expm1(z.sum()), 0.272750942)
        self.assertAlmostEqual(np.expm1(z.job_family), 0.025410655)
        models = self.frames["models"].set_index("model")
        self.assertEqual(models.loc["shared", ["n", "firms", "n44", "n38"]].tolist(),
                         [106363, 80117, 1860, 1568])
        self.assertAlmostEqual(models.at["base", "effect"], np.expm1(z.job_family))

    def test_industry_scope_and_thresholds(self):
        t = self.frames["sharing"].set_index("scope")
        self.assertEqual(t.loc["S2", ["blocks", "weight", "shared", "unique_codes", "focus_blocks"]].tolist(),
                         [10, 1988, 87, 44, 2])
        self.assertAlmostEqual(t.at["core", "without_J10"], 0.09615288)
        parts = self.frames["thresholds_part"].set_index("part")
        self.assertEqual(parts.loc[["top", "other"], ["n", "firms", "degree", "exp3"]].values.tolist(),
                         [[50, 49, 48, 34], [34, 34, 33, 21]])
        self.assertIn("主要行业与其余行业企业交集 0", self.log)
        offers = self.frames["offers"].query("job_family == 'J38'").set_index("scenario")
        self.assertEqual(offers.loc[["no_industry", "S2"], ["families", "base_rank", "rank"]].values.tolist(),
                         [[51, 2, 1], [43, 2, 4]])

    def test_city_and_firm_sets(self):
        t = self.frames["nation"].set_index("city")
        self.assertEqual(t.nearest.to_dict(), {"Y633": "S542", "S542": "Y633"})
        self.assertIn("记录 84 84 83 企业 83 83 82", self.log)
        h = self.frames["eligibility"]
        self.assertEqual(h.firms.sum(), 83)
        self.assertTrue(((h.m10 <= h.m5) & (h.m5 <= h.m1)).all())
        for v in self.frames["support"].itertuples():
            mask = h[f"m{v.minimum}"]
            self.assertEqual(h.firms[mask >= 1].sum(), v.eligible)
            self.assertEqual(h.firms[mask == 2].sum(), v.paired)
        self.assertEqual(self.frames["support"].paired.tolist(), [15, 14, 13])
        base = self.frames["support"].set_index("minimum").loc[5]
        self.assertEqual(base[["eligible", "external_rows", "paired_rows", "codes"]].tolist(),
                         [68, 69, 14, 109])
        np.testing.assert_allclose(base[["outside_gap", "external", "internal"]],
                                   [0.46179609, 0.66471852, 0.14650723])


if __name__ == "__main__":
    unittest.main(verbosity=2)
