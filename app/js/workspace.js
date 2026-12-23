/* 视图入口沿用工作台状态。缩略图只示意图形的读法，不编码样本数值。 */
(function () {
  "use strict";
  const { s, h, btn, set, open, close } = Studio;
  // 每个视图在目录中只出现一次。问题行前两项对应主要证据。
  const questions = [
    ["jobs","如何用行业、薪酬、经验等量化职位差异？",[
      ["差异矩阵",{scene:"jobs",jview:"matrix"}],["近邻弦环",{scene:"jobs",jview:"ring"}],
      ["企业共招",{scene:"cohire"}],["多族组合",{scene:"jobs",jview:"sets"}]]],
    ["lens","如何从招聘门槛、城市和薪酬描绘职位画像？",[
      ["具体职位",{scene:"jobs",jview:"titles"}],["职位族月薪",{scene:"lens",group:"f"}],
      ["新人机会",{scene:"check",test:"1"}]]],
    ["pay","如何建模分析职位、行业、地域与薪酬的关系？",[
      ["计酬方式",{scene:"pay",payView:"pattern"}],["条件溢价",{scene:"pay",payView:"model"}],
      ["门槛矩阵",{scene:"pay",payView:"grid"}],["报价拆解",{scene:"quotes"}]]],
    ["city","各地偏好哪些职位和行业？哪些城市相似？",[
      ["全国分型",{scene:"city",cityView:"nation"}],["城市相似度",{scene:"city",cityView:"core"}],
      ["城市分面",{scene:"city",cityView:"facets"}],["职位偏好",{scene:"city",cityView:"lq"}],
      ["城市月薪",{scene:"lens",group:"c"}]]],
    ["industry","能否判断行业发展趋势，发现急需人才的新兴职位？",[
      ...Studio.industryRoutes,["行业月薪",{scene:"lens",group:"i"}]]],
  ];
  const overview=[["联合分布",{scene:"atlas"}],["构成流向",{scene:"overview"}],["采集条码",{scene:"data"}]];

  function sketch(id) {
    const svg = d3.create("svg").attr("aria-hidden",true).attr("viewBox","0 0 112 88");
    const a = "var(--a)", b = "var(--b)", blue = "var(--blue)", lilac = "var(--lilac)";
    function path(d,c,width=1.5) {
      return svg.append("path").attr("d",d).attr("stroke",c).attr("stroke-width",width).attr("fill","none");
    }
    const dot = (x,y,r,c) => svg.append("circle").attr("cx",x).attr("cy",y).attr("r",r).attr("fill",c);
    if (id==="atlas") {
      [[14,24],[21,58],[36,14],[44,67],[54,34],[63,41],[73,49]].forEach(([u,v],i)=>{
        const y=i*10+14, c=[blue,blue,lilac,lilac,a,a,b][i];
        path("M6 "+y+" C34 "+y+" 26 "+u+" 54 "+u+" S81 "+v+" 106 "+v,c,5).attr("opacity",.64);
      });
      for(const x of [6,54,106]) path("M"+x+" 9v71","var(--soft)",2);
    } else if (id==="lens") {
      [56,36,78,49].forEach((x,i)=>{
        const y=25+16*i, c=[blue,a,b,blue][i];
        path("M4 "+y+" Q"+(x-20)+" "+y+" "+(x-10)+" "+(y-13)+" T"+(x+10)+" "+(y-12)+" Q"+(x+19)+" "+y+" 108 "+y+"Z",c)
          .attr("fill",c).attr("fill-opacity",.16);
        dot(x,y-19,2.5,c);
      });
    } else if (id==="jobs") {
      const arc=d3.arc().innerRadius(34).outerRadius(38);
      [a,blue,lilac,b,blue,a].forEach((c,i)=>{
        const t=Math.PI/3*i;
        svg.append("path").attr("d",arc({startAngle:t,endAngle:t+0.96})).attr("transform","translate(56 44)").attr("fill",c);
        for(const offset of [.22,.5,.77]) {
          const x=56+30*Math.sin(t+offset), y=44-30*Math.cos(t+offset);
          path("M"+x+" "+y+" Q56 44 "+(i%2?"30 59":"80 27"),c,1.15).attr("opacity",.74);
          dot(x,y,1.6,c);
        }
      });
    } else if (id==="pay") {
      path("M53 4v80","var(--edge)").attr("stroke-dasharray","3 3");
      [77,68,45,54,34,25].forEach((x,i)=>{
        const y=i*12+14, c=x>53?a:b;
        path("M"+(x-16)+" "+y+"h32",c);
        dot(x,y,3.8,c);
      });
    } else if (id==="city") {
      [[5,-9,15,7,-4,11],[8,-4,10,-8,-7,12],[-5,16,5,-7,14,6],[4,10,-6,16,7,-5]].forEach((row,i)=>{
        const x=i%2*54+4, y=Math.floor(i/2)*39+27;
        path("M"+x+" "+y+"h48","var(--edge)");
        row.forEach((v,j)=>path("M"+(x+j*8+4)+" "+y+"v"+(-v),v>0?a:lilac,5));
      });
    } else {
      path("M6 54H106M50 8V80","var(--edge)").attr("stroke-dasharray","3 3");
      [[12,68,4],[26,54,6],[32,64,9],[48,49,5],[53,34,4],[37,25,6],[69,52,6],[75,26,12],[94,13,4],[97,37,6]].forEach(([x,y,r],i)=>{
        const c=[b,blue,lilac,a][Math.floor(i/2.6)];
        dot(x,y,r,c).attr("fill-opacity",.48).attr("stroke",c);
      });
    }
    return svg.node();
  }
  // 每一问给出一个起点与一个对照。复用目录中的路由，避免两套默认筛选。
  function routeLink([label,patch]) {
    const active = Object.entries(patch).every(([k,v])=>s[k]===v);
    return btn(label,()=>{
      close();
      if(active) return;
      if(patch.scene==="check" && patch.test!=="1") Studio.visitIndustry(patch);
      else set(patch);
      const title=document.querySelector(".canvas h1");
      title.setAttribute("tabindex","-1");
      title.focus({preventScroll:true});
    },"route-link",{"aria-current":active?"page":null});
  }
  function show() {
    const list=h(".directory",null,questions.map(([id,question,views],i)=>{
      const primary=id==="industry" ? ["行业分型","报价与覆盖"] : views.slice(0,2).map(([name])=>name);
      return h("section.prompt-row",null,h("b",null,"Q"+(i+1)),sketch(id),
        h("h3",null,question),
        h(".route-links.primary",null,views.filter(([name])=>primary.includes(name)).map(routeLink)),
        h(".route-links",null,views.filter(([name])=>!primary.includes(name)).map(routeLink)));
    }),h(".route-note",null,h("span",null,document.body.dataset.edition),
      h("div",null,"职位名已脱敏。J 开头的是推断的职位组，按记录数从多到少编号。"),
      h(".route-links",null,overview.map(routeLink))));
    open("视图导航",list);
  }
  Studio.directory = () => {
    const glyph=d3.create("svg").attr("aria-hidden",true).attr("viewBox","0 0 20 20");
    glyph.append("path").attr("d","M2 2h6v6H2z M12 2h6v6h-6z M2 12h6v6H2z M12 12h6v6h-6z")
      .attr("stroke","currentColor").attr("stroke-width",1.5).attr("fill","none");
    return btn([glyph.node(),h("span",null,"视图导航")],show,"directory-trigger",
      {"aria-label":"视图导航","aria-haspopup":"dialog",title:"按问题进入视图"});
  };
  window.addEventListener("hashchange",()=>{
    if(document.querySelector("#sheet[open] .directory")) close();
  });

  // 只在同一张图内沿单轴追踪。坐标均为 SVG 本地单位，缩放图也不依赖屏幕像素。
  const motion = {
    "lens": ["order", "y"],
    "pay:pattern": ["patternSort", "y"],
    "city:facets": ["facetOrder", "x"],
    "jobs:sets": ["setMask", "x"],
    "check:6": ["sortBy", "x"]
  };
  function controls() {
    const el = document.activeElement;
    const zone = el?.closest(".inspector,.actions,.tabs,.nav,.utilities,.plot,.foot,.chart-guide");
    if (!zone || !el.matches("button,select,input[type=range],[role=button]")) return;
    if (el.closest(".assign") && el.matches(".slot.b,button:has(.close)"))
      return ()=>document.querySelector(".assign .slot.b")?.focus({preventScroll:true});
    const scope = zone.closest(".inspector") ? "#studio" : ".canvas";
    const selector = (zone.closest("#mast") ? "#mast" : scope) + " ." + zone.classList[0] + " " + el.localName;
    const key = node => node.getAttribute("aria-label") || node.title || node.textContent;
    const label = key(el);
    if (!label) return;
    return () => {
      const dest = [...document.querySelectorAll(selector)].find(node => key(node) === label);
      dest?.focus({preventScroll:true});
    };
  }
  let last = "";
  Studio.continuity = keys => {
    const sub = {city:s.cityView,pay:s.payView,jobs:s.jview,check:s.test}[s.scene];
    const view = sub ? s.scene + ":" + sub : s.scene;
    const same = view === last;
    last = view;
    const focus = controls();
    const y = document.querySelector(".inspector")?.scrollTop;
    const [trigger,axis] = motion[view] || [];
    const animate = same && trigger && keys.includes(trigger) && keys.every(k=>k===trigger || k==="page") &&
      !matchMedia("(prefers-reduced-motion: reduce)").matches;
    const coords = new Map();
    const tracks = () => document.querySelectorAll(".plot [data-track]");
    if (animate) for (const node of tracks()) {
      const offset = getComputedStyle(node).transform;
      const matrix = offset === "none" ? null : new DOMMatrixReadOnly(offset);
      coords.set(node.dataset.track, +node.dataset.pos + (matrix?.[axis==="x"?"e":"f"] || 0));
    }
    return () => {
      if (same && y) document.querySelector(".inspector").scrollTop = y;
      if (same || keys.some(k=>["scene","jview","cityView","payView","test"].includes(k))) focus?.();
      if (!coords.size) return;
      for (const node of tracks()) {
        const delta = coords.get(node.dataset.track) - Number(node.dataset.pos);
        if (!Number.isFinite(delta) || Math.abs(delta)<1) continue;
        const move = axis==="x" ? "translateX" : "translateY";
        node.animate([{transform:move+"("+delta+"px)"},{transform:"none"}],
          {duration:310,easing:"cubic-bezier(.33,0,.22,1)"});
      }
    };
  };
})();
