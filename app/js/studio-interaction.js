/* Transient probes stay inside the plot. Only completed selections change the linked views. */
(function () {
  "use strict";
  const { h, s, set, keep, btn, grid, txt, pct, int, a, b, soft } = Studio;
  const second = (ev) => ev.shiftKey || s.slot === "b";
  // Keep the native menus (including long labels) inside the keys for the marks.
  function assign(fields,shapes) {
    const solo=Studio.solo(), pending=solo && s.slot==="b";
    const swap=fields.querySelector("button");
    const group=h(".assign.pair",{role:"group","aria-label":fields.getAttribute("aria-label")});
    fields.querySelectorAll("select").forEach((menu,i)=>{
      const k=i?"b":"a", letter=k.toUpperCase(), add=i && solo;
      const id=menu.value, title=menu.selectedOptions[0]?.textContent;
      const alias=title?.split(" · ")[1]?.split("·")[0];
      const hint=add ? (pending?"点图中对象加入比较，Esc 取消":"追加比较 · 也可 Shift 点图") :
        title+" · 点选图中对象更新 "+letter+(i && JV.singleKind()?"，再点图中 B 取消比较":"");
      const button=btn(add ? (pending?"点图选 B":"＋ 对比") :
        [h("strong",null,Array.isArray(shapes)?shapes[i]+" "+letter:letter),id,alias?h("span.pick-alias",null,alias):null],
        ()=>keep({slot:add&&pending?"a":k}),"slot."+k,{
          "aria-pressed":String(s.slot===k),
          "aria-label":add?(pending?"取消追加":"追加比较"):"点选更新 "+letter+" · "+id,
          "aria-keyshortcuts":letter,title:hint
        });
      if(i && !solo) group.append(swap);
      group.append(h(".pick-key."+k,null,button,
        h("label.pick-list",{title:title||"按名称选择 B"},Studio.icon("down"),menu)));
    });
    if (!solo && JV.singleKind()) group.append(Studio.ib("close","取消比较，保留 A",Studio.cancelCompare));
    fields.remove();
    return group;
  }
  const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
  function dragPlot(g, inside, preview, commit, reset, horizontal = false) {
    const svg = g.node(),
      point = (e) => d3.pointer(e, svg);
    let start = null,
      pointer = null,
      dragging = false,
      block = false;
    function cancel() {
      document.removeEventListener("keydown", escape);
      if (pointer != null && svg.hasPointerCapture(pointer)) svg.releasePointerCapture(pointer);
      start = null;
      pointer = null;
      dragging = false;
      g.classed("selecting", false);
      reset();
    }
    function escape(e) {
      if (e.key === "Escape") cancel();
    }
    g.style("touch-action", horizontal ? "pan-y" : "none")
      .on("pointerdown.region", (e) => {
        if (
          e.button !== 0 ||
          !e.isPrimary ||
          (!horizontal && Studio.current().k > 1 && !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey)
        )
          return;
        block = false;
        if (!inside(...point(e))) return;
        start = point(e);
        pointer = e.pointerId;
        document.addEventListener("keydown", escape);
      })
      .on("pointermove.region", (e) => {
        if (e.pointerId !== pointer) return;
        const p = point(e);
        if (!dragging) {
          if (Math.hypot(start[0] - p[0], horizontal ? 0 : start[1] - p[1]) < 5) return;
          dragging = block = true;
          svg.setPointerCapture(pointer);
          g.classed("selecting", true);
        }
        JV.tip.hide();
        preview(start, p, e);
      })
      .on("pointerup.region", (e) => {
        if (e.pointerId !== pointer) return;
        const first = start,
          last = point(e),
          done = dragging;
        cancel();
        if (done) commit(first, last, e);
      })
      .on("pointercancel.region lostpointercapture.region", (e) => {
        if (e.pointerId === pointer) cancel();
      })
      .on("pointerleave.region", (e) => {
        if (!dragging && e.isPrimary) cancel();
      })
      .on(
        "click.region",
        (e) => {
          if (block && e.detail) {
            block = false;
            e.stopImmediatePropagation();
            e.preventDefault();
          }
        },
        true,
      );
  }
  function chip(layer) {
    const group = layer.append("g").attr("class", "read-chip");
    const box = group.append("rect").attr("y", -12).attr("height", 24).attr("rx", 5);
    let label;
    return (x, y, text, l, r) => {
      label ??= txt(group, 0, 0, "", "var(--bg)", "middle", 13, 650);
      label.text(text);
      const half = label.node().getComputedTextLength() / 2 + 10;
      box.attr("x", -half).attr("width", half * 2);
      group.attr("transform", "translate(" + clamp(x, l + half, r - half) + "," + y + ")");
    };
  }
  const layerOn = (g) => g.append("g").attr("pointer-events", "none").style("display", "none");
  const within = (d, lo, hi) => d3.bisectRight(d.pay, hi) - d3.bisectLeft(d.pay, lo);
  function probe(g, x, top, end, rows, pair, rh, table) {
    const [l, r] = x.range();
    const layer = layerOn(g),
      label = chip(layer),
      vertical = grid(layer, 0, top, 0, end, a, 1.4),
      band = layer
        .insert("rect", ":first-child")
        .attr("y", top)
        .attr("height", end - top)
        .attr("fill", a)
        .attr("opacity", 0.13);
    const heading = g.select(".alt-head"),
      group = g.selectAll(".ridge");
    const pinned = s.order === "reach";
    const valueX = pinned || !table ? +g.select(".metric-value").attr("x") : +heading.attr("x");
    const original = table ? heading.text() : "";
    const col = g.selectAll(pinned || !table ? ".metric-value" : ".alt-value");
    col.each(function () {
      this.dataset.original = this.textContent;
    });
    const tracks = rows.map((row, i) =>
      layer
        .append("rect")
        .attr("height", 2.5)
        .attr("rx", 1)
        .attr("y", top + (i + 1) * rh - 4)
        .attr("fill", row.name === pair[1]?.name ? b : a),
    );
    let mini, miniX, miniLine, miniBand, prev;
    const note = document.querySelector(".pay-note");
    const saved = note.textContent;
    const inside = (px, py) => px >= l && px <= r && py >= top && py <= end;
    function clear() {
      if (!prev) return;
      if (pinned) return preview(+s.cut, 100, false);
      layer.style("display", "none");
      mini?.style("display", "none");
      heading.text(original);
      col.text(function () {
        return this.dataset.original;
      });
      g.classed("probing", false);
      note.textContent = saved;
      prev = null;
    }
    const val = (px) => +x.invert(clamp(px, l, r)).toFixed(2);
    function preview(lo, hi, drag) {
      const key = [lo, hi, drag].join();
      if (prev === key) return;
      prev = key;
      if (!mini) {
        const svg = d3.select(".summary .mini svg");
        if (!svg.empty()) {
          const { width, height } = svg.node().viewBox.baseVal;
          miniX = x.copy().range([16, width - 17]);
          mini = layerOn(svg);
          miniBand = mini
            .append("rect")
            .attr("y", 5)
            .attr("height", height - 29)
            .attr("fill", a)
            .attr("opacity", 0.12);
          miniLine = grid(mini, 0, 5, 0, height - 24, a, 1.4);
        }
      }
      JV.tip.hide();
      layer.style("display", null);
      g.classed("probing", true).classed("fixed-cut", pinned);
      const title = (drag ? lo + " – " + hi : "≥ " + lo) + " 千元";
      label(drag ? (x(lo) + x(hi)) / 2 : x(lo), table || pinned ? 14 : top + 12, title, l, r);
      vertical.attr("x1", x(lo)).attr("x2", x(lo));
      band
        .attr("x", x(lo))
        .attr("width", x(hi) - x(lo))
        .attr("opacity", drag ? 0.17 : 0.045);
      if (mini) {
        mini.style("display", null);
        miniLine.attr("x1", miniX(lo)).attr("x2", miniX(lo));
        miniBand.attr("x", miniX(lo)).attr("width", miniX(hi) - miniX(lo));
      }
      const share = (d) => (d.n && (d.n >= 30 || Studio.showSmall("lens")) ? within(d, lo, hi) / d.n : NaN);
      const print = (d) => pct(share(d)) + (d.n && d.n < 30 && Studio.showSmall("lens") ? "*" : "");
      note.textContent = title + "　 A " + print(pair[0]) + (pair[1] ? "　 B " + print(pair[1]) : "");
      if (!pinned) heading.text(drag ? "区间占比" : "达标占比");
      else g.select(".metric-head").text(drag ? "区间占比" : "达标占比 ↓");
      col.text((_, i) => {
        const d = rows[i],
          width = (share(d) || 0) * Math.min(68, valueX - r - 5);
        tracks[i].attr("x", valueX - width).attr("width", width);
        return print(d);
      });
    }
    group.each(function () {
      const el = d3.select(this),
        show = el.on("pointerenter.tip");
      let tooltip = false;
      el.on("pointerenter.tip pointermove.tip", function (e) {
        if (g.classed("selecting")) return;
        const pos = d3.pointer(e, g.node());
        if (inside(...pos) && !pinned) {
          tooltip = false;
          const value = x.invert(pos[0]);
          preview(value < 5 ? Math.round(value * 10) / 10 : Math.round(value * 2) / 2, 100, false);
        } else {
          clear();
          if (!tooltip) show(e);
          else JV.tip.move(e);
          tooltip = true;
        }
      }).on("pointerleave.probe", () => {
        tooltip = false;
        if (!g.classed("selecting")) clear();
      });
    });
    if (pinned) {
      const slider = document.querySelector(".cut-slider input");
      slider.oninput = () => {
        document.querySelector(".cut-slider output").textContent = "≥ " + slider.value + " 千元";
        preview(+slider.value, 100, false);
      };
      preview(+s.cut, 100, false);
    }
    const span = (p, q) => [val(p[0]), val(q[0])].sort(d3.ascending);
    dragPlot(
      g,
      inside,
      (p, q) => preview(...span(p, q), true),
      (p, q) => {
        const [lo, hi] = span(p, q);
        if (hi > lo) set({ range: [lo, hi].join(), offer: "" });
      },
      clear,
      true,
    );
  }
  function exploreDots(g, x, y, rows, id, yKey, yLabel, choose, types, colors, universe = rows, titles = false) {
    const industry = yKey === "premium",
      unit = industry ? " 个行业" : titles ? " 个职位" : " 座城市";
    const [left, right] = x.range(),
      [bottom, top] = y.range();
    const dots = g.selectAll(".scatter-dot"),
      region = layerOn(g);
    const label = chip(region);
    const box = region
      .insert("rect", ":first-child")
      .attr("fill", a)
      .attr("fill-opacity", 0.09)
      .attr("stroke", a)
      .attr("rx", 2);
    const cross = layerOn(g);
    const vx = grid(cross, 0, top, 0, bottom, soft),
      hy = grid(cross, left, 0, right, 0, soft);
    cross.attr("stroke-dasharray", "3 4");
    const color = (d) => colors[types.indexOf(d.type)] || soft;
    const hist = g.append("g").attr("class", "hist");
    const margins = new Map();
    function marginal(horizontal) {
      const scale = horizontal ? x : y;
      const dimension = horizontal ? "bachelor" : yKey;
      const bins = d3
        .bin()
        .value((d) => d[dimension])
        .domain(scale.domain())
        .thresholds(horizontal ? 35 : 25)(rows);
      const pixels = (horizontal ? 28 : 19) / (d3.max(bins, (d) => d.length) || 1);
      for (const bin of bins) {
        const lo = scale(bin.x0),
          hi = scale(bin.x1);
        if (!bin.length || Math.abs(hi - lo) < 1) continue;
        let offset = 0;
        for (const [type, group] of d3.group(bin, (d) => d.type)) {
          const v = pixels * group.length;
          hist
            .append("rect")
            .datum(type)
            .attr("data-type", type)
            .attr("fill", color(group[0]))
            .attr("x", horizontal ? lo : right + 4 + offset)
            .attr("width", horizontal ? hi - lo - 1 : v)
            .attr("y", horizontal ? top - 4 - offset - v : hi)
            .attr("height", horizontal ? v : lo - hi - 1);
          offset += v;
        }
        const hit = hist
          .append("rect")
          .attr("x", horizontal ? lo : right + 3)
          .attr("width", horizontal ? hi - lo : 20)
          .attr("y", horizontal ? top - 34 : hi)
          .attr("height", horizontal ? 31 : lo - hi)
          .attr("fill", "transparent");
        for (const row of bin) {
          if (!margins.has(row)) margins.set(row, []);
          margins.get(row).push(hit);
        }
        const fmt = (v) => (horizontal || industry ? pct(v, 1) : Studio.num(v, 2));
        Studio.target(hit, (horizontal ? "本科及以上" : yLabel) + "　" + fmt(bin.x0) + " – " + fmt(bin.x1), [
          ["对象", bin.length + unit],
          ["记录", int(d3.sum(bin, (d) => d.n))],
        ])
          .on("pointerenter.link", () => dots.classed("faded", (d) => !bin.includes(d)))
          .on("pointerleave.link", () => dots.classed("faded", false))
          .attr("tabindex", 0)
          .attr("role", "button")
          .attr(
            "aria-label",
            (horizontal ? "本科及以上" : yLabel) +
              " " +
              fmt(bin.x0) +
              " 至 " +
              fmt(bin.x1) +
              "，比较 " +
              bin.length +
              unit,
          )
          .on("keydown", (e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              inspect(bin.slice(), e);
            }
          })
          .on("click", (e) => inspect(bin.slice(), e));
      }
    }
    if (!titles && right - left > 420) {
      marginal(true);
      marginal(false);
    }
    const legends = d3.selectAll(".inspector [data-kind]");
    function light(type) {
      legends.classed("lit", function () {
        return this.dataset.kind === type;
      });
      hist.selectAll("rect").classed("faded", (d) => type && d && d !== type);
    }
    legends
      .on("pointerenter.link focus.link", function () {
        if (!rows.some((d) => d.type === this.dataset.kind)) return;
        light(this.dataset.kind);
        dots.classed("faded", (d) => d.type !== this.dataset.kind);
      })
      .on("pointerleave.link blur.link", () => {
        light(null);
        dots.classed("faded", false);
      });
    let highlighted;
    dots
      .on("pointerenter.link focus.link", (_, d) => {
        if (g.classed("selecting")) return;
        margins.get(highlighted)?.forEach(hit=>hit.classed("linked-bin",false));
        highlighted = d;
        cross.style("display", null);
        vx.attr("x1", sx(d)).attr("x2", sx(d));
        hy.attr("y1", sy(d)).attr("y2", sy(d));
        margins.get(d)?.forEach(hit=>hit.classed("linked-bin",true));
        light(d.type);
      })
      .on("pointerleave.link blur.link", (_, d) => {
        if (highlighted !== d) return;
        highlighted = null;
        margins.get(d)?.forEach(hit=>hit.classed("linked-bin",false));
        light(null);
        cross.style("display", "none");
      });
    const format = (v) => (industry ? pct(v, 2) : Studio.num(v, 2));
    const selectedIds = new Set(s.selection.split(",").filter(Boolean));
    const selectedRows = universe.filter((d) => selectedIds.has(id(d)));
    const sx = (d) => x(titles ? d[yKey] : d.bachelor),
      sy = (d) => y(titles ? d.bachelor : d[yKey]);
    function combined(items, e) {
      const ids = e.ctrlKey || e.metaKey || e.altKey ? new Set(selectedIds) : new Set();
      for (const d of items) {
        const key = id(d);
        if (e.altKey) ids.delete(key);
        else ids.add(key);
      }
      return ids;
    }
    function inspect(items, e = {}, bounds = "") {
      const ids = combined(items, e);
      keep({
        selection: [...ids].join(),
        brushRect: ids.size && !e.ctrlKey && !e.metaKey && !e.altKey ? bounds : "",
      });
    }
    const toggle = (d) => {
      const k = id(d);
      if (selectedIds.has(k)) selectedIds.delete(k);
      else selectedIds.add(k);
      keep({ selection: [...selectedIds].join(), brushRect: "" });
    };
    dots.on(
      "click.multi",
      (e, d) => {
        if (e.ctrlKey || e.metaKey || e.altKey) {
          e.stopImmediatePropagation();
          e.preventDefault();
          toggle(d);
        }
      },
      true,
    );
    if (selectedRows.length) {
      const overlay = g.append("g").attr("class", "selected-marks").attr("pointer-events", "none");
      if (s.brushRect) {
        const [x0, x1, y0, y1] = s.brushRect.split(",").map(Number);
        const l = clamp(x(x0), left, right),
          r = clamp(x(x1), left, right),
          t = clamp(y(y0), top, bottom),
          bt = clamp(y(y1), top, bottom);
        overlay
          .append("rect")
          .attr("class", "kept-box")
          .attr("x", l)
          .attr("y", t)
          .attr("width", Math.max(0, r - l))
          .attr("height", Math.max(0, bt - t))
          .attr("stroke", a)
          .attr("stroke-dasharray", "5 3")
          .attr("fill", a)
          .attr("fill-opacity", 0.052);
      }
      dots
        .classed("unpicked", (d) => !selectedIds.has(id(d)))
        .each(function (d) {
          if (!selectedIds.has(id(d))) return;
          overlay
            .append("circle")
            .datum(d)
            .attr("cx", sx(d))
            .attr("cy", sy(d))
            .attr("r", +this.getAttribute("r") + 2.7)
            .attr("fill", "none")
            .attr("stroke", a)
            .attr("stroke-width", 1.7);
        });
      const aside = document.querySelector(".inspector");
      if (!aside.querySelector(".selection-pane")) showSelected(selectedRows, aside);
    }
    function showSelected(selected, aside) {
      const other = universe.filter((d) => !selectedIds.has(id(d)));
      const median = (arr) => (arr.length ? format(d3.median(arr, (d) => d[yKey])) : "—");
      const table = h(".selection-list");
      const peak = d3.max(selected, (d) => d.n);
      const meter = (text, fraction, tone) =>
        h("span.meter", { style: "--length:" + 100 * fraction + "%;--tone:" + tone }, text);
      let order = yKey,
        direction = -1;
      const header = h(
        ".selection-grid.table-header",
        null,
        [
          ["n", "记录数"],
          ["bachelor", "本科+"],
          [yKey, industry ? "溢价" : yKey === "median" ? "中位数" : "几何均值"],
        ].map(([key, name]) =>
          btn(
            name,
            () => {
              direction = order === key ? -direction : -1;
              order = key;
              render();
            },
            "",
            { "data-sort": key },
          ),
        ),
      );
      header.prepend(h("span", null, industry ? "行业" : titles ? "职位" : "城市"));
      function render() {
        header
          .querySelectorAll("button")
          .forEach((el) => (el.dataset.direction = order === el.dataset.sort ? (direction === 1 ? "↑" : "↓") : ""));
        selected.sort((u, v) => direction * (u[order] - v[order]));
        table.replaceChildren(
          ...selected.map((d) =>
            btn(
              [
                h("span", null, h("i.dot" + (d.core ? ".diamond" : ""), { style: "background:" + color(d) }), id(d)),
                meter(int(d.n), d.n / peak, color(d)),
                meter(pct(d.bachelor), d.bachelor, "var(--blue)"),
                h("span", null, format(d[yKey])),
              ],
              (e) => {
                if (e.ctrlKey || e.metaKey || e.altKey) return toggle(d);
                if (industry) return Studio.choose(d.id,e,s.ind||"CbBLwi",s.ind2,
                  (ind,ind2,patch)=>keep({ind,ind2,...patch,selection:""}));
                keep({selection:"",...(titles ? {fam:d.fam,titleId:d.id} : {nationwide:d.city})});
              },
              "selection-grid",
              {
                title: d.type,
                onpointerenter: () =>
                  g.selectAll(".selected-marks circle").classed("list-active", (p) => id(p) === id(d)),
                onpointerleave: () => g.selectAll(".list-active").classed("list-active", false),
              },
            ),
          ),
        );
      }
      render();
      const pane = h(
        ".selection-pane",
        null,
        h(
          ".row",
          null,
          h("h2", null, "选中 " + selected.length + unit),
          btn("清除选区", () => keep({ selection: "" }), "link"),
        ),
        Studio.val("记录总数", int(d3.sum(selected, (d) => d.n)) + " 条"),
        h("p", null, "各对象等权中位数 · 选区 / 其余"),
        Studio.val(yLabel, median(selected) + " / " + median(other)),
        Studio.val(
          "本科及以上",
          [selected, other].map((list) => (list.length ? pct(d3.median(list, (d) => d.bachelor)) : "—")).join(" / "),
        ),
        h("p", null, "Ctrl 点选增减，Ctrl 拖框追加，Alt 拖框移除。点击行定位，Esc 清除。"),
        header,
        table,
      );
      aside.prepend(pane);
    }
    function rect(p, q) {
      const [x0, x1] = [p[0],q[0]].map(v=>clamp(v,left,right)).sort(d3.ascending);
      const [y0, y1] = [p[1],q[1]].map(v=>clamp(v,top,bottom)).sort(d3.ascending);
      const selected = rows.filter((d) => x0 <= sx(d) && sx(d) <= x1 && y0 <= sy(d) && sy(d) <= y1);
      return { x0, x1, y0, y1, selected };
    }
    dragPlot(
      g,
      // 允许在轴线外侧起拖，包含恰好落在 0% 或 100% 上的点。
      (u, v) => u >= left - 4 && u <= right + 4 && v >= top - 4 && v <= bottom + 4,
      (p, q, e) => {
        const { x0, x1, y0, y1, selected } = rect(p, q);
        cross.style("display", "none");
        light(null);
        region.style("display", null);
        box
          .attr("x", x0)
          .attr("y", y0)
          .attr("width", x1 - x0)
          .attr("height", y1 - y0);
        const active = combined(selected, e);
        dots.classed("faded", (d) => !active.has(id(d)));
        label(
          (x0 + x1) / 2,
          y0 - 16,
          active.size + unit + " · " + int(d3.sum(universe, d => active.has(id(d)) ? d.n : 0)) + " 条记录",
          left,
          right,
        );
      },
      (p, q, e) => {
        const { selected, x0, x1, y0, y1 } = rect(p, q);
        inspect(selected, e, [x.invert(x0), x.invert(x1), y.invert(y0), y.invert(y1)].join());
      },
      () => {
        region.style("display", "none");
        dots.classed("faded", false);
      },
    );
  }
  function linkCells(g, rows, cols, l, top, dx, dy) {
    const marks = g.selectAll("[data-cell]");
    const overlay = layerOn(g);
    const outline = (w, height, color) =>
      overlay
        .append("rect")
        .attr("width", w)
        .attr("height", height)
        .attr("fill", color)
        .attr("fill-opacity", 0.055)
        .attr("stroke", color)
        .attr("stroke-width", 1.4);
    const row = outline(cols.length * dx, dy, a).attr("x", l),
      col = outline(dx, rows.length * dy, b).attr("y", top);
    const headers = g.selectAll("[data-row],[data-col]");
    marks
      .on("pointerenter.guides focus.guides", function () {
        const [i, j] = this.dataset.cell.split(",");
        row.attr("y", top + i * dy);
        col.attr("x", l + j * dx);
        overlay.style("display", null);
        headers.classed("axis-focus", function () {
          return this.dataset.row === i || this.dataset.col === j;
        });
      })
      .on("pointerleave.guides blur.guides", () => {
        overlay.style("display", "none");
        headers.classed("axis-focus", false);
      });
  }

  Object.assign(Studio, { second, assign, probe, exploreDots, linkCells });
})();
