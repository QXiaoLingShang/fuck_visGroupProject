/* 职位弦环的绘图、交叉刷选与权重星盘，由实验页和主工作台共用。 */
(function () {
  "use strict";
  const { A, D, fams, fam, fmt, glyph, h, tip } = JV;
  const { families: profiles } = window.JOBVIS_JOBS_PROFILE;
  const TAU = Math.PI * 2;
  const sectorOrder = ["高学历高薪型", "跨行业·本科为主型", "跨行业·中等门槛型",
    "跨行业·低门槛型", "行业专属·有门槛型", "行业专属·低门槛型"];
  const equalWeights = A.DIMS.map(() => 1);
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const salary = (f) => profiles[f.id].sal[1];
  const bachelor = (f) => profiles[f.id].bachelor;
  const metrics = { salary, bachelor };
  const sectors = sectorOrder.map((name) => ({
    name, families: fams.filter((f) => f.type === name).sort((a, b) => d3.ascending(a.id, b.id)),
  }));
  const tick = (value) => value.toFixed(4);

  const equalKey = equalWeights.join(",");
  const matches = (f, key, thresholds) => {
    const limit = thresholds[key];
    const value = metrics[key](f);
    return !limit || (value >= limit[0] - 1e-9 && value <= limit[1] + 1e-9);
  };
  const scope = "核心城市月薪 n=" + fmt.int(D.meta.n_distance);
  function point(angle, radius) { return [radius * Math.cos(angle), radius * Math.sin(angle)]; }

  function contributions(model, index) {
    const weight = d3.sum(model.weights) || 1;
    return A.DIMS.map(({ key, name }, i) => ({ key, name, value: A.tv[key][index] * model.weights[i] / weight }));
  }

  function contributionRows(parts) {
    const total = d3.sum(parts, ({ value }) => value);
    return parts.map(({ name, value }) => [name, tick(value) + " · " + fmt.pct(total ? value / total : 0, 1)]);
  }

  function arc(radius, start, end, reverse = false) {
    const p = reverse ? point(end, radius) : point(start, radius);
    const q = reverse ? point(start, radius) : point(end, radius);
    return "M" + p + "A" + radius + "," + radius + " 0 " + (end - start > Math.PI ? 1 : 0) + " " + (reverse ? 0 : 1) + " " + q;
  }


  function createRing(root, { onHover, onPick, onClear }) {
    const svg = d3.select(root).select("svg");
    const plot = svg.append("g");
    const scaffold = plot.append("g").attr("class", "lab-scaffold");
    const baseLayer = plot.append("g").attr("class", "lab-chord-field");
    const pairLayer = plot.append("g");
    const brightLayer = plot.append("g").attr("class", "lab-spotlight");
    const annotation = plot.append("g").attr("class", "lab-association");
    const nodes = plot.append("g").attr("class", "lab-families");
    const distanceLayer = plot.append("g").attr("class", "lab-distance-layer");
    const pairBadge = plot.append("g").attr("class", "lab-pair-badge").attr("role", "img");
    pairBadge.append("rect").attr("x", -79).attr("y", -11).attr("width", 158).attr("height", 22).attr("rx", 11);
    const pairText = pairBadge.append("text").attr("text-anchor", "middle").attr("dy", ".35em");
    function showPairTip(event) {
      const parts = contributions(model, fam.get(a).i * A.F + fam.get(b).i);
      tip.show(event, JV.names.family(a) + " × " + JV.names.family(b), [{ label: "五维加权贡献", rows: contributionRows(parts) }]);
    }
    pairBadge.on("pointerenter", showPairTip).on("pointermove", tip.move).on("pointerleave blur", tip.hide)
      .on("focus", function () {
        const box = this.getBoundingClientRect();
        showPairTip({ clientX: box.x + box.width / 2, clientY: box.y + box.height / 2 });
      }).on("click", (event) => event.stopPropagation());
    let geometry, model, neighbors, eligible = new Set(), a, b, hovered, focused, lastSkin, lastModel;
    if (onClear) svg.on("click", (event) => { if (!event.target.closest(".lab-family")) onClear(); });
    function rebuildGeometry() {
      const width = root.clientWidth, height = root.clientHeight;
      if (!width || !height) return false;
      if (geometry?.width === width && geometry.height === height) return false;
      const small = width < 520;
      const radius = Math.max(40, Math.min(width, height) / 2 - (small ? 44 : 62));
      const outer = radius + (small ? 31 : 53);
      const first = -175 * Math.PI / 180;
      const gap = .045;
      const step = (TAU - sectors.length * gap) / fams.length;
      let start = first;
      const blocks = sectors.map(({ name, families }, index) => {
        const end = start + step * families.length;
        const block = { name, start, end, index,
          families: families.map((f, i) => ({ f, angle: start + step * (i + .5) })) };
        start = end + gap;
        return block;
      });
      const points = blocks.flatMap((block) => block.families);
      geometry = { width, height, radius, small, points, byId: new Map(points.map((node) => [node.f.id, node])) };
      svg.attr("viewBox", "0 0 " + width + " " + height);
      plot.attr("transform", "translate(" + width / 2 + "," + height / 2 + ")");
      scaffold.selectAll("*").remove();
      scaffold.append("circle").attr("class", "lab-ring").attr("r", radius);
      scaffold.append("circle").attr("class", "lab-ring-guide").attr("r", radius - (small ? 23 : 29));
      const rails = scaffold.selectAll(".lab-sector").data(blocks).join("g").attr("class", "lab-sector");
      rails.append("path").attr("class", "lab-sector-arc").attr("d", (g) => arc(outer, g.start, g.end));
      rails.append("path").attr("class", "lab-sector-notch").attr("d", (g) =>
        [g.start, g.end].map((angle) => "M" + point(angle, outer - 4) + "L" + point(angle, outer)).join(""));
      rails.append("path").attr("id", (g) => "lab-sector-" + g.index).attr("fill", "none")
        .attr("d", (g) => {
          const reverse = Math.sin((g.start + g.end) / 2) > 0;
          return arc(outer + (reverse ? 11 : 5), g.start, g.end, reverse);
        });
      rails.append("text").attr("class", "lab-sector-title").append("textPath")
        .attr("href", (g) => "#lab-sector-" + g.index).attr("startOffset", "50%")
        .attr("text-anchor", "middle").text((g) => g.name.replace(/型$/, ""));

      const marks = nodes.selectAll(".lab-family").data(points, ({ f }) => f.id).join("g")
        .attr("class", "lab-family").attr("role", "button").attr("data-family", ({ f }) => f.id)
        .attr("aria-label", ({ f }) => JV.names.family(f.id) + "，月薪中位数 " + salary(f) + " 千元，本科及以上 " + fmt.pct(bachelor(f), 1)
          + "。回车选 A，Shift 加回车选 B。")
        .on("pointerenter", (_, { f }) => { if (eligible.has(f.id)) { hovered = f.id; onHover(hovered); } })
        .on("pointerleave", () => { hovered = null; onHover(focused); })
        .on("focus", (_, { f }) => { if (eligible.has(f.id)) { focused = f.id; onHover(focused); } })
        .on("blur", () => { focused = null; onHover(hovered); })
        .on("click", (event, { f }) => { event.stopPropagation(); if (eligible.has(f.id)) onPick(f.id, event); })
        .on("keydown", (event, { f }) => {
          if (event.key !== "Enter" && event.key !== " ") return;
          event.preventDefault();
          if (eligible.has(f.id)) onPick(f.id, event);
        });
      const heightOf = d3.scaleLinear([4, 30], small ? [10, 32] : [15, 57]).clamp(true);
      const scale = small ? .69 : 1;
      marks.each(function ({ f, angle }) {
        const mark = d3.select(this);
        mark.attr("transform", "translate(" + point(angle, radius) + ")").selectAll("*").remove();
        mark.append("title").text(JV.names.family(f.id));
        const size = heightOf(salary(f));
        const spike = mark.append("g").attr("class", "lab-spike")
          .attr("transform", "rotate(" + (angle * 180 / Math.PI + 90) + ")");
        spike.append("rect").attr("class", "lab-family-hit")
          .attr("x", -12 * scale).attr("width", 24 * scale).attr("y", -size - 10).attr("height", size + 27);
        spike.append("line").attr("class", "lab-spike-spine")
          .attr("y1", -3).attr("y2", -size - 2).attr("stroke", "var(--spike-ink)");
        const edu = glyph.cum(f.tower.edu), exp = glyph.cum(f.tower.exp);
        for (let level = 1; level <= 6; level++) {
          const y = -4 - (level - 1) * (size - 7) / 5;
          const left = 2 + edu[level] * 6.8, right = 2 + exp[level] * 6.8;
          spike.append("rect").attr("class", "lab-spike-level").attr("fill", "var(--spike-ink)")
            .attr("x", -left * scale).attr("y", y).attr("width", (left + right) * scale).attr("height", 1.45 * scale);
        }
        spike.append("circle").attr("class", "lab-specialty").attr("cy", -size - 5).attr("r", 1.9 * scale)
          .attr("fill", glyph.isSpecialized(f) ? "var(--spike-ink)" : "var(--bg-surface)")
          .attr("stroke", "var(--spike-ink)").attr("stroke-width", .8);
        mark.append("circle").attr("class", "lab-family-anchor").attr("r", 2.45 * scale);
        const [lx, ly] = point(angle + Math.PI, small ? 9 : 14);
        mark.append("text").attr("class", "lab-family-label").attr("x", lx).attr("y", ly)
          .attr("dy", ".34em").attr("text-anchor", "middle").text(f.id);
      });
      return true;
    }

    function curve(edge, level) {
      const start = geometry.byId.get(edge.source).angle, end = geometry.byId.get(edge.target).angle;
      const r = geometry.radius;
      const delta = Math.atan2(Math.sin(end - start), Math.cos(end - start));
      const near = level != null;
      const depth = near ? .27 + level * .095 : .46 + edge.d * .28;
      const s = point(start, r), t = point(end, r);
      const p = point(start + delta * .22, r * depth), q = point(end - delta * .19, r * depth);
      return { s, p, q, t, path: "M" + s + "C" + p + " " + q + " " + t };
    }

    function moves(selection, name, animate) {
      selection.interrupt(name);
      return animate ? selection.transition(name).duration(290).ease(d3.easeCubicOut) : selection;
    }

    function drawBase(edges, primary, secondary, emphasized, animate) {
      const observed = (d) => eligible.has(d.source) && eligible.has(d.target);
      const alpha = (d) => !observed(d) ? .018 : !primary && !secondary ? .12
        : emphasized.has(d.source) && emphasized.has(d.target) ? .12 : .08;
      const marks = baseLayer.selectAll("path").data(edges, (edge) => edge.key).join(
        (enter) => enter.append("path").attr("class", "lab-chord-base")
          .attr("d", (edge) => curve(edge).path).attr("opacity", animate ? 0 : alpha),
        (update) => update,
        (exit) => { moves(exit, "base", animate).attr("opacity", 0).remove(); },
      );
      moves(marks, "base", animate)
        .attr("d", (edge) => curve(edge).path).attr("opacity", alpha);
    }

    function nearest(id) {
      return id ? neighbors.get(id).filter(({ f }) => eligible.has(f.id)).slice(0, 5) : [];
    }

    function drawSpotlight(primary, secondary, animate) {
      const blue = nearest(primary);
      const amber = nearest(secondary);
      const mainEdges = blue.map(({ f, d }, i) => ({ source: primary, target: f.id, d, i, tone: "a" }));
      const compareEdges = amber.map(({ f, d }, i) => ({ source: secondary, target: f.id, d, i, tone: "b" }));
      const keys = new Set(mainEdges.map((d) => [d.source, d.target].sort().join(":")));
      const links = [...mainEdges, ...compareEdges.filter((d) => !keys.has([d.source, d.target].sort().join(":")))];
      for (const edge of links) edge.shape = curve(edge, edge.i);
      const key = (d) => d.tone + d.source + d.target;
      const marks = brightLayer.selectAll("path").data(links, key).join(
        (enter) => enter.append("path").attr("opacity", animate ? 0 : 1).attr("d", (d) => d.shape.path),
        (update) => update,
        (exit) => { moves(exit, "bright", animate).attr("opacity", 0).remove(); },
      ).attr("class", (d) => "lab-focused-chord lab-chord-" + d.tone)
        .attr("data-from", (d) => d.source).attr("data-to", (d) => d.target);
      moves(marks, "bright", animate).attr("d", (d) => d.shape.path).attr("opacity", 1);

      const positions = [];
      const texts = distanceLayer.selectAll("text").data(links, key).join("text")
        .attr("class", (d) => "lab-distance" + (d.tone === "b" ? " is-b" : ""))
        .attr("text-anchor", "middle").text((d) => tick(d.d));
      function cubic({ s, p, q, t }, u) {
        const v = 1 - u;
        return [0, 1].map((i) => v ** 3 * s[i] + 3 * v * v * u * p[i] + 3 * v * u * u * q[i] + u ** 3 * t[i]);
      }
      texts.each(function (d) {
        const preferred = [.51, .63, .37, .70, .29][d.i];
        const options = [preferred, .45, .59, .22, .78].map((u) => cubic(d.shape, u));
        const [x, y] = options.find(([x0, y0]) => positions.every(([x1, y1]) =>
          Math.abs(x0 - x1) > (geometry.small ? 34 : 43) || Math.abs(y0 - y1) > 13)) || options[0];
        positions.push([x, y]);
        d3.select(this).attr("x", x).attr("y", y - 4);
      });

      const pair = a && b ? { source: a, target: b, d: A.pair(model.matrix, a, b) } : null;
      pairLayer.selectAll("path").data(pair ? [pair] : []).join("path").attr("class", "lab-pair-link")
        .attr("d", (edge) => { const { s, t } = curve(edge); return "M" + s + "L" + t; });
      pairBadge.attr("display", pair ? null : "none").attr("tabindex", pair ? 0 : -1);
      if (pair) {
        const { s, t } = curve(pair);
        const parts = contributions(model, fam.get(a).i * A.F + fam.get(b).i);
        const largest = d3.greatest(parts, ({ value }) => value);
        const label = pair.d.toFixed(3) + " · " + (largest.value ? largest.name + "主导" : "各维贡献为零");
        pairBadge.attr("transform", "translate(" + s.map((v, i) => (v + t[i]) / 2) + ")").attr("aria-label", label);
        pairText.text(label);
      }

      const aNear = new Set(blue.map(({ f }) => f.id)), bNear = new Set(amber.map(({ f }) => f.id));
      if (a && a !== primary) nearest(a).forEach(({ f }) => aNear.add(f.id));
      const emphasized = new Set([...aNear, ...bNear, primary, secondary, a, b]);
      nodes.selectAll(".lab-family")
        .attr("tabindex", ({ f }) => eligible.has(f.id) ? 0 : -1)
        .attr("aria-disabled", ({ f }) => eligible.has(f.id) ? null : "true")
        .attr("aria-pressed", ({ f }) => f.id === a || f.id === b)
        .classed("is-filtered", ({ f }) => !eligible.has(f.id))
        .classed("is-unrelated", ({ f }) => Boolean(primary || secondary) && !emphasized.has(f.id) && f.id !== a)
        .classed("is-anchor-a", ({ f }) => f.id === primary || f.id === a)
        .classed("is-anchor-b", ({ f }) => f.id === b)
        .classed("is-neighbor-a", ({ f }) => aNear.has(f.id))
        .classed("is-neighbor-b", ({ f }) => bNear.has(f.id))
        .classed("is-under-pointer", ({ f }) => f.id === hovered)
        .select(".lab-family-anchor").attr("r", ({ f }) =>
          (f.id === primary || f.id === secondary ? 4.1 : aNear.has(f.id) || bNear.has(f.id) ? 3.05 : 2.2) * (geometry.small ? .78 : 1));
      return emphasized;
    }

    function topIndustries(f) {
      return Object.entries(profiles[f.id].industries)
        .sort(([id, count], [other, n]) => n - count || d3.ascending(id, other)).slice(0, 3)
        .map(([id, n]) => [id, fmt.pct(n / f.n, 1)]);
    }

    function topCities(f) {
      return D.core.map((id, i) => [id, f.lq[i]]).filter(([, value]) => value != null)
        .sort((x, y) => d3.descending(x[1], y[1]) || d3.ascending(x[0], y[0])).slice(0, 3)
        .map(([id, v]) => [id, v.toFixed(2)]);
    }

    function drawAssociations(primary, isComparison) {
      const family = fam.get(primary);
      annotation.classed("is-b", isComparison);
      const rows = family ? [
        { id: "industries", name: "来源行业", values: topIndustries(family), angle: [-142, -24] },
        { id: "cities", name: "偏好城市", values: topCities(family), angle: [22, 143] },
      ] : [];
      const r = geometry.radius - (geometry.small ? 27 : 44);
      const groups = annotation.selectAll("g").data(rows, (d) => d.id).join((enter) => {
        const group = enter.append("g");
        group.append("path").attr("class", "lab-association-arc");
        group.append("path").attr("fill", "none").attr("id", (d) => "lab-assoc-" + d.id);
        group.append("text").append("textPath").attr("href", (d) => "#lab-assoc-" + d.id)
          .attr("startOffset", "50%").attr("text-anchor", "middle");
        return group;
      });
      const angles = ({ angle }) => angle.map((v) => v * Math.PI / 180);
      groups.select(".lab-association-arc").attr("d", (d) => arc(r, ...angles(d)));
      groups.select("path[id]").attr("d", (d) => arc(r + (d.id === "cities" ? 10 : 5), ...angles(d), d.id === "cities"));
      groups.selectAll("title").data((d) => [d]).join("title").text((d) => d.name + " · " +
        d.values.map(([id, value]) => (d.id === "cities" ? JV.names.city(id) : JV.names.industry(id)) + " " + value).join("；"));
      groups.select("textPath").text((d) => d.name + " · " + d.values.map(([id, value]) =>
        geometry.small ? id : id + " " + value).join("　"));
    }


    function draw(data, matched, focus) {
      model = data;
      neighbors = data.neighbors;
      eligible = matched;
      ({ a, b } = focus);
      const resized = rebuildGeometry();
      if (!geometry) return;
      const skin = document.documentElement.dataset.skin;
      if (resized || skin !== lastSkin) {
        const palette = JV.palette();
        const salaryColor = d3.scaleSequential(d3.piecewise(d3.interpolateRgb,
          skin === "obsidian" ? ["#64748B", palette.a, palette.b] : ["#52647F", palette.a, palette.b]))
          .domain(d3.extent(fams, salary));
        nodes.selectAll(".lab-family").style("--spike-salary-ink", ({ f }) => salaryColor(salary(f)));
        lastSkin = skin;
      }
      const probe = eligible.has(focus.preview) ? focus.preview : null;
      const primary = [probe, a].find((id) => eligible.has(id) && id !== b);
      const secondary = eligible.has(b) ? b : null;
      const animate = Boolean(lastModel && lastModel !== model && !resized && !reduceMotion.matches);
      const emphasized = drawSpotlight(primary, secondary, animate);
      drawBase(model.edges, primary, secondary, emphasized, animate);
      const reference = probe || primary || secondary;
      drawAssociations(reference, Boolean(secondary && reference === secondary));
      lastModel = model;
    }

    return {
      draw,
      clearPreview() { hovered = null; focused = null; },
      destroy() { baseLayer.selectAll("path").interrupt("base"); brightLayer.selectAll("path").interrupt("bright"); },
    };
  }

  function distanceModel(weights) {
    const matrix = A.combine(weights).M;
    const neighbors = new Map(fams.map((f) => [f.id, A.neighbors(f.id, weights)]));
    const edges = new Map();
    for (const [source, peers] of neighbors) {
      for (const { f, d } of peers.slice(0, 3)) {
        const [a, b] = [source, f.id].sort(d3.ascending);
        const key = a + ":" + b;
        if (!edges.has(key)) edges.set(key, { key, source: a, target: b, d });
      }
    }
    return { weights, matrix, neighbors, edges: [...edges.values()] };
  }

  function filters(host, onChange) {
    const status = h("output", { "aria-live": "polite" });
    const reset = h("button", { type: "button", hidden: true }, "清除刷选");
    const thresholds = { salary: null, bachelor: null };
    const salaryHost = h(".lab-distribution");
    const bachelorHost = h(".lab-distribution");
    host.append(h(".lab-brush-status", null, status, reset), salaryHost, bachelorHost);
    const salaryView = brushChart(salaryHost, thresholds, onChange, "salary", "月薪分布", [3, 40], [3, 10, 20, 40],
      (v) => +v.toFixed(1) + "K", 1.05);
    const bachelorView = brushChart(bachelorHost, thresholds, onChange, "bachelor", "本科占比分布", [0, 1], [0, .25, .5, .75, 1],
      (v) => fmt.pct(v, 0), .058);
    function clear() { salaryView.clear(); bachelorView.clear(); }
    reset.addEventListener("click", clear);
    return {
      clear,
      includes(salary, bachelor) {
        return [["salary", salary], ["bachelor", bachelor]].every(([key, value]) => {
          const range = thresholds[key];
          return !range || (value >= range[0] - 1e-9 && value <= range[1] + 1e-9);
        });
      },
      report(text) { status.value = text; },
      render() {
        const matched = new Set(fams.filter((f) => matches(f, "salary", thresholds) && matches(f, "bachelor", thresholds)).map((f) => f.id));
        status.value = "匹配 " + matched.size + " / " + fams.length + " 族";
        reset.hidden = !thresholds.salary && !thresholds.bachelor;
        salaryView.render();
        bachelorView.render();
        return matched;
      },
    };
  }

  function weightDial(host, onChange, {
    title = "五维差异权重", dimensions = A.DIMS.map(({ name }) => name),
  } = {}) {
    const dial = d3.create("svg").attr("class", "weight-pentagon").attr("viewBox", "0 0 224 166").node();
    host.append(h("h2", null, title), dial, h("p", null, "拖动重心 · 双击中心复位"));
    return pentagon(dial, onChange, dimensions);
  }

  function brushChart(host, filters, onChange, key, title, domain, ticks, format, bandwidth) {
    const readout = h("output");
    host.append(h(".lab-dist-title", null, h("strong", null, title), readout));
    const chart = d3.select(host).append("svg").attr("viewBox", "0 0 220 44").attr("tabindex", 0)
      .attr("class", "lab-brush-host").attr("role", "group")
      .attr("aria-label", title + "，拖拽选择区间。方向键移动区间，Shift 加方向键扩展或收缩区间，Esc 清除。");
    const x = d3.scaleLinear(domain, [7, 209]);
    const ys = d3.range(65).map((i) => domain[0] + (domain[1] - domain[0]) * i / 64);
    const density = (source) => ys.map((x0) => [x0, d3.sum(source, (f) =>
      Math.exp(-.5 * ((metrics[key](f) - x0) / bandwidth) ** 2)) / fams.length]);
    const outline = density(fams);
    const y = d3.scaleLinear([0, d3.max(outline, (d) => d[1])], [30, 4]);
    const area = d3.area().curve(d3.curveMonotoneX).x(([v]) => x(v)).y0(y(0)).y1(([, v]) => y(v));
    const line = d3.line().curve(d3.curveMonotoneX).x(([v]) => x(v)).y(([, v]) => y(v));
    chart.append("path").attr("class", "lab-density-base").attr("d", area(outline));
    const region = chart.append("path").attr("class", "lab-density-current");
    const ridge = chart.append("path").attr("class", "lab-density-stroke");
    chart.append("g").attr("class", "lab-brush-axis").attr("transform", "translate(0,31)")
      .call(d3.axisBottom(x).tickValues(ticks).tickSize(3).tickSizeOuter(0).tickFormat(format));
    const layer = chart.append("g").attr("class", "lab-brush");
    const brush = d3.brushX().extent([[x(domain[0]), 0], [x(domain[1]), 30]])
      .on("brush end", (event) => {
        filters[key] = event.selection?.map((px) => x.invert(px)) || null;
        onChange();
      });
    layer.call(brush);
    chart.on("keydown", (event) => {
      if (event.key === "Escape") { event.stopPropagation(); layer.call(brush.move, null); return; }
      const direction = event.key === "ArrowLeft" ? -1 : event.key === "ArrowRight" ? 1 : 0;
      if (!direction) return;
      event.preventDefault();
      const delta = (domain[1] - domain[0]) * .05;
      const [lo, hi] = filters[key] || [domain[0] + 2 * delta, domain[1] - 2 * delta];
      const offset = Math.min(domain[1] - hi, Math.max(domain[0] - lo, delta * direction));
      const next = event.shiftKey ? [lo, Math.max(lo + delta, Math.min(domain[1], hi + delta * direction))] : [lo + offset, hi + offset];
      layer.call(brush.move, next.map((v) => x(v)));
    });
    const other = key === "salary" ? "bachelor" : "salary";
    return {
      render() {
        const series = density(fams.filter((f) => matches(f, other, filters)));
        region.attr("d", area(series));
        ridge.attr("d", line(series));
        const ends = filters[key] ?? domain;
        readout.value = ends.map(format).join("–");
      },
      clear() { layer.call(brush.move, null); },
    };
  }

  function pentagon(element, onChange, dimensions) {
    const pad = d3.select(element).append("g").attr("transform", "translate(112,85)");
    const r = 58;
    const angles = dimensions.map((_, i) => -Math.PI / 2 + TAU * i / dimensions.length);
    const vertices = angles.map((angle) => point(angle, r));
    const outline = (pts) => pts.map((p) => p.join(",")).join(" ");
    pad.selectAll(".lab-weight-track").data([.33, .66, 1]).join("polygon").attr("class", "lab-weight-track")
      .attr("points", (k) => outline(angles.map((angle) => point(angle, r * k))));
    pad.selectAll(".lab-spoke").data(vertices).join("line").attr("class", "lab-spoke")
      .attr("x2", ([x]) => x).attr("y2", ([, y]) => y);
    const model = pad.append("polygon").attr("class", "lab-weight-polygon");
    const knots = pad.selectAll(".lab-weight-vertex").data(angles).join("circle").attr("class", "lab-weight-vertex").attr("r", 2);
    const labels = pad.selectAll(".lab-weight-label").data(dimensions).join("g").attr("class", "lab-weight-label")
      .attr("transform", (_, i) => {
        if (i === 0) return "translate(0,-73)";
        const [x, y] = point(angles[i], 82);
        return "translate(" + (x + (i < 3 ? 5 : -5)) + "," + y + ")";
      }).attr("text-anchor", "middle");
    labels.append("text").attr("class", "lab-weight-text").text((name) => name);
    const values = labels.append("text").attr("class", "lab-weight-number").attr("y", 12);
    const control = pad.append("g").attr("role", "group").attr("tabindex", 0)
      .attr("aria-label", "五维权重重心。拖动或使用方向键。双击中心或按 Home 恢复均权。");
    control.append("polygon").attr("class", "lab-weight-hit").attr("points", outline(vertices));
    const puck = control.append("g").attr("class", "lab-weight-marker");
    puck.append("circle").attr("class", "lab-puck").attr("r", 5.2);
    puck.append("circle").attr("class", "lab-puck-center").attr("r", 1.65);
    let saved = null;

    function position(px, py) {
      if (px === 0 && py === 0) return [0, 0];
      if (d3.polygonContains(vertices, [px, py])) return [px, py];
      let lo = 0, hi = 1;
      for (let i = 0; i < 18; i++) {
        const middle = (lo + hi) / 2;
        if (d3.polygonContains(vertices, [px * middle, py * middle])) lo = middle;
        else hi = middle;
      }
      return [px * lo, py * lo];
    }

    let x = 0, y = 0, weights = equalWeights;
    function draw(next) {
      weights = next;
      saved = next.join(",");
      const positions = angles.map((angle, i) => point(angle, r * Math.min(1, weights[i] / 4)));
      model.attr("points", outline(positions));
      knots.attr("cx", (_, i) => positions[i][0]).attr("cy", (_, i) => positions[i][1]);
      puck.attr("transform", "translate(" + x.toFixed(2) + "," + y.toFixed(2) + ")");
      values.text((_, i) => weights[i].toFixed(2));
      control.attr("aria-label", "五维权重重心。" + dimensions.map((name, i) => name + " " + weights[i].toFixed(2)).join("，") +
        "。方向键移动，Home 恢复均权。");
    }

    function update(px, py, commit = true) {
      [x, y] = position(px, py);
      const influence = vertices.map(([vx, vy]) => 1 / (.24 + ((x - vx) ** 2 + (y - vy) ** 2) / r ** 2));
      const sum = d3.sum(influence);
      const next = influence.map((v) => +(v / sum * influence.length).toFixed(2));
      draw(next);
      onChange(next, commit);
    }

    function sync(next) {
      if (saved === next.join(",")) return;
      const sum = d3.sum(next);
      [x, y] = [0, 1].map((axis) => d3.sum(next, (w, i) => w / sum * vertices[i][axis]));
      draw(next);
    }

    control.call(d3.drag().container(pad.node())
      .subject((event) => ({ x: event.x, y: event.y }))
      .on("start drag", (event) => update(event.x, event.y, false))
      .on("end", () => onChange(weights, true)))
      .on("dblclick", (event) => {
        event.preventDefault();
        update(0, 0);
      })
      .on("keydown", (event) => {
        if (event.key === "Home") { event.preventDefault(); update(0, 0); return; }
        const move = { ArrowLeft: [-5, 0], ArrowRight: [5, 0], ArrowUp: [0, -5], ArrowDown: [0, 5] }[event.key];
        if (!move) return;
        event.preventDefault();
        update(x + move[0], y + move[1]);
      });
    draw(equalWeights);
    return { sync };
  }


  JV.constellation = { createRing, distanceModel, contributions, contributionRows, filters, weightDial, equalKey, scope, salary, bachelor };
})();
