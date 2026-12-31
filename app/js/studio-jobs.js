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
    const items=active==="cohire"||active==="sets"
      ?[["ring","近邻弦环"],["cohire","企业共招"],["sets","多族组合"]]
      :[["ring","近邻弦环"],["matrix","差异矩阵"],["titles","具体职位"]];
    return tabs(items,active,
      k=>{
        if (k===active) return;
        if (k==="cohire") set({scene:k,cfocus:"all",cbox:"",cside:"all"});
        else if(k==="titles") set({scene:"jobs",jview:k,titleId:familyTitle(s.fam)?.id||""});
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
  const dimensions=[["all","综合"],...A.DIMS.map(({key,name})=>[key,name])];
  const validKey=v=>dimensions.some(([k])=>v===k);
  JV.registerField("ringDim","all",validKey);
  JV.registerField("ringK","5",v=>/^[1-9]\d?$/.test(v)&&+v<F.length);
  JV.registerField("ringBase","0",v=>["0","1"].includes(v));
  JV.registerField("ringPanel","weights",v=>["weights","compare"].includes(v));
  JV.registerField("ringPart","edu",v=>validKey(v)&&v!=="all");
  JV.registerField("ringGap","0",v=>["0","1"].includes(v));
  const ringTitle=()=>s.ringDim==="all"&&s.w!==JV.baseWeights?"自定义综合":dimensions.find(([k])=>k===s.ringDim)[1];
  const rankBy=(id,key)=>{
    if(key==="all")return A.neighbors(id,JV.weights());
    const m=Studio.monthly.get().distances[key];
    return F.filter(f=>f.id!==id).map(f=>({f,d:A.pair(m,id,f.id)}))
      .sort((u,v)=>u.d-v.d||u.f.i-v.f.i);
  };
  const near=id=>rankBy(id,s.jview==="matrix"?"all":s.ringDim).slice(0,s.jview==="matrix"?5:+s.ringK);
  const ringDistance=key=>A.pair(key==="all"?A.combine(JV.weights()).M:Studio.monthly.get().distances[key],s.fam,s.fam2);
  function ringCompare(){
    const strongest=d3.greatest(A.DIMS.slice(0,4),t=>ringDistance(t.key)).key;
    keep({ringPanel:"compare",ringPart:s.ringDim==="all"?strongest:s.ringDim});
  }
  function distribution(){
    const M=Studio.monthly, key=s.ringPart;
    const u=M.row(s.fam),v=M.row(s.fam2);
    const items=M.labels[key].map((label,j)=>{
      const x=u.counts[key][j]/u.n,y=v.counts[key][j]/v.n;
      return {label,x,y,d:x-y};
    });
    if(["city","ind"].includes(key))items.sort((a,b)=>Math.abs(b.d)-Math.abs(a.d));
    const gap=s.ringGap==="1",peak=d3.max(items,t=>Math.abs(t.d));
    const max=(gap?peak:d3.max(items,t=>Math.max(t.x,t.y)))||1;
    const bar=(p,other)=>h("i",{style:"width:"+50*(gap?Math.max(0,p-other):p)/max+"%"});
    const diff=d=>Math.abs(d)<1e-10?"0":signed(d*100,Math.abs(d)<.0005?3:1);
    return h(".section.stack",null,
      h(".row",null,select("两族看哪项分布",dimensions.slice(1),key,ringPart=>keep({ringPart})),
        btn("只看差额",()=>keep({ringGap:gap?"0":"1"}),"field"+(gap?".active":""),{"aria-pressed":String(gap)})),
      h("p",null,"A "+s.fam+" · "+int(u.n)+" 条　 B "+s.fam2+" · "+int(v.n)+" 条"),
      h("p",null,(gap?"条形扣除每档较小份额，数值保留原占比。":"条长表示各档占比。")+"差值为 A − B，单位百分点。"),
      key==="city"?h("p",null,"地域受查询覆盖影响。"):key==="sal"?h("p",null,"月薪中点 · 千元/月，含下限不含上限。"):null,
      h(".ring-rows",null,
        h(".ring-row",null,["档位","A","", "B","差值"].map(t=>h("b",null,t))),
        items.map(({label,x,y,d})=>h(".ring-row"+(Math.abs(d)===peak?".largest":""),{title:label+" · "+pct(x,3)+" / "+pct(y,3)},
          h("span",null,label),h("span.a",null,pct(x)),h(".mirror",null,bar(x,y),bar(y,x)),h("span.b",null,pct(y)),
          h("b."+(d<0?"b":"a"),null,diff(d))))));
  }
  function ringHeader(){
    const [p,q]=chosen().map(t=>new Map(near(t.id).map((d,i)=>[d.f.id,i+1])));
    const shared=[...p.keys()].filter(i=>q.has(i));
    const baseline=s.ringDim!=="all"&&s.ringBase==="1";
    const kept=baseline?chosen().map((f,i)=>rankBy(f.id,"all").slice(0,+s.ringK).filter(t=>(i?q:p).has(t.f.id)).length):[];
    const weights=s.ringPanel==="weights";
    return [h(".row.ring-heading",null,
      btn("企业共招",openCohire,"ra-route"),
      btn(ringTitle()+"差异 "+num(ringDistance(s.ringDim),4),ringCompare,"link"),
      btn("共同近邻 "+(shared.length||"无"),()=>open("共同近邻",
        h("p",null,"两族各取前 "+s.ringK+" 名。两族互相入选时保留原名次。"),
        shared.map(id=>val(id+" "+JV.names.familyAlias(id),"A 第 "+p.get(id)+" 名 · B 第 "+q.get(id)+" 名"))),"link",{disabled:!shared.length,title:shared.join("、")})),
      baseline&&h("p",{"data-retained":kept.join(",")},"综合前 "+s.ringK+" 名中，A 保留 "+kept[0]+" 名，B 保留 "+kept[1]+" 名。"),
      tabs([["weights","权重与门槛"],["compare","两族分布"]],s.ringPanel,v=>v==="compare"&&weights?ringCompare():keep({ringPanel:v}))];
  }
  function getTower(f) {
    const {n,counts}=Studio.monthly.row(f.id);
    return {edu:counts.edu.map(v=>v/n),exp:counts.exp.map(v=>v/n),n};
  }
  // 每族一条辐线。由内到外排门槛，面朝外时左侧为学历，右侧为经验。
  function glyph(g,f,z,col){
    const {edu,exp}=getTower(f),step=z/7;
    g.attr("class","ring-tower").attr("pointer-events","none");
    grid(g,0,z*.53,0,-z*.53,col,Math.max(.82,z*.024)).attr("opacity",.84);
    const length=z*.467, width=step*.72;
    for(const [j,dist] of [edu,exp].entries()){
      const row=g.append("g").attr("data-dist",j?"exp":"edu");
      dist.forEach((v,i)=>{
        const len=length*v;
        row.append("rect").attr("x",j?0:-len).attr("y",(3-i)*step-width/2)
          .attr("width",len).attr("height",width).attr("rx",.24).attr("fill",col)
          .attr("data-level",i);
      });
    }
  }
  // 固定差异刻度，切换 K 或维度不改变同一距离的线宽。
  const chordWidth=d3.scaleLinear([0,.10,.15,.25,.35],[.8,1.15,2,6.25,8]).clamp(true);
  function widthKey(){
    return h(".chord-key",{title:"差异度按固定非线性刻度映射，0.35 及以上用最粗线"},"差异",
      [.05,.15,.30].map(d=>h("span",null,h("i",{style:"height:"+chordWidth(d)+"px"}),d.toFixed(2))));
  }
  function ring(g, w, H) {
    const r = Math.min(w, H) / 2 - (w < 500 ? 32 : 44),
      cx = w / 2,
      cy = H / 2,
      R = r * 0.687;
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
    const [u,v]=chosen();
    const direct=[u.id,v.id].sort().join();
    const visible=new Set([direct]), show=new Map(),common=new Set();
    const width=chordWidth;
    const path=(p,q,c,z,opacity)=>g.append("path").attr("d",curve(p,q)).attr("fill","none")
      .attr("stroke",c).attr("stroke-width",z).attr("opacity",opacity).attr("pointer-events","none");
    const edges=[];
    for(const source of [u,v]){
      const selected=near(source.id);
      const base=A.neighbors(source.id,weights).slice(0,+s.ringK);
      const reference=s.ringBase==="1"&&s.ringDim!=="all";
      for(const {f,d} of selected){
        if(f===u||f===v)continue;
        if(show.has(f.id))common.add(f.id);
        show.set(f.id,tone(source.id));
        visible.add([source.id,f.id].sort().join());
        edges.push({source,f,d,added:reference&&!base.some(t=>t.f===f)});
      }
      if(reference)for(const {f} of base){
        if(f===u||f===v||selected.some(t=>t.f===f))continue;
        path(source,f,tone(source.id),1.4,.28).attr("stroke-dasharray","3 4");
        visible.add([source.id,f.id].sort().join());
      }
    }
    for(const left of order)for(const {f:right} of A.neighbors(left.id,weights).slice(0,3)){
      const key=[left.id,right.id].sort().join();
      if(!visible.has(key))path(left,right,blue,1,.14);
      visible.add(key);
    }
    for(const {source,f,d,added} of edges){
      const line=path(source,f,tone(source.id),width(d),Math.max(.42,.93-+s.ringK*.012))
        .attr("data-chord",source.id+"-"+f.id).attr("data-distance",d);
      const hit=line.clone().attr("data-chord",null).attr("stroke-width",10).attr("opacity",0).attr("pointer-events","stroke");
      const left=source===u?u:f,right=source===u?f:v;
      target(hit.attr("class","near-edge"),left.id+" × "+right.id,[[ringTitle()+"差异",num(d,4)]],
        ()=>keep({fam:left.id,fam2:right.id,titleId:left===u?s.titleId:""}));
      if(added){
        const [x,y,theta]=pt(f,R-9);
        grid(g,x-3*Math.sin(theta),y+3*Math.cos(theta),x+3*Math.sin(theta),y-3*Math.cos(theta),tone(source.id),2);
      }
    }
    const distance=ringDistance(s.ringDim);
    const [ax,ay]=pt(u),[bx,by]=pt(v);
    gradient.attr("gradientUnits","userSpaceOnUse").attr("x1",ax).attr("y1",ay).attr("x2",bx).attr("y2",by);
    const main=path(u,v,"url(#ab)",width(distance),1).attr("data-chord","pair").attr("data-distance",distance);
    target(main.clone().attr("data-chord",null).attr("class","pair-edge").attr("opacity",0).attr("pointer-events","stroke").attr("stroke-width",10),
      u.id+" × "+v.id,[[ringTitle()+"差异",num(distance,4)]],ringCompare,"查看两族分布");
    const glow = g.append("g").attr("pointer-events", "none");
    order.forEach((f, i) => {
      const [x, y, theta] = pt(f),
        highlight = tone(f.id),
        color = highlight || show.get(f.id) || soft;
      const node = g.append("g").attr("data-id", f.id).attr("data-type", f.type);
      const [px, py] = pt(f, r*.813);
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
      const bar = node.append("g").attr("transform", `translate(${px},${py}) rotate(${theta * 180 / Math.PI + 90})`);
      glyph(bar, f, r*.122, highlight || palette[families.indexOf(f.type) % 6]);
      const dot=point(node,x,y,highlight?5:show.has(f.id)?3.5:2.1,color);
      if(common.has(f.id))dot.attr("data-common",f.id).attr("fill","var(--bg)").attr("stroke",ink).attr("stroke-width",1.35);
      const [lx, ly] = pt(f, r * .963);
      if (r > 195 || highlight || i % 2 === 0) {
        // 职位编号贴着各自的分布横排，仅翻正下半圈文字，柱图仍朝外。
        const deg=theta*180/Math.PI+90+(Math.sin(theta)>0?180:0);
        const tag=node.append("g").attr("transform",`translate(${lx},${ly}) rotate(${deg})`)
          .attr("pointer-events","none");
        const size=Math.max(8.4,Math.min(17,r*.044));
        if(highlight)tag.append("rect").attr("x",-1.2*size).attr("y",-.72*size)
          .attr("width",2.4*size).attr("height",1.44*size).attr("rx",.24*size).attr("fill",highlight);
        const code=txt(tag,0,0,f.id,color,"middle",size,highlight||show.has(f.id)?700:500);
        if(highlight)code.style("fill","var(--bg)");
      }
      target(
        node,
        f.label,
        [
          ["类型", f.type],
          ["月薪中位数", num(JOBVIS_JOBS_PROFILE.families[f.id].sal[1]) + " 千元"],
          ["最近职位族 · "+ringTitle(), near(f.id)[0].f.id],
        ],
        action(f.id), Studio.pickHint(f.id),
      );
      node
        .on("pointerenter.highlight focus.highlight", () => {
          inspectTower(f);
          glow.selectAll("*").remove();
          const neighbors = near(f.id);
          const connected = new Set([f.id, ...neighbors.map((d) => d.f.id)]);
          g.classed("tracing", true);
          g.selectAll("g[data-id]")
            .classed("quiet", function () {
              return !connected.has(this.dataset.id);
            })
            .classed("neighbor", function () {
              return connected.has(this.dataset.id);
            });
          for (const { f: other,d } of neighbors)
            glow
              .append("path")
              .attr("d", curve(f, other))
              .attr("stroke", ink)
              .attr("stroke-width", width(d))
              .attr("opacity",.65).attr("fill", "none");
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
    const series=(values,levels,key)=>h(".vertical-series."+key,null,values.map((value,i)=>
      h("div",{title:levels[i]+" · "+pct(value,2)},
        h("span",null,levels[i].replace(/^(学历|经验)不限/,"不限").replace("初中及以下","≤初中").replace("10年以上","≥10年")),
        h("b",null,pct(value)),h("i",{style:"--v:"+100*value+"%"}))));
    panel.querySelector(".tower-body").replaceChildren(series(edu,JV.EDU,"edu"),series(exp,JV.EXP,"exp"));
    panel.querySelector(".tower-n").textContent = (f?"预览 ":s.slot.toUpperCase()+" · ") + family.id + " · " + int(n) + " 条";
  }
  function towerDetail() {
    return h(".section.tower-detail",null,
      h(".row.tower-legend", null, h("b", null, "↑ 学历"), h("span.tower-n"), h("b", null, "↓ 经验")),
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
      h(".neighbor-list",null,near(ref).map(({f,d})=>
        btn([h("b",null,f.id),s.jview==="matrix"?h("span.neighbor-name",null,JV.names.familyAlias(f.id)):null,h("span",null,num(d,4))],
          ()=>keep(reverse?{fam:f.id,titleId:""}:{fam2:f.id}),
          "neighbor-pick"+(f.id===other?(reverse?".a":".b"):""),
          {"data-other":f.id,title:JV.names.family(f.id),"aria-label":"选 "+f.id+" 对照 "+ref+"，差异 "+num(d,4)}))));
  }
  function openCohire(){set({scene:"cohire",cfocus:"all",cbox:"",cside:"all"});}
  function detailSide() {
    const w = JV.weights(),
      dist = A.pair(A.combine(w).M, s.fam, s.fam2);
    const total=d3.sum(w);
    if(s.jview==="ring"&&s.ringPanel==="compare")return [
      ...pair(),...ringHeader(),distribution(),Studio.evidence.preview(),
      jump("比较两族同一薪档的要求",()=>set({scene:"pay",payView:"profile",profileMode:"pair",
        crystalReturn:"",previewGate:"",singleStep:"split"})),
    ];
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
      ...(s.jview==="ring"?ringHeader():[]),
      h(".section.stack.distance-dims",null,
        (s.jview!=="ring"||s.ringDim!=="all")&&h(".row.distance-stat",null,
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
          : [select("近邻按什么排",dimensions,s.ringDim,ringDim=>keep({ringDim})),
            select("近邻数",d3.range(1,F.length).map(i=>[i,"前 "+i+" 名"]),s.ringK,ringK=>keep({ringK})),
            s.ringDim!=="all"?btn("综合参照",()=>keep({ringBase:s.ringBase==="1"?"0":"1"}),"field"+(s.ringBase==="1"?".active":""),{"aria-pressed":String(s.ringBase==="1"),title:"短横为新增，虚线为退出"}):null]),
      ],
      views: views(),
      legend: matrixOn
        ? s.matrixOrder === "type" ? "点交叉格选两族 · 同色边线为同类型"
          : "按距 "+(s.matrixOrder==="b"?s.fam2:s.fam)+" 由近到远 · 点首行换对照"
        : widthKey(),
      guideExtra:matrixOn?null:h("span.key.ring-guide",null,s.ringBase==="1"&&s.ringDim!=="all"?"短横新增 · 虚线退出":"学历 ←│→ 经验　○ 共同"),
      pointPick:!matrixOn,
      draw: matrixOn ? matrix : ring,
      side: detailSide(),
      foot:matrixOn ? btn("企业共招",openCohire,"ra-route") : nearest(),
      more: btn(
        "读图说明",
        () =>
          open(
            "如何读职位关系",
            h(
              "p",
              null,
              "弦环按职位类型相邻排列。亮线连接 A 和 B 各自的前 K 名近邻，线越宽差异越大，0.35 及以上用最粗线，渐变线连接当前两族，点它打开两族分布。空心端点为共同近邻。单项下打开综合参照，短横表示新增，淡虚线表示退出。点亮线直接比较两端。点近邻会保留参照族，换另一族。圆周位置只用于分组，弦长不表示差异。外圈沿半径由内到外从不限排到高门槛。面向圆外，左侧为学历，右侧为经验，两边条长均为占比。悬停在侧栏查看各档。",
            ),
            h(
              "p",
              null,
              "矩阵按职位类型分块，块内按月薪中位数升序。悬停近邻可定位对称格。也可按与 A 或 B 的综合差异排列，两轴同步排序。按距离排序时，点首行或首列只换对照族。悬停查看原始距离，点其他交叉格同时选择行和列。",
            ),
            h(
              "p",
              null,
              "每个维度的总变差距离等于各档占比差绝对值之和的一半。调节右栏权重更新综合距离与综合参照，不改变单项排名。单项由月薪样本精确计数计算，综合仍沿用原口径。贡献条表示该维加权距离占综合差异度的比例。地域受采集范围影响，默认不计入。四维等权时直接使用分析表的结果。原始分布保留有限小数，分项合计可能有末位误差。",
            ),
          ),
        "link",
      ),
    });
  }
  const answerCases = new Map([["63c630be","甲"],["df25af9b","乙"],["4453098d","丙"]]);

  JV.registerField("titleCities","leaders",v=>v==="leaders"||v==="pair");
  const byFamily=d3.group(J.titles,t=>t.fam);
  for(const rows of byFamily.values())rows.sort((a,b)=>b.n-a.n);
  const familyTitle=id=>{
    const rows=byFamily.get(id);
    return rows?.find(t=>t.id===s.titleId)||rows?.[0];
  };
  // 城市偏好是族级指标。进入具体编码后回到全段画像，只标出原两城的记录数。
  function cityFamily(id) {
    const t=familyTitle(id);
    if(!t)return {label:"查看 "+id+" 职位晶格",go:()=>set({scene:"crystal",fam:id,crystalLevel:"one",
      face:"city",faceKey:"",band:"",crystalBands:"",experience:"",qualification:"",titleId:"",titleRef:""})};
    return {label:"查看 "+id+" 的"+(s.titleId===t.id?"已选":"最高频")+"编码 "+t.id,
      go:()=>set({scene:"jobs",jview:"titles",fam:id,titleId:t.id,titleRef:"",titlePay:"median",
        slot:"a",titleCities:"pair"})};
  }
  function cityCounts(t){
    return J.cities.map((city,i)=>({
      city,n:d3.sum(Object.values(t.segments),seg=>seg.cities[i]??0)
    })).sort((x,y)=>y.n-x.n||x.city.localeCompare(y.city));
  }
  function citySummary(t,counts=cityCounts(t)) {
    const peak=counts[0].n, first=counts.filter(d=>d.n===peak);
    return (first.length>1?first.length+" 城并列":first[0].city)+" · "+pct(peak/t.n);
  }
  function cityLinks(t){
    const counts=cityCounts(t),pair=s.titleCities==="pair";
    const chosen=pair?[s.city,s.city2].map(id=>counts.find(d=>d.city===id)):counts.filter(d=>d.n).slice(0,2);
    const tied=!pair&&counts[1].n===counts[2]?.n;
    return [
      val("记录最多的城市",citySummary(t,counts)),
      chosen.length===2&&btn([
        h("span",null,pair?"所选两城":tied?"并列取两城":"前两城"),
        ...chosen.map(({city,n},i)=>h("span."+(i?"b":"a"),null,city+" · "+int(n)+" 条")),
        Studio.icon("arrow")],
        ()=>set({scene:"city",cityView:"core",cityDetail:"preference",city:chosen[0].city,city2:chosen[1].city,
          titleId:t.id,titleCities:"pair",slot:"a"}),"tp-cities",{
          "aria-label":"比较 "+chosen[0].city+" 与 "+chosen[1].city+" 的城市偏好",
          title:(tied?"并列时按城市编码选取。":"")+"按该编码全部 "+int(t.n)+" 条已归族月薪计数。点击查看两城各职位族的校正偏好。"}),
    ];
  }
  function topIndustry(t) {
    const info=D.titles.find(r=>r.id===t.id);
    const id=info.top_ind,label=id+" · "+pct(info.top_ind_share);
    return val("主要行业",JV.ind.has(id)?btn([label,Studio.icon("arrow")],
      ()=>set({scene:"industry",ind:id,thin:"1",slice:"all",solo:"1",slot:"a",titleId:t.id}),
      "link.tp-industry",{title:"查看 "+id+" 在全部核心城市中的行业分型，含短期计酬"}):label);
  }

  function titles() {
    const geometric = s.titlePay === "gmean",
      amount = (t) => (geometric ? t.gmean : t.sal[1]),
      metric = geometric ? "几何均值" : "中位数";
    const rows = J.titles, focus = byFamily.get(s.fam)||[];
    const f = familyTitle(s.fam);
    const comparison=f&&Studio.titlePair?.(f);
    const pinned=comparison?.other&&!s.selection;
    const choose = (t,ev) => {
      if(!s.selection&&comparison&&(pinned||ev?.shiftKey))return comparison.choose(t);
      keep({ fam: t.fam, titleId: t.id, titleRef:"" });
    };
    const dotTone=t=>pinned?[a,b][comparison.index(t)]:tone(t.fam);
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
      for (const t of [...rows].sort((p, q) => Number(!!dotTone(p)) - Number(!!dotTone(q)))) {
        if (!inFrame(t)) continue;
        const c = dotTone(t) || blue;
        const circle = point(g, x(amount(t)), y(t.bachelor), r(t.n), c)
          .datum({ ...t, median: t.sal[1], type: t.fam })
          .classed("scatter-dot", true)
          .attr("fill-opacity", dotTone(t) ? 0.85 : pinned?0.11:0.18)
          .attr("stroke", c)
          .attr("stroke-opacity", dotTone(t) ? 1 : pinned?0.24:0.36);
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
          ev => choose(t,ev),
          pinned?"点选更换对照职位":"Shift 点选与当前编码对照",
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
      if (pinned) comparison.marks(g,x,y,r,amount,inFrame);
      else if (f && inFrame(f)) {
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
        comparison&&!s.selection?comparison.trigger:null,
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
      side: pinned?comparison.inspector(citySummary):[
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
                topIndustry(f),
                val("本科及以上", pct(f.bachelor)),
                ...cityLinks(f),
                h("p", null, (f.low ? "样本较少。" : "") + "全段已归族月薪，按编码统计。城市记录数受采集影响。"),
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
      foot: pinned?"保留 "+f.id+" · 点选其他编码更换对照 · Ctrl 多选":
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
    if (pinned) comparison.guide();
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
          .attr("stroke-width", 2).attr("data-picked","");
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
  Object.assign(Studio, { jobs, cohire, axes, label, point, glyph, tone, cityFamily });
})();
