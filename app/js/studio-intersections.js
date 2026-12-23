/* 企业是计数单位。先按所选四族做互斥分组，再核对每家企业能否在同城、同段凑齐该组。 */
(function () {
  "use strict";
  const {s,h,D,E,grid,target,int,pct,select,btn,pair,open,screen,keep,set,jump,
    evidence,ink,blue,soft,a,b,shade}=Studio;
  const {rect,dot,text,row,link,section,legend,dimensions}=Studio.detail;
  const palette=[a,b,"var(--ice)","var(--lilac)"];
  const fills=[a,blue,"var(--edge)"];
  const levels=["同城同段","同城跨段","仅跨城"];
  const valid=id=>JV.fam.has(id);
  JV.registerField("famC","J03",valid);
  JV.registerField("famD","J13",valid);
  JV.registerField("setMask","3",v=>/^([1-9]|1[0-5])$/.test(v));
  JV.registerField("setView","multi",v=>["multi","ab","all"].includes(v));
  JV.registerField("setUnit","count",v=>["count","share"].includes(v));

  const members=(ids,mask)=>ids.filter((_,i)=>mask&(1<<i));
  const keys=["fam","fam2","famC","famD"];
  const validCohort=v=>{
    const [type,...ids]=v.split("."), mask=ids.pop();
    return type==="set" && ids.length===4 && new Set(ids).size===4 && ids.every(valid) && /^([1-9]|1[0-5])$/.test(mask);
  };
  const unpack=v=>{const ids=v.split(".").slice(1);return {mask:+ids.pop(),ids};};
  function cohortLabel(v) {
    const {ids,mask}=unpack(v);
    return "组合企业 · "+members(ids,mask).join("+")+(mask===15?"":"（不含 "+members(ids,15^mask).join("/")+"）");
  }
  function returnToSet(){
    const {ids,mask}=unpack(s.within);
    set({...Studio.reset,scene:"jobs",jview:"sets",titleId:"",setMask:String(mask),
      setView:members(ids,mask).length===1?"all":s.setView==="ab" && (mask&3)!==3?"multi":s.setView,
      ...Object.fromEntries(keys.map((k,i)=>[k,ids[i]]))});
  }

  let cached;
  function summarize(ids) {
    const key=ids.join(".");
    if (cached?.key===key) return cached;
    const d=Studio.decode(), bits=new Uint8Array(E.families.length), cities=E.cities.length;
    ids.forEach((id,i)=>bits[E.families.indexOf(id)]=1<<i);
    const total=1+d3.max(d.firm), masks=new Uint8Array(total);
    const local=new Map(), blocks=new Map();
    for(let i=0;i<E.n;i++){
      const bit=bits[d.f[i]];
      if(!bit) continue;
      const firm=d.firm[i], city=firm*cities+d.c[i], block=city*4+d.seg[i];
      masks[firm]|=bit;
      local.set(city,(local.get(city)||0)|bit);
      blocks.set(block,(blocks.get(block)||0)|bit);
    }
    const level=new Uint8Array(total);
    for(const [city,mask] of local) {
      const firm=Math.floor(city/cities);
      if(mask===masks[firm]) level[firm]=1;
    }
    for(const [block,mask] of blocks) {
      const firm=Math.floor(block/(cities*4));
      if(mask===masks[firm]) level[firm]=2;
    }
    const rows=d3.range(16).map(mask=>({mask,ids:members(ids,mask),n:0,parts:[0,0,0]}));
    for(let i=0;i<total;i++){
      const mask=masks[i];
      if(!mask) continue;
      rows[mask].n++;
      rows[mask].parts[2-level[i]]++;
    }
    const support=ids.map((_,i)=>d3.sum(rows,r=>r.mask&(1<<i)?r.n:0));
    const p=E.cohire.find(r=>ids.slice(0,2).includes(r.family_a) && ids.slice(0,2).includes(r.family_b));
    if(d3.sum(rows,r=>(r.mask&3)===3?r.n:0)!==p.shared) throw Error("共招企业合计与核对表不一致");
    cached={key,rows,masks,support,p};
    return cached;
  }
  function companyFilter(v) {
    const {ids,mask}=unpack(v), {masks}=summarize(ids);
    return firm=>masks[firm]===mask;
  }
  function outside(ids,masks,mask,includeOthers=false) {
    const d=Studio.decode(), firms=E.families.map(()=>new Set());
    for(let i=0;i<E.n;i++) {
      const observed=masks[d.firm[i]];
      if(includeOthers ? (observed&mask)===mask : observed===mask) firms[d.f[i]].add(d.firm[i]);
    }
    return E.families.map((id,i)=>({id,n:firms[i].size})).filter(r=>r.n && !ids.includes(r.id))
      .sort((u,v)=>v.n-u.n||u.id.localeCompare(v.id));
  }
  function explain(){
    open("多族组合怎么读",
      h("h3",null,"一列对应一种组合"),
      h("p",null,"核心城市的已归族记录，含短期计酬。先按企业在四个入选族中出现的完整集合归列，每家企业只计一次。暗点只排除所选四族中的相应族。也可能招聘其他职位。"),
      h("h3",null,"同城同段优先"),
      h("p",null,"一家企业只要有一个城市的同一查询段包含列内全部亮点，就计入同城同段。否则，若能在同城凑齐，计入同城跨段。其余计入仅跨城。查询段代表采集范围，不能据此判断招聘同期发生。单族列天然满足同城同段。"),
      h("p",null,"右栏 A、B 共招不限制 C、D，按两族单独核算。同一列的共招地点要求覆盖全部亮点，不能把各列的同城数相加当作 A、B 同城数。"),
      h("p",null,"自动选 C、D 时，以所有同时招聘 A、B 的企业为范围，按发布其他族的企业数取前两族。并列按编号。底部各柱仅看选中列，两个范围不同。"),
      h("h3",null,"参照与下钻"),
      h("p",null,"两族置换区间见企业共招，不能判定多族组合显著。选中列后，图下方按该列企业在其他族的去重覆盖数排序，各族之间可重叠。进入市场探索时固定该列企业，显示其全部已归族记录。"));
  }
  function intersections(views) {
    // 从其他视图带回的 A、B 可能占用 C、D，保留前两族并按编号补足。
    const ids=[...new Set([...keys.map(k=>s[k]),"J03","J13",...E.families])].slice(0,4);
    const {masks,support,rows,p}=summarize(ids);
    const all=rows.slice(1).filter(r=>s.setView==="all" || (s.setView==="ab" ? (r.mask&3)===3 : r.ids.length>=2))
      .sort((u,v)=>v.n-u.n||u.mask-v.mask);
    const current=all.find(r=>r.mask===+s.setMask)||rows[3];
    const rest=outside(ids,masks,current.mask), share=s.setUnit==="share";
    const suggested=outside(ids.slice(0,2),masks,3,true).slice(0,2);
    const key=ids.slice(0,2).sort().join(""), [local,,block]=evidence.pairs[key].firms;
    const names=D.families.map(f=>[f.id,f.label,f.id+" · "+f.desc.split("·")[0]]);
    const change=(i,id)=>{
      const next=ids.slice(), j=ids.indexOf(id);
      if(j>=0) next[j]=next[i];
      next[i]=id;
      keep({...Object.fromEntries(keys.map((k,i)=>[k,next[i]])),titleId:""});
    };
    const options=names.filter(([id])=>!ids.includes(id)||ids.indexOf(id)>=2);
    const read=r=>r.ids.join(" + ");
    const go=()=>set({...Studio.reset,scene:"lens",group:"f",within:["set",...ids,current.mask].join("."),
      fam:current.ids[0],fam2:current.ids[1]||rest[0]?.id||"",titleId:"",
      filter:"-1,-1,-1,-1,-1,4",order:"firms"});
    function draw(svg,width,height) {
      const {w,H,fs}=dimensions(svg,width,height);
      const left=Math.min(w*.26,242), foot=Math.min(126,H*.235), dh=Math.min(48,H*.084);
      const y0=H-foot-dh*4-15;
      const cy=i=>y0+dh*(i+.72);
      const x=d3.scaleBand(all.map(r=>r.mask),[left+5,w-3]);
      const step=x.bandwidth(),bar=Math.min(64,step*.59);
      const peak=share?1:d3.max(all,r=>r.n)||1;
      const y=d3.scaleLinear([0,peak],[y0,44]);
      text(svg,6,14,"当前范围的企业数 · 家",soft,fs,"start");
      const total=d3.sum(all,r=>r.n);
      text(svg,4,61,int(total),ink,fs*2.5,"start",700);
      text(svg,6,95,all.length+" 种互斥组合",soft,fs,"start");
      text(svg,6,y0-12,"各族全部发布企业",soft,fs,"start");
      for (const tick of [.5,1]) {
        grid(svg,left+6,y(peak*tick),w-2,y(peak*tick),shade).attr("stroke-dasharray","3 5");
        text(svg,left-3,y(peak*tick),share?pct(tick,0):int(peak*tick),soft,fs-1,"end");
      }
      grid(svg,left,y0,w,y0);
      ids.forEach((id,i)=>{
        const y=cy(i), span=(left-125)*support[i]/d3.max(support);
        if(!(i%2)) rect(svg,0,y-dh*.47,w,dh*.94,"var(--wash)",3);
        text(svg,6,y,"ABCD"[i]+"  "+id,palette[i],fs+1,"start",700);
        rect(svg,left-65-span,y-5,span,10,palette[i],2);
        text(svg,left-7,y,int(support[i]),soft,fs,"end");
      });
      const cursor=svg.append("g").attr("data-track","chosen").attr("data-pos",x(current.mask))
        .attr("pointer-events","none");
      rect(cursor,x(current.mask)+2,4,step-4,cy(3)+dh*.48-4,"var(--blue)",6).attr("opacity",.11);
      grid(cursor,x(current.mask)+4,4,x(current.mask)+step-4,4,blue,2);
      for (const r of all){
        const cx=x(r.mask)+step/2;
        const col=svg.append("g").attr("class","combination").attr("data-mask",r.mask)
          .attr("aria-pressed",r===current);
        let offset=0;
        r.parts.forEach((count,i)=>{
          const amount=share && r.n?count/r.n:count;
          if(amount) rect(col,cx-bar/2,y(offset+amount),bar,y(offset)-y(offset+amount),fills[i]);
          offset+=amount;
        });
        text(col,cx,y(offset)-12,int(r.n),r===current?ink:soft,Math.min(fs+1,step*.31),"middle",650);
        const indexes=d3.range(4).filter(i=>r.mask & (1<<i));
        grid(col,cx,cy(indexes[0]),cx,cy(indexes.at(-1)),r===current?ink:soft,2.5);
        ids.forEach((id,i)=>{
          const on=r.mask&(1<<i);
          dot(col,cx,cy(i),on?Math.min(9,dh*.22):3.5,on?palette[i]:"var(--edge)").attr("opacity",on?1:.45);
        });
        rect(col,x(r.mask)+1,6,step-2,cy(3)+dh*.46-6,"transparent").attr("class","column-hit");
        target(col,read(r),[["组合企业",int(r.n)+" 家"],...levels.map((t,i)=>[t,int(r.parts[i])+" 家"+(r.n?" · "+pct(r.parts[i]/r.n):"")])],
          ()=>keep({setMask:String(r.mask)}));
      }
      const bottom=H-foot+5;
      grid(svg,0,bottom,w,bottom,shade);
      text(svg,4,bottom+22,"这 "+int(current.n)+" 家企业还招哪些职位族？",ink,fs+1,"start",600);
      const hint=text(svg,w-5,bottom+22,"点柱替换 C，Shift 点选替换 D",soft,fs,"end");
      if(!rest[0]?.n){
        text(svg,w/2,bottom+foot*.67,current.n?"未见四族以外的职位":"此组合未观察到企业",soft,fs);
        return;
      }
      const bx=d3.scaleBand(rest.map(t=>t.id),[3,Math.min(w-3,rest.length*66)]).padding(.2);
      const by=d3.scaleLinear([0,rest[0].n],[H-22,bottom+42]);
      rest.forEach((t,i)=>{
        const px=bx(t.id), bw=bx.bandwidth(), g=svg.append("g").attr("class","extra-family");
        const bar=rect(g,px,by(t.n),bw,H-22-by(t.n),blue,1).attr("opacity",.8);
        if (i%Math.ceil(37/bx.step())===0) text(g,px+bw/2,H-9,t.id,soft,fs-1);
        rect(g,px-1,bottom+31,bw+2,foot-32,"transparent");
        target(g,JV.names.family(t.id),[["发布企业",int(t.n)+" / "+int(current.n)+" 家"],["占该组合",pct(t.n/current.n)]],
          e=>change(e.shiftKey?3:2,t.id))
          .on("pointerenter.mark focus.mark",()=>{bar.attr("fill",b); hint.text(t.id+" · "+int(t.n)+" 家 · "+pct(t.n/current.n));})
          .on("pointerleave.mark blur.mark",()=>{bar.attr("fill",blue);hint.text("点柱替换 C，Shift 点选替换 D");});
      });
    }

    screen({
      title:"企业共招组合",subtitle:"核心城市 · 含短期计酬 · 按企业去重",views,draw,
      tools:[select("组合范围",[["multi","多族共招"],["ab","包含 A、B"],["all","全部组合"]],s.setView,
        v=>keep({setView:v,setMask:v==="ab"?"3":String(current.mask)})),
        select("柱高",[["count","企业数量"],["share","组合内占比"]],s.setUnit,setUnit=>keep({setUnit}))],
      guide:legend(levels.map((name,i)=>[fills[i],name]),h("span",null,"柱顶为企业数 · 亮点为完整组合")),
      side:[...pair("共招职位族",ids[0],ids[1],names,(x,y)=>change(x!==ids[0]?0:1,x!==ids[0]?x:y)),
        h(".pair.extra-pair",null,select("加入职位族 C",options,ids[2],v=>change(2,v),"C"),
          select("加入职位族 D",options,ids[3],v=>change(3,v),"D")),
        section(h("h3",null,"A、B 共招"),
          row(h("strong.detail-number.a",null,int(p.shared)+" 家"),h("span",null,"企业交并比 "+pct(p.jaccard,2))),
          row(h("span",null,"其中同城 "+int(local)+" 家"),h("span",null,"同城同段 "+int(block)+" 家")),
          row(link("核对共同样本",()=>evidence.compare()),
            suggested.length===2?btn("按共招选 C、D",()=>keep({famC:suggested[0].id,famD:suggested[1].id,
              setView:"ab",setMask:"3"}),"link",{title:suggested.map(t=>t.id+" · "+int(t.n)+" 家").join("，")}):null)),
        section(row(h("h3",null,"选中组合"),h("strong",null,int(current.n)+" 家")),
          h("strong.set-members",null,read(current)),
          h("p",null,current.mask===15?"四族均有记录。":"四族中未见 "+members(ids,15^current.mask).join("、")+"，允许其他族。"),
          levels.map((name,i)=>h(".detail-band",null,h("span",null,name),h("i",null,
            h("em",{style:"background:"+fills[i]+";width:"+(current.n?100*current.parts[i]/current.n:0)+"%"})),
            h("b",null,int(current.parts[i])+" 家")))),
        current.n?jump("查看这 "+int(current.n)+" 家企业的全部职位",go):h("p",null,"本列无企业，点选其他组合。")],
      foot:"点列看组合 · 同城与同段须覆盖该列全部亮点",more:link("组合口径",explain)
    });
  }
  Object.assign(Studio,{intersections,companyFilter,cohortLabel,validCohort,returnToSet});
})();

