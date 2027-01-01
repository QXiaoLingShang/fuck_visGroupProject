"""从行级数据复核五题结果和浏览器消费的导出，容差对应 CSV 保存精度。"""
from base64 import b64decode
from itertools import combinations
import unittest

import numpy as np
import pandas as pd

from tools.exports import PROCESSED, ROOT, read_app_data
from enrich import EDU_LEVEL_NAME, load_enriched
from common import load_flagged
from city_lib import MIN_CITY_N, load_d2


def table(name, **kwargs):
    return pd.read_csv(PROCESSED / (name + ".csv"), **kwargs)


def close(actual, expected, decimals):
    np.testing.assert_allclose(actual, expected, rtol=0, atol=0.50001 * 10 ** -decimals)


def fit_effects(rows, fields):
    """交替计算各分类的组内残差均值，独立核对步骤 10 和 13 的哑变量回归。"""
    y = np.log(rows.salary_mid_k.to_numpy())
    residual = y - y.mean()
    codes = {k: pd.factorize(rows[k], sort=True) for k in fields}
    effects = {k: np.zeros(len(levels)) for k, (_, levels) in codes.items()}
    for _ in range(300):
        largest = 0.
        for k, (idx, _) in codes.items():
            delta = np.bincount(idx, weights=residual) / np.bincount(idx)
            effects[k] += delta
            residual -= delta[idx]
            largest = max(largest, abs(delta).max())
        if largest < 1e-10:
            break
    else:
        raise AssertionError("分类效应未收敛")
    return (1 - residual.var() / y.var(), pd.Series(residual, index=rows.index),
            {k: pd.Series(effects[k], index=codes[k][1]) for k in fields})


class EvidenceTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.df = load_enriched()
        cls.core = cls.df.loc[cls.df.job_family.notna()]
        cls.month = cls.core.loc[~cls.core.is_parttime]
        cls.nation = cls.df.loc[cls.df.batch.eq("A") & ~cls.df.batch_a_anomaly]
        cls.bc = cls.df.loc[cls.df.query_segment.notna()]

    def test_scopes_and_cleaning(self):
        flagged = load_flagged()
        self.assertEqual(len(flagged), 430664)
        self.assertEqual(len(self.df), 429086)
        self.assertEqual(len(self.df), (~flagged.flag_any).sum())
        self.assertFalse(self.df[["edu_level", "exp_level", "salary_mid_k"]].isna().any().any())
        self.assertEqual((len(self.nation), self.nation.city.nunique()), (103956, 367))
        self.assertTrue(self.nation.job_family.isna().all())
        self.assertEqual((len(self.core), len(self.month)), (294166, 288727))
        self.assertTrue(self.core.batch.isin(["B", "C"]).all())
        self.assertTrue(self.bc.groupby("city").query_segment.nunique().eq(2).all())
        self.assertEqual(len(self.bc), 323315)
        self.assertEqual(self.bc.city.nunique(), 14)
        cities = load_d2()
        self.assertTrue(cities.a_anomaly.equals(self.df.batch_a_anomaly))
        self.assertTrue(cities.seg.equals(self.df.query_segment))

    def test_q1_all_distances(self):
        d = self.month
        pairs = table("q1_family_distance").set_index(["family_a", "family_b"])
        keys = list(combinations(sorted(d.job_family.unique()), 2))
        self.assertEqual(list(pairs.index), keys)
        salary = np.log(d.salary_mid_k)
        edges = np.unique(salary.quantile(np.arange(1, 10) / 10))
        top = d.company_type.value_counts().head(30).index
        dims = dict(salary=np.digitize(salary, edges), experience=d.exp_level,
                    education=d.edu_level, industry=d.company_type.where(d.company_type.isin(top), "*"),
                    region=d.city)
        distances = []
        for field, categories in dims.items():
            p = pd.crosstab(d.job_family, categories, normalize="index").to_numpy()
            delta = np.array([abs(a - b).sum() / 2 for a, b in combinations(p, 2)])
            close(delta, pairs["d_" + field], 4)
            distances.append(delta)
        close(np.mean(distances[:4], axis=0), pairs.d_overall, 4)
        close(np.mean(distances, axis=0), pairs.d_overall_with_region, 4)

    def test_q1_cohire(self):
        pairs = table("q1_cohire")
        self.assertEqual(len(pairs), len(table("q1_family_distance")))
        for key, col in [("company", "shared"), (["company", "city"], "company_city_pairs")]:
            memberships = {}
            for fam, frame in self.core.groupby("job_family"):
                memberships[fam] = (set(frame.company) if key == "company" else
                                    set(zip(frame.company, frame.city)))
            actual = [len(memberships[a] & memberships[b]) for a, b in zip(pairs.family_a, pairs.family_b)]
            np.testing.assert_array_equal(actual, pairs[col])

    def test_q2_profile_and_entry(self):
        prof = table("job_family_profile", index_col=0)
        grouped = self.core.groupby("job_family")
        np.testing.assert_array_equal(grouped.size(), prof.n)
        np.testing.assert_array_equal(grouped.company.nunique(), prof.n_company)
        close(grouped.salary_mid_k.median(), prof.salary_median, 6)
        results = table("q2_entry_check").pivot(index="job_family", columns="group", values="n")
        for frame, col in [(self.core, "early"), (self.month, "early_regular")]:
            counts = frame.exp_level.isin([1, 2]).groupby(frame.job_family).sum()
            np.testing.assert_array_equal(counts, results[col])
        np.testing.assert_array_equal(results.campus_regular + results.junior_regular, results.early_regular)

    def test_title_scope_is_not_family_scope(self):
        codes = table("q1_title_features", index_col=0)
        grouped = self.month.groupby("job_title")
        np.testing.assert_array_equal(grouped.size().loc[codes.index], codes.n)
        close(grouped.salary_mid_k.median().loc[codes.index], codes.salary_median, 4)
        counts = self.month.groupby(["job_title", "job_family"]).size()
        top = counts.groupby(level=0).max().loc[codes.index]
        close(top / codes.n, codes.family_purity, 4)
        sample = self.month[self.month.job_title.str.startswith("4453098d")]
        self.assertEqual((len(sample), sample.job_family.eq("J44").sum()), (84, 82))
        self.assertEqual(sample.salary_mid_k.median(), 21.5)

    def test_q3_model(self):
        fields = ["edu_level", "exp_level", "city", "company_type", "job_family", "is_parttime"]
        r2, _, effects = fit_effects(self.core, fields)
        reported = table("q3_explained_variance", index_col=0)["累计R2_核心城市口径"]
        close(r2, reported.loc["+日结类标记"], 4)
        for k, name in [("company_type", "industry"), ("job_family", "family")]:
            row = table("q3_premium_" + name, index_col=0)
            premium = np.expm1(effects[k]) * 100
            premium.index = premium.index.str.removeprefix("type_")
            close(premium.loc[row.index], row["溢价(%)"], 3)

    def test_q4_city_coverage_and_similarity(self):
        city = table("q4_city_profile")
        typed = city.loc[city.region_type.notna()].set_index("city")
        counts = self.nation.groupby("city").size()
        self.assertEqual(set(typed.index), set(counts[counts >= MIN_CITY_N].index))
        np.testing.assert_array_equal(counts.loc[typed.index], typed.n)
        d = table("q4_core_similarity")
        self.assertEqual(set(map(frozenset, zip(d.city_a, d.city_b))),
                         set(map(frozenset, combinations(self.bc.city.unique(), 2))))
        parts = d[["d_family", "d_industry", "d_structure"]]
        close(1 - (parts / parts.mean()).mean(axis=1), d.similarity, 3)
        best = d.loc[d.similarity.idxmax()]
        self.assertEqual({best.city_a, best.city_b}, {"Y633", "S542"})
        lq = table("q4_core_family_lq", index_col=0)
        self.assertTrue(lq.loc[["Y633", "S542"], "J44"].isna().all())

    def test_q4_segment_degrees(self):
        lq = read_app_data("pay-city.js", "JOBVIS_PAY_CITY")["lq"]
        blocks = self.bc.groupby("city").query_segment.unique()
        rows = self.core.groupby(["job_family", "city", "query_segment"])
        totals = rows.size().to_dict()
        degrees = rows.edu_level.apply(lambda x: x.ge(EDU_LEVEL_NAME.index("本科")).sum()).to_dict()
        self.assertEqual(set(lq["bySegment"]), set(self.core.job_family))
        for family, cities in lq["bySegment"].items():
            self.assertEqual(set(cities), set(blocks.index))
            for city, segments in cities.items():
                self.assertEqual(set(segments), set(blocks[city]))
                for seg, (n, bachelor, expected, status) in segments.items():
                    key = family, city, seg
                    self.assertEqual((n, bachelor), (totals.get(key, 0), degrees.get(key, 0)))
                    if status == "可比":
                        self.assertGreater(n, 0)
                        self.assertGreater(expected, 0)
        case = lq["bySegment"]["J31"]
        self.assertEqual(case["S542"]["S3"][3], "疑似漏采")
        self.assertEqual([k for k in case["Y633"] if all(case[c][k][3] == "可比"
                          for c in ("Y633", "S542"))], ["S1"])

    def test_q5_residuals_and_rank_reversal(self):
        _, residual, _ = fit_effects(self.bc, ["education", "experience", "city", "is_parttime"])
        ind = table("q5_industry_indicators", index_col=0)
        ind.index = "type_" + ind.index
        np.testing.assert_array_equal(self.bc.groupby("company_type").size().loc[ind.index], ind.n)
        close(residual.groupby(self.bc.company_type).mean().loc[ind.index], ind.resid_mean, 8)
        f = table("q5_family_indicators", index_col=0).sort_index()
        close(residual.groupby(self.bc.job_family).mean(), f.resid_mean, 8)
        checks = table("q5_entry_sensitivity", index_col=0).sort_index()
        for d, key, winner in [(self.core, "before", "J44"), (self.month, "after", "J38")]:
            rate = d.exp_level.isin([1, 2]).groupby(d.job_family).mean()
            close(rate, checks[key], 8)
            features = f[["resid_mean", "bachelor_share", "tier1_lq"]].assign(
                entry=rate, firms=np.log(f.n_company))
            z = (features - features.mean()) / features.std()
            score = z @ [3, 1, 1, 1, 2]
            self.assertEqual(score.idxmax(), winner)
            np.testing.assert_array_equal(score.rank(ascending=False), checks["rank_" + key])

    def test_q5_company_signals(self):
        d = self.bc.loc[~self.bc.is_parttime].copy()
        d["block"] = list(zip(d.city, d.query_segment))
        p = table("q5_signals", index_col=0)
        _, r, _ = fit_effects(d, ["education","experience","company_type","block"])
        key = d.job_family
        w = 1 / d.groupby(["job_family","company"]).company.transform("size")
        n = d.groupby(key).company.nunique()
        np.testing.assert_array_equal(n, p.firms)
        close(w.groupby(key).sum(), n, 8)
        close(np.expm1((w*r).groupby(key).sum()/n), p.premium, 8)
        close((w*d.edu_level.ge(4)).groupby(key).sum()/n, p.degree, 8)
        close((w*d.exp_level.ge(4)).groupby(key).sum()/n, p.senior, 8)
        for field in ["edu_level","exp_level"]:
            known = d[d[field].gt(0)]
            result = known[field].ge(4).groupby([known.job_family,known.company]).mean().groupby(level=0).mean()
            close(result, p.degree_known if field=="edu_level" else p.senior_known, 8)
        self.assertTrue(p.sectors.between(1,p.industries).all())
        self.assertTrue(p.effective.between(1,p.firms).all())
        self.assertTrue((p.lo <= p.hi).all())
        self.assertTrue(p.frequency.between(0,1).all())
        close(p.frequency*p.draws, (p.frequency*p.draws).round(), 7)
        corr = table("q5_signal_corr",index_col=0)
        close(p[corr.columns].corr("spearman"), corr, 8)

    def test_signal_frontiers(self):
        data = read_app_data("evidence.js", "JOBVIS_EVIDENCE")
        p = table("q5_signals",index_col=0)
        for key,row in data["signals"].items():
            self.assertEqual(row,p.loc[key,list(row)].to_dict())
        checks = table("q5_signal_checks")
        cities = checks[checks.scenario.str.startswith("omit_")].groupby("job_family")
        np.testing.assert_array_equal(p.city_hits,cities.front.sum())
        np.testing.assert_array_equal(p.city_trials,cities.size())
        for spec, part in checks.groupby("scenario"):
            part = part.set_index("job_family").drop(columns="scenario")
            for name,r in part.iterrows():
                # 不使用生成脚本的矩阵实现，按覆盖范围分组核对。
                better = (part.loc[part.firms>r.firms,"premium"]>=r.premium).any()
                tied = (part.loc[part.firms==r.firms,"premium"]>r.premium).any()
                self.assertEqual(r.front,not (better or tied),(spec,name))
            if not spec.startswith("omit_"):
                self.assertEqual(part.to_dict("index"),data["scenarios"][spec])
            if spec=="base":
                self.assertEqual(part.to_dict("index"),p[part.columns].to_dict("index"))
            if spec.startswith("S"):
                sub = self.month[self.month.query_segment.eq(spec)]
                self.assertEqual(part.n.to_dict(),sub.groupby("job_family").size().to_dict())

    def test_signal_breadth(self):
        data = read_app_data("evidence.js", "JOBVIS_EVIDENCE")
        p = table("q5_signals",index_col=0)
        firms = self.bc.loc[~self.bc.is_parttime].groupby(["city","query_segment"]).company.nunique()
        for family,d in self.month.groupby("job_family"):
            share = d.company.value_counts(normalize=True)
            self.assertAlmostEqual(1/share.dot(share), p.at[family,"effective"],delta=.0001)
            blocks = d.groupby(["city","query_segment"]).company.nunique()
            self.assertAlmostEqual((blocks/firms.loc[blocks.index]).mean(),p.at[family,"presence"])
            # 每行代表一家企业，把多行业成员关系归一化后按列累加。
            membership = pd.crosstab(d.company,d.company_type).gt(0)
            portions = membership.div(membership.sum(axis=1),axis=0).mean()
            self.assertAlmostEqual(1/portions.dot(portions), p.at[family,"sectors"],delta=1e-6)
        for key in ["effective","sectors","presence"]:
            ordered = p.sort_values(["premium",key],ascending=False)
            self.assertFalse(ordered.premium.duplicated().any())
            previous = ordered[key].cummax().shift(fill_value=0)
            self.assertEqual(set(ordered.index[ordered[key]>previous]),set(data["breadth"][key]))

    def test_browser_columns_and_overview(self):
        data = read_app_data("explore.js", "JOBVIS_EXPLORE")
        rows = self.core.sort_values("salary_mid_k", kind="stable")
        self.assertEqual(len(rows), data["n"])
        industries = rows.company_type.str.removeprefix("type_")
        for key, col in [("f", "families"), ("c", "cities"), ("i", "industries"),
                         ("pay", "midpoints"), ("range", "ratios")]:
            idx = np.frombuffer(b64decode(data[key]), dtype="<u2" if key in ("pay", "range") else "u1")
            expected = {"f": rows.job_family, "c": rows.city, "i": industries,
                        "pay": rows.salary_mid_k, "range": rows.salary_ratio}[key]
            np.testing.assert_array_equal(np.array(data[col])[idx], expected)
        for key, expected in [("e", rows.edu_level), ("x", rows.exp_level),
                              ("m", rows.salary_months.where(~rows.is_parttime, 0))]:
            np.testing.assert_array_equal(np.frombuffer(b64decode(data[key]), "u1"), expected)
        overview = read_app_data("overview.js", "JOBVIS_OVERVIEW")
        self.assertEqual(overview["nation"]["profile"]["n"], (~self.nation.is_parttime).sum())
        self.assertEqual(overview["core"]["profile"]["n"], len(self.month))

    def test_membership_and_comparison_export(self):
        data = read_app_data("evidence.js", "JOBVIS_EVIDENCE")
        self.assertEqual(len(data["pairs"]), 1275)
        for r in table("audit_segment_pairs").itertuples():
            row = data["pairs"][r.family_a + r.family_b][str(r.minimum)]
            self.assertEqual(row[:2], [r.blocks, r.weight])
            self.assertAlmostEqual(row[2], r.cover_a, delta=5.1e-7)
            self.assertAlmostEqual(row[3], r.cover_b, delta=5.1e-7)
            if not r.blocks:
                self.assertIsNone(row[4])
            else:
                self.assertAlmostEqual(row[4], r.balanced, delta=5.1e-7)
        self.assertEqual(data["purity"]["4453098d"], [82, 84])
        self.assertEqual(data["pairs"]["J32J37"]["firms"], [260, 5, 3])
        bands = np.array(data["bands"])
        np.testing.assert_array_equal(bands[:, 0], bands[:, 1:].sum(axis=1))
        self.assertEqual(bands[:, 0].sum(), len(self.bc))
        for r in table("audit_q5_bootstrap").itertuples():
            band = data["bootstrap"][r.scenario][r.family]
            self.assertEqual((band["rank_lo"], band["rank_hi"]), (r.rank_lo, r.rank_hi))

    def test_employer_lens(self):
        data = read_app_data("evidence.js", "JOBVIS_EVIDENCE")
        firms = pd.DataFrame.from_dict(data["employers"], orient="index").sort_index()
        _, residual, _ = fit_effects(self.bc, ["education", "experience", "city", "is_parttime"])
        # 逐行赋予企业在该族中记录数的倒数作为权重。
        by = self.bc.job_family
        weights = 1 / self.bc.groupby(["job_family","company"]).company.transform("size")
        beta = (weights * residual).groupby(by).sum() / weights.groupby(by).sum()
        close(np.expm1(beta), firms.equal, 7)
        close(np.expm1(residual.groupby(by).mean()), firms.record, 7)
        np.testing.assert_array_equal(self.core.groupby("job_family").company.nunique(), firms.companies)
        for name in ["record","equal","companies"]:
            np.testing.assert_array_equal(firms[name].rank(method="min", ascending=False),
                                          firms[name+"Rank"])
        for row in firms.itertuples():
            better = firms[(firms.equal >= row.equal) & (firms.companies >= row.companies)]
            self.assertEqual(row.front, not ((better.equal>row.equal) | (better.companies>row.companies)).any())

    def test_answer_case_selection(self):
        # 独立由月薪记录核对同组同中位数的对照，不依赖插图日志的排序。
        df = self.month
        t = table("q1_title_features").set_index("job_title")
        g = df[df.job_title.isin(t.index)].groupby("job_title")
        sal = g.salary_mid_k.median()
        bachelor = df.edu_level.ge(4).groupby(df.job_title).mean().loc[sal.index]
        sample = pd.DataFrame(dict(n=g.size(), pay=sal, share=bachelor, group=t.job_family))
        self.assertEqual((len(sample), int(sal.ge(21.5).sum())), (978, 18))
        np.testing.assert_allclose(sal.quantile([.25, .5, .75]), [6.5, 8, 10.5])
        case = sample.loc[sample.index.str.startswith(("63c630be", "df25af9b"))]
        self.assertEqual(len(case), 2)
        self.assertEqual(case.group.nunique(), 1)
        self.assertTrue(case.pay.eq(12.5).all())
        gap = case.share.max() - case.share.min()
        self.assertAlmostEqual(gap * 100, 57.6, places=1)
        for minimum, size, median, extreme in [(100, 124, 7.4, 1), (30, 983, 7.3, 13)]:
            groups = sample[sample.n.ge(minimum)].groupby(["group", "pay"])
            gaps = np.array([abs(x-y) for _, rows in groups for x, y in combinations(rows.share, 2)])
            self.assertEqual((len(gaps), int((gaps >= gap).sum())), (size, extreme))
            self.assertAlmostEqual(100 * np.median(gaps), median, places=1)
        top_group = table("q5_signals").set_index("job_family").premium.idxmax()
        counts = self.core.loc[self.core.job_family == top_group, "job_title"].value_counts()
        self.assertTrue(counts.index[0].startswith("4453098d"))
        self.assertEqual((counts.iloc[0], counts.sum()), (83, 1860))

    def test_answer_limits(self):
        import re
        folder = ROOT / "reports/final"
        sections = (folder / "answer.md").read_text("utf8").split("# ")[1:]
        self.assertEqual(len(sections), 5)
        for i, section in enumerate(sections):
            heading, section = section.split("\n", 1)
            self.assertTrue(heading.startswith(f"{i + 1}、"))
            self.assertNotIn("##", section)
            figures = re.findall(r"!\[(.*?)\]\((.*?)\)", section)
            self.assertTrue(1 <= len(figures) <= (5 if i < 4 else 3))
            self.assertTrue(all((folder / path).is_file() for _, path in figures))
            self.assertIn(f"figs/view-{i + 1}.png", [path for _, path in figures])
            text = re.sub(r"!\[(.*?)\]\((.*?)\)", r"\1", section).replace("\n", "")
            self.assertLessEqual(len(text), 800 if i < 4 else 500)

    def test_local_resources(self):
        import re
        app = ROOT / "app"
        pages = sorted(app.rglob("*.html"))
        self.assertIn(app / "index.html", pages)
        for page in pages:
            for ref in re.findall(r'(?:src|href)="([^"]+)"', page.read_text("utf8")):
                if ref.startswith("data:"):
                    continue
                resource = (page.parent / ref).resolve()
                self.assertTrue(resource.is_relative_to(app) and resource.is_file(), ref)
                if resource.suffix == ".css":
                    for url in re.findall(r'url\("([^"]+)"\)', resource.read_text("utf8")):
                        self.assertTrue((resource.parent / url).is_file(), url)
