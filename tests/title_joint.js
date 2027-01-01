// 与其他浏览器回归相同，可在独立会话打开源码或单文件后运行。
async page => {
  const base=page.url().split("#")[0], errors=[], done=new Set(), layout=[];
  const onError=e=>errors.push(e.message);
  page.on("pageerror",onError);
  const assert=(ok,msg)=>{if(!ok) throw Error(msg+" "+errors.join(" | "))};
  const equal=(a,b,msg)=>assert(JSON.stringify(a)===JSON.stringify(b),msg+" "+JSON.stringify([a,b]));
  const $=s=>page.locator(s), click=s=>$(s).first().click(), txt=t=>page.getByText(t,{exact:true}).first().click();
  const wait=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))});
  const jointReady=async()=>{await $(".tj-grid").waitFor({timeout:5000});await wait()};
  const go=async q=>{
    await page.goto(base+"#"+q);
    await $("body[data-ready] .canvas h1").waitFor();
    if(q.includes("&tj="))await jointReady();
    else await wait();
  };
  const shot=async id=>{
    await page.mouse.move(1,1);await wait();
    await page.screenshot({path:"output/playwright/joint-"+id+".png"});
  };
  const city=k=>click('.tj-city[data-city="'+k+'"]'), gate=k=>click('.tj-cell[data-gate="'+k+'"]');
  const price=async v=>{await $(".tj-number").fill(String(v));await $(".tj-number").press("Enter")};
  const hash=()=>page.url().split("#")[1];
  const back=async()=>{await page.goBack();await wait()};
  const pos=()=>page.evaluate(()=>Array.from(document.querySelectorAll(".title-pins circle"),el=>[el.getAttribute("cx"),el.getAttribute("cy")]));
  const a="63c630be", b="df25af9b", c="4453098d";
  const single="scene=jobs&jview=titles&skin=alabaster&fam=J08&titleId="+a+"&titlePay=median";
  const pair=single+"&titleRef="+a+","+b, joint=pair+"&tj="+a+"&tjGate=0,0&tjPay=12.5";
  async function checkArea(){
    await wait();
    const result=await page.evaluate(()=>{
      const sel=".tj-area,.tj-grid,.tj-stats,.tj-guide,.tj-plot,.inspector,.tj-result,.tj-qhead,.tj-read,.tj-cols,.tj-breakdown";
      const overflow=Array.from(document.querySelectorAll(sel)).filter(el=>el.scrollHeight>el.clientHeight+2||el.scrollWidth>el.clientWidth+2)
        .map(el=>el.className);
      const size=s=>parseFloat(getComputedStyle(document.querySelector(s)).fontSize);
      const quotes=Array.from(document.querySelectorAll(".tj-area"),n=>n.clientHeight);
      return {width:innerWidth,height:innerHeight,skin:JV.state.skin,city:size(".tj-city"),grid:size(".tj-grid"),quotes,
        overflow,bottom:Math.ceil(document.querySelector(".tj-stats").getBoundingClientRect().bottom)};
    });
    assert(!result.overflow.length&&result.bottom<=result.height+1&&result.grid>=11&&result.city>=12 &&
      result.quotes.length>0 && result.quotes.every(h=>h>=100),JSON.stringify(result));
    layout.push(result);
  }
  try {
    await page.emulateMedia({reducedMotion:"reduce"});
    await page.setViewportSize({width:1440,height:900});
    await go(single);
    assert(await $(".scatter-dot").count()>0&&!await $(".tp-top").count(),"单选散点");
    const plot=await $(".plot svg").first().boundingBox();
    await page.mouse.move(plot.x+.36*plot.width,plot.y+.35*plot.height);
    await page.mouse.down();
    await page.mouse.move(plot.x+.6*plot.width,plot.y+.72*plot.height,{steps:9});
    await page.mouse.up();
    await $(".selection-pane").waitFor();
    assert(hash().includes("brushRect="),"框选范围");
    await txt("清除选区");
    await txt("对照职位");
    await page.getByLabel("对照职位编码").selectOption(b);
    const old=await pos();equal(old.length,4,"两码散点");
    await shot("scatter");
    await txt("联合");await jointReady();

    // Python 独立核查全码与全部行。这里直接从列存求各城计数，不复用界面汇总。
    const {largest,sample}=await page.evaluate(ids=>{
      const m=JOBVIS_EXPLORE,d=Studio.decode(),index=JOBVIS_TITLE_JOINT;
      const largest=[...JOBVIS_ENTERPRISE_TITLES.titles].sort((u,v)=>v.n-u.n).slice(0,2).map(t=>t.id);
      const sample={};
      for(const id of [...ids,...largest]){
        let row=0,shift=0;
        sample[id]=[];
        for(const byte of Uint8Array.from(atob(index.rows[id]),c=>c.charCodeAt(0))){
          row+=(byte&127)<<shift;
          if(byte>=128){shift+=7;continue}
          shift=0;
          const [lo]=index.ends[d.pay[row]*m.ratios.length+d.range[row]];
          sample[id].push([m.cities[d.c[row]],d.e[row],d.x[row],m.midpoints[d.pay[row]],lo,d.firm[row]]);
        }
      }
      return {largest,sample};
    },[a,b,c]);
    async function check(ids=[a,b],e=0,x=0,v=12.5){
      const actual=await page.evaluate(()=>({
        table:Array.from(document.querySelectorAll(".tj-city[data-city]"),el=>[el.dataset.city,
          ...Array.from(el.querySelectorAll(".tj-cols"),s=>Array.from(s.children,d=>d.textContent))]),
        place:JV.state.tjCity,firms:Array.from(document.querySelectorAll(".tj-result:nth-last-child(2) b"),el=>el.textContent)
      }));
      equal(actual.table.length,15,"城市与合计");
      for(const [place,...values] of actual.table)ids.forEach((id,i)=>{
        const all=sample[id].filter(r=>!place||r[0]===place);
        const rows=all.filter(r=>(e<0||r[1]===e)&&(x<0||r[2]===x));
        const passed=rows.filter(r=>r[3]>=v),floor=rows.filter(r=>r[4]>=v);
        const n=all.length,j=rows.length,key=[id,place,e,x,v].join();
        equal(values[i],[n||"—",n?j:"—",j?passed.length:"—",j?floor.length:"—"].map(String),key);
        if(place===actual.place)equal(actual.firms[i],j?new Set(passed.map(r=>r[5])).size+" 家":"—","企业去重 "+key);
        done.add(key);
      });
    }
    await check([a,b],-1,-1);await shot("entry");
    await $('.tj-cell[data-gate="0,0"]').hover();
    assert(await $(".tj-faint").count()>0&&!hash().includes("tjGate="),"悬停不改变分母");
    await gate("0,0");await check();await shot("all");
    equal(await $(".tj-panel").last().locator("[data-order]").count(),3,"乙全段");
    await $(".tj-panel").first().locator(".tj-find").last().click();
    equal(await $("g.pinned").getAttribute("color"),"var(--a)","定位下限达标");
    await back();await click('[aria-label="A 下一组"]');
    await page.reload();await jointReady();
    assert((await $(".tj-pages").innerText()).includes("97–192"),"分页刷新");
    await city("K115");await check();
    equal(await $("[data-order]").count(),92,"甲当地交集");
    assert((await $(".tj-none").innerText()).includes("无双不限记录"),"有记录无交集");
    equal(await $(".tj-result .b").allTextContents(),["5 / 0","—","—","—"],"空分母");
    const q=$('[data-order="31"] circle');
    await q.hover();
    const tip=await $("#tooltip").innerText();
    assert(tip.includes("22 条")&&tip.includes("10–15"),"同区间频数");
    await q.click();const saved=hash();
    assert(saved.includes("tjPick="),"锁定");
    await shot("interval");await price(12.51);await check([a,b],0,0,12.51);
    equal(await $('.pinned[data-order="31"]').count(),1,"改变目标仍锁定");
    await back();equal(hash(),saved,"后退");
    await click('[aria-label="探索书签"]');await txt("收藏当前视图");await page.keyboard.press("Escape");
    await txt("重置条件");await check([a,b],-1,-1);
    await click('[aria-label="探索书签"]');await click("#sheet .item");equal(hash(),saved,"收藏");
    await page.reload();await jointReady();equal(await $("g.pinned").count(),1,"刷新恢复");
    await $(".tj-area").press("ArrowRight");await $(".tj-area").press("Enter");
    equal(await $('g.pinned').getAttribute("data-order"),"32","键盘逐条锁定");
    await back();equal(hash(),saved,"恢复鼠标锁定");
    await txt("经验");equal(await pos(),old,"散点还原");await txt("学历");
    await click(".tp-levels .tabs button:last-child");equal(hash(),saved,"边际返回");
    await page.getByLabel("对照职位编码").selectOption(c);
    assert(!hash().includes("tjPick=")&&!hash().includes("tjPage=")&&hash().includes("tjCity=K115"),"换码只保留条件");
    await page.getByLabel("对照职位编码").selectOption(b);
    await city("V449");await check();await shot("empty");
    await click(".tj-else button");await check();
    assert(hash().includes("tjCity=R892")&&(await $(".tj-panel").last().innerText()).includes("无达标"),"非空零达标");
    await shot("zero");await city("S542");
    assert((await $(".tj-panel").first().innerText()).includes("未见该编码"),"该城未见");
    await city("");await price(65);await check([a,b],0,0,65);
    await $(".tj-guide input[type=range]").press("ArrowRight");
    equal(await $(".tj-number").inputValue(),"65.01","滑块更新");
    await $(".tj-number").fill("12.5");await txt("应用");
    await gate("6,6");equal(await $(".tj-none").count(),2,"两侧同时无分母");
    await gate("6,6");await check([a,b],-1,-1);
    await txt("用 A 中位数 12.5");await gate("0,-");await check([a,b],0,-1);
    await gate("-,0");await check([a,b],-1,0);await gate("4,4");await check([a,b],4,4);
    await page.getByLabel("对照职位编码").selectOption(c);await check([a,c],4,4);await shot("other");
    await click(".tj-market");await txt("进入市场探索");
    assert(await page.evaluate(()=>JV.state.fam==="J08"&&JV.state.fam2==="J44"&&JV.state.solo==="0"),"跨主族");
    await back();await check([a,c],4,4);
    await page.getByLabel("对照职位编码").selectOption(b);await txt("双不限");await city("K115");
    await click(".tj-market");await txt("进入市场探索");
    assert(await page.evaluate(()=>JV.state.filter===JOBVIS_EXPLORE.cities.indexOf("K115")+",-1,0,0,-1,0"
      && JV.state.cut==="12.5"&&JV.state.solo==="1"&&JV.state.order==="reach"),"市场转场");
    await shot("market");await page.reload();await wait();
    await $(".cut-slider input").press("ArrowRight");await click(".tj-return");await jointReady();await check();
    assert(hash().includes("tjCity=K115")&&await $(".tj-number").inputValue()==="12.5","市场调整隔离");
    await txt("返回散点");await txt("结束对照");
    assert(!await $(".tp-top").count()&&!hash().includes("tjGate="),"退出对照");
    await go(pair);await click("[aria-label=放大]");await wait();const zoom=await pos();
    assert(JSON.stringify(zoom)!==JSON.stringify(old),"放大操作");
    await txt("联合");await txt("返回散点");equal(await pos(),zoom,"保留缩放");
    await go(pair+"&tj="+a+"&tjCity=BAD&tjGate=9,9&tjPay=-100");await check([a,b],-1,-1);
    await go(saved.replace(/tjPick=[a-f0-9]+/,"tjPick="+"0".repeat(24)));
    equal(await $("g.pinned").count(),0,"拒绝旧版锁定");
    await go(saved.replace(/tjPick=[^&]+/,"tjPick=31"));
    equal(await $("g.pinned").count(),0,"拒绝无版本行号");
    await go(joint);
    for(const [width,height] of [[1280,720],[1366,768],[1440,900],[1920,1080]]){
      await page.setViewportSize({width,height});await wait();
      for(const skin of ["alabaster","obsidian"]){
        if(await page.evaluate(()=>JV.state.skin)!==skin)await click('[aria-label="切换明暗主题"]');
        await checkArea();await shot(width+"-"+skin+"-all");
        await city("K115");await $(".tj-find").nth(1).click();await checkArea();await shot(width+"-"+skin+"-local");
        await city("");
      }
    }
    await page.setViewportSize({width:1440,height:900});await wait();
    await go("scene=jobs&jview=titles&fam=J04&titleId=1b22c298&titleRef=1b22c298,"+b);
    await txt("联合");await jointReady();await page.reload();await jointReady();
    equal(await $(".tj-number").inputValue(),"11.125","保留 A 中位数精度");
    await click(".tj-market");await txt("进入市场探索");
    equal(await page.evaluate(()=>JV.state.cut),"11.125","传递精确标线");
    equal(await $(".cut-slider input").inputValue(),"11.125","市场标线与读数一致");
    for(const ids of [[a,b],[c,b],largest]){
      const id=ids[0],fam=id===a?"J08":id===c?"J44":"J01";
      await go("scene=jobs&jview=titles&fam="+fam+"&titleId="+id+"&titleRef="+ids.join()+"&tj="+id+"&tjPay=12.5");
      for(const [e,x,v] of [[-1,-1,12.5],[0,0,12.5],[0,0,12.51],[0,0,65],[0,-1,12.5],[-1,0,12.5],[4,4,12.5]]){
        if(v!==+(await $(".tj-number").inputValue()))await price(v);
        const key=[e,x].map(n=>n<0?"-":n).join();
        if(key!=="-,-"&&!await $('.tj-cell[data-gate="'+key+'"][aria-pressed=true]').count())await gate(key);
        await check(ids,e,x,v);
      }
    }
    equal(done.size,525,"全部条件组合");
    await go("scene=jobs&jview=titles&fam=J44&titleId="+c+"&titleRef="+c+","+b);
    await txt("核对首个编码");assert(hash().includes("test=3"),"进入 S2");
    await txt("查看全段已归族画像");assert(hash().includes("titleId="+c),"S2 返回");
    await go("scene=city&cityView=core&city=Y633&city2=S542&fam=J31");await txt("分段学历");
    assert((await $(".sd-body").innerText()).includes("共同有效段为 S1"),"城市分段学历");
    await page.keyboard.press("Escape");await back();
    // 新文档重新校验，替换同长度列后不得读出任何联合格。
    await go(pair);await page.reload();await wait();
    await page.evaluate(()=>{
      const m=JOBVIS_EXPLORE, s=atob(m.c);
      m.c=btoa(String.fromCharCode((s.charCodeAt(0)+1)%m.cities.length)+s.slice(1));
    });
    await txt("联合");await $(".tj-error").waitFor();
    assert((await $(".tj-error").innerText()).includes("版本不一致")&&!await $(".tj-grid").count(),"拒绝混装");
    await txt("经验");assert(await $(".scatter-dot").count()>0,"保留散点");
    await page.reload();await wait();
    equal(errors,[],"页面错误");
    return {conditions:done.size,layout,errors};
  } finally {
    page.off("pageerror",onError);
  }
}
