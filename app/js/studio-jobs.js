/* Family relationships share a distance matrix and the same ordered pair. */
(function () {
  "use strict";
  const {
    s,
    h,
    F,
    D,
    A,
    E,
    select,
    btn,
    jump,
    txt,
    grid,
    target,
    mini,
    tabs,
    pair,
    set,
    keep,
    pick,
    int,
    num,
    signed,
    pct,
    pages,
    screen,
    val,
    ink,
    a,
    b,
    soft,
    shade,
    blue,
    css,
    open,
    item,
  } = Studio;
  const J = window.JOBVIS_ENTERPRISE_TITLES;
  const action = (id) => (ev) => pick(id, ev);
  const tone = (id) => (id === s.fam ? a : !Studio.solo() && id === s.fam2 ? b : null);
  const chosen = () => [s.fam, s.fam2].map((id) => JV.fam.get(id));
  function views() {
    const active=s.scene==="cohire"?"cohire":s.jview;
    return tabs([["matrix","差异矩阵"],["ring","近邻弦环"],["titles","具体职位"],
      ["cohire","企业共招"],["sets","多族组合"]],active,
      k=>{
        if (k===active) return;
        if (k==="cohire") set({scene:k,cfocus:"all",cbox:"",cside:"all"});
        else set({scene:"jobs",jview:k});
      });
  }
  const point = (g, x, y, r, c) => g.append("circle").attr("cx", x).attr("cy", y).attr("r", r).attr("fill", c);
  const label = (g, x, y, t, c, size = 14, anchor = "middle") =>
    txt(g, x, y, t, c, anchor, size, 650)
      .attr("paint-order", "stroke")
      .attr("stroke", "var(--bg)")
      .attr("stroke-width", 4);
  function axes(g, w, H, x, y, xlabel, ylabel, xFormat = (v) => v, yFormat = (v) => v) {
    const small = w < 480,
      fs = small ? 11 : Math.min(17, w / 55);
    const [l, r] = x.range(),
      [bottom, top] = y.range();
    let ticks = x.ticks(small ? 4 : 8);
    if (x.base) {
      ticks =
        Studio.current().k === 1
          ? small
            ? [1, 5, 10, 50, 100]
            : [1, 2, 5, 10, 20, 50, 100]
          : d3.ticks(...x.domain(), small ? 5 : 12);
      let prev = -Infinity;
      ticks = ticks.filter((t) => {
        if (x(t) - prev < (small ? 25 : 37)) return false;
        prev = x(t);
        return true;
      });
    }
    for (const t of ticks) {
      grid(g, x(t), top, x(t), bottom, shade).attr("stroke-dasharray", "3 4");
      txt(g, x(t), bottom + fs * 1.3, xFormat(t), soft, "middle", fs);
    }
    for (const t of y.ticks(7)) {
      grid(g, l, y(t), r, y(t), t === 0 ? soft : shade);
      txt(g, l - 9, y(t), yFormat(t), soft, "end", fs);
    }
    txt(g, l, 16, ylabel, ink, "start", Math.max(12, fs));
    txt(g, (r + l) / 2, H - 10, xlabel, ink, "middle", Math.max(12, fs));
  }
  let monthly;
  function getTower(f) {
    if (!monthly) {
      const d = Studio.decode();
      monthly = F.map(() => ({ edu: Array(7).fill(0), exp: Array(7).fill(0), n: 0 }));
      for (let i = 0; i < E.n; i++) {
        if (!d.m[i]) continue;
        const t = monthly[d.f[i]];
        t.edu[d.e[i]]++;
        t.exp[d.x[i]]++;
        t.n++;
      }
      for (const t of monthly) for (const k of ["edu", "exp"]) t[k] = t[k].map((v) => v / t.n);
    }
    return monthly[f.i];
  }
  function glyph(g, f, z, col, right = col) {
    const { edu, exp } = getTower(f);
    const both = [edu, exp];
    both.forEach((dist, j) =>
      dist.forEach((v, i) => {
        const len = z * v;
        grid(
          g,
          0,
          (3 - i) * z * 0.108,
          j ? len : -len,
          (3 - i) * z * 0.108,
          j ? right : col,
          Math.max(1, z * 0.077),
        ).attr("opacity", 0.52 + i * 0.08);
      }),
    );
    grid(g, 0, -z * 0.4, 0, z * 0.4, col, 0.75);
  }
  function ring(g, w, H) {
    const r = Math.min(w, H) / 2 - (w < 500 ? 32 : 44),
      cx = w / 2,
      cy = H / 2,
      R = r * 0.73;
    const weights = JV.weights();
    const order = F.slice().sort((u, v) => u.type.localeCompare(v.type) || u.sal[1] - v.sal[1]);
    const pt = (f, rad = R) => {
      const theta = (Math.PI * 2 * order.indexOf(f)) / F.length - Math.PI / 2;
      return [cx + rad * Math.cos(theta), cy + rad * Math.sin(theta), theta];
    };
    const families = Array.from(new Set(order.map((f) => f.type)));
    const palette = families.map(Studio.typeColor);
    const curve = (u, v) => {
      const [x, y] = pt(u),
        [xx, yy] = pt(v);
      return `M${x},${y} Q${cx},${cy} ${xx},${yy}`;
    };
    const defs = g.append("defs");
    const gradient = defs.append("linearGradient").attr("id", "ab");
    gradient.append("stop").attr("stop-color", css("a"));
    gradient.append("stop").attr("offset", "100%").attr("stop-color", css("b"));
    for (const [idx, t] of families.entries()) {
      const start = order.findIndex((f) => f.type === t),
        length = order.filter((f) => f.type === t).length;
      const arc = d3
        .arc()
        .innerRadius(R + 6)
        .outerRadius(R + 10)
        .startAngle(((start - 0.36) * Math.PI * 2) / F.length)
        .endAngle(((start + length - 0.64) * Math.PI * 2) / F.length);
      g.append("path")
        .attr("transform", `translate(${cx},${cy})`)
        .attr("d", arc())
        .attr("fill", palette[idx % 6])
        .attr("data-type", t)
        .attr("opacity", 0.6);
    }
    const visible = new Set();
    for (const u of order) {
      for (const { f: v } of A.neighbors(u.id, weights).slice(0, 3)) {
        const key = [u.id, v.id].sort().join();
        if (visible.has(key)) continue;
        visible.add(key);
        g.append("path").attr("d", curve(u, v)).attr("stroke", blue).attr("fill", "none").attr("opacity", 0.105);
      }
    }
    const show = new Map();
    for (const u of chosen()) {
      for (const { f: v, d } of A.neighbors(u.id, weights).slice(0, 5)) {
        show.set(v.id, tone(v.id) || tone(u.id));
        const path = g
          .append("path")
          .attr("d", curve(u, v))
          .attr("fill", "none")
          .attr("stroke", tone(u.id))
          .attr("stroke-width", 1.8)
          .attr("opacity", 0.87);
        const hit=path.clone().attr("stroke-width",10).attr("opacity",0);
        path.clone().attr("pointer-events", "none").attr("stroke-width", 6).attr("opacity", 0.1);
        // A highlighted edge denotes a pair, unlike a single node.
        const choose=()=>keep(u.id===s.fam ? {fam2:v.id} : {fam:v.id,titleId:""});
        target(hit.attr("class","near-edge"),u.id+" × "+v.id,[["综合差异度",num(d,4)]],choose);
      }
    }
    const [u, v] = chosen();
    const line = g
      .append("path")
      .attr("d", curve(u, v))
      .attr("stroke", "url(#ab)")
      .attr("stroke-width", 2)
      .attr("fill", "none")
      .attr("stroke-dasharray", "5 5");
    const glow = g.append("g").attr("pointer-events", "none");
    order.forEach((f, i) => {
      const [x, y, theta] = pt(f),
        highlight = tone(f.id),
        color = highlight || show.get(f.id) || soft;
      const node = g.append("g").attr("data-id", f.id).attr("data-type", f.type);
      const [px, py] = pt(f, R + 12 + r * 0.059);
      const hit = node.append("g").attr("transform", `translate(${cx},${cy})`);
      hit
        .append("path")
        .attr(
          "d",
          d3
            .arc()
            .innerRadius(R - 8)
            .outerRadius(r + 4)
            .startAngle(((i - 0.5) * Math.PI * 2) / F.length)
            .endAngle(((i + 0.5) * Math.PI * 2) / F.length)(),
        )
        .attr("fill", "transparent");
      const bar = node.append("g").attr("transform", `translate(${px},${py}) rotate(${(theta * 180) / Math.PI})`);
      glyph(bar, f, Math.max(11, r * 0.113), highlight || palette[families.indexOf(f.type) % 6]);
      point(node, x, y, highlight ? 5 : show.has(f.id) ? 3.5 : 2.1, color);
      const [lx, ly] = pt(f, r * 0.963);
      if (r > 195 || highlight || i % 2 === 0)
        txt(node, lx, ly, f.id, color, "middle", Math.max(9, Math.min(17, r * 0.048)), highlight ? 700 : 500).attr(
          "transform",
          `rotate(${(theta * 180) / Math.PI + (Math.cos(theta) < 0 ? 180 : 0)} ${lx} ${ly})`,
        );
      target(
        node,
        f.label,
        [
          ["类型", f.type],
          ["月薪中位数", num(JOBVIS_JOBS_PROFILE.families[f.id].sal[1]) + " 千元"],
          ["最近职位族", A.neighbors(f.id, weights)[0].f.id],
        ],
        action(f.id), Studio.pickHint(f.id),
      );
      node
        .on("pointerenter.highlight focus.highlight", () => {
          inspectTower(f);
          glow.selectAll("*").remove();
          const neighbors = A.neighbors(f.id, weights).slice(0, 5);
          const connected = new Set([f.id, ...neighbors.map((d) => d.f.id)]);
          g.classed("tracing", true);
          g.selectAll("g[data-id]")
            .classed("quiet", function () {
              return !connected.has(this.dataset.id);
            })
            .classed("neighbor", function () {
              return connected.has(this.dataset.id);
            });
          for (const { f: other } of neighbors)
            glow
              .append("path")
              .attr("d", curve(f, other))
              .attr("stroke", ink)
              .attr("stroke-width", 1.4)
              .attr("fill", "none");
        })
        .on("pointerleave.highlight blur.highlight", () => {
          inspectTower();
          g.classed("tracing", false);
          g.selectAll("g[data-id]").classed("quiet neighbor", false);
          glow.selectAll("*").remove();
        });
    });
    for (const [i, t] of families.entries()) {
      const start = order.findIndex((f) => f.type === t),
        count = order.filter((f) => f.type === t).length;
      const mid = ((start + (count - 1) / 2) * 2 * Math.PI) / F.length - Math.PI / 2,
        reverse = Math.sin(mid) > 0;
      const span = ((count - 0.32) * Math.PI) / F.length;
      const color = palette[i],
        tag = g.append("g").attr("data-type", t).attr("class", "ring-title");
      const arc = (radius, back = false) => {
        const p = d3.path();
        p.arc(cx, cy, radius, mid + (back ? span : -span), mid + (back ? -span : span), back);
        return p.toString();
      };
      const rad = r + (w < 500 ? 18 : 26),
        textRadius = rad + (reverse ? 5 : -5);
      const key = "ring-segment-" + i;
      defs.append("path").attr("id", key).attr("d", arc(textRadius, reverse));
      tag
        .append("path")
        .attr("d", arc(rad))
        .attr("fill", "none")
        .attr("stroke", color)
        .attr("stroke-width", w < 500 ? 16 : 24)
        .attr("opacity", 0.115);
      tag
        .append("path")
        .attr("d", arc(rad + (w < 500 ? 9 : 13)))
        .attr("fill", "none")
        .attr("stroke", color)
        .attr("stroke-width", 2);
      const title =
        (w < 620 ? t.replace("行业专属·", "专·").replace("跨行业·", "跨·").replace(/型$/, "") : t) + " · " + count;
      tag
        .append("text")
        .attr("fill", color)
        .attr("font-weight", 660)
        .attr("font-size", Math.min(w < 500 ? 11 : 16, (textRadius * 2 * span - 4) / (title.length - 0.8)))
        .append("textPath")
        .attr("href", "#" + key)
        .attr("startOffset", "50%")
        .attr("text-anchor", "middle")
        .text(title);
      tag
        .on("pointerenter", () =>
          g.selectAll("[data-type]").classed("muted-mark", function () {
            return this.dataset.type !== t;
          }),
        )
        .on("pointerleave", () => g.selectAll("[data-type]").classed("muted-mark", false));
    }
  }
  function inspectTower(f) {
    const panel = document.querySelector(".tower-detail");
    if (!panel) return;
    const family = f || JV.fam.get(s.slot === "b" ? s.fam2 : s.fam);
    const { edu, exp, n } = getTower(family);
    const bar = (value, color) =>
      h(".tower-rail", null, h("i", { style: "width:" + value * 100 + "%;background:" + color }));
    const rows = d3
      .range(7)
      .reverse()
      .map((i) =>
        h(
          ".tower-line",
          null,
          h("span", null, JV.EDU[i].replace("学历不限", "不限")),
          h("b", null, pct(edu[i])),
          bar(edu[i], blue),
          bar(exp[i], "var(--lilac)"),
          h("b", null, pct(exp[i])),
          h("span", null, JV.EXP[i].replace("经验不限", "不限")),
        ),
      );
    panel.querySelector(".tower-body").replaceChildren(...rows);
    panel.querySelector(".tower-n").textContent = (f?"预览 ":s.slot.toUpperCase()+" · ") + family.id + " · " + int(n) + " 条";
  }
  function towerDetail() {
    return h(".section.tower-detail",null,
      h(".row.tower-legend", null, h("b", null, "学历 ←"), h("span.tower-n"), h("b", null, "→ 经验")),
      h(".tower-body"));
  }
  Studio.inspectTower = inspectTower;
  function matrix(g, w, H) {
    const ws = JV.weights(),
      M = A.combine(ws).M,
      byType = s.matrixOrder === "type",
      ref = s.matrixOrder==="b" ? s.fam2 : s.fam,
      order = byType
        ? F.slice()
            .sort((p, q) => p.type.localeCompare(q.type) || p.sal[1] - q.sal[1])
            .map((f) => f.i)
        : [JV.fam.get(ref).i, ...A.neighbors(ref,ws).map(({f})=>f.i)];
    const room = byType && w-H>=105;
    const z = (Math.min(w, H) - 43) / F.length,
      left = (w - z * F.length) / 2 + 19 + (room?Math.min(65,(w-H)/2-5):0),
      top = 34;
    const scale = d3
      .scaleSequential(d3.interpolateRgbBasis([css("side"), css("blue"), css("b")]))
      .domain([0, d3.max(M)]);
    const ids = order.map((i) => F[i].id);
    g.node().matrixLayout = {
      left,
      top,
      dx: z,
      dy: z,
      rows: ids,
      cols: ids,
      value: (u, v) => {
        const value = M[order[u] * F.length + order[v]];
        return [value, scale(value)];
      },
    };
    const rows = g.append("g");
    order.forEach((i, u) => {
      const y = top + u * z;
      if (z >= 12 || u % Math.ceil(12 / z) === 0 || tone(F[i].id)) {
        const c = tone(F[i].id) || soft;
        txt(g, left - 6, y + z / 2, F[i].id, c, "end", Math.min(14, Math.max(10, z * 0.88)));
        txt(g, left + u * z + z * 0.5, top - 6, F[i].id, c, "start", Math.min(14, Math.max(10, z * 0.88))).attr(
          "transform",
          `rotate(-90 ${left + u * z + z * 0.5} ${top - 6})`,
        );
      }
      order.forEach((j, v) => {
        rows
          .append("rect")
          .attr("x", left + v * z)
          .attr("y", y)
          .attr("height", z - 0.4)
          .attr("width", z - 0.4)
          .attr("fill", i === j ? "var(--grid)" : scale(M[i * F.length + j]));
      });
    });
    if (byType) {
      let start = 0;
      for (const [type, items] of d3.groups(
        order.map((i) => F[i]),
        (r) => r.type,
      )) {
        const y = top + start * z,
          x = left + start * z,
          length = z * items.length,
          col = Studio.typeColor(type),
          mid = y + length / 2;
        grid(g, left - 33, y + 1, left - 33, y + length - 1, col, 3);
        grid(g, x + 1, 2, x + length - 1, 2, col, 3);
        if (start) {
          grid(g, left, y, left + z * F.length, y, css("bg"), 2);
          grid(g, x, top, x, top + z * F.length, css("bg"), 2);
        }
        if (room) {
          const sz = Math.min(15, (left - 47) / type.length);
          txt(g, left - 44, mid-9, type, col, "end", sz, 650);
          txt(g, left - 44, mid+10, items.length + " 族", soft, "end", 12, 520);
        }
        start += items.length;
      }
    }
    g.selectAll("line").attr("data-band", "family").attr("pointer-events", "none");
    g.selectAll("text").classed("matrix-name", true);
    const outline = (x, y, c) =>
      g
        .append("rect")
        .attr("x", left + x * z)
        .attr("y", top + y * z)
        .attr("height", z)
        .attr("width", z)
        .attr("fill", "none")
        .attr("stroke", c)
        .attr("stroke-width", 2.3)
        .attr("pointer-events", "none");
    const [u, v] = chosen().map((f) => order.indexOf(f.i));
    outline(v, u, a);
    outline(u, v, b);
    const hi = g.append("g").attr("pointer-events", "none");
    // A neighbor is a real matrix cell. Preview both symmetric positions without
    // changing the selected pair or re-sorting either axis.
    const preview=g.append("g").attr("class","neighbor-preview").attr("pointer-events","none");
    for(const button of document.querySelectorAll(".neighbor-pick")){
      const highlight=()=>{
        preview.selectAll("*").remove();
        const i=ids.indexOf(ref),j=ids.indexOf(button.dataset.other);
        const c=s.matrixOrder==="b"?b:a;
        for(const [row,col] of [[i,j],[j,i]]) {
          preview.append("rect").attr("x",left+col*z).attr("y",top+row*z)
            .attr("width",z).attr("height",z).attr("fill",c).attr("fill-opacity",.35)
            .attr("stroke",ink).attr("stroke-width",2);
        }
        const row=s.matrixOrder==="b"?j:i, col=s.matrixOrder==="b"?i:j;
        grid(preview,left,top+(row+.5)*z,left+(col+.5)*z,top+(row+.5)*z,c,1.6);
        grid(preview,left+(col+.5)*z,top,left+(col+.5)*z,top+(row+.5)*z,c,1.6);
      };
      const clear=()=>preview.selectAll("*").remove();
      button.addEventListener("pointerenter",highlight);
      button.addEventListener("pointerleave",clear);
      button.addEventListener("focus",highlight);
      button.addEventListener("blur",clear);
    }
    const pos = (e) => {
      const [x, y] = d3.pointer(e, g.node());
      return [y - top, x - left].map((d) => F[order[Math.floor(d / z)]]);
    };
    rows
      .style("cursor", "crosshair")
      .on("pointermove", (e) => {
        const [p, q] = pos(e);
        if (!p || !q) return;
        hi.selectAll("*").remove();
        const x = left + z * (order.indexOf(q.i) + 0.5),
          y = top + z * (order.indexOf(p.i) + 0.5);
        grid(hi, x, top, x, top + z * F.length, ink);
        grid(hi, left, y, left + z * F.length, y, ink);
        JV.tip.show(e, p.id + " × " + q.id, [
          {
            label: "综合差异度 " + num(A.pair(M, p.id, q.id), 4),
            rows: [
              [p.id, p.type],
              [q.id, q.type],
              ...A.DIMS.map((d) => [d.name, num(A.pair(A.tv[d.key], p.id, q.id), 4)]),
            ],
          },
        ]);
      })
      .on("pointerleave", () => {
        hi.selectAll("*").remove();
        JV.tip.hide();
      })
      .on("click", (e) => {
        const [p, q] = pos(e);
        if (!p || !q || p===q) return;
        // 点击参照族所在的首行或首列时，保持参照族和矩阵顺序。
        const swap=(s.matrixOrder==="a" && q.id===ref) || (s.matrixOrder==="b" && p.id===ref);
        set(swap ? {fam:q.id,fam2:p.id} : {fam:p.id,fam2:q.id});
      });
  }
  function nearest() {
    const reverse = s.jview === "matrix" ? s.matrixOrder==="b" : s.slot==="b";
    const ref = reverse ? s.fam2 : s.fam;
    const other = reverse ? s.fam : s.fam2;
    return h(".distance-near",null,
      h("b."+(reverse?"b":"a"),null,ref+" 近邻 → "+(reverse?"A":"B")),
      h(".neighbor-list",null,A.neighbors(ref,JV.weights()).slice(0,5).map(({f,d})=>
        btn([h("b",null,f.id),s.jview==="matrix"?h("span.neighbor-name",null,JV.names.familyAlias(f.id)):null,h("span",null,num(d,4))],
          ()=>keep(reverse?{fam:f.id,titleId:""}:{fam2:f.id}),
          "neighbor-pick"+(f.id===other?(reverse?".a":".b"):""),
          {"data-other":f.id,title:JV.names.family(f.id),"aria-label":"选 "+f.id+" 对照 "+ref+"，差异 "+num(d,4)}))));
  }
  function detailSide() {
    const w = JV.weights(),
      dist = A.pair(A.combine(w).M, s.fam, s.fam2);
    const total=d3.sum(w);
    const status=h("span.hint",{"aria-live":"polite"},w[4]?"地域受查询段覆盖影响":"地域默认不计入");
    const lines=A.DIMS.map(({key,name,desc},i)=>{
      const raw=A.pair(A.tv[key],s.fam,s.fam2);
      const value=raw*w[i]/total;
      const out=h("output",null,String(w[i]));
      const slider=h("input",{type:"range",min:0,max:5,step:w[i]%0.25 ? 0.01 : 0.25,value:w[i],
        "aria-label":name+"权重",title:desc,
        oninput:e=>{out.value=e.target.value;},
        onchange:e=>{
          const next=w.slice();
          next[i]=Number(e.target.value);
          if(!d3.sum(next)){
            out.value=e.target.value=w[i];
            status.textContent="至少保留一项非零权重";
            return;
          }
          keep({w:next.join(",")});
        }});
      return h(".weight-line",null,h("label",null,name,slider,out),
        h(".weight-share",{title:name+"原始距离 "+num(raw,4)+" · 贡献占比 "+pct(dist?value/dist:0)},
          h("div",null,h("i",{style:"width:"+100*value/(dist||1)+"%"})),
          h("span",null,w[i]?num(value,4):"—")));
    });
    return [
      ...pair(),
      h(".section.stack.distance-dims",null,
        h(".row.distance-stat",null,
          h("h3",null,"综合差异度",Studio.question("综合差异度")),
          h("strong.a",null,num(dist,4))),
        h(".weight-line.hint",null,h("span",null,"维度权重"),h("span",null,"加权贡献")),
        lines,
        h(".row",null,status,btn("恢复基准",()=>keep({w:JV.baseWeights}),"link",{disabled:s.w===JV.baseWeights}))),
      Studio.evidence.preview(),
      s.jview === "matrix" ? nearest() : towerDetail(),
    ];
  }
  function jobs() {
    if (s.jview === "sets") return Studio.intersections(views());
    if (s.jview === "titles") return titles();
    const matrixOn = s.jview === "matrix";
    screen({
      title: matrixOn ? "差异矩阵" : "职位弦环",
      subtitle: "核心城市月薪　 ·　 " + int(D.meta.n_distance) + " 条记录",
      tools: [
        ...(matrixOn
          ? [
              select(
                "矩阵顺序",
                [
                  ["type", "按职位类型"],
                  ["a", "距 A 由近到远"],
                  ["b", "距 B 由近到远"],
                ],
                s.matrixOrder,
                (matrixOrder) => keep({ matrixOrder }),
              ),
            ]
          : []),
      ],
      views: views(),
      legend: matrixOn
        ? s.matrixOrder === "type" ? "点交叉格选两族 · 同色边线为同类型"
          : "按距 "+(s.matrixOrder==="b"?s.fam2:s.fam)+" 由近到远 · 点首行换对照"
        : "点弦选两族 · 悬停看门槛",
      pointPick:!matrixOn,
      draw: matrixOn ? matrix : ring,
      side: detailSide(),
      foot:matrixOn ? "悬停近邻预览对应格 · 点选换对照" : nearest(),
      more: btn(
        "读图说明",
        () =>
          open(
            "如何读职位关系",
            h(
              "p",
              null,
              "弦环按职位类型相邻排列。亮线连接 A 和 B 各自的五个近邻，虚线连接当前两族。点亮线直接比较两端。点近邻会保留参照族，换另一族。圆周位置只用于分组，弦长不表示差异。外圈小条从低到高表示门槛等级，左侧为学历，右侧为经验，条宽对应各自占比。",
            ),
            h(
              "p",
              null,
              "矩阵按职位类型分块，块内按月薪中位数升序。悬停近邻可定位对称格。也可按与 A 或 B 的综合差异排列，两轴同步排序。按距离排序时，点首行或首列只换对照族。悬停查看原始距离，点其他交叉格同时选择行和列。",
            ),
            h(
              "p",
              null,
              "每个维度的总变差距离等于各档占比差绝对值之和的一半。调节右栏权重并松开滑块，主图与近邻同步更新。贡献条表示该维加权距离占综合差异度的比例。地域受采集范围影响，默认不计入。四维等权时直接使用分析表的结果。原始分布保留有限小数，分项合计可能有末位误差。",
            ),
          ),
        "link",
      ),
    });
  }
  const answerCases = new Map([["63c630be","甲"],["df25af9b","乙"],["4453098d","丙"]]);

  function citySummary(t) {
    const counts = J.cities.map((city,i) => ({
      city, n: d3.sum(Object.values(t.segments),seg => seg.cities[i] ?? 0)
    }));
    const peak = d3.max(counts, d => d.n);
    const first = counts.filter(d => d.n === peak);
    return (first.length > 1 ? first.length + " 城并列" : first[0].city) + " · " + pct(peak / t.n);
  }

  function titles() {
    const geometric = s.titlePay === "gmean",
      amount = (t) => (geometric ? t.gmean : t.sal[1]),
      metric = geometric ? "几何均值" : "中位数";
    const rows = J.titles,
      focus = rows.filter((t) => t.fam === s.fam).sort((x, y) => y.n - x.n);
    const f = focus.find((t) => t.id === s.titleId) || focus[0];
    const choose = (t) => keep({ fam: t.fam, titleId: t.id });
    const examples = Array.from(answerCases, ([id, label]) => {
      const t = rows.find(row => row.id === id);
      return [id, "答卷中的职位" + label + "　" + id + " · " + t.fam];
    });
    const draw = (g, w, H) => {
      const x = d3.scaleLog(
          [Math.min(1, d3.min(rows, amount) * 0.96), Math.max(100, d3.max(rows, amount) * 1.04)],
          [50, w - 20],
        ),
        y = d3.scaleLinear([0, 1], [H - 57, 48]);
      const factor = Studio.rescale(x, y);
      axes(
        g,
        w,
        H,
        x,
        y,
        "月薪" + metric + " · 千元 / 月",
        "本科及以上占比",
        (d) => d,
        (p) => pct(p, 0),
      );
      const r = d3.scaleSqrt([0, d3.max(rows, (t) => t.n)], [2 * factor, Math.min(14, w / 60) * factor]);
      const inFrame = (t) =>
        x(amount(t)) >= 50 && x(amount(t)) <= w - 20 && y(t.bachelor) >= 48 && y(t.bachelor) <= H - 57;
      for (const t of [...rows].sort((p, q) => Number(!!tone(p.fam)) - Number(!!tone(q.fam)))) {
        if (!inFrame(t)) continue;
        const c = tone(t.fam) || blue;
        const circle = point(g, x(amount(t)), y(t.bachelor), r(t.n), c)
          .datum({ ...t, median: t.sal[1], type: t.fam })
          .classed("scatter-dot", true)
          .attr("fill-opacity", tone(t.fam) ? 0.85 : 0.18)
          .attr("stroke", c)
          .attr("stroke-opacity", tone(t.fam) ? 1 : 0.36);
        target(
          circle,
          t.id + " · " + t.fam,
          [
            ["记录", int(t.n)],
            ["归入 " + t.fam, pct(Studio.evidence.purity[t.id][0] / t.n)],
            ["本科及以上", pct(t.bachelor)],
            ["职位画像", JV.names.familyAlias(t.fam)],
            ["月薪中位数", num(t.sal[1], 2) + " 千元"],
            ["几何均值", num(t.gmean, 2) + " 千元"],
            ["报价中点为半千整数倍", pct(t.half / t.n)],
          ],
          () => choose(t),
        );
      }
      const data = rows.map((t) => ({ ...t, median: t.sal[1], type: t.fam }));
      Studio.exploreDots(
        g,
        x,
        y,
        data.filter(inFrame),
        (t) => t.id,
        s.titlePay,
        metric + " · 千元",
        choose,
        [s.fam, s.fam2],
        [a, b],
        data,
        true,
      );
      if (f && inFrame(f)) {
        const xx = x(amount(f)),
          yy = y(f.bachelor);
        point(g, xx, yy, r(f.n) + 4, "none")
          .attr("stroke", ink)
          .attr("stroke-width", 2)
          .attr("pointer-events", "none");
        label(g, xx + (xx > w * 0.65 ? -16 : 16), yy - 14, f.id, ink, 14, xx > w * 0.65 ? "end" : "start");
      }
    };
    screen({
      title: "具体职位",
      subtitle: "核心城市月薪　 ·　 " + int(rows.length) + " 个高频职位 · 无技能文本",
      views: views(),
      tools: [
        select(
          "职位薪资统计量",
          [
            ["gmean", "几何均值"],
            ["median", "中位数"],
          ],
          s.titlePay,
          (titlePay) => set({ titlePay }),
        ),
      ],
      draw,
      side: [
        ...pair(),
        ...(f
          ? [
              select(
                "答卷示例及 A 组的高频职位",
                [...examples, ...focus.filter(t => !answerCases.has(t.id)).map(t => [t.id, t.id + "　" + t.n + " 条"])],
                f.id,
                id => choose(rows.find(t => t.id === id)),
              ),
              h(
                ".stack",
                null,
                val(
                  h("span", null, "月薪中位 / 几何均值", Studio.question("几何均值")),
                  num(f.sal[1], 2) + " / " + num(f.gmean, 2) + " 千元",
                ),
                Studio.evidence.titleShare(f),
                val("四分位区间", f.sal[0] + " – " + f.sal[2] + " 千元"),
                val("主要行业", f.industry),
                val("本科及以上", pct(f.bachelor)),
                val("记录最多的城市", citySummary(f)),
                h("p", null, (f.low ? "样本较少。" : "") + "按最常出现的职位组归类。城市占比受采集范围影响。"),
                Studio.reviewLink(f.id),
              ),
              Studio.requirements(f.tower, getTower(JV.fam.get(s.fam2)), false,
                h("span",null,h("span.a",null,"所选编码")," / ",h("span.b",null,s.fam2+" 全族"))),
            ]
          : [h("p", null, "A 暂无符合条件的高频职位，点选图中的其他职位。")]),
        h(".row.profile-next",null,
          btn("比较新人机会",()=>set({scene:"check",test:"1"}),"link"),
          btn("比较薪酬门槛",()=>set({scene:"pay",payView:"grid",heat:"share",pfam:"1"}),"link")),
      ],
      foot:
        rows.filter((t) => Number.isInteger(t.sal[1] * 2)).length + " 个职位中位数落在半千刻度 · 拖框或 Ctrl 多选",
      more: btn(
        "查看报价",
        () =>
          open(
            "高频职位 · 报价分布",
            h(
              "p",
              null,
              "仅使用核心城市可归族月薪报价。上下限中点用于折算月薪。几何均值为各条中点取对数后的均值再取指数，不能代表实际发薪。",
            ),
            val(
              "不同中位数 / 不同几何均值",
              new Set(rows.map((t) => t.sal[1])).size + " / " + new Set(rows.map((t) => t.gmean)).size,
            ),
            ...(f
              ? [
                  h("h3", null, f.id + " · 最常见的报价区间"),
                  val("整千上下限 / 半千刻度中点", pct(f.whole / f.n) + " / " + pct(f.half / f.n)),
                  ...f.offers.map(([lo, hi, n]) =>
                    val(lo + "–" + hi + " 千元 · 中点 " + (lo + hi) / 2, n + " 条 · " + pct(n / f.n)),
                  ),
                  h("h3", null, "相同中位数 · 按几何均值排序"),
                  ...rows
                    .filter((t) => t.sal[1] === f.sal[1])
                    .sort((p, q) => q.gmean - p.gmean)
                    .map((t) => item(t.id + " · " + t.fam + "　" + num(t.gmean, 2) + " 千元", () => choose(t))),
                ]
              : []),
          ),
        "link",
      ),
    });
  }
  function cohire() {
    const all = E.cohire,
      has = (p, id) => p.family_a === id || p.family_b === id,
      p = all.find((t) => has(t, s.fam) && has(t, s.fam2));
    const status = (d) => (d.shared > d.p95 ? "high" : d.shared < d.p05 ? "low" : "mid");
    const colors = { high: a, low: "var(--red)", mid: soft },
      color = (d) => colors[status(d)];
    const choose = (d) => keep(d.family_b === s.fam ? { fam2: d.family_a } : { fam: d.family_a, fam2: d.family_b });
    const box = s.cbox ? s.cbox.split(",").map(Number) : null;
    const include = (d) =>
      (s.cfocus !== "a" || has(d, s.fam)) &&
      (s.cside === "all" || status(d) === s.cside) &&
      (!box || (d.d_overall >= box[0] && d.d_overall <= box[2] && d.excess <= box[1] && d.excess >= box[3]));
    const score = (d) => (s.csort === "deficit" ? -d.excess : s.csort === "similar" ? -d.d_overall : d[s.csort]);
    const filtered = all.filter(include).sort((u, v) => score(v) - score(u));
    const draw = (g, w, H) => {
      const x = d3.scaleLinear([0, 0.8], [52, w - 19]),
        y = d3
          .scaleSymlog(
            d3.extent(all, (d) => d.excess),
            [H - 72, 50],
          )
          .constant(12);
      const factor = Studio.rescale(x, y);
      axes(
        g,
        w,
        H,
        x,
        y,
        "职位差异度 · 四维等权",
        "实际 − 置换均值（家）",
        (n) => num(n, Studio.current().k > 1.3 ? 2 : 1),
        (n) => signed(n, 0),
      );
      const xx = (d) => x(d.d_overall),
        yy = (d) => y(d.excess);
      const density = d3
        .contourDensity()
        .x(xx)
        .y(yy)
        .size([w, H])
        .bandwidth(w / 29)
        .thresholds(8)(filtered);
      g.selectAll("path")
        .data(density)
        .join("path")
        .attr("d", d3.geoPath())
        .attr("stroke", blue)
        .attr("stroke-opacity", 0.16)
        .attr("fill", blue)
        .attr("fill-opacity", 0.035);
      const r = d3.scaleSqrt([0, d3.max(all, (d) => d.shared)], [1.8, Math.min(14, w * 0.016)]);
      const onScreen = (t) => xx(t) >= 52 && xx(t) <= w - 19 && yy(t) >= 50 && yy(t) <= H - 72;
      const dots = all.filter(onScreen);
      for (const t of dots)
        point(g, xx(t), yy(t), r(t.shared) * factor, color(t))
          .attr("fill-opacity", 0.36)
          .attr("stroke", color(t))
          .attr("opacity", include(t) ? 0.82 : 0.055);
      const mark = g.append("g");
      function highlight(t) {
        mark.selectAll("*").remove();
        if (!onScreen(t)) return;
        const dir = xx(t) > w - 120 ? -1 : 1;
        point(mark, xx(t), yy(t), r(t.shared) * factor + 4, "none")
          .attr("stroke", ink)
          .attr("stroke-width", 2);
        label(
          mark,
          xx(t) + dir * 12,
          yy(t) - 18,
          t.family_a + " × " + t.family_b,
          ink,
          14,
          dir === 1 ? "start" : "end",
        );
      }
      highlight(p);
      const candidates = dots.filter(include);
      const data = d3.Delaunay.from(candidates, xx, yy);
      const nearest = (ev) => {
        const [u, v] = d3.pointer(ev, g.node()),
          d = candidates[data.find(u, v)];
        return d && Math.hypot(xx(d) - u, yy(d) - v) < 14 ? d : null;
      };
      const brush = d3
        .brush()
        .filter((e) => !e.button && (Studio.current().k <= 1 || e.shiftKey))
        .extent([
          [48, 35],
          [w - 12, H - 56],
        ]);
      const layer = g.append("g").attr("class", "brush").call(brush);
      const restore = () => {
        if (box && x(box[2]) >= 48 && x(box[0]) <= w - 12 && y(box[3]) >= 35 && y(box[1]) <= H - 56)
          layer.call(brush.move, [
            [Math.max(48, x(box[0])), Math.max(35, y(box[1]))],
            [Math.min(w - 12, x(box[2])), Math.min(H - 56, y(box[3]))],
          ]);
      };
      restore();
      layer
        .on("pointermove", (e) => {
          if (e.buttons) return;
          const t = nearest(e);
          highlight(t || p);
          if (t)
            JV.tip.show(e, t.family_a + " × " + t.family_b, [
              {
                label: "",
                rows: [
                  ["实际共招", t.shared + " 家"],
                  ["同城同段", Studio.evidence.pairs[t.family_a + t.family_b].firms[2] + " 家"],
                  ["与均值之差", signed(t.excess)],
                  ["职位差异度", num(t.d_overall, 4)],
                ],
              },
            ]);
          else JV.tip.hide();
        })
        .on("pointerleave", () => {
          highlight(p);
          JV.tip.hide();
        });
      brush.on("end", (e) => {
        if (!e.sourceEvent) return;
        if (e.selection) {
          const [[l, u], [r, v]] = e.selection;
          set({ cbox: [x.invert(l), y.invert(u), x.invert(r), y.invert(v)].map((n) => num(n, 6)).join() });
        } else {
          const t = nearest(e.sourceEvent);
          if (t) {
            choose(t);
            restore();
          } else set({ cbox: "" });
        }
      });
    };
    const dive = (local) =>
      set({
        ...Studio.reset,
        scene: "lens",
        within: local ? "local" : "shared",
        group: local ? "c" : "f",
        order: "count",
        filter: "-1,-1,-1,-1,-1,4",
      });
    const list = pages(filtered, 4);
    const chart = mini((g, w, H) => {
      const x = d3.scaleLinear([0, Math.max(1, p.p95, p.shared)], [12, w - 12]),
        y = H * 0.32;
      grid(g, 10, y, w - 10, y);
      grid(g, x(p.p05), y, x(p.p95), y, blue, 11);
      grid(g, x(p.expected), y - 12, x(p.expected), y + 12, ink, 2);
      point(g, x(p.shared), y, 6, color(p)).attr("stroke", ink);
      txt(g, 2, H - 11, "置换区间 " + num(p.p05) + " – " + num(p.p95), soft, "start", 13);
      txt(g, w - 2, H - 11, "● 实际　│ 均值", ink, "end", 12);
    });
    const clear = () => set({ cbox: "", cside: "all", cfocus: "all" });
    screen({
      title: "企业共招",
      subtitle: "核心城市 · " + int(filtered.length) + " / " + int(all.length) + " 对职位族" + (s.w===JV.baseWeights?"":" · 差异用四维等权"),
      views: views(),
      tools: [
        box ? btn("清除框选", clear, "link") : null,
        select(
          "组合范围",
          [
            ["all", "全部组合"],
            ["a", "仅含 A"],
          ],
          s.cfocus,
          (v) => set({ cfocus: v }),
        ),
        select(
          "置换位置",
          [
            ["all", "全部位置"],
            ["high", "高于区间"],
            ["low", "低于区间"],
            ["mid", "区间内"],
          ],
          s.cside,
          (v) => set({ cside: v }),
        ),
      ],
      draw,
      side: [
        ...pair(),
        h(
          ".stack",
          null,
          h(".row",null,h("h3", null, "共招企业"),h(".number",null,int(p.shared)+" 家")),
          val("企业交并比", pct(p.jaccard, 2)),
          val("置换均值", num(p.expected) + " 家"),
          Studio.evidence.cohire(),
          chart,
        ),
        h(
          ".section",
          null,
          h(
            ".row",
            null,
            h("h3", null, "组合"),
            select(
              "组合排序",
              [
                ["excess", "偏差最高"],
                ["deficit", "偏差最低"],
                ["shared", "共招最多"],
                ["similar", "差异最小"],
                ["jaccard", "重合最高"],
              ],
              s.csort,
              (csort) => set({ csort }),
            ),
          ),
          list.rows.map((t) =>
            btn(
              [
                t.family_a + " × " + t.family_b,
                h("span", { style: "color:" + color(t) }, int(t.shared) + " 家　" + signed(t.excess)),
              ],
              () => choose(t),
              "line-item",
            ),
          ),
          list.pager || (!filtered.length ? btn("无匹配，清空筛选", clear, "link") : null),
        ),
        p.shared ? jump("探索共招企业的职位", () => dive(false)) : h("p", null, "未发现共同企业"),
        p.company_city_pairs
          ? btn("仅看同城共招 · " + int(p.company_city_pairs) + " 个企业城市组合", () => dive(true), "link")
          : null,
      ],
      foot: "拖框筛选职位对 · 放大后拖动平移，Shift 拖框筛选",
      more: btn(
        "置换方法",
        () =>
          open(
            "共招与置换",
            h(
              "p",
              null,
              "同一企业出现两个职位族记为共招，包含短期计酬。纵轴为偏差，采用对称对数刻度。圆大小表示共招企业数。横轴使用月薪记录的四维差异度，不受自定义权重影响。",
            ),
            h(
              "p",
              null,
              "在同一城市、行业和查询段内重排职位族，保留企业记录数。蓝色区间为 100 次置换的第 5 至 95 百分位。仅供探索，无法据此判断显著性或招聘是否同期发生。",
            ),
          ),
        "link",
      ),
    });
  }
  Object.assign(Studio, { jobs, cohire, axes, label, point, glyph, tone });
})();
