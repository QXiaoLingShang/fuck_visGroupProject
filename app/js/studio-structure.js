/* 同一行业对贯穿分型、块内份额与职位筛查。报价对照固定目标行，按段独立。 */
(function () {
  "use strict";
  const {s,h,btn,select,int,num,pct,grid,txt,point,axes,target,screen,open,item,
    set,keep,val,jump,indViews,indPair,soft,ink,blue,a,b} = Studio;
  const data = JOBVIS_STRUCTURE;
  JV.registerField("omitCommon","",id=>!id||JV.fam.has(id));
  const section = (name,...body)=>h(".section.stack",null,h("h3",null,name),body);
  const gap = n=>Number.isFinite(n) ? (n>0?"+":"")+pct(n) : "—";
  const pairId = (x,y)=>[x,y].sort().join("|");
  const firmCount = r=>int(r.matched)+" / "+int(r.firms)+" 家";
  const field = (name, choices, key)=>select(name,choices,s[key],v=>set({[key]:v}));
  const familyName = id=>id+" · "+JV.fam.get(id).desc.split("·").slice(0,2).join(" ");
  const chooseFamily = fam=>keep({fam,titleId:""});
  const switchPair = (ind,ind2)=>set({scene:"check",test:"4",ind,ind2});

  // 每块先求交集，再平均。直接取两边跨块平均值的较小者会高估重叠。
  function decompose(left,right,scope) {
    const rows = new Map(), parts=[];
    let weight = 0;
    for (const [index, [segment, block]] of data.blocks.entries()) {
      if ((scope==="S2" && segment!==scope) || !block[left] || !block[right]) continue;
      const [na,x]=block[left], [nb,y]=block[right], w=Math.min(na,nb);
      weight += w;
      parts.push({city:data.blockCities[index],segment,w,x,y});
      for (const id of new Set([...Object.keys(x),...Object.keys(y)])) {
        const row=rows.get(id) || {id,l:0,r:0,common:0};
        const u=x[id]||0, v=y[id]||0;
        row.l+=u*w;
        row.r+=v*w;
        row.common+=Math.min(u,v)*w;
        rows.set(id,row);
      }
    }
    return {parts,weight,rows:Array.from(rows.values(),t=>({
      id:t.id,l:t.l/weight,r:t.r/weight,common:t.common/weight,
      diff:Math.abs(t.l-t.r)/weight,special:data.specialty[scope][t.id].value
    }))};
  }

  function contribution(selected,parts,weight){
    const details=h("details.share-breakdown",null,
      h("summary",null,"贡献的共同份额 "+pct(selected.common,2)+" · 逐块核对"));
    const rows=h(".share-rows");
    const draw=byCity=>{
      const sorted=parts.slice().sort((u,v)=>byCity?u.city.localeCompare(v.city)||u.segment.localeCompare(v.segment):
        u.segment.localeCompare(v.segment)||u.city.localeCompare(v.city));
      rows.replaceChildren();
      for(const {city,segment,w,x,y} of sorted){
        const u=x[selected.id]||0,v=y[selected.id]||0,common=Math.min(u,v);
        const part=common*w/weight;
        const strip=(value,tone)=>h("i",null,h("b",{style:"width:"+100*value+"%;background:"+tone}));
        rows.append(h(".share-block",{"data-contribution":part,
          title:"A "+pct(u,2)+" · B "+pct(v,2)+" · 块内较小份额 "+pct(common,2)},
          h("span",null,city+" "+segment),h(".share-meter-pair",null,strip(u,a),strip(v,b)),
          h("span",null,int(w)),h("b",null,pct(part,2))));
      }
    };
    const sort=Studio.tabs([["segment","按查询段"],["city","按城市"]],"segment",key=>{
      sort.querySelectorAll("button").forEach((el,i)=>el.setAttribute("aria-pressed",String(i===+(key==="city"))));
      draw(key==="city");
    });
    draw(false);
    details.append(sort,h("p",null,"每块取 A、B 较小的份额，乘块权重占比。贡献之和为扣除前的共同份额。"),
      h(".share-block",null,["城市与段","A / B 份额","权重","贡献"].map(t=>h("span",null,t))),rows);
    return details;
  }

  function related(left) {
    const peers = Object.entries(data.pairs[s.sharedScope]).map(([key,row])=>{
      const ids=key.split("|");
      return ids.includes(left) ? {id:ids.find(id=>id!==left),row} : null;
    }).filter(Boolean).sort((u,v)=>v.row[2]-u.row[2]);
    const strong = peers.filter(t=>t.row[0]>=5 && t.row[1]>=300);
    const choices=strong.length?strong:peers;
    open("与 "+left+" 共同招聘的行业",
      section("全段对照案例",...[["CbBLwi","BLfSmG","J44"],["EALDJm","PCcrub","J10"],
        ["fvIHbx","oAXCMx","J31"],["XqvUzw","uTAWZv","J09"]].map(([ind,ind2,fam])=>
        item(ind+" / "+ind2+"　·　"+fam,()=>set({ind,ind2,fam,titleId:"",sharedScope:"core",shareSort:"common"})))),
      h("h3",null,left+" · "+(s.sharedScope==="core"?"全段":"S2")),
      h("p",null, strong.length?"至少 5 个共同块、共同权重至少 300。按职位族重叠度排列。":
        peers.length?"当前行业没有高覆盖组合。下列小样本仅供探索。":"该行业没有共同达标块，请更换行业或范围。"),
      choices.map(({id,row})=>item(id+"　"+pct(row[2])+"　·　"+row[0]+" 块",()=>switchPair(left,id))));
  }
  function shareMethod() {
    open("需求重叠怎么算",
      section("共同块内比较",
        h("p",null,"仅用核心城市月薪中行业标签唯一的企业。两行业在同城同段各有至少 10 家可归族企业才比较。每家企业在涉及的族间平分一票，各块按双方较小企业数加权。"),
        h("p",null,"每块先取两行业同一职位族的较小份额，再加权成亮色段。所有行的亮色份额之和为重叠度。差异排序按两侧总条长之差的绝对值。")),
      section("同码复现",
        h("p",null,"在共同块内，同一完整编码在两行业各有至少两家企业发布就计一次，含未归族记录。同一编码可在多块重复。"),
        h("p",null,"打乱行业标签 99 次，保留块内行业企业数。第二种参照还保留企业发布的不同编码数。刻线表示两种均值，不表示显著性。")),
      section("职位专业化",
        h("p",null,"看所选族在全部行业中的分布与同城同段期望分布相差多远。总变差距离减去企业行业标签置换均值后降序排列。越靠前表示越集中于特定行业，不代表技能难度或人才短缺。")));
  }

  function sharePlot(rows,left,right) {
    return (g,w,H)=>{
      if (!rows.length) {
        txt(g,w/2,H/2,"两行业没有共同达标块",soft);
        return;
      }
      const small=w<510, mid=w/2, gutter=small?23:33, top=62;
      const max=d3.max(rows,t=>Math.max(t.l,t.r));
      const scale=d3.scaleLinear([0,max],[0,mid-gutter-(small?39:60)]).nice(4);
      const size=Math.max(3,Math.min(12,Math.floor((H-top)/49)+Number(s.rows)));
      const {rows:shown,pager}=Studio.pages(rows,size);
      const current=rows.find(r=>r.id===s.fam);
      const pinned=current && !shown.includes(current);
      if(pinned) shown.push(current);
      const footer=document.querySelector(".share-pages");
      footer.replaceChildren(pager || "");
      const step=(H-top)/shown.length, bar=Math.min(21,step*.46);
      for(const dir of [-1,1]){
        const base=mid+dir*gutter;
        txt(g,mid+dir*mid/2,14,dir<0?left:right,dir<0?a:b,"middle",small?14:18,650);
        for (const v of scale.ticks(small?2:4)){
          const x=base+dir*scale(v);
          grid(g,x,top-7,x,H-2,v?"var(--grid)":"var(--line)").attr("stroke-dasharray",v?"3 5":null);
          txt(g,x,40,pct(v,0),soft,"middle",small?10:12);
        }
      }
      shown.forEach((r,i)=>{
        const y=top+(i+.5)*step, active=r.id===s.fam;
        const row=g.append("g").attr("class","share-row").attr("data-family",r.id);
        const removed=active && r.id===s.omitCommon && r.common>0;
        if(removed) row.attr("data-removed","true");
        if (active && pinned) grid(g,0,y-step*.5,w,y-step*.5);
        row.append("rect").attr("y",y-step*.47).attr("width",w).attr("height",step*.94)
          .attr("fill",active?"var(--wash)":"transparent").attr("rx",4);
        txt(row,mid,y,r.id,active?a:ink,"middle",small?12:15,650);
        for (const dir of [-1,1]) {
          const base=mid+dir*gutter, total=dir<0?r.l:r.r, tone=dir<0?a:b;
          for(const [v,opacity] of [[total,.26],[r.common,removed?.06:1]]) {
            row.append("rect").attr("data-common-bar",opacity===.26?null:r.id+":"+dir)
              .attr("x",dir<0?base-scale(v):base).attr("y",y-bar/2)
              .attr("width",scale(v)).attr("height",bar).attr("fill",tone).attr("opacity",opacity);
          }
          if(removed)row.append("rect").attr("x",dir<0?base-scale(r.common):base).attr("y",y-bar/2)
            .attr("width",scale(r.common)).attr("height",bar).attr("fill","none").attr("stroke",tone).attr("stroke-dasharray","4 3");
          txt(row,base+dir*(scale(total)+5),y,pct(total,1),active?tone:soft,dir<0?"end":"start",small?10:13);
        }
        target(row,familyName(r.id),[[left,pct(r.l,2)],[right,pct(r.r,2)],
          ["共同份额",pct(r.common,2)],["专业化距离",num(r.special,3)]],()=>chooseFamily(r.id));
      });
    };
  }

  function specialty(id,scope) {
    const all=data.specialty[scope], v=all[id];
    if (!v) return h("p",null,id+" 在所选范围中无归族样本。");
    const sorted=Object.values(all).map(r=>r.value).sort(d3.descending);
    const rank=sorted.indexOf(v.value)+1;
    return h(".stack.specialty",null,
      val("行业专业化 · 由强到弱",rank+" / "+sorted.length+" 族"),
      h(".special-scale",{"aria-hidden":"true"},sorted.map((t,i)=>
        h("i",{class:i===rank-1?"active":null,style:"height:"+Math.max(10,t/sorted[0]*100)+"%"}))),
      h(".row",null,btn("偏向 "+v.lead,()=>related(v.lead),"link",{title:"以 "+v.lead+" 为起点查找相近行业"}),
        h("p",null,pct(v.share)+" · 同城同段预期 "+pct(v.expected))));
  }

  function sharing() {
    const left=s.ind||"CbBLwi", right=s.ind2;
    const stat=data.pairs[s.sharedScope][pairId(left,right)];
    const result=stat?decompose(left,right,s.sharedScope):{rows:[]};
    const rows=result.rows.sort((u,v)=>
      v[s.shareSort]-u[s.shareSort] || v.common-u.common || u.id.localeCompare(v.id));
    const [blocks,weight,overlap,actual,base,adjusted,hits]=stat||[];
    const selected=rows.find(r=>r.id===s.fam);
    const removed=selected?.common>0 && s.omitCommon===s.fam;
    const weak=blocks<5 || weight<300;
    const width=n=>100*n/Math.max(1,actual,base,adjusted);
    const choices=rows.map(t=>[t.id,JV.names.family(t.id),familyName(t.id)]);
    if (!selected) choices.unshift([s.fam,s.fam+" · 共同块未见"]);
    screen({
      title:"行业招聘重叠",subtitle:(s.sharedScope==="core"?"全段":"S2")+" 月薪　·　单行业企业　·　"+(blocks||0)+" 个共同块",
      views:indViews(),tools:[field("行业比较范围",[["core","全段"],["S2","仅 S2"]],"sharedScope"),
        field("职位族排序",[["common","共同份额"],["diff","份额差异"],["special","行业专业化"]],"shareSort")],
      draw:sharePlot(rows,left,right),
      side:[...indPair(),
        btn("查找相近行业",()=>related(left),"link"),
        ...(stat?[
          section("职位族重叠度",
            h(".row",null,h("strong.overlap-total",null,pct(overlap)),h("span",null,"共同权重 "+int(weight))),
            selected?.common>0?h(".row",null,btn(removed?"恢复 "+s.fam:"扣除 "+s.fam,()=>keep({omitCommon:removed?"":s.fam}),"field",{"aria-pressed":String(removed)}),
              h("b.a",{"data-residual":""},removed?"余 "+pct(d3.sum(rows,t=>t===selected?0:t.common)):"看其余共同份额")):null,
            removed?h("p",null,"仅扣除此族的共同份额，原分母和权重不变。同码复现仍看全部编码。"):null,
            weak?h("p.caution",null,"共同范围较小，仅供探索。"):null),
          section("同码复现",
            val("实际 · "+hits+" 个块有复现",int(actual)+" 次"),
            h(".share-meter",{"aria-hidden":"true"},h("i",{style:"width:"+width(actual)+"%"}),
              [base,adjusted].map(t=>h("b",{style:"left:"+width(t)+"%"}))),
            h("p",null,"随机预期 "+num(base)+" 次　·　",h("span.b",null,"控制编码数 "+num(adjusted)+" 次"))),
          section("职位族",select("重叠职位族",choices,s.fam,id=>set({fam:id,titleId:""})),
            selected?contribution(selected,result.parts,result.weight):null,
            specialty(s.fam,s.sharedScope))
        ]:[h("p",null,"每个共同块须双方各有至少 10 家可归族企业。换一组行业或查看全段。")])],
      foot:h(".row",null,h("span",null,"点选职位族 · 招聘交集不代表人才流动"),h("span.share-pages")),
      more:btn("重叠与专业化口径",shareMethod,"link")
    });
  }

  function toInternal(id) {
    const source=s.scene==="check" ? s.test : "";
    const review=source==="3" && Studio.currentReview();
    const resume=source==="5" || (source==="3" && !review && Object.hasOwn(data.quotes[s.offerSeg],s.titleId));
    const seg=id ? "S2" : resume ? s.offerSeg :
      source==="0" && ["S1","S2","S3"].includes(s.spec) ? s.spec : "S2";
    const code=id || review?.id || (resume || data.quotes[seg][s.titleId]?.fam===s.fam ? s.titleId : "");
    set({scene:"check",test:"5",offerSeg:seg,titleId:code});
  }

  function quoteMethod(t) {
    open("固定目标记录换参照",
      section("一条记录，两种比较",
        h("p",null,"在 "+s.offerSeg+" 月薪记录中，固定城市、行业、学历码和经验码。外部参照至少 "+s.refs+" 家企业，排除本段发布过该编码的所有企业。内部参照取同一家企业的其他编码。"),
        h("p",null,"仅保留两边都有参照的目标行。对数月薪中点先在企业内平均，再对企业等权，差值取指数减一。图中每点代表至少 "+s.offerMin+" 家可比企业的一个编码。")),
      section("两个层次",
        h("p",null,"职位族一栏以全部可作内部比较的本族记录为目标，不要求外部参照。另一行进一步要求本企业的参照已归入其他族。两个分母可能不同。编码对应的全段主族只用于导航。")),
      t?.matched?section(t.id+" · 同一批企业",
        val("高于内部参照的企业占比",pct(t.higher)),
        val("按月薪下限比较 · 内部",gap(t.low)),
        val("按月薪上限比较 · 内部",gap(t.high))):null,
      h("p",null,"各编码涉及的企业可能重合。多岗位企业与其他企业可能不同，报价差也可能源自未观测的职责和职级。"));
  }

  function quotePlot(rows,t) {
    return (g,w,H)=>{
      const small=w<490;
      const values=rows.flatMap(r=>[r.gap,r.external]);
      const range=[Math.min(-.2,d3.min(values))-.04,Math.max(.2,d3.max(values))+.06];
      const x=d3.scaleLinear(range,[small?44:67,w-22]).nice();
      const y=d3.scaleLinear(x.domain(),[H-55,42]);
      const k=Studio.rescale(x,y);
      const [l,r]=x.range(),[bottom,top]=y.range();
      const start=Math.max(x.domain()[0],y.domain()[0]), end=Math.min(x.domain()[1],y.domain()[1]);
      const fx=v=>pct(v,k>1.6?1:0);
      axes(g,w,H,x,y,"相对其他企业的报价差","相对本企业其他编码的报价差",fx,fx);
      if(start<end) grid(g,x(start),y(start),x(end),y(end),soft,1.4).attr("stroke-dasharray","6 5");
      const visible=rows.filter(q=>x(q.external)>=l && x(q.external)<=r && y(q.gap)<=bottom && y(q.gap)>=top);
      for(const q of visible.sort((u,v)=>Number(u===t)-Number(v===t))){
        const cx=x(q.external),cy=y(q.gap),active=q===t;
        const mark=g.append("g").attr("class","internal-point").attr("data-code",q.id);
        if(active && q.external>=start && q.external<=end && Math.abs(y(q.external)-cy)>24) {
          grid(mark,cx,cy,cx,y(q.external),a,1.4).attr("stroke-dasharray","3 4").attr("pointer-events","none");
          point(mark,cx,y(q.external),4,"var(--bg)").attr("stroke",a).attr("stroke-width",1.5);
        }
        point(mark,cx,cy,active?7:4*Math.min(k,1.6),active?a:blue).attr("opacity",active?1:.72);
        if(active){
          point(mark,cx,cy,11,"none").attr("stroke",a).attr("stroke-width",1.6);
          const dir=cx>r-(small?88:120)?-1:1;
          const ty=cy<top+30?cy+22:cy-22;
          txt(mark,cx+dir*10,ty,q.id,a,dir<0?"end":"start",small?12:16,650)
            .attr("stroke","var(--bg)").attr("stroke-width",4).attr("paint-order","stroke");
        }
        target(mark,q.id,[["相对外部",gap(q.external)],["相对内部",gap(q.gap)],["匹配企业",firmCount(q)]],
          ()=>set({titleId:q.id,...(q.fam?{fam:q.fam}:{})}));
      }
    };
  }

  function quotePanel(t,rows) {
    if (!t) {
      const alternatives=Object.keys(data.quotes).filter(seg=>seg!==s.offerSeg &&
        Object.values(data.quotes[seg]).some(q=>q.fam===s.fam && q.match[s.refs]?.matched>=Number(s.offerMin)));
      return h(".stack",null,h("p",null,s.fam+" 在该段没有达标编码。可点选图中其他编码。"),
        alternatives.map(seg=>btn("到 "+seg+" 查看 "+s.fam+" 可比编码",()=>set({offerSeg:seg,titleId:""}),"link")));
    }
    if (!t.matched) return h("p.caution",null,"当前条件下没有同时满足内外参照的记录。可降低参考企业下限。");
    const ok=t.matched>=Number(s.offerMin);
    const rank=k=>1+rows.filter(r=>r[k]>t[k]).length;
    const scale=Math.max(.1, Math.abs(t.external),Math.abs(t.gap));
    const bar=(name,k,tone)=>h(".offer-bar",null,h("span",null,name),
      h("span.offer-track",null,h("i",{style:"--tone:"+tone+";left:"+50*(1+Math.min(0,t[k])/scale)+
        "%;width:"+50*Math.abs(t[k])/scale+"%"})),
      h("b",{style:"color:"+tone},gap(t[k])));
    return section("同一批目标记录",
      val("匹配企业",firmCount(t)+"　"+pct(t.matched/t.firms)),
      bar("对外", "external",blue),bar("对内","gap",a),
      ok?val("报价差排名 · 对外 → 对内","第 "+rank("external")+" → 第 "+rank("gap")):
        h("p.caution",null,"少于 "+s.offerMin+" 家匹配企业，图中不显示，也不参与排名。"),
      t.matched<30?h("p",null,"可比企业不足 30 家，差距仅供探索。"):null);
  }

  function familyPanel(id,seg) {
    const v=data.families[seg][id];
    if(!v) return h("p",null,id+" 在 "+seg+" 没有可归族的月薪样本。");
    const line=(name,r)=>h(".signal-row",null,h("span",null,name),h("b",null,firmCount(r)),h("b",null,gap(r.gap)));
    return section(id+" · 企业内部对照",
      h("p",null,"按全族另算，不要求外部参照。"),
      line("对其他编码",v.inside),line("仅对其他族",v.different));
  }

  function internalSelection() {
    const segment=s.offerSeg;
    const rows=Object.entries(data.quotes[segment]).map(([id,r])=>({id,fam:r.fam,firms:r.firms,...r.match[s.refs]}));
    const usable=rows.filter(r=>r.matched>=Number(s.offerMin)).sort((u,v)=>v.matched-u.matched||u.id.localeCompare(v.id));
    const review=segment==="S2" && Object.hasOwn(JOBVIS_TITLE_CHECKS,s.titleId) && JOBVIS_TITLE_CHECKS[s.titleId];
    const t=rows.find(r=>r.id===s.titleId) ||
      (review?{id:s.titleId,fam:review.fam,firms:review.firms}:null) ||
      usable.find(r=>r.fam===s.fam);
    return {segment,rows,usable,t};
  }
  function internal() {
    const {segment,rows,usable,t}=internalSelection();
    const choices=usable.map(r=>[r.id,r.id+" · "+(r.fam||"无主族")+" · "+r.matched+" 家",r.id+"　"+(r.fam||"无主族")]);
    if(!t) choices.unshift(["","选择可比编码"]);
    else if(!usable.includes(t)) choices.unshift([t.id,t.id+" · 未达门槛"]);
    const family=t?t.fam:s.fam;
    const threshold=(label,items,key)=>select(label,items,s[key],v=>set({[key]:v,titleId:t?.id||""}));
    screen({
      title:"企业内外报价",subtitle:segment+" 月薪　·　"+usable.length+" 个可比编码",
      views:indViews(),
      tools:[select("报价查询段",["S1","S2","S3"].map(x=>[x,x]),segment,offerSeg=>set({offerSeg,titleId:""})),
        threshold("每层最少参考企业",[1,5,10].map(n=>[n,"外部参照 ≥ "+n+" 家","参照 ≥ "+n+" 家"]),"refs"),
        threshold("最少匹配企业",[5,10,20].map(n=>[n,"匹配 ≥ "+n+" 家"]),"offerMin")],
      draw:quotePlot(usable,t),
      side:[h("h2",null,"职位编码"),
        select("内外报价编码",choices,t?.id||"",id=>{
          const q=rows.find(r=>r.id===id);
          if(q)set({titleId:id,...(q.fam?{fam:q.fam}:{})});
        }),
        quotePanel(t,usable),
        family?familyPanel(family,segment):null,
        family?jump("查看 "+family+" 行业专业化"+(segment==="S2"?" · S2":" · 全段"),
          ()=>set({test:"4",fam:family,sharedScope:segment==="S2"?"S2":"core"})):null],
      foot:"虚线下方 · 换成本企业参照后，报价差变小",
      more:btn("内外对照口径",()=>quoteMethod(t),"link")
    });
  }
  Object.assign(Studio,{sharing,internal,toInternal,internalSelection});
})();
