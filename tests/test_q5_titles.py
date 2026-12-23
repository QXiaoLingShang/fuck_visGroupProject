"""独立核对命名分散与原始编码报价，尤其检查目标企业泄漏及分母变化。"""
from importlib import import_module
from itertools import combinations
from pathlib import Path
import sys
import unittest

import numpy as np
import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "analysis"))
from audit_lib import OUT
from enrich import load_enriched
from tools.exports import read_app_data

titles = import_module("25_q5_title_checks")


class NameOverlapTests(unittest.TestCase):
    def test_equal_firm_coverage_handles_multiple_tags(self):
        d = pd.DataFrame(dict(job_title="x", company=list("AAABCD"), city=list("XXYXZY")))
        for firms in [1, 2, 4]:
            expected = [d.loc[d.company.isin(p), "city"].nunique()
                        for p in combinations(d.company.unique(), firms)]
            actual = titles.expected_categories(d, "city", firms).item()
            self.assertAlmostEqual(actual, np.mean(expected))
        with self.assertRaises(ValueError):
            titles.expected_categories(d, "city", 5)

    def test_missing_probability_matches_enumeration(self):
        # A 的两个不同名称各占一半。重复发布和未归族行均不增加企业数。
        d = pd.DataFrame(dict(company=list("AAABCDE"), job_title=list("xxyxzxy"),
                              job_family=["J"]*6 + [None], city=["X"]*7))
        names = {c: set(p.job_title) for c,p in d.dropna().groupby("company")}
        for peers in (1, 2, 3):
            values = []
            for firm, codes in names.items():
                misses = [all(k not in names[x] for x in others)
                          for k in codes for others in combinations(set(names)-{firm}, peers)]
                values.append(np.mean(misses))
            for local in (True, False):
                rate = titles.missing_name(d, local, peers)
                self.assertAlmostEqual(rate.absent.item(), np.mean(values))
        self.assertTrue(titles.missing_name(d, True, 4).empty)

    def test_no_owner_leakage_and_empty_reference(self):
        # B 在另一城市发布过 x，在当前城市发布其他岗位也不能充当 x 的参考。
        data = pd.DataFrame(dict(city=list("XYXXXX"), company=list("ABBCDC"),
                                 job_title=list("xxyyyz"), log_pay=[10., 4., 50., 2., 6., 4.],
                                 education="u", experience="v", company_type="w"))
        target = data[data.job_title.eq("x")].copy()
        titles.attach_reference(target, data, target[titles.KEY].drop_duplicates(), "peer")
        self.assertEqual(list(target.peer_n), [2, 0])
        self.assertAlmostEqual(target.peer.iloc[0], 10 - (3+6)/2)
        self.assertTrue(np.isnan(target.peer.iloc[1]))
        self.assertEqual(titles.summary(target,"peer",2).matched.item(), 1)
        self.assertTrue(titles.summary(target,"peer",3).empty)


