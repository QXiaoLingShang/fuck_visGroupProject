/* Q2：职位全码 → 同行门槛 → 城市 → 区间。沿用市场列存与工作台导航。 */
(function () {
  "use strict";
  const {s,h,btn,keep,pct,E}=Studio;
  let index, loading=false, failure="";
  const titles=new Map(JOBVIS_ENTERPRISE_TITLES.titles.map(t=>[t.id,t]));
  // 只在实际进入联合视图时加载和校验。字段顺序与导出端 version() 一致。
  async function loadIndex(){
    if(!window.JOBVIS_TITLE_JOINT){
      await new Promise((resolve,reject)=>{
        const script=document.createElement("script");
        script.src="build/title-joint.js";
        script.onload=resolve;
        script.onerror=reject;
        document.head.append(script);
      });
    }
    const data=window.JOBVIS_TITLE_JOINT;
    const keys=["n","families","cities","industries","midpoints","ratios",
      "f","c","i","e","x","seg","m","firm","pay","range"];
    const parts=[keys.map(k=>E[k]),Array.from(titles.values(),t=>[t.id,t.fam,t.n,t.sal[1]]),
      Object.keys(data.rows).sort().map(id=>[id,data.rows[id]]),
      Object.entries(data.ends).sort(([a],[b])=>a-b)];
    const bytes=new TextEncoder().encode(JSON.stringify(parts));
    const digest=await crypto.subtle.digest("SHA-256",bytes);
    const version=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,"0")).join("");
    if(data.version!==version)throw Error("联合数据版本不一致");
    index=data;
  }
  function ready(){
    if(index)return true;
    if(!loading&&!failure){
      loading=true;
      loadIndex().catch(()=>{
        failure=!window.JOBVIS_TITLE_JOINT?"缺少本机联合索引":!window.crypto?.subtle?
          "请从本机文件或本机预览打开":"联合数据版本不一致";
      }).finally(()=>{
        loading=false;
        if(s.scene==="jobs"&&s.jview==="titles"&&s.tj)Studio.jobs();
      });
    }
    return false;
  }
  // 书签只保存编码内序号，不向地址栏写入市场行号。更换数据后不恢复逐条锁定。
  const pick=(id,j)=>index.version.slice(0,24)+"."+id+"."+j;
  const pageSize=96;
  const colors=["var(--edge)","var(--lilac)","var(--a)"];
  const statuses=["中点未达","仅中点达标","下限也达标"];
  const levels=d3.range(7).reverse();
  const cities=E.cities;
  const blank={tjCity:"",tjGate:"",tjPay:"",tjPick:"",tjPage:"",tjBack:""};
  const validPay=v=>/^\d{1,3}(\.\d{1,3})?$/.test(v)&&+v>=1&&+v<=100;
  const field=(k,check)=>JV.registerField(k,"",v=>!v||check(v));
  field("tj",v=>titles.has(v));
  field("tjGate",v=>v!=="-,-"&&/^[0-6-],[0-6-]$/.test(v));
  field("tjCity",v=>cities.includes(v));
  field("tjPay",validPay);
  field("tjPick",v=>/^[a-f0-9]{24}\.[a-zA-Z0-9_-]{8}\.\d{1,6}$/.test(v));
  field("tjPage",v=>/^\d{1,4},\d{1,4}$/.test(v));
  field("tjBack",v=>v.split(",").length===2&&new Set(v.split(",")).size===2&&v.split(",").every(id=>titles.has(id)));
  const gate=()=>s.tjGate?s.tjGate.split(",").map(k=>k==="-"?-1:+k):[-1,-1];
  const gateKey=(e,x)=>e<0&&x<0?"":[e<0?"-":e,x<0?"-":x].join();
  const gateLabel=(e,x)=>e<0&&x<0?"全部门槛":e===0&&x===0?"双不限":[JV.EDU[e],JV.EXP[x]].filter(Boolean).join(" × ");
  const name=()=>gateLabel(...gate());
  const groupName=i=>i?"B":"A";
  const tone=i=>i?"b":"a";
  const code=(t,i)=>h("b."+tone(i),null,groupName(i)+"  "+t.id);
  const status=(r,v)=>r.lo>=v?2:r.mid>=v?1:0;
  const selected=(r,e,x)=>(e<0||r.e===e)&&(x<0||r.x===x);
  const change=patch=>keep({tjPage:"",tjPick:"",...patch});
  const cache=new Map();

  function records(id){
    if(cache.has(id))return cache.get(id);
    const d=Studio.decode(),rows=[];
    let k=0,unit=1;
    for(const ch of atob(index.rows[id])){
      const v=ch.charCodeAt(0);
      k+=(v&127)*unit;
      if(v&128){unit*=128;continue}
      unit=1;
      const [lo,hi]=index.ends[d.pay[k]*E.ratios.length+d.range[k]];
      rows.push({k,lo,hi,mid:E.midpoints[d.pay[k]],city:cities[d.c[k]],seg:d.seg[k],
        e:d.e[k],x:d.x[k],firm:d.firm[k]});
    }
    if(rows.length!==titles.get(id).n)throw Error("编码列存与画像不一致");
    rows.sort((a,b)=>a.mid-b.mid||a.lo-b.lo||a.k-b.k);
    rows.forEach((r,j)=>r.pick=pick(id,j));
    if(cache.size>=8)cache.delete(cache.keys().next().value);
    cache.set(id,rows);
    return rows;
  }
  function summary(rows,v){
    const mid=rows.filter(r=>r.mid>=v),low=rows.filter(r=>r.lo>=v);
    return {n:rows.length,m:mid.length,l:low.length,firms:new Set(mid.map(r=>r.firm)).size};
  }
  function profile(t){
    const all=records(t.id), [e,x]=gate();
    const rows=all.filter(r=>selected(r,e,x));
    const local=rows.filter(r=>!s.tjCity||r.city===s.tjCity);
    const byCity=new Map([ "",...cities ].map(city=>[city,{
      n:city?all.filter(r=>r.city===city).length:all.length,
      rows:city?rows.filter(r=>r.city===city):rows
    }]));
    return {t,all,rows,local,byCity};
  }

  function tabs(f,active){
    const text=loading&&s.tj===f.id?"校验中":active!=="joint"&&(s.tjGate||s.tjCity||s.tjPay)?"联合 •":"联合";
    return Studio.tabs([["edu","学历"],["exp","经验"],["joint",text]],active,
      pane=>pane==="joint"?keep({tj:f.id,tjPay:s.tjPay||String(f.sal[1]),tjBack:""}):keep({tj:"",pane}));
  }

  // 临时联动只改变突出状态，离开标记恢复已固定对象。
  function highlight(test){
    for(const el of document.querySelectorAll(".tj-area [data-order]")){
      el.classList.toggle("tj-faint",!!test&&!test(el.__data__));
    }
  }
  function locate(r){
    document.querySelectorAll(".tj-locate").forEach(el=>el.classList.remove("tj-locate"));
    if(!r)return;
    const selector='.tj-cell[data-gate="'+gateKey(r.e,r.x)+'"],.tj-city[data-city="'+r.city+'"]';
    document.querySelectorAll(selector).forEach(el=>el.classList.add("tj-locate"));
  }
  function matrix(pair){
    const root=h(".tj-grid",{"aria-label":"各段合计的学历与经验交叉计数"});
    const [edu,exp]=gate();
    const table=pair.map(p=>{
      const box=Array.from({length:8},()=>new Array(8).fill(0));
      for(const {e,x} of p.all){box[e][x]++;box[e][7]++;box[7][x]++;box[7][7]++}
      return box;
    });
    const peak=d3.max(table,b=>d3.max(levels,e=>d3.max(levels,x=>b[e][x])));
    const tip=h(".tj-tip",{"aria-live":"polite"});
    function preview(e,x){
      const counts=table.map(b=>b[e<0?7:e][x<0?7:x]);
      tip.replaceChildren(h("strong",null,gateLabel(e,x)),...counts.map((n,i)=>h("b."+tone(i),null,groupName(i)+" "+n+" 条")));
    }
    const restore=()=>{preview(edu,exp);highlight(null)};
    restore();
    function cell(e,x,heading){
      const id=gateKey(e,x), total=e<0||x<0;
      const counts=table.map(b=>b[e<0?7:e][x<0?7:x]);
      const parts=heading||counts.map((n,i)=>h("span."+tone(i),{
        style:"--heat:"+(total||!n?0:Math.round(7+37*Math.sqrt(n/peak)))+"%",
        class:!n?"tj-empty":!total&&n/peak>.70?"deep":null
      },n||"·"));
      const el=btn(parts,()=>change({tjGate:id===s.tjGate?"":id}),
        "tj-cell"+(heading?".tj-axis":total?".tj-sum":""),{
          "aria-pressed":String(id===s.tjGate&&!!id),
          "aria-label":gateLabel(e,x)+"，A "+counts[0]+" 条，B "+counts[1]+" 条",
          "data-gate":id,onpointerenter:()=>{preview(e,x);highlight(r=>selected(r,e,x))},onfocus:()=>preview(e,x),
          onpointerleave:restore,onblur:restore
        });
      if((edu===e&&e>=0)||(exp===x&&x>=0))el.classList.add("along");
      return el;
    }
    root.append(h("span",null,"学历 ↓"),...levels.map(x=>cell(-1,x,JV.EXP[x].replace("经验","").replace("10年以上","10年+"))),h("span",null,"合计"));
    for(const e of levels)root.append(cell(e,-1,JV.EDU[e].replace("学历","")),
      ...levels.map(x=>cell(e,x)),cell(e,-1));
    root.append(h("span",null,"合计"),...levels.map(x=>cell(-1,x)),cell(-1,-1));
    return h(".tj-matrix",null,
      h(".bar-head",null,h("h3",null,"招聘要求"),tabs(pair[0].t,"joint")),
      h(".row",null,h("span",null,"各城合计 · H1 推断 · 经验 →"),
        btn("双不限",()=>change({tjGate:"0,0"}),"link.tj-any"),
        btn("清除门槛",()=>change({tjGate:""}),"link",{disabled:!s.tjGate})),
      root,tip,h("small",null,"上 A、下 B，· 为零。点格取交集，点行列取单项。"));
  }

  function results(pair,v){
    const stats=pair.map(p=>summary(p.local,v));
    const row=(label,fn)=>h(".tj-result",null,h("span",null,label),
      stats.map((t,i)=>h("b."+tone(i),null,fn(t,i))));
    const fraction=(n,d)=>d?n+"/"+d+"  "+pct(n/d):"—";
    return h(".tj-stats",{"aria-live":"polite"},
      h(".row",null,h("h3",null,(s.tjCity||"全部城市")+" · "+name()),h("b",null,"≥ "+v+" 千元")),
      row(s.tjCity?"当地记录 / 交集":"全部记录 / 交集",(t,i)=>pair[i].byCity.get(s.tjCity).n+" / "+t.n),
      row("中点达标",t=>fraction(t.m,t.n)),
      row("下限也达标",t=>fraction(t.l,t.n)),
      row("中点达标企业",t=>t.n?t.firms+" 家":"—"),
      h("small",null,"两项都除以交集条数。中点达标包含下限达标。"+(pair.some(p=>p.t.low)?" * 编码样本较少。":"")));
  }

  function cityTable(pair,v){
    const scale=Math.max(1,...pair.flatMap(p=>cities.map(c=>p.byCity.get(c).rows.length)));
    const header=()=>h("span.tj-cols",null,["记录","交集","中点","下限"].map(x=>h("span",null,x)));
    function side(p,city,i){
      const base=p.byCity.get(city), t=summary(base.rows,v);
      const parts=[t.n-t.m,t.m-t.l,t.l];
      const bar=city?h("span.tj-bar",null,parts.map((n,j)=>h("i",{style:"width:"+100*n/scale+"%;background:"+colors[j]})))
        :code(p.t,i);
      return h("span.tj-half",null,bar,
        h("span.tj-cols",null,[base.n||"—",base.n?t.n:"—",t.n?t.m:"—",t.n?t.l:"—"]
          .map((n,j)=>h("span",{class:j===1?tone(i):null},n))));
    }
    const make=city=>btn([h("strong",null,city||"合计"),pair.map((p,i)=>side(p,city,i))],
      ()=>change({tjCity:city===s.tjCity?"":city}),"tj-city"+(!city?".tj-all":""),{
        "aria-pressed":String(city===s.tjCity),"data-city":city,"aria-label":city||"全部城市",
        onpointerenter:()=>highlight(city?r=>r.city===city:null),onpointerleave:()=>highlight(null),
        title:pair.map(p=>{
          const {n,rows}=p.byCity.get(city),t=summary(rows,v);
          return p.t.id+" · "+(!n?"未见该码":!t.n?"无门槛交集":t.n+" 条 · 中点 "+t.m+" · 下限 "+t.l);
        }).join("\n")
      });
    return h(".tj-cities",null,
      h(".tj-city.tj-colhead",null,h("span",null,"城市"),
        pair.map((p,i)=>h("span.tj-half",null,code(p.t,i),header()))),
      cities.map(make),make(""));
  }

  function rangePlot(p,i,v){
    const rows=p.local, n=rows.length, pages=s.tjPage?s.tjPage.split(",").map(Number):[0,0];
    const page=Math.min(pages[i],Math.max(0,Math.ceil(n/pageSize)-1)), start=page*pageSize;
    const end=Math.min(n,start+pageSize);
    const turn=j=>{pages[i]=j;keep({tjPage:pages.join(),tjPick:""})};
    const nav=n>pageSize?h(".tj-pages",null,
      Studio.ib("prev",groupName(i)+" 上一组",()=>turn(page-1),{disabled:!start}),
      (start+1)+"–"+end+" / "+n,
      Studio.ib("next",groupName(i)+" 下一组",()=>turn(page+1),{disabled:end>=n})):null;
    const t=summary(rows,v), bucket=[n-t.m,t.m-t.l,t.l];
    const total=p.byCity.get(s.tjCity).n;
    const none=!total?"当地未见该编码":!n?"无"+(s.tjGate==="0,0"?"双不限记录":"门槛交集"):"";
    const title=h(".row.tj-qhead",null,code(p.t,i),h("b",null,n+" 条"+(n&&n<30?" · 小样本":"")+(n&&!t.m?" · 无达标":"")),nav);
    if(!n){
      const other=[...p.byCity].filter(([c,b])=>c&&b.rows.length);
      const links=s.tjCity&&other.length>0&&other.length<=3;
      return h(".tj-panel",null,title,h(".tj-none",null,h("b",null,none),
        (s.tjCity?"当地 ":"全段 ")+total+" 条 · 无分母，达标率不计算",
        links&&h("div.tj-else",null,"有交集的城市",other.map(([c,b])=>
          btn(c+" · "+b.rows.length+" 条",()=>change({tjCity:c}),"link")))));
    }
    const common=d3.rollup(rows,a=>a.length,r=>r.lo+"–"+r.hi);
    const area=h(".tj-area",{"aria-label":groupName(i)+" 逐条月薪区间，方向键逐条查看，回车固定",tabindex:0});
    const detail=h(".tj-read",{"aria-live":"polite"});
    const focus=rows.findIndex(r=>r.pick===s.tjPick);
    const first=focus>=start&&focus<end?focus:start;
    let cursor=first;
    function read(j){
      cursor=j;
      const r=rows[j],key=r.lo+"–"+r.hi;
      locate(r);
      detail.replaceChildren(h("b",null,(j===focus?"已锁定 ":"")+"#"+(j+1)+"  "+r.city+" · S"+r.seg),key+" 千元 × "+common.get(key),
        h("b",{style:"color:"+colors[status(r,v)]},"中点 "+r.mid));
      area.querySelectorAll("[data-order]").forEach(el=>el.classList.toggle("over",+el.dataset.order===j));
    }
    function pin(j){
      keep({tjPick:s.tjPick===rows[j].pick?"":rows[j].pick});
      document.querySelectorAll(".tj-panel")[i].querySelector(".tj-area")?.focus({preventScroll:true});
    }
    area.onkeydown=ev=>{
      if(["ArrowRight","ArrowLeft","Enter"," "].includes(ev.key)){
        ev.preventDefault();
        if(ev.key==="Enter"||ev.key===" ")pin(cursor);
        else read(Math.max(start,Math.min(end-1,cursor+(ev.key==="ArrowRight"?1:-1))));
      }
    };
    area.onpointerleave=()=>{JV.tip.hide();read(first);locate(rows[focus])};
    function jump(j){
      const pos=rows.findIndex(r=>status(r,v)===j);
      pages[i]=Math.floor(pos/pageSize);
      keep({tjPick:rows[pos].pick,tjPage:pages.join()});
    }
    const panel=h(".tj-panel",null,title,
      h(".tj-breakdown",null,bucket.map((m,j)=>btn(statuses[j]+" "+m,()=>jump(j),"tj-find",{
        style:"--c:"+colors[j],disabled:!m,title:"定位首条 · "+statuses[j],
        onpointerenter:()=>highlight(r=>status(r,v)===j),onpointerleave:()=>highlight(null)
      }))),
      area,detail);
    panel.paint=max=>{
      const w=area.clientWidth,H=area.clientHeight;
      const svg=d3.select(area).append("svg").attr("viewBox",[0,0,w,H]);
      const y=d3.scaleLinear().domain([0,max]).range([H-17,18]);
      const left=Math.max(41,Math.ceil(parseFloat(getComputedStyle(area).fontSize)*String(v).length*.64)+9);
      const dx=(w-left-7)/(end-start),x=j=>left+dx*(j-start+.5);
      function line(value,active){
        const color=active?"var(--red)":"var(--grid)";
        svg.append("line").attr("x1",left-4).attr("x2",w).attr("y1",y(value)).attr("y2",y(value))
          .attr("stroke",color).attr("stroke-dasharray",active?"4 3":"");
        svg.append("text").attr("x",left-8).attr("y",y(value)+4).attr("text-anchor","end")
          .attr("fill",active?color:"var(--soft)").text(value);
      }
      for(const tick of y.ticks(H<130?3:5))if(Math.abs(y(tick)-y(v))>15)line(tick,false);
      line(v,true);
      for(let j=start;j<end;j++){
        const r=rows[j],c=colors[status(r,v)];
        const g=svg.append("g").datum(r).attr("data-order",j).attr("transform","translate("+x(j)+",0)")
          .classed("pinned",j===focus).attr("color",c);
        g.append("line").attr("y1",y(r.lo)).attr("y2",y(r.hi)).attr("stroke","currentColor")
          .attr("stroke-width",Math.min(2.6,dx*.5));
        g.append("circle").attr("cy",y(r.mid)).attr("r",Math.min(dx*.42,3.7)).attr("fill","currentColor")
          .attr("stroke","var(--bg)").attr("stroke-width",.65);
        if(n<=3){
          for(const [yy,label] of [[y(r.hi)-10,r.city],[y(r.lo)+15,r.lo+"–"+r.hi+" ("+r.mid+")"]])
            g.append("text").attr("y",Math.max(10,Math.min(H-2,yy))).attr("text-anchor","middle").attr("fill","var(--ink)").text(label);
        }
      }
      const hit=ev=>Math.max(start,Math.min(end-1,start+Math.floor((ev.clientX-area.getBoundingClientRect().left-left)/dx)));
      area.onpointermove=ev=>{
        const j=hit(ev),r=rows[j];read(j);
        JV.tip.show(ev,p.t.id+" · 第 "+(j+1)+" 条",[{label:r.city+" · S"+r.seg+" · "+statuses[status(r,v)],
          rows:[["门槛",gateLabel(r.e,r.x)],["区间",r.lo+"–"+r.hi+" 千元"],["中点",r.mid+" 千元"],
            ["当前同区间",common.get(r.lo+"–"+r.hi)+" 条"]]}],"单击固定 · 方向键逐条查");
      };
      area.onclick=ev=>pin(hit(ev));
      if(n>pageSize){
        const strip=h("input.tj-strip",{type:"range",min:0,max:Math.ceil(n/pageSize)-1,value:page,
          "aria-label":groupName(i)+" 报价分组",onchange:e=>turn(+e.target.value)});
        // 全序列中每个窄段仍是一个观测，底色只在分类改变处断开。
        const stops=[];
        for(let j=0;j<n;j++){
          const c=colors[status(rows[j],v)];
          if(!j||c!==colors[status(rows[j-1],v)])stops.push(c+" "+100*j/n+"%");
          if(j===n-1||c!==colors[status(rows[j+1],v)])stops.push(c+" "+100*(j+1)/n+"%");
        }
        strip.style.background="linear-gradient(to right,"+stops.join(",")+")";
        detail.before(strip);
      }
      read(first);
    };
    return panel;
  }

  function market(pair,v){
    const [e,x]=gate();
    const filter=[cities.indexOf(s.tjCity),-1,e,x,-1,0].join();
    const [u,w]=pair.map(p=>p.t);
    const same=u.fam===w.fam;
    Studio.open("同条件看市场月薪",
      h("p",null,"改查全部已归族月薪，解除具体编码限制，替换市场原筛选。沿用"+(s.tjCity||"全部城市")+"、"+name()+"与中点标线 "+v+" 千元。"),
      h("p",null,"按职位族分组，定位 "+u.fam+(same?" 全族":" 与 "+w.fam)+"。下限检验仅在具体职位中提供。"),
      Studio.item("进入市场探索",()=>keep({scene:"lens",group:"f",within:"all",order:"reach",cut:String(v),
        offer:"",range:"",filter,fam:u.fam,...(same?{}:{fam2:w.fam}),solo:same?"1":"0",slot:"a",
        tjBack:s.titleRef,page:"0"})));
  }
  function marketReturn(){
    if(!s.tjBack || s.tjBack!==s.titleRef)return null;
    const [id]=s.tjBack.split(",");
    return btn("返回具体职位 · "+s.tjBack.replace(","," / "),()=>keep({scene:"jobs",jview:"titles",
      titleId:id,fam:titles.get(id).fam,titleRef:s.tjBack,tj:id,tjBack:"",selection:""}),"link.tj-return");
  }
  function show(f,comparison,views){
    const pair=[f,comparison.other].map(profile);
    const median=f.sal[1], v=+(s.tjPay||median);
    const setPay=value=>keep({tjPay:String(+value)});
    const target=h("input.tj-number",{type:"number",min:1,max:100,step:.001,value:v,required:true,
      title:"1 至 100 千元，输入后按回车或应用","aria-label":"月薪目标（千元）",onkeydown:ev=>{
        if(ev.key==="Enter"){ev.preventDefault();ev.target.form.requestSubmit()}
        if(ev.key==="Escape"){ev.target.value=v;guide.classList.remove("pending")}
      }});
    const slider=h("input",{type:"range",min:1,max:100,step:v===+v.toFixed(2) ? .01 : .001,value:v,"aria-label":"月薪标线",
      oninput:ev=>{target.value=ev.target.value;guide.classList.add("pending")},
      onchange:ev=>setPay(ev.target.value)});
    const guide=h("form.tj-guide",{onsubmit:ev=>{ev.preventDefault();setPay(target.value)}},
      h("label",null,"月薪目标 ≥ ",target," 千元"),btn("应用",()=>{},"link",{type:"submit"}),
      slider,btn("用 A 中位数 "+median,()=>setPay(median),"link"),
      btn("重置条件",()=>keep({...blank,tjPay:String(median)}),"link"));
    target.oninput=()=>guide.classList.toggle("pending",+target.value!==v);
    const panels=pair.map((p,i)=>rangePlot(p,i,v));
    const body=h(".tj-body",null,
      h(".row.tj-heading",null,h("h3",null,"分城 · "+name()),
        h("span",null,"条长为交集数 · 点城市查区间"),
        statuses.map((text,j)=>h("b",{style:"--c:"+colors[j]},text))),
      cityTable(pair,v),
      h(".row.tj-heading.tj-rangehead",null,h("h3",null,(s.tjCity||"全部城市")+" · 逐条报价"),
        h("span",null,"线为区间，点为中点 · 千元 / 月 · 点分类定位"),
        h("b.tj-target",null,"目标 "+v)),
      h(".tj-plots",null,panels));
    // 只改门槛时沿用两码摘要，避免反复构建全部高频编码的下拉项。
    const prior=document.querySelector(".tj-matrix")?.previousElementSibling;
    const sideTop=prior?.dataset.codes===s.titleRef?prior:comparison.inspector(null,true)[0];
    sideTop.dataset.codes=s.titleRef;
    const side=[sideTop,matrix(pair),results(pair,v)];
    Studio.screen({title:"具体职位",subtitle:"核心城市 · 各段已归族月薪 · 保留跨族记录 · 报价非实发",views,guide,side,
      tools:[btn("返回散点",()=>keep({tj:""}),"field"),comparison.trigger],
      draw:g=>{
        const graph=g.node().parentElement;
        g.remove();graph.classList.add("tj-plot");graph.append(body);
        const top=d3.max(pair,p=>d3.max(p.local,r=>r.hi))||0;
        const max=d3.scaleLinear([0,Math.max(v,top)],[0,1]).nice(5).domain()[1];
        for(const panel of panels)panel.paint?.(max);
        locate(pair.flatMap(p=>p.local).find(r=>r.pick===s.tjPick));
      },
      foot:"— 无记录或无分母 · 小样本 < 30 条 · 记录数不代表需求",
      more:btn("同条件看市场月薪 →",()=>market(pair,v),"link.tj-market")});
  }
  function bookmark(){
    if(s.scene==="jobs"&&s.jview==="titles"&&s.titleRef.startsWith(s.titleId+",")&&!s.selection){
      return s.titleRef.replace(","," / ")+(s.tj?" · "+name()+" · "+(s.tjCity||"全部城市")+" ≥ "+(s.tjPay||titles.get(s.tj).sal[1]):"");
    }
  }
  const warning=f=>s.tj===f.id&&failure?h("p.tj-error",{role:"alert"},
    failure+"。请重新统一导出并刷新，仍可查看学历和经验。"):null;
  Studio.titleJoint={tabs,show,ready,warning,marketReturn,bookmark,blank};
})();
