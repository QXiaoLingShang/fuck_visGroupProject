"""第五问的行业和跨职位对照。独立核对企业分母、去重及对照交集。"""
from importlib import import_module
from pathlib import Path
import sys
import unittest

import numpy as np
import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "analysis"))
from audit_lib import OUT
from enrich import load_enriched
from tools.exports import read_app_data

structure = import_module("26_q5_structure")
quotes = import_module("27_q5_internal")


def table(name):
    return pd.read_csv(OUT / ("q5_" + name + ".csv"), dtype={"title": str})


class DesignTests(unittest.TestCase):
    def test_vote_and_unassigned(self):
        d = pd.DataFrame(dict(company=list("AAABC"), sector=list("XXXYY"),
                              job_family=["J1","J1","J2","J2",None]))
        labels, tally = structure.matrices(d, pd.Index(["X","Y"]), pd.Index(["J1","J2"]))
        np.testing.assert_allclose(tally(labels), [[.5,.5],[0,1]])
        np.testing.assert_allclose(tally(labels[::-1]), [[0,1],[.5,.5]])

    def test_shared_name_needs_two_separate_owners_per_sector(self):
        d = pd.DataFrame(dict(company=list("AABCDEF"), sector=list("XXXYYZZ"),
                              job_title=["x","x","x","x","x","x","y"]))
        for stratify in (True, False):
            hits = structure.replicated_counts(d, pd.Index(list("XYZ")), np.random.default_rng(2), 5, stratify)
            self.assertEqual(hits[0].sum(), 1)
            self.assertEqual(hits[0,0,1], 1)
            self.assertTrue((hits.sum(axis=(1,2)) == 1).all())

    def test_family_and_code_exclusion(self):
        d = pd.DataFrame(dict(city="C", company_type="I", education="D", experience="E",
                              company=list("AAAAAB"), job_title=list("xxxyzq"),
                              job_family=list("112121"), log_pay=[1.,2.,3.,4.,5.,9.]))
        gap = quotes.internal(d, quotes.CELL, "job_title", "log_pay")
        self.assertAlmostEqual(gap.iloc[0], 1.-4.5)
        self.assertTrue(pd.isna(gap.iloc[-1]))
        # 同族 y 和同码异族 x 都不能进入跨族对照。
        compare = quotes.other_family(d)
        self.assertAlmostEqual(compare.iloc[0], 1.-5.)
        self.assertAlmostEqual(compare.iloc[2], 3.-4.)
        self.assertTrue(pd.isna(compare.iloc[-1]))

    def test_one_owner_has_no_leave_one_out_range(self):
        d = pd.DataFrame(dict(job_title=["x","x"], company=["A","A"], delta=[.4,-.4]))
        t = quotes.summarize(d,"job_title","delta").loc["x"]
        self.assertEqual(t.matched, 1)
        self.assertTrue(pd.isna(t.drop_lo) and pd.isna(t.drop_hi))
        self.assertEqual(t.gap, 0.)


class DataTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        d = load_enriched()
        cls.d = d[d.query_segment.notna() & ~d.is_parttime].copy()
        cls.web = read_app_data("structure.js","JOBVIS_STRUCTURE")

    def test_web_block_labels(self):
        sectors = self.d.groupby("company").company_type.transform("nunique")
        clean = self.d.loc[sectors.eq(1)]
        actual = list(zip(self.web["blockCities"], (seg for seg, _ in self.web["blocks"]), strict=True))
        self.assertEqual(actual, sorted(clean.groupby(["city", "query_segment"]).groups))

    def test_web_common_block_weights_and_shares(self):
        for scope in ("core","S2"):
            blocks = [block for seg,block in self.web["blocks"] if scope=="core" or seg=="S2"]
            for pair, row in self.web["pairs"][scope].items():
                left,right = pair.split("|")
                count = weight = total = 0
                for block in blocks:
                    if left not in block or right not in block:
                        continue
                    n,x = block[left]
                    m,y = block[right]
                    count += 1
                    weight += min(m,n)
                    total += min(m,n)*sum(min(x[k],y[k]) for k in x.keys() & y.keys())
                self.assertEqual([count,weight],row[:2])
                self.assertAlmostEqual(total/weight,row[2],delta=3e-7)

    def test_web_internal_thresholds_and_specialization(self):
        paired = table("internal_paired")
        for (seg,minimum),group in paired.groupby(["segment","minimum"]):
            choices = self.web["quotes"][seg]
            for floor in (5,10,20):
                ids = {k for k,q in choices.items() if q["match"].get(str(minimum),{}).get("matched",0)>=floor}
                self.assertEqual(ids,set(group.loc[group.matched.ge(floor),"title"]))
            for row in group[group.title.isin(choices)].itertuples():
                exported = choices[row.title]["match"][str(minimum)]
                self.assertEqual(exported["matched"], row.matched)
                self.assertEqual((exported["gap"],exported["external"]), (row.gap,row.external))
        for r in table("title_specialization").itertuples():
            self.assertEqual(self.web["title"][r.title], [r.excess,r.rank,r.firms])

    def test_structure_margins(self):
        for scope in ["core","S2"]:
            g = table("structure_"+scope)
            for key, name in [("sector","sectors"),("job_family","specialization")]:
                x = table(name).query("scope == @scope").set_index(key)
                grouped = g.groupby(key)
                for field in ["mass","expected"]:
                    np.testing.assert_allclose(grouped[field].sum().reindex(x.index),x.mass,rtol=2e-7)
                tv = (g.mass-g.expected).abs().groupby(g[key]).sum()/(2*x.mass)
                np.testing.assert_allclose(tv.reindex(x.index), x.tv, atol=1e-7)
                np.testing.assert_allclose(x.tv - x.null, x.excess, atol=1e-7)
        titles = table("title_specialization")
        self.assertTrue(titles.title.is_unique)
        self.assertTrue((titles.firms >= 30).all() and (titles.mass >= titles.firms).all())

    def test_shared_blocks_and_direct_count(self):
        pairs = table("sharing")
        self.assertTrue(pairs.overlap.between(0,1).all())
        self.assertTrue((pairs.hit_blocks <= pairs.blocks).all())
        self.assertTrue((pairs.hit_blocks <= pairs.shared).all())
        d = self.d
        single = d[d.groupby("company").company_type.transform("nunique").eq(1)]
        for a,b in [("BLfSmG","CbBLwi"), ("fvIHbx","oAXCMx")]:
            x = single[single.company_type.isin(["type_"+a, "type_"+b])]
            blocks = shared = weight = 0
            for _, part in x.groupby(["city","query_segment"]):
                n = part.dropna(subset=["job_family"]).groupby("company_type").company.nunique()
                if len(n) < 2 or n.min() < 10:
                    continue
                blocks += 1
                weight += n.min()
                c = part.groupby(["job_title","company_type"]).company.nunique().unstack(fill_value=0)
                shared += c.ge(2).all(axis=1).sum()
            row = pairs.query("scope=='core' and left==@a and right==@b").iloc[0]
            self.assertEqual((row.blocks,row.shared,row.weight), (blocks,shared,weight))

    def test_all_eligible_titles_and_thresholds(self):
        all_codes = table("internal_title")
        paired = table("internal_paired")
        keys = ["company","city","company_type","education","experience"]
        for scope, part in self.d.groupby("query_segment"):
            supported = part[part.groupby(keys).job_title.transform("nunique").gt(1)]
            n = supported.groupby("job_title").company.nunique()
            rows = all_codes[all_codes.segment.eq(scope)]
            self.assertEqual(len(rows),len(n))
            self.assertTrue(rows.title.is_unique)
            np.testing.assert_array_equal(sorted(n), sorted(rows.matched))
        pivot = paired.pivot(index=["segment","title"], columns="minimum",values="matched").fillna(0)
        total = all_codes.set_index(["segment","title"]).matched.reindex(pivot.index)
        self.assertTrue((total>=pivot[1]).all())
        self.assertTrue((pivot[1]>=pivot[5]).all() and (pivot[5]>=pivot[10]).all())
        self.assertTrue((paired.matched<=paired.firms).all())
        for t in [all_codes,paired]:
            self.assertTrue(t.loc[t.matched.eq(1),["drop_lo","drop_hi"]].isna().all().all())
            self.assertTrue(t.coverage.between(0,1).all())

    def test_direct_recompute_matched_title(self):
        d = self.d[self.d.query_segment.eq("S2")].copy()
        d["pay"] = np.log(d.salary_mid_k)
        keys = ["city","company_type","education","experience"]
        paired = table("internal_paired").query("segment=='S2' and minimum==5").set_index("title")
        for code in ["4453098d","5ddcf5a1","0267d6bf"]:
            t = d[d.job_title.str.startswith(code)]
            self.assertEqual(t.job_title.nunique(),1)
            other = d[~d.company.isin(t.company)]
            ext = other.groupby(keys+["company"]).pay.mean().groupby(level=keys).agg(["mean","size"])
            inside = d[~d.job_title.isin(t.job_title)].groupby(keys+["company"]).pay.mean()
            use = t.join(ext[ext["size"]>=5],on=keys,how="inner").join(
                inside.rename("own"),on=keys+["company"],how="inner")
            row = paired.loc[code]
            self.assertEqual(row.matched,use.company.nunique())
            for col, expected in [("own",row.gap),("mean",row.external)]:
                diff = (use.pay-use[col]).groupby(use.company).mean()
                self.assertAlmostEqual(np.expm1(diff.mean()),expected,places=7)


if __name__ == "__main__":
    unittest.main()
