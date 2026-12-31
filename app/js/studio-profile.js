/* 原门槛矩阵及剖面共用同一 A/B 方向和薪档。 */
(function(){
  "use strict";
  const {s,h,monthly:M,screen,btn,keep,select,pct,int,val,jump,tabs,txt,grid,target,ink,soft,a,b}=Studio;
  const modes=[["split","① 单档拆分"],["track","② 跨档追踪"],["extract","③ 抽出组合"]];
  JV.registerField("profileMode","split",v=>v==="pair"||modes.some(([k])=>v===k));
  JV.registerField("singleStep","split",v=>modes.some(([k])=>v===k));
  JV.registerField("profileFlip","0",v=>v==="0"||v==="1");
  // 从晶格带入的空白条件只作预览。用户明确选格后才补齐。
  JV.registerField("previewGate","",v=>["","l","e","le"].includes(v));
  // 密集图形只在双击时提交选择。键盘、读屏操作仍可一次确认。
  function confirmMark(el,title,rows,commit,hint="双击确认"){
    return target(el,title,rows,commit,hint)
      .on("click",ev=>{if(ev.detail===0)commit(ev);})
      .on("dblclick",ev=>{ev.preventDefault();ev.stopPropagation();commit(ev);})
      .style("touch-action","manipulation");
  }
  function confirmButton(label,fn,props){
    return btn(label,ev=>{if(ev.detail===0)fn();},"",{...props,ondblclick:fn});
  }
  const chooseCell=(i,j)=>keep({cell:i+","+j,previewGate:"",profileMode:s.profileMode==="split"?"track":s.profileMode});
  const stage=profileMode=>keep({profileMode});
  function moveFamily(offset){
    const list=M.get().sorted,at=list.findIndex(r=>r.f.id===s.fam);
    const next=list[at+offset];
    if(next)keep({fam:next.f.id,titleId:""});
  }
  const backStep=()=>stage(s.profileMode==="pair"?s.singleStep:s.profileMode==="extract"?"track":"split");
  Studio.profileKey=e=>{
    const d={ArrowUp:[-1,0],ArrowDown:[1,0],ArrowLeft:[0,-1],ArrowRight:[0,1]}[e.key];
    if(d&&e.target.dataset.combo){
      const [i,j]=e.target.dataset.combo.split(",").map(Number);
      document.querySelector('[data-combo="'+(i+d[0])+','+(j+d[1])+'"]')?.focus();
    }else if(e.key==="Escape"&&s.profileMode!=="split")backStep();
    else if(d&&d[1]&&Studio.current().k===1)moveFamily(d[1]);
    else return false;
    e.preventDefault();return true;
  };
  const joint="var(--lilac)",paper="var(--bg)";
  const blue="#529bb0",orange="#de8e51";
  const percent=p=>Number.isFinite(p)?pct(p):"—";
  const delta=x=>x===null?"—":Math.abs(x)<1e-9?"0":(x>0?"+":"−")+(Math.abs(x)*100).toFixed(Math.abs(x)<.0005?3:1);
  const setBand=i=>keep({band:String(i)});
  const gap=(u,v)=>u.share===null||v.share===null?null:u.share-v.share;
  function bar(g,x,y,w,H,color,opacity=1){
    return g.append("rect").attr("x",x).attr("y",y).attr("width",Math.max(0,w)).attr("height",Math.max(0,H))
      .attr("fill",color).attr("opacity",opacity);
  }
  function rows(l,e){
    return M.bands.map((_,z)=>[s.fam,s.fam2].map(id=>M.cell(id,z,l,e)));
  }
  // All five lengths use one within-band scale. The central strip is the intersection.
  function jointBars(g,w,H,data,l,e,compact=false){
    const hgt=Math.min(32,H*.16),fs=Math.min(14,w/26),col=[a,b];
    const xp=data.map(t=>{
      const size=w*.97/(t.n||1),x=(w-size*(t.edu+t.exp-t.hit))/2;
      return [x,x+size*(t.edu-t.hit),x+size*t.edu,x+size*(t.edu+t.exp-t.hit)];
    });
    const y=[H*.5-hgt-10,H*.5+10];
    const [u,v]=xp;
    g.append("path").attr("d","M"+u[1]+","+(y[0]+hgt)+" H"+u[2]+" L"+v[2]+","+y[1]+" H"+v[1]+"Z")
      .attr("fill",joint).attr("opacity",.26);
    for(const [i,t] of data.entries()){
      const level=y[i],p=xp[i],ty=level+(i?hgt+fs+3:-fs*.9);
      bar(g,w*.015,level,w*.97,hgt,"var(--grid)",.6);
      for(const [j,c] of [blue,joint,orange].entries())bar(g,p[j],level,p[j+1]-p[j],hgt,c);
      grid(g,p[0],level-3,p[2],level-3,blue,2);
      grid(g,p[1],level+hgt+3,p[3],level+hgt+3,orange,2);
      const name=i?s.fam2:s.fam;
      txt(g,0,ty,name,col[i],"start",fs,700);
      txt(g,w*.27,ty,"学历 "+percent(t.edu/t.n),ink,"middle",fs*.9);
      txt(g,w*.55,ty,"经验 "+percent(t.exp/t.n),ink,"middle",fs*.9);
      txt(g,w,ty,(compact?"":int(t.hit)+" / "+int(t.n)+"　")+percent(t.share),joint,"end",fs,720);
      target(bar(g,0,level,w,hgt,"transparent"),name+" · "+M.range(M.band()),
        [[JV.EDU[l],int(t.edu)],[JV.EXP[e],int(t.exp)],["同时出现",int(t.hit)+" / "+int(t.n)]]);
    }
  }
  function diffBars(g,w,H,data){
    const values=data.map(([u,v])=>gap(u,v)),peak=d3.max(values,v=>Math.abs(v||0))||1;
    const step=w/values.length,mid=(H-18)/2,fs=Math.min(13,step*.325);
    for(const [i,d] of values.entries()){
      const x=(i+.5)*step,y=mid-(d||0)/peak*(mid-18),color=d>0?a:b;
      if(M.band()===i)bar(g,x-step*.48,1,step*.96,H-1,"var(--edge)",.16).attr("rx",3);
      bar(g,x-step*.24,Math.min(mid,y),step*.48,Math.abs(y-mid),color,i===M.band()?1:.62);
      txt(g,x,d>0?y-8:y+9,delta(d),ink,"middle",fs,i===M.band()?750:450);
      txt(g,x,H-8,i?Studio.D.dims.sal_edges[i-1]:"<"+Studio.D.dims.sal_edges[0],i===M.band()?ink:soft,"middle",fs,650);
      const pick=s.payView==="profile"?confirmMark:target;
      pick(bar(g,x-step*.5,0,step,H,"transparent").attr("data-joint-band",i),M.range(i),data[i].map((t,j)=>[j?s.fam2:s.fam,int(t.hit)+" / "+int(t.n)+" · "+percent(t.share)]),()=>setBand(i));
    }
    grid(g,0,mid,w,mid,soft).attr("pointer-events","none");
  }
  function jointReading(l,e){
    const data=rows(l,e),here=data[M.band()],diff=gap(...here);
    const plot=(width,height,fn)=>{
      const svg=d3.create("svg").attr("viewBox",[0,0,width,height]).attr("class","joint-bars");
      fn(svg,width,height);return svg.node();
    };
    return h(".joint-reading",null,
      h(".row",null,h("b",null,M.range(M.band())),h("strong."+(diff>0?"a":"b"),null,"A − B　"+delta(diff)+" 个百分点")),
      h("p",null,"各占本族此薪档记录的比例 · 紫色为两项交集"),
      here.some(t=>t.n<30)&&h("p.caution",null,diff===null?"一方或双方本档无记录，无法比较。":"此档有样本不足 30 条的族，仅供探索。"),
      plot(424,148,(g,w,H)=>jointBars(g,w,H,here,l,e)),
      h(".joint-key",null,h("span",null,"仅"+JV.EDU[l]),h("span",null,"同时出现"),h("span",null,"仅"+JV.EXP[e])),
      h(".row",null,h("b",null,"各薪档交集占比差"),s.payView!=="profile"&&btn("打开薪酬剖面",()=>keep({payView:"profile",profileMode:"pair"}),"link")),
      plot(424,122,(g,w,H)=>diffBars(g,w,H,data)),
      h("p",null,"横轴标薪档下限，单位千元/月。点柱换档，差值为 A 减 B。"));
  }
  const bandPath=(x1,x2,y1,y2,h1,h2)=>{
    const m=(x1+x2)/2;
    return "M"+x1+","+y1+" C"+m+","+y1+" "+m+","+y2+" "+x2+","+y2+
      " v"+h2+" C"+m+","+(y2+h2)+" "+m+","+(y1+h1)+" "+x1+","+(y1+h1)+"Z";
  };
  const ribbon=(g,x1,x2,y1,y2,h1,h2,c)=>g.append("path")
    .attr("d",bandPath(x1,x2,y1,y2,h1,h2)).attr("fill",c);
  const tones=[d3.interpolateRgb("#bce7e4","#10546d"),d3.interpolateRgb("#ffe4a6","#9c2937")];
  const shade=(k,i)=>tones[k](i/6);
  const splitOrder=()=>s.profileFlip==="1"?[1,0]:[0,1];
  const combo=()=>s.cell.split(",").map(Number);
  Studio.profileLegend=()=>{
    const [l,e]=combo(),mark=(c,label)=>h("span.key",null,h("i.key-mark.bar",{style:"--swatch:"+c}),label);
    if(s.profileMode==="split"){
      const scale=k=>h(".split-scale",null,h("b",null,k?"经验":"学历"),
        (k?JV.EXP:JV.EDU).map((name,i)=>btn([h("i.key-mark.bar",{style:"--swatch:"+shade(k,i)}),
          name.replace(/^(学历|经验)不限/,"不限").replace("初中及以下","≤初中").replace("年以内","年内").replace("10年以上","≥10年")],
          ()=>keep({cell:(k?l:i)+","+(k?i:e),previewGate:""}),"key",{"aria-pressed":String((k?e:l)===i),title:name})));
      const [u,v]=splitOrder();
      return h(".profile-key",null,scale(u),mark(joint,"交集"),scale(v));
    }
    if(s.profileMode==="pair")return h(".profile-key",null,mark(blue,"仅"+JV.EDU[l]),mark(joint,"两项同时出现"),mark(orange,"仅"+JV.EXP[e]),mark("var(--grid)","均未满足"),"中缝按本档计");
    return h(".profile-key",null,mark("var(--soft)","浅色为全族背景"),mark(joint,"中缝 · 本档交集"),"实色为所选组合",
      s.profileMode==="extract"?"斜纹为全族无该组合 · 两端为同一批记录":"各薪档和组合厚度均占全族");
  };
  function previewCell(key,raise=true){
    for(const el of document.querySelectorAll("[data-combo],[data-link]")){
      const active=(el.dataset.combo||el.dataset.link)===key;
      el.classList.toggle("preview",active);
      if(raise&&active&&el.dataset.link&&el.nextSibling)el.parentNode.appendChild(el);
    }
    if(!key&&raise){
      const selected=document.querySelector("[data-link].selected");
      if(selected?.nextSibling)selected.parentNode.appendChild(selected);
    }
  }
  function splitChord(g,x,w,y,H,row,z,l,e){
    const q=row.q[z],height=H/row.n,order=splitOrder();
    const positions=order.map((k,side)=>{
      let pos=y;
      return q.map((r,i)=>{
        const n=k?d3.sum(q,t=>t[i]):d3.sum(r),here=pos;
        bar(g,side?x+w-6:x,here,6,n*height,shade(k,i));
        pos+=n*height;
        return here;
      });
    });
    let chosen;
    const links=g.append("g");
    for(const [i,items] of q.entries())for(const [j,n] of items.entries()){
      if(!n)continue;
      const selected=i===l&&j===e,key=i+","+j,[u,v]=order.map(k=>k?j:i);
      const size=n*height,yl=positions[0][u],yr=positions[1][v];
      positions[0][u]+=size;positions[1][v]+=size;
      const p=ribbon(links,x+6,x+w-6,yl,yr,size,size,selected?joint:shade(order[0],u))
        .attr("data-link",key).classed("selected",selected).attr("opacity",selected?1:.48).attr("stroke",paper).attr("stroke-width",.38);
      confirmMark(p,JV.EDU[i]+" · "+JV.EXP[j],[["该档同现",int(n)+" 条"]],()=>chooseCell(i,j),"双击跨档追踪")
        .on("pointerenter.preview",()=>previewCell(key,false)).on("pointerleave.preview",()=>previewCell("",false));
      if(selected)chosen=p.attr("data-flow","mid-"+z);
    }
    chosen?.raise();
  }
  function hitPath(x,end,t,v,full){
    const d=end-x,mid=full?end:x+d/2,c=x+d*(full?.5:.375),p=x+d*(full?.5:.25);
    const y=t.y,Y=t.y+t.h,dy=v.y-y,dY=v.y+v.h-Y;
    const m=full?1:.5,k=full?1:.25;
    return "M"+x+","+y+" C"+p+","+y+" "+c+","+(y+dy*k)+" "+mid+","+(y+dy*m)+
      " L"+mid+","+(Y+dY*m)+" C"+c+","+(Y+dY*k)+" "+p+","+Y+" "+x+","+Y+"Z";
  }
  function profilePlot(g,w,H,z,l,e,mode){
    const data=M.get().sorted,at=data.findIndex(r=>r.f.id===s.fam),pair=mode==="pair",split=mode==="split";
    const extract=mode==="extract",flip=s.profileFlip==="1",order=splitOrder();
    const small=w<630,top=39,bottom=H-(small?42:56),height=bottom-top,margin=small?8:38;
    const seam=Math.min(w*(pair?.27:.17),pair?242:158),dx=(w-margin-4-seam)/(data.length-1);
    const x0=margin+at*dx,x1=x0+seam;
    const cells=data.map(r=>M.cell(r.f.id,z,l,e)),active=data[at],here=cells[at];
    g.attr("data-stage",mode).attr("data-focus",s.fam).attr("data-band",z).attr("data-flip",s.profileFlip);
    const normalized=side=>extract&&side===order[1];
    const levels=(r,i,norm)=>{
      let pos=bottom;
      return r.counts.sal.map((v,j)=>{
        const hit=r.q[j][l][e],unit=height/(norm?cells[i].total||1:r.n),h=(norm?hit:v)*unit;
        pos-=h;
        return {y:pos,h,part:hit*unit,edu:cells[i].edu*unit,exp:cells[i].exp*unit,index:i};
      });
    };
    const raw=data.map((r,i)=>levels(r,i,false));
    const rescaled=extract?data.map((r,i)=>levels(r,i,true)):raw;
    const layer=(side,i)=>normalized(side)?rescaled[i]:raw[i];
    // 目标记录在原档内的起点。两端分别按学历、经验分组，再按另一项分配。
    const native=data.map((r,i)=>{
      const q=r.q[z],unit=height/r.n,start=raw[i][z].y;
      return [start+unit*(d3.sum(q.slice(0,l),t=>d3.sum(t))+d3.sum(q[l].slice(0,e))),
        start+unit*(d3.sum(q,t=>d3.sum(t.slice(0,e)))+d3.sum(q.slice(0,l),t=>t[e]))];
    });
    const origin=(i,j,k)=>{
      const u=raw[i][j];
      return j===z?native[i][k]:u.y+u.h-u.part;
    };
    const hits=data.map(()=>M.bands.map(()=>[]));
    if(extract){
      const hatch=g.append("defs").append("pattern").attr("id","no-combo").attr("patternUnits","userSpaceOnUse").attr("width",6).attr("height",6);
      hatch.append("path").attr("d","M0 6L6 0").attr("stroke",soft).attr("opacity",.52);
    }
    for(const [side,first,last] of [[0,0,at],[1,at,data.length-1]]){
      const norm=normalized(side),k=order[side];
      const X=i=>i===at?(side?x1:x0):margin+(i+.5)*dx+(side?seam-dx:0);
      for(let i=first;i<=last;i++){
        const col=layer(side,i),x=X(i);
        if(norm&&!cells[i].total){
          if(i!==at)bar(g,x-dx/2,top,dx,height,"url(#no-combo)").attr("data-empty",data[i].f.id);
          continue;
        }
        for(const [j,u] of col.entries()){
          const cap=norm?1:split||pair?(j===z?.82:.49):.23;
          const paint=(start,end,v)=>{
            const band=(y,t,h,H,c,alpha=1)=>ribbon(g,start,end,y,t,h,H,c).attr("opacity",alpha).attr("data-layer",j);
            const base=band(u.y,v.y,u.h,v.h,M.colors[j],cap);
            const id=side+"-"+i+"-"+v.index+"-"+j+(v===u?"-"+Math.sign(end-start):"");
            if(norm)base.attr("data-flow",id);
            else base.attr("data-bg",id);
            if(!norm&&!pair&&(u.part||v.part)){
              const part=band(split?origin(i,j,k):u.y+u.h-u.part,split?origin(v.index,j,k):v.y+v.h-v.part,u.part,v.part,M.colors[j],split?0:1)
                .attr("stroke",ink).attr("stroke-width",.36).attr("data-flow",id);
              if(!split)part.attr("data-origin",bandPath(start,end,origin(i,j,k),origin(v.index,j,k),u.part,v.part));
            }
            if(!norm&&(split||pair)&&j===z){
              if(split){
                let y=u.y,t=v.y;
                for(let rank=0;rank<7;rank++){
                  const portion=r=>(k?d3.sum(r.q[z],q=>q[rank]):d3.sum(r.q[z][rank]))*height/r.n;
                  const a=portion(data[i]),b=portion(data[v===u?i:i+1]);
                  if(a||b)band(y,t,a,b,shade(k,rank)).attr("data-split","");
                  y+=a;t+=b;
                }
              }else{
                const key=side?"exp":"edu";
                band(u.y,v.y,u[key],v[key],side?orange:blue);
                band(u.y,v.y,u.part,v.part,joint);
              }
            }
          };
          // 空列断开，孤立的有效列仍有完整可点宽度。
          for(const sign of [-1,1]){
            const next=i+sign;
            if(i===at||!(next<first||next>last||norm&&!cells[next].total))continue;
            const edge=x+sign*dx/2;
            paint(x,edge,u);
            hits[i][j].push(hitPath(x,edge,u,u,true));
          }
          if(i===last||norm&&!cells[i+1].total)continue;
          const v=layer(side,i+1)[j],right=X(i+1);
          paint(x,right,v);
          if(i!==at)hits[i][j].push(hitPath(x,right,u,v,i+1===at));
          if(i+1!==at)hits[i+1][j].push(hitPath(right,x,v,u,i===at));
        }
      }
    }
    for(const t of [0,.25,.5,.75,1]){
      const y=bottom-height*t;
      grid(g,margin,y,w,y,soft,.55).attr("stroke-dasharray","3 5").attr("opacity",.65);
      if(!small)txt(g,margin-4,y,pct(t,0),soft,"end",11);
    }
    const focus=id=>keep({fam:id,titleId:""});
    for(const [i,r]of data.entries()){
      if(i===at)continue;
      const x=margin+(i<at?i:i-1)*dx+(i<at?0:seam),side=+(i>at);
      const id=r.f.id,t=cells[i],isB=pair&&id===s.fam2;
      if(isB)bar(g,x,top,dx,height,"none").attr("stroke",b).attr("stroke-width",2);
      if(!small||i%2===0||isB){
        const label=txt(g,x+dx/2,bottom+18,id,isB?b:soft,"middle",Math.max(9,Math.min(12,dx*.7)),isB?750:500)
          .attr("transform","rotate(-65 "+(x+dx/2)+" "+(bottom+18)+")");
        confirmMark(label.attr("data-family",id),r.f.label,[["全族符合",int(t.total)]],()=>focus(id),"双击移动分界，保留薪档");
        if(!small&&!pair){
          const y=bottom+(dx<21?(i%2?48:36):41);
          txt(g,x+dx/2,y,String(t.total),t.total?soft:ink,"middle",Math.min(11,dx<21?dx*.78:dx*.45));
        }
      }
      if(normalized(side)&&!t.total){
        confirmMark(bar(g,x,top,dx,height,"transparent"),id,[["所选组合","全族无记录"]],()=>focus(id));
        continue;
      }
      for(const [j,band] of layer(side,i).entries()){
        if(!band.h)continue;
        const mark=g.append("path").attr("d",hits[i][j].join("")).attr("fill","transparent")
          .attr("data-curve",id).attr("data-z",j);
        const n=r.q[j][l][e];
        confirmMark(mark,id+" · "+M.range(j),
          [["全族中的本档",pct(r.counts.sal[j]/r.n)],["组合中的本档",percent(n/t.total)],["同现",int(n)+" 条"]],
          ev=>keep({[ev.shiftKey?"fam2":"fam"]:id,band:String(j),titleId:""}),"双击换主族和薪档 · Shift 双击换对照族");
      }
    }
    if(pair){
      const selected=[s.fam,s.fam2].map(id=>M.cell(id,z,l,e));
      const BW=seam*.36,xx=[x0+seam*.07,x1-seam*.07-BW];
      const edges=selected.map((t,i)=>{
        const unit=height/(t.n||1);
        let y=bottom,lo=0,hi=0;
        for(const [v,c,name] of [[t.edu-t.hit,blue,"仅学历"],[t.hit,joint,"同时出现"],[t.exp-t.hit,orange,"仅经验"],[t.n-t.edu-t.exp+t.hit,"var(--grid)","都不满足"]]){
          y-=unit*v;
          target(bar(g,xx[i],y,BW,unit*v,c),[s.fam,s.fam2][i]+" · "+name,[["档内",int(v)+" / "+int(t.n)]]);
          if(c===joint){lo=y;hi=y+unit*v;}
        }
        const cx=xx[i]+BW/2;
        txt(g,cx,bottom+14,i?s.fam2:s.fam,i?b:a,"middle",small?10:13,700);
        txt(g,cx,bottom+30,t.n?t.hit+"/"+t.n:"无记录",soft,"middle",Math.min(12,BW/4));
        txt(g,cx,Math.max(top+9,Math.min(bottom-9,(lo+hi)/2)),percent(t.share),ink,"middle",Math.min(14,BW/3.2),750)
          .attr("paint-order","stroke").attr("stroke",paper).attr("stroke-width",3);
        return [lo,hi];
      });
      for(let j=0;j<2;j++)grid(g,xx[0]+BW,edges[0][j],xx[1],edges[1][j],joint,1.6).attr("stroke-dasharray","3 3");
    }else{
      if(extract){
        if(!here.total){
          bar(g,x0,top,seam,height,"url(#no-combo)").attr("data-empty",s.fam);
          txt(g,(x0+x1)/2,H/2,"无组合记录",ink,"middle",Math.min(14,seam/5.5),700)
            .attr("paint-order","stroke").attr("stroke",paper).attr("stroke-width",4);
        }else for(const [j,u] of raw[at].entries()){
          const v=rescaled[at][j],n=active.q[j][l][e];
          if(!n)continue;
          const left=[u.y+u.h-u.part,u.part],right=[v.y,v.h];
          const [p,q]=flip?[right,left]:[left,right];
          const mark=ribbon(g,x0,x1,p[0],q[0],p[1],q[1],j===z?joint:M.colors[j]).attr("data-extract",j).attr("data-flow","mid-"+j)
            .attr("opacity",j===z?1:.8).attr("stroke",j===z?ink:paper).attr("stroke-width",j===z?1.3:.5);
          confirmMark(mark,M.range(j),[["同一批记录",int(n)+" 条"],["占全族",pct(n/active.n)],["占本组合",pct(n/here.total)]],()=>setBand(j));
        }
      }else for(const [j,v] of raw[at].entries()){
        if(j===z&&split)splitChord(g,x0,seam,v.y,height,active,z,l,e);
        else if(v.h){
          const mark=bar(g,x0,v.y,seam,v.h,M.colors[j],split?.55:.23);
          if(split)confirmMark(mark,s.fam+" · "+M.range(j),[["本档记录",int(active.counts.sal[j])]],()=>setBand(j),"双击切换薪档");
          else if(v.part)ribbon(g,x0,x1,v.y+v.h-v.part,v.y+v.h-v.part,v.part,v.part,j===z?joint:M.colors[j])
            .attr("stroke",ink).attr("stroke-width",.55).attr("data-flow","mid-"+j)
            .attr("data-origin",bandPath(x0,x1,origin(at,j,order[0]),origin(at,j,order[1]),v.part,v.part));
        }
      }
      if(mode==="track")confirmMark(bar(g,x0,top,seam,height,"transparent").attr("data-advance","extract"),
        "抽出组合",[["组合 / 全族",int(here.total)+" / "+int(active.n)]],()=>stage("extract"),"双击对照两种分母");
      // 只在族号把手上拖动，避免影响图形缩放和平移。
      const handle=g.append("g").attr("data-seam",s.fam).style("touch-action","none").style("cursor","ew-resize");
      bar(handle,x0,bottom+3,seam,22,a).attr("rx",4);
      const label=txt(handle,(x0+x1)/2,bottom+14,"‹ "+s.fam+" ›",paper,"middle",Math.min(14,seam/5),750);
      if(!small)txt(g,(x0+x1)/2,bottom+41,int(here.total)+" / "+int(active.n),ink,"middle",Math.min(12,seam/9));
      let drag;
      handle.on("pointerdown",function(ev){
        if(ev.button!==0)return;
        ev.stopPropagation();this.setPointerCapture(ev.pointerId);
        drag={x:d3.pointer(ev,g.node())[0],i:at};
      }).on("pointermove",ev=>{
        if(!drag)return;
        const n=Math.round((d3.pointer(ev,g.node())[0]-drag.x)/dx);
        drag.i=Math.max(0,Math.min(data.length-1,at+n));
        handle.attr("transform","translate("+((drag.i-at)*dx)+",0)");
        label.text("‹ "+data[drag.i].f.id+" ›");
      }).on("pointerup",()=>{
        if(!drag)return;
        const i=drag.i;drag=null;
        if(i!==at)focus(data[i].f.id);
      }).on("dblclick",ev=>{
        ev.stopPropagation();ev.preventDefault();
        if(mode!=="extract")stage(split?"track":"extract");
      }).on("pointercancel",()=>{drag=null;handle.attr("transform",null);label.text("‹ "+s.fam+" ›");});
      handle.classed("clickable",true).append("title").text("拖动切换职位族，方向键逐族移动"+(extract?"":"，双击进入下一步"));
    }
    for(const x of [x0,x1])grid(g,x,top,x,bottom,ink,1).attr("pointer-events","none");
    const captions=extract?["全族 "+int(active.n),"组合 "+int(here.total)]:mode==="track"?["全族背景","各档交集"]:["学历","经验"];
    const sides=pair?[0,1]:order;
    const center=small?"":JV.EDU[l]+" × "+JV.EXP[e];
    const denom=split?here.n:extract?here.total:active.n;
    const base=split?"本档":extract?"组合":"全族";
    const readout=!pair&&w>645?"　"+int(here.hit)+" 条"+(denom?" · 占"+base+" "+pct(here.hit/denom):" · "+base+"无记录"):"";
    for(const side of [0,1]){
      const k=sides[side];
      txt(g,side?w-4:margin,15,captions[k],k?orange:blue,side?"end":"start",small?11:13,700);
    }
    txt(g,w/2,15,center+readout,joint,"middle",14,650).attr("data-profile-share",pair?null:base);
  }
  function matrix(row,z,l,e){
    const q=row.q[z],max=d3.max(q.flat())||1;
    return h(".profile-table",null,h("span",null,s.profileMode==="pair"?"A 条数":"条数"),JV.EXP.map(t=>h("span",null,t.replace("经验不限","不限").replace("10年以上","≥10年"))),
      q.map((cells,i)=>[h("span",null,JV.EDU[i].replace("学历不限","不限")),
        cells.map((v,j)=>confirmButton(int(v),()=>chooseCell(i,j),{title:"双击确认组合",
          "aria-label":JV.EDU[i]+" "+JV.EXP[j]+" "+v+" 条","aria-pressed":String(l===i&&e===j),
          onpointerenter:()=>previewCell(i+","+j),onpointerleave:()=>previewCell(""),
          onfocus:()=>previewCell(i+","+j),onblur:()=>previewCell(""),
          "data-combo":i+","+j,style:"--weight:"+Math.round(v/max*65)+"%"}))]));
  }
  function pairSummary(l,e,z){
    const data=rows(l,e),here=data[z];
    const svg=d3.create("svg").attr("viewBox",[0,0,424,128]).attr("class","joint-bars");
    diffBars(svg,424,128,data);
    return h(".stack",null,
      h(".row",null,h("h3",null,"档内占比"),h("span",null,s.fam+"　/　"+s.fam2)),
      ["edu","exp","hit"].map((key,j)=>val([JV.EDU[l],JV.EXP[e],"两项同时出现"][j],here.map(t=>percent(t[key]/t.n)).join("　/　"))),
      val("同现占比差 · A − B",delta(gap(...here))+" 个百分点"),
      svg.node(),h("p",null,"薪档下限（千元/月）· 双击柱换档"));
  }
  function across(id,l,e){
    const data=M.bands.map((_,z)=>M.cell(id,z,l,e));
    const peak=d3.max(data,t=>Math.max(t.hit/t.total||0,t.share||0))||1;
    return h(".stack",null,h("p",null,"上排占本组合，下排占各薪档 · 共用刻度 0–"+pct(peak)),
      h(".profile-bars",null,data.map((t,i)=>{
        const fill=v=>h("i",{style:"height:"+100*(v||0)/peak+"%;background:"+M.colors[i]});
        return confirmButton([h("span",null,percent(t.hit/t.total)),h("div",null,fill(t.hit/t.total)),h("b",null,i?Studio.D.dims.sal_edges[i-1]:"<"+Studio.D.dims.sal_edges[0]),
          h("div",null,fill(t.share)),h("span",null,percent(t.share))],()=>setBand(i),{"aria-pressed":String(i===M.band()),title:"双击换档 · "+M.range(i)+" · "+int(t.hit)+" 条"});
      })),h("p",null,"横轴标薪档下限，单位千元/月。无分母显示 —。"));
  }
  Studio.salaryProfile=views=>{
    const z=M.band(),[l,e]=combo(),r=M.row(s.fam),t=M.cell(s.fam,z,l,e);
    const type=s.profileMode,pair=type==="pair",extract=type==="extract",split=type==="split";
    const partial=s.previewGate,previewN=partial==="le"?t.n:partial==="l"?t.exp:t.edu;
    const swapped=s.profileFlip==="1";
    const back=()=>{
      if(s.crystalReturn){
        const [crystalLevel,band]=s.crystalReturn.split(":");
        return keep({scene:"crystal",crystalLevel,band,crystalReturn:"",previewGate:""});
      }
      keep({scene:"crystal",crystalLevel:"one",qualification:partial.includes("l")?"":String(l),
        experience:partial.includes("e")?"":String(e),previewGate:""});
    };
    const stageTools=innerWidth>=1250?tabs(modes,type,stage):select("剖面读法",modes,type,stage);
    const hint=split?"双击中缝连带或表格追踪组合":extract?"同批记录 · "+int(t.hit)+" 条，占全族 "+pct(t.hit/r.n)+"，占组合 "+percent(t.hit/t.total):
      "双击中缝抽出所选组合";
    screen({title:"薪酬剖面",subtitle:"核心城市 · 月薪中点 "+M.range(z),
      views,tools:pair?[btn("返回单族",backStep,"field")]:[stageTools],
      draw:(g,w,H)=>profilePlot(g,w,H,z,l,e,type),
      side:[...(pair?Studio.pair():[h(".row.profile-focus",null,
          select("剖面职位族",Studio.F.map(f=>[f.id,f.label]),s.fam,fam=>keep({fam,titleId:""})),
          btn("同档对照",()=>keep({singleStep:type,profileMode:"pair"}),"field"))]),
        h(".stack",null,h("h3",null,s.fam+" · "+JV.EDU[l]+" × "+JV.EXP[e]),
          s.crystalReturn&&h("p",null,"当前精读一个组合。返回晶格时恢复多选。"),
          partial&&!s.crystalReturn&&h("p",null,"晶格本档符合 "+int(previewN)+" 条。未选"+(partial==="le"?"学历和经验":partial==="l"?"学历":"经验")+"仅预览，双击格子确认。"),
          val("本档符合 / 本档记录",int(t.hit)+" / "+int(t.n)+" 条"),
          val("跨档符合 / 全族记录",int(t.total)+" / "+int(r.n)+" 条")),
        matrix(r,z,l,e),
        (t.total===0||t.n<30||t.total<30||(pair&&M.cell(s.fam2,z,l,e).n<30))&&h("p.caution",null,t.total===0?"本族无此组合，无法计算组合内分布。":"薪档或组合不足 30 条，仅供探索。"),
        pair?pairSummary(l,e,z):across(s.fam,l,e),
        pair&&h("p",null,"中缝按各族本档计，两侧按各族全部月薪记录计。"),
        jump("在门槛矩阵核对",()=>keep({payView:"grid",heat:"gap",payDetail:"joint",previewGate:""}))],
      foot:pair?"紫色为交集 · 双击两侧换 A，Shift 双击换 B":h(".profile-steps",null,
        !split&&btn("上一步",backStep,"link"),extract&&h("span",null,hint),
        type!=="track"&&btn("交换左右",()=>keep({profileFlip:swapped?"0":"1"}),"link")),
      more:btn("回到晶格",back,"link")});
  };
  Studio.jointReading=jointReading;
})();
