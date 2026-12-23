/* 比较所选两族的共同范围。主图保留用户的权重，复核固定四维等权。 */
(function () {
  "use strict";
  const { h, s, int, num, pct, btn, val, select, open, item, set } = Studio;
  const data = window.JOBVIS_EVIDENCE;
  const record = (a, b) => data.pairs[[a, b].sort().join("")];
  function support(a, b, minimum = 10) {
    const [blocks, weight, left, right, distance] = record(a, b)[minimum];
    return { blocks, weight, distance, cover: a < b ? [left, right] : [right, left] };
  }
  const track = (v, i) => h(".proof-rail", { "aria-hidden": "true" },
    h("i", { style: "width:" + 100 * v + "%;background:var(--" + (i ? "b" : "a") + ")" }));
  const coverage = (pair, result) => pair.map((id, i) => h(".proof-line", null,
    h("b." + (i ? "b" : "a"), null, id), track(result.cover[i], i), pct(result.cover[i])));
  function compare(minimum = 10) {
    const pair = [s.fam, s.fam2], r = support(...pair, minimum);
    const original = JV.A.pair(JV.A.combine([1,1,1,1,0]).M, ...pair);
    const counts = pair.map(id => data.segments[id]);
    const qualified = r.blocks && r.weight >= 30;
    open("同城同段比较",
      h(".row.proof-heading", null, h("h3", null, "共同采集块 · " + r.blocks + " 个"),
        select("每族每块最低记录数", [5,10,30].map(n => [n, "每族 ≥ " + n + " 条"]),
          minimum, n => compare(+n))),
      h(".proof-list", null, coverage(pair, r)),
      h("p", null, "条长表示各族月薪记录中，双方在同一城市、同一查询段均达门槛的比例。"),
      h(".proof-change", null,
        h("div", null, "全部样本", h("b", null, num(original, 4))), Studio.icon("arrow"),
        h("div", null, "统一构成后", h("b", null, qualified ? num(r.distance, 4) : "—"))),
      qualified ? h("p", null, "固定薪酬、经验、学历、行业四维等权。每块取两族较小的条数加权，合计 " +
        int(r.weight) + "。此处不随主图自定义权重变化。")
        : h("p.match-warning", { role: "status" }, r.blocks ? "共同权重仅 " + r.weight + "，不足 30，隐藏调整距离。" :
          "没有共同达标的采集块。合并距离只能描述各自采到的记录。"),
      h("h3", null, "各段月薪记录 · " + pair.join(" / "), Studio.question("各段条长", "每列以该族全部月薪记录为分母，条长表示这一段在族内的占比。")),
      ["S1","S2","S3"].map((seg, i) => {
        const n = counts.map(c => c[seg] || 0);
        const row = h(".proof-segment", null, seg, n.map((v, j) =>
          h("span." + (j ? "b" : "a"), null, track(v / d3.sum(Object.values(counts[j])), j), int(v))));
        return n.every(Boolean) ? item(row, () => set({ ...Studio.reset, scene:"lens", group:"f", within:"pair",
          filter: [-1,-1,-1,-1,i+1,0].join() })) : h(".proof-unavailable", null, row);
      }),
      h("p", null, "点击双方都有记录的段，查看两族在该段的月薪样本。零表示未观察到。"),
      h("h3", null, "归族稳定性", Studio.question("归族稳定性")),
      val("最低成员交并比", pair.map(id => id + "  " + pct(data.stability[id])).join("　")),
      h("p", null, "改变建图与投票设置，在 " + data.variants + " 套变体中取最低值。越低表示划分越敏感，无法据此确认职业名称。"));
  }
  function preview(title="同城同段覆盖") {
    const pair = [s.fam, s.fam2], r = support(...pair);
    return btn([h(".proof-title", null, title, h("span", null,
      !r.blocks ? "无共同块" : r.weight < 30 ? "样本少" : r.blocks + " 个共同块"), Studio.icon("next")),
      coverage(pair, r)], () => compare(), "proof-list.proof-open",
      { "aria-label":"查看同城同段比较", title:"每族每块至少 10 条月薪记录 · 查看调整距离和归族稳定性" });
  }
  function cohire() {
    const [city,, block] = record(s.fam,s.fam2).firms;
    return h(".proof-cohire", null,
      val(h("span", null,"同城 / 同城同段", Studio.question("同城共招")), int(city) + " / " + int(block) + " 家"),
      btn("核对月薪样本覆盖", () => compare(), "link"));
  }
  function titleShare(t) {
    const [n, total] = data.purity[t.id];
    return h(".proof-title-share", null, val(h("span", null, "归入 " + t.fam, Studio.question("主族占比")),
      int(n) + " / " + int(total) + " · " + pct(n / total)), track(n / total, 0));
  }
  function missing() {
    const sum = index => d3.sum(data.bands, row => row[index]);
    const n = sum(0) - sum(1);
    open("哪些记录没有归族",
      h("p", null, "按建图前职位编码的出现次数分组。下图使用全部查询段，含短期计酬。"),
      h("h3", null, "归族率 · 按编码出现次数"),
      data.bands.map(([total, kept], i) => h(".proof-line.proof-band", null,
        h("span", null, ["1 次","2–4 次","5–9 次","10–29 次","≥ 30 次"][i]),
        track(kept/total, 0), h("b", null, pct(kept/total)))),
      h("p", null, "未归族的 " + int(n) + " 条记录中，" + pct((data.bands[0][0]-data.bands[0][1])/n) +
        " 来自只出现一次的编码。仅看已归族样本会偏向高频编码。"),
      val("邻域可用票不足两票", int(sum(2)) + " 条"),
      val("票数分散，未通过归族规则", int(sum(3)) + " 条"),
      item("查看两族的成员稳定性", () => compare()));
  }
  Object.assign(Studio, { evidence: { ...data, support, preview, compare, cohire, titleShare, missing } });
})();
