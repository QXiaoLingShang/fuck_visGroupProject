/* 核心城市 · 三个面都对同一组月薪记录做分解。 */
(function(){
  "use strict";
  const {s,h,E,F,tabs,monthly:M,btn,val,int,pct,keep,select,jump,screen,soft,a,ink,txt,target}=Studio;
  JV.registerField("crystalLevel","all",v=>["all","types","group","one"].includes(v));
  JV.registerField("face","industry",v=>["industry","city"].includes(v));
  const list=value=>value?value.split(","):[];
  const validList=(test,limit)=>value=>{
    const parts=list(value);
    return parts.length<=limit&&new Set(parts).size===parts.length&&parts.every(test);
  };
  JV.registerField("faceKey","",validList(v=>E.cities.includes(v)||E.industries.includes(v),Math.max(E.cities.length,E.industries.length)));
  for(const name of ["qualification","experience"])JV.registerField(name,"",validList(v=>/^[0-6]$/.test(v),7));
  // 剖面一次精读一档。多选档单独保存，旧链接里的 band 仍有效。
  JV.registerField("crystalBands","",validList(v=>/^\d$/.test(v)&&+v<M.bands.length,M.bands.length));
  JV.registerField("crystalReturn","",v=>!v||/^(all|group|one):\d?$/.test(v));
  const bandSet=()=>new Set(list(s.crystalBands||s.band).map(Number));
  const bandPatch=values=>{
    const ids=Array.from(values);
    return {band:ids.length?String(ids.at(-1)):"",crystalBands:ids.length>1?ids.join(","):""};
  };
  function toggle(set,value){
    const next=new Set(set);
    if(next.has(value))next.delete(value);else next.add(value);
    return next;
  }
  Studio.crystalBands=bandSet;
  Studio.toggleCrystalBand=i=>keep(bandPatch(toggle(bandSet(),i)));
  const unit=Math.sqrt(3)/2, axes=[[-unit,-.5],[unit,-.5],[0,1]];
  // Offsets in an interleaved hexagonal grid. The middle hexagon aggregates its type.
  const zones=[
    [3.94,4.38,[[-2,0],[-1,-1],[-1,1],[1,-1],[1,1]]],
    [9.50,4.37,[[-4,0],[-3,-1],[-2,0],[-1,-1],[-1,1],[1,-1],[1,1],[2,0],[3,-1],[3,1],[4,0],[5,-1]]],
    [16.84,4.39,[[-2,0],[-1,-1],[-1,1],[1,-1],[1,1],[2,0],[3,1]]],
    [3.04,9.11,[[-2,-2],[-1,-1],[1,-1],[1,1],[2,0]]],
    [8.54,9.14,[[-3,-1],[-3,1],[-2,-2],[-2,0],[-1,-1],[-1,1],[1,-1],[1,1],[2,0],[3,-1],[3,1]]],
    [15.86,9.13,[[-4,0],[-3,-1],[-3,1],[-2,-2],[-2,0],[-1,-1],[1,-1],[1,1],[2,0],[3,-1],[3,1]]]
  ];
  const order=["行业专属·低门槛型","行业专属·有门槛型","高学历高薪型","跨行业·低门槛型","跨行业·中等门槛型","跨行业·本科为主型"];
  const depth=["types","all","group","one"];
  const labels=["六类汇总","全部职位族","所在类别","放大本族"];
  const pack=(items,level)=>{
    const tiles=[];
    for(const [k,name] of order.entries()){
      const members=items.filter(v=>v.f.type===name);
      const [x,y,slots]=zones[k];
      if(level==="group"&&!members.some(r=>r.f.id===s.fam)) continue;
      if(level==="one")return [{id:s.fam,rows:[M.row(s.fam)],x:0,y:0}];
      tiles.push({id:name,rows:members,x,y,hub:true});
      if(level==="types")continue;
      members.forEach((r,i)=>{
        const [u,v]=slots[i];
        tiles.push({id:r.f.id,rows:[r],x:x+u*unit,y:y+v*1.5});
      });
    }
    return tiles;
  };
  function metric(rows,field,tests){
    const d=Studio.decode(),lookup=M.get().lookup,face=s.face==="city"?d.c:d.i;
    const data=[JV.EDU,JV.EXP,field].map(list=>list.map(()=>({n:0,hits:0,bins:M.bands.map(()=>0),part:M.bands.map(()=>0)})));
    // 每个筛选条保留其他条件，给出点选本项后可纳入的条数。相同记录在每个面上仅计一次。
    const available=[JV.EDU,JV.EXP,field,M.bands].map(l=>l.map(()=>0));
    const [edu,exp,third,salary]=tests;
    let total=0,matched=0;
    for(const r of rows)for(const j of r.rows){
      const bin=lookup[d.pay[j]],l=d.e[j],e=d.x[j],f=face[j];
      const a=!edu.size||edu.has(l),b=!exp.size||exp.has(e),c=!third.size||third.has(f),z=!salary.size||salary.has(bin);
      const ok=a&&b&&c&&z;
      total++;if(ok)matched++;
      if(b&&c&&z)available[0][l]++;
      if(a&&c&&z)available[1][e]++;
      if(a&&b&&z)available[2][f]++;
      if(a&&b&&c)available[3][bin]++;
      for(let k=0;k<3;k++){
        const t=data[k][k===0?l:k===1?e:f];
        t.n++;t.bins[bin]++;
        if(ok){t.hits++;t.part[bin]++;}
      }
    }
    return {data,total,matched,available};
  }
  function rail(k,tiles,fields,filters,change){
    const title=k?"经验":"学历",values=fields[k],set=filters[k];
    const counts=values.map((_,i)=>d3.sum(tiles,t=>t.hub?t.available[k][i]:0));
    const max=d3.max(counts)||1;
    return h(".crystal-rail."+ (k?"experience":"education"),{"aria-label":title+"筛选",role:"group"},
      btn(title+(set.size?" ×":""),()=>change(k),"rail-title",{disabled:!set.size,title:"清除"+title}),
      values.map((label,i)=>{
        const on=set.has(i),v=counts[i],short=label.replace(/^(学历|经验)不限/,"不限").replace("初中及以下","≤初中").replace("10年以上","≥10年");
        return btn([h("span",null,short),h("i",null,h("b",{style:"width:"+100*v/max+"%"}))],
          ()=>change(k,i),"rail-option",{"data-rail":k+":"+i,"aria-label":title+" · "+label,
            "aria-pressed":String(on),title:label+" · 其余条件下 "+int(v)+" 条 · "+(on?"取消":"加入")});
      }));
  }
  function strips(rows,k){
    const all=rows.map((t,i)=>({...t,ids:[i]})).filter(t=>t.n);
    if(k<2)return all;
    all.sort((u,v)=>v.n-u.n);
    if(all.length<=4)return all;
    const rest=all.slice(3);
    return [...all.slice(0,3),{n:d3.sum(rest,r=>r.n),hits:d3.sum(rest,r=>r.hits),ids:rest.flatMap(r=>r.ids),
      bins:M.bands.map((_,z)=>d3.sum(rest,r=>r.bins[z])),part:M.bands.map((_,z)=>d3.sum(rest,r=>r.part[z]))}];
  }
  const outline=r=>d3.range(6).map(i=>[r*Math.sin(i*Math.PI/3),r*Math.cos(i*Math.PI/3)]).join(" ");
  // Labels follow each strip's outer edge. They also select one dimension without changing salary.
  function guides(g,w,H,r,tile,fields,change,conditions,third){
    const wide=w>615;
    const col=Math.min(145,(w-2*unit*r)/2-20);
    for(let k=0;k<3;k++){
      const sign=k===2?-1:1;
      if(!wide){
        txt(g,w/2+(k===0?0:sign*unit*r*.85),H/2+(k===0?-r*.82:-r*.38),
          ["学历","经验",third][k],ink,"middle",13,700).attr("paint-order","stroke").attr("stroke","var(--bg)").attr("stroke-width",4);
        continue;
      }
      const x=k===2?2:w-col-2,step=Math.min(34,(H/2-26)/7);
      let start=0;
      const items=strips(tile.data[k],k).map(t=>{
        const mid=start+t.n/(2*tile.total);start+=t.n/tile.total;
        const xy=axes[k].map((v,j)=>r*(v*mid+axes[(k+1)%3][j]));
        return {...t,X:w/2+xy[0],Y:H/2+xy[1]};
      }).sort((u,v)=>u.Y-v.Y);
      const yy=k===0?11:k===1?H-12-items.length*step:(H-items.length*step)/2;
      txt(g,x+col/2,yy,["上 · 学历","右 · 经验","左 · "+third][k],a,"middle",14,700);
      for(const [i,t] of items.entries()){
        const y=yy+(i+.85)*step,id=t.ids[0],on=t.ids.some(id=>conditions[k].has(id));
        const name=t.ids.length===1?fields[k][id]:"其余合计";
        const c=on?"var(--coral)":"var(--edge)";
        g.append("path").attr("d","M"+t.X+","+t.Y+" H"+(w/2+sign*(r*unit+4))+" L"+(sign<0?x+col:x)+","+y)
          .attr("fill","none").attr("stroke",c).attr("opacity",on?1:.7).attr("stroke-width",on?1.5:.8).attr("pointer-events","none");
        g.append("circle").attr("cx",t.X).attr("cy",t.Y).attr("r",2.2).attr("fill",c);
        const mark=g.append("g"),fs=Math.min(13,col/10.8,step*.55);
        mark.append("rect").attr("x",x).attr("y",y-step*.5).attr("width",col).attr("height",step*.96).attr("rx",3).attr("fill",on?"var(--wash)":"transparent");
        const share=tile.matched?t.hits/tile.matched:0;
        txt(mark,x+3,y-2,name,on?c:ink,"start",fs,600);
        txt(mark,x+col-3,y-2,tile.matched?pct(share):"—",on?c:soft,"end",fs,650);
        Studio.grid(mark,x+3,y+step*.32,x+col-3,y+step*.32,"var(--grid)",2.4);
        if(share)Studio.grid(mark,x+3,y+step*.32,x+3+(col-6)*share,y+step*.32,a,2.4);
        if(t.ids.length===1)target(mark.attr("data-strip",k+":"+id),name,[["匹配 / 全部匹配",int(t.hits)+" / "+int(tile.matched)]],
          ()=>change(k,id),"切换这一条件，保留薪档及其他选择");
      }
    }
  }
  JV.registerField("crystalHub","",v=>!v||order.includes(v));
  let prior,lastPress;
  // 第一次选择会重绘 SVG，第二次按图元身份识别，不能依赖已被替换的 DOM 节点。
  function activate(ev,id,select,focus){
    if(ev.type==="keydown"){
      lastPress=null;
      return ev.key==="Enter"?focus():select();
    }
    const now=performance.now();
    if(lastPress?.id===id&&now-lastPress.time<480&&Math.hypot(ev.clientX-lastPress.x,ev.clientY-lastPress.y)<10){
      lastPress=null;
      focus();
      return;
    }
    lastPress={id,x:ev.clientX,y:ev.clientY,time:now};
    select();
  }
  Studio.crystal=function(){
    const level=s.crystalLevel, one=level==="one", summary=level==="types";
    const sector=s.face==="industry", field=sector?E.industries:E.cities;
    const labelsByFace=[JV.EDU,JV.EXP,field,M.bands];
    const filters=[new Set(list(s.qualification).map(Number)),new Set(list(s.experience).map(Number)),
      new Set(list(s.faceKey).map(v=>field.indexOf(v)).filter(i=>i>=0)),bandSet()];
    const active=filters.some(set=>set.size),third=sector?"行业":"城市";
    const keys=["qualification","experience","faceKey"];
    const patchFilter=(k,set)=>k===3?bandPatch(set):{
      [keys[k]]:Array.from(set,i=>k===2?field[i]:i).join(",")
    };
    const change=(k,id)=>keep(patchFilter(k,id==null?new Set():toggle(filters[k],id)));
    const family=M.row(s.fam),type=family.f.type;
    const tiles=pack(M.get().sorted,level);
    const selected=tiles.find(t=>t.hub&&t.id===s.crystalHub)||tiles.find(t=>t.id===(summary?type:s.fam));
    const group=selected.hub;
    const focusGroup=tile=>patch(tile.id===type?s.fam:tile.rows[0].f.id,"group",tile.id);
    for(const tile of tiles)Object.assign(tile,metric(tile.rows,field,filters));
    const patch=(id,crystalLevel,crystalHub="")=>keep({fam:id,crystalLevel,crystalHub,titleId:id===s.fam?s.titleId:""});
    const move=dir=>keep({crystalLevel:depth[Math.max(0,Math.min(3,depth.indexOf(level)+dir))],crystalHub:""});
    const choose=(k,t,z)=>{
      // 点选一个交叉色块时补入两项，已选的其他等级不丢失。移除单项用引线或已选标签。
      const id=t.ids[0],items=new Set(filters[k]),bands=new Set(filters[3]);
      if(items.has(id)&&bands.has(z)){
        items.delete(id);
      }else{
        items.add(id);bands.add(z);
      }
      keep({...patchFilter(k,items),...bandPatch(bands)});
    };
    const draw=(g,w,H)=>{
      const left=d3.min(tiles,t=>t.x)-unit,right=d3.max(tiles,t=>t.x)+unit;
      const top=d3.min(tiles,t=>t.y)-1,bottom=d3.max(tiles,t=>t.y)+1;
      const scale=Math.min((w-10)/(right-left),(H-10)/(bottom-top),one&&w>615?(w-302)/(2*unit):Infinity);
      const radius=scale*.965;
      const r=summary?Math.min((w-12)/((right-left-2*unit)/2.42+2*unit),(H-12)/((bottom-top-2)/2.42+2))*.96:radius;
      const factor=summary?r/2.42:scale;
      const locs=new Map();
      const moving=prior&&prior.level!==level&&prior.width===w&&prior.height===H&&!matchMedia("(prefers-reduced-motion:reduce)").matches;
      for(const tile of tiles){
        const {id,hub,data,total,matched}=tile,chosen=tile===selected;
        const x=w/2+(tile.x-(left+right)/2)*factor,y=H/2+(tile.y-(top+bottom)/2)*factor;
        const node=g.append("g").attr("data-crystal",id).attr("transform","translate("+x+","+y+")");
        locs.set(id,[x,y,r]);
        const old=prior?.locs.get(id);
        if(old&&moving){
          node.node().animate([{transform:"translate("+old[0]+"px,"+old[1]+"px) scale("+old[2]/r+")"},
            {transform:"translate("+x+"px,"+y+"px) scale(1)"}],{duration:340,easing:"ease-out"});
        }
        if(moving&&!old)node.node().animate([{opacity:0},{opacity:1}],{duration:280,easing:"ease-out"});
        const pick=()=>hub?keep({crystalHub:id}):patch(id,level);
        const focus=()=>hub?focusGroup(tile):patch(id,"one");
        node.attr("data-kind",hub?"type":"family").attr("aria-pressed",String(chosen));
        const detail=[["月薪记录",int(total)],["匹配",int(matched)+" · "+pct(matched/total)]];
        if(!one)target(node,hub?id:JV.names.family(id),detail,ev=>activate(ev,id,pick,focus),
          "单击选中 · 双击聚焦 · 空格选择 · 回车聚焦").on("dblclick.focus",ev=>{
            ev.preventDefault();ev.stopPropagation();lastPress=null;
            if(node.node().isConnected)focus();
          });
        for(let k=0;k<3;k++){
          const u=axes[k],v=axes[(k+1)%3];
          const pt=(i,j)=>[r*(u[0]*i+v[0]*j),r*(u[1]*i+v[1]*j)];
          let lo=0;
          for(const t of strips(data[k],k)){
            const hi=lo+t.n/total;
            const name=t.ids.length===1?labelsByFace[k][t.ids[0]]:"其他 "+t.ids.length+" "+(sector?"行业":"城");
            let start=0;
            for(const [z,count] of t.bins.entries()){
              if(!count)continue;
              const hit=t.part[z],end=start+count/t.n;
              const rect=(to,color)=>node.append("polygon").attr("points",[pt(lo,start),pt(hi,start),pt(hi,to),pt(lo,to)].join(" "))
                .attr("fill",color).attr("stroke",color).attr("stroke-width",.34);
              const mark=rect(end,hit===count?M.colors[z]:"var(--grid)");
              if(hit&&hit!==count)rect(start+hit/t.n,M.colors[z]).attr("pointer-events","none");
              if(one){
                const group=t.ids.length>1;
                target(mark.attr("data-face",k).attr("data-band",z),name+" · "+M.range(z),
                  [["原格",int(count)+" 条"],["匹配",int(hit)+" 条"]],group?null:()=>choose(k,t,z),group?"在右栏选择具体"+third:filters[k].has(t.ids[0])&&filters[3].has(z)?"移除该项，保留薪档":"加入该项和薪档");
              }
              start=end;
            }
            if(hi<.999999)node.append("line").attr("x1",pt(hi,0)[0]).attr("y1",pt(hi,0)[1]).attr("x2",pt(hi,1)[0]).attr("y2",pt(hi,1)[1]).attr("stroke","var(--bg)").attr("stroke-width",one?2:.75).attr("pointer-events","none");
            lo=hi;
          }
          node.append("line").attr("x2",r*u[0]).attr("y2",r*u[1]).attr("stroke","var(--bg)").attr("stroke-width",one?3:1.4);
        }
        node.append("polygon").attr("points",outline(r)).attr("fill","none").attr("stroke",chosen?a:"var(--bg)").attr("stroke-width",chosen?3:1).attr("pointer-events","none");
        const tag=node.append("g"),lines=hub?id.replace("高学历高薪型","高学历·高薪型").split("·"):[id];
        const fs=Math.min(20,r*(hub?.212:.29)),bw=fs*(hub?5.45:2.7),bh=fs*(hub?2.6:1.46);
        tag.append("rect").attr("x",-bw/2).attr("y",-bh/2).attr("width",bw).attr("height",bh).attr("rx",3).attr("fill",chosen?a:hub?ink:"var(--bg)");
        lines.forEach((label,i)=>txt(tag,0,(i-(lines.length-1)/2)*fs*1.1,label,chosen||hub?"var(--bg)":ink,"middle",fs,720));
        if(one){
          target(tag,"返回所在类别",detail,()=>move(-1));
          guides(g,w,H,r,tile,labelsByFace,change,filters,third);
        }
      }
      prior={level,locs,width:w,height:H};
    };
    const picker=(i,title)=>{
      const values=labelsByFace[i],set=filters[i];
      const opts=values.map((label,j)=>[i===2?label:String(j),(set.has(j)?"✓ ":"")+label+" · "+int(selected.available[i][j]),label]);
      if(i===2)opts.sort((u,v)=>selected.available[2][field.indexOf(v[0])]-selected.available[2][field.indexOf(u[0])]);
      const now=set.size===1?opts.find(t=>t[1].startsWith("✓ "))[0]:"";
      const prefix=set.size>1?[["","已选 "+set.size+" 项"],["clear","清除"+title]]:[["","全部"+title]];
      return select("晶格"+title,[...prefix,...opts],now,v=>change(i,v==="clear"||v===""?null:i===2?field.indexOf(v):+v));
    };
    const reset={band:"",crystalBands:"",qualification:"",experience:"",faceKey:""};
    const multi=filters.some(v=>v.size>1);
    const [edu,exp]=filters.slice(0,2).map((v,i)=>v.size?Array.from(v).at(-1):Number(s.cell.split(",")[i]));
    const z=filters[3].size?Array.from(filters[3]).at(-1):M.band();
    const openProfile=()=>keep({scene:"pay",payView:"profile",profileMode:filters[0].size&&filters[1].size?"track":"split",
      crystalReturn:multi?level+":"+s.band:"",band:filters[3].size?String(z):"",
      previewGate:(filters[0].size?"":"l")+(filters[1].size?"":"e"),cell:edu+","+exp});
    const names=["学历","经验",third,"薪档"];
    const chips=active&&h(".crystal-chips",null,[3,0,1,2].map(k=>Array.from(filters[k],i=>{
      const label=labelsByFace[k][i];
      return btn(label+" ×",()=>change(k,i),"",{"data-remove":k+":"+i,title:"移除"+names[k]+" · "+label,
        style:"--accent:"+(k===3?M.colors[i]:["var(--blue)","var(--lilac)","var(--a)"][k])});
    })));
    screen({title:"职位晶格",subtitle:"核心城市 · 可归族月薪 · "+int(Studio.D.meta.n_distance)+" 条",
      views:Studio.marketViews(),tools:[select("晶格层级",depth.map((v,i)=>[v,labels[i]]),level,v=>keep({crystalLevel:v,crystalHub:""})),
        level!=="all"&&!summary&&btn("返回上层",()=>move(-1),"field")],
      legend:"月薪中点 · 千元/月 · 可多选",draw,
      rails:one?null:[0,1].map(k=>rail(k,tiles,labelsByFace,filters,change)),
      side:[select("定位职位族",F.map(f=>[f.id,f.label]),s.fam,id=>patch(id,summary?"all":level)),
        h(".stack",null,h("h3",null,group?selected.id:family.f.label),
          h(".number.a",{"data-total":selected.matched},int(selected.matched)+" / "+int(selected.total)),
          h("p",null,(group?"本类":"本族")+"匹配比例 "+pct(selected.matched/selected.total)+" · "+(group?selected.rows.length+" 个职位族":type))),
        h(".section.stack.crystal-form",null,h(".row",null,h("h3",{title:"同项多选，跨项同时满足。不限是一个独立档位。"},"三面交集"),active&&btn("清空条件",()=>keep(reset),"link")),
          [3,0,1].map(k=>h(".row",null,names[k],picker(k,names[k]))),
          h(".row",null,tabs([["industry","行业"],["city","城市"]],s.face,face=>keep({face,faceKey:""})),picker(2,third)),
          chips),
        h("p",{title:one?"引线占比以当前匹配记录为分母。":"两侧条长分别按本侧最大记录数缩放。"},"上面 · 学历　右面 · 经验　左面 · "+third),
        group?(level!=="group"&&btn("聚焦本类",()=>focusGroup(selected),"field")):
          !one&&btn("放大 "+s.fam,()=>patch(s.fam,"one"),"field"),
        !group&&(active||s.band!=="")&&h("p",null,(multi?"剖面预览最近组合，返回恢复多选。":"剖面将查看 ")+
          s.fam+" · "+M.bands[z]+" 千元/月 · "+JV.EDU[edu]+" × "+JV.EXP[exp]+"。"+
          (!filters[0].size||!filters[1].size?"未选门槛沿用矩阵当前格。":"")+(filters[2].size?third+"条件留在本页。":"")),
        !group&&jump("查看薪酬剖面",openProfile)],
      foot:one?"点色块组合条件 · 点引线标签增减单项 · 点击中心返回类别":"单击选中 · 双击聚焦 · 中心格汇总同类，邻接仅表示分组"});
  };
})();
