/* 图形实验室。复用工作台的数据文件，独立于正式页面的路由和状态。 */
(() => {
  "use strict";
  const E = window.JOBVIS_EXPLORE, {signals, scenarios} = window.JOBVIS_EVIDENCE;
  const families = window.JOBVIS_DATA.families, ids = E.families;
  const names = new Map(families.map(f => [f.id, f.label]));
  const colors = ["var(--a)", "var(--b)", "#9dc5ff", "#c4a6ff"];
  const int = d3.format(","), pct = d3.format(".1%"), signed = d3.format("+.1%");
  const $ = s => d3.select(s);
  const actions = $("#actions"), reading = $("#reading"), width = 1200;
  const views = [
    ["dots","薪酬分布","分位点图","M3 21h27 M6 17h1m4 0h1m4 0h1m4 0h1m4 0h1M11 12h1m4 0h1m4 0h1M16 7h1","lens",dots],
    ["sets","多族共招","集合交集图","M4 12V6h3v6zm9 0V2h3v10zm9 0V8h3v4zM5 16v9m9-9v4m9 0v5M2 16h6m3 0h6m3 4h6M2 25h6m3-5h6m3 5h6","cohire",sets],
    ["axes","多条件筛查","平行坐标","M3 3v22m12-22v22M27 3v22M3 9l12 11 12-14M3 18l12-11 12 14","check",axes],
    ["city","城市偏好","分面小图","M2 3h11v9H2zM18 3h11v9H18zM2 16h11v9H2zM18 16h11v9H18z","city",city],
    ["spec","口径敏感性","配对点图","M4 6h17M10 14h16M4 22h10M3 4v4m19-4v4M9 12v4m18-4v4M3 20v4m12-4v4","check",spec]
  ];
  const defaults = ["J44","J38","J03","J13"];
  const params = new URLSearchParams(location.hash.slice(1));
  let view = views.find(v => v[0] === params.get("view")) || views[0];
  const chosen = [...new Set([...(params.get("ids") || "").split(",").filter(id => names.has(id)), ...defaults])].slice(0,4);
  let cut = 15, segment = 0, combinations = 0, showDiff = false;
  const ranges = new Map();
  const cache = {};
  function column(name, Type = Uint8Array) {
    if (!cache[name]) {
      const bytes = Uint8Array.from(atob(E[name]), c => c.charCodeAt(0));
      cache[name] = new Type(bytes.buffer);
      if (cache[name].length !== E.n) throw Error("行数不一致 " + name);
    }
    return cache[name];
  }
  function button(parent, label, click, pressed) {
    return parent.append("button").text(label).attr("aria-pressed",pressed).on("click",click);
  }
  function toggle(labels, index, change) {
    const row = actions.append("div").attr("class","switch");
    labels.forEach((label,i) => button(row,label,() => { change(i); draw(); },i === index));
  }
  function choose(i,id) {
    const swap = chosen.indexOf(id);
    if (swap >= 0) chosen[swap] = chosen[i];
    chosen[i] = id;
    draw();
  }
  function picker(i) {
    const label = $(".pair").append("label").style("color",colors[i]).text("ABCD"[i]);
    const select = label.append("select").attr("aria-label","职位族 " + "ABCD"[i])
      .on("change", e => choose(i,e.target.value));
    select.selectAll("option").data(families).join("option").attr("value",d => d.id)
      .text(d => d.label).property("selected",d => d.id === chosen[i]);
  }
  function draw() {
    history.replaceState(null,"","#view=" + view[0] + "&ids=" + chosen.join(","));
    $("nav").selectAll("button").attr("aria-pressed",d => d === view);
    $("#back").attr("href","../index.html#scene=" + view[4] + "&fam=" + chosen[0] + "&fam2=" + chosen[1]);
    const embedded = {
      sets:["多族组合","scene=jobs&jview=sets&famC="+chosen[2]+"&famD="+chosen[3]],
      city:["城市分面","scene=city&cityView=facets"],
      spec:["口径对照","scene=check&test=7&spec=no_industry"]
    }[view[0]] || ["多条件筛查","scene=check&test=6"];
    $("#trial").text(embedded[0]+"　↗").attr("href","../index.html#"+embedded[1]+"&fam="+chosen[0]+"&fam2="+chosen[1]);
    $(".pair").html("");
    picker(0);
    if (view[0] !== "city") {
      button($(".pair"),"⇄",() => choose(0,chosen[1])).attr("class","swap").attr("aria-label","互换 A 与 B");
      picker(1);
    }
    $("#back").text(view[0] === "city" ? "在工作台查看城市矩阵　↗" : "在工作台查看 A / B　↗");
    if (view[0] === "sets") { picker(2); picker(3); }
    button($(".pair"),"复位",() => {
      chosen.splice(0,4,...defaults);
      cut = 15; segment = 0; combinations = 0; showDiff = false; ranges.clear(); draw();
    }).attr("class","reset");
    actions.html(""); reading.html(""); $("#chart").html("");
    view[5]();
  }
  function canvas(height, title, hint, notes) {
    $("h1").text(title); $("#instruction").text(hint); $("#notes").text(notes);
    return $("#chart").append("svg").attr("viewBox",[0,0,width,height].join(" "))
      .attr("aria-label",title).attr("role","group");
  }
  function txt(g,x,y,str,anchor="start",cls="") {
    return g.append("text").attr("x",x).attr("y",y).attr("text-anchor",anchor).attr("class",cls).text(str);
  }
  function line(g,x,y,x2,y2,color="var(--line)",w=1) {
    return g.append("line").attr("x1",x).attr("y1",y).attr("x2",x2).attr("y2",y2)
      .attr("stroke",color).attr("stroke-width",w);
  }
  function rect(g,x,y,w,h,fill,r=0) {
    return g.append("rect").attr("x",x).attr("y",y).attr("width",w).attr("height",h).attr("rx",r).attr("fill",fill);
  }
  function dot(g,x,y,r,color) {
    return g.append("circle").attr("cx",x).attr("cy",y).attr("r",r).attr("fill",color);
  }
  function hit(g,x,y,w,h,label,show) {
    const box = rect(g,x,y,w,h,"transparent",5).attr("class","hit").attr("tabindex",0)
      .attr("aria-label",label).attr("role","button").attr("aria-pressed",false);
    function pin() {
      const active = box.attr("aria-pressed")==="true";
      $("#chart").selectAll(".hit").attr("aria-pressed",false);
      box.attr("aria-pressed",!active);
      show();
    }
    box.on("click",pin).on("pointerenter",() => {
      if ($("#chart").select('.hit[aria-pressed="true"]').empty()) show();
    }).on("focus",() => {
      if (box.attr("aria-pressed")!=="true") {
        $("#chart").selectAll(".hit").attr("aria-pressed",false);
        show();
      }
    }).on("keydown",e => {
      if (["Enter"," "].includes(e.key)) { e.preventDefault(); pin(); }
      if (e.key === "Escape") box.attr("aria-pressed",false);
    });
  }

  function dots() {
    const svg = canvas(395,"月薪达到这条线的记录有多少？",
      "拖动分界线，右侧亮点为达线记录。每行 100 个点，每点约占该族月薪记录的 1%。",
      "已归族月薪中点，不含短期折算。取经验分布每个百分区间的中位位置，按千元分箱，40 千元及以上合并。比例按原记录精确计算。查询段为采集分组，记录占比不代表招聘需求。");
    const f = column("f"), pay = column("pay",Uint16Array), m = column("m"), seg = column("seg");
    const data = chosen.slice(0,2).map(id => {
      const i = ids.indexOf(id), values = [];
      for (let k=0;k<E.n;k++) {
        if (f[k] === i && m[k] && (!segment || seg[k] === segment)) values.push(E.midpoints[pay[k]]);
      }
      return values;
    });
    toggle(["全部","S1","S2","S3"],segment,i => segment=i);
    const x = d3.scaleLinear([0,41],[206,1164]), center = 201;
    const marks = [];
    for (let t=0;t<=40;t+=5) {
      line(svg,x(t),38,x(t),364).attr("stroke-dasharray","2 5");
      txt(svg,x(t),center+5,t === 40 ? "40+" : t,"middle");
    }
    txt(svg,24,center+5,"月薪中点 / 千元");
    const stacks = data.map(values => {
      const n = Math.min(100,values.length);
      return d3.groups(d3.range(n),j =>
        Math.min(40, Math.floor(values[Math.floor((j+.5)*values.length/n)])));
    });
    const peak = d3.max(stacks.flat(),d => d[1].length) || 1;
    const cols = peak > 12 ? 2 : 1, step = Math.min(14,137/Math.ceil(peak/cols),22/cols);
    const counters = data.map((values,i) => {
      const y = i ? 260 : 76, base = center + (i ? 22 : -22);
      line(svg,x(0),base,x(41),base);
      txt(svg,24,y,"AB"[i] + "   " + chosen[i]+(values.length && values.length<100 ? " · 逐条" : ""),"start","bright").style("fill",colors[i]);
      if (!values.length) {
        txt(svg,24,y+38,"无记录");
        txt(svg,x(20),y+32,"该段没有这个职位族的月薪记录","middle");
        return;
      }
      for (const [bin,points] of stacks[i]) {
        points.forEach((_,j) => {
          const cx = x(bin+.5) + (j%cols - (cols-1)/2)*step;
          const cy = base + (i ? 1 : -1)*(Math.floor(j/cols)+.65)*step;
          marks.push({bin, point:dot(svg,cx,cy,step*.42,colors[i])});
        });
      }
      const n = txt(svg,22,y+53,"","start","value").style("fill",colors[i]);
      const count = txt(svg,24,y+81,"");
      txt(svg,24,y+105,"中位数 " + d3.format(".2~f")(d3.median(values)) + " 千元");
      return () => {
        const above = values.length - d3.bisectLeft(values,cut);
        n.text(pct(above/values.length));
        count.text(int(above) + " / " + int(values.length) + " 条");
        return above/values.length;
      };
    });
    const guide = svg.append("g").style("pointer-events","none");
    line(guide,0,30,0,center-14,"#eef7ff",1.5);
    line(guide,0,center+14,0,371,"#eef7ff",1.5);
    rect(guide,-43,3,86,28,"#dfecfa",6);
    const tag = txt(guide,0,22,"","middle","bright").style("fill","#13233a");
    const zone = rect(svg,x(0),0,x(41)-x(0),379,"transparent").style("cursor","ew-resize")
      .style("touch-action","none").attr("tabindex",0).attr("role","slider")
      .attr("aria-label","月薪中点下限，千元").attr("aria-valuemin",0).attr("aria-valuemax",40);
    function update(value) {
      cut = Math.max(0,Math.min(40,Math.round(value)));
      zone.attr("aria-valuenow",cut);
      guide.attr("transform","translate("+x(cut)+",0)");
      tag.text("≥ "+cut+" 千元");
      marks.forEach(m => m.point.attr("opacity",m.bin >= cut ? 1 : .19));
      const [a,b] = counters.map(fn => fn?.());
      reading.html("").append("strong").text("月薪中点 ≥ "+cut+" 千元");
      reading.append("span").text(a == null || b == null ? "这一段缺少一方，无法比较。" :
        "A 与 B 达线比例相差 " + (Math.abs(a-b)*100).toFixed(1) + " 个百分点" +
        (a===b ? "。" : "，"+(a>b ? chosen[0] : chosen[1])+" 较高。"));
    }
    zone.on("pointerdown",function(e) { this.setPointerCapture(e.pointerId); update(x.invert(d3.pointer(e,svg.node())[0])); })
      .on("pointermove",e => { if (e.buttons) update(x.invert(d3.pointer(e,svg.node())[0])); })
      .on("keydown",e => {
        if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
          e.preventDefault(); update(cut + (e.key === "ArrowRight" ? 1 : -1));
        }
      });
    update(cut);
    if (data.some(v => v.length && v.length < 100)) $("#instruction").text("标「逐条」的行不足 100 条，每点一条。其余行每点约占 1%。请按左侧比例比较。");
  }

  function sets() {
    const svg = canvas(397,"同一家企业还招了哪些职位族？",
      "每列是一种组合，亮点表示有记录。浅蓝柱包含 A 和 B。悬停查看，单击锁定或解锁。",
      "已归族记录含短期计酬，按企业去重，允许跨城。每家企业只计入一列。暗点仅表示该企业在样本里没有该族记录，不排除它招聘所选四族以外的职位。");
    toggle(["多族共招","含 A 和 B","全部组合"],combinations,i => combinations=i);
    const f = column("f"), firm = column("firm",Uint32Array);
    const bits = new Uint8Array(ids.length), masks = new Uint8Array(d3.max(firm)+1);
    chosen.forEach((id,i) => bits[ids.indexOf(id)] = 1<<i);
    for (let k=0;k<E.n;k++) masks[firm[k]] |= bits[f[k]];
    const counts = new Uint32Array(16);
    for (const mask of masks) counts[mask]++;
    const rows = d3.range(1,16).map(mask => ({mask,n:counts[mask],members:d3.range(4).filter(i => mask & 1<<i)}))
      .filter(d => combinations===2 || (combinations===1 ? (d.mask & 3)===3 : d.members.length>1))
      .sort((a,b) => b.n-a.n);
    const shared = d3.sum(rows,d => (d.mask & 3) === 3 ? d.n : 0);
    const support = chosen.map((id,i) => d3.sum(counts,(n,m) => m & 1<<i ? n : 0));
    const x = d3.scaleBand(rows.map(d => d.mask),[325,1186]);
    const y = d3.scaleLinear([0,rows[0].n || 1],[202,49]), w = x.bandwidth();
    txt(svg,22,46,"同时招聘 A、B 的企业");
    txt(svg,20,101,int(shared),"start","value").style("fill","var(--blue)");
    txt(svg,22,141,"其中 "+int(counts[3])+" 家仅见 A 和 B");
    txt(svg,22,196,"职位族 / 全部发布企业");
    txt(svg,327,22,"各组合企业数 · 家");
    line(svg,325,202,1186,202);
    const cy = i => 243 + i*41;
    chosen.forEach((id,i) => {
      const yy = cy(i);
      if (i%2 === 0) rect(svg,12,yy-19,1174,38,"#192d43",5);
      txt(svg,22,yy+5,"ABCD"[i]+"   "+id,"start","bright").style("fill",colors[i]);
      const length = 110*support[i]/d3.max(support);
      rect(svg,215-length,yy-5,length,10,colors[i],2);
      txt(svg,290,yy+5,int(support[i]),"end");
    });
    const focus = rect(svg,0,30,w-4,357,"#acd6ff15",7);
    function inspect(d) {
      focus.attr("x",x(d.mask)+2);
      reading.html("").append("strong").text(d.members.map(i => chosen[i]).join(" + "));
      const rest = chosen.filter((id,i) => !d.members.includes(i));
      reading.append("span").text(int(d.n)+(d.members.length===1 ? " 家发布该族职位" : " 家同时招聘")+
        (rest.length ? "，未见 "+rest.join(" 或 ")+" 的记录。" : "全部四族。"));
    }
    for (const d of rows) {
      const cx = x(d.mask)+w/2, bar = Math.min(w*.59,56), top = y(d.n);
      const ab = (d.mask & 3) === 3;
      rect(svg,cx-bar/2,top,bar,202-top,ab ? "var(--blue)" : "#547b9c",3);
      txt(svg,cx,top-8,int(d.n),"middle",ab ? "bright" : "");
      line(svg,cx,cy(d.members[0]),cx,cy(d.members.at(-1)),"#afc3d7",3);
      for (let i=0;i<4;i++) {
        const active = d.members.includes(i);
        dot(svg,cx,cy(i),active ? 8 : 4,active ? colors[i] : "#40536b");
      }
      hit(svg,x(d.mask),32,w,354,d.members.map(i => chosen[i]).join("、")+" "+d.n+" 家",() => inspect(d));
    }
    inspect(rows.find(d => d.mask === 3));
  }

  function axes() {
    const svg = canvas(421,"哪些职位族同时符合你的条件？",
      "沿任一纵轴拖动选区，多轴取交集。单击空白轴清除该轴条件，点下方编号换 A，按住 Shift 换 B。",
      "已归族月薪记录。企业数用对数刻度，有效行业数越大，企业分布越分散。学历和经验按 H1 分别在企业内算占比后等权平均，含不限。各轴单位不同，线的斜率不代表综合优劣。");
    const rows = ids.map(id => ({id,...scenarios.base[id],...signals[id]}));
    const defs = [
      ["firms","发布企业 · 家",int,d3.scaleLog().domain([400,12000]),[500,1000,2000,4000,8000,12000]],
      ["sectors","有效行业数",d3.format(".1f"),d3.scaleLinear().domain([0,50])],
      ["degree","明示本科及以上",pct,d3.scaleLinear().domain([0,1])],
      ["senior","明示三年及以上",pct,d3.scaleLinear().domain([0,1])],
      ["premium","条件溢价",signed,d3.scaleLinear().domain([-.3,.3])]
    ].map(([key,label,fmt,scale,ticks],i) => ({
      key,label,fmt,scale:scale.range([318,53]),ticks:ticks || scale.ticks(5),x:128+i*238
    }));
    button(actions,"只看正溢价",() => { ranges.set("premium",[0,.3]); draw(); });
    button(actions,"清除选区",() => { ranges.clear(); draw(); });
    const linePath = d3.line();
    const paths = svg.append("g").selectAll("path").data(rows).join("path").attr("fill","none")
      .attr("d",r => linePath(defs.map(d => [d.x,d.scale(r[d.key])])));
    const selected = svg.append("g"), overlay = svg.append("g");
    const extra = svg.append("g").style("pointer-events","none");
    function trace(group,id,index) {
      const row = rows.find(r => r.id === id), color = colors[index];
      const xy = defs.map(d => [d.x,d.scale(row[d.key])]);
      group.append("path").attr("d",linePath(xy)).attr("fill","none")
        .attr("stroke",color).attr("stroke-width",2.7).attr("stroke-dasharray",index === 1 ? "8 4" : null);
      xy.forEach(([x,y],i) => {
        dot(group,x,y,5,color).attr("stroke","#101e31").attr("stroke-width",1.5);
        txt(group,x,364+index*24,defs[i].fmt(row[defs[i].key]),"middle","bright").style("fill",color);
      });
      txt(group,17,364+index*24,id,"start","bright").style("fill",color);
    }
    const matches = r => defs.every(({key}) => !ranges.has(key) ||
      (r[key] >= ranges.get(key)[0] && r[key] <= ranges.get(key)[1]));
    function filter() {
      const list = rows.filter(matches);
      paths.attr("stroke","#8acbff").attr("stroke-width",1.5)
        .attr("opacity",r => !matches(r) ? .038 : ranges.size ? .57 : .2);
      extra.html(""); selected.html("");
      chosen.slice(0,2).forEach((id,i) => {
        const shown = matches(rows.find(r => r.id === id));
        trace(selected.append("g").attr("opacity",shown ? 1 : .35),id,i);
      });
      overlay.selectAll(".bounds").text(d => ranges.has(d.key) ? ranges.get(d.key).map(d.fmt).join(" – ") : "");
      reading.html("").append("strong").text("符合 "+list.length+" / "+rows.length+" 族");
      if (!list.length) reading.append("span").text("没有同时符合的职位族，请放宽选区。");
      const choices = reading.append("div").attr("class","choices");
      list.forEach(r => {
        const show = () => { extra.html(""); trace(extra,r.id,2); };
        const hide = () => extra.html("");
        button(choices,r.id,e => choose(+e.shiftKey,r.id)).attr("title",names.get(r.id))
          .attr("aria-label",names.get(r.id)).on("pointerenter focus",show).on("pointerleave blur",hide);
      });
    }
    for (const d of defs) {
      const {x,key,scale,fmt} = d;
      txt(overlay,x,20,d.label,"middle","bright");
      txt(overlay,x,40,"","middle","bounds").datum(d).style("fill","var(--a)");
      line(overlay,x,53,x,318,"#95afca",1.4);
      d.ticks.forEach(t => {
        const y = scale(t);
        line(overlay,x-5,y,x+5,y,"#b8cde4");
        txt(overlay,x-11,y+4,fmt(t),"end").style("paint-order","stroke").style("stroke","#101e31").style("stroke-width",4);
      });
      const brush = d3.brushY().extent([[x-15,53],[x+15,318]]).on("brush end",e => {
        if (!e.sourceEvent) return;
        if (e.selection) ranges.set(key,e.selection.map(scale.invert).reverse());
        else ranges.delete(key);
        filter();
      });
      const group = overlay.append("g").attr("class","brush").call(brush);
      if (ranges.has(key)) group.call(brush.move,ranges.get(key).map(scale).reverse());
    }
    filter();
  }

  function city() {
    const L = window.JOBVIS_PAY_CITY.lq;
    const cities = window.JOBVIS_DATA.cities.core.map((c,i) => ({...c,i}));
    const seg = Object.keys(L.columns).find(k => L.columns[k].includes(chosen[0]));
    const columns = L.columns[seg], start = columns.indexOf(chosen[0]);
    const rows = d3.range(4).map(i => columns[(start+i)%columns.length]);
    const groups = d3.groups(cities,c => c.crawl).sort(([a],[b])=>d3.ascending(a,b));
    const empty = list => list.every(c => !L.sampled[c.city].includes(seg));
    const height = list => empty(list) ? 66 : 162;
    const svg = canvas(d3.sum(groups,([,list])=>height(list))+8,"哪些城市的职位族占比偏离了预期？",
      "同一排为同采集组。竖线是预期值 1 倍，左低右高。悬停联动，单击锁定或解锁。",
      "区位熵为观察量与预期量之比，按同采集组、同查询段校正。各族按记录最多的查询段归列，同段内从 A 起按编号循环显示。横轴为对数刻度，组间参照不同。空缺不参与比较。");
    const change = offset => choose(0, columns[(start+offset+columns.length)%columns.length]);
    button(actions,"‹ 上一族",()=>change(-1));
    actions.append("span").text(seg+" · "+(start+1)+" / "+columns.length);
    button(actions,"下一族 ›",()=>change(1));
    const x = d3.scaleLog([.25,8],[13,157]);
    const panels = [];
    const link = (id,c) => "../index.html#scene=city&cityView=lq&cseg="+seg+"&city="+c.city+"&fam="+id;
    const initial = groups.find(([,list])=>!empty(list))[1][0];
    $("#back").attr("href",link(chosen[0],initial));
    function inspect(c,j) {
      const id = rows[j], [observed,expected,,quality] = L.diagnostics[id][c.i], v = L.values[id][c.i];
      panels.forEach(p => p.attr("opacity",p.datum()===j ? 1 : .24));
      reading.html("").append("strong").text(c.city+" · "+names.get(id));
      reading.append("span").text(v == null ? quality : "区位熵 "+v.toFixed(3));
      if (quality !== "未采集") reading.append("span").text("观察 / 预期　"+int(observed)+" / "+expected.toFixed(1));
      reading.append("a").attr("href",link(id,c)).text("查看城市矩阵 ↗");
    }
    let top = 0;
    groups.forEach(([group,list]) => {
      txt(svg,17,top+24,group,"start","bright");
      if (empty(list)) {
        rect(svg,76,top+3,1108,55,"#122338",6);
        list.forEach((c,i) => txt(svg,86+223*i,top+36,c.city,"start","city-panel"));
        txt(svg,1165,top+36,seg+" · 全组未采集","end");
        top+=height(list);
        return;
      }
      rows.forEach((id,j) => txt(svg,17,top+58+27*j,id,"start","bright").style("fill",j ? "var(--soft)" : colors[0]));
      list.forEach((c,i) => {
        const g = svg.append("g").attr("class","city-panel").attr("transform","translate("+(76+223*i)+","+top+")");
        rect(g,0,3,216,154,"#14273d",6);
        txt(g,10,25,c.city,"start","bright");
        [1,2,4,8].forEach(t => txt(g,x(t),25,t+"×","middle").style("font-size",12));
        line(g,x(1),33,x(1),148,"#7d99b5",1.5);
        rows.forEach((id,j) => {
          const v=L.values[id][c.i], [n,,,status]=L.diagnostics[id][c.i], y=53+j*27;
          const band = rect(g,2,y-11,212,22,"#86caff18",4).datum(j);
          panels.push(band);
          if (v == null) {
            txt(g,205,y+5,status==="小样本" && !n ? "低覆盖" : status,"end").style("fill","#8fa6c1");
          } else {
            const color = v>=1 ? colors[0] : colors[1];
            line(g,x(1),y,x(v),y,color,2.5);
            dot(g,x(v),y,4.5,color);
            txt(g,205,y+5,v.toFixed(2),"end","mono").style("fill",color);
          }
          hit(g,0,y-11,216,22,c.city+" "+id+" "+(v ?? status),()=>inspect(c,j));
        });
      });
      top+=height(list);
    });
    inspect(initial,0);
  }

  function spec() {
    const svg = canvas(421,"换一种口径，两族的条件溢价谁更高？",
      "每列单独拟合或汇总，圆点为 A，菱形为 B。悬停看企业数，单击锁定或解锁。",
      "基准用月薪中点，按学历码、经验码、行业及城市与查询段组合调整，含未归族记录拟合，族内企业等权。逐段结果的样本与参照系不同。图中为点估计，顺序反转不能证明人才短缺或时间趋势。");
    toggle(["条件溢价","差值 A − B"],+showDiff,i => showDiff=!!i);
    const groups = [
      ["基准与调整",[["base","企业等权"],["no_industry","不扣行业"],["city","仅按城市"],["record","记录等权"]]],
      ["样本范围",[["assigned","仅已归族"],["repeated","重复编码"],["trim","剔除头部"],["short","含短期"]]],
      ["报价取值",[["low","下限"],["high","上限"]]],
      ["逐段拟合",[["S1","S1"],["S2","S2"],["S3","S3"]]]
    ];
    const descriptions = {
      base:"基准 · 企业等权",no_industry:"不扣行业差异",city:"城市替代城市与查询段组合",
      assigned:"仅用已归族记录拟合",repeated:"剔除只出现一次的职位编码",
      trim:"剔除各族发布最多的企业（含并列）",short:"纳入短期折算",
      low:"按报价下限拟合",high:"按报价上限拟合"
    };
    const rows = groups.flatMap(([,cols]) => cols.map(([key,label]) => {
      const [a,b] = chosen.slice(0,2).map(id => scenarios[key][id]);
      return {a,b,key,label,delta:a && b ? a.premium-b.premium : null};
    }));
    const values = showDiff ? rows.map(r => r.delta) : rows.flatMap(r => [r.a?.premium,r.b?.premium]);
    const y = d3.scaleLinear([Math.min(0,d3.min(values)),Math.max(0,d3.max(values))],[289,71]).nice(5);
    const fmt = v => showDiff ? d3.format("+.1f")(v*100) : signed(v);
    const step = 1118/rows.length, x = i => 68+(i+.5)*step;
    let start=0;
    for (const [group,cols] of groups) {
      const end = start + cols.length;
      txt(svg,(x(start)+x(end-1))/2,23,group,"middle","bright");
      line(svg,x(start)-step/2+6,34,x(end-1)+step/2-6,34,"#51687e");
      if (start) line(svg,x(start)-step/2,36,x(start)-step/2,403);
      start=end;
    }
    const tickFormat = showDiff ? d3.scaleLinear().domain(y.domain().map(d=>100*d)).tickFormat(5,"f") : y.tickFormat(5,"%");
    for (const t of y.ticks(5)) {
      txt(svg,57,y(t)+5,tickFormat(showDiff ? 100*t : t),"end");
      line(svg,68,y(t),1186,y(t),t === 0 ? "#7394af" : "var(--line)");
    }
    const focus = rect(svg,0,39,step-6,363,"#abcfff13",6);
    function inspect(r,i) {
      focus.attr("x",x(i)-step/2+3);
      svg.selectAll(".estimate").attr("opacity",j => j===i || !j || reversal(rows[j]) ? 1 : 0);
      reading.html("").append("strong").text(descriptions[r.key] || r.label);
      [r.a,r.b].forEach((v,j) => reading.append("span").style("color",colors[j])
        .text(chosen[j]+"　"+(v ? signed(v.premium)+" · "+int(v.firms)+" 家" : "无记录")));
      if (r.delta != null) reading.append("span").text("A − B　"+d3.format("+.1f")(100*r.delta)+" 个百分点");
      reading.append("a").attr("href",$("#back").attr("href")+"&spec="+r.key).text("查看此口径 ↗");
    }
    const reversal = r => r.delta != null && r.delta*rows[0].delta<0;
    rows.forEach((r,i) => {
      const cx=x(i), paired=r.delta != null;
      if (showDiff && paired) {
        const color = colors[+(r.delta<0)];
        line(svg,cx,y(0),cx,y(r.delta),color,4);
        dot(svg,cx,y(r.delta),6,color);
        txt(svg,cx,y(r.delta)+(r.delta>=0 ? -14 : 25),fmt(r.delta),"middle","bright estimate").datum(i).style("fill",color);
      } else if (!showDiff) {
        if (paired) line(svg,cx,y(r.a.premium),cx,y(r.b.premium),"#91a8c3",2.3);
        [r.a,r.b].forEach((v,j) => {
          if (!v) return;
          const cy=y(v.premium), above=!paired || (j ? r.delta<0 : r.delta>=0);
          const dx=paired && Math.abs(y(r.a.premium)-y(r.b.premium))<14 ? (j ? 7 : -7) : 0;
          if (j) rect(svg,cx+dx-5,cy-5,10,10,colors[j]).attr("transform","rotate(45 "+(cx+dx)+" "+cy+")");
          else dot(svg,cx+dx,cy,6,colors[j]);
          txt(svg,cx,cy+(above ? -14 : 25),fmt(v.premium),"middle","bright estimate").datum(i).style("fill",colors[j]);
        });
      }
      txt(svg,cx,350,r.label,"middle");
      if (!paired) txt(svg,cx,381,!r.a && !r.b ? "均缺" : !r.a ? "缺 A" : "缺 B","middle");
      else if (reversal(r)) txt(svg,cx,381,"↕ 反转","middle","bright").style("fill","#ffab92");
      else if (!i) txt(svg,cx,381,"基准","middle","bright");
      hit(svg,cx-step/2,40,step,361,descriptions[r.key] || r.label,() => inspect(r,i));
    });
    if (showDiff) $("#instruction").text("单位为百分点。零线上方为 A 更高，下方为 B 更高。反转标记以基准为参照，缺任一方时不计算差值。");
    inspect(rows[0],0);
  }

  for (const v of views) {
    const b = button($("nav"),"",() => { view=v; draw(); }).datum(v);
    b.append("svg").attr("viewBox","0 0 31 28").attr("aria-hidden",true).append("path")
      .attr("d",v[3]).attr("stroke-linecap","round").attr("stroke-width",v[0]==="dots" ? 3 : 1.7);
    b.append("span").text(v[1]); b.append("small").text(v[2]);
  }
  draw();
})();

