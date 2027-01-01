// 在仅供测试的独立 Playwright CLI 会话中运行，入口为本机 JobAtlas 首页。
async (page) => {
  const base = page.url().split("#")[0];
  const errors = [];
  const onError = e => errors.push(e.message);
  const onConsole = m => { if (m.type() === "error") errors.push(m.text().slice(0, 180)); };
  page.on("pageerror", onError);
  page.on("console", onConsole);
  const assert = (ok, label) => { if (!ok) throw Error(label + " " + errors.join(" | ")); };
  const button = name => page.getByRole("button", { name, exact: true });
  const dialog = page.getByRole("dialog");
  let views = 0;
  async function visit(hash) {
    await page.goto(base + "#" + hash);
    await page.locator("body[data-ready='1'] .canvas h1").waitFor({ timeout: 5000 });
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve(true)))));
    const text = await page.locator("#studio").innerText();
    assert(text.length && !/NaN|undefined|Infinity|\bnull\b/.test(text), "显示异常 " + hash);
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), "横向溢出 " + hash);
    assert(!errors.length, hash);
    views++;
  }
  try {
    await page.setViewportSize({width: 1366, height: 768});
    await page.emulateMedia({ reducedMotion: "reduce" });
    await visit("scene=lens&fam=bad&fam2=J44&range=99,1&w=0,0,0,0,0&filter=99");
    await button("同条件比较").click();
    const text = await dialog.innerText();
    for (const value of ["保留记录 / 筛选后记录","6.97","5.55","2.02","87.4%","89.2%"]) assert(text.includes(value), "缺少 " + value);
    await dialog.getByRole("combobox", {name:"分层依据"}).selectOption("exci");
    assert((await dialog.innerText()).includes("不足 30"), "小样本提示");
    assert(await dialog.locator(".match-coverage").count() === 2, "两组记录覆盖率");
    assert(await dialog.locator(".match i").count() === 2, "隐藏低权重的两个调整步骤");
    await page.setViewportSize({width:390,height:844});
    assert(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth + 1), "窄屏比较溢出");
    await dialog.getByRole("combobox", {name:"每组最低记录数"}).selectOption("30");
    const empty = await dialog.innerText();
    assert(empty.includes("没有共同层") && !/NaN|Infinity/.test(empty), "共同层为空");
    await page.keyboard.press("Escape");
    await page.setViewportSize({width:1366,height:768});
    await button("探索书签").click();
    await button("收藏当前视图").click();
    await page.keyboard.press("Escape");
    await button("行业洞察").click();
    await page.goBack();
    await button("同条件比较").waitFor({timeout:3000});
    await visit("scene=lens");
    await button("同条件比较").click();
    await dialog.getByRole("button", {name:"同查询段"}).click();
    assert((await dialog.innerText()).includes("1.68"), "共同段学历经验匹配");
    await dialog.getByRole("combobox", {name:"分层依据"}).selectOption("exci");
    assert((await dialog.innerText()).includes("没有共同层"), "共同段四项无共同层");
    await page.keyboard.press("Escape");
    await visit("scene=jobs&jview=matrix&fam=J44&fam2=J38&w=0,0,1,0,0");
    const coverage = () => button("查看同城同段比较");
    await coverage().click();
    const proof = await dialog.innerText();
    for (const v of ["0.4015","0.3356","95.7%","45.2%","91.9%","88.4%"]) assert(proof.includes(v), "缺少复核值 " + v);
    await dialog.locator("button.item").filter({hasText:"S2"}).click();
    await button("同条件比较").click();
    assert((await dialog.innerText()).includes("已限定 S2"), "保留查询段");
    await page.keyboard.press("Escape");
    await visit("scene=jobs&fam=J38&fam2=J44");
    assert((await coverage().locator(".proof-line").first().innerText()).includes("45.2%"), "交换覆盖率");
    await visit("scene=jobs&fam=J32&fam2=J37");
    await coverage().click();
    assert((await dialog.innerText()).includes("没有共同达标"), "共同范围缺失");
    await dialog.getByRole("combobox", {name:"每族每块最低记录数"}).selectOption("5");
    assert((await dialog.innerText()).includes("不足 30"), "共同块过少");
    await page.keyboard.press("Escape");
    await visit("scene=cohire&fam=J32&fam2=J37");
    assert((await page.locator(".proof-cohire").innerText()).includes("260 / 3"), "同城同段共招");
    await visit("scene=jobs&jview=titles&fam=J44&titleId=4453098d");
    assert((await page.locator(".proof-title-share").innerText()).includes("82 / 84"), "编码主族");
    await visit("scene=city&city=K115&city2=B170");
    const selectedFamily=page.locator('[data-city-family="J44"]');
    assert((await page.locator(".tabline .tabs button").allTextContents()).join(",")==="城市相似度,职位偏好,全国分型,采集分段","地域主入口");
    assert((await selectedFamily.locator(".cc-value").allTextContents()).join(",")==="1.59,1.91","两城 J44 偏好");
    assert(await selectedFamily.evaluate(row=>row.classList.contains("rb-shared") && row.querySelectorAll(".cc-leader").length===2 &&
      Array.from(row.parentElement.children).every((el,i,list)=>!el.classList.contains("rb-shared") ||
        !i || list[i-1].classList.contains("rb-shared"))),"两城共同偏好置顶并标明");
    await selectedFamily.click();
    assert(await page.evaluate(()=>JV.state.titleId==="4453098d" && JV.state.fam==="J44" && JV.state.jview==="titles"),"两城偏好定位具体职位");
    const twoCities=page.locator(".tp-cities");
    assert((await twoCities.innerText()).includes("K115 · 30 条") && (await twoCities.innerText()).includes("B170 · 24 条"),"保留具体职位的两城计数");
    await twoCities.click();
    await button("职位偏好").click();
    await button("城市相似度").click();
    assert(await page.evaluate(()=>JV.state.cityView==="core" && JV.state.city==="K115" && JV.state.city2==="B170"),"从职位偏好回到原两城");
    const sectors=side=>page.locator(".cc-sector-list."+side+" [data-city-sector]");
    const sectorA=await sectors("a").first().getAttribute("data-city-sector");
    const sectorB=await sectors("b").evaluateAll((items,a)=>items.find(el=>el.dataset.citySector!==a)?.dataset.citySector,sectorA);
    await sectors("a").first().click();
    assert(sectorA && sectorB && await page.evaluate(([a,b])=>JV.state.scene==="industry" &&
      JV.state.ind===a && JV.state.ind2===b && JV.state.solo==="0",[sectorA,sectorB]),"两城行业偏好带入首个不同的行业对照");
    await visit("scene=check&test=bad&spec=constructor&gate=bad");
    const panel = () => page.locator(".inspector").innerText();
    const front = () => page.locator(".frontier").allTextContents();
    const change = (name,value) => page.getByRole("combobox",{name,exact:true}).selectOption(value);
    assert(await page.locator(".signal-interval").count() === 2, "企业重抽区间");
    assert((await front()).map(s=>s.slice(0,3)).join() === "J44,J38,J19,J01", "报价与覆盖前沿");
    await button("筛查依据").click();
    assert((await dialog.innerText()).includes("14 / 14"), "留城复核");
    await page.keyboard.press("Escape");
    for (const [mode,expected] of [["sectors","J44,J01"],["effective","J44,J38,J19,J01,J04"],
                                   ["presence","J44,J19,J01,J26"]]) {
      await change("筛查口径",mode);
      assert((await front()).map(s=>s.slice(0,3)).join()===expected,mode+" 前沿");
      assert((await panel()).includes("29.2%"), "换横轴保持报价");
    }
    await change("筛查口径","no_industry");
    assert((await panel()).includes("顺序与基准相反") && (await front()).length===3, "行业敏感性");
    assert(await page.locator(".signal-interval").count()===0, "替代设定隐藏重抽区间");
    await change("筛查口径","S1");
    assert((await panel()).includes("该段没有样本") && (await panel()).includes("1,375"), "缺段基准");
    await change("筛查口径","S2");
    assert((await panel()).includes("27.8%") && await page.locator(".signal-point").count()===43, "S2 单段拟合");
    await change("筛查口径","repeated");
    assert(!(await front()).join().includes("J38"), "剔除单次编码");
    await button("恢复全段基准").click();
    await button("条件筛查").click();
    await button("仅明确档位").click();
    assert((await page.locator(".plot").innerText()).includes("86.0%") && (await page.locator(".plot").innerText()).includes("57.9%"), "门槛分母");
    await button("经验五年起").click();
    assert((await page.locator(".plot").innerText()).includes("13.5%"), "五年起");
    await button("单独查看新人机会").click();
    assert((await panel()).includes("2 → 31"), "新人机会独立");
    assert(await page.locator(".nav [aria-current=page]").innerText()==="市场探索","新人机会属于市场探索");
    await button("核查企业报价与覆盖").click();
    await page.locator(".frontier").filter({hasText:"J19"}).click();
    assert((await page.getByLabel("职位对比 A",{exact:true}).inputValue()).includes("J19"), "前沿点选");
    await visit("scene=check&fam=J44&refs=0&sampleFirms=bogus");
    await button("编码复核").click();
    const review = () => page.locator(".review-quote").innerText();
    const peers = () => page.locator(".review-paired").innerText();
    assert(await page.locator(".review-point").count()===392, "S2 全部复核编码");
    assert((await review()).includes("68 / 83") && (await review()).includes("+46.2%"), "匹配企业与报价");
    assert((await review()).includes("12.14 / 11.95"), "等量企业覆盖");
    assert((await peers()).includes("24 / 83") && (await peers()).includes("+54.1%") &&
           (await peers()).includes("+12.5%"), "固定目标行换参照");
    await button("查看行业分布").click();
    assert(await dialog.locator(".sector-count").count()===25, "行业明细");
    await page.keyboard.press("Escape");
    await change("统一抽取企业数","10");
    assert((await review()).includes("5.78 / 6.04") && (await review()).includes("+46.2%"), "横轴与报价独立");
    await change("每层最少参考企业","10");
    assert((await review()).includes("60 / 83") && (await peers()).includes("9 / 83"), "提高同层企业门槛");
    await change("复核职位编码","5ddcf5a1");
    await change("每层最少参考企业","5");
    assert((await peers()).includes("-5.6%") && (await review()).includes("43 / 75"), "负向同族差");
    await button("查看全段已归族画像").click();
    assert((await page.locator(".proof-title-share").innerText()).includes("75 / 75"), "回到同一编码的全段画像");
    await button("核对 S2 同条件报价").click();
    assert((await review()).includes("43 / 75"), "从全段画像返回复核");
    await change("复核职位编码","0e523063");
    assert((await panel()).includes("没有全段高频职位画像") && !await page.locator(".review-paired").count(), "无对应画像");
    await change("复核职位编码","62c341af");
    await button("匹配与覆盖口径").click();
    assert((await dialog.innerText()).includes("—") && !(await dialog.innerText()).includes("0 / 0"), "没有其他行业");
    await page.keyboard.press("Escape");
    await visit("scene=check&test=3&fam=J51&titleId=bad");
    assert((await panel()).includes("没有达到 S2 复核门槛"), "主族没有入选编码");
    await page.locator(".review-point[data-code='4453098d']").press("Enter");
    assert((await review()).includes("68 / 83"), "键盘选择编码");
    await button("报价与覆盖").click();
    assert((await page.getByLabel("职位对比 A",{exact:true}).inputValue()).includes("J44"), "同步主族");
    await visit("scene=industry");
    await button("需求重叠").click();
    assert((await panel()).includes("63.8%") && (await panel()).includes("264 次"), "行业份额与同码复现");
    await page.locator(".share-row[data-family=J03]").press("Enter");
    assert((await panel()).includes("10.51%"), "块内先求交集");
    await change("行业比较范围","S2");
    await change("重叠职位族","J44");
    assert((await panel()).includes("26 / 42") && (await panel()).includes("4.73%"), "专业化与共同段");
    await button("报价与覆盖").click();
    assert(await page.getByRole("combobox",{name:"筛查口径"}).inputValue()==="S2", "查询段联动");
    await button("编码复核").click();
    await button("企业内外报价").click();
    assert(await page.locator(".internal-point").count()===109, "全体内外可比编码");
    const fixed=await panel();
    for(const text of ["14 / 83","+66.5%","+14.7%","第 3 → 第 20","223 / 1,375"])
      assert(fixed.includes(text),"缺少企业内外对照 "+text);
    await change("最少匹配企业","20");
    assert((await panel()).includes("不参与排名") && await page.locator(".internal-point").count()===27, "未达门槛保留当前编码");
    await change("最少匹配企业","10");
    await change("每层最少参考企业","10");
    assert((await panel()).includes("13 / 83") && await page.locator(".internal-point").count()===83,"参照改变后重新取交集");
    await button("编码复核").click();
    await button("查看行业分布").click();
    assert((await dialog.innerText()).includes("144 / 315"),"具体编码专业化");
    await dialog.getByRole("button",{name:/比较 BLfSmG 与 CbBLwi/}).click();
    assert((await panel()).includes("57.8%"),"按主要行业返回 S2");
    await button("查找相近行业").click();
    await dialog.getByRole("button",{name:/EALDJm .*PCcrub/}).click();
    assert((await panel()).includes("82.5%") && (await panel()).includes("46 次"), "共招案例");
    await button("企业内外报价").click();
    await change("每层最少参考企业","5");
    await change("报价查询段","S1");
    assert(await page.locator(".internal-point").count()===82,"S1 编码");
    await change("报价查询段","S3");
    assert(await page.locator(".internal-point").count()===68,"S3 编码");
    await visit("scene=data");
    await button("哪些记录没有归族").click();
    assert((await dialog.innerText()).includes("29,149"), "未归族分母");
    await page.keyboard.press("Escape");
    for (const [width, height, skin] of [[1366,768,"obsidian"], [390,844,"alabaster"]]) {
      await page.setViewportSize({width,height});
      for (const route of ["atlas","overview&scope=noncore","lens","lens&range=99.99,99.99","jobs",
          "jobs&jview=matrix","jobs&jview=titles","cohire","pay","city","city&cityView=lq&cseg=S2",
          "city&cityView=nation","industry&thin=only","check","check&test=1","check&test=2","check&spec=S2","check&test=2&gate=college",
          "check&test=3&titleId=4453098d","check&test=3&titleId=5ddcf5a1&refs=1&sampleFirms=20",
          "check&test=4","check&test=4&sharedScope=S2&shareSort=special","check&test=5&titleId=4453098d",
          "check&test=5&titleId=5ddcf5a1","quotes","data"]) {
        await visit("skin=" + skin + "&scene=" + route);
        if (route.startsWith("check&test=3")) {
          await button("查看行业分布").click();
          assert(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth+1), "行业分布面板溢出");
          await page.keyboard.press("Escape");
        }
        if (route==="jobs") {
          await coverage().click();
          assert(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth + 1), "共同段面板溢出");
          await page.keyboard.press("Escape");
        }
      }
    }
    await page.setViewportSize({width:1366,height:768});
    await visit("scene=lens");
    return {views,errors};
  } finally {
    page.off("pageerror", onError);
    page.off("console", onConsole);
    await page.emulateMedia({ reducedMotion: "no-preference" });
  }
}
