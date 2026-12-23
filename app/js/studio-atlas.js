/* A cohort is one observed node. All intersections come from the joint path counts. */
(function () {
  "use strict";
  const { s, h, btn, select, tabs, keep, set, txt, int, num, pct, ink, a, b, soft, screen, grid, target, val } =
    Studio;
  const views = () =>
    tabs(
      [
        ["atlas", "联合分布"],
        ["overview", "构成流向"],
        ["data", "采集条码"],
      ],
      s.scene,
      (scene) => set({ scene, ...(s.scene === "atlas" && scene === "overview" ? { flowRoute: "base" } : {}) }),
    );
  const colors = ["var(--blue)", "var(--lilac)", a, b];
  const shorten = (t) =>
    t.replace("核心城(一线+新一线)", "核心城市").replace("行业专属·", "专属·").replace("跨行业·", "跨·");
  function atlas() {
    const core = s.scope === "core",
      d = JOBVIS_OVERVIEW[s.scope];
    const nodes = d.nodes.map((r, i) => ({ ...r, i }));
    const stages = d.stages
      .slice(0, 3)
      .map(([key, label]) => ({ key, label, rows: nodes.filter((t) => t.stage === key) }));
    const bands = nodes.filter((t) => t.stage === "salary");
    const focus = s.flow === "" ? null : nodes[+s.flow],
      profile = focus?.profile || d.profile;
    const delta = s.atlasMetric === "delta",
      column = focus?.stage === "salary";
    const selectedCities =
      s.scope === "noncore" && focus?.stage === "tier"
        ? JOBVIS_CITY_SPECTRUM.rows.concat(JOBVIS_CITY_SPECTRUM.low).filter((r) => !r.core && r.type === focus.label)
        : [];
    const cityPatch = () => ({
      cityView: core ? "core" : "nation",
      area: s.scope === "noncore" ? "noncore" : "all",
      cityPanel: "summary",
      ...(selectedCities.length
        ? {
            smallCity: "1",
            selection: selectedCities.map((r) => r.city).join(),
            nationwide: selectedCities[0].city,
            brushRect: "",
          }
        : {}),
    });
    const pick = (node) => keep({ flow: focus === node ? "" : String(node.i) });
    const all = nodes.map(() => [0, 0, 0, 0]),
      subset = nodes.map(() => [0, 0, 0, 0]);
    const index = new Map(bands.map((r, j) => [r.i, j]));
    for (const path of d.paths) {
      const j = index.get(path[3]),
        keepPath = !focus || path.slice(0, 4).includes(focus.i);
      for (const i of path.slice(0, 3)) {
        all[i][j] += path[4];
        if (keepPath) subset[i][j] += path[4];
      }
    }
    const shares = bands.map((n) => n.profile.n / d.profile.n);
    const preview = h(".atlas-readout", null);
    const note = (name, total, values) => {
      const high = values[3] + values[2];
      preview.replaceChildren(
        ...(name ? [h("h3", null, shorten(name))] : []),
        val("月薪记录", int(total)),
        val("不低于 10 千元", total ? pct(high / total) : "—"),
        h(
          ".salary-strip",
          null,
          values.map((v, j) =>
            h("i", { style: "background:" + colors[j] + ";width:" + (100 * v) / (total || 1) + "%" }),
          ),
        ),
      );
    };
    const reset = () =>
      note(
        null,
        profile.n,
        bands.map((n) => d3.sum(stages[0].rows, (row) => subset[row.i][index.get(n.i)])),
      );
    reset();
    const indicator = (title, number) => h(".atlas-indicator", null, h("span", null, title), h("b", null, number));
    const draw = (g, w, H) => {
      const small = w < 580,
        left = small ? Math.min(114, w * 0.32) : Math.min(w * 0.285, 250),
        count = small ? 49 : Math.min(w * 0.1, 94),
        dx = (w - count - left) / 4;
      const top = small ? 40 : 48,
        pad = small ? 6 : 9,
        groupW = small ? 16 : 29;
      const nRows = d3.sum(stages, (group) => group.rows.length);
      const rh = (H - top - 2 * pad - 4) / nRows;
      const fs = Math.max(9, Math.min(w / 56, rh * 0.48, 17)),
        valueSize = small ? Math.min(dx / 4.6, 11) : fs;
      const box = (el, x, y, width, height, c) =>
        el
          .append("rect")
          .attr("x", x)
          .attr("y", y)
          .attr("width", Math.max(0, width))
          .attr("height", height)
          .attr("fill", c)
          .attr("rx", 3);
      txt(g, groupW + 5, top * 0.45, "样本分组", soft, "start", fs);
      txt(g, w - 4, top * 0.45, column ? "所选档" : "记录数", soft, "end", fs);
      const guide=box(g,0,1,dx-2,H-2,"none").attr("class","salary-column")
        .attr("pointer-events","none").style("display","none");
      function trace(j) {
        if (j < 0 || j >= bands.length) return guide.style("display","none");
        guide.attr("x",left+j*dx+1).attr("stroke",delta?ink:colors[j]).style("display",null);
      }
      bands.forEach((band, j) => {
        const x = left + j * dx,
          c = colors[j],
          group = g.append("g");
        box(group, x + 2, 2, dx - 4, top - 8, c).attr("opacity", focus === band ? 0.22 : 0.07);
        txt(
          group,
          x + dx / 2,
          top * 0.31,
          small ? ["<6", "6–10", "10–18", ">18"][j] : band.label,
          c,
          "middle",
          Math.min(fs, dx / 5),
          650,
        );
        txt(group, x + dx / 2, top * 0.67, pct(shares[j]), soft, "middle", Math.max(9, fs * 0.8));
        target(
          group,
          band.label,
          [
            ["月薪记录", int(band.profile.n)],
            ["全体占比", pct(shares[j])],
          ],
          () => pick(band),
        ).on("pointerenter.column focus.column",()=>trace(j))
          .on("pointerleave.column blur.column",()=>trace(-1));
      });
      let y = top;
      stages.forEach(({ key, label, rows }, i) => {
        const tone = ["var(--blue)", "var(--lilac)", a][i];
        const groupLabel = key === "tier" ? "城市" : key === "industry" ? "行业" : core ? "职位族" : "学历";
        box(g, 0, y, groupW - 2, rows.length * rh - 2, tone).attr("opacity", 0.09);
        Array.from(groupLabel).forEach((t, j) =>
          txt(
            g,
            groupW / 2 - 1,
            y + (rh * rows.length) / 2 + (j - (groupLabel.length - 1) / 2) * (fs + 3),
            t,
            tone,
            "middle",
            fs,
          ),
        );
        rows.forEach((row) => {
          const totals = all[row.i],
            total = d3.sum(totals),
            cy = y + rh / 2,
            values = subset[row.i],
            n = d3.sum(values),
            line = g.append("g").attr("class", "atlas-row").attr("data-node", row.i);
          box(line, groupW, y, w - groupW, rh - 1, focus === row ? a : "transparent")
            .attr("fill-opacity", focus === row ? 0.14 : 1)
            .attr("class", "hit");
          txt(
            line,
            groupW + 5,
            cy,
            shorten(row.label),
            focus === row ? a : n ? ink : soft,
            "start",
            Math.min(fs, (left - groupW - 9) / shorten(row.label).length),
            focus === row ? 700 : 500,
          );
          txt(line, w - 4, cy, int(n), n ? ink : soft, "end", Math.min(fs, count / 4.6), 600);
          (column ? totals : values).forEach((v, j) => {
            const x = left + dx * j,
              ratio = column ? v / bands[j].profile.n : n ? v / n : 0,
              diff = ratio - (column ? total / d.profile.n : shares[j]),
              valid = column || n,
              active = !column || focus === bands[j],
              c = delta ? (diff < 0 ? b : a) : colors[j];
            box(line, x + 2, y + 2, dx - 4, rh - 5, c).attr(
              "opacity",
              valid ? (active ? 0.06 : 0.015) + (delta ? Math.abs(diff) : ratio) * (active ? 0.54 : 0.25) : 0.015,
            );
            if (valid) {
              if (delta) grid(line, x + dx / 2, y + rh - 5, x + dx / 2, y + rh - 1, soft);
              const len = (dx - 8) * (delta ? Math.abs(diff) * 0.5 : ratio);
              box(line, delta ? x + dx / 2 - (diff < 0 ? len : 0) : x + 4, y + rh - 5, len, 2.5, c);
            }
            txt(
              line,
              x + dx / 2,
              cy - 1,
              valid ? (delta ? (Math.abs(diff) < 0.0005 ? "0.0" : Studio.signed(diff * 100)) : pct(ratio)) : "—",
              valid && active ? ink : soft,
              "middle",
              valueSize,
            );
          });
          target(
            line,
            row.label,
            [
              ["当前交集 / 该组全部", int(n) + " / " + int(d3.sum(all[row.i]))],
              ...(column
                ? [
                    ["该组占全体", pct(total / d.profile.n)],
                    ...totals.map((v, j) => [bands[j].label, int(v) + " 条 · " + pct(v / bands[j].profile.n)]),
                  ]
                : values.map((v, j) => [bands[j].label, int(v) + " 条 · " + (n ? pct(v / n) : "—")])),
            ],
            () => pick(row),
          )
            .on("pointerenter.preview focus.preview", () => note(row.label, n, values))
            .on("pointermove.column",e=>trace(Math.floor((d3.pointer(e,g.node())[0]-left)/dx)))
            .on("pointerleave.column",()=>trace(-1))
            .on("pointerleave.preview blur.preview", reset);
          y += rh;
        });
        y += pad;
      });
    };
    screen({
      title: "全景总览",
      subtitle:
        (core
          ? "核心城市 · 批次 B、C · 可归族"
          : (s.scope === "noncore" ? "非核心城市" : "全国可比") + " · 批次 A · 剔除异常块 · ") + "月薪记录",
      views: views(),
      legend: "千元 / 月",
      filters: h(
        ".atlas-kpis",
        null,
        indicator(
          focus?.cities
            ? focus.cities + " 城 · 记录"
            : !focus
              ? d3.sum(stages[0].rows, (r) => r.cities) + " 城 · 记录"
              : "当前记录",
          int(profile.n),
        ),
        indicator("占全体", pct(profile.n / d.profile.n)),
        indicator("中位数 · 千元", num(profile.median, 2)),
        indicator("均值 · 千元", num(profile.mean, 2)),
      ),
      tools: [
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
        select(
          "比较方式",
          [
            ["share", column ? "档内构成" : "组内占比"],
            ["delta", "偏离全体"],
          ],
          s.atlasMetric,
          (atlasMetric) => keep({ atlasMetric }),
        ),
      ],
      draw,
      side: [
        h(
          ".row",
          null,
          h("h2", null, focus ? shorten(focus.label) : "全体画像"),
          focus ? btn("清除选择", () => keep({ flow: "" }), "link") : null,
        ),
        preview,
        focus ? h(".row.atlas-key",null,h("span.a",null,"所选分组"),h("span.b",null,"全体记录")) : null,
        Studio.requirements(profile.tower, focus ? d.profile.tower : null),
        h(
          ".section.stack",
          null,
          selectedCities.length ? btn(["查看 " + selectedCities.length + " 城",Studio.icon("arrow")],
            () => set({scene:"city", ...cityPatch()}), "topic-link") : null,
          h(
            "p",
            null,
            core
              ? "专题沿用各自口径。流向图保留所选分组。"
              : selectedCities.length
                ? "地域图保留所选城市，展示含短期计酬的折算月薪。"
                : "批次 A 无职位族标签，行业沿用核心城分类。其他专题使用各自样本。",
          ),
        ),
        Studio.jump("追踪构成流向", () => set({ scene: "overview", flowRoute: "base" })),
      ],
      foot:
        innerWidth < 620
          ? "点选行或薪资档，重复点选还原"
          : column
            ? "按列比较各组在薪资档内的构成 · 右列为所选档记录数"
            : "按行查看薪资构成 · 6、10 千元归右档，18 千元归第三档",
      more: btn("样本口径", () => Studio.samples(), "link"),
    });
  }
  function samples() {
    const low = JOBVIS_CITY_SPECTRUM.low;
    const counts = d3.rollup(
      Object.values(JOBVIS_PAY_CITY.lq.diagnostics).flat(),
      (r) => r.length,
      (r) => (r[3] === "小样本" && !r[0] ? "低覆盖且未观察到" : r[3]),
    );
    const small = JV.D.industries.filter((r) => r.type === "样本不足");
    const options = [
      ["0", "仅分型"],
      ["1", "含小样本"],
      ["only", "仅小样本"],
    ];
    const impact = (label, rows, all, metric, fmt) =>
      h(
        ".stack",
        null,
        val(label + " · 对象数", rows.length + " / " + all.length),
        val("所含记录", int(d3.sum(rows, (d) => d.n)) + " 条"),
        val("组内等权中位数", rows.length ? fmt(d3.median(rows, metric)) : "—"),
      );
    const cityAll = JOBVIS_CITY_SPECTRUM.rows.concat(low);
    const selected = (all, option) =>
      all.filter((r) => option === "1" || (r.type === "样本不足") === (option === "only"));
    const update = (patch) => {
      if ("sparse" in patch) patch.localSparse = "";
      set(patch);
      samples();
    };
    const go = (patch) => {
      Studio.close();
      set(patch);
    };
    Studio.open(
      "小样本与采集覆盖",
      h("p", null, "开关只改变探索时展示的样本。已发布的分型、模型、近邻和相似度保持原口径。"),
      h(
        ".row",
        null,
        btn("纳入可查看的小样本", () => update({ sparse: "1", smallCity: "1", thin: "1", slice: "all" }), "field"),
        btn("恢复默认", () => update({ sparse: "0", smallCity: "0", thin: "0", slice: "all" }), "link"),
      ),
      h(
        ".section.stack",
        null,
        h(
          ".row",
          null,
          h("h3", null, "全国城市 · 200 条"),
          select("城市样本范围", options, s.smallCity, (smallCity) => update({ smallCity })),
        ),
        impact(
          "每城折算月薪中位数",
          selected(cityAll, s.smallCity),
          cityAll,
          (r) => r.median,
          (v) => num(v, 2) + " 千元",
        ),
        h("p", null, "剔除异常采集块后，" + low.length + " 城未达分型门槛。空心点表示小样本。"),
        btn("查看全国城市", () => go({ scene: "city", cityView: "nation" }), "link"),
      ),
      h(
        ".section.stack",
        null,
        h(
          ".row",
          null,
          h("h3", null, "核心城市行业 · 300 条"),
          select("行业样本范围", options, s.thin, (thin) => update({ thin, slice: "all" })),
        ),
        impact(
          "行业溢价",
          selected(JV.D.industries, s.thin),
          JV.D.industries,
          (r) => JOBVIS_QUOTES.industryPremium[r.id],
          (v) => pct(v, 2),
        ),
        h("p", null, small.length + " 个行业未分型。这里按所有类型汇总，不受行业类型筛选影响。"),
        btn("查看行业分布", () => go({ scene: "industry", slice: "all" }), "link"),
      ),
      h(
        ".section.stack",
        null,
        h(
          ".row",
          null,
          h("h3", null, "分组统计与可比层"),
          btn(
            s.sparse === "1" ? "隐藏小样本 *" : "显示小样本 *",
            () => update({ sparse: s.sparse === "1" ? "0" : "1" }),
            "field",
          ),
        ),
        h(
          "p",
          null,
          "统一设置月薪分布、同条件比较、报价拆解、月薪矩阵、构成流向和职位偏好。各图可独立调整。不足 30 条的分组统计用 * 标记。再次统一设置会清除单图调整。",
        ),
      ),
      s.localSparse
        ? h(
            ".stack",
            null,
            val(
              s.sparse === "1" ? "单独隐藏" : "单独显示",
              s.localSparse
                .split(",")
                .map((k) => Studio.sampleAreas[k])
                .join("、"),
            ),
            btn("全部恢复跟随全局", () => update({ localSparse: "" }), "link"),
          )
        : null,
      h(
        ".section.stack",
        null,
        h("h3", null, "城市 × 职位族 · 查询段覆盖"),
        [...counts].map(([reason, n]) => val(reason, int(n) + " 格")),
        h(
          "p",
          null,
          "同组同段份额不足 0.5% 且有记录时，可用分组统计开关查看区位熵。低覆盖且未观察到或疑似漏采时，只提供计数。未采集不补零。",
        ),
        btn("查看职位偏好", () => go({ scene: "city", cityView: "lq" }), "link"),
      ),
    );
  }
  Studio.samples = samples;
  Object.assign(Studio, { atlas, atlasViews: views });
})();
