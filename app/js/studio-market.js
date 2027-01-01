/* 同一行选择贯穿分组、门槛、薪酬和构成。原表已按月薪排序。 */
(function () {
  "use strict";
  const { state: s, h, fmt, D } = JV;
  const E = window.JOBVIS_EXPLORE;
  const keys = ["c", "i", "e", "x", "seg"];
  const groups = { f: E.families, c: E.cities, i: E.industries };
  const labels = { f: "职位族", c: "城市", i: "行业" };
  const ticks = [1, 2, 5, 10, 20, 50, 100],
    bins = 65;
  const empty = [-1, -1, -1, -1, -1, 0];
  const filter = () => (s.filter ? s.filter.split(",").map(Number) : empty.slice());
  const put = (patch) => JV.set({ filter: Object.assign(filter(), patch).join(",") });
  const stat = (n, base) => (base ? fmt.pct(n / base, 1) : "—");
  const money = (n) => (n == null ? "—" : d3.format(".2~f")(n));
  const blank = () => ({
    n: 0,
    sum: 0,
    edu: 0,
    fresh: 0,
    bonus: 0,
    ratio: 0,
    pay: [],
    firms: new Set(),
    i: new Uint32Array(E.industries.length),
    c: new Uint32Array(14),
    x: new Uint32Array(7),
    e: new Uint32Array(7),
    hist: new Uint32Array(bins),
  });
  const bin = (v) => Math.min(bins - 1, Math.floor((Math.log10(v) * bins) / 2));
  const mid = (i) => 10 ** ((2 * (i + 0.5)) / bins);
  let columns, sharedKey, shared;
  function decode() {
    if (columns) return columns;
    columns = {};
    for (const name of ["f", "i", "c", "e", "x", "seg", "m", "pay", "range", "firm"]) {
      const Type = name === "firm" ? Uint32Array : ["pay", "range"].includes(name) ? Uint16Array : Uint8Array;
      // 直接进入编码核查时也会首次用到列存，避免逐字节分配中间数组。
      let bytes;
      if (Uint8Array.fromBase64) bytes = Uint8Array.fromBase64(E[name]);
      else {
        const raw = atob(E[name]);
        bytes = new Uint8Array(raw.length);
        for (let j=0; j<raw.length; j++) bytes[j]=raw.charCodeAt(j);
      }
      columns[name] = new Type(bytes.buffer);
      if (columns[name].length !== E.n) throw Error("行数不一致 " + name);
    }
    return columns;
  }
  function add(a, d, k, v, b) {
    a.n++;
    a.sum += v;
    a.pay.push(v);
    a.firms.add(d.firm[k]);
    a.hist[b]++;
    a.x[d.x[k]]++;
    a.e[d.e[k]]++;
    a.c[d.c[k]]++;
    a.i[d.i[k]]++;
    a.edu += d.e[k] >= 4;
    a.fresh += d.x[k] === 1 || d.x[k] === 2;
    a.bonus += d.m[k] > 12;
    a.ratio += E.ratios[d.range[k]];
  }
  function finish(a) {
    a.count = a.n;
    a.kept = a.total ? a.n / a.total : 0;
    a.gmean = a.n ? Math.exp(d3.mean(a.pay, Math.log)) : null;
    a.median = d3.quantileSorted(a.pay, 0.5);
    a.spread = d3.quantileSorted(a.pay, 0.75) - d3.quantileSorted(a.pay, 0.25);

    a.wide = a.ratio / a.n;
    a.multi = a.bonus / a.n;
    a.employers = a.firms.size;
    a.edu /= a.n;
    a.fresh /= a.n;
    return a;
  }
  function aggregate(s = JV.state, visit) {
    const d = decode(),
      [city, industry, edu, exp, seg, kind] = s.filter ? s.filter.split(",").map(Number) : empty.slice();
    const A = E.families.indexOf(s.fam),
      B = E.families.indexOf(s.fam2);
    const [lo, hi] = s.range ? s.range.split(",").map(Number) : [1, 100];
    const ctx = new Uint32Array(bins),
      table = new Uint32Array(49),
      ta = new Uint32Array(49),
      tb = new Uint32Array(49);
    const all = blank(),
      a = blank(),
      b = blank();
    const sets = groups[s.group].map((name, index) =>
      Object.assign(blank(), { name, index, before: new Uint32Array(bins), total: 0 }),
    );
    const local = s.within === "local",
      cohort = local || s.within === "shared";
    const matchKey = (k) => (local ? d.firm[k] * E.cities.length + d.c[k] : d.firm[k]);
    const cacheKey = [A, B, s.within].join("/");
    if (cohort && sharedKey !== cacheKey) {
      sharedKey = cacheKey;
      shared = new Uint8Array((1 + d3.max(d.firm)) * (local ? E.cities.length : 1));
      for (let k = 0; k < E.n; k++) {
        if (d.f[k] === A) shared[matchKey(k)] |= 1;
        if (d.f[k] === B) shared[matchKey(k)] |= 2;
      }
    }
    const by = d[s.group];
    const exact = s.within.startsWith("set.") ? Studio.companyFilter(s.within) : null;
    for (let k = 0; k < E.n; k++) {
      if (exact && !exact(d.firm[k])) continue;
      const m = d.m[k],
        f = d.f[k];
      if ((city >= 0 && d.c[k] !== city) || (industry >= 0 && d.i[k] !== industry) || (seg >= 1 && d.seg[k] !== seg))
        continue;
      if (
        (kind === 0 && !m) ||
        (kind === 1 && m !== 12) ||
        (kind === 2 && m <= 12) ||
        (kind === 3 && m) ||
        (kind === 5 && (d.x[k] < 1 || d.x[k] > 2)) ||
        (kind === 6 && (d.x[k] < 1 || d.x[k] > 2 || !m))
      )
        continue;
      if (
        (s.within === "a" && f !== A) ||
        (s.within === "b" && f !== B) ||
        (s.within === "pair" && f !== A && f !== B) ||
        (cohort && shared[matchKey(k)] !== 3)
      )
        continue;
      const v = E.midpoints[d.pay[k]],
        j = bin(v);
      if (s.offer && +s.offer !== d.range[k]) continue;
      const inRange = lo === hi ? Math.abs(v - lo) < 1e-7 : v >= lo && v <= hi;
      if (inRange) {
        const off = 7 * d.e[k] + d.x[k];
        table[off]++;
        if (f === A) ta[off]++;
        if (f === B) tb[off]++;
      }
      if ((edu >= 0 && edu !== d.e[k]) || (exp >= 0 && exp !== d.x[k])) continue;
      ctx[j]++;
      sets[by[k]].before[j]++;
      sets[by[k]].total++;
      if (!inRange) continue;
      if (visit) visit(d, k, v, groups[s.group][by[k]]);
      add(all, d, k, v, j);
      add(sets[by[k]], d, k, v, j);
      if (f === A) add(a, d, k, v, j);
      if (f === B) add(b, d, k, v, j);
    }
    const metric = s.order === "firms" ? "employers" : s.order;
    const rows = sets
      .filter((t) => t.n)
      .map(finish)
      .map((r) => {
        r.reach = (r.n - d3.bisectLeft(r.pay, +s.cut)) / r.n;
        return r;
      })
      .sort(
        (a, b) =>
          (Studio.showSmall("lens", s) || metric === "count" || metric === "employers"
            ? 0
            : (b.n >= 30) - (a.n >= 30)) ||
          b[metric] - a[metric] ||
          b.n - a.n,
      );
    return { all: finish(all), a: finish(a), b: finish(b), ctx, table, ta, tb, rows, lo, hi, kind };
  }

  const {
    num,
    int,
    pct,
    css,
    grid,
    txt,
    target,
    mini,
    control,
    select,
    btn,
    icon,
    tabs,
    jump,
    screen,
    pages,
    open,
    close,
    set,
    keep,
    duos,
    soft,
    ink,
  } = Studio;
  const colors = ["ice", "blue", "lilac"],
    axes = [...ticks];
  const sortOptions = [
    ["median", "中位数 ↓"],
    ["reach", "达标占比 ↓"],
    ["gmean", "几何均值 ↓"],
    ["count", "记录数 ↓"],
    ["firms", "企业数 ↓"],
    ["edu", "本科及以上 ↓"],
    ["spread", "四分位距 ↓"],
    ["multi", "多薪占比 ↓"],
    ["fresh", "早期经验 ↓"],
    ["wide", "区间倍数 ↓"],
    ["kept", "框选占比 ↓"],
  ];
  const fields = ["城市", "行业", "学历", "经验", "查询段", "计酬范围"];
  const kinds = ["月薪岗位", "普通月薪", "多薪岗位", "短期计酬", "全部计酬", "早期经验", "早期经验 · 月薪"];
  const cohorts = () => [
    ["all", "全部职位族"],
    ["a", "仅 A"],
    ["b", "仅 B"],
    ["pair", "A 与 B"],
    ["shared", "共招企业全部职位"],
    ["local", "同城共招企业职位"],
    ...(s.within.startsWith("set.") ? [[s.within,Studio.cohortLabel(s.within)]] : []),
  ];
  const fieldOptions = [E.cities, E.industries, D.levels.edu, D.levels.exp, ["S1", "S2", "S3"], kinds].map(
    (arr, k) => [...(k === 5 ? [] : [[-1, "全部" + fields[k]]]), ...arr.map((v, i) => [i + (k === 4 ? 1 : 0), v])],
  );
  const reset = { cut: "15", offer: "", filter: "", range: "", within: "all", order: "median" };
  function filters() {
    const tmp = filter();
    let within = s.within;
    const [lo, hi] = s.range ? s.range.split(",") : ["", ""];
    const input = (title, v) =>
      h("input", {
        type: "number",
        min: 1,
        max: 100,
        value: v,
        placeholder: title,
        "aria-label": title,
        step: "any",
      });
    const left = input("最低月薪", lo),
      right = input("最高月薪", hi);
    const count = h("p.copy"),
      apply = btn(
        "应用筛选",
        () => {
          close();
          set(patch());
        },
        "field active".replace(" ", "."),
      );
    function patch() {
      const l = Number(left.value || 1),
        r = Number(right.value || 100);
      return {
        offer: [l, r].join() === s.range ? s.offer : "",
        filter: tmp.join(),
        within,
        range: l === 1 && r === 100 ? "" : [l, r].join(),
      };
    }
    function preview() {
      const valid =
        left.checkValidity() && right.checkValidity() && Number(left.value || 1) <= Number(right.value || 100);
      apply.disabled = !valid;
      if (!valid) {
        count.textContent = "请在 1 至 100 千元之间选择下限和上限，下限不能高于上限。";
        return;
      }
      const { all } = aggregate({ ...s, ...patch() });
      count.textContent =
        int(all.n) + " 条记录　·　" + int(all.employers) + " 家企业" + (all.n ? "" : "　请放宽条件");
    }
    left.onchange = right.onchange = preview;
    open(
      "筛选招聘记录",
      h(
        ".form",
        null,
        fields.map((label, i) =>
          h(
            "label",
            null,
            label,
            select(label, fieldOptions[i], tmp[i], (v) => {
              tmp[i] = +v;
              preview();
            }),
          ),
        ),
        h(
          "label.wide",
          null,
          "职位范围",
          select("职位范围", cohorts(), within, (v) => {
            within = v;
            preview();
          }),
        ),
        h("label", null, "月薪下限（千元）", left),
        h("label", null, "月薪上限（千元）", right),
      ),
      count,
      h("p", null, "早期经验包括在校、应届与一年以内。共招企业按完整核心样本判定，筛选作用于这些企业的记录。"),
      h(
        ".row",
        null,
        btn(
          "清空筛选",
          () => {
            close();
            set(reset);
          },
          "link",
        ),
        apply,
      ),
    );
    preview();
  }
  function chips() {
    const list = [];
    if (s.offer) {
      const mid = +s.range.split(",")[0],
        l = (2 * mid) / (1 + E.ratios[+s.offer]);
      list.push(
        btn(["报价 " + money(l) + " – " + money(2 * mid - l), icon("close")], () => set({ offer: "", range: "" })),
      );
    }
    filter().forEach((v, i) => {
      if (v === empty[i]) return;
      const name = fieldOptions[i].find((d) => d[0] === v)[1];
      list.push(btn([name, icon("close")], () => set({ filter: Object.assign(filter(), { [i]: empty[i] }).join() })));
    });
    if (s.within !== "all")
      list.push(btn([cohorts().find((t) => t[0] === s.within)[1], icon("close")], () => set({ within: "all" })));
    if (s.range && !s.offer)
      list.push(
        btn(
          [
            (s.range.split(",")[0] === s.range.split(",")[1]
              ? "中点 " + s.range.split(",")[0]
              : s.range.replace(",", " – ")) + " 千元",
            icon("close"),
          ],
          () => set({ range: "" }),
        ),
      );
    if (list.length)
      return h(
        ".chips",
        null,
        s.within.startsWith("set.") ? btn("返回组合",Studio.returnToSet) : null,
        ...list,
        btn("清空", () => set(reset)),
      );
    return null;
  }
  const smooth = (counts) => {
    const weight = [1, 4, 10, 18, 24, 26, 24, 18, 10, 4, 1];
    return Array.from(counts, (_, i) => d3.sum(weight, (v, j) => v * (counts[i + j - 5] || 0)));
  };
  function hill(g, id, data, x, base, height, c, max, opacity = 0.58) {
    const defs = g.append("defs"),
      grad = defs.append("linearGradient").attr("id", id).attr("x2", 0).attr("y2", 1);
    for (const [v, o] of [
      [0, opacity],
      [0.56, opacity * 0.48],
      [1, 0.025],
    ])
      grad.append("stop").attr("offset", v).attr("stop-color", c).attr("stop-opacity", o);
    const yy = (v) => base - (v / Math.max(1, max)) * height;
    const area = d3
      .area()
      .x((_, i) => x(mid(i)))
      .y0(base)
      .y1(yy)
      .curve(d3.curveBasis);
    g.append("path")
      .attr("fill", "url(#" + id + ")")
      .attr("d", area(data));
    g.append("path")
      .attr("class", "contour")
      .attr("fill", "none")
      .attr("stroke", c)
      .attr("stroke-width", 1.45)
      .attr("d", area.lineY1()(data));
    return yy;
  }
  function logAxis(g, x, top, end, fs) {
    axes.forEach((t) => {
      grid(g, x(t), top, x(t), end, "var(--edge)").attr("opacity", 0.62).attr("stroke-dasharray", "2 4");
      grid(g, x(t), end, x(t), end + 5, soft);
      txt(g, x(t), end + fs * 0.98, t, soft, "middle", fs);
    });
    grid(g, x(1) - 9, end, x(100) + 9, end, soft);
  }
  function distribution(a, b) {
    return mini((g, w, H) => {
      const x = d3.scaleLog([1, 100], [16, w - 17]),
        base = H - 24;
      const values = Studio.selected(a,b).map((t) => smooth(t.hist).map((v) => v / (t.n || 1)));
      const max = d3.max(values, (d) => d3.max(d));
      logAxis(g, x, 5, base, Math.min(16, w / 23));
      values.forEach((arr, i) => hill(g, "compare" + i, arr, x, base, base * 0.88, css(i ? "b" : "a"), max, 0.46));
      const brush = d3
        .brushX()
        .extent([
          [16, 3],
          [w - 17, base],
        ])
        .handleSize(6);
      const layer = g.append("g").attr("class", "brush").call(brush);
      if (s.range) layer.call(brush.move, s.range.split(",").map(x));
      const read = txt(g, w / 2, 9, "", ink, "middle", 13);
      const span = (sel) => sel.map((n) => +x.invert(n).toFixed(2));
      layer
        .on("pointermove.details", (e) => {
          if (e.buttons) return;
          const v = x.invert(d3.pointer(e, g.node())[0]),
            i = bin(v);
          JV.tip.show(e, money(10 ** ((2 * i) / bins)) + " – " + money(10 ** ((2 * (i + 1)) / bins)) + " 千元", [
            {
              label: "拖动框选月薪",
              rows: [
                ["A", int(a.hist[i]) + " 条"],
                ...(b ? [["B", int(b.hist[i]) + " 条"]] : []),
              ],
            },
          ]);
        })
        .on("pointerleave", JV.tip.hide);
      brush
        .on("start", JV.tip.hide)
        .on("brush", (ev) => {
          if (ev.selection) read.text(span(ev.selection).join(" – ") + " 千元");
        })
        .on("end", (ev) => {
          if (ev.sourceEvent) {
            read.text("");
            const t = ev.selection && span(ev.selection);
            set({ range: t && t[1] > t[0] ? t.join() : "" });
          }
        });
    });
  }
  const edu = ["不限", "初中及以下", "中专 / 高中", "大专", "本科", "硕士", "博士"];
  const exp = ["不限", "在校 / 应届", "1年以内", "1–3年", "3–5年", "5–10年", "10年以上"];
  function requirements(a, b, interactive = false, title = "招聘门槛") {
    const k = s.pane === "exp" ? "exp" : "edu",
      items = k === "edu" ? edu : exp;
    const rows = items.map((label, i) => [label, a[k][i], b?.[k][i], i]).reverse();
    if (k === "edu") {
      const merged = rows.splice(4, 2);
      rows.splice(4, 0, ["中专及以下", ...[1, 2].map((j) => merged[0][j] == null ? undefined : merged[0][j] + merged[1][j]), -1]);
    }
    const selectRow = (idx) => {
      if (idx === -1) return filters();
      const col = k === "edu" ? 2 : 3;
      set({ filter: Object.assign(filter(), { [col]: filter()[col] === idx ? -1 : idx }).join() });
    };
    return h(
      ".section.grow",
      null,
      h(
        ".bar-head",
        null,
        h("h3", null, title),
        tabs(
          [
            ["edu", "学历"],
            ["exp", "经验"],
          ],
          k,
          (pane) => keep({ pane }),
        ),
      ),
      duos(rows, pct, interactive ? selectRow : null),
    );
  }
  const displayMedian = (v) => (Number.isInteger(v * 10) ? num(v) : money(v));
  function summary(a, b, comparison) {
    const val = (d) =>
      d.n >= 30 ? displayMedian(d.median) : Studio.showSmall("lens") && d.n ? money(d.median) + "*" : "—";
    return h(
      ".summary",
      null,
      h(".row", null, h("h3", null, "月薪中位数"), comparison),
      h(".tally", null, h("b.a", null, val(a)), b && h("b.b", null, val(b))),
      h(
        ".pay-note",
        null,
        (a.n >= 30 && b?.n >= 30 ? "A − B　" + Studio.signed(a.median - b.median, 2) + " 千元　 ·　" : "") +
          "横拖选区间",
      ),
      distribution(a, b),
    );
  }
  const ids = (state = s) =>
    state.group === "f"
      ? [state.fam, state.fam2]
      : state.group === "c"
        ? [state.city, state.city2]
        : [state.ind || "CbBLwi", state.ind2];
  const short = (k, id) =>
    k === "f"
      ? JV.fam.get(id).desc.split("·").slice(0, 2).join(" · ")
      : k === "c"
        ? JV.names.cityAlias(id)
        : JV.names.industryAlias(id);
  function change(a, b, patch) {
    const selection = s.group === "f"
      ? { fam: a, fam2: b, ...(a!==s.fam?{titleId:""}:{}) }
      : s.group === "c" ? {city:a, city2:b} : {ind:a, ind2:b};
    keep({...selection,...patch});
  }
  // Exact strata use the same filtered rows and pay conversion as the ridgelines.
  function matchStats(state, dims, min) {
    const [left, right] = ids(state);
    const groupsByKey = new Map();
    const raw = [
      { n: 0, sum: 0 },
      { n: 0, sum: 0 },
    ];
    aggregate(state, (d, k, salary, name) => {
      const idx = name === left ? 0 : name === right ? 1 : -1;
      if (idx < 0) return;
      const levels = dims.map((field) => d[field][k]),
        key = levels.join();
      const stratum = groupsByKey.get(key) || { levels, n: [0, 0], sum: [0, 0] };
      raw[idx].n++;
      raw[idx].sum += salary;
      stratum.n[idx]++;
      stratum.sum[idx] += salary;
      groupsByKey.set(key, stratum);
    });
    const cells = [...groupsByKey.values()].filter((r) => Math.min(...r.n) >= min);
    const weight = d3.sum(cells, (r) => Math.min(...r.n));
    const matched = raw.map((r, i) => ({
      raw: r.n >= 30 || (Studio.showSmall("match", state) && r.n) ? r.sum / r.n : null,
      n: r.n,
      covered: d3.sum(cells, (d) => d.n[i]),
      retained:
        weight >= 30 || (Studio.showSmall("match", state) && weight)
          ? d3.sum(cells, (d) => d.sum[i]) / d3.sum(cells, (d) => d.n[i])
          : null,
      mean:
        weight >= 30 || (Studio.showSmall("match", state) && weight)
          ? d3.sum(cells, (d) => (Math.min(...d.n) * d.sum[i]) / d.n[i]) / weight
          : null,
    }));
    return { matched, cells: cells.sort((p, q) => Math.min(...q.n) - Math.min(...p.n)), weight };
  }
  function matchDialog(mode = "ex", min = 10, bySegment = false) {
    const options = [
      ["ex", "学历 × 经验"],
      ["exc", "再控制城市"],
      ["exi", "再控制行业"],
      ["exci", "再控制城市和行业"],
    ].filter(([k]) => !k.includes(s.group));
    const dims = Array.from(mode);
    if (bySegment) dims.push("seg");
    const { matched, cells, weight } = matchStats(s, dims, min);
    const [u, v] = ids();
    const gap = (k) => (matched.some((r) => r[k] == null) ? "—" : Studio.signed(matched[0][k] - matched[1][k], 2));
    const scale = d3.max(matched, (r) => Math.max(r.raw || 0, r.retained || 0, r.mean || 0)) || 1;
    const summary = (k, title) =>
      h(
        ".stack.match-step",
        null,
        h(".row", null, h("h3", null, title),
          h("span.match-gap", null, "A − B　", h("b", null, gap(k)))),
        matched.map((r, i) =>
          h(
            ".match",
            null,
            h("span", null, (i ? "B · " : "A · ") + [u, v][i]),
            h(
              "div",
              null,
              r[k] == null ? null : h("i", { style: "width:" + (100 * r[k]) / scale + "%;background:var(--" + (i ? "b" : "a") + ")" }),
            ),
            num(r[k], 2) + (r[k] != null && (k === "raw" ? r.n : weight) < 30 ? "*" : ""),
          ),
        ),
      );
    function coverage(r, i) {
      const share = r.n ? r.covered / r.n : null;
      return h(".match-coverage", null,
        h("span", null, i ? "B" : "A"),
        h("div", { "aria-hidden": "true" }, share == null ? null :
          h("i", { style: `width:${100 * share}%;background:var(--${i ? "b" : "a"})` })),
        h("span", null, int(r.covered) + " / " + int(r.n)),
        h("b", null, pct(share)),
      );
    }
    function drill(row) {
      const next = filter();
      dims.forEach((key, i) => (next[keys.indexOf(key)] = row.levels[i]));
      close();
      set({ filter: next.join() });
    }
    const level = (key, v) => fieldOptions[keys.indexOf(key)].find((o) => o[0] === v)[1];
    open(
      "同条件比较",
      h("p", null, "使用市场探索当前筛选。比较折算月薪的算术平均值，单位为千元。"),
      h(
        ".row.match-controls",
        null,
        Studio.smallToggle("match", () => matchDialog(mode, min, bySegment)),
        select("分层依据", options, mode, (k) => matchDialog(k, min, bySegment)),
        select(
          "每组最低记录数",
          [1, 5, 10, 30].map((v) => [v, "每组 ≥ " + v + " 条"]),
          min,
          (k) => matchDialog(mode, +k, bySegment),
        ),
        filter()[4] < 0 ? btn("同查询段", () => matchDialog(mode, min, !bySegment),
          "field" + (bySegment ? ".active" : ""), { "aria-pressed":String(bySegment), title:"分层时要求双方查询段一致" }) :
          h("span", null, "已限定 S" + filter()[4]),
      ),
      summary("raw", "原始均值"),
      summary("retained", "只保留可比层"),
      summary("mean", "按相同结构加权"),
      Studio.val("可比层数 / 每侧权重", int(cells.length) + " / " + int(weight)),
      h(".match-scope", null,
        h(".row", null, h("h3", null, "记录覆盖率"), h("span", null, "保留记录 / 筛选后记录")),
        matched.map(coverage),
      ),
      weight < 30 && h("p.match-warning", { role: "status" },
        weight === 0 ? "没有共同层，无法调整。可减少分层条件或降低每组最低记录数。"
          : Studio.showSmall("match") ? "* 共同权重不足 30，仅供探索。"
            : "共同权重不足 30，调整结果已隐藏。开启小样本可查看。"),
      h(
        "p",
        null,
        "每层取双方记录数的较小值作为共同权重，对两组层内均值分别加权。结果只适用于保留的记录，差异不能解释为因果效应。",
      ),
      cells.length ? h("h3", null, "分层记录数 A / B · 点击查看样本") : null,
      cells.map((r) => lineItem(r)),
    );
    function lineItem(r) {
      const title = r.levels.map((v, i) => level(dims[i], v)).join(" · ");
      return btn(
        [h("span", null, title), h("span", null, r.n.map((n) => int(n)).join(" / "))],
        () => drill(r),
        "line-item",
      );
    }
  }
  function market() {
    const m = aggregate(),
      [left, right] = ids(),
      k = s.group;
    const solo=Studio.solo();
    const colorsFor = (id) => (id === left ? "a" : !solo && id === right ? "b" : "");
    const dense = s.density === "dense" && innerWidth > 980;
    const p = pages(
      m.rows,
      Studio.rowCount(
        dense
          ? Math.max(10, Math.min(28, Math.floor((innerHeight - (s.filter || s.range ? 244 : 202)) / 40)))
          : innerHeight < 750 || innerWidth < 610
            ? 9
            : 11,
      ),
      Studio.selected(left,right),
    );
    const [a, b] = [left, right].map((id) => m.rows.find((d) => d.name === id) || blank());
    const selected = groups[k].map((id) => [id, id + " · " + short(k, id), id]);
    const jumpScene = k === "f" ? "jobs" : k === "c" ? "city" : "industry";
    const details = (d) => ({ edu: Array.from(d.e, (n) => n / d.n), exp: Array.from(d.x, (n) => n / d.n) });
    const mode = k === "f" ? "职位" : labels[k];
    const active = chips();
    const order = s.order;
    function inspect() {
      const info = (d, id) =>
        h(
          ".stack",
          null,
          h("h3", null, id + " · " + short(k, id)),
          Studio.val("记录数 / 企业数", int(d.n) + " / " + int(d.firms.size)),
          Studio.val(
            "薪酬四分位数",
            d.n >= 30 || (Studio.showSmall("lens") && d.n)
              ? [0.25, 0.5, 0.75].map((q) => money(d3.quantileSorted(d.pay, q))).join(" / ") + " 千元"
              : "不足 30 条",
          ),
          Studio.val("多薪占比", pct(d.multi)),
          Studio.val("早期经验占比", pct(d.fresh)),
        );
      const list = (key) =>
        groups[key]
          .map((id, i) => [id, a[key][i] / a.n, solo ? undefined : b[key][i] / b.n, i])
          .sort((u, v) => (v[1] || 0) + (v[2] || 0) - (u[1] || 0) - (u[2] || 0))
          .slice(0, 5);
      open(
        "样本构成",
        info(a, left),
        !solo && info(b, right),
        ...["i", "c"]
          .filter((key) => key !== k)
          .flatMap((key) => [
            h("h3", null, labels[key] + "分布"),
            duos(list(key), pct, (i) => {
              close();
              set({ filter: Object.assign(filter(), { [keys.indexOf(key)]: i }).join() });
            }),
          ]),
        h("p", null, solo?"按组内占比取前五。点击构成条可筛选。":"按两组占比之和取前五。点击构成条可筛选。各行曲线按自身峰值缩放，对比图按组内占比共用尺度。"),
      );
    }
    const side = [
      ...Studio.pair(mode + "对比", left, right, selected, change),
      summary(
        a,
        solo ? null : b,
        h(
          ".row",
          null,
          !solo && btn("同条件比较", () => matchDialog(), "muted"),
          btn("构成", inspect, "muted"),
        ),
      ),
      requirements(details(a), solo ? null : details(b), true,"招聘门槛"),
      Studio.titleJoint?.marketReturn(),
      jump("查看" + (k === "f" ? "职位关系" : k === "c" ? "地域画像" : "行业洞察"), () =>
        set({ scene: jumpScene, jview: "ring", cityView: "core", ...(k === "i" ? { ind: left, slice: "all" } : {}) }),
      ),
    ];
    const draw = (g, w, H) => {
      const tiny = w < 490,
        fs = dense
          ? Math.min(18, Math.max(14, w / 55), ((H - 65) / p.rows.length) * 0.69)
          : Math.min(24, Math.max(13, w / 46)),
        lh = Math.min(30, fs * 1.55),
        end = H - lh;
      if (!p.rows.length) {
        txt(g, w / 2, H * 0.45, "没有符合条件的记录", soft, "middle", fs);
        target(
          g.append("g").call((t) => {
            t.append("rect")
              .attr("x", w / 2 - 65)
              .attr("y", H * 0.51 - 19)
              .attr("width", 130)
              .attr("height", 38)
              .attr("fill", "var(--wash)");
            txt(t, w / 2, H * 0.51, "清空筛选", css("a"));
          }),
          "清空筛选",
          [],
          () => set(reset),
        );
        return;
      }
      const table = dense && w >= 650,
        top = table || order === "reach" ? 32 : 9;
      const alt = order === "gmean" || order === "reach" ? "median" : "gmean";
      const tag = sortOptions.find((r) => r[0] === order)[1].replace(" ↓", "");
      const column = Math.max(72, w * (order === "edu" ? 0.107 : 0.092));
      const rh = Math.min((end - top - 7) / p.rows.length, H / 6),
        start = tiny ? (k === "i" ? 64 : 46) : Math.max(w * 0.234, k === "i" ? fs * 14.5 : fs * 12);
      const x = d3.scaleLog([1, 100], [start, w - (tiny ? 55 : table ? 2 * column + 10 : w * 0.09)]);
      logAxis(g, x, top, end, fs * 0.82);
      if (table) {
        const head = (left, t, align = "end", c = soft) => txt(g, left, 13, t, c, align, Math.max(12, fs * 0.8));
        head(1, labels[k] + " / " + (k === "f" ? "特征" : k === "i" ? "分型" : "组别"), "start");
        head(start, "月薪分布", "start").attr("class", "curve-title");
        head(w - column, alt === "gmean" ? "几何均值 ↕" : "中位数 ↕")
          .attr("class", "alt-head")
          .attr("pointer-events", "auto")
          .on("click", () => set({ order: alt }));
        head(w - 1, tag + " ↓", "end", ink).attr("class", "metric-head");
      }
      if (s.range)
        for (const val of [m.lo, m.hi]) grid(g, x(val), top, x(val), end, css("a")).attr("stroke-dasharray", "3 3");
      p.rows.forEach((r, i) => {
        const id = r.name,
          accent = colorsFor(id),
          tone = css(accent || "blue");
        const row = g
          .append("g")
          .attr("class", "ridge " + (accent ? "chosen " + accent : ""))
          .attr("data-id", id);
        const y = top + (i + 1) * rh,
          cy = y - rh * 0.46;
        row.attr("data-track",id).attr("data-pos",cy);
        row
          .append("rect")
          .attr("class", "hit")
          .attr("y", y - rh)
          .attr("width", w)
          .attr("height", rh)
          .attr("fill", "transparent");
        if (accent) {
          row
            .insert("rect", ":first-child")
            .attr("y", y - rh + 1)
            .attr("width", w)
            .attr("height", rh - 2)
            .attr("rx", 4)
            .attr("fill", tone)
            .attr("opacity", 0.085);
          row
            .append("rect")
            .attr("y", y - rh + 3)
            .attr("width", 3)
            .attr("height", rh - 6)
            .attr("rx", 1.5)
            .attr("fill", tone);
          if (!tiny) txt(row, start - 17, cy, accent.toUpperCase(), tone, "middle", fs * 0.8, 750);
        }
        const smoothData = smooth(r.hist),
          original = s.range ? smooth(r.before) : smoothData;
        const peak = d3.max(original);
        if (s.range) hill(row, "before" + i, original, x, y, rh * 0.93, css("dim"), peak, 0.16);
        const yy = hill(row, "wave" + i, smoothData, x, y, rh * 0.93, tone, peak, accent ? 0.83 : 0.44);
        if (r.n >= 30 || Studio.showSmall("lens"))
          row
            .append("circle")
            .attr("cx", x(r.median))
            .attr("cy", yy(smoothData[bin(r.median)]))
            .attr("r", Math.max(2.5, fs * 0.16))
            .attr("fill", ink);
        txt(row, tiny ? 5 : 10, cy, id, accent ? tone : ink, "start", k === "i" ? fs * 0.77 : fs * 0.95, 650);
        if (!tiny) txt(row, start * (k === "i" ? 0.41 : 0.29), cy, short(k, id), soft, "start", fs * 0.76);
        if (table)
          txt(
            row,
            w - column,
            cy,
            r.n >= 30 || Studio.showSmall("lens")
              ? (alt === "gmean" ? num(r.gmean, 2) : displayMedian(r.median)) + (r.n < 30 ? "*" : "")
              : "—",
            soft,
            "end",
            fs * 0.86,
          ).attr("class", "alt-value");
        const metric = {
          median: displayMedian(r.median),
          gmean: num(r.gmean, 2),
          count: int(r.n),
          firms: int(r.employers),
          multi: pct(r.multi),
          fresh: pct(r.fresh),
          edu: pct(r.edu),
          wide: num(r.wide, 2) + "×",
          spread: num(r.spread),
          kept: pct(r.kept),
          reach: pct(r.reach),
        }[order];
        txt(
          row,
          w - 1,
          cy,
          r.n < 30 && !["count", "firms"].includes(order) ? (Studio.showSmall("lens") ? metric + "*" : "—") : metric,
          accent ? tone : ink,
          "end",
          metric.length > 4 ? fs * 0.79 : fs,
          650,
        ).attr("class", "metric-value");
        target(
          row,
          id + " · " + short(k, id),
          [
            ["记录 / 企业", int(r.n) + " / " + int(r.employers)],
            ["中位数", r.n >= 30 || Studio.showSmall("lens") ? money(r.median) + " 千元" : "少于 30 条"],
            ["本科及以上", pct(r.edu)],
            ["多薪占比", pct(r.multi)],
            ["早期经验", pct(r.fresh)],
          ],
          ev=>Studio.choose(id,ev,left,right,change), Studio.pickHint(id,left,right),
        );
      });
      Studio.probe(g, x, top, end, p.rows, Studio.selected(a,b), rh, table);
    };
    screen({
      title: [3, 4, 5].includes(filter()[5]) ? "折算月薪分布" : "月薪分布",
      titleControl: select("月薪分组",[["f","按职位族"],["c","按城市"],["i","按行业"]],s.group,group=>set({group})),
      subtitle: "核心城市 · " + int(m.all.n) + " 条记录",
      filters: [
        active,
        order === "reach"
          ? h(
              "label.cut-slider",
              null,
              h("output", null, "≥ " + s.cut + " 千元"),
              h("input", {
                type: "range",
                min: 1,
                max: 100,
                step: s.tjBack && (+s.cut * 2) % 1 ? 0.001 : 0.5,
                value: s.cut,
                "aria-label": "固定月薪标线（千元）",
                onchange: (e) => {
                  const keyboard = e.target.matches(":focus-visible");
                  set({ cut: e.target.value });
                  if (keyboard) document.querySelector(".cut-slider input")?.focus({ preventScroll: true });
                },
              }),
              h("span", null, innerWidth > 750 ? "松开按达标占比排序" : "松开排序"),
            )
          : null,
      ],
      tools: [
        innerWidth > 980
          ? btn(
              order === "reach" ? "退出标线" : "固定标线",
              () => set({ order: order === "reach" ? "median" : "reach" }),
              order === "reach" ? "field.active" : "field",
              { title: "按达到指定月薪的记录占比排序，拖动滑块调整门槛" },
            )
          : null,
        Studio.smallToggle("lens"),
        control("筛选", filters, !!active),
        select("排列", s.range ? sortOptions : sortOptions.slice(0, -1), order, (v) => set({ order: v })),
      ],
      views: Studio.marketViews(),
      legend:
        order === "reach"
          ? "月薪 · 千元 / 月"
          : ["median", "gmean", "spread"].includes(order)
            ? "千元 / 月"
            : sortOptions.find((d) => d[0] === order)[1].slice(0, -2),
      draw,
      side,
      pointPick:true,
      foot:order==="reach" ? "当前组内月薪不低于标线的记录占比" :
        innerWidth < 610 ? "横拖筛选" : "移动查看达标占比　↔ 横拖筛选月薪",
      more: p.pager,
    });
  }
  Object.assign(Studio, { market, filters, aggregate, requirements, reset, decode, matchStats, chips });
})();
