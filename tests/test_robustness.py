"""独立检查统计复算的分母、聚类层级、空白格和跨场景族匹配。"""
from importlib import import_module
from pathlib import Path
import sys
import unittest

import numpy as np
import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "analysis"))
from audit_lib import OUT, score
from enrich import valid_votes

family = import_module("18_family_stability")
checks = import_module("19_assumption_checks")
models = import_module("20_model_uncertainty")


def audit(name):
    return pd.read_csv(OUT / ("audit_" + name + ".csv"))


class Methods(unittest.TestCase):
    def test_vote_excludes_self_and_all_identical_titles(self):
        titles = np.array([4, 4, 7, 4, 4])
        own = np.array([0, 0, 1, 0, 0])
        np.testing.assert_array_equal(family.masked_votes(titles, own, 2), [-1, -1, 0, -1, -1])
        self.assertTrue(valid_votes(2, 4))
        self.assertFalse(valid_votes(2, 4, strict=True))
        self.assertFalse(valid_votes(1, 1))

    def test_matching_does_not_depend_on_family_numbers(self):
        rows = list(family.overlap(["X", "X", "Y", None], ["Y", None, "X", "Y"]))
        a, b = rows
        self.assertEqual(a["candidate"], "Y")
        self.assertAlmostEqual(a["jaccard"], 1/3)
        self.assertEqual(b["candidate"], "X")
        self.assertEqual(b["jaccard"], 1)

    def test_gap_ties_and_sparse_support(self):
        np.testing.assert_array_equal(checks.gap([8, 1, 5, 4]), [1, 3])
        data = pd.DataFrame(dict(city=["A"]*3, job_family=["X"]*3, salary_mid_k=[4,5,6],
                                 edu_level=[0,1,2], exp_level=[1]*3))
        self.assertEqual(list(checks.adjacent(data, "edu_level", "exp_level"))[0]["weight"], 0)

    def test_direct_contrast_cluster_se(self):
        # 配对企业共享相同的报价倍数。企业聚类后，直接差的标准误应为零。
        frame = pd.DataFrame(dict(company=["a","a","b","b","c","c"],
                                  job_family=["J44","J38"]*3, salary_mid_k=[6,3,14,7,22,11]))
        c = models.contrast(frame, "toy", ["job_family"])
        self.assertAlmostEqual(c["effect"], 1)
        self.assertAlmostEqual(c["log_se"], 0)
        frame.company = range(len(frame))
        self.assertGreater(models.contrast(frame, "toy", ["job_family"])["log_se"], 0)

    def test_score_degenerate_inputs(self):
        with self.assertRaises(ValueError):
            score(np.ones((4, 5)))


class Reports(unittest.TestCase):
    def test_real_and_shuffled_denominators(self):
        d = audit("h3_holdout")
        self.assertFalse(d.duplicated(["city", "batch", "shuffle"]).any())
        for col in ["clean", "eligible"]:
            self.assertTrue(d.groupby(["city", "batch"])[col].nunique().eq(1).all())
        self.assertTrue((d.hits <= d.accepted).all() and (d.accepted <= d.eligible).all())
        s = d[d.shuffle <= 0]
        self.assertTrue((s.eligible + s.unmapped == s.clean).all())
        self.assertTrue((s.agree <= s.both).all() and (s.both <= s.unmapped).all())
        self.assertEqual(d[d.shuffle == 0].clean.sum(), 323315)
        self.assertEqual(audit("h3_segments").iloc[0].ari, 1)

    def test_matches_and_sensitivity(self):
        d = audit("h3_matches")
        self.assertTrue(d.groupby("scenario").family.nunique().eq(51).all())
        np.testing.assert_allclose(d.shared / (d.n + d.candidate_n - d.shared), d.jaccard, atol=1e-8)
        self.assertTrue(d.loc[d.scenario.eq("base"), "jaccard"].eq(1).all())
        self.assertEqual(set(d.scenario), set(family.SCENARIOS))
        self.assertEqual(audit("h2_specs").iloc[0].overlap, len(checks.TIER1_CITIES))

    def test_bootstrap_and_baseline(self):
        table = audit("q5_bootstrap")
        for spec, d in table.groupby("scenario"):
            self.assertAlmostEqual(d["first"].sum(), 1)
            self.assertAlmostEqual(d.top10.sum(), 10)
            self.assertTrue((d.rank_lo <= d["median"]).all() and (d["median"] <= d.rank_hi).all())
            self.assertTrue(d.draws.eq(models.DRAWS).all())
            ref = audit("rank_scenarios").set_index("scenario").loc[spec]
            self.assertEqual(d.loc[d["rank"].idxmin(), "family"], ref["first"])
        self.assertTrue(audit("leave_city").omitted.is_unique)

    def test_downstream_matches_original_models(self):
        effects = audit("h3_effects").set_index("scenario")
        self.assertEqual(set(effects.index), set(family.SCENARIOS))
        matches = audit("h3_matches").pivot(index="scenario", columns="family", values="candidate")
        for suffix in ["03", "38", "44"]:
            self.assertTrue(effects["match"+suffix].equals(matches.loc[effects.index, "J"+suffix]))
        distances = pd.read_csv(OUT / "q1_family_distance.csv").set_index(["family_a", "family_b"])
        for suffix in ["03", "38"]:
            self.assertAlmostEqual(effects.loc["base", "d"+suffix],
                                   distances.loc[("J"+suffix, "J44"), "d_overall"], places=4)
        base = audit("q3_contrast").set_index("model").loc["base"]
        for key in ["effect", "lo", "hi"]:
            self.assertAlmostEqual(effects.loc["base", key], base[key])
        resampling = audit("h2_resampling")
        self.assertEqual(len(resampling[resampling.method == "bootstrap"]), checks.DRAWS)
        self.assertTrue((audit("q5_gap").lo <= audit("q5_gap").hi).all())

    def test_contrasts_and_support(self):
        d = audit("q3_contrast")
        self.assertTrue((d.lo <= d.effect).all() and (d.effect <= d.hi).all())
        result = audit("q3_overlap")
        self.assertTrue(result.loc[result.weight < 30, ["gap", "lo", "hi"]].isna().all().all())
        base = result[(result.scope == "all") & (result.fields == "edu_level+exp_level")].iloc[0]
        self.assertEqual(base.weight, 1043)
        self.assertAlmostEqual(base.gap, 2.02, places=2)
