// 在工作台入口用 Playwright CLI 运行。共招企业用逐家 Set 交集独立复算。
async page => {
  const root=page.url().split("#")[0], errors=[], sizes=[];
  const assert=(v,msg)=>{if(!v) throw Error(msg+" "+errors.join(" | "));};
  const onError=e=>errors.push(e.stack || e.message);
  const onConsole=m=>{if(m.type()==="error")errors.push(m.text());};
  page.on("pageerror",onError);page.on("console",onConsole);
  const sets="scene=jobs&jview=sets&fam=J44&fam2=J38",city="scene=city&cityView=facets&city=F047&city2=P949&fam=J44";
  const visit=async(hash)=>{
    await page.goto(root+"#"+hash);
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true)))));
    assert(!errors.length,"视图错误");
    const charts=[".detail-plot > svg"];
    for(const chart of charts) await page.locator(chart).waitFor({timeout:3500});
  };
  const shot=async name=>{
    await page.mouse.move(3,3);
    await page.evaluate(async()=>{
      await document.fonts.ready;
      await Promise.all(document.getAnimations().filter(a=>a.effect.getTiming().iterations===1).map(a=>a.finished.catch(()=>{})));
    });
    await page.screenshot({path:"output/playwright/detail-"+name+".png",fullPage:true});
    sizes.push([name,...await page.evaluate(()=>[".canvas",".detail-plot",".inspector"].map(sel=>{
      const e=document.querySelector(sel);return [e.clientWidth,e.scrollWidth,e.clientHeight,e.scrollHeight];
    }))]);
  };
  const select=(name,value)=>page.locator('select[aria-label="'+name+'"]').selectOption(value);
  const text=selector=>page.locator(selector).innerText();
  const click=name=>page.getByRole("button",{name,exact:true}).click();
  try{
    await page.setViewportSize({width:1366,height:768});
    await visit(sets);
    await shot("sets");
    assert(await page.locator(".combination").count()===11,"多族列数");
    await select("组合范围","all");
    const audit=async()=>page.evaluate(()=>{
      const ids=Array.from(document.querySelectorAll(".inspector select"),s=>s.value);
      const {f,c,seg,firm}=Studio.decode(), index=Studio.E.families;
      const companies=new Map();
      for(let i=0;i<f.length;i++){
        const id=index[f[i]];
        if(!ids.includes(id)) continue;
        if(!companies.has(firm[i]))companies.set(firm[i],new Map());
        const roles=companies.get(firm[i]);
        if(!roles.has(id))roles.set(id,{cities:new Set(),cells:new Set()});
        roles.get(id).cities.add(c[i]);
        roles.get(id).cells.add(c[i]+"-"+seg[i]);
      }
      const counts=Array.from({length:16},()=>[0,0,0]);
      for(const roles of companies.values()){
        const rows=Array.from(roles.values());
        const match=k=>Array.from(rows[0][k]).some(v=>rows.every(r=>r[k].has(v)));
        const mask=ids.reduce((m,id,j)=>m+(roles.has(id)?2**j:0),0);
        counts[mask][match("cells")?0:match("cities")?1:2]++;
      }
      return counts;
    });
    for(const code of ["J44","J32"]){
      if(code==="J32"){
        await select("共招职位族 A","J32");
        await select("共招职位族 B","J37");
      }
      const table=await audit();
      for(let mask=1;mask<16;mask++){
        const el=page.locator('.combination[data-mask="'+mask+'"]');
        await el.press("Enter");
        const numbers=await page.locator(".detail-band b").allInnerTexts();
        assert(numbers.length===3 && numbers.every((t,i)=>parseInt(t.replaceAll(",",""))===table[mask][i]),code+" 组合 "+mask);
      }
    }
    await visit(sets);
    await page.locator('.combination[data-mask="3"]').press("Enter");
    await page.locator(".inspector .jump").click();
    assert(await page.evaluate(()=>Studio.aggregate().all.employers===20),"组合企业下钻");
    await page.reload();
    assert(await page.evaluate(()=>Studio.aggregate().all.employers===20),"组合企业书签恢复");
    await page.goBack();
    await page.locator(".combination").first().waitFor({timeout:4000});
    await page.locator('.combination[data-mask="12"]').press("Enter");
    await page.locator(".inspector .jump").click();
    assert(await page.evaluate(()=>JV.state.fam==="J03" && JV.state.fam2==="J13" && Studio.aggregate().all.employers===825),"非 A、B 组合下钻");
    await click("返回组合");
    assert(await page.evaluate(()=>JV.state.fam==="J44" && JV.state.fam2==="J38" && JV.state.setMask==="12"),"还原共招组合");
    await page.locator('.combination[data-mask="3"]').press("Enter");
    await page.locator(".extra-family").first().press("Enter");
    assert(await page.getByLabel("加入职位族 C").inputValue()==="J08","组合扩展");
    await click("按共招选 C、D");
    assert(await page.locator(".combination").count()===4 && (await text(".detail-number")).includes("64"),"扩展后保持 A、B");
    await visit(sets+"&setView=ab&setUnit=share&skin=alabaster");
    await shot("light-sets");
    await visit(city);
    await shot("city");
    assert(await page.locator(".detail-plot>svg").count()===1&&!await page.getByRole("button",{name:"城市分面"}).count(),"城市偏好只有一个矩阵入口");
    const columns=()=>page.locator('[data-family-col]').evaluateAll(els=>els.map(n=>n.getAttribute("transform")).join());
    const readPoints=()=>page.locator("[data-point]").evaluateAll(els=>els.map(e=>[e.dataset.point,+e.dataset.top,+e.dataset.bottom]));
    const baseColumns=await columns(),original=await readPoints();
    const align=page.locator("[data-align]");
    await page.emulateMedia({reducedMotion:"no-preference"});
    await align.click();
    assert(await page.evaluate(()=>document.getAnimations().some(a=>a.effect.target?.hasAttribute("data-point"))),"对齐缺少平移动画");
    const shifted=await readPoints();
    assert(shifted.length===21&&await columns()===baseColumns&&shifted.every(([id,p,q],i)=>{
      const [key,x,y]=original[i];
      return id===key&&p===shifted[0][1]&&Math.abs((p-q)-(x-y))<1e-6;
    }),"对齐改变列位置或两城间距");
    assert(await page.locator('[data-gap="J45"]').evaluate(el=>el.textContent.includes("3.77×")),"对齐方向应为 B / A");
    await page.reload();await align.waitFor();
    assert(await page.evaluate(()=>JV.state.cityAligned==="1"),"对齐后刷新丢失");
    await page.emulateMedia({reducedMotion:"reduce"});await align.click();
    assert(JSON.stringify(await readPoints())===JSON.stringify(original)&&!await page.evaluate(()=>document.getAnimations().some(a=>a.effect.target?.hasAttribute("data-point"))),"还原与减少动态效果");
    await click("收起对照");
    assert(await columns()===baseColumns&&!await page.locator("[data-gap]").count(),"收起仅改变纵向布局");
    await click("展开两城");
    await select("查询段","all");await click("收起对照");await click("展开两城");await page.reload();
    await page.locator("[data-gap]").first().waitFor();
    assert(await page.locator("[data-family-col]").count()===51&&await page.evaluate(()=>JV.state.cseg==="all"),"全部职位族书签");
    await visit("scene=city&cityView=facets&city=F047&city2=B170&fam=J44");
    assert(!await page.locator("[data-gap]").count()&&await page.evaluate(()=>JV.state.city2==="B170"&&JV.state.cseg==="S2"),"旧书签按族定位主段，跨组保留原城市且不计算比值");
    await visit(city);
    assert(await page.locator("[data-place]").count()===10,"S2 已采城市数");
    assert((await text(".inspector")).includes("1.586") && (await text(".inspector")).includes("1.465"),"分城主段区位熵");
    await page.locator('[data-rowpick="F379"]').click();
    assert(await page.getByLabel("城市 B",{exact:true}).inputValue()==="F379" &&
      await page.getByLabel("城市 A",{exact:true}).inputValue()==="F047","点菱形仅换同组对照城");
    await visit(city);
    await page.locator(".largest-gap").click();
    assert(await page.getByLabel("定位职位族").inputValue()==="J45","最大分歧直达可比列");
    await visit(city);
    await page.locator('[data-matrix="F047-J45"]').hover();
    assert((await text(".facet-current")).includes("J45 ·"),"跨城市联动");
    await page.locator('[data-matrix="B170-J44"]').click();
    assert(await page.locator('select[aria-label="城市 B"]').evaluate(e=>!e.value&&[...e.options].slice(1).every(o=>o.textContent.includes("G2"))),"跨组后仅列同组对照候选");
    await page.locator('[data-matrix="K115-J44"]').click({modifiers:["Shift"]});
    assert(await page.getByLabel("城市 B",{exact:true}).inputValue()==="K115","指定同组对照");
    await visit(city);
    await page.locator('[data-matrix="F047-J51"]').click();
    assert((await text(".inspector")).includes("低覆盖"),"低覆盖不补零");
    await click("显示小样本");
    assert((await text(".inspector")).includes("1.26*") && (await text(".inspector")).includes("低覆盖"),"只补观察到的小样本");
    await click("隐藏小样本");
    await visit(city+"&skin=alabaster");
    await select("查询段","S3");
    await shot("light-city");
    assert(await page.locator("[data-place]").count()===9 && (await text(".foot")).includes("S3 未采集"),"S3 采集覆盖");
    await visit(city);
    await page.locator(".inspector .jump").click();
    assert(await page.evaluate(()=>JV.state.within==="a" && JV.state.filter.split(",")[4]==="2"),"市场探索保留主段");
    await visit(city);
    await select("职位族顺序","gap");
    await select("查询段","S1");
    await shot("city-s1");
    await visit(sets+"&setUnit=share&setView=ab");
    await shot("ab");
    assert(await page.locator(".combination").count()===4,"包含 AB");
    await select("组合范围","all");
    await shot("all");
    await page.setViewportSize({width:390,height:844});
    for (const [key,path] of [["phone-city",city],["phone-sets",sets]]){
      await visit(path);await shot(key);
      if(key==="phone-city") assert(await page.evaluate(()=>{
        const chart=document.querySelector(".detail-plot"),axis=document.querySelector("[data-city-axis]"),focus=document.querySelector("[data-focus-band]");
        const box=n=>n.getBoundingClientRect();
        const cols=[...chart.querySelectorAll("[data-gap]")];
        return cols.length===JOBVIS_PAY_CITY.lq.columns.S2.length&&cols.every(n=>box(n).width>0)&&
          box(axis).left>=0&&box(focus).left>=box(axis).right-1&&box(focus).right<=box(chart).right+1;
      }),"窄屏选中列与固定城市轴应同时可见");
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),"页面溢出 "+key);
    }
    await page.setViewportSize({width:1366,height:768});
    await visit(sets);
    assert(sizes.every(([name,canvas,chart])=>canvas[0]>=canvas[1] && chart[2]>=chart[3] && (name.startsWith("phone") || chart[0]>=chart[1])),"图形区溢出");
    assert(!errors.length,"浏览器错误");
    return {sizes,errors};
  } finally {
    page.off("pageerror",onError);page.off("console",onConsole);
  }
}
