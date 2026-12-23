"""稳健性复算共用函数。用原始类别构造稀疏设计矩阵，不把等级当作连续变量。"""
from pathlib import Path

import numpy as np
import pandas as pd
from scipy import sparse
from scipy.stats import rankdata

from enrich import PROCESSED_DIR, TIER1_CITIES

OUT = Path(PROCESSED_DIR)


def report(name, rows):
    frame = pd.DataFrame(rows)
    frame.to_csv(OUT / (name + ".csv"), index=False, encoding="utf-8-sig", float_format="%.8g")
    print(name, len(frame), flush=True)
    return frame


def design(d, fields):
    """各项以出现最多的类别为参照，返回矩阵及列名。"""
    cols = [sparse.csr_matrix(np.ones((len(d), 1)))]
    names = [("intercept", "")]
    for field in fields:
        values = d[field]
        if values.isna().any():
            raise ValueError(f"{field} 存在缺失值")
        levels = values.value_counts().index
        idx = pd.Categorical(values, categories=levels).codes.astype(int)
        use = idx > 0
        cols.append(sparse.csr_matrix((np.ones(use.sum()), (np.flatnonzero(use), idx[use] - 1)),
                                      shape=(len(d), len(levels) - 1)))
        names.extend((field, level) for level in levels[1:])
    return sparse.hstack(cols, format="csr"), names


def fit(x, y, weights=None):
    xt = x.T if weights is None else x.multiply(weights[:, None]).T.tocsr()
    inv = np.linalg.pinv((xt @ x).toarray(), hermitian=True)
    return inv @ (xt @ y), inv


def screening_residual(bc):
    x, _ = design(bc, ["education", "experience", "city", "is_parttime"])
    y = np.log(bc.salary_mid_k.to_numpy())
    return y - x @ fit(x, y)[0]


def score_components(bc, labels, residual):
    """与步骤 13 对照。区位熵的段基准含未归族记录。"""
    d = bc.assign(family=np.asarray(labels), residual=residual,
                  bachelor=bc.edu_level.ge(4), early=bc.exp_level.isin([1, 2]),
                  tier=bc.city.isin(TIER1_CITIES))
    d["expected"] = d.groupby("query_segment").tier.transform("mean")
    g = d.groupby("family")
    return pd.DataFrame(dict(premium=g.residual.mean(), degree=g.bachelor.mean(),
                             entry=g.early.mean(), location=g.tier.sum() / g.expected.sum(),
                             companies=np.log(g.company.nunique())))


def score(values):
    """列依次为平均对数残差、本科及以上、早期经验、校正集中度、企业数对数。"""
    a = np.asarray(values, dtype=float)
    if a.shape[-1] != 5 or not np.isfinite(a).all() or (a.std(axis=-2) == 0).any():
        raise ValueError("评分分量缺失或无变异")
    z = (a - a.mean(axis=-2, keepdims=True)) / a.std(axis=-2, ddof=1, keepdims=True)
    return z @ np.array([3, 1, 1, 1, 2]) / 8


def ranks(frame):
    values = score(frame[["premium", "degree", "entry", "location", "companies"]])
    return pd.Series(rankdata(-values, method="min"), index=frame.index)


FEATURES = ["edu_level", "exp_level", "city", "company_type", "is_parttime", "job_family"]


def contrast(d, name, fields=FEATURES, response="salary_mid_k", pair=("J44", "J38"),
             return_influence=False):
    """在同一个回归中检验两个族的系数差，直接汇总企业层的对比影响量，保留协方差。"""
    x, names = design(d, fields)
    y = np.log(d[response].to_numpy())
    beta, inv = fit(x, y)
    c = np.zeros(len(beta))
    if pair[0] == pair[1]:
        raise ValueError("对比需要两个不同的族")
    for label, sign in zip(pair, [1, -1]):
        key = ("job_family", label)
        if key in names:
            c[names.index(key)] = sign
        elif not d.job_family.eq(label).any():
            raise ValueError(f"{label} 无记录")
    influence = (x @ (inv @ c)) * (y - x @ beta)
    firms, ids = pd.factorize(d.company)
    cluster = np.bincount(firms, weights=influence)
    se = np.linalg.norm(cluster)
    b = c @ beta
    lo, effect, hi = np.expm1(b + se * np.array([-1.96, 0, 1.96]))
    result = dict(model=name, n=len(d), firms=firms.max()+1, effect=effect, lo=lo, hi=hi,
                  log_se=se, r2=1 - (y - x @ beta).var()/y.var())
    if return_influence:
        return result, pd.Series(cluster, index=ids)
    return result
