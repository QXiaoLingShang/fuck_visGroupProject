/* 在职位筛查中联动招聘条件、原始月薪和多种模型设定。 */
(function () {
  "use strict";
  const {h,s,grid,txt,target,int,pct,num,btn,select,open,pair,keep,set,pick,screen,
    a,b,soft,blue,ink,shade,indViews,jump,evidence} = Studio;
  const {signals,scenarios} = evidence, base = scenarios.base;
  const ids = Object.keys(base), colors = [a,b], other = "var(--lilac)", red="var(--red)";
  const chosen = Studio.selected;
  const signed = d3.format("+.1%"), pp = v => d3.format("+.1f")(v*100);
  const section = (...nodes) => h(".study-block",null,...nodes);
  const row = (...nodes) => h(".row",null,...nodes);
  const link = (text,fn) => btn(text,fn,"link");
  const label = (parent,x,y,t,col=soft,size=13,anchor="middle",weight=500) =>
    txt(parent,x,y,t,col,anchor,size,weight);
  const rect = (g,x,y,w,H,c,r=0) => g.append("rect").attr("x",x).attr("y",y)
    .attr("width",w).attr("height",H).attr("rx",r).attr("fill",c);
  const dot = (g,x,y,r,c) => g.append("circle").attr("cx",x).attr("cy",y).attr("r",r).attr("fill",c);
  function node(g,x,y,r,i) {
    const mark=i===0 ? dot(g,x,y,r,a) : rect(g,x-r*.92,y-r*.92,r*1.84,r*1.84,b,1).attr("transform","rotate(45 "+x+" "+y+")");
    return mark.attr("stroke","var(--bg)").attr("stroke-width",1.3);
  }
  const light = id => Studio.tone(id)||blue;
  const specs = [
    ["base","企业等权","基准","按企业等权汇总残差"],
    ["no_industry","不扣行业","调整","去掉行业固定效应"],
    ["city","仅按城市","调整","用城市替代城市与查询段组合"],
    ["record","记录等权","调整","改为按记录等权汇总残差"],
    ["assigned","已归族","样本","仅使用已归族记录拟合"],
    ["repeated","重复编码","样本","排除核心批次只出现一次的编码"],
    ["trim","去头部","样本","剔除各族发布最多的企业，含并列"],
    ["short","含短期","样本","加入短期折算并调整计酬类别"],
    ["low","报价下限","取值","用报价下限重新拟合"],
    ["high","报价上限","取值","用报价上限重新拟合"],
    ...["S1","S2","S3"].map(k=>[k,k,"分段","只用 "+k+" 月薪样本拟合"])
  ];
  function comparisons() {
    return specs.map(([key,name,group,detail]) => {
      const table=scenarios[key], pair=chosen().map(id=>table[id]);
      const diff=pair.every(Boolean) ? pair[0].premium-pair[1].premium : null;
      const reverse=diff!=null && diff*(base[s.fam].premium-base[s.fam2].premium)<0;
      return {key,name,group,detail,table,pair,diff,reverse};
    });
  }
  // 书签记下各轴所选的原始数值范围，窗口缩放和切换显示顺序不改变样本。
  const fields=["firms","sectors","degree","senior","premium"];
  JV.registerField("bands","",v=> !v || (v.length<250 && v.split(",").every(t=>{
    const [k,l,u,...rest]=t.split(":");
    const decimal=/^-?\d+(\.\d+)?(e[+-]?\d+)?$/;
    return !rest.length && fields.includes(k) && decimal.test(l) && decimal.test(u)
      && Number.isFinite(+l) && Number.isFinite(+u) && +l<=+u;
  })));
  JV.registerField("sortBy","premium",v=>fields.includes(v));
  JV.registerField("swarm","level",v=>["level","change"].includes(v));
  const readBands = () => new Map(s.bands ? s.bands.split(",").map(t=>{
    const [k,l,u]=t.split(":");return [k,[+l,+u]];
  }):[]);
  const saveBands = map => keep({bands:Array.from(map,([k,[l,u]])=>[k,+l.toPrecision(9),+u.toPrecision(9)].join(":")).join(",")});
  function guide() {
    const brush=s.test==="6";
    return h(".chart-guide.study-guide",null,h(".encoding",null,
      h("span",null,brush?"轴旁轮廓为职位族分布":"浅点为其他职位族"),
      brush?null:h("b", {style:"color:var(--red)"},"↕ 顺序反转")),
      brush ? row(h("strong.study-count",{"aria-live":"polite"}),link("清除筛选",()=>keep({bands:""}))) : null);
  }

  // 仅改变明示要求的分子或分母。企业覆盖与报价始终使用全段基准。
  const gates = {
    all: ["基准 · 含不限","degree","senior"],
    known: ["仅明确档位","degree_known","senior_known"],
    strict: ["经验五年起","degree","five"],
    college: ["学历大专起","college","senior"]
  };
  function thresholds(bands) {
    const delta=key=>Studio.solo()?pct(signals[s.fam][key]):pp(signals[s.fam][key]-signals[s.fam2][key]);
    return section(
      row(h("h3",null,"门槛口径"),h("small",null,Studio.solo()?s.fam+" · 占比":"A − B · 百分点")),
      h(".gate-table",null,
        h(".gate-row",null,h("span",null,"点行切换"),h("span",null,Studio.solo()?"学历":"学历差"),h("span",null,Studio.solo()?"经验":"经验差")),
        Object.entries(gates).map(([key,[name,edu,exp]])=>
          btn([h("span",null,name),h("b",null,delta(edu)),h("b",null,delta(exp))],
            ()=>keep({gate:key}),"gate-row",{"aria-label":name,"aria-pressed":String(s.gate===key)}))),
      h("p",null,"基准为本科及以上、经验三年起，含不限。仅明确档位时，两轴各自排除不限和未明确记录。",
        bands.has("degree")||bands.has("senior")?" 切换保留筛选范围。":""),
      row(link("单独查看新人机会",()=>set({test:"1"})),!Studio.solo() && link("核对共同样本",()=>evidence.compare())));
  }
  function method() {
    open("筛查与口径对照",
      h("h3",null,"谁在招聘，提出什么要求"),
      h("p",null,"核心城市 B、C 已归族月薪。发布企业按族去重。每家企业一票，在它涉及的行业间均分。行业份额平方和的倒数表示有效行业数，数值越大越分散。按 H1 在企业内分别计算明示学历和经验的占比，再对企业平均。默认含不限。仅明确档位时按维度排除等级为零的记录，含学历异常标签。没有明确记录的企业不参与该项平均。两项不能相乘推算同时要求的比例。"),
      h("p",null,"坐标轴旁按等距区间统计职位族数，同一轴内轮廓越宽表示该区间的族越多。各轴按自身最高频数归一，企业数用对数刻度。连线只连接同一职位族。点轴名可将底部各族按该指标从高到低排列。筛选高亮满足条件的族，保留已选职位族供核查。"),
      h("h3",null,"原始月薪与条件溢价"),
      h("p",null,"进入两族月薪分布后，固定标线按原始记录计算达标率。月薪中点与企业等权的条件溢价分开读。"),
      h("p",null,"基准模型用全体月薪记录拟合学历码、经验码、行业和城市与查询段组合的固定效应。已归族样本先在企业内平均对数残差，再对企业等权，取指数减一。基准区间为企业整簇重抽的中央 95%，未计入归族不确定性。"),
      h("p",null,"口径对照各行单独计算。逐段的样本与参照系不同，段间无时间顺序。换口径的变化是描述性差异，无法证实人才短缺或职位新兴。"),
      !Studio.solo() && link("查看两族同城同段的可比范围",()=>{Studio.close();evidence.compare();}));
  }

  function conditions(axes,rows,bands) {
    const count=h("strong.a",{"aria-live":"polite"});
    const apply=btn("应用筛选",()=>{Studio.close();saveBands(selected);},"field.active");
    const selected=new Map();
    function preview() {
      selected.clear();
      let valid=true;
      inputs.forEach(({key,lower,upper,factor,scale})=>{
        const l=lower.value===""?scale.domain()[0]:lower.valueAsNumber/factor;
        const u=upper.value===""?scale.domain()[1]:upper.valueAsNumber/factor;
        if(!lower.validity.valid || !upper.validity.valid || !(l<=u)) valid=false;
        if(lower.value!=="" || upper.value!=="") selected.set(key,[l,u]);
      });
      const matches=rows.filter(r=>[...selected].every(([k,[lo,hi]])=>r[k]>=lo && r[k]<=hi));
      count.textContent=valid ? "符合 "+matches.length+" / "+rows.length+" 族" : "请检查取值范围与上下限";
      apply.disabled=!valid;
    }
    const inputs=axes.map(({key,title,scale})=>{
      const factor=["degree","senior","premium"].includes(key)?100:1;
      const [min,max]=scale.domain().map(v=>factor*v);
      const input=i=>h("input",{type:"number",min,max,step:"any","aria-label":title+(i?"上限":"下限"),
        placeholder:String(i?max:min),oninput:preview});
      return {key,title:title+(factor>1?" (%)":""),factor,scale,lower:input(0),upper:input(1)};
    });
    const fill=limits=>{
      inputs.forEach(({key,lower,upper,factor})=>{
        [lower,upper].forEach((field,i)=>field.value=limits.has(key)?Number((limits.get(key)[i]*factor).toPrecision(9)):"");
      });
      preview();
    };
    fill(bands);
    open("筛查条件",
      h("p",null,"各轴取交集，空白表示该侧不限。已选的 A、B 会保留作为参照。"),
      h(".study-presets",null,link("正溢价",()=>fill(new Map([["premium",[0,.3]]]))),
        link("企业数不低于中位数",()=>fill(new Map([["firms",[d3.median(rows,d=>d.firms),12000]]]))),
        link("全部清空",()=>fill(new Map()))),
      h(".study-inputs",null,inputs.map(d=>[h("span",null,d.title),d.lower,h("span",null,"至"),d.upper])),
      row(count,apply));
  }

  function profiles() {
    const [,education,experience]=gates[s.gate];
    const rows=ids.map(id=>({id,...base[id],...signals[id],
      degree:signals[id][education],senior:signals[id][experience]}));
    const firstFlip=!Studio.solo() && comparisons().find(r=>r.reverse);
    const axes=[
      ["firms","发布企业数",int,d3.scaleLog().domain([400,12000]),[500,1000,2000,4000,8000,12000]],
      ["sectors","有效行业数",v=>num(v),d3.scaleLinear().domain([0,50])],
      ["degree",education==="college"?"大专及以上":"本科及以上",v=>pct(v),d3.scaleLinear().domain([0,1])],
      ["senior",experience==="five"?"五年及以上":"三年及以上",v=>pct(v),d3.scaleLinear().domain([0,1])],
      ["premium","条件溢价",signed,d3.scaleLinear().domain([-.3,.3])]
    ].map(([key,title,fmt,scale,ticks])=>({key,title,fmt,scale,ticks:ticks||scale.ticks(5)}));
    const selected=chosen().map(id=>rows.find(r=>r.id===id));
    const bands=readBands();
    const sort=axes.find(d=>d.key===s.sortBy);
    function draw(svg,width,height) {
      const w=width,H=Math.max(427,height),small=w<820,phone=w<580;
      svg.attr("viewBox",[0,0,w,H]).attr("width",w).style("min-width",w+"px").style("min-height",H+"px");
      const top=62, bottom=H-Math.min(H*.34,180), left=phone?44:small?65:83, right=w-(phone?26:small?46:64);
      const titleSize=phone?11:small?14:Math.min(w/55,19), fs=phone?10:small?11:Math.min(w/68,15);
      axes.forEach((d,i)=>{
        d.x=left+(right-left)*i/4;
        d.scale.range([bottom,top]).clamp(true);
      });
      const curve=d3.line().curve(d3.curveBumpX);
      const path=r=>curve(axes.map(d=>[d.x,d.scale(r[d.key])]));
      const axis=svg.append("g"), lines=svg.append("g"), selectedLayer=svg.append("g"),
        labels=svg.append("g"), probes=svg.append("g").style("pointer-events","none"), brushes=svg.append("g");
      const brushed=r=>axes.every(({key})=>!bands.has(key) || r[key]>=bands.get(key)[0] && r[key]<=bands.get(key)[1]);
      const paths=lines.selectAll("path").data(rows).join("path").attr("d",path)
        .attr("stroke",blue).attr("fill","none").attr("stroke-width",1.35);
      const tooltip=r=>axes.map(d=>[d.title,d.fmt(r[d.key])]);
      function highlight(r) {
        probes.selectAll("*").remove();
        labels.selectAll(".bounds").attr("opacity",r?0:1);
        paths.attr("stroke-opacity",d=>r ? .08 : brushed(d)? bands.size ? .58 : .24:.035);
        if (!r) return;
        probes.append("path").attr("d",path(r)).attr("fill","none").attr("stroke",other).attr("stroke-width",3);
        axes.forEach(d=>{
          dot(probes,d.x,d.scale(r[d.key]),4.5,other);
          label(probes,d.x,37,d.fmt(r[d.key]),other,fs+1,"middle",650);
        });
        label(probes,2,37,r.id,other,fs+1,"start",650);
      }
      rows.forEach(r=>{
        const p=lines.append("path").datum(r).attr("d",path(r)).attr("fill","none").attr("stroke","transparent")
          .attr("stroke-width",6).attr("class","probe-path");
        target(p,JV.names.family(r.id),tooltip(r),e=>pick(r.id,e),Studio.pickHint(r.id)).attr("tabindex",-1)
          .on("pointerenter.line",()=>highlight(r)).on("pointerleave.line",()=>highlight(null));
      });
      const focused=selected.map((r,i)=>{
        const g=selectedLayer.append("g").attr("pointer-events","none");
        for (const [color,width,opacity] of [[colors[i],12,.075],["var(--bg)",5.5,.92],[colors[i],3.3,1]]) {
          g.append("path").attr("d",path(r)).attr("fill","none").attr("stroke",color)
            .attr("stroke-opacity",opacity).attr("stroke-width",width);
        }
        axes.forEach(d=>node(g,d.x,d.scale(r[d.key]),6,i));
        return g;
      });
      const dataY=bottom+27;
      selected.forEach((r,i)=>{
        label(labels,1,dataY+i*22,r.id,colors[i],fs+1,"start",700);
        axes.forEach(d=>label(labels,d.x,dataY+i*22,d.fmt(r[d.key]),colors[i],fs+2,"middle",650));
      });
      const y0=bottom+68;
      grid(svg,0,y0,w,y0,shade);
      label(svg,0,y0+21,sort.title+" · 从高到低",ink,fs+1,"start",600);
      const hover=label(svg,w,y0+21,"移动到下方任一柱，追踪该族",soft,fs,"end");
      const ranked=rows.slice().sort((u,v)=>v[sort.key]-u[sort.key]);
      const band=d3.scaleBand(ranked.map(r=>r.id),[0,w]).paddingInner(.2);
      const value=d3.scaleLinear([Math.min(0,d3.min(rows,r=>r[sort.key])),d3.max(rows,r=>r[sort.key])],[H-9,y0+40]);
      grid(svg,0,value(0),w,value(0),"var(--edge)");
      const bars=svg.append("g").selectAll("g").data(ranked).join("g").attr("class","study-bar");
      bars.each(function(r){
        const g=d3.select(this),x=band(r.id),v=value(r[sort.key]),y=value(0),wide=band.bandwidth();
        g.attr("data-track",r.id).attr("data-pos",x);
        rect(g,x,Math.min(v,y),wide,Math.max(1,Math.abs(v-y)),light(r.id),1.5).attr("class","study-fill");
        if(chosen().includes(r.id)) node(g,x+wide/2,v,4,chosen().indexOf(r.id));
        rect(g,x-1,y0+30,wide+2,H-y0-30,"transparent");
        const enter=()=>{
          highlight(r);
          hover.text((phone?r.id:JV.names.family(r.id))+"　"+sort.fmt(r[sort.key])+(w>770?"　"+Studio.pickHint(r.id):"")).attr("fill",other);
          g.select(".study-fill").attr("fill",other);
        };
        const exit=()=>{
          highlight(null);
          hover.text("移动到下方任一柱，追踪该族").attr("fill",soft);
          g.select(".study-fill").attr("fill",light(r.id));
        };
        g.attr("tabindex",0).attr("role","button").attr("aria-description",Studio.pickHint(r.id)).attr("aria-label",JV.names.family(r.id)+" "+sort.fmt(r[sort.key]))
          .on("pointerenter focus",enter).on("pointerleave blur",exit).on("click",ev=>pick(r.id,ev))
          .on("keydown",ev=>{if(["Enter"," "].includes(ev.key)){ev.preventDefault();pick(r.id,ev);}});
      });
      function update() {
        const active=rows.filter(brushed);
        document.querySelector(".study-count").textContent="符合 "+active.length+" / "+rows.length+" 族";
        bars.attr("opacity",r=>brushed(r)?(chosen().includes(r.id)?1:.7):.13);
        focused.forEach((g,i)=>g.attr("opacity",brushed(selected[i])?1:.23));
        lines.selectAll(".probe-path").attr("pointer-events",r=>brushed(r)?"stroke":"none");
        labels.selectAll(".bounds").each(function(d){
          const values=(bands.get(d.key)||[]).map(v=>d.fmt(v));
          const text=d3.select(this).text(phone?"":values.join(" – "));
          if(phone) values.forEach((v,i)=>text.append("tspan").attr("x",d.x).attr("y",30+i*12).text(v));
        });
        highlight(null);
      }
      axes.forEach(d=>{
        const {scale,x,key}=d;
        const short={firms:"企业数",sectors:"有效行业",degree:education==="college"?"大专起":"本科起",senior:experience==="five"?"五年起":"三年起",premium:"溢价"};
        label(labels,x,12,phone?short[key]:d.title,s.sortBy===key?a:ink,titleSize,"middle",650);
        label(labels,x,37,"",a,fs-1).attr("class","bounds").datum(d);
        const hitWidth=Math.min(98,(right-left)/4);
        const title=rect(brushes,x-hitWidth/2,0,hitWidth,25,"transparent");
        target(title,"按"+d.title+"排列",[],()=>keep({sortBy:key}));
        // 沿每根轴等距分箱，在本轴内按最高频数归一。
        const n=18, dy=(bottom-top)/n, counts=new Uint16Array(n);
        rows.forEach(r=>counts[Math.min(n-1,Math.floor((scale(r[key])-top)/dy))]++);
        const outline=d3.area().curve(d3.curveBasis).y((_,i)=>top+(i-.5)*dy)
          .x0(x).x1(v=>x+Math.min(w*.064,70)*v/Math.max(1,d3.max(counts)));
        axis.append("path").attr("d",outline([0,...counts,0])).attr("fill",blue).attr("opacity",.32)
          .attr("stroke",blue).attr("stroke-width",1.4);
        grid(axis,x,top,x,bottom,"var(--edge)",1.2);
        d.ticks.forEach(v=>{
          const y=scale(v);
          grid(axis,x-4,y,x+4,y,"var(--edge)");
          label(labels,x-9,y,key==="firms"?int(v):key==="sectors"?v:pct(v,0),soft,fs,"end")
            .style("paint-order","stroke").attr("stroke","var(--bg)").attr("stroke-width",3.4);
        });
        const brush=d3.brushY().extent([[x-10,top],[x+20,bottom]]).on("brush end",event=>{
          if (!event.sourceEvent) return;
          if (event.selection) bands.set(key,event.selection.map(scale.invert).reverse());
          else bands.delete(key);
          update();
          if(event.type==="end") saveBands(bands);
        });
        const g=brushes.append("g").attr("class","study-brush").call(brush);
        if(bands.has(key)) g.call(brush.move,bands.get(key).map(scale).reverse());
      });
      update();
    }
    screen({
      title:"招聘条件对比",subtitle:"核心城市 · 全段月薪 · "+gates[s.gate][0],guide:guide(),pointPick:["●","◆"],
      tools:[btn(["筛查条件",Studio.icon("filter")],()=>conditions(axes,rows,bands),"field"+(bands.size?".active":""))],
      views:indViews(),draw,
      side:[...pair(),thresholds(bands),
        Studio.solo() ? section(
          h("h3",null,s.fam+" · 企业等权报价"),
          Studio.val("溢价重抽区间 · 95%",pct(signals[s.fam].lo)+" – "+pct(signals[s.fam].hi)),
          row(link("查看月薪分布",()=>set({...Studio.reset,scene:"lens",group:"f",within:"a"})),
            link("查看企业覆盖",()=>set({test:"0",spec:"base"})))) :
        section(h("h3",null,"报价核查"),
          h("p",null,firstFlip ? "按「"+firstFlip.name+"」重算，两族的溢价高低顺序与基准相反。" :
            "在两族都有样本的口径中，未见条件溢价顺序反转。"),
          row(link("两族月薪分布",()=>set({...Studio.reset,scene:"lens",group:"f",within:"pair",cut:s.cut,order:"reach"})))),
        firstFlip ? jump("查看反转口径",()=>set({test:"7",spec:firstFlip.key})) : null],
      foot:"拖动轴筛选 · 点轴名重排下方柱",more:link("指标与操作",method)
    });
  }

  function track(id) {
    d3.selectAll(".study-other").attr("opacity",d=>!id ? .47 : d.id===id ? 1 : .17)
      .attr("fill",d=>d.id===id?other:blue).attr("r",d=>d.id===id?d.radius+2:d.radius);
  }
  function scope(r) {
    const reference=r.key==="base", common=Object.keys(r.table);
    const rank=(table,id)=>1+common.filter(k=>table[k].premium>table[id].premium).length;
    const columns=[
      ["职位族",id=>id],
      ["基准溢价",id=>signed(base[id].premium)],
      ...(reference ? [["重抽 95% 区间",id=>signed(signals[id].lo)+" 至 "+signed(signals[id].hi)],
        ["重抽进入前沿",id=>pct(signals[id].frequency)],
        ["逐城剔除进前沿",id=>signals[id].city_hits+" / "+signals[id].city_trials]] :
        [["此口径",(_,v)=>v?signed(v.premium):"无样本"],
          ["位次 · 基准 → 当前",(id,v)=>v?rank(base,id)+" → "+rank(r.table,id):"—"]]),
      ["企业 / 记录",(_,v)=>v?int(v.firms)+" / "+int(v.n):"—"]
    ];
    const note=reference ? int(signals[s.fam].draws)+" 次企业整簇重抽，未计归族误差" :
      "仅在共同的 "+common.length+" 族中排名"+(r.group==="分段"?" · 各段参照不同":"");
    return h(".spec-detail",null,
      h(".spec-label",null,h("h3",null,r.name,r.reverse?h("span",{style:"color:"+red}," · 报价顺序反转"):null),
        h("p",null,r.detail),h("p",null,note)),
      h("table",{"aria-label":r.name+" 两族报价与样本"},
        h("thead",null,h("tr",null,columns.map(([name])=>h("th",{scope:"col"},name)))),
        h("tbody",null,chosen().map((id,i)=>h("tr."+(i?"b":"a"),null,
          columns.map(([,read],j)=>h(j?"td":"th",j?null:{scope:"row"},read(id,r.pair[i]))))))),
      h(".spec-links",null,!Studio.solo() && link("核对共同样本",()=>evidence.compare()),
        link("查看此口径的企业覆盖",()=>set({test:"0",spec:r.key}))));
  }
  function robustness() {
    const rows=comparisons(), current=rows.find(r=>r.key===s.spec)||rows[1];
    const shift=s.swarm==="change";
    const metric=(r,id)=>r.table[id].premium-(shift?base[id].premium:0);
    function draw(svg,width,height) {
      const w=width,H=Math.max(365,height),small=w<805,phone=w<590;
      const fs=phone?11:small?12:Math.min(16,w/65,H/29);
      svg.attr("viewBox",[0,0,w,H]).style("min-width",w+"px").style("min-height",H+"px");
      const domain=d3.extent(rows.flatMap(r=>Object.keys(r.table).map(id=>metric(r,id))));
      const ticks=phone?Math.max(3,Math.floor((w-130)/54)):7;
      const x=d3.scaleLinear(domain,[phone?70:small?125:146,w-(phone?56:small?105:137)]).nice(ticks);
      const step=(H-38)/rows.length, cy=i=>33+step*(i+.5);
      const activeGroup=svg.append("g"), lines=svg.append("g"), body=svg.append("g");
      label(svg,6,13,"拟合口径",soft,fs,"start");
      label(svg,w-3,13,shift?"变化差":"A − B",soft,fs,"end");
      x.ticks(ticks).forEach(v=>{
        grid(lines,x(v),28,x(v),H-5,v===0?soft:shade,1).attr("stroke-dasharray",v===0?null:"3 4");
        label(lines,x(v),13,shift?d3.format(".0f")(v*100):pct(v,0),soft,fs);
      });
      rows.forEach((r,i)=>{
        const y=cy(i), g=body.append("g").attr("class","study-spec");
        if (r.key===current.key) {
          rect(activeGroup,0,y-step/2+1,w,step-2,"var(--hot)",4).attr("opacity",.65);
          rect(activeGroup,0,y-step/2+2,3,step-4,a,1);
        }
        if(!i || rows[i-1].group!==r.group){
          if(i) grid(lines,0,y-step/2,w,y-step/2,shade);
          if(!phone) label(g,9,y,r.group,soft,fs-1,"start");
        }
        label(g,phone?58:small?108:125,y,r.name,r.key===current.key?ink:soft,fs,"end",650);
        const hit=rect(g,0,y-step/2,w,step,"transparent").attr("class","study-hit");
        target(hit,r.detail,chosen().map((id,j)=>[id,r.pair[j]?signed(r.pair[j].premium)+" · "+int(r.pair[j].firms)+" 家 · "+int(r.pair[j].n)+" 条":"没有记录"]),
          ()=>keep({spec:r.key}));
        const all=Object.keys(r.table), radius=phone?2:Math.min(3.65,step*.088);
        // 只沿分类方向避让，保持每个值的横坐标。拥挤处允许重叠，透明度体现集中。
        const placed=[];
        for(const id of all.sort((u,v)=>metric(r,u)-metric(r,v))){
          const px=x(metric(r,id));
          const lanes=[0,-1,1,-2,2,-3,3,-4,4].map(k=>k*radius*1.86).filter(d=>Math.abs(d)+radius<step*.46);
          const cost=lane=>placed.filter(([cx,dy])=>Math.hypot(px-cx,lane-dy)<radius*1.95).length;
          const lane=lanes.reduce((u,v)=>cost(v)<cost(u)?v:u,0);
          placed.push([px,lane]);
          if(!chosen().includes(id) && !(shift && !i)){
            const point=dot(g,px,y+lane,radius,blue).attr("opacity",.47).attr("class","study-other")
              .attr("stroke","transparent").attr("stroke-width",2).datum({id,radius});
            target(point,JV.names.family(id),[[r.name,signed(r.table[id].premium)],["相较基准",pp(r.table[id].premium-base[id].premium)+" 个百分点"],
              ["企业 / 记录",int(r.table[id].firms)+" 家 / "+int(r.table[id].n)+" 条"]],e=>pick(id,e),Studio.pickHint(id)).attr("tabindex",-1)
              .on("pointerenter.track",()=>track(id)).on("pointerleave.track",()=>track(null));
          }
        }
        const coords=chosen().map((id,j)=>r.pair[j]?x(metric(r,id)):null);
        const near=r.diff!=null && Math.abs(coords[0]-coords[1])<16;
        if(r.diff!=null) grid(g,coords[0],y,coords[1],y,ink,1.7).attr("pointer-events","none");
        coords.forEach((px,j)=>{
          if(px==null) return;
          const id=chosen()[j], py=y+(near?(j?5:-5):0);
          if(!shift && i===0) {
            const {lo,hi}=signals[id];
            grid(g,x(lo),py,x(hi),py,colors[j],2).attr("pointer-events","none");
            [lo,hi].forEach(v=>grid(g,x(v),py-5,x(v),py+5,colors[j],1.7).attr("pointer-events","none"));
          }
          node(g,px,py,Math.min(6.5,step*.165),j).attr("pointer-events","none");
        });
        const diff=r.diff==null?null:r.diff-(shift?rows[0].diff:0);
        const value=diff==null ? (!r.pair[0]&&!r.pair[1]?"均缺":!r.pair[0]?"缺 A":"缺 B") : pp(diff);
        label(g,w-5,y,value,diff==null?soft:diff>0?a:diff<0?b:ink,fs+1,"end",650);
        if(r.reverse) label(g,w-(phone?45:small?66:84),y,"↕",red,fs+5,"middle",700);
      });
    }
    screen({
      title:"报价口径对照",subtitle:"核心城市 · "+ids.length+" 个职位族 · "+rows.length+" 种口径",guide:guide(),pointPick:["●","◆"],
      tools:[...pair(), select("比较量",[["level","条件溢价"],["change","较基准变化"]],s.swarm,swarm=>keep({swarm}))],
      views:indViews(),draw,side:[scope(current)],
      foot:shift?"变化与差值均为百分点 · 反转按原溢价判断":"点浅点换族 · 点行看样本与位次 · 差值为百分点",
      more:link("比较依据",method)
    });
  }
  Object.assign(Studio,{profiles,robustness});
})();

