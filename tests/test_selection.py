"""检查未归族、跨城稀有编码和共同查询段对照的分母与边界。"""
from importlib import import_module
from itertools import combinations
from pathlib import Path
import sys
import unittest

import numpy as np
import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "analysis"))
from audit_lib import OUT

selection = import_module("21_selection_bias")
rare = import_module("22_rare_validation")
segment = import_module("23_segment_support")


def audit(name):
    return pd.read_csv(OUT / ("audit_" + name + ".csv"))


class Methods(unittest.TestCase):
    def test_vote_respects_both_boundaries(self):
        raw = pd.DataFrame(dict(city=["X","X","X","Y"], batch=["B","B","C","C"],
                                job_title=["a","u","b","a"]))
        mapped = pd.Series({"a":"A","b":"B"})
        result = selection.votes(raw, mapped)
        np.testing.assert_array_equal(result, [[1,0],[1,0],[0,1],[1,0]])

    def test_bounds_against_exhaustive_subsets(self):
        known = [3., 5.]
        for pool in [[], [4.], [1., 2., 2., 5., 12.]]:
            means = [np.mean([*known, *subset]) for n in range(len(pool)+1)
                     for subset in combinations(pool, n)]
            np.testing.assert_allclose(selection.bounds(known, pool), [min(means), max(means)])
        with self.assertRaises(ValueError):
            selection.bounds([], [2])

    def test_pairs_require_different_cities_and_firms(self):
        d = pd.DataFrame(dict(job_title=["x"]*4+["y"], job_family=["a","a","b",None,"a"],
                              city=["A","A","B","C","D"], company=["u","v","u","u","w"],
                              query_segment=["1","2","2","1","1"]))
        pairs = rare.comparisons(d)
        self.assertEqual(len(pairs), 2)
        self.assertEqual(pairs.both.sum(), 1)
        self.assertTrue(pairs[pairs.both].same_segment.all())

    def test_local_permutations_preserve_cells(self):
        d = pd.DataFrame({"block":["B","A","A","B","C"]}, index=[10,20,30,40,50])
        for perm in rare.shuffles(d, ["block"], np.random.default_rng(42)):
            np.testing.assert_array_equal(np.sort(perm), np.arange(len(d)))
            np.testing.assert_array_equal(d.block, d.block.iloc[perm])

    def test_multiclass_loss_includes_unseen_outcome(self):
        train = pd.DataFrame(dict(anchor=["A","A","B"], field=["u","v","u"]))
        test = pd.DataFrame(dict(field=["u","w"]))
        result = rare.brier_matrix(train, test, "field", ["A","B"])
        np.testing.assert_allclose(result, [[.5, 0], [1.5, 2]])

    def test_common_blocks_and_cancellation(self):
        n = np.array([[10,10],[10,10],[0,8]])
        profile = np.array([[[1,0],[0,1]],[[0,1],[1,0]],[[0,0],[1,0]]])
        hist = np.tile(profile*n[...,None], (1,1,4))
        pair = segment.compare(n, hist, 0, 1, 10)
        self.assertEqual(pair["balanced"], 0)
        self.assertEqual(pair["within"], 1)
        trio = segment.compare(n, hist, 0, 1, 10, [0,1,2])
        self.assertEqual(trio["weight"], 0)
        self.assertTrue(np.isnan(trio["balanced"]))


