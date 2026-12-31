/* 同一查询段的所有职位族在各城共享列序。只有同组城市可展开对照。 */
(function () {
  "use strict";
  const {s,h,D,ink,a,b,soft,shade,grid,target,int,num,pct,select,keep,set,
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
  // 旧书签中的 facets 表示展开的职位偏好矩阵，lq 为收起状态。
  JV.registerField("cityAligned","0",v=>v==="0"||v==="1");
  let prior;
  const signedLog=d=>d.display>0?Math.log2(d.display):null;
  function cityFacets(cityViews){
    const seg=s.cseg,all=seg==="all";
    const cols=all?segments.flatMap(k=>L.columns[k]):L.columns[seg];
    const focus=cols.includes(s.fam)?s.fam:cols[0];
    const u=JV.core.get(s.city),v=JV.core.get(s.city2),pair=[u,v];
    const active=all?cities:cities.filter(c=>sampled(c,seg));
    const peers=active.filter(c=>c!==u&&c.crawl===u.crawl);
    const on=s.cityView==="facets"&&peers.includes(v);
    const ratio=on&&s.cityAligned==="1";
    // 跨组或缺段时只给出候选，用户主动展开后才更新城市。
    const partner=peers.includes(v)?v:d3.greatest(peers,c=>D.cities.sim[u.i][c.i]);
    const compare=(c,id=focus)=>{
      if(peers.includes(c))keep({city2:c.city,cityView:"facets",fam:id,titleId:""});
    };
    const pick=(c,id=focus)=>keep({fam:id,city:c.city,city2:c===v?u.city:v.city,titleId:"",
      cityView:on&&c.crawl===u.crawl?"facets":"lq",slot:"a"});
    const move=id=>keep({fam:id,titleId:"",cseg:all?"all":segmentOf(id),
      cityView:on&&(all||sampled(u,segmentOf(id)))?"facets":"lq"});
    const change=k=>keep({cseg:k,fam:k==="all"||L.columns[k].includes(focus)?focus:L.columns[k][0],
      cityView:on&&(k==="all"||sampled(u,k))?"facets":"lq",slot:"a"});
    const choose=(ev,c,id)=>{
      if(ev.shiftKey||(on&&s.slot==="b"))compare(c,id);
      else if(on&&pair.includes(c))move(id);
      else pick(c,id);
    };
    const data=cols.map(id=>{
      const byCity=cities.map(c=>cell(c,id));
      const cells=pair.map(c=>byCity[c.i]),[p,q]=cells.map(d=>d.v);
      const gap=p>0&&q>0?Math.abs(Math.log2(p/q)):null;
      return {id,cells,byCity,gap};
    });
    // 展开/收起不应打乱列序。无对照时可保留上一次同组分歧排序。
    const sameGroup=peers.includes(v);
    const ranked=data.filter(t=>t.gap!=null).sort((a,b)=>b.gap-a.gap);
    if(!all&&s.facetOrder==="gap"&&sameGroup)data.sort((a,b)=>(b.gap??-1)-(a.gap??-1));
    else if(!all&&s.facetOrder==="city")data.sort((a,b)=>(b.cells[0].v??-1)-(a.cells[0].v??-1));
    const selected=data.find(t=>t.id===focus);
    const shown=selected.cells.slice(0,on?2:1);
    const fmt=d=>d.display==null?(d.status==="未采集"?"缺":d.status==="疑似漏采"?"疑":d.sample?"少":"—"):read(d);
    const info=d=>[["主查询段",segmentOf(d.id)+" · "+d.c.crawl],["偏好倍数",read(d)],["覆盖",d.status],
      ...(d.status==="未采集"?[]:[["观察 / 预期",int(d.n)+" / "+num(d.expected,1)]])];
    const rowCap=Math.max(1,Math.ceil(d3.max(data,t=>d3.max(t.byCity,d=>Math.abs(signedLog(d)||0)))*2)/2);
    const tipText=t=>[[u.city,read(t.cells[0])],[v.city,read(t.cells[1])],
      ["B / A",t.gap==null?"不可比":num(t.cells[1].v/t.cells[0].v,3)+" 倍"]];
    const guideName=h("span.facet-current",null,"已选  "+JV.names.family(focus));
    function draw(svg,W,H){
      const {w,H:height}=Studio.detail.dimensions(svg,W,H,all?850:730,420);
      const rows=groupMap.flatMap(([,list])=>{
        const group=list.filter(c=>active.includes(c));
        if(on&&group.includes(u)){group.splice(group.indexOf(v),1);group.splice(group.indexOf(u)+1,0,v)}
        return group;
      });
      const left=103,top=all?66:40,right=4,dx=(w-left-right)/data.length;
      const pad=11,insert=on?Math.min(226,height*.335):0;
      const rh=(height-top-insert-pad*(new Set(rows.map(c=>c.crawl)).size-1)-6)/rows.length;
      const pos=new Map(),xs=new Map();
      let y0=top,start;
      rows.forEach((c,i)=>{
        if(i&&c.crawl!==rows[i-1].crawl)y0+=pad;
        pos.set(c.city,y0);y0+=rh;if(on&&c===u){start=y0;y0+=insert}
      });
      const motion=prior&&prior.w===w&&prior.height===height&&prior.seg===seg&&!matchMedia("(prefers-reduced-motion: reduce)").matches;
      const at=(g,x,y,ox,oy)=>{
        g.attr("transform","translate("+x+","+y+")");
        if(motion&&ox!=null&&oy!=null&&(x!==ox||y!==oy))g.node().animate([{transform:"translate("+ox+"px,"+oy+"px)"},{transform:"translate("+x+"px,"+y+"px)"}],{duration:365,easing:"cubic-bezier(.24,.76,.32,1)"});
      };

      const arc=on?svg.append("g"):null;
      // 水平滚动时保留城市名、读数轴和对齐按钮，矩阵仍在同一坐标系内。
      const pinned=svg.append("g").attr("data-city-axis","");
      rect(pinned,0,0,left,height,"var(--bg)");
      const axisLabels=pinned.append("g");
      const limit=Math.max(1.5,Math.ceil(d3.max(data,t=>{
        const [p,q]=t.cells.map(signedLog);
        return Math.max(Math.abs(p||0),Math.abs(q||0),t.gap||0)
      })*2)/2);
      const axis=d3.scaleLinear([-limit,limit],on?[start+insert-19,start+19]:[0,1]);
      // 平移整列的两个端点，两个状态共用比例尺，间距不变。
      const canTween=motion&&prior.on&&prior.pair===u.city+v.city&&prior.ratio!==ratio;
      if(on){
        rect(arc,left,start,w-left-right,insert,"var(--wash)",3).attr("opacity",.42);
        for(let j=-Math.floor(limit);j<=Math.floor(limit);j++){
          if(limit>3.5&&Math.abs(j)%2===1)continue;
          grid(arc,left,axis(j),w-right,axis(j),j?shade:ratio?a:ink,j?1:1.35).attr("stroke-dasharray",j?"3 4":null).attr("opacity",j?.88:.69);
          text(axisLabels,left-9,axis(j),j>=0?2**j+"×":"1/"+2**(-j)+"×",j?soft:ratio?a:ink,12,"end",j?500:750)
        }
        const toggle=axisLabels.append("g").attr("data-align","1");
        const caption=ratio?"还原":"对齐";
        rect(toggle,1,axis(0)-26,47,52,"var(--bg)",5).attr("stroke","var(--edge)");
        text(toggle,24,axis(0)-10,"⇅",a,18,"middle",650);
        text(toggle,24,axis(0)+10,caption,a,13,"middle",650);
        target(toggle,ratio?"还原同组预期线":"把 "+u.city+" 对齐到 1 倍线",[],()=>keep({cityAligned:ratio?"0":"1"}));
        text(axisLabels,3,start+14,ratio?"B / A":"同组预期",soft,12,"start");
        if(motion&&!prior.on)arc.node().animate([{opacity:0},{opacity:1}],{duration:350});
      }
      text(pinned,0,top-19,"组",soft,12,"start");text(pinned,left-9,top-19,"城市",soft,12,"end");
      if(all)for(const k of segments){
        const l=left+dx*data.findIndex(t=>segmentOf(t.id)===k),width=dx*L.columns[k].length;
        const head=svg.append("g");rect(head,l+1,1,width-2,22,"var(--wash)",3);
        text(head,l+width/2,12,k+"　展开",a,13,"middle",700);
        target(head,"查看 "+k,[],()=>change(k));
      }
      rows.forEach((c,i)=>{
        const g=svg.append("g"),label=pinned.append("g").attr("data-place",c.city);
        const active=c===u||on&&c===v,col=c===u?a:b;
        for(const row of [g,label])at(row,0,pos.get(c.city),0,prior?.pos.get(c.city));
        if(on&&pair.includes(c))rect(g,left+1,1,w-left-5,rh-2,col,3).attr("opacity",.052);
        if(active){
          rect(label,25,1,left-26,rh-2,col,3).attr("opacity",.11);
          rect(label,25,1,3,rh-2,col);
        }
        if(!i||rows[i-1].crawl!==c.crawl)text(label,0,rh/2,c.crawl,soft,12,"start",650);
        if(all)for(const k of segments)if(!sampled(c,k)){
          const l=left+dx*data.findIndex(t=>segmentOf(t.id)===k),width=dx*L.columns[k].length;
          rect(g,l+1,2,width-2,rh-4,"var(--wash)",2);
          text(g,l+width/2,rh/2,k+" 未采集",soft,Math.min(12,rh*.63))
        }
        const can=peers.includes(c);
        if(can||c===u)text(label,40,rh/2,c===u?"●":c===v&&on?"◆":"◇",active?col:b,13);
        text(label,left-9,rh/2,c.city,active?col:ink,14,"end",active?750:500);
        target(rect(label,25,0,left-25,rh,"transparent").attr("data-rowpick",c.city),
          can?"与 "+u.city+" 对照 "+c.city:"选择 "+c.city,[],()=>can?compare(c):pick(c))
      });
      const showRow=city=>svg.selectAll(".hover-number").attr("opacity",function(){return this.dataset.visible==="1"||this.dataset.numeral===city?1:0});
      const high=svg.append("g").attr("pointer-events","none");
      function preview(t){
        high.attr("transform","translate("+xs.get(t.id)+",0)").attr("opacity",t.id===focus?0:1);
        guideName.textContent=(t.id===focus?"已选  ":"预览  ")+JV.names.family(t.id)
      }
      rect(high,0,top-33,dx,height-top+31,ink,2).attr("opacity",.08);
      high.attr("opacity",0);
      data.forEach((t,i)=>{
        const x=left+i*dx,cx=dx/2,f=t.id===focus;
        xs.set(t.id,x);
        const layer=svg.append("g").attr("data-track",t.id).attr("data-family-col",t.id);
        at(layer,x,0,prior?.xs.get(t.id),0);
        if(f){
          rect(layer,0,top-34,dx,height-top+31,"var(--blue)",3).attr("opacity",.09);
          rect(layer,.4,top-34,dx-.8,height-top+31,"none",3).attr("stroke","var(--blue)").attr("stroke-width",1.6).attr("data-focus-band",t.id);
        }
        text(layer,cx,top-17,all?t.id.slice(1):t.id,f?"var(--blue)":ink,Math.min(14,dx*(all?.73:.43)),"middle",f?800:550);
        target(rect(layer,0,top-33,dx,32,"transparent"),JV.names.family(t.id),[],()=>move(t.id));
        for(const c of rows){
          const d=t.byCity[c.i];if(all&&d.status==="未采集")continue;const z=layer.append("g");
          at(z,0,pos.get(c.city),0,prior?.pos.get(c.city));
          const chosen=c===u||on&&c===v;
          const value=signedLog(d),edge=on&&chosen&&!all&&rh>=26;
          const space=on&&!all&&rh>=26?Math.min(16,rh*.42):0;
          const mid=rh/2+(edge?(c===u?1:-1)*space/2:0);
          if(value==null){
            text(z,cx,rh/2,fmt(d),d.status==="疑似漏采"?warn:soft,Math.min(12,dx*.65));
          }else{
            const y=mid-value/rowCap*(rh-space)*.46;
            const cw=dx*(all?.80:.72),x=(dx-cw)/2;
            const muted=on&&c.crawl!==u.crawl,color=value>=0?up:down;
            rect(z,1,1.4,dx-2,rh-2.8,color,2.2).attr("opacity",.045+Math.min(1,Math.abs(value)*.88)*(muted?.25:.36));
            grid(z,0,mid,dx,mid,soft,.75).attr("opacity",.38);
            const mark=rect(z,x,Math.min(y,mid),cw,Math.abs(y-mid),color,1.25)
              .attr("opacity",muted?.62:chosen?.95:.80);
            if(d.sample)mark.attr("fill","var(--bg)").attr("stroke",color).attr("stroke-width",1.1);
            if(!all&&dx>28&&rh>=23){
              const ty=edge?(c===u?space*.52:rh-space*.52):rh<31?rh/2:y<mid?rh-7:7;
              const visible=edge||f||(!on&&chosen);
              text(z,cx,ty,fmt(d),ink,Math.min(12,dx*.31,rh*.34),"middle",f||chosen?700:500)
                .attr("class","hover-number").attr("data-numeral",c.city).attr("data-visible",visible?"1":"0")
                .attr("opacity",visible?1:0).attr("paint-order","stroke").attr("stroke","var(--bg)")
                .attr("stroke-width",2.7).attr("stroke-linejoin","round");
            }
          }
          const hit=rect(z,0,0,dx,rh,"transparent").attr("data-matrix",c.city+"-"+t.id);
          target(hit,c.city+" · "+JV.names.family(t.id),info(d),ev=>choose(ev,c,t.id))
            .attr("tabindex",-1).on("pointerenter.col",()=>{preview(t);showRow(c.city)})
            .on("pointerleave.col",()=>{preview(selected);showRow()});
        }
        if(!on)return;
        const g=layer.append("g").attr("data-gap",t.id);
        if(motion&&!prior.on)g.node().animate([{opacity:0},{opacity:0,offset:.46},{opacity:1}],{duration:415});
        const [l,r]=t.cells.map(signedLog);
        const both=t.gap!=null;
        if(!both&&(ratio||(l==null&&r==null))){
          if(!all||sampled(u,segmentOf(t.id))){
            text(g,cx,axis(0)-12,"—",soft,12);
            if(!all)text(g,cx,axis(0)+13,"不可比",soft,10)
          }
        }else{
          const anchor=ratio?l:0;
          const p=l==null?null:axis(l-anchor),q=r==null?null:axis(r-anchor);

          const track=g.append("g").attr("data-point",t.id).attr("data-top",p).attr("data-bottom",q);
          if(canTween&&both){
            const slide=(ratio?1:-1)*(axis(l)-axis(0));
            track.node().animate([{transform:"translateY("+slide+"px)"},{transform:"translateY(0px)"}],{duration:620,easing:"cubic-bezier(.22,.7,.28,1)"})
          }
          const size=Math.min(4.1,dx*.19),half=Math.min(12,dx*.32);
          const win=l>r?a:b;
          if(both){
            const len=Math.abs(p-q);
            if(len>1.5){
              const dir=Math.sign(q-p);
              const ty=p+dir*len*.45;
              const d="M"+cx+","+p+" C"+(cx-half*.6)+","+p+" "+(cx-half)+","+ty+" "+(cx-half)+","+q+
                "H"+(cx+half)+" C"+(cx+half)+","+ty+" "+(cx+half*.6)+","+p+" "+cx+","+p+"Z";
              track.append("path").attr("d",d).attr("fill",win).attr("opacity",f?.88:.67);
              grid(track,cx-half,q,cx+half,q,win,1.9);
            }
            if(dx>=30&&(f||ranked.slice(0,3).includes(t))&&len>10){
              const txt=ratio?num(t.cells[1].v/t.cells[0].v,2)+"×":null;
              if(txt)text(track,cx,q+(q>p?11:-11),txt,win,Math.min(12,dx*.31),"middle",700)
                 .attr("paint-order","stroke").attr("stroke","var(--bg)").attr("stroke-width",3);
            }
          }
          if(p!=null){
            dot(track,cx,p,size,"var(--bg)").attr("stroke",a).attr("stroke-width",t.cells[0].sample?.8:1.9)
          }
          if(q!=null){
            grid(track,cx-half*.86,q,cx+half*.86,q,b,2.1)
              .attr("stroke-dasharray",t.cells[1].sample?"2 2":null);
          }
        }
        target(rect(g,0,start,dx,insert,"transparent"),JV.names.family(t.id),tipText(t),()=>move(t.id))
          .on("pointerenter.col",()=>preview(t)).on("pointerleave.col",()=>preview(selected))
      });
      const scroller=svg.node().parentElement;
      if(w>W){
        const leftEdge=prior?.seg===seg&&prior.w===w?prior.scroll:0,x=xs.get(focus);
        scroller.scrollLeft=x<leftEdge+left||x+dx>leftEdge+W?Math.max(0,x-(W+left)/2):leftEdge;
      }
      high.raise();pinned.raise();
      prior={w,height,seg,pos,xs,on,ratio,pair:u.city+v.city,scroll:scroller.scrollLeft};
      const layout=prior;
      scroller.onscroll=()=>{
        layout.scroll=scroller.scrollLeft;
        pinned.attr("transform","translate("+layout.scroll+",0)");
      };
      scroller.onscroll();
    }

    const field=(name,fn)=>h(".signal-row",null,h("span",null,name),shown.map((d,i)=>h("b."+(i?"b":"a"),null,fn(d))));
    const entry=c=>[c.city,c.city+" · "+c.crawl,c.city+" · "+c.crawl];
    const activeSeg=segmentOf(focus),[lhs,rhs]=shown;
    const rank=active.filter(c=>c.crawl===u.crawl).map(c=>selected.byCity[c.i])
      .filter(d=>d.v!=null).sort((a,b)=>b.v-a.v);
    const prompts=on?ranked.filter(t=>t.gap>0).slice(0,3).map(({cells:[p,q],id,gap},i)=>
      Studio.btn([h("span",null,id+"　"+(p.v>q.v?u.city:v.city)+" 较高"),h("b",null,num(2**gap,2)+" 倍")],
        ()=>move(id),i?"line-item":"line-item.largest-gap")):
      rank.map(d=>Studio.btn([h("span",null,d.c.city),h("b",null,num(d.v,3))],()=>pick(d.c),"line-item"));
    const lead=!on?read(lhs):selected.gap==null?"无法直接比较":selected.gap===0?"两城相同":
      (lhs.v>rhs.v?u:v).city+" 较高";
    const summary=on?(selected.gap==null?"仅在同组同段且两城均可比时计算倍数比。":
      u.city+" 为同组预期的 "+num(lhs.v,2)+" 倍，"+v.city+" 为 "+num(rhs.v,2)+" 倍。"):
      !active.includes(u)?"本段未覆盖 "+u.city+"。点矩阵内的城市换主城。":
      !sameGroup?"原两城分属不同采集组。点 ◇ 选择同组对照城。":"点同组城市名前的 ◇ 展开两行，比较各列。";
    const menus=h(".pair.compare-pair.facet-cities",{role:"group","aria-label":"同组城市对比"},
      select("城市 A",cities.map(entry),u.city,k=>pick(JV.core.get(k)),"A"),
      Studio.ib("swap","交换城市 A / B",()=>pick(v),{disabled:!sameGroup}),
      select("城市 B",[...(!sameGroup?[["","选择同组城市"]]:[]),...peers.map(entry)],sameGroup?v.city:"",k=>k&&compare(JV.core.get(k)),"B"));
    const toggle=()=>on?keep({cityView:"lq",slot:"a",cityAligned:"0"}):compare(partner);
    const help=()=>open("同组城市的职位偏好",
      h("p",null,"核心城市批次 B、C，含短期计酬。每个职位族按已归族记录最多的查询段归列。预期量用同采集组、同查询段的新一线型城市平均份额乘以本城该段已归族记录数。观察量除以预期量得到偏好倍数。"),
      h("p",null,"点同组城市名展开对照。选中图例 A 或 B 后点格换城，也可按住 Shift 点同组格换 B。悬停查看整行，点列名固定职位族。短柱相对同组预期，竖轴是对数刻度。"),
      h("p",null,"圆点表示 A，横线表示 B。点「对齐」把各列 A 移到 1 倍线，展开区读 B 除以 A。点「还原」回到同组预期。分歧排行按较高值除以较低值排列。"),
      h("p",null,"未采集、疑似漏采和小样本不参与倍数比和排序。小样本开关只补充观察量大于零的探索读数，用星号或空心柱标记。记录结构不代表招聘需求。"),
      Studio.btn("采集覆盖",()=>{Studio.close();set({scene:"data",dseg:seg});},"field"));
    screen({title:"职位偏好",views:cityViews(),subtitle:"核心城市 · "+(all?"按主查询段归列":seg+" 主查询段")+" · "+(ratio?"展开区 1 倍为主城":"1 倍为同组预期"),
      tools:[select("查询段",[["all","全部职位族"],...segments.map(k=>[k,k+" 查询段"])],seg,change),
        !all&&select("职位族顺序",[["id","按编号"],...(sameGroup?[["gap","两城分歧"]]:[]),["city","A 城偏好"]],
          !sameGroup&&s.facetOrder==="gap"?"id":s.facetOrder,facetOrder=>keep({facetOrder})),
        Studio.btn(on?"收起对照":!sameGroup&&partner?"对照 "+partner.city:"展开两城",toggle,"field",
          {disabled:!partner,title:!sameGroup&&partner?"与同组相似度最高的城市对照":null})],
      draw,pointPick:on?["●","◆"]:null,
      guide:legend([[up,"高于预期"],[down,"低于预期"],[null,"疑 · 疑似漏采　少 · 低覆盖"+(Studio.showSmall("lq")?"　* 小样本":"")],
        [null,guideName]],Studio.smallToggle("lq")),
      side:[menus,select("定位职位族",D.families.map(f=>[f.id,f.label+" · "+segmentOf(f.id),f.label]),focus,move),
        h(".stack",null,h("h3",null,focus+" · "+activeSeg+" · "+u.crawl),h(".detail-number",null,lead),h("p",null,summary)),
        section(field("城市",d=>d.c.city),field("观察 / 预期",d=>d.status==="未采集"?"—":int(d.n)+" / "+num(d.expected,1)),
          field("段内占比",d=>d.total?pct(d.n/d.total,2):"—"),field("同组基准",d=>d.total?pct(d.expected/d.total,2):"—"),
          field("偏好倍数",d=>d.v!=null?num(d.v,3):read(d)),
          on&&selected.gap!=null&&Studio.val(v.city+" / "+u.city,num(rhs.v/lhs.v,3)+" 倍")),
        prompts.length?section(h("h3",null,on?"分歧最大 · 较高值 / 较低值":"同组城市 · "+focus),...prompts):null,
        h("p",null,on?"圆点是 "+u.city+"，横线是 "+v.city+"。"+(ratio?"向上表示 B 较高。点「还原」查看各自偏好。":"点「对齐」将 A 移到 1 倍线，直接比较 B / A。"):
          "横看城市轮廓，纵看同一职位族。悬停查看整行读数，点列名固定。"),
        lhs.status!=="未采集"&&jump("核对 "+activeSeg+" · "+focus+" 分城月薪",()=>set({...Studio.reset,scene:"lens",group:"c",fam:focus,city:u.city,city2:v.city,within:"a",filter:[-1,-1,-1,-1,activeSeg.slice(1),0].join(",")}))],
      foot:all?"点段名展开 · 编号省略 J · 仅同组同段可比":seg+" 未采集　"+cities.filter(c=>!sampled(c,seg)).map(c=>c.city).join("　"),
      more:link("读图说明",help)});
  }
  Studio.cityFacets=cityFacets;
})();
