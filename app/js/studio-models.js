(function () {
  "use strict";
  const {
    h,
    s,
    D,
    E,
    X,
    F,
    int,
    num,
    signed,
    pct,
    txt,
    grid,
    point,
    label,
    axes,
    tone,
    target,
    pick,
    btn,
    jump,
    val,
    control,
    pair,
    duos,
    tabs,
    select,
    set,
    keep,
    open,
    item,
    screen,
    pages,
    a,
    b,
    ink,
    soft,
    blue,
    shade,
    css,
    requirements,
  } = Studio;
  const P = D.pay,
    C = JOBVIS_PAY_CITY,
    colors = [a, blue, "var(--lilac)", b, "var(--red)", "var(--dim)"];
  const section = (t, ...nodes) => h(".section.stack", null, h("h3", null, t), nodes);
  const drill = (patch) => set({ ...Studio.reset, scene: "lens", group: "f", ...patch });
  const size = () =>
    Studio.rowCount(
      s.density === "dense" && innerWidth > 980
        ? Math.max(12, Math.floor((innerHeight - 206) / 32))
        : innerHeight < 810
          ? 10
          : 14,
    );
  const bar = (g, x, y, w, h, c) =>
    g
      .append("rect")
      .attr("x", x)
      .attr("y", y)
      .attr("width", Math.max(0.2, w))
      .attr("height", Math.max(0.2, h))
      .attr("fill", c);
  const ramp = (v, peak, mid = 0) =>
    v == null
      ? "var(--wash)"
      : d3.interpolateRgb(css("grid"), css(v < mid ? "b" : "a"))(Math.sqrt(Math.min(1, Math.abs(v - mid) / peak)));
  const segmentFor = (id) => Object.keys(C.lq.columns).find((k) => C.lq.columns[k].includes(id));
  function cells(g, w, H, rows, cols, data, left = 75) {
    const compact = w < 520,
      angle = cols.length > 8 && w / cols.length < 54;
    const grouped = rows === ids,
      cityGrid = grouped && cols === ids;
    const top = (angle ? 58 : 40) + (grouped ? 25 : 0),
      l = grouped ? (compact ? 65 : 120) : compact ? Math.min(left, 58) : left;
    const dx = (w - l - 2) / cols.length,
      dy = (H - top - 6) / rows.length;
    if (grouped) {
      const bands = g.append("g").attr("data-band", "tiers");
      let start = 0;
      for (const [level, entries] of d3.groups(cities, (c) => c.group)) {
        const n = entries.length,
          y = top + start * dy,
          x = l + start * dx,
          col = start ? "var(--lilac)" : blue;
        grid(bands, compact ? 16 : 24, y + 2, compact ? 16 : 24, y + n * dy - 2, col, 2.5);
        const letters = [...level],
          step = Math.min(17, (dy * n - 4) / letters.length);
        letters.forEach((ch, k) =>
          txt(
            bands,
            compact ? 6 : 10,
            y + (n * dy) / 2 + (k - (letters.length - 1) / 2) * step,
            ch,
            col,
            "middle",
            Math.min(step, compact ? 10 : 14),
            650,
          ),
        );
        if (cityGrid) {
          grid(bands, x + 2, 21, x + n * dx - 2, 21, col, 2.5);
          txt(
            bands,
            x + (n * dx) / 2,
            10,
            level + (compact ? "" : " · " + n + " 城"),
            col,
            "middle",
            compact ? 11 : 14,
            650,
          );
        }
        start += n;
      }
      if (!compact) {
        txt(bands, 45, top - 19, "采集", soft, "middle", 12);
        txt(bands, l - 11, top - 19, "城市", soft, "end", 12);
        cities.forEach((r, i) =>
          txt(bands, 45, top + (i + 0.5) * dy, r.crawl, soft, "middle", Math.min(13, 0.54 * dy)),
        );
      }
      if (!cityGrid) {
        const complete = s.cseg === "all";
        txt(
          bands,
          l - 4,
          10,
          complete ? "主查询段" : compact ? "千元" : "月薪中位 · 千元",
          soft,
          "end",
          compact ? 10 : 12,
        );
        cols.forEach((id, i) => {
          if (complete) {
            const seg = segmentFor(id),
              col = { S1: blue, S2: "var(--lilac)", S3: b }[seg],
              cx = l + (i + 0.5) * dx;
            grid(bands, cx - dx * 0.44, 22, cx + dx * 0.44, 22, col, 3);
            if (dx >= 11) txt(bands, cx, 10, seg, col, "middle", Math.min(11, dx * 0.62), 660);
          } else if (dx > 16)
            txt(
              bands,
              l + (i + 0.5) * dx,
              10,
              num(JV.fam.get(id).sal[1], 1),
              blue,
              "middle",
              Math.min(13, dx / 2.6),
              670,
            );
        });
      }
    }
    g.node().matrixLayout = { left: l, top, dx, dy, rows, cols, data };
    const fs = Math.max(9, Math.min(18, dx / 3.8, dy * 0.46));
    cols.forEach((v, i) => {
      if (grouped && !cityGrid && dx < 11 && i % Math.ceil(11 / dx) !== 0 && v !== s.fam) return;
      const x = l + (i + 0.5) * dx - (angle ? 7 : 0);
      const t = txt(
        g,
        x,
        top - 19,
        v,
        soft,
        "middle",
        Math.min(17, Math.max(compact ? 9 : 11, angle ? Math.min(compact ? 10 : 14, dx * 0.65) : dx / 4.7)),
      );
      t.attr("data-col", i);if(cityGrid&&v===s.city2)t.attr("fill",b).attr("font-weight",800);
      if (angle)
        t.attr("transform", "rotate(-60 " + x + " " + (top - 19) + ")")
          .attr("text-anchor", "start")
          .attr("y", top - 20);
    });
    rows.forEach((v, i) => {
      txt(g, l - 10, top + (i + 0.5) * dy, v, soft, "end", Math.min(17, dy * 0.55, compact ? 10 : 16)).attr(
        "data-row",
        i,
      );
      if(cityGrid&&v===s.city)g.select('[data-row="'+i+'"]').attr("fill",a).attr("font-weight",800);
      cols.forEach((_, j) => {
        const { value, text, color, fn, tip, detail, selected } = data(i, j);
        const x = l + j * dx,
          y = top + i * dy;
        const el = bar(g, x + 1.5, y + 1.5, dx - 3, dy - 3, color).attr("rx", Math.min(4, dx / 9));
        el.attr("data-cell", [i, j]);
        if (selected) el.attr("stroke", ink).attr("stroke-width", 2.5);
        if (tip) target(el, tip, detail, fn);
        if (text && (!cityGrid || i===JV.core.get(s.city).i || j===JV.core.get(s.city2).i) && (cols.length === 7 || dx > 35 || (grouped && dx > 13 && value == null))) {
          const col = d3.color(color),
            light = col && d3.lab(col).l > 62;
          txt(
            g,
            x + dx / 2,
            y + dy / 2,
            text,
            value == null ? soft : light ? "#071522" : "#fff",
            "middle",
            fs,
            selected ? 850 : 550,
          ).attr("class", "cell-text");
        }
      });
    });
    Studio.linkCells(g, rows, cols, l, top, dx, dy);
  }
  const payViews = () => tabs(
    [["profile","薪酬剖面"],["grid","门槛矩阵"],["model","条件溢价"],["pattern","计酬方式"]],
    s.payView==="ranks" ? "model" : s.payView, payView => {
      if (payView===s.payView) return;
      if (s.payView==="profile" && payView==="grid")
        return keep({payView,heat:"gap",payDetail:"joint",previewGate:""});
      set({payView,...(s.payView==="profile" && payView==="model" ? {part:"job"} : {})});
    });
  const index = new Map([...P.cube, ...JOBVIS_PAY_SPARSE.core].map((r) => [r.slice(0, 4).join(), r.slice(4)]));
  const titleCell = (i, j) => JV.EDU[i] + " · " + JV.EXP[j];
  const salary = (i, j, id) =>
    (Studio.showSmall("grid") && JOBVIS_QUOTES.sparse[[id || "*", i, j].join()]) ||
    index.get([-1, i, j, JV.fam.get(id)?.i ?? -1].join()) || [0];
  // Read exactly the monthly records in the chosen education × experience cell.
  function cellDistribution(e, x, solo, gap, visit) {
    const d = Studio.decode(),
      buckets = [[], []],
      A = E.families.indexOf(s.fam),
      B = E.families.indexOf(s.fam2);
    for (let k = 0; k < E.n; k++) {
      if (!d.m[k] || d.e[k] !== e || d.x[k] !== x) continue;
      const family = d.f[k];
      if ((solo || gap) && family !== A && !(gap && family === B)) continue;
      buckets[gap && family === B ? 1 : 0].push(E.midpoints[d.pay[k]]);
    }
    const sets = buckets.slice(0, gap ? 2 : 1).map((values, i) => {
      values.sort(d3.ascending);
      const n = values.length,
        visible = n > 0 && (n >= 30 || Studio.showSmall("grid"));
      return {
        n,
        visible,
        values: visible ? values : [],
        color: i ? b : a,
        within: gap ? (i ? "b" : "a") : solo ? "a" : "all",
        name: gap ? (i ? s.fam2 : s.fam) : solo ? s.fam : "全体",
        q: visible ? [0.1, 0.25, 0.5, 0.75, 0.9].map((p) => d3.quantileSorted(values, p)) : [],
      };
    });
    const active = sets.filter((d) => d.visible);
    const money = d3.format(".2~f");
    if (!active.length)
      return h(
        ".cell-empty",
        null,
        h("b", null, sets.some((d) => d.n) ? "样本不足 30 条" : "该组合没有月薪记录"),
        h(
          "p",
          null,
          sets.some((d) => d.n) ? "可临时显示当前矩阵的小样本统计，结果仅供探索。" : "请选择其他学历或经验组合。",
        ),
        sets.some((d) => d.n)
          ? btn("在此矩阵显示小样本", () => document.querySelector('[data-sample="grid"]').click(), "field")
          : null,
      );
    const plot = Studio.mini((g, w, H) => {
      const left = 39,
        top = 11,
        width = w - left - 6,
        base = H - 25;
      const hi = d3.max(active, (d) => d3.quantileSorted(d.values, 0.98));
      const unit =
        [0.25, 0.5, 1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find(
          (v) => hi / v <= Math.min(31, Math.max(12, width / (gap ? 16 : 12))),
        ) || 10;
      const n = Math.max(5, Math.ceil(hi / unit) + 1),
        last = n * unit;
      const overflow = active.some((d) => d.values.at(-1) >= last),
        count = n + Number(overflow);
      const dx = width / count;
      for (const row of active) {
        row.bins = Array.from({ length: count }, () => []);
        for (const v of row.values) row.bins[Math.min(n, Math.floor(v / unit))].push(v);
      }
      const peak = d3.max(active, (r) => d3.max(r.bins, (bin) => bin.length / r.n));
      const scale = d3.scaleLinear([0, peak], [base, top]).nice(3);
      const fs = Math.max(10, Math.min(13, w / 31));
      for (const t of scale.ticks(base < 112 ? 2 : 4)) {
        grid(g, left, scale(t), w - 5, scale(t), shade);
        txt(g, left - 5, scale(t), pct(t, 0), soft, "end", fs);
      }
      const every = Math.ceil(45 / dx);
      for (let j = 0; j < count; j++) {
        const px = left + j * dx,
          lo = j * unit,
          tail = j === n;
        if (tail || (j % every === 0 && (!overflow || j <= n - every))) {
          txt(g, px, base + 15, (tail ? "≥" : "") + money(lo), soft, tail ? "end" : "middle", fs);
        }
        if (tail) grid(g, px, top, px, base, soft).attr("stroke-dasharray", "3 3");
        const group = g.append("g").attr("class", "wage-bin").attr("data-bin", j);
        bar(group, px, top - 5, dx, base - top + 6, "transparent").attr("class", "hit");
        const detail = [],
          amounts = [];
        active.forEach((row, i) => {
          const bin = row.bins[j],
            share = bin.length / row.n,
            barWidth = dx / active.length,
            y = scale(share);
          if (bin.length) {
            bar(group, px + i * barWidth + 1, y, Math.max(1, barWidth - 2), base - y, row.color)
              .attr("rx", Math.min(2, barWidth / 5))
              .attr("fill-opacity", 0.83)
              .attr("data-n", bin.length);
            amounts.push(bin[0], bin.at(-1));
          }
          detail.push(
            [row.name + " · 档内", int(bin.length) + " 条 · " + pct(share, 2)],
            [row.name + " · ≥ " + money(lo) + " 千元", pct((row.n - d3.bisectLeft(row.values, lo)) / row.n, 2)],
          );
        });
        const name = (tail ? "≥ " + money(lo) : money(lo) + " ≤ 月薪 < " + money(lo + unit)) + " 千元";
        target(
          group,
          name,
          detail,
          amounts.length
            ? () => visit(d3.extent(amounts).join(), active.length === 2 ? "pair" : active[0].within)
            : null,
        );
      }
      for (const row of active) {
        const center = left + (row.q[2] / unit) * dx;
        grid(g, center, top - 2, center, base, ink, 1.25)
          .attr("stroke-dasharray", "4 3")
          .attr("pointer-events", "none");
        point(g, center, top - 2, 3.2, row.color)
          .attr("stroke", ink)
          .attr("pointer-events", "none");
      }
    });
    plot.classList.add("cell-hist");
    return [
      h(
        ".row.cell-key",
        null,
        h("span", null, gap ? "各族档内占比 · 千元/月" : "档内占比 · 千元/月"),
        h("span", null, "┊ 中位数"),
      ),
      plot,
      h(
        ".cell-quantiles",
        null,
        h("span", null, "分位点", Studio.question("分位点")),
        ["10%", "25%", "50%", "75%", "90%"].map((t) => h("span", null, t)),
        sets.map((r) => [
          h("b", { style: "color:" + r.color }, r.name + (r.n && r.n < 30 && r.visible ? "*" : "")),
          r.visible
            ? r.q.map((v) => h("b", null, money(v)))
            : h("span.no-quantile", null, r.n ? "少于 30 条，已隐藏" : "无记录"),
        ]),
      ),
      h("p", null, "悬停查看档内记录数与达标占比，单击柱形查看对应样本。"),
    ];
  }
  function pay() {
    if (s.payView==="profile") return Studio.salaryProfile(payViews());
    if (s.payView === "model" || s.payView === "ranks") return model();
    if (s.payView === "pattern") return pattern();
    const gap = s.heat === "gap",
      solo = !gap && s.pfam === "1",
      id = solo ? s.fam : null;
    const [e, x] = s.cell.split(",").map(Number),
      stats = Studio.aggregate({ ...s, ...Studio.reset, group: "f" });
    const get = (i, j) => {
      const k = 7 * i + j,
        u = stats.ta[k] / stats.a.n,
        v = stats.tb[k] / stats.b.n;
      const [n, lo, mid, hi] = salary(i, j, id);
      return { n, lo, mid, hi, u, v, z: gap ? (u - v) * 100 : mid };
    };
    const r = get(e, x),
      peak = d3.max(d3.range(49), (k) => Math.abs(get(Math.floor(k / 7), k % 7).z)) || 1;
    const fmt = (t) => (t == null ? "—" : gap ? signed(t) : num(t));
    const visit = (range = "", within = gap ? "pair" : solo ? "a" : "all") =>
      drill({ within, range, filter: [-1, -1, e, x, -1, 0].join() });
    const focus = gap ? "gap" : solo ? "a" : "all";
    const row = (f) => {
      const [n, lo, mid, hi] = salary(e, x, f);
      return val(
        f + "　" + int(n) + " 条",
        mid == null ? "—" : num(mid) + (n < 30 ? "*" : "") + "　[" + num(lo) + ", " + num(hi) + "]",
      );
    };
    screen({
      title: gap ? "门槛差异" : "月薪矩阵",
      subtitle:
        "核心城市　·　" +
        (gap
          ? "各格占本族比例之差"
          : (id || "全部职位族") + "　" + int(solo ? stats.a.n : stats.all.n) + " 条月薪记录"),
      tools: [
        Studio.smallToggle("grid"),
        select(
          "矩阵指标",
          [
            ["all", "全部月薪"],
            ["a", s.fam + " 月薪"],
            ["gap", "占比差 A − B"],
          ],
          focus,
          (k) => set({ heat: k === "gap" ? "gap" : "share", pfam: k === "a" ? "1" : "0" }),
        ),
      ],
      views: payViews(),
      legend: gap ? "青 A 更多　金 B 更多 · 百分点" : "中位数 · 千元 / 月",
      draw: (g, w, H) =>
        cells(
          g,
          w,
          H,
          JV.EDU.slice().reverse(),
          JV.EXP,
          (rev, j) => {
            const i = 6 - rev,
              t = get(i, j);
            return {
              value: t.z,
              color: ramp(t.z, peak),
              selected: i === e && j === x,
              text:
                !gap && t.n && t.mid == null
                  ? int(t.n) + " 条"
                  : fmt(t.z) + (!gap && t.mid != null && t.n < 30 ? "*" : ""),
              tip: titleCell(i, j),
              detail: gap
                ? [
                    [s.fam, pct(t.u, 2)],
                    [s.fam2, pct(t.v, 2)],
                    ["相差", signed(t.z, 2) + " 个百分点"],
                  ]
                : [
                    ["记录数", int(t.n)],
                    ["月薪中位", fmt(t.mid) + (t.mid != null && t.n < 30 ? "*" : "")],
                    ["中间一半", t.mid ? num(t.lo) + " – " + num(t.hi) : t.n ? "样本不足" : "无记录"],
                  ],
              fn: () => keep({ cell: [i, j].join() }),
            };
          },
          94,
        ),
      side: [
        ...pair(),
        h(
          ".stack",
          null,
          h("h3", null, titleCell(e, x)+(gap&&s.payDetail==="joint"?" · 全部薪档":"")),
          h(".number.a", null, fmt(r.z) + (gap ? " 个百分点" : r.n < 30 && r.mid != null ? "*" : "")),
          h(
            "p",
            null,
            gap
              ? s.fam+" "+pct(r.u,2)+" − "+s.fam2+" "+pct(r.v,2)
              : int(r.n) +
                  " 条记录　·　" +
                  (r.mid ? "中间一半 " + num(r.lo) + " – " + num(r.hi) + " 千元" : r.n ? "样本不足" : "无记录"),
          ),
        ),
        section(h("span", null, "月薪中位数与四分位区间", Studio.question("四分位区间")), row(s.fam), row(s.fam2)),
        h(
          ".section.grow.cell-details",
          null,
          tabs(
            [
              ["hist", "档内薪资分布"],
              ["exp", "各经验档构成"],
              ...(gap ? [["joint","同档重合"]] : []),
            ],
            !gap && s.payDetail==="joint" ? "hist" : s.payDetail,
            (payDetail) => keep({ payDetail }),
          ),
          gap && s.payDetail==="joint" ? Studio.jointReading(e,x) : s.payDetail !== "exp"
            ? cellDistribution(e, x, solo, gap, visit)
            : [
                h("p", null, JV.EDU[e] + " · 各经验档占本族全部月薪记录的比例"),
                duos(
                  JV.EXP.map((t, i) => [t, get(e, i).u, get(e, i).v]),
                  (v) => pct(v, 2),
                  (j) => keep({ cell: [e, j].join() }),
                ),
              ],
        ),
        jump("查看这个组合的分布", () => visit()),
      ],
      foot: gap
        ? "单击查看两族在该格的样本量。占比分母为各族月薪记录。"
        : Studio.showSmall("grid")
          ? "* 少于 30 条，仅供探索。空格表示无记录。"
          : "单击查看分布 · 小样本仅列条数，横线表示无记录。",
    });
  }
  const indA = () => s.ind || "CbBLwi";
  const indPair = () =>
    pair(
      "行业对比",
      indA(),
      s.ind2,
      D.industries.map((r) => [r.id, JV.names.industry(r.id), r.id]),
      (ind, ind2, patch) => keep({ ind, ind2, ...patch }),
    );
  JV.registerField("payLevel","",v=>!v || Object.values(P.ladder).some(rows=>rows.some(r=>r.level===v)));
  function model() {
    const part = s.part === "all" ? "job" : s.part,
      job = part === "job",
      ind = part === "industry",
      edu = part === "edu";
    const labels = [
      ["job", "职位族"],
      ["industry", "行业"],
      ["edu", "学历"],
      ["exp", "经验"],
    ];
    const data = (
      job
        ? F.map((f) => ({ id: f.id, p: f.premium[0], lo: f.premium[1], hi: f.premium[2] }))
        : ind
          ? P.industry
          : P.ladder[edu ? "学历" : "经验"]
    )
      .slice()
      .sort((u, v) => v.p - u.p);
    const base = job || ind ? "同维度加权平均" : edu ? "大专" : "1–3 年";
    const compare = job ? Studio.selected() : ind ? Studio.selected(indA(), s.ind2) : [];
    const { rows, pager } = pages(data, size(), compare);
    const focus = (id, ev) => (job ? pick(id, ev) : pickIndustry(id, ev));
    const stat = (r) => signed(r.p) + "%";
    const ci = (r) => signed(r.lo) + "% 至 " + signed(r.hi) + "%";
    const active=compare.length ? null : rows.find(r=>r.level===s.payLevel);
    screen({
      title: "条件溢价",
      subtitle: "核心城市　·　对数月薪模型　·　相对" + base,
      tools: [select("解释变量", labels, part, (part) => set({ part }))],
      views: payViews(),
      draw: (g, w, H) => {
        const small = w < 520,
          l = small ? 70 : 124,
          reserve = compare.length ? (small ? 60 : 100) : (small ? 100 : 165);
        const x = d3
          .scaleLinear(
            [
              Math.min(
                0,
                d3.min(data, (r) => r.lo),
              ),
              d3.max(data, (r) => r.hi),
            ],
            [l, w - reserve],
          )
          .nice();
        const dy = (H - 46) / rows.length,
          fs = Math.min(small ? 11 : 18, dy * 0.59);
        for (const t of x.ticks(Math.max(2,Math.min(8,Math.floor((w-l-reserve)/46))))) {
          grid(g, x(t), 12, x(t), H - 35, t === 0 ? soft : shade);
          txt(g, x(t), H - 16, t + "%", soft, "middle", fs);
        }
        rows.forEach((r, i) => {
          const y = 16 + dy * (i + 0.5),
            col = r.id && compare[0] === r.id ? a : r.id && compare[1] === r.id ? b : r.p < 0 ? "var(--red)" : blue;
          if (r===active) bar(g,0,y-dy*.44,w,dy*.88,"var(--wash)").attr("rx",4);
          txt(g, 3, y, r.id || r.level, compare.includes(r.id) || r===active ? col : ink, "start", fs, 600);
          grid(g, x(0), y, x(r.p), y, col, dy * 0.21).attr("opacity", 0.21);
          grid(g, x(r.lo), y, x(r.hi), y, col, 3);
          for (const t of [r.lo, r.hi]) grid(g, x(t), y - 5, x(t), y + 5, col, 1.6);
          point(g, x(r.p), y, Math.min(6, dy * 0.18), col);
          txt(g,w-2,y-(compare.length?0:fs*.58),stat(r),col,"end",fs,600);
          if(!compare.length)
            txt(g,w-2,y+fs*.67,"["+num(r.lo)+", "+num(r.hi)+"]",soft,"end",fs*.87)
              .attr("class","level-interval");
          target(
            bar(g, 0, y - dy / 2, w, dy, "transparent"),
            r.id || r.level,
            [
              ["溢价", stat(r)],
              ["95% 区间", ci(r)],
            ],
            (ev) => (r.id ? focus(r.id, ev) : keep({payLevel:r===active?"":r.level})),
            r.id ? Studio.pickHint(r.id,...compare) : "",
          );
        });
      },
      side: [
        ...(compare.length ? [
          ...(ind ? indPair() : pair()),
          section("溢价与 95% 区间",...compare.map(id=>{
            const r=data.find(t=>t.id===id);
            return val(id,r?stat(r)+"　["+num(r.lo)+", "+num(r.hi)+"]":"无样本");
          }))
        ] : []),
        h(
          ".section.grow",
          null,
          h("h3", null, "逐项加入变量 · 累计 R²"),
          P.cumulative.map((r) =>
            h(".progress", null, r.step, h("i", { style: "width:" + r.r2 * 200 + "%" }), pct(r.r2)),
          ),
        ),
        h("p", null, "按企业聚类计算区间。解释度增量与变量纳入顺序有关，条件差异不能解释为因果效应。"),
        jump("比较城市层级回报", returns),
      ],
      pointPick:!!compare.length,
      foot: job&&!Studio.solo()?btn("改按企业等权，比较行业调整前后 →",
        ()=>set({scene:"check",test:"7",spec:"no_industry",swarm:"level"}),"link",
        {title:"保留两族，改用核心城市月薪样本，按企业等权重新比较"}):
        compare.length ? "" : "括号内为 95% 区间（%） · 点行标记",
      more: pager,
    });
  }
  function returns() {
    open(
      "城市层级与门槛回报",
      h("p", null, "下列区间为 95% 置信区间。全国样本中学历相对大专，经验相对 1–3 年。"),
      Studio.selected().map((id) => {
        const [p, l, u, x, y] = JV.fam.get(id).tier_gap;
        return section(
          id + " · 核心城市",
          val("一线型 / 新一线型中位数（千元）", num(x) + " / " + num(y)),
          val("控制门槛与短期计酬后", signed(p) + "%　[" + num(l) + ", " + num(u) + "]"),
        );
      }),
      h("h3", null, "全国可比样本 · 各组回报"),
      C.returns.map((r) =>
        section(
          r.group + "　" + int(r.n) + " 条",
          ...Object.entries(r.values).map(([name, [p, l, u]]) =>
            val(name, signed(p) + "%　[" + num(l) + ", " + num(u) + "]"),
          ),
        ),
      ),
    );
  }
  function deviations(g, w, H, rows) {
    const left = w < 540 ? 36 : 52,
      dx = (w - left) / P.patterns.length,
      dy = (H - 33) / rows.length;
    const diff = (f, j) => f.pattern[j] - P.pattern_summary[j].share;
    const peak = d3.max(F, (f) => d3.max(P.patterns, (_, j) => Math.abs(diff(f, j)))) || 1;
    const fs = Math.min(15, dy * 0.57, dx / 4.6);
    const lanes = rows.map((f,i)=>g.append("g").attr("data-track",f.id).attr("data-pos",32+(i+.5)*dy));
    P.patterns.forEach((name, j) => {
      const cx = left + dx * (j + 0.5);
      grid(g, cx, 27, cx, H, "var(--edge)").attr("stroke-dasharray", "2 3");
      txt(
        g,
        cx,
        13,
        dx > 95 ? name : name.slice(0, 2),
        j === +s.patternSort ? ink : soft,
        "middle",
        Math.max(11, Math.min(dx / 6, 15)),
        650,
      )
        .attr("class", "sort-by")
        .attr("pointer-events", "auto")
        .on("click", () => set({ patternSort: String(j) }));
      rows.forEach((f, i) => {
        const delta = diff(f, j),
          cy = 32 + (i + 0.5) * dy,
          px = cx + (delta / peak) * dx * 0.46;
        if (!j) txt(lanes[i], 1, cy, f.id, tone(f.id) || ink, "start", Math.max(10, fs), 650);
        const node = lanes[i].append("g").attr("data-type", name);
        bar(node, cx - dx * 0.49, cy - dy * 0.48, dx * 0.98, dy * 0.96, "transparent").attr("class", "hit");
        const color = delta >= 0 ? a : b;
        grid(node, cx, cy, px, cy, color, Math.max(3, dy * 0.26)).attr("opacity", 0.62);
        point(node, px, cy, Math.min(3, dy * 0.12), color);
        if (dx >= 86) txt(node, cx + (delta < 0 ? 6 : -6), cy, signed(delta), soft, delta >= 0 ? "end" : "start", fs);
        target(
          node,
          f.id + " · " + name,
          [
            ["族内占比", num(f.pattern[j], 2) + "%"],
            ["全体占比", num(P.pattern_summary[j].share, 2) + "%"],
            ["差值", signed(delta, 2) + " 个百分点"],
          ],
          (ev) => pick(f.id, ev), Studio.pickHint(f.id),
        );
      });
    });
  }
  function pattern() {
    const idx = +s.patternSort;
    const { rows, pager } = pages(
      F.slice().sort((u, v) => v.pattern[idx] - u.pattern[idx]),
      size(),
      Studio.selected(),
    );
    const bars = P.patterns.map((name, i) => [
      h("span.pattern-name",null,name,h("small",null,"全体 "+num(P.pattern_summary[i].share)+"%")),
      JV.fam.get(s.fam).pattern[i] / 100,
      Studio.solo()?undefined:JV.fam.get(s.fam2).pattern[i] / 100,
    ]);
    screen({
      title: "计酬方式",
      subtitle: "核心城市　·　各职位族内占比",
      views: payViews(),
      legend: s.deviation === "1" ? "相对全体 · 百分点" : "每行合计 100%",
      tools: [
        btn(
          s.deviation === "1" ? "占比堆叠" : "偏离全体",
          () => keep({ deviation: s.deviation === "1" ? "0" : "1" }),
          "field" + (s.deviation === "1" ? ".active" : ""),
        ),
        select(
          "按占比排序",
          P.patterns.map((v, i) => [String(i), v]),
          s.patternSort,
          (patternSort) => set({ patternSort }),
        ),
      ],
      draw: (g, w, H) => {
        if (s.deviation === "1") return deviations(g, w, H, rows);
        const l = 52,
          r = w - 5,
          dy = (H - 44) / rows.length,
          fs = Math.min(16, w / 32, dy * 0.54);
        for (const v of [0, 0.25, 0.5, 0.75, 1]) {
          const x = l + (r - l) * v;
          grid(g, x, 36, x, H, shade);
          txt(g, x, 16, pct(v, 0), soft, v === 1 ? "end" : "middle", fs);
        }
        rows.forEach((f, i) => {
          const y = 41 + (i + 0.5) * dy;
          const lane=g.append("g").attr("data-track",f.id).attr("data-pos",y);
          txt(lane, 1, y, f.id, tone(f.id) || ink, "start", Math.max(fs, 13), 650);
          let x = l;
          f.pattern.forEach((val, j) => {
            const len = (val / 100) * (r - l);
            if (val)
              target(
                bar(lane, x, y - 0.29 * dy, len, dy * 0.58, colors[j]).attr("data-type", P.patterns[j]),
                f.id + " · " + P.patterns[j],
                [["占比", num(val, 2) + "%"]],
                (ev) => pick(f.id, ev), Studio.pickHint(f.id),
              );
            if (len > fs * 3.9)
              txt(lane, x + len / 2, y, num(val) + "%", s.skin === "obsidian" ? "#0b1724" : "#fff", "middle", fs).attr(
                "data-type",
                P.patterns[j],
              );
            x += len;
          });
        });
      },
      side: [
        ...pair(),
        h(".section.grow", null, h("h3", null, Studio.selected().join(" / ")+" · 计酬占比"), duos(bars)),
        jump("检验短期计酬的影响", () => set({ scene: "check", test: "1" })),
      ],
      pointPick:true,
      foot: s.deviation === "1" ? "点击列名按该类占比排序" : "点击图例突出一种计酬方式",
      more: pager,
    });
  }
  const cities = Array.from(JV.core.values()),
    ids = cities.map((d) => d.city);
  const cityViews = () => {
    const active=({both:"nation",facets:"lq"})[s.cityView] || s.cityView;
    return tabs([["core","城市相似度"],["lq","职位偏好"],["nation","全国分型"],["blocks","采集分段"]],
      active,cityView=>{if(active!==cityView)set({cityView,slot:"a"})});
  };
  const cityPair = () =>
    pair(
      "城市对比",
      s.city,
      s.city2,
      ids.map((id) => [id, JV.names.city(id), id + " · " + JV.core.get(id).group]),
      (city, city2) => keep({ city, city2 }),
    );
  const sim = (i, j) => D.cities.sim[i][j];
  const interval = (i, j) =>
    D.cities.sim_detail[[i, j].sort(d3.ascending).join("-")]
      .slice(0, 2)
      .map((v) => num(v, 3))
      .join(" – ");
  const line = (t, v, fn, c = "") =>
    btn([h("span", null, t), h("span", null, v)], fn, "line-item" + (c ? "." + c : ""));
  JV.registerField("cityDetail","preference",v=>["preference","requirements"].includes(v));
  function topFamilies(c) {
    // 编码来自核心城市偏好表。两城都用合并有效查询段的区位熵，不混入主段值。
    // 前三的标签取原始表直接保留的两位小数，避免从三位小数再次舍入。
    return new Map((c.pref_family||"").split("；").flatMap(t=>{
      const m=t.match(/^(\S+) .*\(([\d.]+)\)$/);
      return m&&JV.fam.has(m[1])?[[m[1],m[2]]]:[];
    }));
  }
  function cityPreferences(u,v) {
    const industry=c=>(c.pref_industry||"").split("；").flatMap(t=>{
      const m=t.match(/^([^()]+)\(([\d.]+),([\d.]+%)\)$/);
      return m&&JV.ind.has(m[1])?[{id:m[1],ratio:+m[2],share:m[3]}]:[];
    });
    const both=[u,v], sectors=both.map(industry), leaders=both.map(topFamilies);
    const shared=id=>leaders.every(list=>list.has(id));
    const families=[...new Set(leaders.flatMap(list=>[...list.keys()]))].sort((x,y)=>Number(shared(y))-Number(shared(x)));
    const ratio=(id,c)=>JV.fam.get(id).lq[c.i];
    const max=Math.max(1,d3.max(families,id=>d3.max(both,c=>ratio(id,c)))||0);
    const value=(id,i)=>leaders[i].get(id)??num(ratio(id,both[i]),2);
    function barCell(id,i){
      const x=ratio(id,both[i]), first=leaders[i].has(id);
      const title=x==null?"无有效查询段":value(id,i)+" 倍"+(first?" · 本城前三":"");
      return h("span.cc-value."+(i?"b":"a")+(first?".cc-leader":""),{title},
        h("span.cc-rule",null,x==null?null:h("i",{style:"width:"+100*x/max+"%"})),value(id,i));
    }
    const jobs=families.map(id=>{
      const label=JV.names.family(id)+" · "+both.map((c,i)=>c.city+" "+value(id,i)).join(" / ");
      const target=Studio.cityFamily(id);
      return btn([h("span",null,id),both.map((c,i)=>barCell(id,i))],
        target.go,"cc-fam"+(shared(id)?".rb-shared":""),{"data-city-family":id,"aria-label":label+"，"+target.label,
          title:label+"。"+target.label+"，范围为全部核心城市。"});
    });
    function sectorList(list,i){
      return h(".cc-sector-list."+(i?"b":"a"),null,list.map(({id,ratio,share})=>
        btn([h("span",null,id),h("b",null,num(ratio,2))],()=>{
          const other=sectors[1-i].find(d=>d.id!==id);
          set({scene:"industry",slice:"all",thin:"1",selection:"",slot:"a",solo:"0",
            ind:id,ind2:other?.id||s.ind2});
        },"cc-sector",{"data-city-sector":id,
          title:both[i].city+" · "+id+" 占 "+share+"。查看核心城市行业分型，与另一城不同的首个行业对照。",
          "aria-label":both[i].city+" "+id+" "+num(ratio,2)+" 倍，查看行业分型"})));
    }
    return h(".cc-prefs",null,
      h(".cc-fam.cc-head",null,h("b",null,"职位族"),h("b.a",null,u.city),h("b.b",null,v.city)),
      h(".cc-jobs",{style:"--cc-one:"+100/max+"%"},jobs),
      h(".cc-sectors",null,both.map((c,i)=>h("div",null,
        h(".cc-head",null,"行业 · ",h(i?"b.b":"b.a",null,c.city)),
        sectorList(sectors[i],i)))),
      h("p",null,"粗体为各城前三    ·    刻线为预期值"));
  }
  function city() {
    if (s.cityView==="blocks") return Studio.queryBlocks(cityViews(),cityPair());
    if (s.cityView === "facets" || s.cityView === "lq") return Studio.cityFacets(cityViews);
    if (s.cityView === "nation" || s.cityView === "both") return nation();
    const u = JV.core.get(s.city),
      v = JV.core.get(s.city2);
    const near = cities.filter((t) => t !== u).sort((p, q) => sim(u.i, q.i) - sim(u.i, p.i));
    const range = d3.max(D.cities.sim.flat(), Math.abs);
    function inspect() {
      open(
        "城市招聘偏好",
        h(
          "p",
          null,
          "职位族参照同采集组同段的新一线型城市，行业按查询段与职位族构成校正。括号中为观察量与预期量之比，行业同时给出样本份额。",
        ),
        h("p",null,"侧栏合列两城各自偏好最高的三个职位族，共同入选的排在前面。每城从至少 100 条的职位族中选择。横线上的短刻度为预期的 1 倍，横杠表示缺少有效查询段。行业按两城各自的偏好排序，在常见行业中仅列本城份额至少 1% 的前三项。"),
        [u, v].map((c) =>
          section(
            c.city + "　" + c.group,
            val("记录 / 企业", int(c.n) + " / " + int(c.n_company)),
            val("最近邻 / 重抽样稳定率", c.nearest + " / " + pct(c.nearest_stability)),
            h("h3", null, "职位族"),
            h("p", null, c.pref_family || "—"),
            h("h3", null, "行业"),
            h("p", null, c.pref_industry || "—"),
          ),
        ),
      );
    }
    screen({
      title: "城市相似度",
      subtitle: "核心城市　·　校正查询覆盖差异",
      tools: [btn("分段学历", () => {
        const other = topFamilies(v);
        const shared = [...topFamilies(u).keys()].filter(id => other.has(id));
        Studio.segmentDegrees(u, v, shared.includes(s.fam) ? s.fam : shared[0] || s.fam);
      }, "field"), btn("偏好详情", inspect, "field")],
      views: cityViews(),
      legend: "校正后相似度",
      draw: (g, w, H) =>
        cells(
          g,
          w,
          H,
          ids,
          ids,
          (i, j) => {
            if (i === j) return { color: "transparent" };
            const z = sim(i, j);
            return {
              value: z,
              text: num(z, 2).replace(/^(-?)0\./, "$1."),
              color: ramp(z, range),
              selected: i === u.i && j === v.i,
              tip: ids[i] + " · " + cities[i].group + " × " + ids[j] + " · " + cities[j].group,
              detail: [
                ["相似度", num(z, 4)],
                ["采集组", cities[i].crawl + " / " + cities[j].crawl],
                ["月薪中位 · 千元", num(cities[i].sal[1], 2) + " / " + num(cities[j].sal[1], 2)],
                ["95% 区间", interval(i, j)],
              ],
              fn: () => keep({ city: ids[i], city2: ids[j] }),
            };
          },
          64,
        ),
      side: [
        ...cityPair(),
        h(".cc-score",null,
          h("div",null,h("h3",null,"两城相似度"),h(".number.a",null,signed(sim(u.i,v.i),3))),
          h("div",null,h("span",null,"95% 抽样区间"),h("b",null,interval(u.i,v.i)))),
        h(".cc-near.rb-near",null,h("h3",null,s.city+" 近邻"),
          h("div",null,near.slice(0,3).map(r=>
            btn([r.city,h("b",null,num(sim(u.i,r.i),3))],()=>keep({city2:r.city}),
              "",{"aria-pressed":String(r===v),title:r.group+" · 选择 "+r.city+" 为 B"})))),
        h(".cc-switch",null,tabs([["preference","两城偏好"],["requirements","招聘门槛"]],s.cityDetail,
          cityDetail=>keep({cityDetail})),s.cityDetail==="preference"?h("small",null,"观察量 / 预期量"):null),
        s.cityDetail==="preference"?cityPreferences(u,v):requirements(u.tower,v.tower,false,"各档记录占比"),
        jump("对比两城月薪", () => drill({ group: "c" })),
      ],
      foot: "G 为采集组 · 行 "+s.city+" × 列 "+s.city2,
    });
  }
  Studio.cityColors = colors;
  function scatter(g, w, H, all, visible, types, yKey, yLabel, fmt, focus, choose) {
    const small = w < 500,
      industry = yKey === "premium",
      id = (r) => (industry ? r.id : r.city);
    const x = d3
      .scaleLinear([0, Math.max(0.05, d3.max(all, (r) => r.bachelor) * 1.05)], [small ? 45 : 74, w - 28])
      .nice();
    const extent = d3.extent(all, (r) => r[yKey]);
    const padding = (extent[1] - extent[0]) * 0.06 || Math.max(0.1, Math.abs(extent[0]) * 0.1);
    const y = d3.scaleLinear([extent[0] - padding, extent[1] + padding], [H - 58, small ? 45 : 66]).nice();
    const factor = Studio.rescale(x, y);
    const digits = Studio.current().k > 5 ? 1 : 0;
    axes(g, w, H, x, y, "本科及以上占比", yLabel, (v) => pct(v, digits), industry ? (v) => pct(v, digits) : fmt);
    const radius = d3.scaleSqrt([0, d3.max(all, (r) => r.n)], [0, industry ? Math.min(w / 42, 23) : 5]);
    const inView = visible.filter(
      (d) =>
        x(d.bachelor) >= x.range()[0] &&
        x(d.bachelor) <= x.range()[1] &&
        y(d[yKey]) >= y.range()[1] &&
        y(d[yKey]) <= y.range()[0],
    );
    const marks = inView
      .slice()
      .sort(
        (u, v) =>
          Number(focus.includes(id(u))) - Number(focus.includes(id(v))) ||
          Number(!!u.core) - Number(!!v.core) ||
          v.n - u.n,
      );
    const occupied = [];
    for (const r of marks) {
      const k = id(r),
        idx = focus.indexOf(k),
        cx = x(r.bachelor),
        cy = y(r[yKey]),
        color = r.type === smallType ? soft : colors[types.indexOf(r.type)],
        rad = Math.max(r.type === smallType ? 4 : 3, radius(r.n)) * factor;
      const dot = point(g, cx, cy, rad, color)
        .datum(r)
        .classed("scatter-dot", true)
        .attr("data-type", r.type)
        .attr("fill-opacity", r.type === smallType ? 0.035 : idx >= 0 ? 1 : 0.53)
        .attr("stroke-width", r.type === smallType ? 1.7 : 1)
        .attr("stroke", color);
      target(
        dot,
        k + " · " + r.type + (!industry && r.core ? " · 核心城市 / " + JV.core.get(k).group : ""),
        [
          ["记录", int(r.n)],
          ["本科及以上", pct(r.bachelor)],
          [yLabel, industry ? pct(r.premium) : num(r[yKey], 2)],
          ...(!industry
            ? [[yKey === "median" ? "几何均值" : "中位数", num(yKey === "median" ? r.gmean : r.median, 2)]]
            : []),
        ],
        (ev) => choose(k, ev), industry ? Studio.pickHint(k,...focus) : "",
      );
      if (!industry && r.core) {
        const span = rad + 5;
        g.append("path")
          .datum(r)
          .attr("class", "core-ring")
          .attr(
            "d",
            "M" +
              cx +
              "," +
              (cy - span) +
              "l" +
              span +
              "," +
              span +
              " -" +
              span +
              "," +
              span +
              " -" +
              span +
              ",-" +
              span +
              "Z",
          )
          .attr("stroke", ink)
          .attr("fill", "none")
          .attr("data-type", r.type)
          .attr("stroke-width", 2)
          .attr("pointer-events", "none");
      }
      if (idx >= 0) {
        const c = idx ? b : a;
        point(g, cx, cy, rad + 4, "none")
          .attr("stroke", c)
          .attr("stroke-width", 2)
          .attr("pointer-events", "none");
        let ty = cy - rad - 15;
        if (ty < 33 || occupied.some(([xx, yy]) => Math.abs(xx - cx) < 85 && Math.abs(ty - yy) < 25))
          ty = cy + rad + 16;
        occupied.push([cx, ty]);
        label(g, Math.min(cx, w - 58), Math.max(y.range()[1] + 7, Math.min(y.range()[0] - 7, ty)), k, c, 16);
      } else if (Studio.current().k > 1.65 || (!industry && r.core)) {
        const lx = Math.max(x.range()[0] + 25, Math.min(cx, w - 58)),
          ly = cy - rad - 10;
        if (
          ly > y.range()[1] + 8 &&
          !occupied.some(([u, v]) => Math.abs(u - lx) < 60 && Math.abs(v - ly) < 17) &&
          !marks.some((t) => t !== r && Math.abs(x(t.bachelor) - lx) < 32 && Math.abs(y(t[yKey]) - ly) < 12)
        ) {
          label(g, lx, ly, k, r.core ? ink : soft, r.core ? 14 : 12);
          occupied.push([lx, ly]);
        }
      }
    }
    Studio.exploreDots(g, x, y, inView, id, yKey, yLabel, choose, types, colors, visible);
  }
  function keyList(types, all, fn) {
    const industry = s.scene === "industry",
      metric = industry ? "premium" : s.cityPay;
    const extent = d3.extent(all, (d) => d[metric]);
    const position = d3.scaleLinear(extent, [0, 100]);
    const fmt = (v) => (industry ? pct(v) : num(v, 2));
    return types.map((type, i) => {
      const values = all
        .filter((r) => r.type === type)
        .map((r) => r[metric])
        .sort(d3.ascending);
      if (!values.length) return null;
      const [low, q1, median, q3, high] = [0, 0.25, 0.5, 0.75, 1].map((q) => d3.quantileSorted(values, q));
      const segment = (cls, l, r) =>
        h("i." + cls, { style: "left:" + position(l) + "%;width:" + (position(r) - position(l)) + "%" });
      const el = btn(
        [
          h("span", null, h("i.dot", { style: "background:" + colors[i] }), type),
          h(
            ".quartiles",
            { style: "--type:" + colors[i] },
            segment("range-line", low, high),
            segment("iqr", q1, q3),
            segment("median-tick", median, median),
          ),
          h("b", null, fmt(median)),
          h("span", null, int(values.length)),
        ],
        () => fn(i),
        "line-item.type-line",
        {
          "data-kind": type,
          title: "按" + (industry ? "行业" : "城市") + "等权 · " + (industry ? "点击筛选" : "点击定位"),
        },
      );
      if(industry)el.setAttribute("aria-pressed",String(s.slice===["high","low","flat","degree","entry"][i]));
      el.addEventListener("pointerenter", (ev) =>
        JV.tip.show(
          ev,
          type +
            " · " +
            (industry ? "行业溢价" : "城市" + (metric === "median" ? "月薪中位数" : "月薪几何均值") + "（千元）"),
          [
            {
              label: "各" + (industry ? "行业" : "城市") + "等权",
              rows: [
                ["最小值", fmt(low)],
                ["下四分位", fmt(q1)],
                ["中位数", fmt(median)],
                ["上四分位", fmt(q3)],
                ["最大值", fmt(high)],
              ],
            },
          ],
        ),
      );
      el.addEventListener("pointerleave", JV.tip.hide);
      return el;
    });
  }
  const smallType = "样本不足";
  function citySample(s) {
    const accept = (r) => s.area === "all" || r.core === (s.area === "core");
    const base = JOBVIS_CITY_SPECTRUM.rows.filter(accept);
    const extra = JOBVIS_CITY_SPECTRUM.low.filter(accept);
    const all = s.smallCity === "only" ? extra : s.smallCity === "1" ? base.concat(extra) : base;
    return {all,base,extra};
  }
  function nation() {
    const {all,base,extra} = citySample(s);
    const types = ["较高薪型", "中薪型", "特色行业型", "低薪型"];
    const u = all.find((r) => r.city === s.nationwide) || all[0],
      choose = (nationwide) => keep({ nationwide });
    const metric = s.cityPay,
      central = metric === "median",
      metricName = central ? "中位数" : "几何均值";
    const medianGroup = all.filter((r) => Math.abs(r.median - u.median) < 1e-7);
    const extent = d3.extent(medianGroup, (r) => r.gmean);
    const reference = JOBVIS_CITY_SPECTRUM.rows.filter((r) => !r.core);
    const neighbors = u.neighbors.filter((n) => all.some((c) => c.city === n.city));
    const coreCount = all.filter((c) => c.core).length;
    const benchmark = (key) => d3.median(reference, (c) => c[key]);
    const compare = (name, key, fmt) => {
      const ref = benchmark(key),
        v = u[key],
        max = Math.max(ref, v, 0.00001);
      const mark = (d, c) => h("i", { style: "left:" + (100 * d) / max + "%;background:" + c });
      return h(
        ".city-compare",
        null,
        h("span", null, name),
        h(
          ".city-track",
          null,
          h("i.interval", {
            style: "left:" + (100 * Math.min(ref, v)) / max + "%;width:" + (100 * Math.abs(v - ref)) / max + "%",
          }),
          mark(ref, b),
          mark(v, a),
        ),
        h("b.a", null, fmt(v)),
        h("b.b", null, fmt(ref)),
      );
    };
    function explain() {
      const item = JOBVIS_QUOTES.cities[u.city];
      const plateau = d3.greatest(
        [
          ...d3.rollup(
            all,
            (v) => v.length,
            (r) => r.median,
          ),
        ],
        (r) => r[1],
      );
      open(
        "同一条横线上的城市",
        val("不同中位数 / 当前城市数", new Set(all.map((r) => r.median)).size + " / " + all.length),
        val("最长横线", plateau[0] + " 千元 · " + plateau[1] + " 城"),
        val(u.city + " · 中位数", u.median + " 千元"),
        ...(item
          ? [val("整千上下限", pct(item.both / item.n, 2)), val("500 元整数倍中点", pct(item.half / item.n, 2))]
          : []),
        h(
          "p",
          null,
          "整千上下限取平均会产生半千刻度。许多城市的中间记录落在同一档。几何均值是每条折算月薪取对数、求均值后再取指数，能区分中间档相同而两端分布不同的城市。它不是实际发薪。",
        ),
        h("h3", null, "同中位数城市 · 按几何均值排序"),
        ...medianGroup
          .sort((p, q) => q.gmean - p.gmean)
          .map((r) =>
            Studio.item(r.city + "　" + num(r.gmean, 2) + " 千元　" + int(r.n) + " 条", () => choose(r.city)),
          ),
      );
    }
    screen({
      title: "全国分型",
      subtitle: "批次 A · " + all.length + " 城 · " + (s.smallCity !== "0" ? "空心点未分型" : "每城至少 200 条"),
      views: cityViews(),
      legend: coreCount ? "菱形 · 核心城市 " + coreCount + " / " + JV.core.size + " 座" : "圆面积随记录数增加",
      tools: [
        select(
          "地域范围",
          [
            ["all", "全部城市"],
            ["core", "仅核心城市"],
            ["noncore", "仅非核心"],
          ],
          s.area,
          (area) => set({ area }),
        ),
        select(
          "城市薪资统计量",
          [
            ["gmean", "几何均值"],
            ["median", "中位数"],
          ],
          metric,
          (cityPay) => set({ cityPay }),
        ),
        select(
          "城市样本",
          [
            ["0", "已分型"],
            ["1", "含小样本"],
            ["only", "仅小样本"],
          ],
          s.smallCity,
          (smallCity) =>
            set({
              smallCity,
              nationwide:
                smallCity === "only" && u.type !== smallType
                  ? extra[0].city
                  : smallCity === "0" && u.type === smallType
                    ? base[0].city
                    : u.city,
            }),
        ),
        select(
          "定位城市",
          all.map((r) => [
            r.city,
            r.city + " · " + r.type + (r.core ? " · " + JV.core.get(r.city).group : ""),
            r.city,
          ]),
          u.city,
          choose,
        ),
      ],
      draw: (g, w, H) =>
        scatter(g, w, H, all, all, types, metric, metricName + " · 千元", (v) => v, [u.city], choose),
      side: [
        h("h2", null, u.city + " · " + (u.core ? JV.core.get(u.city).group + " · " : "") + u.type),
        ...(s.cityPanel === "profile"
          ? [
              h(
                ".row",
                null,
                h("h3", null, "城市画像"),
                btn("返回分型", () => set({ cityPanel: "summary" }), "link"),
              ),
              val("记录 / 企业", int(u.n) + " / " + int(u.companies)),
              section(
                "本城与非核心城市对照",
                h(
                  "p",
                  null,
                  h("span.a", null, "青色为本城"),
                  " · ",
                  h("span.b", null, "金色为已分型非核心城市等权中位数"),
                  " · 各行独立刻度",
                ),
                compare("月薪几何均值 · 千元", "gmean", (v) => num(v, 2)),
                compare("本科及以上", "bachelor", (v) => pct(v)),
                compare("三年以上经验", "exp3plus", (v) => pct(v)),
                ...(u.type === smallType
                  ? []
                  : [
                      compare("学历不限", "eduAny", (v) => pct(v)),
                      compare("多薪", "bonus", (v) => pct(v)),
                      compare("行业集中度", "hhi", (v) => num(v, 3)),
                    ]),
              ),
              u.type === smallType
                ? h("p", null, "小样本仅供探索。较集中行业 " + u.pref)
                : section(
                    "特色行业 · 区位熵 / 份额",
                    ...u.industries.map((d) => val(d.id + " · " + d.type, num(d.lq, 2) + " / " + pct(d.share))),
                    val("分型稳定率", pct(u.stability)),
                  ),
              jump("查看非核心城市全景", () => set({ scene: "atlas", scope: "noncore", flow: "" })),
            ]
          : [
              h(
                ".stack",
                null,
                h(".number.a", null, num(u[metric], 2) + " 千元"),
                val("本科及以上 / 记录", pct(u.bachelor) + " / " + int(u.n)),
                val(
                  "中位数 " + u.median + " 千元",
                  medianGroup.length === 1 ? "当前仅此城" : medianGroup.length + " 城并列",
                ),
                medianGroup.length===1 && metric==="gmean" ? null : val(
                  medianGroup.length === 1 ? "本城几何均值" : "并列城市的几何均值",
                  medianGroup.length === 1 ? num(u.gmean, 2) : extent.map((t) => num(t, 2)).join(" – "),
                ),
                btn("为什么中位数排成横线？", explain, "link"),
              ),
              u.type === smallType
                ? h("p", null, "不足 200 条，只展示观测值，不参与分型和近邻计算。")
                : section(
                    "特征最接近的城市",
                    ...(neighbors.length
                      ? neighbors.map((r) =>
                          line(
                            r.city + " · " + (JV.core.get(r.city)?.group || JV.names.cityAlias(r.city)),
                            "距离 " + num(r.distance, 2),
                            () => choose(r.city),
                          ),
                        )
                      : [h("p", null, "最近的三座城市均在当前范围外。")]),
                  ),
              section(
                "月薪分布 · 千元",
                h("p.type-caption", null, "色条为中间一半，右列为中位数和城市数"),
                ...(s.smallCity === "only"
                  ? []
                  : keyList(types, all, (i) => choose(all.find((r) => r.type === types[i]).city))),
                s.smallCity !== "0" ? line("○ 未分型", int(extra.length), () => choose(extra[0].city)) : null,
              ),
              jump("查看城市行业偏好", () => set({ cityPanel: "profile" })),
            ]),
      ],
      foot: innerWidth < 710 ? "拖框比较城市" : "拖框比较 · Ctrl 点选增减 · 放大后 Shift 拖框",
      more: btn("查看并列城市", explain, "link"),
    });
  }
  // 行业、职位族和具体编码共用一个层级。切换视图保留当前对照。
  const industryRoutes = [
    ["行业分型",{scene:"industry"}],["需求重叠",{scene:"check",test:"4"}],
    ["报价与覆盖",{scene:"check",test:"0"}],["条件筛查",{scene:"check",test:"6"}],
    ["口径对照",{scene:"check",test:"7"}],["编码复核",{scene:"check",test:"3"}],
    ["企业内外报价",{scene:"check",test:"5"}]
  ];
  function visitIndustry({scene,test}) {
    if(scene==="industry") return set({scene});
    if(test==="3") {
      if(s.scene==="check" && s.test==="5"){
        const {t}=Studio.internalSelection();
        if(t) return set({scene,test,titleId:t.id,...(t.fam?{fam:t.fam}:{})});
        return Studio.reviewFamily("");
      }
      return Studio.reviewFamily();
    }
    if(test==="5") return Studio.toInternal();
    if(test==="0" && s.scene==="check" && s.test==="4")
      return set({scene,test,spec:s.sharedScope==="core"?"base":"S2"});
    set({scene,test});
  }
  // 局部核查沿用所属页签，点该页签可返回。
  function indViews() {
    const active=s.scene==="industry" ? "industry" : s.test;
    const parent={"4":"industry","7":"6"}[active] || active;
    const items=industryRoutes.filter(([,r])=>!["4","7"].includes(r.test));
    return tabs(items.map(([name,r])=>[r.test||r.scene,name]),parent,k=>{
      if(k!==active) visitIndustry(k==="industry"?{scene:k}:{scene:"check",test:k});
    });
  }
  function industryDetail() {
    const local=s.scene==="industry" ? "4" : s.scene==="check" && ["0","6"].includes(s.test) ? "7" : "";
    if(!local) return null;
    const [name,route]=industryRoutes.find(([,r])=>r.test===local);
    return btn([name,Studio.icon("arrow")],()=>visitIndustry(route),"link.local-check");
  }
  function pickIndustry(id, ev) {
    Studio.choose(id,ev,indA(),s.ind2,(ind,ind2,patch)=>keep({ind,ind2,...patch}));
  }
  function industrySample(s) {
    const all = D.industries.map((r) => ({ ...r, premium: JOBVIS_QUOTES.industryPremium[r.id] })),
      types = D.industry_types.map((r) => r.type);
    const keys = ["high", "low", "flat", "degree", "entry"];
    const large = all.filter((r) => r.type !== smallType),
      small = all.filter((r) => r.type === smallType);
    const base = large.filter((r) => s.slice === "all" || r.type === types[keys.indexOf(s.slice)]);
    const visible = s.thin === "only" ? small : s.thin === "1" ? base.concat(small) : base;
    return {all,types,keys,large,small,visible};
  }
  Studio.scatterSample = next => {
    if (next.scene==="jobs" && next.jview==="titles") {
      const rows=JOBVIS_ENTERPRISE_TITLES.titles;
      return {ids:rows.map(t=>t.id),points:rows.map(t=>[next.titlePay==="median"?t.sal[1]:t.gmean,t.bachelor])};
    }
    const industry=next.scene==="industry";
    const rows=industry ? industrySample(next).visible :
      next.scene==="city" && ["nation","both"].includes(next.cityView) ? citySample(next).all : [];
    return {ids:rows.map(r=>industry?r.id:r.city),points:rows.map(r=>[r.bachelor,industry?r.premium:r[next.cityPay]])};
  };
  function industry() {
    const {all,types,keys,large,small,visible} = industrySample(s);
    const u = all.find(r=>r.id===indA()), v = all.find(r=>r.id===s.ind2);
    const n = (rows) => d3.sum(rows, (r) => r.n);
    const impact = () =>
      open(
        "小样本对行业比较的影响",
        h(
          "p",
          null,
          "行业分型使用核心城市批次的全部清洗记录，包含未归入职位族的记录。少于 300 条的行业不参与五类划分，以空心点显示。",
        ),
        ...[
          ["已分型", large],
          ["小样本", small],
          ["全部行业", all],
        ].map(([title, rows]) =>
          section(
            title + " · " + rows.length + " 个行业",
            val("记录数 / 占比", int(n(rows)) + " / " + pct(n(rows) / n(all), 2)),
            val(
              "行业溢价中位数",
              pct(
                d3.median(rows, (r) => r.premium),
                2,
              ),
            ),
            val(
              "溢价范围",
              d3
                .extent(rows, (r) => r.premium)
                .map((v) => pct(v, 2))
                .join(" 至 "),
            ),
          ),
        ),
        h("p", null, "上表按行业等权汇总，包含所有类型。开关只改变图上的样本范围，不重估回归模型或重算职位筛查。"),
        Studio.item("单独查看小样本行业", () => set({ thin: "only", slice: "all" })),
      );

    const choose = pickIndustry;
    const breakdown = () =>
      open(
        "行业与职位族",
        h(
          "p",
          null,
          "溢价由扣除学历、经验、城市和短期计酬差异后的平均对数残差折算。下列族内计数只含可归族记录，包含短期计酬。单击职位族查看该行业的月薪样本。",
        ),
        Studio.selected(u,v).map((r) =>
          section(
            r.id + "　" + r.type,
            val("记录 / 企业", int(r.n) + " / " + int(r.n_company)),
            val("月薪中位数", num(r.sal) + " 千元"),
            ...F.map((f) => [f.id, X.industry[f.id][r.id] || 0])
              .filter((t) => t[1] > 0)
              .sort((p, q) => q[1] - p[1])
              .slice(0, 5)
              .map(([id, n]) =>
                item(id + "　" + int(n) + " 条", () =>
                  drill({ fam: id, ind: r.id, filter: [-1, E.industries.indexOf(r.id), -1, -1, -1, 0].join() }),
                ),
              ),
          ),
        ),
      );
    screen({
      title: "行业分型",
      subtitle: "核心城市 · " + visible.length + " 个行业 · " + int(n(visible))+" 条 · 中位溢价 "+
        pct(d3.median(visible, (r) => r.premium),2),
      tools: [
        select(
          "行业样本",
          [
            ["0", "已分型"],
            ["1", "含小样本"],
            ["only", "仅小样本"],
          ],
          s.thin,
          (thin) => set({ thin, slice: thin === "only" ? "all" : s.slice }),
        ),
        s.slice!=="all"&&btn(types[keys.indexOf(s.slice)]+" ×",()=>set({slice:"all"}),"link"),
      ],
      views: indViews(),
      draw: (g, w, H) =>
        scatter(g, w, H, all, visible, types, "premium", "薪酬溢价", (v) => pct(v, 0), Studio.selected(u.id,v.id), choose),
      side: [
        ...indPair(),
        h(".rb-types",null,
          Studio.selected(u,v).map((r,i)=>h("div."+(i?"b":"a"),null,
            h("span",null,r.id+(visible.includes(r)?"":" · 图外")),
            h("small",null,r.type),
            h("b",null,(r.premium>0?"+":"")+pct(r.premium)))),
          h("small",null,"薪酬溢价")),
        h(".section.industry-mix.rb-mix",null,
          ...[["本科及以上","bachelor"],["学历不限","edu_any"],["早期经验","fresh"],["多薪","bonus"]]
            .map(([title,key])=>h(".rb-mix-row",null,h("span",null,title),
              h(".rb-mix-meter",null,Studio.selected(u,v).map((r,i)=>h("i."+(i?"b":"a"),{style:"width:"+100*r[key]+"%"}))),
              h("b.a",null,pct(u[key])),!Studio.solo()&&h("b.b",null,pct(v[key]))))),
        h(".section.stack.industry-spread",null,
          h(".row",null,h("h3",null,"类型溢价"),h("span.hint",null,"四分位区间 · 中位数 · 行业数")),
          ...keyList(types, all, (i) =>
            set({ thin: s.thin === "only" ? "0" : s.thin, slice: s.slice === keys[i] ? "all" : keys[i] }),
          ),

        ),
        jump("追溯行业内职位", breakdown),
      ],
      pointPick:true,
      foot: (s.thin==="0"?"":"空心为未分型 · ")+"面积表示记录数 · 拖框比较",
      more: btn("比较小样本影响", impact, "link"),
    });
  }
  function rank() {
    if (s.test === "6") return Studio.profiles();
    if (s.test === "7") return Studio.robustness();
    if (s.test === "4") return Studio.sharing();
    if (s.test === "5") return Studio.internal();
    if (s.test === "3") return Studio.titleChecks();
    if (s.test !== "1") return Studio.signalsView();
    const cols = ["before","after"].map(key => {
      const order = F.slice().sort((u,v)=> X.sensitivity[v.id][key] - X.sensitivity[u.id][key]);
      return Object.fromEntries(order.map((f,i)=>[f.id,i+1]));
    });
    const titles = ["含短期计酬","剔除短期计酬"];
    const u = JV.fam.get(s.fam), v = JV.fam.get(s.fam2);
    const trajectory = (id) => cols.map((c) => c[id]).join(" → ");
    function draw(g, w, H) {
      const small = w < 520,
        edge = small ? 45 : 84,
        x = d3.scalePoint(titles, [edge, w - edge]);
      const y = d3.scaleLinear([1, F.length], [56, H - 26]);
      const tx = Studio.current(),
        dz = (H - 82) / H;
      y.domain([y.invert(56 - (tx.y * dz) / tx.k), y.invert(56 + (H - 82 - tx.y * dz) / tx.k)]);
      const visibleRank = (n) => y(n) >= 43 && y(n) < H - 4;
      const xs = titles.map(x);
      for (const i of tx.k > 2 ? d3.range(1, 52, tx.k > 4 ? 1 : 2) : [1, 10, 20, 30, 40, 51]) {
        if (!visibleRank(i)) continue;
        grid(g, edge - 10, y(i), w - edge + 10, y(i), shade);
        txt(g, 1, y(i), i, soft, "start", small ? 10 : 14);
      }
      const lines = d3.line().curve(d3.curveBumpX);
      g.append("defs")
        .append("clipPath")
        .attr("id", "rankBounds")
        .append("rect")
        .attr("y", 39)
        .attr("width", w)
        .attr("height", H - 39);
      const tracks = g.append("g").attr("clip-path", "url(#rankBounds)");
      const names = g.append("g");
      const trace = g.append("g").attr("pointer-events", "none");
      const order = F.slice().sort((p, q) => Number(!!tone(p.id)) - Number(!!tone(q.id)));
      for (const [j, col] of cols.entries()) {
        const cx = xs[j];
        txt(g, cx, 20, titles[j], ink, "middle", small ? 11 : 17, 600);
        grid(g, cx, 42, cx, H - 12, shade);
        const occupied = [];
        for (const f of order.slice().reverse()) {
          const c = tone(f.id),
            cy = y(col[f.id]);
          if (!visibleRank(col[f.id])) continue;
          if (!c && (small || occupied.some((t) => Math.abs(t - cy) < 20))) continue;
          let ty = cy;
          if (c && occupied.some((t) => Math.abs(t - cy) < 19)) ty += cy >= occupied[0] ? 14 : -14;
          occupied.push(ty);
          label(
            names,
            cx + (j === 0 ? -9 : 9),
            ty,
            f.id,
            c || soft,
            small ? 11 : c ? 17 : 13,
            j === 0 ? "end" : "start",
          );
        }
      }
      for (const f of order) {
        const id = f.id,
          col = tone(id),
          pts = cols.map((c, i) => [xs[i], y(c[id])]);
        const track = tracks
          .append("g")
          .attr("color", col || blue)
          .attr("class", "rank-track");
        track
          .append("path")
          .attr("d", lines(pts))
          .attr("fill", "none")
          .attr("stroke", "currentColor")
          .attr("stroke-width", col ? 3 : 1.4)
          .attr("opacity", col ? 1 : 0.3);
        pts.forEach(([cx, cy]) =>
          point(track, cx, cy, (col ? 5 : 3) * Math.min(1.5, Math.sqrt(tx.k)), "currentColor"),
        );
        target(
          track,
          id + " · 名次",
          titles.map((title, i) => [title, "第 " + cols[i][id] + " 名 · " + pct(X.sensitivity[id][i ? "after" : "before"])]),
          (ev) => pick(id, ev), Studio.pickHint(id),
        );
        track
          .on("pointerenter.trace focus.trace", () => {
            trace.selectAll("*").remove();
            pts.forEach(([cx, cy], i) =>
              label(
                trace,
                cx + (i === 0 ? -9 : 9),
                cy,
                small ? "#" + cols[i][id] : id + "  #" + cols[i][id],
                ink,
                small ? 12 : 15,
                i === 0 ? "end" : "start",
              ),
            );
            tracks.classed("tracing", true);
            track.classed("related", true);
            names.selectAll("text").classed("quiet", true);
          })
          .on("pointerleave.trace blur.trace", () => {
            trace.selectAll("*").remove();
            tracks.classed("tracing", false);
            track.classed("related", false);
            names.selectAll("text").classed("quiet", false);
          });
      }
    }
    const details = () => open("早期经验口径",
      h("p", null, "按假设 H1，把在校或应届、一年以内计入分子。分母含经验不限。右列从分子和分母同步排除日、时、周计酬。"),
      h("p", null, "比例反映明确列出早期经验的记录份额。无法推断录取概率、用工性质，也不能直接识别新兴职位。"));
    screen({
      title: "新人机会",
      subtitle: "核心城市　·　按早期经验记录占比排名",
      tools: [btn("核查企业报价与覆盖",()=>set({test:"0"}),"link")],
      views: marketViews(),
      draw,
      side: [
        ...pair(),
        h(".entry-detail",null,
          h("table.offer-readout",{"aria-label":"早期经验占比与名次"},
            h("thead",null,h("tr",null,["职位族","名次变化","含短期","剔除后","短期 / 早期记录","剔除后企业数"].map(t=>h("th",{scope:"col"},t)))),
            h("tbody",null,Studio.selected(u,v).map(({id},i)=>{
              const r=X.entry[id], share=X.sensitivity[id];
              return h("tr."+(i?"b":"a"),null,h("th",{scope:"row"},id),
                [trajectory(id),pct(share.before),pct(share.after),
                  int(r.early.n-r.early_regular.n)+" / "+int(r.early.n),int(r.early_regular.companies)].map(t=>h("td",null,t)));
            }))),
          jump(Studio.solo()?"查看早期经验样本":"比较两族早期经验样本",
            () => drill({ within: Studio.solo()?"a":"pair", filter: "-1,-1,-1,-1,-1,5" }))),
      ],
      pointPick:true,
      more: btn("排名依据",details,"link"),
    });
  }

  const marketViews = () => tabs(
    [["lens","月薪分布"],["crystal","职位晶格"],["quotes","报价拆解"],["check","新人机会"]],
    s.scene,scene=>{if(scene!==s.scene)set(scene==="check"?{scene,test:"1"}:{scene})});
  function overview() {
    const source = JOBVIS_OVERVIEW[s.scope],
      core = s.scope === "core",
      standard = s.flowRoute === "base";
    const d = standard ? source : source.routes[s.flowRoute];
    const key = standard ? "flow" : "routeNode",
      activeId = s[key];
    const chooseFlow = (value) => keep({ [key]: value });
    const id = activeId !== "" && d.nodes[+activeId] ? +activeId : -1,
      focus = d.nodes[id],
      profile = focus?.profile || d.profile;
    const changeRoute = (flowRoute) => {
      const table = flowRoute === "base" ? source : source.routes[flowRoute];
      const next = focus ? table.nodes.findIndex((r) => r.stage === focus.stage && r.label === focus.label) : -1;
      set({ flowRoute, [flowRoute === "base" ? "flow" : "routeNode"]: next >= 0 ? String(next) : "" });
    };
    const links = new Map(),
      totals = new Map();
    for (const path of d.paths) {
      if (id >= 0 && !path.slice(0, 4).includes(id)) continue;
      for (let j = 0; j < 4; j++) {
        const k = path[j],
          key = k + "-" + path[j + 1];
        totals.set(k, (totals.get(k) || 0) + path[4]);
        if (j !== 3) links.set(key, (links.get(key) || 0) + path[4]);
      }
    }
    function draw(g, w, H) {
      const small = w < 610,
        gap = small ? 12 : 18,
        margin = small ? 9 : 16,
        bw = small ? 7 : 12;
      const levels = d3.max(d.stages, ([key]) => d.nodes.filter((n) => n.stage === key).length);
      const step = (w - 2 * margin - bw) / 3,
        scale = (H - 55 - (levels - 1) * gap) / d.profile.n;
      const nodes = d.nodes.map((r, i) => ({ ...r, i }));
      d.stages.forEach(([key, title], j) => {
        const stack = nodes.filter((n) => n.stage === key),
          x = margin + step * j;
        let y = 43 + ((levels - stack.length) * gap) / 2;
        txt(g, x + bw / 2, 15, title, soft, j === 0 ? "start" : j === 3 ? "end" : "middle", small ? 11 : 17);
        stack.forEach((v, k) => {
          Object.assign(v, {
            x,
            y,
            j,
            in: y,
            out: y,
            color: [...colors, "var(--ice)"][k],
            height: v.profile.n * scale,
          });
          y += v.height + gap;
        });
      });
      const ribbon = (u, v, n) => {
        const x = u.x + bw,
          r = v.x,
          m = (x + r) / 2,
          y = u.out,
          t = v.in,
          l = n * scale;
        return (
          "M" +
          x +
          "," +
          y +
          "C" +
          m +
          "," +
          y +
          " " +
          m +
          "," +
          t +
          " " +
          r +
          "," +
          t +
          "v" +
          l +
          "C" +
          m +
          "," +
          (t + l) +
          " " +
          m +
          "," +
          (y + l) +
          " " +
          x +
          "," +
          (y + l) +
          "Z"
        );
      };
      const backdrop = g.append("g"),
        foreground = g.append("g");
      for (const { source: i, target: j, profile: r } of d.links
        .slice()
        .sort((u, v) => u.source - v.source || u.target - v.target)) {
        const u = nodes[i],
          v = nodes[j],
          n = links.get(i + "-" + j) || 0;
        const path = (count, c, opacity, layer = backdrop) =>
          layer
            .append("path")
            .attr("d", ribbon(u, v, count))
            .attr("fill", c)
            .attr("opacity", opacity);
        const band = path(r.n, u.color, focus ? 0.06 : 0.32);
        if (focus && n) {
          const key = [...new Set([i, j, id])].sort(d3.ascending);
          const [count, median, bachelor, experienced] =
            key.length === 2
              ? [r.n, r.median, d3.sum(r.tower.edu.slice(4)), d3.sum(r.tower.exp.slice(4))]
              : d.cross[key.join()];
          const fmt = (v, label) =>
            count >= 30 ? label(v) : Studio.showSmall("overview") ? label(v) + "*" : "不足 30 条";
          const active = path(n, a, 0.69, foreground).attr("class", "flow-focus").attr("data-count", count);
          target(
            active,
            key.map((k) => nodes[k].label).join(" · "),
            [
              ["交集记录", int(count) + " 条"],
              ["占所选节点", pct(count / profile.n)],
              ["占整条流带", pct(count / r.n)],
              ["月薪中位 · 千元", fmt(median, (v) => num(v, 2))],
              ["本科及以上", fmt(bachelor, pct)],
              ["三年以上经验", fmt(experienced, pct)],
            ],
            () => chooseFlow(String(j)),
          )
            .on("pointerenter.highlight focus.highlight", function () {
              g.classed("probing-flow", true);
              d3.select(this).classed("traced", true).raise();
            })
            .on("pointerleave.highlight blur.highlight", function () {
              g.classed("probing-flow", false);
              d3.select(this).classed("traced", false);
            });
        }
        target(
          band,
          u.label + " → " + v.label,
          [
            ["两端记录", int(r.n)],
            ["来自所选节点", int(n)],
            ["两端月薪中位", r.n >= 30 ? num(r.median) : Studio.showSmall("overview") ? num(r.median) + "*" : "—"],
          ],
          () => chooseFlow(String(j)),
        );
        u.out += r.n * scale;
        v.in += r.n * scale;
      }
      for (const r of nodes) {
        const selected = id === r.i,
          count = totals.get(r.i) || 0;
        bar(g, r.x, r.y, bw, r.height, r.color).attr("opacity", focus ? 0.26 : 1);
        if (focus && count) bar(g, r.x, r.y, bw, count * scale, a);
        let title = r.label
          .replace("核心城(一线+新一线)", "核心城市")
          .replace("跨行业·", "跨·")
          .replace("行业专属·", "专·");
        if (small) title = title.replace(/型$/, "").replace("门槛", "").replace("知识密集", "知识");
        const right = r.j !== 3,
          fs = small ? 10 : Math.min(16, w / 48);
        const dx = title.length * fs + 12;
        label(
          g,
          right ? r.x + bw + 5 : r.x - 5,
          r.y + r.height / 2,
          title,
          selected ? a : ink,
          fs,
          right ? "start" : "end",
        );
        target(
          bar(g, r.x - (right ? 0 : dx), r.y - 4, bw + dx, r.height + 8, "transparent"),
          r.label,
          [
            ["记录数", int(r.profile.n)],
            ["来自所选节点", int(count)],
            ["占所选样本", pct(count / profile.n)],
          ],
          () => chooseFlow(selected ? "" : String(r.i)),
        );
      }
    }
    const list = core ? profile.families : profile.industries;
    screen({
      title: "构成流向",
      subtitle:
        (core ? "核心城市" : s.scope === "noncore" ? "非核心城市" : "全国可比") +
        "　·　" +
        int(d.profile.n) +
        " 条月薪记录",
      views: Studio.atlasViews(),
      legend: h(
        "span.flow-change",
        null,
        btn(standard ? "加入学历与经验" : "返回原始构成", () => changeRoute(standard ? "tier" : "base"), "link"),
        Studio.question("学历与经验"),
      ),
      tools: [
        Studio.smallToggle("overview"),
        select(
          "流向维度",
          [
            ["base", "基础流向"],
            ["tier", "城市 · 学历 · 经验"],
            ["industry", "行业 · 学历 · 经验"],
            ...(core ? [["family", "职位族 · 学历 · 经验"]] : []),
          ],
          s.flowRoute,
          changeRoute,
        ),
        focus ? btn("清除选择", () => chooseFlow(""), "link") : null,
        select(
          "样本范围",
          [
            ["core", "核心城市"],
            ["nation", "全国可比"],
            ["noncore", "非核心城市"],
          ],
          s.scope,
          (scope) => set({ scope, flow: "" }),
        ),
      ],
      draw,
      side: [
        h("h2", null, focus?.label || "全部样本"),
        h(
          ".stack",
          null,
          h(".number.a", null, int(profile.n)),
          focus ? val("占总样本", pct(profile.n / d.profile.n)) : null,
          val(
            "月薪中位数",
            profile.n < 30 && !Studio.showSmall("overview")
              ? "不足 30 条"
              : num(profile.median, 2) + " 千元" + (profile.n < 30 ? "*" : ""),
          ),
        ),
        section(
          core ? "主要职位族" : "主要行业",
          ...list
            .slice(0, 4)
            .map(([k, n]) =>
              line(
                core ? k + " · " + JV.fam.get(k).desc.split("·").slice(0, 2).join(" ") : JV.names.industry(k),
                pct(n / profile.n),
                () => (core ? set({ fam: k, scene: "jobs" }) : set({ ind: k, scene: "industry", slice: "all" })),
              ),
            ),
        ),
        profile.n < 30 && !Studio.showSmall("overview")
          ? h("p", null, "此节点不足 30 条。开启小样本查看门槛分布。")
          : requirements(profile.tower, focus ? d.profile.tower : null),
        focus ? h(".row.atlas-key",null,h("span.a",null,"所选样本"),h("span.b",null,"全体")) : null,
      ],
      foot: "切换维度查看学历与经验 · 选中节点后，悬停高亮流带查看交集",
    });
  }
  function collection() {
    const groups = ["S1", "S2", "S3"].filter((k) => s.dseg === "all" || k === s.dseg);
    const raw = groups.flatMap((k) => D.ribbons.filter((r) => r.seg === k));
    const rows = raw.map((r) => {
      const counts = new Map(),
        runs = [];
      let start = 0;
      for (let j = 0; j < r.runs.length; j += 2) {
        const length = r.runs[j],
          i = r.runs[j + 1];
        counts.set(i, (counts.get(i) || 0) + length);
        runs.push({ i, length, start });
        start += length;
      }
      return { ...r, runs, counts };
    });
    const u = JV.fam.get(s.fam),
      v = JV.fam.get(s.fam2);
    const count = (r, f) => r.counts.get(f.i) || 0;
    const active=Studio.selected(u,v);
    const top=rows.filter(r=>count(r,u)).sort((p,q)=>count(q,u)/q.n-count(p,u)/p.n).slice(0,5);
    function draw(g, w, H) {
      const small=w<610, l=small?69:174, col=small?42:92;
      const endX=w-active.length*col-10, width=endX-l;
      const dy=(H-34)/rows.length, fs=Math.min(small?10:14,dy*.85);
      const tx=Studio.current(), x=d3.scaleLinear([-tx.x/(tx.k*w),(w-tx.x)/(tx.k*w)],[l,endX]);
      const at=i=>endX+(i+1)*col+9;
      active.forEach((f,i)=>txt(g,at(i),14,f.id+(small?"":" 占比"),tone(f.id),"end",fs,650));
      for (const t of tx.k === 1 ? (width<210?[0,.5,1]:[0, 0.25, 0.5, 0.75, 1]) : x.ticks(small ? 3 : 10))
        txt(g, x(t), 14, pct(t, tx.k > 8 ? 1 : 0), soft, x(t) > endX - 20 ? "end" : "middle", fs);
      rows.forEach((r, j) => {
        const y = 33 + dy * j,
          height = dy * 0.76;
        const tier = JV.core.get(r.city)?.group || "",
          name = r.seg + "  " + r.city + " " + r.batch;
        if (!small)
          txt(g, l - 18, y + height / 2, tier, tier === "一线型" ? blue : "var(--lilac)", "end", Math.min(fs, 13));
        txt(g, 0, y + height / 2, name, r.city === s.city ? ink : soft, "start", fs);
        if (j && r.seg !== rows[j - 1].seg) grid(g, 0, y - dy * 0.12, w, y - dy * 0.12, soft);
        for (const run of r.runs) {
          const f = F[run.i],
            col = f ? tone(f.id) : null;
          const start = Math.max(l, x(run.start / r.n)),
            end = Math.min(endX, x((run.start + run.length) / r.n));
          if (start >= end) continue;
          const block = bar(g, start, y, end - start, height, col || (!f ? shade : blue));
          block.attr("opacity", col ? 1 : 0.36);
        }
        active.forEach((f,i)=>{
          const n=count(r,f), c=tone(f.id), main=segmentFor(f.id);
          const rank=i===0 ? top.indexOf(r) : -1;
          const cell=g.append("g").attr("class","block-share").attr("data-family",f.id)
            .attr("data-city",r.city).attr("data-segment",r.seg);
          bar(cell,at(i)-col+3,y,col-3,height,"transparent");
          if(rank>=0 && !small) txt(cell,at(i)-col+8,y+height/2,"#"+(rank+1),c,"start",fs*.85);
          const share=n && n/r.n<.0005?"<0.1%":pct(n/r.n);
          txt(cell,at(i),y+height/2,share,n?c:soft,"end",fs,rank>=0?700:500).attr("opacity",n?1:.56);
          if(main!==r.seg) cell.attr("role","img").attr("aria-label",name+" · "+f.id+" "+share);
          // 职位偏好矩阵按主段归列。跳到其他段会误选该段的首族。
          target(cell,name+" · "+f.id,[["该族 / 全块",int(n)+" / "+int(r.n)],["块内占比",pct(n/r.n,2)]],
            main===r.seg ? ()=>set({scene:"city",cityView:"lq",city:r.city,cseg:main,fam:f.id,titleId:""}) : null,
            main===r.seg
              ? "主段 "+main+" · 点击进入「职位偏好」，定位该城与该族。"
              : "「职位偏好」按主段归列，仅该族主段 "+main+" 的占比格可跳转。各段学历见「城市相似度」→「分段学历」。");
        });
        const bisect = d3.bisector((d) => d.start).right;
        const runAt = (ev) => r.runs[Math.max(0, bisect(r.runs, x.invert(d3.pointer(ev, g.node())[0]) * r.n) - 1)];
        const track = bar(g, l, y, width, height, "transparent");
        track
          .on("pointermove", (ev) => {
            const run = runAt(ev),
              f = F[run.i];
            JV.tip.show(ev, name + " · " + tier, [
              {
                label: f ? JV.names.family(f.id) : "未划分",
                rows: [
                  ["连续记录", int(run.length)],
                  ["全块记录", int(r.n)],
                  ["块内占比", pct(r.counts.get(run.i) / r.n)],
                ],
              },
            ],f?Studio.pickHint(f.id):"");
          })
          .on("pointerleave", JV.tip.hide)
          .on("click", (ev) => {
            const f = F[runAt(ev).i];
            if (f) pick(f.id, ev);
          })
          .style("cursor", "crosshair");
      });
    }
    screen({
      title: "采集条码",
      subtitle: "核心城市　·　每行一段连续采集记录",
      views: Studio.atlasViews(),
      legend: "横向缩放 · 块内相对行序",
      tools: [
        select("查询段", [["all", "全部查询段"], ...["S1", "S2", "S3"].map((k) => [k, k])], s.dseg, (dseg) =>
          set({ dseg }),
        ),
      ],
      draw,
      side: [
        ...pair(),
        h(".segment-counts",null,h("strong",null,"各段记录数"),
          groups.map(k=>h(".segment-total",null,h("span",null,k),active.map((f,i)=>
            h("b."+(i?"b":"a"),null,f.id+"　"+int(d3.sum(rows.filter(r=>r.seg===k),r=>count(r,f))))))),
          jump(u.id+" 校正偏好 · "+segmentFor(u.id),()=>set({scene:"city",cityView:"lq",cseg:segmentFor(u.id)}))),
      ],
      pointPick:true,
      foot:innerWidth<720?"块内占比 · 批次无时序":"# 标出 A 占比前五 · 点主段占比查看校正偏好 · 批次差异不代表时间变化",
      more: btn("哪些记录没有归族", Studio.evidence.missing, "link"),
    });
  }

  Object.assign(Studio, { marketViews, pay, city, industry, rank, overview, collection, indViews, indPair, industryRoutes, industryDetail, visitIndustry });
})();
