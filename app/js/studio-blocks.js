/* 城市相似度的采集诊断。改变两轴顺序时保留每个原始块对及其数值。 */
(function(){
  "use strict";
  const {s,h,screen,btn,keep,tabs,val,int,pct,txt,target,soft,a,b,blue,grid,ink}=Studio;
  const {blocks,cross,n,threshold}=JOBVIS_COLLECTION.query;
  JV.registerField("blockOrder","city",v=>["city","segment"].includes(v));
  const union=(i,j)=>blocks[i][3]+blocks[j][3]-cross[i][j];
  const score=(i,j)=>cross[i][j]/union(i,j);
  const code=i=>blocks[i][0]+" "+blocks[i][1]+" · "+blocks[i][2];
  const tone=i=>({S1:a,S2:blue,S3:b})[blocks[i][2]];
  const ids=d3.range(blocks.length);
  const bySeg=ids.slice().sort((i,j)=>blocks[i][2].localeCompare(blocks[j][2])||i-j);
  const sets=[[],[],[]];
  for(const i of ids)for(const j of ids.slice(i+1)){
    const group=blocks[i][0]===blocks[j][0]?0:blocks[i][2]===blocks[j][2]?1:2;
    sets[group].push(score(i,j));
  }
  const means=sets.map(v=>d3.mean(v));
  const max=d3.max(sets.flat());
  let previous;
  // 主段偏好矩阵每族只有一列。学历核对需取该族在两城的所有采集段。
  Studio.segmentDegrees = function(u, v, initial) {
    const data = JOBVIS_PAY_CITY.lq.bySegment;
    const cities = [u.city, v.city];
    const same = u.crawl === v.crawl;
    const body = h(".sd-body", {"aria-live":"polite"});
    const picker = Studio.select("核对职位族", Object.keys(data).map(id => [id, JV.names.family(id)]), initial, render);
    function render(id) {
      const blocks = cities.map(city => data[id][city]);
      const segments = [...new Set(blocks.flatMap(Object.keys))].sort();
      const common = same ? segments.filter(k => blocks.every(city => city[k]?.[3] === "可比")) : [];
      const row = (label, cells, kind="") => h(".sd-row"+kind, null, h("strong", null, label), cells);
      const cells = segments.map(k => row(k, blocks.map(city => {
        if (!city[k]) return h("div.sd-muted", null, "未采集");
        const [n, degree, expected, status] = city[k];
        return h("div", null,
          h("b", null, n ? int(degree)+" / "+int(n) : "0 条"),
          h("span"+(status==="疑似漏采"?".sd-alert":".sd-muted"), null,
            status+" · 预期 "+Studio.num(expected,1)));
      }), common.includes(k)?".sd-common":""));
      function summary(label, keys) {
        return row(label, blocks.map((city,i) => {
          const rows = keys.map(k => city[k]).filter(Boolean);
          const total = d3.sum(rows, d => d[0]), count = d3.sum(rows, d => d[1]);
          if (!total) return h("div.sd-muted", null, "无记录");
          return h("div", null, h(".sd-number", null, h("b."+(i?"b":"a"), null, pct(count/total,2)),
            h("span.sd-muted", null, int(count)+" / "+int(total))),
            h(".sd-track", null, h("i", {style:"width:"+100*count/total+"%;background:"+(i?b:a)})));
        }), ".sd-summary");
      }
      body.replaceChildren(
        row("查询段", cities.map((city,i) => h("b."+(i?"b":"a"), null, city+" · "+[u,v][i].crawl)), ".sd-head"),
        ...cells,
        h("p", null, "各段列出本科及以上条数 / 本族记录数。预期为同组同段基准下的本族记录数。"),
        h("h3", null, id+"　本科及以上占比"),
        summary("全部可见", segments),
        common.length ? summary("共同有效", common) : h(".sd-empty", null,
          same ? "两城没有共同有效段，无法对照。" : "两城采集组不同，仅展示各城记录。请改选同组城市。"),
        h("p", null, (common.length ? "共同有效段为 "+common.join("、")+"，只合计两城均可比的记录。" : "")+
          "条长按 0–100% 绘制。全部可见包含低覆盖记录，未采集不补零。查询段无时间顺序。"));
    }
    render(initial);
    Studio.open("分段学历对照", h(".sd-panel", null, picker, body));
  };

  Studio.queryBlocks=function(views,pair){
    const aligned=s.blockOrder==="segment";
    const order=aligned?bySeg:ids, focus=[s.city,s.city2];
    const matches=(i,j)=>blocks[i][0]===s.city&&blocks[j][0]===s.city2;
    const pairs=ids.filter(i=>blocks[i][0]===s.city).flatMap(i=>ids.filter(j=>matches(i,j)).map(j=>[i,j]));
    const draw=(g,w,H)=>{
      const left=w<450?53:80,top=left+3,z=Math.min(w-left-4,H-top-4)/order.length;
      const start=(w+left-z*order.length)/2;
      const scale=d3.scaleLinear([0,max],[Studio.css("wash"),Studio.css("a")]);
      const x=i=>start+order.indexOf(i)*z, y=i=>top+order.indexOf(i)*z;
      const animate=previous?.el&&!previous.el.isConnected&&previous.width===w&&previous.order!==order&&
        !matchMedia("(prefers-reduced-motion:reduce)").matches;
      const move=(node,i,j,tx,ty)=>{
        node.attr("transform","translate("+tx+","+ty+")");
        if(!animate)return;
        const shift=k=>k==null?0:(previous.order.indexOf(k)-order.indexOf(k))*z;
        node.node().animate([{transform:"translate("+(tx+shift(j))+"px,"+(ty+shift(i))+"px)"},{transform:"translate("+tx+"px,"+ty+"px)"}],{duration:550,easing:"ease-in-out"});
      };
      for(const i of order){
        const [city,batch]=blocks[i],high=focus.includes(city),font=Math.max(8,Math.min(z*.77,14));
        const row=g.append("g"),col=g.append("g");
        move(row,i,null,start-6,y(i)+z/2);move(col,null,i,x(i)+z/2,top-6);
        const label=city+" "+batch;
        txt(row,-4,0,label,high?ink:soft,"end",font,high?800:500);
        txt(col,4,0,label,high?ink:soft,"start",font,high?800:500).attr("transform","rotate(-66)");
        grid(row,1,-z*.45,1,z*.45,tone(i),4);
        grid(col,-z*.45,1,z*.45,1,tone(i),4);
      }
      for(const i of order)for(const j of order){
        const cell=g.append("g").attr("data-block",i+"-"+j);
        move(cell,i,j,x(j),y(i));
        if(i===j){grid(cell,2,z-2,z-2,2,soft);continue;}
        const v=score(i,j),highlight=matches(i,j)||matches(j,i),same=blocks[i][0]===blocks[j][0];
        const sameSegment=blocks[i][2]===blocks[j][2];
        const mark=cell.append("rect").attr("width",z-.8).attr("height",z-.8).attr("rx",1)
          .attr("fill",scale(v)).attr("stroke",highlight?"var(--coral)":"none").attr("stroke-width",2.1)
          .attr("stroke-dasharray",highlight&&!sameSegment?"3 2":null);
        target(mark,code(i)+" × "+code(j),[["交集 / 并集",int(cross[i][j])+" / "+int(union(i,j))],["锚点编码重合率",pct(v)]],
          same?null:()=>keep({city:blocks[i][0],city2:blocks[j][0]}),same?"同一城市的两个批次":"选择两座城市");
        mark.attr("tabindex",highlight?0:-1);
      }
      previous={el:g.node(),width:w,order};
    };
    screen({title:"采集分段",subtitle:"核心城市 · 采集诊断 · "+int(n)+" 条记录",
      views,tools:[tabs([["city","按城市"],["segment","按查询段"]],s.blockOrder,blockOrder=>keep({blockOrder}))],
      legend:"所选两城 · 实框同段，虚框跨段",draw,
      side:[...pair,
        h(".section.stack",null,h("h3",null,"锚点职位编码的平均重合率"),
          means.map((v,i)=>h(".block-rate",null,["同城两批","异城同段","异城异段"][i],
            h("div",null,h("i",{style:"width:"+v/max*100+"%;background:"+(i===1?a:blue)})),h("b",null,pct(v)))),
          h("p",null,"同一批格子按查询段排列后，相似的块会聚在一起。")),
        h(".section.stack",null,h("h3",null,s.city+" 与 "+s.city2+" 的采集块"),
          pairs.map(([i,j])=>{
            const same=blocks[i][2]===blocks[j][2];
            const highlight=on=>[i+"-"+j,j+"-"+i].forEach(key=>
              document.querySelector('[data-block="'+key+'"] rect')?.classList.toggle("block-focus",on));
            return h(".block-pair"+(same?".same":""),{tabindex:0,"data-match":String(same),
              onpointerenter:()=>highlight(true),onpointerleave:()=>highlight(false),
              onfocus:()=>highlight(true),onblur:()=>highlight(false),
              title:int(cross[i][j])+" / "+int(union(i,j))},
              h("span",null,(same?"同段":"跨段")+" · "+code(i)+" × "+code(j)),h("b",null,pct(score(i,j))));
          }),
          h("p",null,"锚点为核心批次中至少出现 "+threshold+" 次的职位编码。按交集数除以并集数计算，含未归族记录。")),
        h("p",null,"校正后城市相似度综合职位族、行业和薪酬门槛，不能用上述重合率替代。")],
      foot:"B、C 为采集批次，S1–S3 为推断的查询段。斜线为自身。"});
  };
})();
