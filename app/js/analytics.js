/* 职位族差异度与近邻。基准权重沿用分析表，其他权重按分项距离合成。 */
(function () {
  "use strict";
  const A = (JV.A = {});
  const fams = JV.fams, F = fams.length;
  A.F = F;
  A.DIMS = [
    { key: "sal", name: "薪酬", desc: "对数月薪十分位分布" },
    { key: "exp", name: "经验", desc: "经验要求 7 级分布" },
    { key: "edu", name: "学历", desc: "学历要求 7 级分布" },
    { key: "ind", name: "行业", desc: "前 30 个行业 + 其他" },
    { key: "city", name: "地域", desc: "14 个核心城市分布，主要反映各城采到的查询段不同" },
  ];

  // ------------------------------------------------------------ 分维度的总变差距离（51×51）
  A.tv = {};
  for (const dim of A.DIMS) {
    const P = fams.map((f) => f.dist[dim.key]), K = P[0].length;
    const M = new Float64Array(F * F);
    for (let i = 0; i < F; i++) for (let j = i + 1; j < F; j++) {
      let s = 0;
      for (let k = 0; k < K; k++) s += Math.abs(P[i][k] - P[j][k]);
      M[i * F + j] = M[j * F + i] = s / 2;
    }
    A.tv[dim.key] = M;
  }
  const combos = new Map();
  /** 综合差异度矩阵：各维度按权重加权平均 */
  A.combine = function (w) {
    const key = w.join(",");
    if (combos.has(key)) return combos.get(key);
    const sum = d3.sum(w), M = new Float64Array(F * F);
    A.DIMS.forEach((dim, k) => {
      if (!w[k]) return;
      const T = A.tv[dim.key], c = w[k] / sum;
      for (let i = 0; i < F * F; i++) M[i] += c * T[i];
    });
    // 四维等权时直接读取分析表的综合距离，避免五组分布各自取整造成末位偏差。
    if (window.JOBVIS_EXPLORE && !w[4] && w.slice(0,4).every(v => v === w[0])) {
      for (const { family_a, family_b, d_overall } of window.JOBVIS_EXPLORE.cohire) {
        const i = JV.fam.get(family_a).i, j = JV.fam.get(family_b).i;
        M[i * F + j] = M[j * F + i] = d_overall;
      }
    }
    const out = { M };
    combos.set(key, out);
    return out;
  };
  A.pair = (M, a, b) => M[JV.fam.get(a).i * F + JV.fam.get(b).i];

  /** 其余职位族按与 id 的差异度升序 */
  A.neighbors = function (id, w) {
    const { M } = A.combine(w), i = JV.fam.get(id).i;
    return fams.filter((f) => f.i !== i).map((f) => ({ f, d: M[i * F + f.i] })).sort((x, y) => x.d - y.d);
  };

})();