class TitleDataTests(unittest.TestCase):
    match_keys = ["city", "education", "experience", "company_type"]

    @classmethod
    def setUpClass(cls):
        df = load_enriched()
        cls.s = df[~df.is_parttime & df.query_segment.eq("S2")].copy()
        cls.s["log"] = np.log(cls.s.salary_mid_k)
        cls.support = pd.read_csv(OUT/"q5_title_support.csv", dtype={"title":str})
        cls.pairs = pd.read_csv(OUT/"q5_title_peers.csv", dtype={"title":str})

    def test_sample_and_coverage(self):
        firms = self.s.groupby("job_title").company.nunique()
        elig = firms[firms >= 30]
        elig.index = elig.index.str[:8]
        self.assertTrue(elig.index.is_unique)
        breadth = pd.read_csv(OUT/"q5_title_breadth.csv", dtype={"title":str})
        for field in ["cities","industries"]:
            wide = breadth.pivot(index="title", columns="draw_firms", values=field)
            self.assertEqual(set(wide.index),set(elig.index))
            self.assertTrue((wide.diff(axis=1).iloc[:,1:]>=-1e-8).all().all())
            actual = self.support[self.support.minimum.eq(5)].set_index("title")[field]
            self.assertTrue((wide[30] <= actual.reindex(wide.index)+1e-8).all())
        for minimum, part in self.support.groupby("minimum"):
            self.assertEqual(part.set_index("title").firms.to_dict(), elig.to_dict())
            self.assertTrue((part.outside_matched <= part.matched).all())
            self.assertTrue((part.outside_matched <= part.outside).all())
            self.assertTrue((part.matched <= part.firms).all())
            self.assertTrue((part.gap.isna() == part.matched.eq(0)).all())
            self.assertTrue((part.outside_gap.isna() == part.outside_matched.eq(0)).all())
            np.testing.assert_allclose(part.coverage, part.matched/part.firms, atol=1e-8)
        for col in ("matched","outside_matched"):
            counts = self.support.pivot(index="title", columns="minimum", values=col)
            self.assertTrue((counts.diff(axis=1).iloc[:,1:]<=0).all().all())

    def test_browser_title_checks(self):
        data = read_app_data("title-checks.js","JOBVIS_TITLE_CHECKS")
        self.assertEqual(set(data), set(self.support.title))
        titles = read_app_data("enterprise-titles.js","JOBVIS_ENTERPRISE_TITLES")["titles"]
        families = {r["id"]:r["fam"] for r in titles}
        for code, t in data.items():
            self.assertEqual(t["fam"],families.get(code))
            self.assertEqual(len(t["sectors"]),t["industries"])
            self.assertEqual([s[0] for s in t["sectors"][:2]],t["leading"])
            self.assertEqual(sum(s[3] for s in t["sectors"]),t["records"])
            self.assertEqual(sum(g["n"] for g in t["groups"]),t["records"])
            self.assertEqual(t["peer"] is not None,code in set(self.pairs.title))
        for r in self.support.itertuples():
            t = data[r.title]
            self.assertEqual((t["firms"],t["groups"][1]["companies"]),(r.firms,r.outside))
            m = t["match"][str(r.minimum)]
            self.assertEqual(m["matched"],r.matched)
            self.assertAlmostEqual(m["gap"],r.gap,delta=5.1e-8)
            if not r.outside_matched:
                self.assertIsNone(m["outside_gap"])
        for r in self.pairs.itertuples():
            p = data[r.title]["peer"][str(r.minimum)]
            self.assertEqual(p["matched"],r.matched)
            self.assertAlmostEqual(p["gap"],r.gap,delta=5.1e-8)
            self.assertAlmostEqual(p["family_gap"],r.family_gap,delta=5.1e-8)
        breadth = pd.read_csv(OUT/"q5_title_breadth.csv",dtype={"title":str})
        for r in breadth.itertuples():
            span = data[r.title]["span"][str(r.draw_firms)]
            self.assertAlmostEqual(span["industries"],r.industries,delta=5.1e-8)
        for code in self.pairs.title.unique():
            target = self.s[self.s.job_title.str.startswith(code)]
            t = data[code]
            for entry in t["sectors"]:
                industry, firms, degrees, n = entry
                block = target[target.company_type.eq("type_"+industry)]
                self.assertEqual((firms,degrees,n),(block.company.nunique(),block.edu_level.ge(4).sum(),len(block)))
            for i,group in enumerate(t["groups"]):
                part = target[target.company_type.str.removeprefix("type_").isin(t["leading"]).eq(i==0)]
                self.assertEqual(group["degree"],part.edu_level.ge(4).sum())
                self.assertEqual(group["senior"],part.exp_level.ge(4).sum())

    def external_quotes(self, code):
        d = self.s[self.s.job_title.str.startswith(code)].copy()
        self.assertEqual(d.job_title.nunique(), 1)
        other = self.s[~self.s.company.isin(d.company)]
        keys = self.match_keys
        for name, family in [("wide", None), ("peer", "J44"), ("similar", "J03")]:
            ref = other if family is None else other[other.job_family.eq(family)]
            g = ref.groupby(keys+["company"])["log"].mean().groupby(level=keys)
            d = d.join(g.mean().rename(name),on=keys).join(g.size().rename(name+"_n"),on=keys)
        return d

    def test_title_reference_by_direct_exclusion(self):
        for code, paired in self.pairs.groupby("title"):
            d = self.external_quotes(code)
            for row in paired.itertuples():
                ok = d[d.peer_n.ge(row.minimum)]
                self.assertEqual(ok.company.nunique(), row.matched)
                self.assertEqual(row.family_matched, row.matched)
                for field, expected in [("wide",row.gap), ("peer",row.family_gap)]:
                    diff = (ok.log-ok[field]).groupby(ok.company).mean()
                    self.assertAlmostEqual(np.expm1(diff.mean()), expected)
                wide = self.support[(self.support.title==code) & (self.support.minimum==row.minimum)].iloc[0]
                subset = d[d.wide_n.ge(row.minimum)]
                diff = (subset.log-subset.wide).groupby(subset.company).mean()
                self.assertEqual(len(diff), wide.matched)
                self.assertAlmostEqual(np.expm1(diff.mean()), wide.gap)
                self.assertAlmostEqual(diff.gt(0).mean(), wide.higher)
                outside = subset[~subset.company_type.str.removeprefix("type_").isin(wide.leading.split("|"))]
                self.assertEqual(outside.company.nunique(), wide.outside_matched)
                delta = (outside.log-outside.wide).groupby(outside.company).mean()
                self.assertAlmostEqual(np.expm1(delta.mean()), wide.outside_gap)

    def test_reference_composition_on_fixed_targets(self):
        # 同一目标行须同时有全部、J03 和 J44 参照。企业内部对照另取交集。
        for code, count, gaps, internal_count, internal_gaps in [
            ("4453098d", 23, [0.562080, 0.462364, 0.130017], 14, [0.664719, 0.146507]),
            ("5ddcf5a1", 13, [0.272599, 0.218803, -0.072505], 3, [0.249433, 0.012976]),
        ]:
            d = self.external_quotes(code)
            leading = d.groupby("company_type").company.nunique().nlargest(2).index
            self.assertEqual(set(leading), {"type_BLfSmG", "type_CbBLwi"})
            peer = d[d.peer_n.ge(5)]
            outside = peer[~peer.company_type.isin(leading)]
            self.assertEqual(outside.company.nunique(), 1 if code == "4453098d" else 0)
            common = peer[peer.similar_n.ge(5)]
            self.assertTrue(common.company_type.isin(leading).all())
            self.assertEqual(common.company.nunique(), count)

            def compare(rows, fields, expected):
                delta = rows[fields].rsub(rows.log, axis=0).groupby(rows.company).mean()
                np.testing.assert_allclose(np.expm1(delta.mean()), expected, atol=1e-6)

            compare(common, ["wide", "similar", "peer"], gaps)
            keys = self.match_keys + ["company"]
            other_codes = self.s[~self.s.job_title.isin(d.job_title)]
            internal = other_codes.groupby(keys)["log"].mean().rename("internal")
            paired = d[d.wide_n.ge(5)].join(internal, on=keys, how="inner")
            self.assertEqual(paired.company.nunique(), internal_count)
            compare(paired, ["wide", "internal"], internal_gaps)


if __name__ == "__main__":
    unittest.main()
