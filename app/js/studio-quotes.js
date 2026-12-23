/* Keep the discrete offers visible. The midpoint and ratio uniquely determine both endpoints. */
(function () {
  const {
    s,
    h,
    E,
    int,
    num,
    pct,
    btn,
    select,
    jump,
    val,
    screen,
    grid,
    txt,
    target,
    keep,
    set,
    open,
    ink,
    soft,
    shade,
    a,
    b,
    blue,
  } = Studio;
  const fmt = d3.format(".4~f");
  const exact = (v) => Math.abs(v - Math.round(v)) < 1e-8;
  function quoteProfile(state) {
    const buckets = new Map(),
      counts = new Map();
    let whole = 0,
      half = 0,
      both = 0;
    const sample = Studio.aggregate(state, (d, k, v) => {
      const lo = (2 * v) / (1 + E.ratios[d.range[k]]),
        hi = 2 * v - lo;
      both += exact(lo) && exact(hi);
      whole += exact(v);
      half += exact(2 * v);
      const mid = +v.toFixed(7);
      const key = [mid, d.range[k]].join();
      let cell = buckets.get(key);
      if (!cell) {
        cell = { ratio: d.range[k], lo, hi, mid, width: hi - lo, n: 0 };
        buckets.set(key, cell);
      }
      cell.n++;
      counts.set(mid, (counts.get(mid) || 0) + 1);
    });
    return { sample, cells: Array.from(buckets.values()).sort((p, q) => q.n - p.n), counts, whole, half, both };
  }
  function quotes() {
    const { sample, cells, counts, whole, half, both } = quoteProfile(s);
    const { all, rows } = sample,
      n = all.n;
    const medians = rows.filter((r) => r.n >= 30 || Studio.showSmall("quotes")),
      tied = medians.filter((r) => exact(r.median * 2)).length;
    const span = +s.quoteMax,
      subset = cells.filter((d) => d.mid <= span);
    const ordered = [...counts].filter(([v]) => v <= span).sort((p, q) => q[1] - p[1]);
    const selected = ordered.find(([v]) => v === +s.quote) || ordered[0];
    const [mid, hits] = selected || [null, 0],
      ranges = subset.filter((c) => c.mid === mid);
    const label = (c) => fmt(c.lo) + " – " + fmt(c.hi);
    function explain() {
      open(
        "为什么中位数排成横线？",
        h(
          "p",
          null,
          "每条记录取报价上下限的中点。若两端都是整千元，两端之和除以二必定落在整千或半千上。多薪月数另计。",
        ),
        val("当前筛选", int(n) + " 条"),
        val("两端均为整千", int(both) + " · " + pct(both / n, 2)),
        val("500 元整数倍中点", int(half) + " · " + pct(half / n, 2)),
        val("整千中点", int(whole) + " · " + pct(whole / n, 2)),
        val("尾数为 500 元", int(half - whole) + " · " + pct((half - whole) / n, 2)),
        val("其他中点", int(n - half) + " · " + pct(1 - half / n, 2)),
        h("p", null, "分组时，奇数条取中间的报价中点，偶数条取中间两个值的平均数。因此还能出现四分之一千元等数值。"),
        val("中位数落在半千刻度的组", tied + " / " + medians.length),
        h(
          "p",
          null,
          "分组沿用市场探索的" +
            { f: "职位族", c: "城市", i: "行业" }[s.group] +
            (Studio.showSmall("quotes") ? "，包含低于 30 条的小样本组。" : "，只统计至少 30 条的组。") +
            "报价档位会影响图形，无法据此断定企业偏好半千元发薪。",
        ),
      );
    }
    const choose = (v) => keep({ quote: String(v) });
    const draw = (g, w, H) => {
      if (!subset.length) {
        txt(g, w / 2, H / 2, n ? "当前窗口没有报价，请扩大横轴范围" : "没有匹配记录，请调整筛选", soft);
        return;
      }
      const small = w < 550,
        left = small ? 38 : 57,
        fs = small ? 11 : Math.min(16, w / 56),
        top = H * 0.32,
        base = H - 48;
      const maxWidth = d3.max(subset, (d) => d.width) || 1;
      const x = d3.scaleLinear([0, span], [left, w - 23]),
        y = d3.scaleLinear([0, maxWidth], [base, top + 28]).nice();
      const tx = Studio.current(),
        [xl, xr] = x.range();
      const lo = span * (-tx.x / (tx.k * w)),
        hi = lo + span / tx.k;
      x.domain([lo, hi]);
      const inside = (v) => v >= lo && v <= hi;
      const shown = ordered.filter(([v]) => inside(v));
      const count = d3.scaleLinear([0, ordered[0][1]], [top - 35, 25]),
        peak = d3.max(subset, (c) => c.n);
      const radius = d3.scaleSqrt([0, peak], [0, Math.min(18, w * 0.017)]);
      const color = (v) => (v === mid ? a : exact(v) ? blue : exact(2 * v) ? "var(--lilac)" : b);
      txt(g, 0, 12, "中点频数 · 条", ink, "start", fs);
      txt(g, 0, top + 4, "区间宽度 · 千元", ink, "start", fs);
      if (!inside(mid)) txt(g, w - 4, top + 4, "已选中点在视野外", soft, "end", fs);
      txt(g, w - 2, 12, "窗口内 " + int(d3.sum(shown, (r) => r[1])) + " 条", soft, "end", fs);
      for (const t of x.ticks(small ? 5 : 12)) {
        grid(g, x(t), 25, x(t), base, shade).attr("stroke-dasharray", "3 5");
        txt(g, x(t), base + 14, t, soft, "middle", fs);
      }
      txt(g, (left + w) / 2, H - 9, "报价中点 · 千元 / 月", ink, "middle", fs);
      for (const t of y.ticks(6)) {
        grid(g, left, y(t), w - 18, y(t), shade);
        txt(g, left - 8, y(t), t, soft, "end", fs);
      }
      const dx = x(0.5) - x(0),
        bw = Math.max(2, Math.min(18, dx * 0.68));
      grid(g, left, count(0), w - 18, count(0), soft);
      if (inside(mid)) grid(g, x(mid), 25, x(mid), base, a, 1.1).attr("stroke-dasharray", "4 4");
      for (const [v, total] of shown.slice().reverse()) {
        const bar = g
          .append("rect")
          .attr("x", x(v) - bw / 2)
          .attr("y", count(total))
          .attr("width", bw)
          .attr("height", Math.max(0.9, count(0) - count(total)))
          .attr("rx", 1.5)
          .attr("fill", color(v))
          .attr("opacity", v === mid ? 1 : 0.74);
        target(
          bar.datum({ mid: v }).classed("quotation", true),
          fmt(v) + " 千元",
          [
            ["记录数", int(total)],
            ["占筛选结果", pct(total / n, 2)],
          ],
          () => choose(v),
        );
      }
      if (inside(mid)) {
        const trace = txt(
          g,
          Math.max(left + 26, Math.min(w - 45, x(mid))),
          count(hits) - 11,
          int(hits),
          a,
          "middle",
          fs,
          700,
        );
        trace.attr("paint-order", "stroke").attr("stroke", "var(--bg)").attr("stroke-width", 4);
      }
      const marks = subset
        .filter((c) => inside(c.mid))
        .sort((p, q) => Number(p.mid === mid) - Number(q.mid === mid) || p.n - q.n);
      for (const c of marks) {
        const col = color(c.mid),
          selected = c.mid === mid;
        const dot = Studio.point(
          g,
          x(c.mid),
          y(c.width),
          Math.max(1.65, radius(c.n)) * Math.min(1.45, Math.pow(tx.k, 0.25)),
          col,
        )
          .attr("stroke", col)
          .attr("stroke-width", selected ? 1.8 : 0.7)
          .attr("fill-opacity", selected ? 0.92 : 0.46)
          .attr("opacity", selected ? 1 : 0.82);
        target(
          dot.datum(c).classed("quotation", true),
          label(c) + " 千元",
          [
            ["中点", fmt(c.mid)],
            ["宽度", fmt(c.width)],
            ["记录数", int(c.n)],
            ["同中点内占比", pct(c.n / counts.get(c.mid))],
          ],
          () => choose(c.mid),
        );
      }
      const marksByPay = g.selectAll(".quotation");
      const offers = d3.selectAll("button.offer").data(ranges);
      const interval = g.append("g").attr("pointer-events", "none").attr("class", "interval");
      function drawInterval(item) {
        interval.selectAll("*").remove();
        if (item.width == null) return;
        const start = Math.max(xl, x(item.lo)),
          end = Math.min(xr, x(item.hi)),
          cy = top - 18;
        grid(interval, start, cy, end, cy, a, 2.5);
        for (const pixel of [start, end]) grid(interval, pixel, cy - 5, pixel, cy + 5, a, 2);
        const title = txt(interval, 0, cy, label(item) + " 千元", ink, "middle", fs, 600);
        const width = title.node().getComputedTextLength() + 16;
        const center =
          end + width + 12 < w
            ? end + width / 2 + 9
            : start - width - 9 > left
              ? start - width / 2 - 9
              : Math.max(width / 2, Math.min(w - width / 2, x(item.mid)));
        title.attr("x", center);
        interval.raise();
        interval
          .insert("rect", "text")
          .attr("x", center - width / 2)
          .attr("y", cy - fs * 0.8)
          .attr("width", width)
          .attr("height", fs * 1.6)
          .attr("rx", 4)
          .attr("fill", "var(--panel)")
          .attr("stroke", a);
      }
      const cursor = grid(g, 0, 25, 0, base, ink)
        .attr("pointer-events", "none")
        .attr("stroke-dasharray", "2 4")
        .attr("visibility", "hidden");
      const highlight = (_, item) => {
        if (!inside(item.mid)) return;
        drawInterval(item);
        cursor.attr("x1", x(item.mid)).attr("x2", x(item.mid)).attr("visibility", "visible");
        marksByPay
          .classed("quiet", (d) => d.mid !== item.mid)
          .classed("related", (d) => d.mid === item.mid && (d.ratio == null || item.ratio == null || d === item));
        offers.classed("related", (d) => d === item);
      };
      const clear = () => {
        interval.selectAll("*").remove();
        cursor.attr("visibility", "hidden");
        marksByPay.classed("quiet related", false);
        offers.classed("related", false);
      };
      for (const nodes of [marksByPay, offers])
        nodes.on("pointerenter.trace focus.trace", highlight).on("pointerleave.trace blur.trace", clear);
    };
    screen({
      title: "报价拆解",
      subtitle: "核心城市 · " + int(n) + " 条" + ([3, 4, 5].includes(sample.kind) ? "折算" : "") + "月薪记录",
      views: Studio.marketViews(),
      filters: Studio.chips(),
      tools: [
        Studio.smallToggle("quotes"),
        Studio.control("筛选", Studio.filters),
        select(
          "横轴范围",
          ["15", "30", "60", "100"].map((v) => [v, "≤ " + v + " 千元"]),
          s.quoteMax,
          (quoteMax) => keep({ quoteMax }),
        ),
      ],
      legend: "点越大，区间越常见",
      draw,
      side: [
        h("h2", null, "报价为何集中在半千元？"),
        h(
          ".stack",
          null,
          h("div.number.a", null, pct(half / n, 2)),
          h("p", null, "当前筛选中，报价中点为 500 元整数倍的比例"),
          val("两端均为整千", pct(both / n, 2)),
          val(
            { f: "职位族", i: "行业", c: "城市" }[s.group] + "中位数落在半千刻度",
            medians.length ? tied + " / " + medians.length : "无可比组",
          ),
          btn("为什么会排成横线？", explain, "link"),
        ),
        ...(selected
          ? [
              h(
                ".section.stack.quote-detail",
                null,
                h("h3", null, "中点 " + fmt(mid) + " 千元"),
                val("记录数 / 占当前筛选", int(hits) + " / " + pct(hits / n, 2)),
                h("p", null, "同一中点对应 " + ranges.length + " 种区间，点击区间查看记录。"),
                h(
                  ".offer-list",
                  null,
                  ranges.map((c) =>
                    h(
                      "button.offer",
                      {
                        title: "查看该报价区间的记录",
                        onclick: () =>
                          set({ scene: "lens", range: [mid, mid].join(), offer: String(c.ratio), order: "count" }),
                      },
                      h("span", null, label(c)),
                      h("div", null, h("i", { style: "width:" + (100 * c.n) / hits + "%" })),
                      int(c.n),
                    ),
                  ),
                ),
              ),
              jump("查看同中点记录", () =>
                set({ scene: "lens", offer: "", range: [mid, mid].join(), order: "count" }),
              ),
            ]
          : [jump("重置范围和筛选", () => set({ ...Studio.reset, quoteMax: "100" }))]),
      ],
      foot: "点选中点看报价区间 · 横向缩放，两图联动",
      more: btn("计算方法", explain, "link"),
    });
  }
  Object.assign(Studio, { quotes, quoteProfile });
})();
