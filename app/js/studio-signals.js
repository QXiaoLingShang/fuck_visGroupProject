/* 企业报价、覆盖与明示门槛。保留 A/B 选择，切换口径后重新读取同一组职位族。 */
(function () {
  "use strict";
  const { h, s, int, num, pct, axes, tone, point, label, target, pick, btn, pair,
    select, set, open, screen, soft, blue, val, indViews, evidence } = Studio;
  const { signals, scenarios } = evidence;
  const options = [
    ["base","企业等权"], ["no_industry","不扣行业差异"], ["record","记录等权"],
    ["sectors","横轴 · 行业广度","行业广度"], ["effective","横轴 · 有效企业","有效企业"], ["presence","横轴 · 块内占比","块内占比"],
    ["repeated","排除单次编码"], ["trim","去掉族内最大发布方","去最大发布方"],
    ["S1","只看 S1"], ["S2","只看 S2"], ["S3","只看 S3"],
    ["low","按报价下限"], ["high","按报价上限"], ["short","含短期折算"],
    ["assigned","只用已归族拟合","仅已归族"], ["city","城市替代采集块","城市代替块"],
  ];
  const section = (title, ...items) => h(".section.stack", null, h("h3", null, title), items);
  function details() {
    open("如何读报价与覆盖",
      h("p", null, "以核心城市月薪中点的对数拟合学历码、经验码、行业及城市与查询段组合的固定效应，包含未归族记录。对已归族记录先在每家企业内平均残差，再在族内等权平均，取指数减一。"),
      h("p", null, "同族内每家企业只计一次。若没有其他族两项都不低且至少一项更高，该族就在前沿。覆盖最多的族即使报价偏低也可能在前沿。高报价还可能反映未观察到的技能差异。"),
      section("基准稳定性 · 企业整簇重抽",
        h("p", null, "同一企业跨族、跨城一起抽，每次重拟合。竖线为所选族报价的中央 95% 区间。区间未计入归族误差。"),
        Studio.selected().map(id => {
          const r = signals[id];
          return section(id, val("进入前沿 · " + int(r.draws) + " 次重抽", pct(r.frequency)),
            val("逐城剔除后进入前沿", r.city_hits + " / " + r.city_trials),
            val("有记录的城市与查询段组合", int(r.blocks)),
            val("有效行业数", num(r.sectors)));
        })),
      h("p", null, "每家企业一票，在该族涉及的行业间均分。行业份额平方和的倒数表示等效的均匀分布行业数。有效企业数同理，使用各企业在该族的记录份额。块内占比按城市和查询段分别计算，分母为块内全部月薪企业数。"),
      h("p", null, "记录等权只改残差汇总。去掉最大发布方按各族记录数识别，并列一同排除。单次编码按清洗前核心批次判定。短期折算另控制计酬类别。各段单独拟合，缺席的族留空，样本很少时点位易波动。"));
  }

  function signalsView() {
    const axis = {
        sectors: ["有效行业数",v=>num(v),"同族企业的行业分布越均匀，有效行业数越高。"],
        effective: ["有效企业数",v=>num(v),"记录越集中于少数发布方，有效企业数越小。"],
        presence: ["块内企业占比",v=>pct(v,2),"只对有记录的城市查询段组合取平均，覆盖块少的族可能偏高。"],
      }[s.spec],
      table = axis ? scenarios.base : scenarios[s.spec],
      horizontal = axis ? axis[0] : "覆盖企业",
      formatX = axis ? axis[1] : v=>int(v)+" 家",
      baseline = s.spec === "base",
      ids = Studio.selected(),
      rows = Object.entries(table).map(([id,r]) => ({
        id, x: axis ? signals[id][s.spec] : r.firms, y: r.premium,
        front: axis ? evidence.breadth[s.spec].includes(id) : r.front,
      })),
      front = rows.filter(r => r.front).sort((a,b) => a.x - b.x);
    function draw(g, w, H) {
      const small = w < 500, extent = d3.extent(rows, r => r.y);
      const x = d3.scaleLinear([0, d3.max(rows, r=>r.x)*1.04], [small ? 48 : 79, w-28]).nice();
      const y = d3.scaleLinear(
        [Math.min(0, extent[0]-.04), extent[1]+.055], [H-(small?49:59), small ? 39 : 35]).nice();
      const k = Studio.rescale(x,y);
      const fmt = v => pct(v, k>1.8 ? 1 : 0);
      axes(g,w,H,x,y,axis ? horizontal : "覆盖企业数（家）",
        "条件报价溢价", axis && s.spec === "presence" ? v=>pct(v,k>1.3 ? 2 : 1) : axis && s.spec==="sectors" && k>1.5 ? v=>num(v) : int, fmt);
      const [left,right] = x.range(), [bottom,top] = y.range();
      const marks = g.append("g");
      const labels = g.append("g").attr("pointer-events","none");
      const occupied = [];
      const priority = r => tone(r.id) ? 2 : Number(r.front);
      const visible = rows.filter(r=>x(r.x)>=left && x(r.x)<=right && y(r.y)>=top && y(r.y)<=bottom)
        .sort((a,b)=>priority(a)-priority(b));
      for (const {id,x:xv,y:yv,front} of visible) {
        const color = tone(id), cx=x(xv), cy=y(yv), r=signals[id];
        const radius = (color ? 7 : front ? 6 : 4.7) * Math.min(1.45,k);
        const mark = marks.append("g").attr("class","signal-point");
        if (baseline && color) {
          const lo=Math.min(bottom,y(r.lo)), hi=Math.max(top,y(r.hi));
          mark.append("path").attr("d","M"+cx+","+lo+"V"+hi+"m-4,0h8M"+(cx-4)+","+lo+"h8")
            .attr("stroke",color).attr("stroke-width",2).attr("class","signal-interval");
        }
        if (front) point(mark,cx,cy,radius+4,"none").attr("stroke",color||soft).attr("stroke-width",1.6);
        point(mark,cx,cy,radius,color||blue).attr("opacity",color||front ? 1 : .72)
          .attr("stroke","var(--bg)").attr("stroke-width",1.2);
        target(mark,JV.names.family(id),
          [["条件报价溢价", pct(yv)],[horizontal,formatX(xv)],["记录数",int(table[id].n)],
           ...(baseline ? [["重抽区间",pct(r.lo)+" 至 "+pct(r.hi)]] : [])],
          ev=>pick(id,ev),Studio.pickHint(id));
      }
      for (const r of visible.reverse()) {
        const c = tone(r.id), cx=x(r.x), cy=y(r.y);
        if (!c && !r.front && k < 1.3) continue;
        const space = c ? 18 : 13;
        const places = [[cx+space+15,cy],[cx-space-15,cy],[cx,cy-22],[cx,cy+22]];
        const pos = places.find(([a,b])=>a>left+13 && a<right-12 && b>=top-8 && b<bottom-5 &&
          !occupied.some(([u,v])=>Math.abs(a-u)<40 && Math.abs(b-v)<18) &&
          !visible.some(p=>Math.abs(x(p.x)-a)<23 && Math.abs(y(p.y)-b)<12));
        if (!pos && !c && !r.front) continue;
        const [u,v] = pos || places[cx>right-55 ? 1 : 0];
        occupied.push([u,v]);
        label(labels,u,v,r.id,c||soft,small ? 11 : c ? 16 : 13);
      }
    }
    // Every row is one family. A baseline column always reads the baseline table,
    // including when the family is absent from the selected segment.
    const columns = [
      ["条件溢价",t=>pct(t.premium)],
      ["覆盖企业",t=>int(t.firms)],
    ];
    let note="";
    if(baseline) {
      columns.push(["有效行业数",(_,r)=>num(r.sectors)],
        ["重抽在前沿",(_,r)=>pct(r.frequency,1)],
        ["竖线 · 95% 区间",(_,r)=>pct(r.lo)+" – "+pct(r.hi)]);
    } else if(axis) {
      columns.push([horizontal,(_,r)=>formatX(r[s.spec])]);
      if(s.spec==="presence") columns.push(["覆盖块数",(_,r)=>int(r.blocks)]);
      note=axis[2]+" 报价保持基准口径。";
    } else {
      columns.push(["基准溢价",r=>pct(r.premium),scenarios.base]);
      if(ids.some(id=>!table[id] || table[id].firms!==scenarios.base[id].firms))
        columns.push(["基准企业",r=>int(r.firms),scenarios.base]);
      const gap=source=>source[ids[0]].premium-source[ids[1]].premium;
      if(ids.some(id=>!table[id])) note="— 表示该段没有样本。";
      else if(ids.length===2 && gap(table)*gap(scenarios.base)<0) note="两族的溢价高低顺序与基准相反。";
    }
    const selected=h("table.offer-readout",{"aria-label":"职位族条件报价与覆盖"},
      h("thead",null,h("tr",null,["职位族",...columns.map(([name])=>name)].map(name=>h("th",{scope:"col"},name)))),
      h("tbody",null,ids.map((id,i)=>h("tr."+(i?"b":"a"),null,
        h("th",{scope:"row"},id),
        columns.map(([,read,source=table])=>h("td",null,source[id]?read(source[id],signals[id]):"—"))))));
    const available=Studio.canReviewFamily();
    screen({
      title:"报价与企业覆盖",
      subtitle:"核心城市 · 全行业 · "+rows.length+" 个职位族 · "+(s.spec==="short"?"含短期折算":"月薪样本"),
      tools:[...pair(),select("筛查口径",options,s.spec,spec=>set({spec}))],
      views:indViews(),draw,
      guideExtra:h(".front-list",{role:"group","aria-label":"前沿职位族"},
        front.map(r=>btn(r.id,ev=>pick(r.id,ev),"frontier",{
          style:"--tone:"+(tone(r.id)||blue),
          title:r.id+" · "+pct(r.y)+" · "+formatX(r.x)+" · "+Studio.pickHint(r.id)
        }))),
      side:[h(".offer-detail",null,selected,
        !baseline || !available ? h(".offer-note",null,
          note?h("p",null,note):null,
          !available?Studio.reviewLink():null,
          !baseline?btn("恢复全段基准",()=>set({spec:"base"}),"link"):null) : null,
        Studio.solo() ? val("覆盖城市与查询段组合 · 全段月薪",int(signals[s.fam].blocks)) :
          evidence.preview("全段月薪 · 同城同段覆盖"))],
      pointPick:true,foot:"无法据此确认新兴或短缺",
      more: btn("筛查依据",details,"link"),
    });
  }
  Studio.signalsView = signalsView;
})();
