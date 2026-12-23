// 用工作台真实视图生成答卷插图。起点为本地工作台首页。
async page => {
  const base=page.url().split("#")[0];
  const views=[
    "scene=jobs&jview=matrix&fam=J38&fam2=J45",
    "scene=jobs&jview=titles&fam=J08&fam2=J44&titleId=df25af9b&titlePay=median&solo=1",
    "scene=pay&payView=model&part=job&fam=J44&fam2=J38",
    "scene=city&cityView=core&city=Y633&city2=S542",
    "scene=check&test=5&offerSeg=S2&titleId=4453098d&fam=J44&refs=5&offerMin=10"
  ];
  await page.emulateMedia({reducedMotion:"reduce"});
  const checks=["0.0959","V449","40.2%","0.526","66.5%"];
  const result=[];
  for (const [i, state] of views.entries()) {
    await page.setViewportSize({width:1260,height:i===0 ? 722 : 684});
    await page.goto(base+"#skin=alabaster&"+state);
    await page.locator("body[data-ready] .canvas h1").waitFor();
    await page.evaluate(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))});
    const content = await page.locator("#studio").innerText();
    if(!content.includes(checks[i])) throw Error("请核对第 "+(i+1)+" 问的视图与读数");
    result.push(await page.locator(".canvas h1").innerText());
    await page.screenshot({path:"reports/final/figs/view-"+(i+1)+".png",animations:"disabled"});
  }
  return result;
}
