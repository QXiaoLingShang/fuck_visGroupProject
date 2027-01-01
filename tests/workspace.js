// 从源码入口或单文件预览运行。所有交互通过页面控件完成。
async page => {
  const base=page.url().split("#")[0], errors=[];
  const onError=e=>errors.push(e.message);
  page.on("pageerror",onError);
  const assert=(ok,what)=>{if(!ok) throw Error(what+" "+errors.join(" | "));};
  const $=s=>page.locator(s);
  const open=()=>$(".directory-trigger").click({timeout:4000});
  const visit=async hash=>{
    await page.goto(base+"#"+hash);
    await $("body[data-ready] .canvas h1").waitFor({timeout:4000});
    await page.evaluate(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))});
  };
  const shot=name=>page.screenshot({path:"output/playwright/review-"+name+".png"});
  const motion=()=>page.evaluate(()=>document.getAnimations().filter(a=>a.effect.target?.matches("[data-track]")).length);
  const finish=()=>page.evaluate(()=>Promise.all(document.getAnimations().map(a=>a.finished.catch(()=>{}))).then(()=>true));
  const select=async(name,v)=>{
    const field=$('select[aria-label="'+name+'"]');
    await field.focus();await field.selectOption(v);
    return motion();
  };
  try {
    await page.setViewportSize({width:1366,height:768});
    await page.emulateMedia({reducedMotion:"no-preference"});
    await visit("scene=lens&fam=J01");
    await open();
    const edition=await $(".route-note>span").innerText();
    await shot("directory");
    assert(await $(".prompt-row").count()===5 && await $(".primary .route-link").count()===10,"五问入口");
    const tasks=[
      ["量化职位差异","近邻弦环","差异矩阵"],
      ["职位画像","职位晶格","具体职位"],
      ["建模","薪酬剖面","条件溢价"],
      ["哪些城市相似","全国分型","城市相似度"],
      ["急需人才的新兴职位","行业分型","报价与覆盖"]
    ];
    for(const [i,[topic,...main]] of tasks.entries()){
      const row=$(".prompt-row").nth(i);
      assert(await row.locator("b").innerText()==="Q"+(i+1) && (await row.locator("h3").innerText()).includes(topic)
        && (await row.locator(".primary .route-link").allTextContents()).join()===main.join(),topic+" 与主入口不符");
    }
    const links=await $(".route-link").allTextContents();
    assert(links.length===12 && (await $(".route-note .route-link").allTextContents()).join()==="全景总览,采集条码","补充入口缺项");
    assert((await $(".nav button").allTextContents()).join()==="市场探索,职位关系,薪酬分析,地域画像,行业洞察","专题导航顺序");
    for(const name of links){
      await page.getByRole("dialog").getByRole("button",{name,exact:true}).click({timeout:3000});
      assert(await $(".canvas .plot svg").count()>0,name+" 图形未加载");
      assert(!/undefined|NaN|Infinity|\bnull\b/.test(await $("#studio").innerText()),name+" 数值异常");
      await open();
      assert(await $(".route-link[aria-current]").innerText()===name,name+" 导航位置错误");
    }
    await page.keyboard.press("Escape");
    await visit("scene=jobs&fam=J01");
    const click=name=>page.getByRole("button",{name,exact:true}).click({timeout:3000});
    assert(await $(".distance-near").count()===1 && await $(".distance-dims").count()===1,"近邻与分项同屏");
    await $(".neighbor-pick").first().click();
    assert(await page.getByLabel("职位对比 B").inputValue()===await $(".neighbor-pick b").first().innerText(),"点近邻换 B");
    const value=async()=>{
      const label=await $(".ring-heading .link").filter({hasText:"差异"}).innerText();
      const matched=label.match(/综合差异 (\d+\.\d{4})$/);
      assert(matched,"弦环应显示综合差异度");
      return Number(matched[1]);
    };
    const baseValue=await value();
    await page.getByLabel("薪酬权重").press("End");
    assert(await value()!==baseValue && !await $("dialog[open]").count() &&
      await page.evaluate(()=>document.activeElement.getAttribute("aria-label")==="薪酬权重"),"权重调整保持图与键盘焦点");
    await click("恢复基准");
    assert(await value()===baseValue,"恢复四维基准");
    await visit("scene=jobs&w=0,0,1,0,0");
    await page.getByLabel("学历权重").press("Home");
    assert(await page.getByLabel("学历权重").inputValue()==="1" &&
      (await $(".distance-dims").innerText()).includes("至少保留"),"拒绝全零权重");
    await click("恢复基准");
    const chord=$(".near-edge").first(),edge=(await chord.getAttribute("aria-label")).split(" × ");
    await chord.press("Enter");
    const pairIds=()=>$(".pair select").evaluateAll(nodes=>nodes.map(el=>el.value).join(","));
    assert(await pairIds()===edge.join(","),"弦线同时选择两端");
    await click("企业共招");
    assert(await pairIds()===edge.join(",") && !await $(".assign").count(),"共招沿用两端且无需指定单点目标");
    await click("近邻弦环");
    assert(await pairIds()===edge.join(","),"从共招返回弦环保留两端");
    await click("具体职位");
    await click("比较新人机会");
    assert(await pairIds()===edge.join(",") && (await $("h1").innerText()).includes("新人机会") &&
      (await $(".heading p").innerText()).includes("按早期经验记录占比排名"),"从具体职位带同一对族进入新人比较");
    await visit("scene=jobs");
    await click("差异矩阵");
    assert((await $(".canvas h1").innerText()).includes("差异矩阵"),"矩阵入口");
    const beforeHover=await pairIds();
    await $(".neighbor-pick").first().hover();
    assert(await $(".neighbor-preview rect").count()===2 && beforeHover===await pairIds(),"近邻预览不换族");
    await page.mouse.move(3,3);
    assert(!await $(".neighbor-preview rect").count(),"近邻预览应在移出后消失");
    await visit("scene=jobs&jview=mds&anchor=b&fam=J32&fam2=J37");
    const sorted=async ref=>page.evaluate(id=>{
      const layout=Array.from(document.querySelectorAll(".plot svg")).find(el=>el.matrixLayout)?.matrixLayout;
      if(!layout || layout.rows[0]!==id || layout.rows.length!==JV.fams.length) return false;
      return layout.rows.every((_,i)=>!i || layout.value(0,i)[0]>=layout.value(0,i-1)[0]);
    },ref);
    assert(await sorted("J37"),"旧相似图按 B 的实际差异排序");
    const hit=await page.evaluate(()=>{
      const svg=Array.from(document.querySelectorAll(".plot svg")).find(el=>el.matrixLayout);
      const {left,top,dx,dy,cols}=svg.matrixLayout;
      const p=new DOMPoint(left+1.5*dx,top+.5*dy).matrixTransform(svg.getScreenCTM());
      return {x:p.x,y:p.y,id:cols[1]};
    });
    await page.mouse.click(hit.x,hit.y);
    assert(await sorted("J37") && await page.getByLabel("职位对比 A").inputValue()===hit.id,"首行换对照时保持 B");
    await select("矩阵顺序","a");
    assert(await sorted(hit.id),"矩阵按 A 的实际差异排序");
    await visit("scene=jobs&jview=titles&fam=J01&fam2=J38");
    for (const [id,city,share] of [["63c630be","K115","23.4%"],["df25af9b","V449","22.4%"],["4453098d","K115","35.7%"]]) {
      await select("答卷示例及 A 组的高频职位",id);
      assert((await $("#studio").innerText()).includes(city+" · "+share),id+" 城市分布与答卷不符");
    }
    await shot("answer-profile");
    await visit("scene=check&test=6&screenPanel=robust");
    assert(await $(".study-spec").count()===13 && !await $(".study-strip,.study-pay").count(),"旧敏感性书签转入完整口径对照");
    await visit("scene=check&fam=J44&fam2=J38");
    assert(await page.evaluate(()=>{
      const graph=document.querySelector(".plot").getBoundingClientRect();
      return graph.width>.9*innerWidth && graph.bottom<=document.querySelector(".offer-readout").getBoundingClientRect().top;
    }),"报价对照表位于全宽主图下方");
    await $(".chart-guide .slot.b").click();
    await $(".frontier").filter({hasText:"J19"}).click();
    assert(await pairIds()==="J44,J19" && !await $(".foot .assign").count(),"图例改 B，保留 A");
    assert((await $(".offer-readout tbody th").allTextContents()).join(",")==="J44,J19","两行报价随选择更新");
    await click("条件筛查");
    assert(await $(".chart-guide .slot.b[aria-pressed=true]").count()===1 && await pairIds()==="J44,J19","筛查沿用图例选择");
    await page.keyboard.press("a");
    assert(await $(".chart-guide .slot.a[aria-pressed=true]").count()===1,"键盘切回 A");
    await visit("scene=industry");
    assert(await $(".industry-mix .rb-mix-row").count()===4 && await $(".industry-spread .type-line").count()===5,"行业构成与类型同屏");
    assert(await $(".industry-mix .rb-mix-meter i").count()===8,"四项构成同屏保留 A、B 双柱");
    const industryTypes=$(".industry-spread .type-line");
    const fullCount=await $(".plot .scatter-dot").count();
    await industryTypes.first().click();
    assert(await industryTypes.first().getAttribute("aria-pressed")==="true"&&await $(".plot .scatter-dot").count()<fullCount,
      "点击类型溢价行筛选行业");
    await industryTypes.first().click();
    assert(!await $(".industry-spread [aria-pressed=true]").count()&&await $(".plot .scatter-dot").count()===fullCount,"取消行业类型筛选");
    const industryCases={"需求重叠":"4","报价与覆盖":"0","条件筛查":"6","口径对照":"7","编码复核":"3","企业内外报价":"5","行业分型":"industry"};
    for(const name of ["需求重叠","报价与覆盖","条件筛查","口径对照","报价与覆盖","编码复核","企业内外报价","行业分型"]){
      await click(name);
      const parent=({"需求重叠":"行业分型","口径对照":"条件筛查"})[name]||name;
      assert((await $(".tabline .tabs button").allTextContents()).join(",")==="行业分型,报价与覆盖,条件筛查,编码复核,企业内外报价" &&
        await $(".heading .local-check").count()===Number(["行业分型","报价与覆盖","条件筛查"].includes(name)) && await $(".tabline [aria-pressed=true]").innerText()===parent &&
        !await $('select[aria-label="分析视角"]').count(),"行业分组切换 "+name);
      assert(await page.evaluate(()=>JV.state.scene==="check"?JV.state.test:JV.state.scene)===industryCases[name],"核查路径 "+name);
    }
    await visit("scene=check&test=3&fam=J44");
    const code=await page.getByLabel("复核职位编码").inputValue();
    await click("企业内外报价");
    assert(await page.getByLabel("内外报价编码").inputValue()===code,"直接进入内外报价时保留当前显示的编码");
    await click("编码复核");
    assert(await page.getByLabel("复核职位编码").inputValue()===code,"内外报价切回原编码");
    for (const segment of ["S1","S2","S3"]) {
      const missing=await page.evaluate(seg=>Object.keys(JOBVIS_STRUCTURE.quotes[seg]).find(id=>
        !Object.hasOwn(JOBVIS_TITLE_CHECKS,id) && JOBVIS_STRUCTURE.quotes[seg][id].match[5]?.matched>=10),segment);
      await visit("scene=check&test=5&offerSeg="+segment+"&titleId="+missing);
      await click("编码复核");
      assert(!await page.getByLabel("复核职位编码").inputValue() && (await $(".inspector").innerText()).includes(missing),
        "未达复核门槛时不得替换编码 "+segment);
      await click("企业内外报价");
      assert(await page.getByLabel("报价查询段").inputValue()===segment &&
        await page.getByLabel("内外报价编码").inputValue()===missing,"恢复原段及未达标编码 "+segment);
    }
    for (const part of ["edu","exp"]){
      await visit("scene=pay&payView=model&part="+part);
      assert(!await $(".inspector .pair").count(),"等级比较不显示无关的族选择器");
      assert(await $(".level-interval").count()===await $(".plot [role=button]").count() &&
        await $(".level-interval").count()>1,"所有档位直接标出估计区间");
      const level=$(".plot [role=button]").nth(1);
      const name=await level.getAttribute("aria-label");
      await level.press("Enter");
      assert(await page.evaluate(label=>JV.state.payLevel===label,name) && !await $("dialog[open]").count(),"档位标记");
    }
    await visit("scene=lens");
    assert(await select("排列","count")>0,"山脊图没有追踪排序");
    assert(await page.evaluate(()=>document.activeElement.getAttribute("aria-label")==="排列"),"排序丢失焦点");
    await finish();
    await visit("scene=pay&payView=pattern");
    await $(".pager .locate.a").click({timeout:2500});
    assert(await $('[data-track="J44"]').count()===1,"未跳到 A 所在页");
    await $(".encoding button.key").nth(1).click();
    await page.mouse.move(3,3);
    await $(".pager .icon-btn").first().click();
    assert(await $(".plot .muted-mark").count()>0,"翻页未保留图例高亮");
    await visit("scene=jobs&jview=sets");
    await $('.combination[data-mask="7"]').click();
    assert(await motion()===1,"组合选中栏未移动");
    await finish();
    await visit("scene=city&cityView=facets&city=F047&city2=P949&fam=J45&cseg=S2");
    assert(await select("职位族顺序","gap")>0,"城市偏好缺少横向追踪");
    await finish();
    const aligned=()=>page.evaluate(()=>{
      const label=document.querySelector('[data-track="J45"] > text');
      const stripe=document.querySelector('[data-focus-band="J45"]');
      const cx=el=>el.getBoundingClientRect().left+el.getBoundingClientRect().width/2;
      return Math.abs(cx(label)-cx(stripe))<2;
    });
    await $('[data-matrix="F047-J44"]').first().hover();
    assert((await $(".facet-current").textContent()).includes("预览  J44") && await aligned(),"悬停覆盖了已选列");
    await page.mouse.move(3,3);
    assert((await $(".facet-current").textContent()).includes("已选  J45") && await aligned(),"偏好排序后焦点错位");
    await shot("ranked");
    await page.emulateMedia({reducedMotion:"reduce"});
    assert(await select("职位族顺序","id")===0 && await aligned(),"减少动态效果未生效");
    await visit("scene=industry");
    await page.mouse.move(2,2);
    await $(".scatter-dot").last().focus();
    assert(await $(".hist .linked-bin").count()===2,"散点未关联两侧分布");
    await visit("scene=atlas");
    await $(".atlas-row").first().hover();
    assert(await $(".salary-column").isVisible(),"薪资档联动");
    await visit("scene=check&test=6&skin=alabaster");
    await open();await shot("light-directory");
    for(const width of [320,390,768,981,1280,1366]){
      await page.setViewportSize({width,height:768});
      assert(await $("#sheet").evaluate(el=>el.scrollWidth<=el.clientWidth+1),"五问溢出 "+width);
      assert(await page.evaluate(()=>{
        const sheet=document.querySelector("#sheet"), right=sel=>document.querySelector(sel).getBoundingClientRect().right;
        return sheet.scrollWidth<=sheet.clientWidth+1 && right(".utilities")<=innerWidth &&
          right(innerWidth>980?".nav button:last-child":".brand")<document.querySelector(".utilities").getBoundingClientRect().left;
      }),"导航溢出 "+width);
    }
    await page.keyboard.press("Escape");
    assert(!errors.length,"运行错误");
    return {edition,links:links.length,errors};
  } finally {
    page.off("pageerror",onError);
    await page.emulateMedia({reducedMotion:"no-preference"});
  }
}
