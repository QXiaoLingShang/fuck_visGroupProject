/* Chart-specific keys keep the legend adjacent to the marks it explains. */
(function () {
  "use strict";
  const { s, h, btn, ib, keep, set, F, a, b, soft, blue } = Studio;
  const paint = ["a", "blue", "lilac", "b", "red", "dim"];
  const types = [...new Set(F.map((f) => f.type))].sort((p, q) => p.localeCompare(q));
  const typeColor = (type) =>
    "var(--" + ["blue", "lilac", "coral", "ice", "rose", "olive"][types.indexOf(type)] + ")";
  const mode = () =>
    s.scene === "check" && s.test === "4" ? "sharing" :
    s.scene === "jobs" ? s.jview : s.scene === "city" ? s.cityView : s.scene === "pay" ? s.payView : s.scene;
  const key = (color, text, shape = "", category = "") => [color, text, shape, category];
  const pair = [key(a, "A"), key(b, "B")];
  const ramp = (from, to, scale = "diverge") => key("", from + "　" + to, scale);
  function keys(view) {
    const kinds = () =>
      s.scene === "industry" ? JV.D.industry_types.map(({type},i)=>key(Studio.cityColors[i],type,"",type)) :
      s.scene === "city" && s.cityPanel === "profile"
        ? ["较高薪型", "中薪型", "特色行业型", "低薪型"].map((t, i) => key(Studio.cityColors[i], t, "", t))
        : Array.from(document.querySelectorAll(".inspector [data-kind]"), (el) =>
            key(el.querySelector(".dot").style.background, el.dataset.kind, "", el.dataset.kind),
          );
    switch (view) {
      case "blocks": return [key(a,"S1"),key("var(--blue)","S2"),key(b,"S3"),ramp("低","高 · 编码重合率","teal")];
      case "atlas":
        if (s.flow !== "" && JOBVIS_OVERVIEW[s.scope].nodes[+s.flow]?.stage === "salary")
          return s.atlasMetric === "delta"
            ? [key(a, "高于该组全体占比"), key(b, "低于该组全体占比"), key("", "按列 · 百分点", "note")]
            : [key("", "按列读取 · 每个薪资档内的分组占比", "note")];
        return s.atlasMetric === "delta"
          ? [key(a, "高于全体"), key(b, "低于全体"), key("", "单位为百分点", "note")]
          : [
              key("var(--blue)", "低于 6"),
              key("var(--lilac)", "6–10"),
              key(a, "10–18"),
              key(b, "高于 18"),
              key("", "组内占比 · 表头为全体占比", "note"),
            ];
      case "lens":
        return [
          key(blue, "其他组", "stroke"),
          key("var(--ink)", "中位数"),
          ...(s.range ? [key("var(--dim)", "筛选前", "stroke")] : []),
          key("", "各行按峰值缩放 · 对数轴", "note"),
        ];
      case "ring":
        return types.map((t) =>
          key(typeColor(t), t.replace("跨行业·", "跨·").replace("行业专属·", "专·").replace("型", ""), "", t),
        );
      case "titles":
        return [
          ...pair,
          key(blue, "其他职位族"),
          key("var(--ink)", "当前职位", "outline"),
          key("", "圆面积随记录数增加", "note"),
        ];
      case "matrix":
        return [
          ramp("差异小", "差异大", "distance"),
          key(a, "A 行 × B 列", "outline"),
          key(b, "B 行 × A 列", "outline"),
        ];
      case "cohire":
        return [
          key(a, "高于区间"),
          key("var(--red)", "低于区间"),
          key(soft, "区间内"),
          key(blue, "组合密度", "stroke"),
          key("", "圆越大，共招企业越多", "note"),
        ];
      case "pattern":
        if (s.deviation === "1")
          return [key(a, "高于全体", "bar"), key(b, "低于全体", "bar"), key(soft, "虚线为全体占比", "stroke")];
        return JV.D.pay.patterns.map((t, i) => key("var(--" + paint[i] + ")", t, "bar", t));
      case "model":
      case "ranks":
        return [
          key(blue, "正溢价"),
          key("var(--red)", "负溢价"),
          key(soft, "95% 置信区间", "stroke"),
        ];
      case "grid":
        return [
          s.heat === "gap" ? ramp("B 多", "A 多") : ramp("低薪", "高薪", "teal"),
          key("var(--wash)", "无值", "bar"),
          key("var(--ink)", "已选", "outline"),
        ];
      case "core":
        return [ramp("较低", "较高"), key("var(--ink)", "已选城市对", "outline")];
      case "lq":
        return [
          ramp("低于 1", "高于 1"),
          key("", "少 / * 小样本　空 低覆盖无记录　缺 未采集　疑 疑似漏采", "note"),
          key("var(--ink)", "已选", "outline"),
        ];
      case "nation":
      case "both":
      case "industry":
        return [
          ...kinds(),
          ...(s.scene === "city" && s.area !== "noncore" ? [key("var(--ink)", "核心城市", "diamond")] : []),
          ...((s.scene === "industry" ? s.thin !== "0" : s.smallCity !== "0")
            ? [key(soft, "未分型", "outline", "样本不足")]
            : []),
        ].filter(
          (d) =>
            (s.scene === "industry" ? s.thin : s.smallCity) !== "only" || d[3] === "样本不足" || d[1] === "核心城市",
        );
      case "sharing":
        return [key("", "亮色为共同份额，淡色为其余份额","note")];
      case "check":
        if (s.test === "5") return [key(a,"选中"),key(blue,"可比编码"),key(soft,"内外报价差相等","stroke")];
        if (s.test === "3") return [key(a,"选中"),key(b,"同主族"),key(blue,"其他编码"),
          key(soft,"匹配不足 30 家","outline"),key(soft,"行业数中位数","stroke")];
        if (s.test === "1") return [key(blue, "其他职位族", "stroke"), key("", "线越高，排名越靠前", "note")];
        return [key(blue, "其他职位族"), ...(s.test === "0" ? [key(soft, "前沿", "outline")] : [])];
      case "overview":
        return [key("", "流带颜色取自左端节点，宽度表示记录数", "note"), key(a, "选中路径", "stroke")];
      case "data":
        return [
          key(blue, "其他职位族", "bar"),
          key("var(--grid)", "未划分", "bar"),
          key("", "宽度表示连续记录占比", "note"),
        ];
      case "quotes":
        return [key(blue, "整千"), key("var(--lilac)", "尾数 500"), key(b, "其他中点"), key(a, "已选中点")];
      default:
        return pair;
    }
  }
  let pinned;
  function legend(view, graph) {
    const box = h(".encoding", { "aria-label": "图例" });
    if(view==="profile"||view==="crystal"){
      box.classList.add("salary-key");
      const M=Studio.monthly,crystal=view==="crystal";
      box.append(h(".salary-bands",null,M.bands.map((label,i)=>{
        const on=crystal?Studio.crystalBands().has(i):M.band()===i;
        const preview=active=>graph.querySelectorAll('[data-layer="'+i+'"]').forEach(el=>el.classList.toggle("preview",active));
        return btn(label,()=>crystal?Studio.toggleCrystalBand(i):keep({band:String(i)}),"",{
          onpointerenter:()=>preview(true),onpointerleave:()=>preview(false),onfocus:()=>preview(true),onblur:()=>preview(false),
          "data-salary":i,"aria-pressed":String(on),title:M.range(i)+(crystal&&on?" · 再点取消":""),
          style:"--band:"+M.colors[i]+";color:"+([5,6,7].includes(i)?"#122536":"#fff")});
      })));
      if(!crystal)box.append(Studio.profileLegend());
      box.refresh=()=>{};
      return box;
    }
    const items = keys(view);
    const scope = [s.scene, view, ...items.map(row=>row[3])].join("|");
    if (pinned?.scope !== scope) pinned = { scope, category:"" };
    let locked = pinned.category;
    function isolate(type) {
      for (const node of graph.querySelectorAll("[data-type]"))
        node.classList.toggle("muted-mark", !!type && node.dataset.type !== type);
      for (const el of box.querySelectorAll("button[data-type]"))
        el.setAttribute("aria-pressed", String(type === el.dataset.type));
    }
    for (const [color, title, shape, category] of items) {
      const label =
        shape === "note"
          ? [title]
          : [h("i.key-mark" + (shape ? "." + shape : ""), { style: "--swatch:" + color }), title];
      if (category)
        box.append(
          btn(
            label,
            () => {
              locked = locked === category ? "" : category;
              pinned.category = locked;
              box.dataset.locked = locked;
              isolate(locked);
            },
            "key",
            {
              "data-type": category,
              "aria-pressed": "false",
              title: category + " · 点击突出，再次点击还原",
              onpointerenter: () => isolate(category),
              onpointerleave: () => isolate(locked),
              onfocus: () => isolate(category),
              onblur: () => isolate(locked),
            },
          ),
        );
      else box.append(h(shape === "note" ? "span.key.note" : "span.key", null, label));
      if (view === "pattern" && category) {
        const mark = box.lastElementChild;
        box.append(h("span.key-help", null, mark, Studio.question(title)));
      }
    }
    box.dataset.locked = locked;
    box.refresh = () => isolate(locked);
    return box;
  }
  const paginated = () => ["lens", "pattern", "model", "ranks", "sharing"].includes(mode());
  function rowCount(base) {
    return Math.max(5, Math.min(40, Math.round(base * Math.pow(1.24, +s.rows))));
  }
  function rowTools() {
    const change = (delta) => set({ rows: String(+s.rows + delta) });
    return h(
      ".zoom-controls",
      null,
      ib("minus", "减少每页行数", () => change(-1), { disabled: +s.rows <= -2 }),
      btn("行数", () => set({ rows: "0" }), "zoom-level", { title: "恢复默认行距" }),
      ib("plus", "增加每页行数", () => change(1), { disabled: +s.rows >= 2 }),
    );
  }
  let last, titleZoom;
  const current = () => last?.t || d3.zoomIdentity;
  function rescale(x, y) {
    last.bounds = [
      [x.range()[0], y.range()[1]],
      [x.range()[1], y.range()[0]],
    ];
    const t = current();
    if (t.k !== 1) {
      x.domain(t.rescaleX(x).domain());
      y.domain(t.rescaleY(y).domain());
    }
    return Math.pow(t.k, 0.33);
  }
  function zoomTools(graph, ctx) {
    const minus = ib("minus", "缩小", () => ctx.step(1 / 1.45));
    const plus = ib("plus", "放大", () => ctx.step(1.45));
    const level = btn("100%", () => ctx.reset(), "zoom-level", { title: "恢复全图（0）", "aria-label": "恢复全图" });
    ctx.update = () => {
      const { k } = ctx.t;
      level.textContent = Math.round(k * 100) + "%";
      minus.disabled = k <= 1;
      plus.disabled = k >= ctx.max;
      graph.classList.toggle("magnified", k > 1);
    };
    ctx.update();
    return h(
      ".zoom-controls",
      null,
      minus,
      level,
      plus,
      ib("frame", "框选放大（Z） · 放大后拖动平移，Esc 取消", () => {}, { "aria-pressed": "false" }),
    );
  }
  function prepare(graph, customGuide, extra) {
    if (customGuide) {
      pinned = null;
      if (customGuide.classList.contains("tj-guide") && last?.view==="titles") titleZoom=last;
      last = null;
      graph.classList.add("detail-plot");
      return customGuide;
    }
    const view = mode(),
      guide = legend(view, graph);
    const key = [
      s.scene,
      view,
      s.density,
      innerWidth,
      innerHeight,
      view === "crystal" ? s.crystalLevel : "",
      view === "matrix" ? s.w + (s.matrixOrder === "a" ? s.fam : s.matrixOrder === "b" ? s.fam2 : "") : "",
      view === "nation"
        ? s.cityPay + s.smallCity + s.area
        : view === "titles"
          ? s.titlePay
          : "",
      view === "industry" ? s.slice + s.thin : view === "check" ? s.test + s.spec + s.gate + s.refs + s.sampleFirms + s.offerMin + s.offerSeg : "",
      view === "quotes" ? s.quoteMax : view === "overview" ? s.scope + s.flowRoute : "",
      view === "lq" ? s.cseg : view === "matrix" ? s.matrixOrder : "",
    ].join("|");
    if (titleZoom?.key === key) last=titleZoom;
    titleZoom=null;
    last = last?.key === key ? last : { key, view, t: d3.zoomIdentity, max: view === "data" ? 20 : 10 };
    graph.dataset.view = view;
    if (extra) guide.append(extra);
    const bar = h(".chart-guide", null, guide, paginated() ? rowTools() : zoomTools(graph, last));
    return bar;
  }
  function freezeGrid(svg, t, w, H) {
    const grid = svg.node().matrixLayout;
    if (!grid) return;
    const { left, top, dx, dy, rows, cols, value } = grid;
    svg.selectAll(".frozen").remove();
    svg.selectAll("[data-col],[data-row],.matrix-name,[data-band]").style("visibility", t.k === 1 ? null : "hidden");
    svg.selectAll(".cell-text").style("visibility", t.k === 1 ? null : "hidden");
    if (t.k === 1) return;
    const axis = svg
      .append("g")
      .attr("class", "frozen")
      .attr("transform", "scale(" + 1 / t.k + ") translate(" + -t.x + "," + -t.y + ")");
    const fs = Math.min(15, Math.max(10, t.k * dy * 0.72));
    const vertical = dx * t.k < 42,
      ox = value ? 40 : s.scene === "city" ? 98 : Math.min(92, left + 15),
      oy = vertical ? 53 : 29;
    const posX = (i) => t.applyX(left + dx * (i + 0.5)),
      posY = (i) => t.applyY(top + dy * (i + 0.5));
    const tone = (id) => (id === s.fam ? a : id === s.fam2 ? b : soft);
    const clip = (left, right, min, max) => [Math.max(left, min), Math.min(right, max)];
    const visibleCols = cols.map((_, j) => clip(posX(j) - (dx * t.k) / 2, posX(j) + (dx * t.k) / 2, ox, w));
    const visibleRows = rows.map((_, i) => clip(posY(i) - (dy * t.k) / 2, posY(i) + (dy * t.k) / 2, oy, H));
    visibleRows.forEach(([lo, hi], i) => {
      if (hi - lo < 14) return;
      const cy = (lo + hi) / 2;
      visibleCols.forEach(([start, end], j) => {
        if (end - start < 38) return;
        const cx = (start + end) / 2;
        if (value) {
          if (i === j || end - start < 43) return;
          const [v, color] = value(i, j);
          Studio.txt(
            axis,
            cx,
            cy,
            Studio.num(v, 2),
            d3.lab(color).l > 57 ? "#09111f" : "#fff",
            "middle",
            Math.min(15, (end - start) / 4),
          );
          return;
        }
        const cell = grid.data(i, j);
        if (!cell.text) return;
        const color = cell.value == null ? soft : d3.lab(cell.color).l > 62 ? "#071522" : "#fff";
        const lines =
          hi - lo >= 81 && end - start >= 154
            ? cell.detail.filter(([label]) => !["月薪中位", "相似度", "区位熵", "相差"].includes(label))
            : [];
        const size = Math.min(20, (end - start - 8) / (cell.text.length * 0.59), (hi - lo) * 0.6);
        const y = cy - lines.length * 10;
        Studio.txt(axis, cx, y, cell.text, color, "middle", size, 650);
        lines.forEach(([k, v], idx) =>
          Studio.txt(
            axis,
            cx,
            y + 24 + idx * 18,
            k + " " + v,
            color,
            "middle",
            Math.min(
              13,
              (end - start - 12) /
                Math.max(
                  12,
                  Array.from(k + " " + v).reduce((p, c) => p + (c.charCodeAt(0) > 255 ? 1 : 0.59), 0),
                ),
            ),
          ),
        );
      });
    });
    axis.append("rect").attr("width", ox).attr("height", H).attr("fill", "var(--side)");
    axis.append("rect").attr("width", w).attr("height", oy).attr("fill", "var(--side)");
    visibleRows.forEach(([lo, hi], i) => {
      if (hi - lo >= fs)
        Studio.txt(
          axis,
          ox - 6,
          (lo + hi) / 2,
          s.scene === "city" ? JV.core.get(rows[i]).group.replace("型", "") + " " + rows[i] : rows[i],
          tone(rows[i]),
          "end",
          s.scene === "city" ? Math.min(12, fs) : fs,
        );
    });
    visibleCols.forEach(([lo, hi], i) => {
      if (hi - lo < (vertical ? 10 : 27)) return;
      const c = cols[i],
        x = (lo + hi) / 2;
      const label = Studio.txt(
        axis,
        x,
        oy / 2,
        c,
        tone(c),
        "middle",
        Math.min(fs, vertical ? 12 : (hi - lo) / (c.length * 0.68 + 0.6)),
      );
      if (vertical) label.attr("transform", "rotate(-90 " + x + " " + oy / 2 + ")");
    });
  }
  function frameZoom(graph, ctx, surface, zoom, extent) {
    const [[l, t], [r, bottom]] = extent;
    const overlay = h(".zoom-overlay", { hidden: true }),
      box = h(".zoom-region");
    overlay.append(box);
    graph.append(overlay);
    let origin;
    const trigger = graph.guide.querySelector("button:has(.frame)");
    ctx.frame = () => trigger.click();
    const limit = (v, min, max) => Math.min(max, Math.max(min, v));
    const point = (e) => {
      const [x, y] = d3.pointer(e, graph);
      return [limit(x, l, r), limit(y, t, bottom)];
    };
    const done = () => {
      overlay.hidden = true;
      box.hidden = true;
      origin = null;
      trigger.setAttribute("aria-pressed", "false");
    };
    trigger.onclick = () => {
      if (!overlay.hidden) return done();
      overlay.hidden = false;
      box.hidden = true;
      trigger.setAttribute("aria-pressed", "true");
      JV.tip.hide();
    };
    overlay.onpointerdown = (e) => {
      if (e.button !== 0) return;
      origin = point(e);
      overlay.setPointerCapture(e.pointerId);
      e.stopPropagation();
    };
    overlay.onpointermove = (e) => {
      if (!origin) return;
      const [x, y] = point(e);
      box.hidden = false;
      Object.assign(box.style, {
        left: Math.min(x, origin[0]) + "px",
        top: Math.min(y, origin[1]) + "px",
        width: Math.abs(x - origin[0]) + "px",
        height: Math.abs(y - origin[1]) + "px",
      });
    };
    overlay.onpointerup = (e) => {
      if (!origin) return;
      const [x, y] = point(e),
        dx = Math.abs(x - origin[0]),
        dy = Math.abs(y - origin[1]);
      const center = ctx.t.invert([(x + origin[0]) / 2, (y + origin[1]) / 2]);
      done();
      if ((["data", "quotes"].includes(ctx.view) ? dx : ctx.view === "check" && s.test === "1" ? dy : Math.max(dx, dy)) < 6) return;
      const k = Math.min(
        ctx.max,
        ctx.t.k *
          (["data", "quotes"].includes(ctx.view)
            ? (r - l) / dx
            : ctx.view === "check" && s.test === "1"
              ? (bottom - t) / dy
              : Math.min((r - l) / dx, (bottom - t) / dy)),
      );
      const dest = d3.zoomIdentity
        .translate((l + r) / 2, (t + bottom) / 2)
        .scale(k)
        .translate(-center[0], -center[1]);
      surface.call(zoom.transform, zoom.constrain()(dest, extent, extent));
    };
    overlay.onpointercancel = done;
    ctx.cancel = done;
  }
  function setup(graph, draw) {
    const encoding = graph.guide.querySelector(".encoding");
    if (encoding?.dataset.locked) encoding.refresh();
    if (paginated() || !last) return;
    const ctx = last,
      svg = d3.select(graph).select("svg"),
      w = graph.clientWidth,
      H = graph.clientHeight;
    const surface = d3.select(graph),
      guide = graph.guide.querySelector(".encoding");
    const semantic = ["industry", "nation", "both", "titles", "cohire", "data", "quotes", "check"].includes(
      ctx.view,
    );
    const extent = ctx.bounds || [[0, 0],[w, H]];
    const brush = ["cohire", "industry", "nation", "both", "titles"].includes(ctx.view);
    let pending;
    function apply() {
      if (!graph.isConnected) return;
      const t = ctx.t;
      if (semantic) {
        svg.selectAll("*").remove();
        draw(svg, w, H);
        guide.refresh();
      } else {
        svg.attr("viewBox", [-t.x / t.k, -t.y / t.k, w / t.k, H / t.k]).style("overflow", t.k === 1 ? "" : "hidden");
        freezeGrid(svg, t, w, H);
      }
    }
    const zoom = d3
      .zoom()
      .extent(extent)
      .translateExtent(extent)
      .scaleExtent([1, ctx.max])
      .clickDistance(4)
      .filter((e) => {
        if (e.target.closest(".zoom-overlay")) return false;
        if (e.type === "wheel") return !e.buttons && !e.ctrlKey && (innerWidth > 980 || e.shiftKey);
        if (e.type === "dblclick") return !e.target.closest(".clickable");
        return (
          e.button === 1 ||
          (!e.button &&
            (graph.classList.contains("space-pan") ||
              (ctx.t.k > 1 && !(brush && (e.shiftKey || e.ctrlKey || e.metaKey || e.altKey))) ||
              e.touches?.length > 1))
        );
      })
      .on("zoom", (e) => {
        JV.tip.hide();
        ctx.t = e.transform;
        ctx.update();
        cancelAnimationFrame(pending);
        pending = requestAnimationFrame(apply);
      });
    surface.property("__zoom", ctx.t).call(zoom).on("dblclick.zoom", null);
    frameZoom(graph, ctx, surface, zoom, extent);
    surface.on(
      "mousedown.middle",
      (e) => {
        if (e.button === 1) e.preventDefault();
      },
      { capture: true },
    );
    ctx.move = (dx, dy) => surface.call(zoom.translateBy, dx / ctx.t.k, dy / ctx.t.k);
    ctx.step = (factor) => surface.call(zoom.scaleBy, factor);
    ctx.reset = () => {
      ctx.cancel();
      surface.call(zoom.transform, d3.zoomIdentity);
    };
    surface.on("dblclick.fit", (e) => {
      if (!e.target.closest(".clickable")) ctx.reset();
    });
    if (!semantic && ctx.t.k !== 1) apply();
    if (semantic) svg.style("overflow", "hidden");
  }
  function shortcuts(e) {
    const graph = document.querySelector(".plot");
    if (e.key === " " && e.type === "keyup") {
      graph?.classList.remove("space-pan");
      return;
    }
    if (
      e.type !== "keydown" ||
      e.defaultPrevented ||
      e.isComposing ||
      e.ctrlKey ||
      e.altKey ||
      e.metaKey ||
      document.querySelector("dialog[open]") ||
      e.target.closest("input,select,textarea,[contenteditable]")
    )
      return;
    const key = e.key.toLowerCase();
    if(s.scene==="pay"&&s.payView==="profile"&&!graph?.querySelector(".zoom-overlay:not([hidden])")&&Studio.profileKey(e))return;
    if (key === "escape") {
      if (s.selection && !graph?.querySelector(".selecting,.zoom-overlay:not([hidden])")) keep({ selection: "" });
      else if (graph?.querySelector(".selecting,.zoom-overlay:not([hidden])")) last?.cancel?.();
      else if (Studio.solo() && s.slot==="b") keep({slot:"a"});
      else last?.cancel?.();
    }
    if (["a", "b"].includes(key) && document.querySelector(".assign")) {
      e.preventDefault();
      if (s.slot !== key) keep({ slot: key });
      return;
    }
    if (paginated() || !last?.step) return;
    if (
      key === " " &&
      last.t.k > 1 &&
      (!e.target.closest("button,[role=button]") || e.target.closest(".zoom-controls"))
    ) {
      e.preventDefault();
      graph.classList.add("space-pan");
    }
    if (key === "z" && !e.repeat) {
      e.preventDefault();
      last.frame();
    }
    const dir = { arrowleft: [1, 0], arrowup: [0, 1], arrowright: [-1, 0], arrowdown: [0, -1] }[key];
    if (dir && last.t.k > 1) {
      e.preventDefault();
      last.move(...dir.map((d) => d * (e.shiftKey ? 150 : 50)));
    }
    if (key === "0" || key === "home") {
      e.preventDefault();
      last.reset();
    }
    if (["+", "=", "-"].includes(key)) {
      e.preventDefault();
      last.step(key === "-" ? 1 / 1.45 : 1.45);
    }
  }
  document.addEventListener("keydown", shortcuts);
  document.addEventListener("keyup", shortcuts);
  window.addEventListener("blur", () => document.querySelector(".plot")?.classList.remove("space-pan"));
  Object.assign(Studio, { prepare, setup, rescale, current, typeColor, rowCount });
})();
