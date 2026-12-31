/* S2 月薪按完整职位编码统计。全段主族只用于导航。 */
(function () {
  "use strict";
  const { h, s, int, num, pct, axes, point, label, grid, target, btn, jump, val, select,
    set, open, screen, soft, blue, a, b, indViews } = Studio;
  const rows = Object.entries(JOBVIS_TITLE_CHECKS).map(([id,t])=>({id,...t}))
    .sort((u,v)=>v.firms-u.firms || u.id.localeCompare(v.id));
  const index = new Map(rows.map(t=>[t.id,t]));
  const gap = v => Number.isFinite(v) ? (v>0 ? "+" : "") + pct(v) : "—";
  const of = (x,y) => int(x)+" / "+int(y);
  const section = (name,...body) => h(".section.stack",null,h("h3",null,name),body);
  const byFamily = () => rows.filter(t=>t.fam===s.fam);
  function reviewFamily(id) {
    const focus = byFamily();
    const t = index.get(id) || (id===undefined && focus.find(t=>t.id===s.titleId)) || focus[0];
    set({scene:"check",test:"3",titleId:t?.id || "",...(t?.fam ? {fam:t.fam} : {})});
  }
  const canReviewFamily=()=>rows.some(t=>t.fam===s.fam);
  function reviewLink(id) {
    if (id && !index.has(id)) return h("p",null,id+" 在 S2 月薪样本中未达到 30 家企业的复核门槛。");
    if (!id && !canReviewFamily()) return h("p",null,s.fam+" 暂无符合 S2 复核条件的主族编码。");
    const title=id ? "核对 S2 同条件报价" : "查看 "+s.fam+" 具体职位 · S2";
    return btn([title,Studio.icon("arrow")],()=>reviewFamily(id),"link.review-link",
      {title:"改用 S2 全部月薪，包含未归族记录，按同一编码核查企业报价"});
  }
  function method(t) {
    open("具体职位复核口径",
      section("哪些职位进入比较",
        h("p",null,"核心城市 S2 月薪样本中，至少有 30 家企业的 "+int(rows.length)+" 个编码。包含未归族记录。全段画像按已归族月薪确定主族，两处样本范围不同。高频筛选可能遗漏刚出现的职位。")),
      section("统一企业数看覆盖",
        h("p",null,"在每个编码的企业中无放回抽取同样数量的企业，把每个行业至少出现一次的概率相加。虚线为所有入选编码的预期行业数中位数。行业覆盖广不能确定何时开始招聘。")),
      section("固定条件看报价",
        h("p",null,"同城、同行业、学历码和经验码相同的记录构成一层。剔除在 S2 月薪样本发布过目标编码的所有企业。每层至少有 "+s.refs+" 家参考企业才纳入。"),
        h("p",null,"计算每家参考企业的平均对数月薪中点，再按企业等权平均。目标记录减去同层参照，先在目标企业内平均，再对企业等权平均，取指数减一。空心点表示匹配目标企业少于 30 家，只宜探索。")),
      t ? section(t.id+" · 可比范围",
        val("实际覆盖城市 / 行业",int(t.cities)+" 城 / "+int(t.industries)+" 个行业"),
        val("抽 "+s.sampleFirms+" 家的预期城市数",num(t.span[s.sampleFirms].cities,2)),
        val("匹配企业中报价高于参照",pct(t.match[s.refs].higher)),
        val("非主要行业 · 匹配企业",t.groups[1].companies ? of(t.match[s.refs].outside_matched,t.groups[1].companies) : "—"),
        val("非主要行业 · 报价差",gap(t.match[s.refs].outside_gap)),
        h("p",null,"主要行业按该编码涉及的企业数取前两位。跨行业企业可能同时出现在两组。学历和经验按 H1 统计，分母为组内记录数，包含不限。")) : null,
      h("p",null,"同族参照仅复核 J44 的两个案例。只保留两种参照都满足企业下限的目标记录。未观测技能和职级也可能造成报价差。"));
  }

  function drawChart(t, mid) {
    return (g,w,H)=>{
      const small = w<540;
      const span = r=>r.span[s.sampleFirms].industries;
      const x = d3.scaleLinear([0,d3.max(rows,span)*1.04],[small?47:72,w-25]).nice();
      const y = d3.scaleLinear([-.5,.85],[H-56,48]);
      const factor = Studio.rescale(x,y);
      const [left,right]=x.range(), [bottom,top]=y.range();
      axes(g,w,H,x,y,"抽取 "+s.sampleFirms+" 家企业的预期行业数","同条件报价差",
        v=>num(v, factor>1.3 ? 1 : 0),v=>pct(v,0));
      if (x(mid)>=left && x(mid)<=right) {
        grid(g,x(mid),top,x(mid),bottom,soft,1.4).attr("stroke-dasharray","5 5");
        label(g,x(mid),top-12,num(mid,2),soft,12);
      }
      const priority = r=>r===t ? 2 : t?.fam && r.fam===t.fam ? 1 : 0;
      const visible = rows.filter(r=>{
        const cx=x(span(r)), cy=y(r.match[s.refs].gap);
        return Number.isFinite(r.match[s.refs].gap) && cx>=left && cx<=right && cy>=top && cy<=bottom;
      }).sort((u,v)=>priority(u)-priority(v));
      for (const r of visible) {
        const m=r.match[s.refs], cx=x(span(r)), cy=y(m.gap);
        const color=[blue,b,a][priority(r)], size=(r===t?7:priority(r)?5:3.6)*Math.min(1.6,factor);
        const mark=g.append("g").attr("class","review-point").attr("data-code",r.id);
        point(mark,cx,cy,size,m.matched<30?"var(--bg)":color)
          .attr("stroke",color).attr("stroke-width",priority(r)?1.8:1)
          .attr("opacity",priority(r)?1:.53);
        if (r===t) {
          point(mark,cx,cy,size+4,"none").attr("stroke",a).attr("stroke-width",1.6);
          const align = cx>right-95 ? -1 : 1;
          const ly = cy<top+25 ? cy+20 : cy-18;
          label(g,cx+align*14,ly,r.id,a,small?12:16,align>0?"start":"end");
        }
        target(mark,r.id+" · "+(r.fam||"无全段高频画像"),[
          ["同条件报价差",gap(m.gap)],["匹配企业",of(m.matched,r.firms)],
          ["预期行业数",num(span(r),2)],["实际行业数",int(r.industries)],
        ],()=>reviewFamily(r.id));
      }
    };
  }
  function sectors(t) {
    const largest = t.sectors[0][1];
    const spec=JOBVIS_STRUCTURE.title[t.id];
    open(t.id+" · 行业分布",
      spec?section("行业专业化 · 第 "+spec[1]+" / "+Object.keys(JOBVIS_STRUCTURE.title).length,
        h("p",null,"仅看 "+spec[2]+" 家单行业企业。行业分布与同城预期的距离扣除置换均值后为 "+num(spec[0],3)+"。按距离从大到小排序。")):
        h("p",null,"单行业企业不足 30 家，未参与行业专业化排名。"),
      t.leading.length===2 ? Studio.item("比较 "+t.leading.join(" 与 ")+" 的需求重叠",()=>
        set({test:"4",ind:t.leading[0],ind2:t.leading[1],sharedScope:"S2",shareSort:"common"})):null,
      h("p",null,"S2 月薪 · "+int(t.firms)+" 家企业，"+int(t.records)+" 条记录。行业内按企业去重，同一家企业可能涉及多个行业。条长以覆盖企业最多的行业为基准。"),
      h(".review-sectors",null,
        h(".sector-count",null,h("span",null,"行业"),h("span",null,"企业数"),h("span",null,"本科起 / 记录")),
        t.sectors.map(([name,n,degree,total],i)=>h(".sector-count",null,
          h("b",null,name),
          h("span",null,h("i",{style:"--size:"+100*n/largest+"%;--tone:"+(i<2?a:blue)}),int(n)),
          h("span",null,of(degree,total))))));
  }
  function groupsPanel(t) {
    const row=(title,fn)=>h(".signal-row",null,h("span",null,title),
      t.groups.map(g=>h("b",null,fn(g))));
    return section(h(".row",null,"行业与门槛",btn("查看行业分布",()=>sectors(t),"link")),
      h(".signal-row",null,h("span",null,"按企业数"),h("b",null,"主要行业"),h("b",null,"其余行业")),
      row("行业数",g=>int(g.industries)),
      row("企业数",g=>int(g.companies)),
      row("本科起 / 记录",g=>g.n ? of(g.degree,g.n) : "—"),
      row("三年起 / 记录",g=>g.n ? of(g.senior,g.n) : "—"),
      h("p",null,"企业数前两位 · "+t.leading.join("、")));
  }
  function peerPanel(t) {
    const peer=t.peer?.[s.refs];
    if (!peer) return null;
    const bar=(title,value)=>h(".review-compare",null,h("span",null,title),
      h("i",null,h("em",{style:"left:"+50*(1+Math.min(0,value))+"%;width:"+50*Math.abs(value)+"%"})),
      h("b",null,gap(value)));
    return section("换用同族参照",h(".review-paired.stack",null,
      val("同一批目标记录 · 企业覆盖",of(peer.matched,t.firms)),
      bar("全部职位",peer.gap),bar("J44 内",peer.family_gap),
      peer.matched<30?h("p",null,"不足 30 家，仅供探索。"):null));
  }
  const excludedCode=()=>!index.has(s.titleId) && Object.hasOwn(JOBVIS_STRUCTURE.quotes[s.offerSeg],s.titleId);
  function currentReview() {
    const selected=index.get(s.titleId);
    if(excludedCode()) return undefined;
    return selected && (!selected.fam || selected.fam===s.fam) ? selected : byFamily()[0];
  }
  function titleChecks() {
    const focus=byFamily(), t=currentReview();
    const mid=d3.median(rows,r=>r.span[s.sampleFirms].industries);
    const m=t?.match[s.refs];
    const list=t?.fam ? [...focus,...rows.filter(r=>r.fam!==t.fam)] : rows;
    const choices=list.map(r=>[r.id,r.id+" · "+(r.fam||"无全段画像")+" · "+int(r.firms)+" 家",
      r.id+"　"+(r.fam||"无全段画像")]);
    if (!t) choices.unshift(["","选择其他编码"]);
    screen({
      title:"具体职位复核",
      subtitle:"S2 月薪　·　含未归族　·　"+int(rows.length)+" 个编码",
      tools:[
        select("每层最少参考企业",[1,5,10].map(n=>[n,"每层至少 "+n+" 家参考企业","参照 ≥ "+n+" 家"]),
          s.refs,refs=>set({refs})),
        select("统一抽取企业数",[10,20,30].map(n=>[n,"每个编码抽 "+n+" 家","抽 "+n+" 家"]),
          s.sampleFirms,sampleFirms=>set({sampleFirms}))],
      views:indViews(),draw:drawChart(t,mid),
      side:[
        h("h2",null,"职位编码"),
        select("复核职位编码",choices,t?.id||"",id=>id && reviewFamily(id)),
        ...(t ? [
          h(".review-quote.stack",null,
            h(".row",null,h("span",null,"同条件报价差"),h("strong",null,gap(m.gap))),
            val("匹配企业",of(m.matched,t.firms)+" 家　"+pct(m.matched/t.firms)),
            h(".review-coverage",{"aria-hidden":"true"},
              h("i",{style:"width:"+(100*m.matched/t.firms)+"%"})),
            val("预期行业数 / 中位数",num(t.span[s.sampleFirms].industries,2)+" / "+num(mid,2)),
            m.matched<30 ? h("p",null,"匹配企业不足 30 家，报价差仅供探索。") : null),
          groupsPanel(t),peerPanel(t),
          t.fam ? jump("查看全段已归族画像",()=>set({scene:"jobs",jview:"titles",titleId:t.id,fam:t.fam,selection:""}))
            : h("p",null,"该编码没有全段高频职位画像，保留 S2 复核结果。"),
        ] : [excludedCode() ? reviewLink(s.titleId) :
          h("p",null,s.fam+" 没有达到 S2 复核门槛的主族编码。请从图中或列表选择其他编码。")]),
      ],
      foot:"当前样本无法确认职位新兴或人才短缺",
      more:btn("匹配与覆盖口径",()=>method(t),"link"),
    });
  }
  Object.assign(Studio,{titleChecks,reviewLink,reviewFamily,canReviewFamily,currentReview});
})();
