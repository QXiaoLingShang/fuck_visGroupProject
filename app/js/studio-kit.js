/* One canvas and one inspector. Chart callbacks run only after both are measured. */
(function () {
  "use strict";
  const { h, fmt, state: s, D } = JV;
  const int = fmt.int,
    pct = (d, digits = 1) => (Number.isFinite(d) ? fmt.pct(d, digits) : "—");
  const num = (d, k = 1) => (Number.isFinite(d) ? d.toFixed(k) : "—");
  const signed = (n, k = 1) => (n > 0 ? "+" : "") + num(n, k);
  const css = (k) =>
    getComputedStyle(document.documentElement)
      .getPropertyValue("--" + k)
      .trim();
  const paths = {
    undo: "M9 5 3 11l6 6M3 11h11a6 6 0 0 1 6 6v2",
    density: "M3 4h18M3 9h18M3 14h18M3 19h18",
    sun: "M12 1v3M12 20v3M1 12h3M20 12h3M4 4l2 2m12 12 2 2M20 4l-2 2M6 18l-2 2M18 12a6 6 0 1 1-12 0 6 6 0 0 1 12 0",
    moon: "M20.5 15A9 9 0 0 1 9 3.5 9 9 0 1 0 20.5 15Z",
    help: "M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M9 9a3 3 0 1 1 4 2.83q-1 .4-1 2.17M12 17h.01",
    bookmark: "M5 3q0-1 1-1h12q1 0 1 1v19l-7-4.6L5 22Z",
    arrow: "M3 12h17m-7-7 7 7-7 7",
    close: "M5 5l14 14M19 5 5 19",
    prev: "m15 5-7 7 7 7",
    next: "m9 5 7 7-7 7",
    down: "m5 9 7 7 7-7",
    swap: "M3 7h18l-4-4M21 17H3l4 4",
    filter:
      "M2 7h5m5 0h10M2 17h10m5 0h5M12 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0M17 17a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0",
    frame: "M3 8V3h5M16 3h5v5M21 16v5h-5M8 21H3v-5M7 12h10m-5-5v10",
    minus: "M4 12h16",
    pan: "M12 2v20M2 12h20M8 6l4-4 4 4M8 18l4 4 4-4M6 8l-4 4 4 4M18 8l4 4-4 4",
    plus: "M4 12h16M12 4v16",
  };
  function icon(name) {
    const el = d3
      .create("svg")
      .attr("viewBox", "0 0 24 24")
      .attr("class", "icon " + name)
      .attr("aria-hidden", "true");
    el.append("path").attr("d", paths[name]);
    return el.node();
  }
  function btn(label, fn, cls = "", options = {}) {
    return h("button" + (cls ? "." + cls : ""), { type: "button", onclick: fn, ...options }, label);
  }
  const ib = (name, title, fn, opts) => btn(icon(name), fn, "icon-btn", { title, "aria-label": title, ...opts });
  const control = (title, fn, active = false) =>
    btn([icon("filter"), title], fn, "field" + (active ? ".active" : ""));
  const jump = (title, fn) => btn([title, icon("arrow")], fn, "jump");
  const val = (title, v) => h(".kv", null, h("span", null, title), h("b", null, v));
  function select(title, items, selected, fn, letter = "") {
    const el = h(
      "select",
      {
        "aria-label": title,
        onchange: (e) => {
          label.textContent = short(e.target.value);
          fn(e.target.value);
        },
      },
      items.map(([v, name]) => h("option", { value: v }, name)),
    );
    const short = (v) => {
      const o = items.find((t) => String(t[0]) === String(v));
      return o?.[2] ?? o?.[1] ?? "请选择";
    };
    el.value = selected;
    const label = h("span", null, short(selected));
    return h(
      ".field",
      { title },
      letter ? h("b." + letter.toLowerCase(), null, letter) : null,
      label,
      icon("down"),
      el,
    );
  }
  function tabs(items, active, fn) {
    return h(
      ".tabs",
      null,
      items.map(([k, title]) => btn(title, () => fn(k), "", { "aria-pressed": String(k === active) })),
    );
  }
  const set = (patch) => JV.set({ ...patch, page: patch.page ?? "0" });
  const keep = (patch) => JV.set(patch);
  const solo = () => s.solo==="1";
  const selected = (x=s.fam,y=s.fam2) => solo() ? [x] : [x,y];
  const cancelCompare = () => keep({solo:"1",slot:"a"});
  // A mark changes one object. Only the explicit swap and pair marks exchange roles.
  function choose(id,ev,left,right,change) {
    if (id===left) {
      if (s.slot==="b" && !ev.shiftKey) keep({slot:"a"});
      return;
    }
    if (!solo() && id===right) {
      if (JV.singleKind()) return cancelCompare();
      if (s.slot!=="b") keep({slot:"b"});
      return;
    }
    if (Studio.second(ev)) return change(left,id,{solo:"0",slot:solo()?"a":s.slot});
    change(id,id===right ? left : right,{});
  }
  const changeFamilies=(x,y,patch)=>keep({fam:x,fam2:y,...(x!==s.fam?{titleId:""}:{}),...patch});
  function pick(id, ev = {}) {
    choose(id,ev,s.fam,s.fam2,changeFamilies);
  }
  const families = JV.fams.map((f) => [f.id, JV.names.family(f.id), f.id + " · " + f.desc.split("·")[0]]);
  function pair(
    title = "职位对比",
    a = s.fam,
    b = s.fam2,
    items = families,
    change = changeFamilies,
  ) {
    const swap=ib("swap", "交换 A / B", () => change(b, a));
    const fields=h(".pair", {role:"group","aria-label":title},
      select(title + " A", items, a, (x) => change(x, x === b ? a : b), "A"),
      select(title + " B", solo() ? items.filter(([id])=>id!==a) : items, solo() ? "" : b,
        x => change(x === a ? b : a, x, solo()?{solo:"0",slot:"a"}:{}), "B"));
    if (["职位对比","城市对比","行业对比"].includes(title)) {
      fields.classList.add("compare-pair");
      fields.firstChild.after(swap);
      return [fields];
    }
    return [h(".row",null,h("h2",null,title),swap),fields];
  }
  const duo = (name, x, y, max, format = pct, fn) =>
    h(
      fn ? "button.duo" : ".duo",
      fn ? { onclick: fn, title: "选择 " + name } : null,
      h("span", null, name),
      h(
        ".tracks",
        null,
        (y===undefined?[x]:[x,y]).map((v) => h("i", { style: "width:" + (100 * (v || 0)) / (max || 1) + "%" })),
      ),
      h(".duo-values", null, h("span", null, format(x)), y===undefined?null:h("span", null, format(y))),
    );
  function duos(rows, format = pct, fn, max = d3.max(rows, (r) => Math.max(r[1] || 0, r[2] || 0))) {
    return h(
      ".duos",
      null,
      rows.map(([name, x, y, id], i) => duo(name, x, y, max, format, fn ? () => fn(id ?? i) : null)),
    );
  }
  const grid = (g, x1, y1, x2, y2, c = "var(--line)", w = 1) =>
    g
      .append("line")
      .attr("x1", x1)
      .attr("x2", x2)
      .attr("y1", y1)
      .attr("y2", y2)
      .attr("stroke", c)
      .attr("stroke-width", w);
  const txt = (g, x, y, t, col = "var(--soft)", anchor = "middle", size = 14, weight = 500) =>
    g
      .append("text")
      .attr("x", x)
      .attr("y", y)
      .attr("fill", col)
      .attr("font-size", size)
      .attr("font-weight", weight)
      .attr("text-anchor", anchor)
      .attr("dominant-baseline", "central")
      .attr("pointer-events", "none")
      .text(t);
  function pickHint(id,left=s.fam,right=s.fam2) {
    if (id===left) return "当前 A";
    if (!solo() && id===right) return JV.singleKind() ? "点选取消 B" : "当前 B";
    if (s.slot==="b") return solo() ? "点选加入比较" : "点选更换 B";
    return "点选换 A · Shift 点选"+(solo()?"加入比较":"换 B");
  }
  function target(el, title, rows = [], fn, hint="") {
    if (hint) el.attr("aria-description",hint);
    const show=ev=>JV.tip.show(ev,title,[{label:"",rows}],hint);
    if (fn)
      el.classed("clickable", true)
        .attr("tabindex", 0)
        .attr("role", "button")
        .attr("aria-label", title)
        .on("click", fn)
        .on("keydown", (e) => {
          if ([" ", "Enter"].includes(e.key)) {
            e.preventDefault();
            fn(e);
          }
        });
    return el
      .on("focus.tip", function () {
        if (!this.matches(":focus-visible")) return;
        const p = this.getBoundingClientRect();
        show({ clientX: p.left + p.width / 2, clientY: p.top + p.height / 2 });
      })
      .on("blur.tip", JV.tip.hide)
      .on("pointerenter.tip", show)
      .on("pointermove.tip", JV.tip.move)
      .on("pointerleave.tip", JV.tip.hide);
  }
  const mini = (draw) => Object.assign(h(".mini"), { draw });
  function plot(el, draw, label) {
    const w = el.clientWidth,
      H = el.clientHeight;
    if (!w || !H) return;
    const g = d3.select(el).append("svg").attr("viewBox", [0, 0, w, H]).attr("aria-label", label);
    draw(g, w, H);
  }
  const stage = document.querySelector("#studio");
  function screen({ title, subtitle, tools = [], filters, views, legend, guide, guideExtra, pointPick, draw, side, foot, more, rails }) {
    Studio.closeTerm();
    const graph = h(".plot");
    const region = rails ? h(".plot-rails",null,rails[0],graph,rails[1]) : graph;
    const main = h(
      ".canvas",
      null,
      h(
        ".heading",
        null,
        h("div", null, h("h1", null, title, Studio.question(title)), h("p", null, subtitle)),
        h(".actions", null, tools),
      ),
      filters,
      h(".tabline", null, views, h("span.hint", null, legend)),
      region,
      h(".foot", null, h("div", null, foot), more),
    );
    const right = h("aside.inspector", { "aria-label": "选择与详情" }, side);
    stage.replaceChildren(main, right);
    if (views?.classList?.contains("tabs") && (["atlas","overview","data","lens","crystal","quotes","pay","jobs","cohire"].includes(s.scene) || s.scene==="check"&&s.test==="1")) {
      const head=main.querySelector(".heading>div"),heading=head.querySelector("h1");
      const titleLine=h(".ra-head",null,heading);
      const modes=h(".ra-modes");
      head.prepend(titleLine);
      main.classList.add("ra-main");
      for(const el of [...views.children]){
        if(el.classList.contains("field")){titleLine.append(el);continue}
        if(el.getAttribute("aria-pressed")==="true")continue;
        el.classList.add("ra-route");
        modes.append(el);
      }
      if(modes.childElementCount)titleLine.append(modes);
      if(legend)head.querySelector("p").append(typeof legend==="string"?" · "+legend:legend);
      main.querySelector(".tabline").remove();
    }
    const bar = Studio.prepare(graph, guide, guideExtra);
    if (pointPick) {
      const fields=stage.querySelector(".compare-pair");
      bar.querySelector(".encoding").prepend(Studio.assign(fields,pointPick));
    }
    graph.guide=bar;
    region.before(bar);
    for (const el of right.querySelectorAll(".mini")) plot(el, el.draw, "分布对比");
    plot(graph, draw, title);
    if (s.scene === "jobs" && s.jview === "ring") Studio.inspectTower();
    Studio.setup(graph, draw);
  }
  function pages(rows, n, selected = []) {
    const total = Math.ceil(rows.length / n),
      i = Math.min(+s.page, Math.max(total - 1, 0)),
      start = i * n;
    const turn = (delta) => keep({ page: String(i + delta) });
    const pager =
      total < 2
        ? null
        : h(
            ".pager",
            null,
            selected.map((id, slot) => {
              const pos = rows.findIndex(r => (r.id ?? r.name) === id);
              const page = Math.floor(pos / n);
              if (pos < 0 || page === i) return null;
              const title = "定位 " + "AB"[slot] + " · " + id + "（第 " + (pos + 1) + " 行）";
              return btn(["AB"[slot], icon("arrow")], () => turn(page-i),
                "locate." + (slot ? "b" : "a") + (page < i ? ".back" : ""), {title,"aria-label":title});
            }),
            start + 1 + "–" + Math.min(start + n, rows.length) + " / " + rows.length,
            ib("prev", "上一页", () => turn(-1), { disabled: !i }),
            ib("next", "下一页", () => turn(1), { disabled: i === total - 1 }),
          );
    return { rows: rows.slice(start, start + n), pager };
  }
  const sheet = document.querySelector("#sheet");
  const close = () => sheet.close();
  function open(title, ...children) {
    JV.tip.hide();
    sheet.replaceChildren(
      h(".row", null, h("h2", { id: "sheetTitle" }, title), ib("close", "关闭", close)),
      h(".stack", null, children),
    );
    sheet.showModal();
    sheet.scrollTop = 0;
  }
  sheet.onclick = (e) => {
    if (
      e.target === sheet &&
      !(
        e.clientX > sheet.getBoundingClientRect().left &&
        e.clientX < sheet.getBoundingClientRect().right &&
        e.clientY > sheet.getBoundingClientRect().top &&
        e.clientY < sheet.getBoundingClientRect().bottom
      )
    )
      close();
  };
  const item = (t, fn) =>
    btn(
      [t, icon("next")],
      () => {
        close();
        fn();
      },
      "item",
    );
  window.Studio = {
    h,
    s,
    D,
    int,
    num,
    pct,
    signed,
    css,
    btn,
    ib,
    icon,
    jump,
    control,
    val,
    select,
    tabs,
    set,
    keep,
    pick, choose, solo, selected, cancelCompare, pickHint,
    pair,
    duos,
    grid,
    txt,
    target,
    mini,
    screen,
    pages,
    open,
    close,
    item,
    a: "var(--a)",
    b: "var(--b)",
    ink: "var(--ink)",
    soft: "var(--soft)",
    blue: "var(--blue)",
    shade: "var(--grid)",
    E: JOBVIS_EXPLORE,
    X: JOBVIS_CHECK,
    F: JV.fams,
    A: JV.A,
  };
})();