class Reports(unittest.TestCase):
    def test_selection_denominators(self):
        d = audit("selection")
        np.testing.assert_array_equal(d.assigned + d.few + d.split, d.n)
        self.assertTrue(d.groupby("field").n.sum().eq(323315).all())
        self.assertTrue(d.groupby("field").assigned.sum().eq(294166).all())
        np.testing.assert_allclose(d.groupby("field").missing_share.sum(), 1)
        scenarios = audit("selection_scenarios").set_index("scenario")
        self.assertEqual(scenarios.loc["strict","n"], audit("h3_stability").set_index(
            "scenario").loc["strict_vote","common_n"])
        self.assertEqual(scenarios.loc["no_single","n"],
                         294166 - d.loc[d.value=="single","assigned"].item())

    def test_tighter_candidates_never_widen_bounds(self):
        b = audit("selection_bounds")
        for _, group in b.groupby(["metric","family"]):
            s = group.set_index("rule").loc[["any_missing","one_vote","two_votes"]]
            self.assertTrue(s.optional.is_monotonic_decreasing)
            self.assertTrue(s.lo.is_monotonic_increasing and s.hi.is_monotonic_decreasing)
            self.assertTrue(((s.lo<=s["mean"]) & (s["mean"]<=s.hi)).all())

    def test_rare_and_transfer(self):
        d = audit("rare_repeat")
        self.assertTrue((d.both <= d.pairs).all())
        self.assertTrue(d.groupby("same_segment").agreement.nunique().eq(1).all())
        t = audit("single_transfer")
        self.assertTrue((t.assigned <= t.eligible).all())
        self.assertTrue(t.groupby(["source","outcome"]).loss.nunique().eq(1).all())
        np.testing.assert_allclose(t.gain_vs_block, 1 - t.loss/t.block_loss, atol=1e-7)
        # 在行业内部置乱，BC 行业预测的总损失按构造不应改变。
        q = t[(t.source=="BC") & (t.control=="industry") & (t.outcome=="company_type")]
        self.assertAlmostEqual(q.relative_gain.item(), 0)

    def test_comparability_and_reference(self):
        d = audit("segment_pairs")
        self.assertTrue(d.groupby("minimum").size().eq(1275).all())
        self.assertTrue(d.loc[d.blocks.eq(0), ["balanced","within"]].isna().all().all())
        supported = d[d.blocks.gt(0)]
        self.assertTrue((supported.balanced <= supported.within+1e-7).all())
        counts = d.pivot(index=["family_a","family_b"], columns="minimum", values="blocks")
        self.assertTrue((counts.diff(axis=1).iloc[:,1:]<=0).all().all())
        draws = audit("segment_resampling")
        np.testing.assert_allclose(draws.gap, draws.d38-draws.d03, atol=2e-8)
        self.assertEqual((draws.method=="firm").sum(), 500)

    def test_model_bridge(self):
        models = audit("segment_models").set_index(["pay","model"])
        original = audit("q3_contrast").set_index("model")
        for pay, model, base in [("all","city","base"), ("monthly","city","monthly"),
                                 ("monthly","shared","shared_segment_monthly")]:
            for key in ["effect","lo","hi"]:
                self.assertAlmostEqual(models.loc[(pay,model),key], original.loc[base,key])
        for row in audit("segment_interaction").itertuples():
            prefix = "shared_" if row.scope=="shared" else ""
            x = models.loc[(row.pay,prefix+"repeat"),"effect"]
            y = models.loc[(row.pay,prefix+"single"),"effect"]
            self.assertAlmostEqual(row.ratio, (1+x)/(1+y)-1)

    def test_nearest_cities_do_not_share_all_family_segments(self):
        from enrich import load_enriched
        d = load_enriched()
        focus = d[d.job_family.eq("J31") & d.city.isin(["Y633", "S542"])]
        counts = focus.edu_level.ge(4).groupby([focus.city, focus.query_segment]).agg(["sum", "size"])
        self.assertEqual(counts.to_dict("index"), {
            ("Y633", "S1"): {"sum": 20, "size": 212},
            ("Y633", "S3"): {"sum": 91, "size": 216},
            ("S542", "S1"): {"sum": 31, "size": 217},
        })

    def test_cohire_nested_and_company_deduplication(self):
        table = audit("segment_cohire")
        for field in ["same_city", "same_segment"]:
            self.assertTrue((table.same_block <= table[field]).all())
            self.assertTrue((table[field] <= table.anywhere).all())
        from enrich import load_enriched
        d = load_enriched()
        focus = d[d.job_family.isin(["J32","J37"])]
        row = table.set_index(["family_a","family_b"]).loc[("J32","J37")]
        for field, keys in [("same_city", ["city"]), ("same_segment", ["query_segment"]),
                            ("same_block", ["city","query_segment"])]:
            groups = focus.groupby(["company"]+keys).job_family.nunique()
            self.assertEqual(row[field], groups[groups==2].index.get_level_values("company").nunique())
