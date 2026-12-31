/* 职位族月薪样本共用索引。分档与 Q1 一致，边界归入右侧一档。 */
(function () {
  "use strict";
  const {D,E,F,s,select,keep} = Studio;
  const edges = D.dims.sal_edges;
  const bands = ["<"+edges[0], ...edges.slice(1).map((x,i)=>edges[i]+"–"+x), "≥"+edges.at(-1)];
  const colors = ["#203d61","#195573","#116f82","#208d93","#49a79e","#88c2a7","#dcc981","#ee9a4e","#d94e34","#92274b"];
  const range = i => (i===0?"低于 "+edges[0]:i===edges.length?edges.at(-1)+" 及以上":edges[i-1]+" 至不足 "+edges[i])+" 千元/月";
  JV.registerField("band","",v=>v===""||/^\d$/.test(v)&&+v<bands.length);
  const band = ()=>s.band==="" ? bands.length-2 : +s.band;
  const bandPicker = ()=>select("月薪档",bands.map((t,i)=>[i,t]),band(),v=>keep({band:v}));
  const labels = {sal:bands, edu:JV.EDU, exp:JV.EXP, ind:D.dims.ind, city:D.cities.core.map(r=>r.city)};
  let index;
  function build() {
    const d=Studio.decode();
    const order = E.families.map(id=>JV.fam.get(id));
    const groups = E.industries.map(id=>{
      const k=labels.ind.indexOf(id);
      return k<0?labels.ind.length-1:k;
    });
    const cities=E.cities.map(id=>labels.city.indexOf(id));
    const lookup=E.midpoints.map(v=>d3.bisectRight(edges,v));
    const tab = new Map(F.map(f=>[f.id,{
      f, n:0, rows:[], counts:Object.fromEntries(Object.entries(labels).map(([k,l])=>[k,l.map(()=>0)])),
      q:bands.map(()=>JV.EDU.map(()=>JV.EXP.map(()=>0)))
    }]));
    for(let i=0;i<E.n;i++){
      if(!d.m[i]) continue;
      const row=tab.get(order[d.f[i]].id),z=lookup[d.pay[i]],k=d.e[i],j=d.x[i];
      row.n++; row.rows.push(i); row.q[z][k][j]++;
      row.counts.sal[z]++; row.counts.edu[k]++; row.counts.exp[j]++;
      row.counts.ind[groups[d.i[i]]]++; row.counts.city[cities[d.c[i]]]++;
    }
    for(const r of tab.values()){
      r.med=JOBVIS_JOBS_PROFILE.families[r.f.id].sal[1];
    }
    // Use exact counts for single-axis rank ties, leaving the official weighted metric untouched.
    const distances={};
    for(const key of Object.keys(labels)){
      const m=new Float64Array(F.length*F.length);
      for(const a of tab.values())for(const b of tab.values()){
        const norm=a.n*b.n;
        const diff=d3.sum(a.counts[key],(n,j)=>Math.abs(n*b.n-b.counts[key][j]*a.n));
        m[a.f.i*F.length+b.f.i]=diff/(2*norm);
      }
      distances[key]=m;
    }
    return {tab,lookup,distances,sorted:Array.from(tab.values()).sort((a,b)=>a.med-b.med||a.f.id.localeCompare(b.f.id))};
  }
  const get=()=>index??=build();
  const row=id=>get().tab.get(id);
  function cell(id,z,l,e){
    const r=row(id),q=r.q[z],n=r.counts.sal[z],hit=q[l][e];
    return {n,hit,edu:d3.sum(q[l]),exp:d3.sum(q,a=>a[e]),total:d3.sum(r.q,g=>g[l][e]),share:n?hit/n:null};
  }
  Studio.monthly={bands,colors,range,band,bandPicker,labels,get,row,cell};
})();
