/* 共享数据索引、URL 状态与界面工具。 */
(function () {
  "use strict";
  const JV = (window.JV = {});
  const D = (JV.D = window.JOBVIS_DATA);

  JV.fams = D.families.map((family, i) => ({ ...family, i }));
  JV.fam = new Map(JV.fams.map((family) => [family.id, family]));
  JV.core = new Map(D.cities.core.map((c, i) => [c.city, { ...c, i }]));
  JV.nation = new Map(D.cities.nation.map((c) => [c.city, c]));
  JV.ind = new Map(D.industries.map((d) => [d.id, d]));
  JV.EDU = D.levels.edu;
  JV.EXP = D.levels.exp;
  const leadingCity = window.JOBVIS_COLLECTION?.corePayRank[0]?.city || D.tier1[0];
  const familyAlias = (id) => {
    const family = JV.fam.get(id);
    return family ? family.desc.replace(family.top_ind + "行业", "行业专属") : "未划分职位族";
  };
  const cityAlias = (id) => id === leadingCity ? "一线领跑" : D.tier1.includes(id) ? "一线高薪"
    : JV.core.get(id)?.group || JV.nation.get(id)?.city_group || "其他城市";
  const industryAlias = (id) => {
    const name = JV.ind.get(id)?.type;
    return !name || name === "样本不足" ? "未分型行业" : name === "平价型" ? name : name.replace(/型$/, "");
  };
  const withAlias = (lookup) => (id) => id ? id + " · " + lookup(id) : "未选";
  JV.names = Object.freeze({
    family: withAlias(familyAlias), familyAlias,
    city: withAlias(cityAlias), cityAlias,
    industry: withAlias(industryAlias), industryAlias,
  });
  JV.SCENES = [
    {id:"crystal",name:"职位晶格",title:"同一职位族有哪些招聘条件？"},
    {id:"atlas",name:"全景总览",title:"全景总览"},
    {id:"quotes",name:"报价拆解",title:"报价拆解"},
    { id:"lens", name:"市场探索", title:"月薪分布" },
    { id:"cohire", name:"企业共招", title:"企业共招关系" },
    { id:"check", name:"职位筛查", title:"企业报价与人才门槛" },
    { id: "overview", name: "构成流向", title: "招聘岗位都流向哪里？" },
    { id: "jobs", name: "职位关系", title: "哪些职位相似，各自门槛如何？" },
    { id: "pay", name: "薪酬分析", title: "职位、行业和地域与薪酬有何关系？" },
    { id: "city", name: "地域画像", title: "哪些城市的招聘结构最相似？" },
    { id: "industry", name: "行业洞察", title: "能否从招聘信息识别急需人才的新兴职位？" },
    { id: "data", name: "采集条码", title: "这些招聘记录是怎样采来的？" },
  ];

  const DEFAULTS = {
    matrixOrder:"type",atlasMetric:"share",deviation:"0", patternSort:"0", offer:"",quote:"",quoteMax:"30",thin:"0",sparse:"0",localSparse:"",flowRoute:"base",routeNode:"",payDetail:"hist",smallCity:"0",cityPay:"gmean",density:"dense",
    scene: "lens", fam: "J44", fam2: "J38", city: "F047", ind: "",
    pane:"edu",page:"0",rows:"0",scope:"nation",cell:"4,4",flow:"",slot:"a",solo:"0",payView:"grid",city2:"K115",ind2:"BLfSmG",nationwide:"B170",part:"all",slice:"all",titleId:"",
    heat:"share", cbox:"", cfocus:"all", cside:"all", csort:"excess", test:"0", refs:"5", sampleFirms:"30",
    sharedScope:"core", shareSort:"common", offerSeg:"S2", offerMin:"10",
    filter: "", range:"", cut:"15", group:"f", order:"median", within:"all",
    skin: "obsidian", jview: "ring", titlePay:"gmean", area:"all",cityPanel:"summary", selection:"",brushRect:"", w: "1,1,1,1,0", spec:"base", gate:"all", pcg: "all", pfam: "0", prank: "fam", pridge: "pattern",
    cseg: "all", dseg: "all", cityView: "core",
  };
  JV.baseWeights = DEFAULTS.w;
  const state = (JV.state = { ...DEFAULTS });
  const listeners = new Set();
  JV.sceneTitle = (id) => JV.SCENES.find((scene) => scene.id === id).title;
  JV.onChange = (fn) => {
    listeners.add(fn);
    return () => listeners.delete(fn);
  };

  const validDistanceWeights = (value) => {
    const fields = value.split(",");
    return fields.length === 5 && fields.every((field) => /^\d(?:\.\d{1,2})?$/.test(field) && Number(field) <= 5)
      && fields.some((field) => Number(field) > 0);
  };
  const valid = {
    offer:v=>v===""||(/^\d{1,5}$/.test(v)&&+v<window.JOBVIS_EXPLORE.ratios.length),
    quote:v=>v===""||(/^\d{1,3}(\.\d{1,7})?$/.test(v)&&+v>=1&&+v<=100),
    quoteMax:v=>["15","30","60","100"].includes(v),
    thin:v=>["0","1","only"].includes(v),sparse:v=>["0","1"].includes(v),
    localSparse:v=>v===""||v.length<55&&v.split(",").every(k=>["grid","lens","match","quotes","overview","lq"].includes(k)),
    flowRoute:v=>["base","tier","industry","family"].includes(v),
    routeNode:v=>/^\d{0,3}$/.test(v),payDetail:v=>["hist","exp","joint"].includes(v),
    matrixOrder:v=>["type","a","b"].includes(v),atlasMetric:v=>["share","delta"].includes(v),
    smallCity:v=>["0","1","only"].includes(v),cityPay:v=>["gmean","median"].includes(v),
    deviation:v=>["0","1"].includes(v),
    density:v=>["dense","roomy"].includes(v),
    patternSort:v=>/^[0-4]$/.test(v),
    pane:v=>["edu","exp","i","c"].includes(v),
    rows:v=>["-2","-1","0","1","2"].includes(v),
    page:v=>/^\d{1,3}$/.test(v),
    scope:v=>["core","nation","noncore"].includes(v),
    cell:v=>/^[0-6],[0-6]$/.test(v),flow:v=>/^\d{0,3}$/.test(v),
    solo:v=>v==="0"||v==="1",
    slot:v=>["a","b"].includes(v),
    payView:v=>["grid","model","pattern","ranks","profile"].includes(v),
    city2:v=>JV.core.has(v),
    ind2:v=>JV.ind.has(v),
    nationwide:v=>JV.nation.has(v),
    part:v=>["all","edu","exp","industry","job"].includes(v),
    slice:v=>["all","high","low","flat","degree","entry"].includes(v),
    titleId:v=>v===""||/^[a-zA-Z0-9_-]{1,20}$/.test(v),
    heat:v=>["share","gap"].includes(v),
    test:v=>["0","1","3","4","5","6","7"].includes(v),
    sharedScope:v=>["core","S2"].includes(v),
    shareSort:v=>["common","diff","special"].includes(v),
    offerSeg:v=>["S1","S2","S3"].includes(v),
    offerMin:v=>["5","10","20"].includes(v),
    refs:v=>["1","5","10"].includes(v),
    sampleFirms:v=>["10","20","30"].includes(v),
    cfocus:v=>["all","a"].includes(v),
    cside:v=>["all","high","mid","low"].includes(v),
    csort:v=>["excess","deficit","shared","jaccard","similar"].includes(v),
    cbox:v=>v===""||v.split(",").length===4&&v.split(",").every(x=>x!==""&&Math.abs(+x)<1000)&&
      +v.split(",")[0]<+v.split(",")[2]&&+v.split(",")[1]>+v.split(",")[3],
    filter: v => v==="" || /^(-?\d{1,3},){5}[0-6]$/.test(v) &&
      v.split(",").every((s,i)=>+s>=-1 && !(i===4&&+s===0) && +s<[14,window.JOBVIS_EXPLORE?.industries.length||0,7,7,4,7][i]),
    range: v => v==="" || (/^\d{1,3}(\.\d+)?,\d{1,3}(\.\d+)?$/.test(v) &&
      +v.split(",")[0]>=1 && +v.split(",")[0]<=+v.split(",")[1] && +v.split(",")[1]<=100),
    group:v=>["f","c","i"].includes(v),
    cut:v=>/^\d{1,3}(\.\d{1,3})?$/.test(v) && +v>=1 && +v<=100,
    order:v=>["median","gmean","reach","count","wide","multi","firms","edu","fresh","spread","kept"].includes(v),
    within:v=>["all","a","b","pair","shared","local"].includes(v) || !!window.Studio?.validCohort?.(v),
    skin: (v) => v === "obsidian" || v === "alabaster",
    jview: (v) => ["ring", "matrix", "titles", "sets"].includes(v),
    scene: (v) => JV.SCENES.some((s) => s.id === v),
    fam: (v) => JV.fam.has(v),
    fam2: (v) => v === "" || JV.fam.has(v),
    city: (v) => JV.core.has(v),
    ind: (v) => v === "" || JV.ind.has(v),
    titlePay:v=>["median","gmean"].includes(v),
    cityPanel:v=>["summary","profile"].includes(v),area:v=>["all","core","noncore"].includes(v),
    w: validDistanceWeights, spec: v => Object.hasOwn(window.JOBVIS_EVIDENCE.scenarios, v) || Object.hasOwn(window.JOBVIS_EVIDENCE.breadth, v),
    gate: v => ["all","known","strict","college"].includes(v),
    cseg: (v) => ["all", "S1", "S2", "S3"].includes(v),
    cityView: (v) => ["core", "nation", "both","lq","facets","blocks"].includes(v),
    dseg: (v) => ["all", "S1", "S2", "S3"].includes(v),
    pcg: (v) => ["all", "t1", "t2", "gap"].includes(v),
    pfam: (v) => v === "0" || v === "1",
    prank: (v) => v === "fam" || v === "ind",
    pridge: (v) => ["pattern", "city", "industry"].includes(v),
  };

  // 各视图在初始化前注册自己的书签字段和有效值。
  JV.registerField = (key, initial, validate) => {
    if (Object.hasOwn(DEFAULTS,key) || !validate(initial)) throw Error("无效的视图字段 " + key);
    DEFAULTS[key] = state[key] = initial;
    valid[key] = validate;
  };

  // 只在读取旧链接或书签时转换已撤销的视图。保留原有 A/B、权重与门槛定义。
  function migrate(patch) {
    const next={...patch};
    if (patch.jview==="mds") {
      next.jview="matrix";
      next.matrixOrder=patch.anchor==="b"?"b":"a";
    } else if (patch.matrixOrder==="projection") next.matrixOrder="a";
    if (patch.test==="2") {
      next.test="6";
      next.bands="";
    } else if (patch.test==="6" && patch.screenPanel==="robust") next.test="7";
    return next;
  }
  function readHash() {
    const params = migrate(Object.fromEntries(new URLSearchParams(location.hash.slice(1))));
    // 原城市分面省略查询段时，默认定位到所选职位族的主段。
    if (params.cityView==="facets" && !Object.hasOwn(params,"cseg")) {
      const columns=JOBVIS_PAY_CITY.lq.columns;
      params.cseg=Object.keys(columns).find(k=>columns[k].includes(params.fam||DEFAULTS.fam))||"all";
    }
    const next = { ...DEFAULTS };
    for (const key of Object.keys(DEFAULTS)) {
      const value = params[key];
      if (typeof value==="string" && (key==="selection" || key==="brushRect" || valid[key](value))) next[key] = value;
    }
    return next;
  }

  function writeHash(replace) {
    const params = new URLSearchParams();
    for (const key of Object.keys(DEFAULTS)) {
      if (key === "scene" || key === "skin" || (key==="cseg" && state.cityView==="facets") || (key==="scope" && state.flow!=="") || state[key] !== DEFAULTS[key]) params.set(key, state[key]);
    }
    const hash = "#" + params.toString().replace(/%2C/g, ",");
    if (hash === location.hash) return;
    if (replace) history.replaceState(history.state, "", hash);
    else history.pushState({jobAtlasStep:true}, "", hash);
  }

  // A comparison can be cleared only when a single observation is meaningful.
  // A cohort defined by two families must keep both, or its denominator would change.
  JV.singleKind = (v=state) => {
    if (v.scene==="lens") return v.group==="f" && !["all","a"].includes(v.within) ? "" : v.group;
    if (v.scene==="industry") return "i";
    if (v.scene==="data" || (v.scene==="check" && ["0","1","6"].includes(v.test))) return "f";
    if (v.scene==="pay") {
      if (v.payView==="pattern") return "f";
      if (v.payView==="model" && !["edu","exp"].includes(v.part)) return v.part==="industry" ? "i" : "f";
    }
    return "";
  };
  // 选区依赖目标视图和筛选后的对象全集。链接、书签、拖框共用这一处校验。
  function validSelection(next) {
    const {selection,brushRect} = next;
    if (typeof selection !== "string" || typeof brushRect !== "string") return false;
    if (!selection) return !brushRect;
    const {ids:available,points} = Studio.scatterSample(next);
    if (selection.length > available.join().length) return false;
    const ids = selection.split(","), allowed = new Set(available);
    const selected = new Set(ids);
    if (selected.size !== ids.length || !ids.every(id => allowed.has(id))) return false;
    if (!brushRect) return true;
    if (brushRect.length > 128) return false;
    const fields = brushRect.split(",");
    if (fields.length !== 4 || !fields.every(x => x.trim() && Number.isFinite(+x))) return false;
    const [left,right,top,bottom] = fields.map(Number);
    if (left > right || top < bottom || next.scene==="jobs" && left<=0) return false;
    // 旧链接可能保存了新矩形和旧名单。允许比例尺逆运算在边界上的浮点误差。
    const epsilon=1e-9;
    return points.every(([x,y],i) => {
      const margin=Math.min(x-left,right-x,y-bottom,top-y);
      return selected.has(available[i]) ? margin>=-epsilon : margin<=epsilon;
    });
  }
  let noticeTimer;
  JV.set = function (patch, { silentHash = false, replace = false } = {}) {
    patch = migrate(patch);
    const next = { ...state };
    for (const key of Object.keys(DEFAULTS)) {
      if (!Object.hasOwn(patch, key)) continue;
      const value = patch[key];
      if (key==="selection" || key==="brushRect" || typeof value === "string" && valid[key](value)) next[key] = value;
    }
    if(["scene","jview","cityView","smallCity","area","thin","slice"].some(k=>state[k]!==next[k]) && !Object.hasOwn(patch,"selection")) next.selection="";
    if (!Object.hasOwn(patch,"brushRect") && (Object.hasOwn(patch,"selection") || !next.selection ||
        state.titlePay!==next.titlePay || state.cityPay!==next.cityPay)) next.brushRect="";
    if (!validSelection(next)) {
      next.selection=next.brushRect="";
      const notice=document.getElementById("notice");
      notice.textContent="选区无效或与当前样本不符，已清除。请重新框选。";
      notice.hidden=false;
      clearTimeout(noticeTimer);
      noticeTimer=setTimeout(()=>{notice.hidden=true},6000);
      if (silentHash) { silentHash=false; replace=true; }
    }
    if(next.scope!=="core"&&next.flowRoute==="family"){next.flowRoute="industry";next.routeNode=""}
    if(state.scope!==next.scope&&!Object.hasOwn(patch,"routeNode"))next.routeNode="";
    if (next.fam2 === next.fam || !next.fam2)
      next.fam2 = state.fam!==next.fam ? state.fam : (next.fam==="J38"?"J44":"J38");
    if(next.city===next.city2) next.city2=next.city==="K115"?"B170":"K115";
    if((next.ind||"CbBLwi")===next.ind2) next.ind2=next.ind==="BLfSmG"?"qrSFSq":"BLfSmG";
    if(next.offer && (!next.range || next.range.split(",")[0]!==next.range.split(",")[1]))next.offer="";
    if (!next.range && next.order==="kept") next.order="median";
    if (!Object.hasOwn(patch,"crystalReturn") && next.scene==="crystal") next.crystalReturn="";
    if (!Object.hasOwn(patch,"crystalHub") && (next.scene!=="crystal" || next.fam!==state.fam || next.crystalLevel==="one")) next.crystalHub="";
    if (!Object.hasOwn(patch,"previewGate") && (next.scene!=="pay" || next.payView!=="profile" || next.cell!==state.cell)) next.previewGate="";
    if (!Object.hasOwn(patch,"omitCommon") && ["fam","ind","ind2","sharedScope"].some(k=>next[k]!==state[k])) next.omitCommon="";
    const kind=JV.singleKind(next);
    if (!kind || (kind!==JV.singleKind(state) && !Object.hasOwn(patch,"solo"))) next.solo="0";
    if (next.solo!==state.solo && !Object.hasOwn(patch,"slot")) next.slot="a";
    if (kind!==JV.singleKind(state) && !Object.hasOwn(patch,"slot")) next.slot="a";
    const keys = Object.keys(DEFAULTS).filter((key) => state[key] !== next[key]);
    Object.assign(state, next);
    document.documentElement.dataset.skin = state.skin;
    if (!silentHash) writeHash(replace);
    if (keys.length) listeners.forEach((fn) => fn(keys));
  };

  const syncFromHash = () => JV.set(readHash(), {silentHash:true});
  JV.initState = function () {
    syncFromHash();
    window.addEventListener("hashchange", syncFromHash);
  };

  let palette;
  JV.palette = () => {
    const root = document.documentElement;
    const skin = root.dataset.skin || DEFAULTS.skin;
    if (palette?.skin === skin) return palette;
    const styles = getComputedStyle(root);
    const get = (name) => styles.getPropertyValue("--" + name).trim();
    const ramp = (name) => Object.freeze(get(name).split(/\s*,\s*/).filter(Boolean));
    palette = Object.freeze({ skin, canvas: get("bg-canvas") || get("bg-surface"), surface: get("bg-surface"),
      line: get("border") || get("star-line"), ink: get("text-primary"), muted: get("text-secondary") || get("muted"),
      a: get("focus-a"), b: get("focus-b"), salary: ramp("sal-ramp"), matrix: ramp("matrix-ramp"),
      pay: ramp("pay-ramp"), premium: ramp("premium-ramp"),
      diverging: ramp("diverging-ramp"), industry: ramp("industry-ramp") });
    return palette;
  };

  JV.weights = () => state.w.split(",").map(Number);
  JV.pickFam = (id, event) => JV.set(event?.shiftKey ? { fam2: id } : { fam: id });

  JV.h = function (tag, props, ...children) {
    const [name, ...classes] = tag.split(".");
    const el = document.createElement(name || "div");
    el.className = classes.join(" ");
    for (const [key, value] of Object.entries(props || {})) {
      if (value == null || value === false) continue;
      if (key === "class") el.classList.add(...value.split(" "));
      else if (key.startsWith("on")) el.addEventListener(key.slice(2), value);
      else if (key === "text") el.textContent = value;
      else el.setAttribute(key, value === true ? "" : value);
    }
    for (const child of children.flat(Infinity)) {
      if (child != null && child !== false) el.append(child);
    }
    return el;
  };

  const integer = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
  JV.fmt = {
    int: (value) => integer.format(value),
    pct: (value, digits = 2) => (value * 100).toFixed(digits) + "%",
    sal: (value) => value == null ? "—" : String(value),
  };

  JV.insight = () => JV.h("p.insight-callout", { "aria-live": "polite", tabindex: 0 });

  const tip = document.getElementById("tooltip");
  const h = JV.h;
  JV.tip = {
    show(anchor, title, groups, hint="") {
      tip.replaceChildren(
        h("strong.tooltip-title", null, title),
        ...groups.map(({ label, rows }) => h(".tooltip-group", null,
          h("strong.tooltip-label", null, label),
          h("dl", null, rows.map(([name, value]) => [h("dt", null, name), h("dd", null, value)])))),
      );
      if (hint) tip.append(h(".tip-pick",null,hint));
      tip.hidden = false;
      JV.tip.move(anchor);
    },
    move({ clientX, clientY }) {
      const { width, height } = tip.getBoundingClientRect();
      const left = clientX + 12 + width <= innerWidth - 8 ? clientX + 12 : clientX - width - 12;
      const top = clientY + 14 + height <= innerHeight - 8 ? clientY + 14 : clientY - height - 14;
      tip.style.left = Math.max(8, left) + "px";
      tip.style.top = Math.max(8, top) + "px";
    },
    isHidden() { return tip.hidden; },
    hide() { tip.hidden = true; },
  };
})();
