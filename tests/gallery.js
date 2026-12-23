// 使用独立 Playwright CLI 会话，从 app/prototypes/gallery.html 进入。
async (page) => {
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
  const assert = (condition,name) => { if (!condition) throw Error(name + " " + errors.join(" | ")); };
  const tab = title => page.locator("nav button").filter({hasText:title}).click();
  const click = name => page.getByRole("button",{name,exact:true}).click();
  const text = selector => page.locator(selector).innerText();
  const shot = async name => {
    await page.mouse.move(1,1);
    await page.screenshot({path:"output/playwright/gallery-"+name+".png",fullPage:true});
  };
  await page.setViewportSize({width:1366,height:768});
  await page.reload();
  await tab("薪酬分布");
  await click("复位");
  await shot("dots");
  assert(await page.locator("circle").count()===200,"百分位点数");
  assert((await text("#chart")).includes("1,119 / 1,718") && (await text("#chart")).includes("1,260 / 3,344"),"按原记录计算含等号的达标数");
  const slider = page.getByRole("slider");
  await slider.press("ArrowRight");
  assert((await text("#reading")).includes("16 千元"),"阈值键盘操作");
  await click("S1");
  assert((await text("#reading")).includes("无法比较"),"缺失段");
  await page.locator("select").first().selectOption("J26");
  assert(await page.locator("circle").count()===102,"小样本逐条显示");
  await click("复位");
  await tab("多族共招");
  await shot("sets");
  const checkPair = async () => {
    const result = await page.evaluate(() => {
      const [a,b] = [...document.querySelectorAll("select")].slice(0,2).map(el => el.value).sort();
      const ref = window.JOBVIS_EXPLORE.cohire.find(r => r.family_a===a && r.family_b===b);
      return {shared:ref.shared,actual:Number(document.querySelector(".value").textContent.replaceAll(",",""))};
    });
    assert(result.shared===result.actual,"共招合计 "+JSON.stringify(result));
  };
  await checkPair();
  await click("含 A 和 B");
  assert(await page.locator(".hit").count()===4,"包含两族的组合");
  await checkPair();
  await page.locator(".hit").first().click();
  const hold=await text("#reading");
  await page.locator(".hit").last().hover();
  assert(hold===await text("#reading"),"锁定交集");
  await click("全部组合");
  assert(await page.locator(".hit").count()===15,"全部组合");
  await page.locator("select").nth(2).selectOption("J44");
  await checkPair();
  await click("复位");
  await tab("多条件筛查");
  await shot("axes");
  assert(await page.evaluate(()=>[...document.querySelectorAll("#chart path")].every(path=>{
    const b=path.getBBox();
    return b.y>=52 && b.y+b.height<=319;
  })),"平行坐标各轴均在画布内");
  await click("只看正溢价");
  const expected = await page.evaluate(() => Object.values(window.JOBVIS_EVIDENCE.scenarios.base).filter(v=>v.premium>=0).length);
  assert(await page.locator(".choices button").count()===expected,"溢价筛选");
  const brush = await page.locator(".brush .overlay").nth(2).boundingBox();
  await page.mouse.move(brush.x+10,brush.y+2);
  await page.mouse.down();
  await page.mouse.move(brush.x+10,brush.y+brush.height*.06,{steps:5});
  await page.mouse.up();
  assert(await page.locator(".choices button").count()===0,"多轴空选区");
  await click("清除选区");
  await tab("城市偏好");
  await shot("city");
  assert(await page.locator(".city-panel").count()===14,"核心城市分面");
  assert((await text("#chart")).includes("未采集"),"缺失保留占位");
  await click("下一族 ›");
  assert(await page.locator("select").first().inputValue()==="J45","同段切换");
  await click("‹ 上一族");
  await page.locator(".city-panel .hit").first().focus();
  assert((await text("#reading")).includes("F047") && (await text("#reading")).includes("1.586"),"区位熵对应正确城市");
  await page.locator("select").first().selectOption("J01");
  assert((await text("#chart")).includes("S3 · 全组未采集"),"跨查询段核对缺失组");
  await click("复位");
  await tab("口径敏感性");
  await shot("spec");
  assert((await text("#chart")).includes("反转") && (await text("#chart")).includes("缺 A"),"反转与缺失");
  await click("差值 A − B");
  await page.locator(".hit").nth(1).focus();
  assert((await text("#reading")).includes("不扣行业"),"键盘读取");
  assert((await page.locator("#reading a").getAttribute("href")).includes("spec=no_industry"),"工作台口径链接");
  await click("互换 A 与 B");
  assert(await page.locator("select").first().inputValue()==="J38","互换");
  await page.setViewportSize({width:390,height:844});
  for (const view of ["多族共招","口径敏感性","城市偏好","多条件筛查","薪酬分布"]) {
    await tab(view);
    assert(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth),"窄屏 "+view);
  }
  await click("复位");
  await page.setViewportSize({width:1366,height:768});
  await tab("口径敏感性");
  await page.locator(".hit").nth(1).click();
  await page.locator("#reading a").click();
  await page.locator("body[data-ready='1'] .canvas h1").waitFor({timeout:6000});
  assert(await page.evaluate(() => {
    const s=window.JV.state;
    return s.scene==="check" && s.spec==="no_industry" && s.fam==="J44" && s.fam2==="J38";
  }),"带入正式工作台");
  await page.goBack();
  await page.locator("#chart svg").waitFor();
  assert(!errors.length,"浏览器错误");
  return "图形实验室交互通过";
}
