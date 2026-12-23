/* 门槛基因条码：条长为累计占比，深色外段为本级占比。 */
(function () {
  "use strict";
  const { h, fmt, tip, EDU, EXP } = JV;
  const G = (JV.glyph = {});
  const NS = "http://www.w3.org/2000/svg";
  const A = "var(--focus-a)";
  const B = "var(--focus-b)";
  const REF = "var(--text-primary)";
  const BASE = "var(--border-strong)";
  const LEVELS = d3.range(6, 0, -1);
  const WINGS = [
    { key: "edu", direction: -1, labels: EDU, name: "学历" },
    { key: "exp", direction: 1, labels: EXP, name: "经验" },
  ];
  const SIZES = {
    xs: { width: 16, height: 18, top: 0, bar: 1.5, gap: 0.8, base: 2, axisGap: 1 },
    m: { width: 36, height: 42, top: 8, bar: 3.5, gap: 1.6, base: 2, axisGap: 2 },
  };
  const BASE_GAP = 3;
  const BAR_HEIGHT = 18;
  const TOP_INDUSTRY_SHARE = 0.3;

  const salaries = JV.fams.map((family) => window.JOBVIS_JOBS_PROFILE.families[family.id].sal[1]);
  const [minSalary, maxSalary] = d3.extent(salaries);
  let colorScale, colorPalette;
  function salaryColor(value) {
    const palette = JV.palette();
    if (palette !== colorPalette) {
      colorPalette = palette;
      colorScale = d3.scaleSequentialLog(d3.piecewise(d3.interpolateRgb, palette.salary))
        .domain([minSalary, maxSalary]).clamp(true);
    }
    return colorScale(value);
  }
  salaryColor.domain = () => [minSalary, maxSalary];
  G.salaryColor = salaryColor;
  Object.defineProperty(G, "salaryStops", { get: () => JV.palette().salary });

  function makeSvg(width, height, className) {
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("width", width);
    svg.setAttribute("height", height);
    svg.setAttribute("viewBox", "0 0 " + width + " " + height);
    svg.setAttribute("class", className);
    svg.setAttribute("aria-hidden", "true");
    return d3.select(svg);
  }

  G.cum = function (distribution) {
    const cumulative = [distribution[0]];
    let sum = 0;
    for (const level of LEVELS) {
      sum += distribution[level];
      cumulative[level] = Math.min(1, sum);
    }
    return cumulative;
  };

  G.radial = function (tower, centerRadius) {
    const star = d3.create("svg:g").attr("class", "requirement-star").attr("aria-hidden", "true");
    star.append("circle").attr("class", "requirement-star-disc").attr("r", 9);
    const spikes = WINGS.flatMap(({ key, direction }) => G.cum(tower[key])
      .map((share, level) => ({ key, level, share, angle: direction * (12 + 26 * level) })));
    const rays = star.selectAll("g").data(spikes).join("g")
      .attr("class", ({ key, level }) => "requirement-rays " + key + (level ? "" : " unrestricted"))
      .attr("transform", ({ angle }) => "rotate(" + angle + ")");
    rays.append("line").attr("class", "requirement-ray-track").attr("y1", -9).attr("y2", -19);
    rays.append("line").attr("class", "requirement-ray").attr("y1", -9).attr("y2", ({ share }) => -(9 + 10 * share));
    star.append("circle").attr("class", "requirement-star-center").attr("r", centerRadius);
    return star.node();
  };

  function profile(distributions) {
    return {
      exact: distributions,
      cum: { edu: G.cum(distributions.edu), exp: G.cum(distributions.exp) },
    };
  }

  function fill(svg, from, to, y, height, color, opacity = 1) {
    if (from === to) return;
    svg.append("rect").attr("x", Math.min(from, to)).attr("y", y)
      .attr("width", Math.abs(to - from)).attr("height", height)
      .attr("fill", color).attr("fill-opacity", opacity);
  }

  function lane(svg, dimensions, level, profiles, color) {
    const { center, axisGap, wing, y, height } = dimensions;
    const base = level === 0;
    if (!base) {
      svg.append("line").attr("x1", center).attr("x2", center)
        .attr("y1", y).attr("y2", y + height).attr("stroke", "var(--border-strong)")
        .attr("stroke-width", 0.5).attr("vector-effect", "non-scaling-stroke");
    }
    for (const { key, direction } of WINGS) {
      const origin = center + direction * axisGap / 2;
      const end = (value) => origin + direction * wing * value;
      const current = profiles.a.cum[key];
      if (base) {
        fill(svg, origin, end(current[0]), y, height, BASE);
      } else {
        const higher = current[level + 1] ?? 0;
        fill(svg, origin, end(current[level]), y, height, color, 0.38);
        fill(svg, end(higher), end(current[level]), y, height, color);
      }

      if (profiles.b) {
        const comparison = end(profiles.b.cum[key][level]);
        if (comparison !== origin) {
          svg.append("rect").attr("class", "barcode-comparison")
            .attr("x", Math.min(origin, comparison)).attr("y", y + 1)
            .attr("width", Math.abs(comparison - origin)).attr("height", height - 2)
            .attr("fill", "none").attr("stroke", B).attr("stroke-width", 1.5)
            .attr("vector-effect", "non-scaling-stroke");
        }
      }
      if (profiles.ref) {
        const reference = end(profiles.ref.cum[key][level]);
        svg.append("line").attr("class", "barcode-reference")
          .attr("x1", reference).attr("x2", reference).attr("y1", y).attr("y2", y + height)
          .attr("stroke", REF).attr("stroke-width", 1).attr("vector-effect", "non-scaling-stroke");
      }
    }
  }

  G.isSpecialized = (family) => family.top_ind_share >= TOP_INDUSTRY_SHARE;

  /** xs / m 返回固定像素尺寸的 SVG。输入 family 使用导出的 tower、sal 与 top_ind_share。 */
  G.compact = function (family, size = "xs", salary = family.sal[1], ink) {
    const z = SIZES[size];
    const svg = makeSvg(z.width, z.height, "barcode barcode-" + size);
    const profiles = { a: profile(family.tower) };
    const geometry = { center: z.width / 2, axisGap: z.axisGap, wing: (z.width - z.axisGap) / 2 };
    const color = size === "m" ? ink || salaryColor(salary) : A;
    for (const [index, level] of LEVELS.entries()) {
      lane(svg, { ...geometry, y: z.top + index * (z.bar + z.gap), height: z.bar }, level, profiles, color);
    }
    const baseY = z.top + LEVELS.length * z.bar + (LEVELS.length - 1) * z.gap + BASE_GAP;
    lane(svg, { ...geometry, y: baseY, height: z.base }, 0, profiles, color);
    if (size === "m" && family.top_ind_share != null) {
      svg.append("circle").attr("class", "barcode-specialization").attr("cx", z.width / 2).attr("cy", 3.25)
        .attr("r", 2).attr("fill", G.isSpecialized(family) ? REF : "var(--bg-surface)")
        .attr("stroke", REF).attr("stroke-width", 1);
    }
    return svg.node();
  };

  const points = new Intl.NumberFormat("zh-CN", {
    minimumFractionDigits: 2, maximumFractionDigits: 2, signDisplay: "exceptZero",
  });

  function comparisonText(a, b) {
    return points.format((a - b) * 100) + " 个百分点";
  }

  function describe(level, profiles) {
    return WINGS.map(({ key, name, labels }) => {
      const a = profiles.a.cum[key][level];
      const b = profiles.b?.cum[key][level];
      const ref = profiles.ref?.cum[key][level];
      const value = (series) => {
        const exact = fmt.pct(series.exact[key][level]);
        return level ? fmt.pct(series.cum[key][level]) + " / " + exact : exact;
      };
      const rows = [[profiles.a.name, value(profiles.a)]];
      if (profiles.b) rows.push([profiles.b.name, value(profiles.b)]);
      if (profiles.ref) rows.push(["全体均值", value(profiles.ref)]);
      if (b != null) rows.push(profiles.cohort
        ? ["选区群组 − 全体", comparisonText(b, a)]
        : ["A − B", comparisonText(a, b)]);
      else if (ref != null) rows.push(["A − 全体均值", comparisonText(a, ref)]);
      return { label: name + " · " + labels[level], rows };
    });
  }

  /** 叠加态返回可独立挂载的节点。a/b 为职位族记录，ref 为同口径的全体门槛分布。 */
  G.overlay = function ({ a, b, ref, aName = "A " + a.id, cohort = false }) {
    const profiles = {
      a: { ...profile(a.tower), name: aName },
      b: b ? { ...profile(b.tower), name: cohort ? "选区群组" : "B " + b.id } : null,
      ref: ref ? profile(ref) : null,
      cohort,
    };
    const width = 200;
    const axisGap = 5;
    const geometry = { center: width / 2, axisGap, wing: (width - axisGap) / 2 - 1, y: 0, height: BAR_HEIGHT };
    const chart = h(".barcode-overlay", { role: "group", "aria-label": "门槛基因条码，左翼学历、右翼经验" },
      h(".barcode-axes", { "aria-hidden": "true" }, h("span", null, "学历"), h("span", null, "经验")));

    for (const level of [...LEVELS, 0]) {
      const groups = describe(level, profiles);
      const title = level ? "等级 " + level + " · 累计占比 / 本级占比" : "等级 0 · 不限占比";
      const label = [title, ...groups.map((group) => group.label + "，" + group.rows.map((row) => row.join(" ")).join("，"))].join("。");
      const svg = makeSvg(width, BAR_HEIGHT, "barcode-lane").attr("preserveAspectRatio", "none");
      lane(svg, geometry, level, profiles, cohort ? "var(--text-muted)" : A);
      const row = h(".barcode-row", { class: level === 0 ? "barcode-base" : null, tabindex: 0, role: "group", "aria-label": label },
        h("span.barcode-level", { "aria-hidden": "true" }, EDU[level]), svg.node(),
        h("span.barcode-level", { "aria-hidden": "true" }, EXP[level]));
      row.addEventListener("pointerenter", (event) => tip.show(event, title, groups));
      row.addEventListener("pointermove", (event) => tip.move(event));
      row.addEventListener("pointerleave", () => tip.hide());
      row.addEventListener("focus", () => {
        const bounds = row.getBoundingClientRect();
        tip.show({ clientX: bounds.x + bounds.width / 2, clientY: bounds.y + bounds.height / 2 }, title, groups);
      });
      row.addEventListener("blur", () => tip.hide());
      chart.append(row);
    }
    chart.style.setProperty("--barcode-base-gap", BASE_GAP + "px");
    return chart;
  };
})();
