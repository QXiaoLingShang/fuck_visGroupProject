(function () {
  "use strict";
  const { s, h, D, E, int, num, btn, icon, ib, open, close, item, set, keep } = Studio;
  const nav = [
    ["lens", "市场探索"],
    ["jobs", "职位关系"],
    ["pay", "薪酬分析"],
    ["city", "地域画像"],
    ["industry", "行业洞察"],
  ];
  const presets = [
    ["在晶格中追踪同一组记录", {scene:"crystal",fam:"J38",crystalLevel:"one",face:"industry",faceKey:"",crystalBands:"",crystalHub:"",band:"9",qualification:"4",experience:"0"}],
    ["同一批记录在薪档、全族和资历组合中各占多少", {scene:"pay",payView:"profile",fam:"J26",fam2:"J31",cell:"3,3",band:"7",crystalBands:"",crystalReturn:"",previewGate:"",profileMode:"split",profileFlip:"0"}],
    ["为什么要按查询段对齐", {scene:"city",cityView:"blocks",city:"Y633",city2:"S542",blockOrder:"city"}],
    ["两族共招企业还发布哪些职位", {scene:"jobs",jview:"sets",fam:"J44",fam2:"J38",famC:"J03",famD:"J13",setView:"ab",setMask:"3",setUnit:"share"}],
    ["同组城市在哪些职位族上分歧较大", {scene:"city",cityView:"facets",city:"F047",city2:"P949",cseg:"S2",fam:"J45",facetOrder:"gap",cityAligned:"0",slot:"a"}],
    ["不扣行业差异后谁的报价更高", {scene:"check",test:"7",spec:"no_industry",swarm:"level",fam:"J44",fam2:"J38"}],
    ["两个行业是否在招相同的职位", {scene:"check",test:"4",ind:"EALDJm",ind2:"PCcrub",fam:"J10",sharedScope:"core",shareSort:"common"}],
    ["换成本企业作参照，报价还高吗", {scene:"check",test:"5",fam:"J44",titleId:"4453098d",offerSeg:"S2",offerMin:"10",refs:"5"}],
    ["为什么月薪中位数集中在半千元？", { scene: "quotes", quote: "12.5", quoteMax: "30" }],
    ["纳入小样本行业后，溢价分布如何变化？", { scene: "industry", thin: "1", slice: "all" }],
    ["月薪达到一万元的记录集中在哪些职位族", { scene: "lens", group: "f", range: "10,100", order: "kept" }],
    ["同一企业常招哪些职位", { scene: "cohire", fam: "J32", fam2: "J37" }],
    ["要求接近，企业重合却很少", { scene: "cohire", fam: "J12", fam2: "J41", csort: "deficit" }],
    ["两组高薪职位的学历和经验要求有何不同", { scene: "pay", payView: "grid", heat: "gap" }],
    ["硕士与大专的薪酬差异", { scene: "pay", payView: "model", part: "edu" }],
    ["同一查询段内比较城市偏好", { scene: "city", city: "B170", cityView: "lq", cseg: "S2" }],
    ["新人机会有多少来自短期计酬", { scene: "check", test: "1" }],
    ["同一职位换成同族参照，报价差还在吗", { scene:"check", test:"3", titleId:"4453098d", refs:"5", sampleFirms:"30" }],
    ["高报价有多少企业支撑", { scene: "check", test: "0", spec: "base", fam: "J44", fam2: "J38" }],
  ];
  const storage = "jobatlas.studio.saved";
  function bookmarks() {
    let saved = [];
    try {
      const entries = JSON.parse(localStorage.getItem(storage) || "[]");
      if (Array.isArray(entries)) {
        saved = entries.filter((entry) => typeof entry?.title === "string" &&
          entry.view && typeof entry.view === "object" && !Array.isArray(entry.view)).slice(0, 16);
      }
    } catch {}
    const note = h("p", null, "存到本机，或复制浏览器地址保留当前选择。");
    function store(items) {
      try {
        localStorage.setItem(storage, JSON.stringify(items));
        bookmarks();
      } catch {
        note.textContent = "浏览器禁止本地存储，请复制地址栏中的完整链接。";
      }
    }
    open(
      "探索书签",
      btn(
        [icon("plus"), "收藏当前视图"],
        () => {
          const title = document.querySelector(".canvas h1").firstChild.textContent;
          const subject = bookmarkSubject();
          const view = { ...s };
          store(
            [
              { title: title + "　" + subject + "　" + new Date().toLocaleTimeString("zh-CN"), view },
              ...saved.filter((r) => JSON.stringify(r.view) !== JSON.stringify(view)),
            ].slice(0, 16),
          );
        },
        "field",
      ),
      note,
      saved.map(({ title, view }, i) =>
        h(
          ".row",
          null,
          item(title, () => keep({...Studio.titleJoint.blank,tj:"",selection:"",brushRect:"",...view})),
          ib("close", "移除书签", () => store(saved.filter((_, j) => j !== i))),
        ),
      ),
      h("details.examples",null,h("summary",null,"探索示例"),
      presets.map(([title, patch]) =>
        item(title, () =>
          set({
            ...Studio.reset,
            selection:"",brushRect:"",
            ...Studio.titleJoint.blank,tj:"",
            heat: "share",
            w: JV.baseWeights,
            pfam: "0",
            pane: "edu",
            fam: "J44",
            fam2: "J38",
            group: "f",
            cfocus: "all",
            cside: "all",
            csort: "excess",
            cbox: "",
            ...patch,
          }),
        ),
      )),
    );
  }
  function bookmarkSubject() {
    if (s.selection) return "选中 "+s.selection.split(",").length+(s.scene==="city"?" 座城市":s.scene==="industry"?" 个行业":" 个职位");
    const pair=(a,b)=>Studio.solo()?a:a+" / "+b;
    if (s.scene==="jobs" && s.jview==="titles")
      return Studio.titleJoint.bookmark() || document.querySelector('.inspector select[aria-label^="答卷示例"]')?.value || s.fam;
    if (s.scene==="city" && ["nation","both"].includes(s.cityView)) {
      const {ids}=Studio.scatterSample(s);
      return ids.includes(s.nationwide)?s.nationwide:ids[0];
    }
    if (["atlas","overview"].includes(s.scene)) return ({nation:"全国",core:"核心城市",noncore:"非核心城市"})[s.scope];
    if (s.scene==="jobs" && s.jview==="sets") return [s.fam,s.fam2,s.famC,s.famD].filter(Boolean).join(" / ");
    if (s.scene==="pay" && ["model","ranks"].includes(s.payView)){
      if(s.part==="industry")return pair(s.ind||"CbBLwi",s.ind2);
      if(["edu","exp"].includes(s.part))return (s.part==="edu"?"学历":"经验")+(s.payLevel?" · "+s.payLevel:"");
    }
    if (s.scene==="city" || s.scene==="lens" && s.group==="c") return pair(s.city,s.city2);
    if (s.scene==="industry" || s.scene==="check" && s.test==="4" || s.scene==="lens" && s.group==="i")
      return pair(s.ind||"CbBLwi",s.ind2);
    if (s.scene==="check" && ["3","5"].includes(s.test))
      return document.querySelector('select[aria-label="复核职位编码"],select[aria-label="内外报价编码"]')?.value || s.titleId || s.fam;
    return pair(s.fam,s.fam2);
  }
  function notes() {
    open(
      "口径与操作",
      h("p",null,"标题下方的横排显示本专题全部入口，高亮项标出当前位置。月薪分布在标题旁切换分组。行业分型可查需求重叠，报价与覆盖、条件筛查可查口径对照。点高亮项返回所属视图，撤销可回到原来的选择。"),
      h(
        "p",
        null,
        "点图更新实色标记的 A 或 B。点击图例编码或按 A、B 键切换，旁边的箭头可按名称查找。支持单看时，点图中已选的 B 或点 × 保留 A。点「＋ 对比」再点图，或按住 Shift 点选，加入 B。按 Esc 退出待选。矩阵交叉格、亮弦和共招点直接选一对。移动鼠标可查看达到指定月薪的记录占比。选择“达标占比”可固定标线，拖动滑块调整门槛。直接在曲线上横拖可筛选月薪。具体职位、行业和全国城市支持拖框比较，右栏展示选区与其余对象的差异。Ctrl 单击增减点，Ctrl 拖框追加，Alt 拖框剔除，Esc 清除。用浏览器后退恢复上一步，用书签保存筛选与权重。首页的同条件比较可按学历、经验、城市和行业分层，检查两组报价在统一构成后相差多少。",
      ),
      h("h3", null, "样本范围"),
      item("小样本与采集覆盖", Studio.samples),
      h(
        "p",
        null,
        `竞赛原始记录 ${int(D.meta.n_raw)} 条，过滤后 ${int(D.meta.n_clean)} 条。市场探索默认显示核心城市月薪样本，按招聘区间中点计，单位为千元。拖动对比分布图可框选月薪。${int(E.n)} 条可归族记录包含短期计酬。薪酬分布使用对数横轴，圆点为中位数，少于 30 条默认隐藏，开启小样本后带 * 的值只用于探索。报价拆解沿用市场筛选。`,
      ),
      h(
        "p",
        null,
        "全景默认展示全国可比月薪。切到非核心城市后，点选城市类型即可查看该组城市。核心城市使用批次 B、C，另外两种范围使用剔除异常块的批次 A。各主题保留 A、B 职位族。市场筛选只影响市场探索，模型、关系与地域视图各用标题下标注的样本。跨层级比较使用全国可比口径。记录数受采集策略约束，不能直接代表需求。",
      ),
      h("h3", null, "脱敏数据的三个假设"),
      h(
        "p",
        null,
        "H1　按编码数量和薪酬顺序推测经验与学历等级，单列不限。\nH2　按薪酬均值的最大间隔，将核心城市分成一线型与新一线型。\nH3　职位名已脱敏。我们把在相邻记录中反复一起出现的职位归为一组，称为职位族。按记录数从多到少编号，如 J44 是第 44 组。简称只概括样本特征。批次差别来自查询范围，不能据此判断时间趋势。",
      ),
      item("查看采集脉络", () => set({ scene: "data" })),
      h("h3", null, "缩放和图例"),
      h(
        "p",
        null,
        "滚轮或加减键缩放，虚线框按钮用于框选放大。放大后直接拖动平移，按住 Shift 拖框比较。也可以中键拖动、空格拖动或用方向键移动，Shift 加方向键加速。按 Z 框选放大，Esc 取消，0 或 Home 复位。条码和报价拆解只缩放横轴，排名只缩放纵轴。列表通过行数控件调整每页容量。图例可点击的类别支持突出显示，再次点击还原。",
      ),
      h(
        "p",
        null,
        "行业和全国城市的分型栏按对象等权汇总。细线表示范围，色条覆盖中间一半，竖线和数字表示中位数，末列为对象数。局部放大后边缘柱只统计当前视野内的点。",
      ),
      item("全景总览", () => set({ scene: "atlas" })),
    );
  }
  const mast = document.querySelector("#mast");
  function header() {
    const logo = h("a.brand", {
      href: "#scene=lens",
      onclick: (e) => {
        e.preventDefault();
        set({ scene: "lens" });
      },
      "aria-label": "JobAtlas 市场探索",
    });
    logo.innerHTML = `<svg aria-hidden="true" viewBox="0 0 100 36"><defs><linearGradient id="crest" x2="0" y2="1"><stop stop-color="var(--a)"/><stop offset="1" stop-color="var(--a)" stop-opacity=".05"/></linearGradient></defs><g stroke="var(--a)" stroke-width=".75" fill="url(#crest)"><path d="M1 31Q20 31 30 24C42 16 45 -2 56 8S73 31 99 31" /><path opacity=".8" d="M1 31C15 31 18 12 28 17S42 31 57 31"/><path opacity=".65" d="M48 31C61 31 65 15 75 19S86 31 99 31"/></g></svg>JobAtlas`;
    const focus =
      { crystal:"lens", quotes: "lens", cohire: "jobs", check: s.test==="1" ? "lens" : "industry", overview:"atlas", data:"atlas" }[s.scene] || s.scene;
    mast.replaceChildren(
      logo,
      h(
        "nav.nav",
        { "aria-label": "工作台" },
        nav.map(([id, label]) =>
          btn(label, () => set({scene:id,...(id==="pay"&&s.scene!=="pay"?{payView:"profile"}:{})}), "", { "aria-current": id === focus ? "page" : null }),
        ),
      ),
      h(
        ".utilities",
        null,
        Studio.directory(),
        (s.localSparse || [s.sparse, s.smallCity, s.thin].some(v=>v!=="0")) && btn(
          "小样本",
          Studio.samples,
          "sample-trigger.on",
          { title: "小样本与采集覆盖" },
        ),
        ib("undo", "撤销上一步", () => history.back(), { disabled: !history.state?.jobAtlasStep }),
        ib("density", s.density === "dense" ? "切换宽松布局" : "切换紧凑布局", () =>
          set({ density: s.density === "dense" ? "roomy" : "dense" }),
        ),
        ib("bookmark", "探索书签", bookmarks),
        ib(s.skin === "obsidian" ? "sun" : "moon", "切换明暗主题", () =>
          keep({ skin: s.skin === "obsidian" ? "alabaster" : "obsidian" }),
        ),
        ib("help", "口径与操作", notes),
      ),
    );
  }
  let current = "",
    raf;
  function render(keys) {
    const restore = Studio.continuity(Array.isArray(keys) ? keys : []);
    JV.tip.hide();
    document.documentElement.dataset.density = s.density;
    header();
    const renderers = {
      quotes: Studio.quotes,
      atlas: Studio.atlas,
      lens: Studio.market,
      crystal: Studio.crystal,
      overview: Studio.overview,
      data: Studio.collection,
      jobs: Studio.jobs,
      cohire: Studio.cohire,
      pay: Studio.pay,
      city: Studio.city,
      industry: Studio.industry,
      check: Studio.rank,
    };
    renderers[s.scene]();
    restore();
    if (current !== s.scene) {
      window.scrollTo(0, 0);
      current = s.scene;
    }
    document.body.dataset.ready = "1";
  }
  JV.initState();
  JV.onChange(render);
  render();
  const refresh = () => {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(render);
  };
  window.addEventListener("resize", refresh);
  document.fonts.ready.then(refresh);
  document.addEventListener("scroll", JV.tip.hide, true);
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") JV.tip.hide();
    if (
      (e.ctrlKey || e.metaKey) &&
      !e.shiftKey &&
      e.key.toLowerCase() === "z" &&
      !document.querySelector("dialog[open]") &&
      !e.target.closest("input,select,dialog,textarea,[contenteditable]") &&
      history.state?.jobAtlasStep
    ) {
      e.preventDefault();
      history.back();
    }
  });
})();
