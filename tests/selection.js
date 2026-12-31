// 源码和单文件共用。只通过可见控件改变选择，检查图内读数及书签恢复。
async page => {
  const root=page.url().split("#")[0], errors=[];
  const onError=e=>errors.push(e.message);
  page.on("pageerror",onError);
  const $=q=>page.locator(q);
  const assert=(ok,what)=>{if(!ok) throw Error(what+" "+errors.join(" / "));};
  const visit=async route=>{
    await page.goto(root+"#scene="+route);
    await $("body[data-ready] .plot svg").first().waitFor({timeout:5000});
  };
  const click=name=>page.getByRole("button",{name,exact:true}).click({timeout:3500});
  const ids=()=>$(".assign select").evaluateAll(fields=>fields.map(field=>field.value).join(","));
  const cancel="取消比较，保留 A";
  const views=["lens","lens&group=c","lens&group=i","pay&payView=pattern",
    "pay&payView=model","pay&payView=model&part=industry","industry","data",
    "check&test=1","check&test=6","check"];
  try {
    await page.setViewportSize({width:1366,height:768});
    for (const route of views) {
      await visit(route);
      const [a,b]=(await ids()).split(",");
      assert(a && b && a!==b && !await $(".compare-pair").count(),route+" 重复选择器");
      await click(cancel);
      assert(await ids()===a+"," && !await $(".assign .swap,.locate.b,.summary .b,.offer-readout .b,.proof-open").count(),
        route+" 单看 A 时仍有对照");
      assert(!/undefined|NaN|Infinity/.test(await $("#studio").innerText()),route+" 读数异常");
      if(route==="lens") assert(await $(".summary .contour").count()===1,"单组曲线");
      if(route==="industry") assert(await $(".industry-mix i.a").count()===4 && !await $(".industry-mix .b,.rb-types .b").count(),"行业单看 A 隐藏 B 读数与条形");
      if(route==="check&test=6") assert((await $(".gate-table").innerText()).includes("80.1%"),"单组门槛占比");
      await $(".pick-key.b select").selectOption(b);
      assert(await ids()===a+","+b,route+" 从列表追加");
      await click("交换 A / B");
      assert(await ids()===b+","+a,route+" 交换");
      if(route==="industry") assert((await $(".rb-types .a span").innerText()).startsWith(b) &&
        (await $(".rb-types .b span").innerText()).startsWith(a),"切换行业对照后同步溢价和编码");
    }
    await visit("data&fam=J44&fam2=J38");
    const blocks=await page.evaluate(()=>Array.from(document.querySelectorAll(".block-share")).every((cell,i)=>{
      const id=cell.dataset.family,f=JV.fam.get(id),seg=cell.dataset.segment;
      const row=JV.D.ribbons.find(r=>r.seg===seg && r.city===cell.dataset.city);
      if (!row || !f) return false;
      const count=row.runs.reduce((n,x,j)=>j%2 && x===f.i?n+row.runs[j-1]:n,0);
      const expected=count && count/row.n<.0005?"<0.1%":JV.fmt.pct(count/row.n,1);
      return cell.lastChild.textContent===expected && id===(i%2?"J38":"J44");
    }));
    assert(blocks && await $(".block-share").count()>0,"条码逐块占比");
    const aShares=$('.block-share[data-family="J44"]');
    assert(!await $('.block-share[data-family="J44"][aria-label^="S1"][role=button]').count(),"非主段不跳转");
    await click(cancel);
    assert(await aShares.count()>0 && !await $('.block-share[data-family="J38"]').count(),"采集块取消 B 列");
    await $('.block-share[role=button][aria-label*="F047"]').first().press("Enter");
    assert(await page.evaluate(()=>JV.state.cityView==="lq" && JV.state.city==="F047" && JV.state.fam==="J44" && JV.state.cseg==="S2"),
      "校正只进入对应主段与城市");
    await visit("check&fam=J44&fam2=J38");
    const mark=id=>$('.signal-point[aria-label^="'+id+'"]');
    await mark("J38").press("Enter");
    assert(await ids()==="J44," && await $(".signal-interval").count()===1,"再次点 B 取消比较");
    await page.reload();
    await $(".offer-readout").waitFor();
    assert(await ids()==="J44," && await $(".offer-readout tbody tr").count()===1,"单组书签恢复");
    await click("追加比较");
    await page.keyboard.press("Escape");
    assert(await $(".slot.a[aria-pressed=true]").count()===1 && await ids()==="J44,","Esc 取消待选");
    await click("追加比较");
    await mark("J19").click();
    assert(await ids()==="J44,J19","点图追加");
    await mark("J01").click({modifiers:["Shift"]});
    assert(await ids()==="J44,J01","快捷换 B");
    await mark("J01").click();
    await mark("J38").press("Shift+Enter");
    assert(await ids()==="J44,J38","键盘追加");
    await click(cancel);
    await click("条件筛查");
    assert(await ids()==="J44," && !await $(".study-block").filter({hasText:"反转"}).count(),"单组跨图不写反转");
    await click("口径对照");
    assert(await ids()==="J44,J38" && !await $(".assign .close").count(),"成对分析恢复上次选择");
    await visit("lens&within=pair&solo=1");
    assert(await ids()==="J44,J38" && !await $(".assign .close").count(),"保留双族过滤分母");
    await visit("city&cityView=facets&city=F047&city2=P949&cseg=S2&fam=J44");
    await $(".slot.b").click();
    const column=id=>$('[data-matrix="'+id+'-J44"]');
    await column("B170").click();
    assert(await ids()==="F047,P949","不得追加跨组城市");
    await column("F379").click();
    assert(await ids()==="F047,F379","同组城市点柱换 B");
    await page.setViewportSize({width:390,height:844});
    await visit("check&solo=1");
    await click("追加比较");
    await $(".frontier").filter({hasText:"J19"}).click();
    assert(await ids()==="J44,J19","窄屏无需快捷键");
    assert(!errors.length,"浏览器异常");
    return {views:views.length,errors};
  } finally {
    page.off("pageerror",onError);
    await page.setViewportSize({width:1366,height:768});
  }
}
