/* 同一查询段的所有职位族在各城共享列序。只有同组城市可进入下方对照。 */
(function () {
  "use strict";
  const {s,h,D,ink,a,b,soft,blue,shade,grid,target,int,num,pct,select,keep,set,
    screen,open,jump}=Studio;
  const {rect,dot,text,link,section,legend}=Studio.detail;
  const L=JOBVIS_PAY_CITY.lq, cities=[...JV.core.values()], segments=Object.keys(L.columns);
  const segmentOf=id=>segments.find(k=>L.columns[k].includes(id));
  const groupMap=d3.groups(cities,c=>c.crawl).sort(([i],[j])=>i.localeCompare(j));
  const sampled=(c,k)=>L.sampled[c.city].includes(k);
  const totals=new Map();
  for(const block of D.ribbons) {
    const key=block.city+block.seg;
    let count=0;
    for(let i=0;i<block.runs.length;i+=2) if(block.runs[i+1]>=0) count+=block.runs[i];
    totals.set(key,(totals.get(key)||0)+count);
  }
  const up="var(--ice)",down="var(--lilac)",warn="var(--red)";
  JV.registerField("facetOrder","id",v=>["id","gap","city"].includes(v));
  function cell(c,id){
    const [n,expected,raw,status]=L.diagnostics[id][c.i];
    const v=L.values[id][c.i], sample=status==="小样本";
    const display=v??(sample && n && Studio.showSmall("lq")?raw:null);
    return {id,c,n,expected,status,v,display,sample,total:totals.get(c.city+segmentOf(id))};
  }
  const read=d=>d.display==null ? (d.sample&&!d.n?"低覆盖":d.status) : num(d.display,2)+(d.sample?"*":"");
  function choosePair(seg,first,second){
    const primary=first && sampled(first,seg)?first:cities.find(c=>sampled(c,seg));
    const candidates=cities.filter(c=>c.crawl===primary.crawl && c!==primary && sampled(c,seg));
    const partner=candidates.includes(second)?second:
      d3.greatest(candidates,c=>D.cities.sim[primary.i][c.i]);
    return [primary,partner];
  }
  function method(){
    open("城市分面与可比范围",
      h("h3",null,"同一列看同一职位族"),
      h("p",null,"核心城市 B、C，含短期计酬。每个职位族归到已归族记录最多的查询段，沿用职位偏好矩阵的逐段结果。每张小图横向顺序和纵向倍数尺一致。悬停跨城预览，点柱更新职位族和图例选定的城市。点同组小图右上角的菱形读数换 B，也可按住 Shift 点同组柱。"),
      h("h3",null,"按同组新一线型城市校正"),
      h("p",null,"把该城该段已归族记录数乘以同采集组新一线型城市在该段的平均职位族份额，得到预期记录数。区位熵为观察量除以预期量。基线为 1，2 倍与一半在对数轴上距基线一样远。组间基准不同，分面只作结构浏览。"),
      h("p",null,"若原有城市未覆盖本段，依数据顺序选首个覆盖城市。跨组或无法覆盖的对照城替换为同组中整体相似度最高的城市，并可手动更换。差异排序只在两城均可比的族中，按区位熵之比的对数绝对值计算。"),
      h("p",null,"未采集、疑似漏采或基准不足均不按零处理。小样本开关只补充有记录的低覆盖格，以星号或空心点标出，不参加差异排序。记录结构不代表人才流动或岗位需求。"));
  }
  function cityFacets(cityViews){
    const seg=s.cseg==="all"?segmentOf(s.fam):s.cseg;
    const cols=L.columns[seg], focus=cols.includes(s.fam)?s.fam:cols[0];
    const [u,v]=choosePair(seg,JV.core.get(s.city),JV.core.get(s.city2));
    const active=[u,v], adjusted=s.city!==u.city||s.city2!==v.city;
    const colors=[a,b];
    const data=cols.map(id=>{
      const pair=active.map(c=>cell(c,id)), both=pair.every(d=>d.v!=null);
      const gap=both?Math.abs(Math.log2(pair[0].v/pair[1].v)):null;
      return {id,pair,both,gap};
    });
    const ranked=data.filter(d=>d.both).sort((a,b)=>b.gap-a.gap);
    if(s.facetOrder==="gap") data.sort((a,b)=>(b.gap??-1)-(a.gap??-1));
    if(s.facetOrder==="city") data.sort((a,b)=>(b.pair[0].v??-1)-(a.pair[0].v??-1));
    const selected=data.find(d=>d.id===focus);
    const readCity=c=>[c.city,JV.names.city(c.city)+" · "+c.crawl,c.city+" · "+c.crawl];
    const commit=(k,id,first,second)=>{
      const [one,two]=choosePair(k,first,second);
      keep({city:one.city,city2:two.city,cseg:k,fam:id,titleId:""});
    };
    const choose=(c,id,asB=false)=>{
      if (asB) {
        if (c.crawl!==u.crawl || c===u) return;
        commit(seg,id,u,c);
      } else commit(seg,id,c,c===v?u:v);
    };
    const changeSeg=k=>commit(k,L.columns[k].includes(focus)?focus:L.columns[k][0],u,v);
    const selectFamily=id=>commit(segmentOf(id),id,u,v);
    const tip=d=>[["采集组 / 查询段",d.c.crawl+" / "+seg],["区位熵",read(d)],
      ["观察 / 预期",int(d.n)+" / "+num(d.expected,1)],["覆盖",d.status]];
    const tone=c=>c===u?a:c===v?b:soft;
    const max=d3.max(data,d=>d3.max(cities,c=>{
      const z=cell(c,d.id).display;
      return z>0?Math.abs(Math.log2(z)):0;
    }));
    const limit=Math.max(1,Math.ceil(max*2)/2);
    const guideLabel=h("span.facet-current");
    const probes=[id=>{guideLabel.textContent=(id===focus?"已选  ":"预览  ")+JV.names.family(id);}];
    let inspected;
    function preview(id){
      if(id===inspected) return;
      inspected=id;
      probes.forEach(update=>update(id));
    }
    function fitHeight(svg,w,H) {
      svg.attr("viewBox",[0,0,w,H]);
      svg.node().parentElement.style.height=H+"px";
    }
    function draw(svg,w,height){
      const compact=w<720, left=compact?30:42, fs=Math.min(16,Math.max(11,w/85));
      const across=compact?Math.max(2,Math.floor((w-left)/143)):5;
      const groups=[];
      for(const [name,cities] of groupMap) {
        const list=cities.filter(c=>sampled(c,seg));
        for(let i=0;i<list.length;i+=across) groups.push([name,list.slice(i,i+across)]);
      }
      const absent=cities.filter(c=>!sampled(c,seg));
      const noteHeight=compact?44:32;
      const topHeight=compact?groups.length*110:height-noteHeight;
      if(compact) fitHeight(svg,w,topHeight+noteHeight);
      const pitch=topHeight/groups.length, colW=(w-left)/across, pw=colW-7, ph=pitch-9;
      const z=d3.scaleLinear([-limit,limit],[ph-14,36]);
      const x=d3.scaleBand(data.map(d=>d.id),[7,pw-7]).padding(.17);
      groups.forEach(([group,list],j)=>{
        const y=j*pitch+2;
        text(svg,0,y+16,group,ink,fs+1,"start",700);
        for(const t of [1,0,-1]){
          text(svg,left-9,y+z(t),t===1?"2×":t===0?"1×":"½×",soft,fs-2,"end");
        }
        list.forEach((c,i)=>{
          const panel=svg.append("g").attr("class","city-skyline").attr("data-city",c.city)
            .attr("transform","translate("+(left+colW*i)+","+y+")");
          const isActive=active.includes(c);
          rect(panel,0,0,pw,ph,"var(--wash)",5).attr("fill-opacity",isActive ? .77 : .36)
            .attr("stroke",isActive?tone(c):shade).attr("stroke-width",isActive?1.4:1);
          const name=(c===u?"A  ":c===v?"B  ":"")+c.city;
          text(panel,10,16,name,isActive?tone(c):ink,fs+1,"start",650);
          const value=text(panel,pw-8,16,"",soft,fs,"end",600);
          const canCompare=c.crawl===u.crawl && c!==u;
          target(rect(panel,0,0,canCompare?pw-65:pw,28,"transparent"),c.city+" · "+c.group,
            [["采集组",group],["该段已归族记录",int(totals.get(c.city+seg))]],e=>choose(c,focus,Studio.second(e)));
          if(canCompare) {
            const tile=panel.append("g").attr("class","compare-city");
            rect(tile,pw-65,3,62,23,"transparent",4).attr("class","hit");
            text(tile,pw-58,15,"◆",c===v?b:soft,fs-3,"start");
            target(tile,"对照城换为 "+c.city,tip(cell(c,focus)),()=>choose(c,focus,true));
          }
          for (const t of [1,0,-1]) grid(panel,6,z(t),pw-6,z(t),t===0?"var(--edge)":"var(--line)").attr("opacity",t===0?1:.65);
          const start=id=>x(id)-(x.step()-x.bandwidth())/2;
          const fixed=panel.append("g").attr("pointer-events","none")
            .attr("data-track",c.city).attr("data-pos",x(focus));
          rect(fixed,start(focus),29,x.step(),ph-34,"var(--blue)",1).attr("opacity",.20);
          rect(fixed,start(focus),27,x.step(),2.5,"var(--blue)",1);
          const stripe=rect(panel,0,29,x.step(),ph-34,ink,1).attr("opacity",.17);
          probes.push(id=>{
            const d=cell(c,id);
            stripe.attr("x",start(id)).style("display",id===focus?"none":null);
            value.text(read(d)).attr("fill",d.display==null?soft:d.display>=1?up:down);
          });
          data.forEach(({id})=>{
            const d=cell(c,id),cx=x(id)+x.bandwidth()/2;
            if(d.display>0){
              const y1=z(Math.log2(d.display)), color=d.display>=1?up:down;
              if(d.sample) dot(panel,cx,y1,2.5,"var(--bg)").attr("stroke",color);
              else rect(panel,x(id),Math.min(y1,z(0)),x.bandwidth(),Math.max(1.2,Math.abs(y1-z(0))),color,.8);
            } else {
              text(panel,cx,ph-9,d.status==="疑似漏采"?"×":"·",d.status==="疑似漏采"?warn:soft,fs+1);
            }
            const zone=rect(panel,cx-x.step()/2,28,x.step(),ph-28,"transparent")
              .attr("data-id",id).attr("class","city-column");
            target(zone,c.city+" · "+JV.names.family(id),tip(d),e=>choose(c,id,Studio.second(e)))
              .attr("tabindex",-1).on("pointerenter.cross",()=>preview(id));
          });
          panel.on("pointerleave.cross",()=>preview(focus))
            .on("pointermove.cross",e=>{if(!e.target.classList.contains("city-column"))preview(focus);});
        });
        if(!compact && list.length<5){
          const x0=left+colW*4;
          text(svg,x0+12,y+ph*.32,seg+" · "+group,ink,fs+1,"start",650);
          text(svg,x0+12,y+ph*.57,"按同组基准校正",soft,fs-1,"start");
          text(svg,x0+12,y+ph*.76,"1× 表示符合预期",soft,fs-1,"start");
        }
      });
      const split=topHeight+17;
      text(svg,0,split,seg+" 未采集",soft,fs,"start");
      text(svg,compact?66:100,split,absent.map(c=>c.city).join(compact?"  ":"　"),soft,fs,"start");
      text(svg,compact?0:w-4,compact?split+19:split,"同组同段可比  "+ranked.length+" / "+cols.length+" 族",soft,fs,compact?"start":"end");
    }
    function comparison(svg,w,height){
      const fs=Math.min(16,Math.max(11,w/67)), narrow=w<550;
      const left=narrow?30:42, caption=16;
      const strips=narrow?Math.ceil(data.length/Math.max(1,Math.floor((w-left)/26))):1;
      const per=Math.ceil(data.length/strips);
      const head=32;
      const rowHeight=strips===1?height-head:139;
      if(strips>1) fitHeight(svg,w,head+rowHeight*strips);
      text(svg,1,caption,u.city,a,fs+2,"start",650);
      text(svg,55,caption,"×",soft,fs,"start");
      text(svg,78,caption,v.city,b,fs+2,"start",650);
      if (ranked.length) {
        const id=ranked[0].id;
        const link=svg.append("g").attr("class","largest-gap");
        rect(link,140,caption-13,160,26,"transparent",4).attr("class","hit");
        text(link,148,caption,"最大分歧  "+id,blue,fs,"start",650);
        target(link,"定位分歧最大的可比族 · "+id,ranked[0].pair.map(d=>[d.c.city,read(d)]),()=>selectFamily(id));
      }
      for(let j=0;j<strips;j++){
        const slice=data.slice(j*per,(j+1)*per);
        const panel=svg.append("g").attr("transform","translate(0,"+(head+rowHeight*j)+")");
        drawStrip(panel,w,rowHeight,slice,fs,left,strips===1);
      }
      preview(focus);
    }
    function drawStrip(svg,w,H,slice,fs,left,track){
      const dx=d3.scaleBand(slice.map(t=>t.id),[left,w-3]), y=d3.scaleLinear([-limit,limit],[H-32,13]);
      const ticks=limit<2?[1,0,-1]:[2,1,0,-1,-2];
      ticks.forEach(t=>{
        grid(svg,left,y(t),w,y(t),t===0?"var(--edge)":shade).attr("stroke-dasharray",t===0?null:"3 4");
        text(svg,left-8,y(t),["¼","½","1","2","4"][t+2]+"×",soft,fs-1,"end");
      });
      if(dx(focus)!=null){
        const band=svg.append("g").attr("pointer-events","none");
        if(track) band.attr("data-track","band").attr("data-pos",dx(focus));
        rect(band,dx(focus)+1,4,dx.step()-2,H-5,"var(--blue)",4).attr("opacity",.15);
        rect(band,dx(focus)+1,4,dx.step()-2,2.5,"var(--blue)",1);
      }
      const hover=rect(svg,0,4,dx.step()-2,H-5,ink,4).attr("opacity",.1);
      probes.push(id=>hover.attr("x",dx(id)==null?0:dx(id)+1).style("display",id===focus||dx(id)==null?"none":null));
      slice.forEach(({id,pair,both})=>{
        const cx=dx(id)+dx.step()/2;
        const mark=svg.append("g").attr("pointer-events","none");
        if(track) mark.attr("data-track",id).attr("data-pos",cx);
        const coords=pair.map(d=>d.display>0?y(Math.log2(d.display)):null);
        if (both) grid(mark,cx-4,coords[0],cx+4,coords[1],soft,1.6);
        pair.forEach((d,i)=>{
          const px=cx+(i?4:-4);
          if(coords[i]==null) {
            text(mark,px,H-29,d.status==="疑似漏采"?"×":"·",d.status==="疑似漏采"?warn:soft,fs);
          } else if(i) {
            rect(mark,px-4,coords[i]-4,8,8,d.sample?"var(--bg)":b).attr("stroke",b)
              .attr("transform","rotate(45 "+px+" "+coords[i]+")");
          } else dot(mark,px,coords[i],4.6,d.sample?"var(--bg)":a).attr("stroke",a);
        });
        const tag=text(mark,cx,H-14,id,soft,Math.min(fs,dx.step()*.4));
        probes.push(f=>tag.attr("fill",id===focus?"var(--blue)":id===f?ink:soft)
          .attr("font-weight",id===focus||id===f?700:450));
        const hit=rect(svg,dx(id),1,dx.step(),H-2,"transparent")
          .attr("class","family-focus").attr("data-id",id);
        target(hit,JV.names.family(id),pair.map(d=>[d.c.city,read(d)+" · "+int(d.n)+" 条"]),()=>selectFamily(id))
          .on("pointerenter.cross focus.cross",()=>preview(id)).on("pointerleave.cross blur.cross",()=>preview(focus));
      });
    }

    const familyOptions=D.families.map(f=>[f.id,f.label+" · "+segmentOf(f.id),f.label]);
    const field=(label,fn)=>h(".signal-row",null,h("span",null,label),
      selected.pair.map((d,i)=>h("b."+(i?"b":"a"),null,fn(d))));
    const cityList=cities.filter(c=>c.crawl===u.crawl);
    const pay=()=>set({...Studio.reset,scene:"lens",group:"c",fam:focus,city:u.city,city2:v.city,within:"a",
      filter:[-1,-1,-1,-1,seg.slice(1),0].join(",")});
    const selection={city:u.city,city2:v.city,fam:focus,cseg:seg};
    const cityPair=h(".pair.compare-pair.facet-cities",{role:"group","aria-label":"同组城市对比"},
          select("城市 A",cities.filter(c=>sampled(c,seg)).map(readCity),u.city,id=>choose(JV.core.get(id),focus),"A"),
          Studio.ib("swap","交换城市 A / B",()=>commit(seg,focus,v,u)),
          select("城市 B",cityList.filter(c=>c!==u).map(readCity),v.city,id=>choose(JV.core.get(id),focus,true),"B"));
    screen({
      title:"城市职位偏好",
      subtitle:"核心城市 · "+seg+" · "+(adjusted?"原城市不同组或缺段，已调整至 ":"同组对照 ")+u.crawl,
      views:cityViews(selection),draw,comparison,pointPick:["●","◆"],
      tools:[cityPair,select("查询段",segments.map(k=>[k,k+" 查询段"]),seg,changeSeg),
        select("职位族顺序",[["id","按编号"],["gap","两城分歧"],["city","A 城偏好"]],s.facetOrder,facetOrder=>keep({facetOrder}))],
      guide:legend([[up,"超出预期"],[down,"低于预期"],[null,"× 疑似漏采　· 低覆盖"],
        ...(Studio.showSmall("lq")?[[null,"空心为小样本"]]:[]),[null,guideLabel]],Studio.smallToggle("lq")),
      side:[select("定位职位族",familyOptions,focus,selectFamily),
        section(field("城市",d=>d.c.city),
          field("观察 / 预期",d=>int(d.n)+" / "+num(d.expected,1)),
          field("段内占比",d=>pct(d.n/d.total,2)),field("同组基准",d=>pct(d.expected/d.total,2)),
          field("区位熵",d=>d.v!=null?num(d.v,3):read(d)),
          selected.both?null:h("p",null,"该族不计入两城分歧。* 为小样本探索值。")),
        jump("核对 "+seg+" · "+focus+" 分城月薪",pay)],
      foot:s.slot==="b"?"仅可选择 "+u.crawl+" 组的其他城市 · 倍数为对数刻度":"点柱选 A · 点同组 ◆ 换 B · 倍数为对数刻度",more:link("校正与覆盖",method)
    });
  }
  Studio.cityFacets=cityFacets;
})();

