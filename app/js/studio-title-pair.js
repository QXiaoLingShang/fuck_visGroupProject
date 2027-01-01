/* 两个编码共用现有散点和各自的全段画像。职位族 A、B 不用作编码对照的分母。 */
(function () {
  "use strict";
  const {s,h,btn,select,tabs,int,pct,num,keep,duos,blue,ink,a,b}=Studio;
  const titles=JOBVIS_ENTERPRISE_TITLES.titles;
  const byId=new Map(titles.map(t=>[t.id,t]));
  const industry=new Map(JV.D.titles.map(t=>[t.id,t]));
  JV.registerField("titleRef","",value=>{
    if (!value) return true;
    const parts=value.split(",");
    return parts.length===2&&parts[0]!==parts[1]&&parts.every(k=>byId.has(k));
  });
  function label(t){return t.id+" · "+t.fam;}
  const pay=t=>t.sal[1];
  function compare(f,t){
    if (!f||!t||f.id===t.id) return;
    const reset=s.titleRef.startsWith(f.id+",")?{tjPage:"",tjPick:"",tjBack:""}:{...Studio.titleJoint.blank,tj:""};
    keep({...reset,titleId:f.id,titleRef:f.id+","+t.id,selection:""});
  }

  // 同主族同中位数优先，组内按记录数排序。它只是比较起点，不是综合相似度。
  function options(f){
    const priority=t=>(f.fam===t.fam?0:2)+(pay(f)===pay(t)?0:1);
    return titles.filter(t=>t!==f).sort((u,v)=>priority(u)-priority(v)
      ||Math.abs(pay(u)-pay(f))-Math.abs(pay(v)-pay(f))||v.n-u.n||u.id.localeCompare(v.id));
  }
  const percentGap=(x,y)=>num(100*Math.abs(x-y),1)+" 个百分点";
  function offer(f){
    const candidates=options(f),first=candidates[0];
    const active=s.titleRef.split(",");
    const other=active[0]===f.id?byId.get(active[1]):null;
    const exit=()=>keep({...Studio.titleJoint.blank,titleRef:"",tj:""});
    const trigger=other
      ?btn("结束对照",exit,"field.active.title-compare")
      :btn("对照职位",()=>compare(f,first),"field.title-compare",{
        title:"固定 "+f.id+"，先比较 "+label(first)+"。优先选同主族、同月薪中位数的编码，可自行更换。"});
    const choose=t=>compare(f,t);
    if(!other)return {trigger,choose};
    const list=[f,other];
    const index=t=>list.findIndex(u=>u.id===t.id);
    function inspector(citySummary,compact=false){
      const k=s.pane==="exp"?"exp":"edu";
      const bands=k==="edu"?JV.EDU:JV.EXP;
      const series=bands.map((name,i)=>[name,f.tower[k][i],other.tower[k][i]]).reverse();
      const row=(name,value,extra="")=>h(".tp-row"+extra,null,h("span",null,name),list.map(t=>h("strong",null,value(t))));
      const codeSelect=select("对照职位编码",candidates.map(t=>[
        t.id,label(t)+"　中位 "+pay(t)+" 千元　"+int(t.n)+" 条",t.id
      ]),other.id,id=>choose(byId.get(id)));
      const same=[f.fam===other.fam?"同主族":"跨主族",pay(f)===pay(other)?"月薪中位数相同":"月薪中位数不同"].join(" · ");
      return [
        h(".tp-top",null,
          h(".tp-row.tp-codes",null,h("span",null,"职位编码"),
            h("strong.tp-base",null,f.id),codeSelect),
          row("主族",t=>t.fam+" · "+pct(Studio.evidence.purity[t.id][0]/t.n)),
          row("月薪记录",t=>int(t.n)+" 条"+(t.low?"*":"")),
          row("中位数 / 千元",t=>String(pay(t)),".tp-median"),
          !compact && row("四分位区间",t=>t.sal[0]+"–"+t.sal[2]),
          !compact && row("几何均值",t=>num(t.gmean,2)),
          !compact && row("主要行业",t=>{
            const info=industry.get(t.id);
            return info.top_ind+" · "+pct(info.top_ind_share);
          }),
          !compact && row("首位城市",citySummary),
          !compact && h("p",null,same+"。行业、城市按各编码计。"+(list.some(t=>t.low)?"* 样本较少。":""))),
        h(".section.grow.tp-levels",null,
          h(".bar-head",null,h("h3",null,"招聘要求"),Studio.titleJoint.tabs(f,k)),
          Studio.titleJoint.warning(f),
          duos(series,pct,null,1)),
        h(".tp-bottom",null,
          h(".row",null,"本科及以上占比",h("span.a",null,pct(f.bachelor)),h("span.b",null,pct(other.bachelor))),
          h(".row",null,h("b",null,"相差 "+percentGap(f.bachelor,other.bachelor)),
            Object.hasOwn(JOBVIS_TITLE_CHECKS,f.id)?
              btn("核对首个编码",()=>Studio.reviewFamily(f.id),"link",{title:"在 S2 月薪中核对 "+f.id+" 的同条件报价"}):
              h("span",{title:"首个编码在 S2 月薪样本中未达到企业数门槛"},"首码样本不足以复核"))),
      ];
    }
    function marks(g,x,y,r,amount,inFrame){
      const layer=g.append("g").attr("class","title-pins").attr("pointer-events","none");
      const xy=list.map(t=>[x(amount(t)),y(t.bachelor)]);
      const [[x0,y0],[x1,y1]]=xy;
      const both=list.every(inFrame);
      const close=both&&Math.abs(y0-y1)<45&&Math.abs(x0-x1)<170;
      const dist=Math.hypot(x1-x0,y1-y0);
      const radii=list.map(t=>r(t.n)+3);
      if (both && dist<5) radii[1]=Math.max(radii[1],radii[0]+5);
      if(both && dist>radii[0]+radii[1]+5){
        const dx=(x1-x0)/dist,dy=(y1-y0)/dist;
        const ends=[x0+dx*radii[0],y0+dy*radii[0],x1-dx*radii[1],y1-dy*radii[1]];
        Studio.grid(layer,...ends,"var(--bg)",4);
        Studio.grid(layer,...ends,ink,1.6).attr("stroke-dasharray","4 3");
      }
      list.forEach((t,i)=>{
        if(!inFrame(t))return;
        const [cx,cy]=xy[i],stroke=i?b:a;
        const radius=radii[i], flip=cx>x.range()[1]-113;
        const outer=Studio.point(layer,cx,cy,radius,"none");
        outer.attr("stroke","var(--bg)").attr("stroke-width",5);
        Studio.point(layer,cx,cy,radius,"none").attr("stroke",stroke).attr("stroke-width",2.4);
        const lower=i===+(y1>=y0);
        const lo=y.range()[1],hi=y.range()[0]-5;
        const labelY=close?(lower?Math.min(hi,Math.max(lo+20,cy+9)):Math.max(lo,Math.min(hi-20,cy-9))):Math.min(hi,cy);
        Studio.label(layer,cx+(flip?-1:1)*(radius+6),labelY,
          t.id,stroke,14,flip?"end":"start");
      });
      if(!both)Studio.txt(layer,x.range()[1]-4,19,"对照点在当前范围外 · 按 0 恢复全图",ink,"end",13);
    }
    function guide(){
      const make=(tone,text)=>h("span.key",null,h("i.key-mark",{style:"--swatch:"+tone}),text);
      const box=document.querySelector('.plot[data-view="titles"]')?.guide?.querySelector(".encoding");
      box?.replaceChildren(make(a,f.id),make(b,other.id),make(blue,"其他编码"),
        h("span.key.note",null,"圆面积随记录数增加"));
    }
    return {other,trigger,choose,index,inspector,marks,guide};
  }
  Studio.titlePair=offer;
})();
