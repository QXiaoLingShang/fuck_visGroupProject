/* 外观实验页的焦点与档案，绘图和操控沿用共享组件。 */
(function () {
  "use strict";
  const { A, fam, fmt, glyph, h, tip, constellation } = JV;
  const { salary, bachelor } = constellation;
  const tick = (value) => value.toFixed(4);
  const percentPt = (value) => (value > 0 ? "+" : value < 0 ? "−" : "") + Math.abs(value * 100).toFixed(1);
  const root = document.querySelector(".lab-chart");
  let a, b, hovered, focused, frame, model, matrix, profileKey, eligible;
  let weights = constellation.equalKey.split(",").map(Number), filtersDirty = true;

  const ring = constellation.createRing(root, {
    onHover(id) { hovered = id; schedule(); },
    onPick(id, event) {
      if (event.shiftKey) b = id === a || id === b ? null : id;
      else { a = id; if (a === b) b = null; }
      schedule();
    },
    onClear: clearFocus,
  });
  const brushes = constellation.filters(document.querySelector(".lab-brushes"), () => { filtersDirty = true; schedule(); });
  constellation.weightDial(document.querySelector(".lab-weights"), (next) => { weights = next; schedule(); });
  document.getElementById("lab-scope").textContent =
    "差异与刷选 · " + constellation.scope + " · " + JV.fams.length + " 族";

  function nearest(id) {
    return model.neighbors.get(id).filter(({ f }) => eligible.has(f.id)).slice(0, 5);
  }

  function clearFocus() {
    a = b = hovered = focused = null;
    ring.clearPreview();
    tip.hide();
    schedule();
  }

  document.addEventListener("keydown", (event) => { if (event.key === "Escape") clearFocus(); });
  const profile = document.getElementById("lab-profile");
  const insights = h(".lab-insights");

  function drawProfile() {
    const preview = hovered || focused;
    const id = a || preview || b;
    const first = fam.get(id);
    const second = first && first.id !== b ? fam.get(b) : null;
    const bOnly = first && first.id === b && !a;
    const key = [id, second?.id, Boolean(a), Boolean(b), bOnly].join(":");
    if (key !== profileKey) {
      profileKey = key;
      if (!first) {
        profile.replaceChildren(h("h2.lab-profile-empty", null, "焦点档案"),
          h("p.lab-profile-instructions", null, "悬停查看近邻。点击固定 A，Shift＋点击加入 B。"));
        return;
      }
      const title = h("h2.lab-profile-title", null,
        h("span." + (bOnly ? "focus-b" : "focus-a"), null, (bOnly ? "B " : "A ") + first.id),
        second ? [h("span.lab-vs", { lang: "en" }, "vs"), h("span.focus-b", null, "B " + second.id)] : null);
      const names = [first.desc, second?.desc].filter(Boolean);
      profile.replaceChildren(title,
        h("p.lab-profile-name", null, names.join(" / ")),
        h(".lab-barcode-title", null, h("span", { title: "核心城市画像口径，保留兼职记录" }, "学历 · 门槛基因条码 · 经验"),
          h(".lab-barcode-key", null, h("i"), bOnly ? "B 实心" : "A 实心",
            second ? [h("i.key-b"), "B 轮廓"] : null)),
        glyph.overlay({ a: first, b: second, aName: (bOnly ? "B " : "A ") + first.id }), insights);
      if (a || b) profile.append(h("button.lab-clear-focus", { type: "button", onclick: clearFocus }, "清除焦点"));
      profile.classList.toggle("lab-b-only", Boolean(bOnly));
    }
    if (!first) return;
    const best = nearest(first.id)[0];
    const largest = second && d3.greatest(A.DIMS.map((dim, i) => ({
      name: dim.name, value: A.tv[dim.key][first.i * A.F + second.i] * weights[i],
    })), (d) => d.value);
    const lines = second ? [
      ["月薪中位数", salary(first) + " / " + salary(second) + " 千元/月"],
      ["本科及以上", fmt.pct(bachelor(first), 1) + " / " + fmt.pct(bachelor(second), 1)
        + "（差 " + percentPt(bachelor(first) - bachelor(second)) + " 个百分点）"],
      ["综合差异度", tick(A.pair(matrix, first.id, second.id)) + " · 最大加权差异来自" + largest.name],
    ] : [
      ["月薪中位数", salary(first) + " 千元/月"],
      ["本科及以上", fmt.pct(bachelor(first), 1)],
      ["最近邻", best ? best.f.id + " · 综合差异度 " + tick(best.d) : "筛选范围内无近邻"],
    ];
    insights.replaceChildren(...lines.map(([label, value]) => h("p", null, h("strong", null, label), "　", value)));
  }


  function schedule() {
    if (!frame) frame = requestAnimationFrame(draw);
  }

  function draw() {
    frame = 0;
    if (!model || model.weights.join(",") !== weights.join(",")) {
      model = constellation.distanceModel(weights);
      matrix = model.matrix;
    }
    if (filtersDirty) {
      eligible = brushes.render();
      filtersDirty = false;
    }
    ring.draw(model, eligible, { a, b, preview: hovered });
    drawProfile();
  }

  const toggles = document.querySelectorAll("[data-skin-control]");
  for (const button of toggles) button.addEventListener("click", () => {
    document.documentElement.dataset.skin = button.dataset.skinControl;
    for (const control of toggles) control.setAttribute("aria-pressed", control === button);
    schedule();
  });

  new ResizeObserver(schedule).observe(root);
  schedule();
})();
