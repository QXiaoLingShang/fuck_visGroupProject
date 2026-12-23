"""联合探索的匿名列存与企业共招对照。按同城、同行业、同查询段置换职位族。"""
from pathlib import Path
import base64
import json

import numpy as np
import pandas as pd
from scipy.sparse import csr_matrix

from enrich import ROOT, PROCESSED_DIR, load_enriched

OUT = Path(PROCESSED_DIR)
APP = Path(ROOT) / "app/data"
DRAWS = 100


def export_rows(d, families, cities, industries):
    # 只输出重编码后的列，不带原始企业标识。顺序按月薪排序便于筛选后精确求分位数。
    s = d.sort_values("salary_mid_k", kind="stable")
    payload = {"n": len(s), "families": families, "cities": cities,
               "industries": [x.removeprefix("type_") for x in industries]}
    arrays = {}
    for name, key, categories in [("f", "job_family", families), ("c","city", cities),
                                  ("i","company_type", industries)]:
        arrays[name] = pd.Categorical(s[key], categories=categories).codes
    arrays["e"] = s.edu_level.to_numpy()
    arrays["x"] = s.exp_level.to_numpy()
    arrays["seg"] = s.query_segment.str[1:].astype(int).to_numpy()
    arrays["m"] = np.where(s.is_parttime, 0, s.salary_months)
    arrays["firm"], _ = pd.factorize(s.company, sort=True)
    arrays["pay"], midpoints = pd.factorize(s.salary_mid_k, sort=True)
    arrays["range"], ratios = pd.factorize(s.salary_ratio, sort=True)
    payload["midpoints"] = midpoints.tolist()
    payload["ratios"] = ratios.tolist()
    for name, arr in arrays.items():
        dtype = "<u4" if name == "firm" else "<u2" if name in ("pay", "range") else "u1"
        vector = arr.astype(dtype)
        assert (arr >= 0).all() and np.array_equal(vector, arr)
        payload[name] = base64.b64encode(vector.tobytes()).decode("ascii")
    print("联合探索", len(s), "企业", s.company.nunique(), "月薪记录", int((arrays["m"]>0).sum()))
    return payload


def cohire(d, families):
    # 企业内同族多条记录只算一次。单条记录的企业没有共招边，但仍参与置换。
    company, firms = pd.factorize(d.company)
    family = pd.Categorical(d.job_family, categories=families).codes.astype(np.int32)
    rows = np.flatnonzero(np.bincount(company)[company] > 1)
    employers, _ = pd.factorize(company[rows])
    ones = np.ones(len(rows), dtype=np.int32)
    def counts(values):
        u = csr_matrix((ones, (employers, values[rows])), shape=(employers.max()+1, len(families)))
        u.data[:] = 1
        return (u.T @ u).toarray()

    observed = counts(family)
    strata = d.groupby(["city","company_type","query_segment"], sort=True).ngroup().to_numpy()
    indices = np.argsort(strata, kind="stable")
    rng = np.random.default_rng(44)
    simulations = []
    for _ in range(DRAWS):
        shuffled = np.empty_like(family)
        shuffled[indices] = family[np.argsort(strata + rng.random(len(d)))]
        simulations.append(counts(shuffled))
    i,j = np.triu_indices(len(families),1)
    draws = np.stack(simulations)[:,i,j]
    support = d.groupby("job_family").company.nunique().reindex(families).to_numpy()
    n = observed[i,j]
    expected = draws.mean(0)
    # 各城市内都有两族记录的企业数，区别于同一企业跨城分别招聘。
    pairs = d[["company","city","job_family"]].drop_duplicates()
    site = pairs.groupby(["company","city"]).ngroup().to_numpy()
    by_site = csr_matrix((np.ones(len(site),dtype=np.int32),
                          (site,pd.Categorical(pairs.job_family,categories=families).codes)))
    local = (by_site.T @ by_site).toarray()[i,j]
    table = pd.DataFrame({"family_a":np.array(families)[i], "family_b":np.array(families)[j],
                          "shared":n,"company_city_pairs":local,"company_a":support[i],"company_b":support[j],
                          "jaccard": n/(support[i]+support[j]-n), "expected": expected,
                          "p05":np.quantile(draws,.05,axis=0),"p95":np.quantile(draws,.95,axis=0),
                          "excess":n-expected})
    ref = pd.read_csv(OUT / "q1_family_distance.csv")
    table = table.merge(ref[["family_a","family_b","d_overall"]],validate="one_to_one")
    assert len(table)==len(i) and (n<=np.minimum(support[i],support[j])).all()
    assert np.allclose(support,pd.read_csv(OUT/"job_family_profile.csv").set_index("job_family").loc[families,"n_company"])
    print("置换次数",DRAWS,"企业",len(firms),"有共招的职位族对",(n>0).sum())
    print("超出置换均值最多的组合",table.nlargest(8,"excess").to_string(index=False))
    print("少于置换均值最多的组合",table.nsmallest(4,"excess").to_string(index=False))
    print("J44 相关",table[(table.family_a=="J44")|(table.family_b=="J44")].nlargest(6,"shared").to_string(index=False))
    table.round(6).to_csv(OUT/"q1_cohire.csv",encoding="utf-8-sig",index=False)
    return json.loads(table.to_json(orient="records",double_precision=6))


def main():
    raw = load_enriched()
    d = raw.loc[raw.job_family.notna()].reset_index(drop=True)
    families = sorted(d.job_family.unique())
    payload = export_rows(d,families,sorted(d.city.unique()),sorted(d.company_type.unique()))
    payload["cohire"] = cohire(d,families)
    payload["draws"] = DRAWS
    path = APP/"explore.js"
    path.write_text("window.JOBVIS_EXPLORE="+json.dumps(payload,separators=(",",":"))+";\n",
                    encoding="utf8",newline="\n")


if __name__=="__main__":
    main()
