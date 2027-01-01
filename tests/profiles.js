// 面向源码与离线单文件，独立运行，不依赖原型目录。
async page => {
  const base=page.url().split("#")[0],errors=[];
  const error=e=>errors.push(e.message);
  page.on("pageerror",error);
  const $=s=>page.locator(s);
  const expect=(ok,msg)=>{if(!ok)throw Error(msg+" "+errors.join(" | "));};
  const frame=()=>page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  const go=async hash=>{
    await page.goto(base+"#"+hash);
    await $("body[data-ready] .canvas h1").waitFor();
    await frame();
  };
  const click=async name=>{await page.getByRole("button",{name,exact:true}).first().click();await frame();};
  const select=async(name,value)=>{await $('select[aria-label="'+name+'"]').selectOption(value);await frame();};
  const state=async obj=>expect(await page.evaluate(v=>Object.entries(v).every(([k,x])=>Studio.s[k]===x),obj),JSON.stringify(obj));
  const inspect=async text=>expect((await $(".inspector").innerText()).includes(text),"侧栏缺少 "+text);
  const total=async n=>expect(await $("[data-total]").getAttribute("data-total")===String(n),"晶格记录 "+n);
  const edges=()=>$(".near-edge").evaluateAll(a=>a.map(el=>el.getAttribute("aria-label")).sort().join());
  const common=()=>$("[data-common]").evaluateAll(a=>a.map(el=>el.dataset.common).sort().join());
  const positions=()=>$("[data-id] text").evaluateAll(a=>JSON.stringify(a.map(el=>{
    const m=el.parentNode.transform.baseVal.consolidate().matrix;
    return [el.textContent,m.a,m.b,m.e,m.f];
  })));
  const blocks=()=>$("[data-block]").evaluateAll(a=>a.map(t=>t.dataset.block+":"+t.querySelector("rect")?.getAttribute("fill")).sort().join());
  const routes=["scene=crystal&crystalLevel=one","scene=pay&payView=profile&profileMode=pair","scene=jobs&ringK=50&ringPanel=compare&ringPart=ind",
    "scene=city&cityView=blocks","scene=check&test=4&ind=EALDJm&ind2=PCcrub&fam=J10"];
  try{
    await page.setViewportSize({width:1366,height:768});
    await page.emulateMedia({reducedMotion:"reduce"});
    await go("scene=lens");
    await select("月薪分组","c");await state({scene:"lens",group:"c"});
    await select("月薪分组","i");await state({scene:"lens",group:"i"});
    await go("scene=crystal&skin=alabaster");
    expect(await $("[data-crystal]").count()===57,"六组与全部职位族");
    const pick=$('[data-crystal="J38"]');
    await pick.click();await state({fam:"J38",crystalLevel:"all"});
    await total(3344);
    const hub=$('[data-kind="type"]').first();
    await hub.click();await state({crystalLevel:"all",fam:"J38"});
    expect(await hub.getAttribute("aria-pressed")==="true","选中类别，保留主族");
    await hub.dblclick();await state({crystalLevel:"group"});
    await click("返回上层");
    await pick.dblclick();await state({fam:"J38",crystalLevel:"one"});
    await total(3344);
    await select("晶格薪档","9");await total(915);
    await select("晶格经验","0");await total(412);
    await $('[data-strip="0:4"]').click();await total(32);
    await click("查看薪酬剖面");
    await state({fam:"J38",cell:"4,0",band:"9",profileMode:"track"});
    await inspect("32 / 915 条");
    await click("回到晶格");await total(32);
    await click("清空条件");await total(3344);
    await click("返回上层");await state({crystalLevel:"group"});
    await go("scene=crystal&crystalLevel=one&fam=J15&qualification=4&cell=4,3");
    await $('[data-salary="8"]').click();await total(821);
    await click("查看薪酬剖面");await inspect("晶格本档符合 821 条");
    await click("回到晶格");await state({qualification:"4",experience:"",band:"8"});
    await go("scene=crystal&fam=J15&skin=alabaster");
    const multi={qualification:"4,5",experience:"3,4",crystalBands:"8,9",band:"9"};
    for(const q of ['[data-salary="8"]','[data-salary="9"]','[data-rail="0:4"]','[data-rail="0:5"]','[data-rail="1:3"]','[data-rail="1:4"]'])await $(q).click();
    await state(multi);
    const checkFilters=async(face="",ids=[])=>{
      const expected=await page.evaluate(({face,ids})=>{
        const d=Studio.decode(),M=Studio.monthly,field=face==="city"?d.c:d.i,codes=face==="city"?Studio.E.cities:Studio.E.industries;
        return M.row("J15").rows.filter(j=>[4,5].includes(d.e[j])&&[3,4].includes(d.x[j])&&
          [8,9].includes(M.get().lookup[d.pay[j]])&&(!face||ids.includes(codes[field[j]]))).length;
      },{face,ids});
      expect(expected>0,"多项交集应非空");await total(expected);
    };
    await checkFilters();
    await click("查看薪酬剖面");await state({cell:"5,4",band:"9"});
    await $('[data-salary="7"]').click();await click("回到晶格");await state({...multi,crystalLevel:"all"});await checkFilters();
    for(const [face,title] of [["industry","行业"],["city","城市"]]){
      if(face==="city")await click(title);
      const ids=await $('select[aria-label="晶格'+title+'"] option').evaluateAll(opts=>opts.slice(1,3).map(el=>el.value));
      for(const id of ids)await select("晶格"+title,id);
      await page.reload();await $("[data-total]").waitFor();
      await state({...multi,face,faceKey:ids.join(",")});await checkFilters(face,ids);
    }
    await $('[data-remove="0:4"]').click();await state({qualification:"5"});
    await $(".education .rail-title").click();await state({qualification:"",experience:"3,4"});
    await $('[data-salary="9"]').click();await state({crystalBands:"",band:"8"});
    await click("清空条件");await state({experience:"",band:"",faceKey:""});
    await go("scene=pay&payView=profile&fam=J15&cell=4,3&band=8");
    expect(await $(".salary-bands button").count()===10&&await $(".split-scale button").count()===14,"薪档、学历和经验图例");
    await page.emulateMedia({reducedMotion:"no-preference"});
    const checkMotion=async()=>{
      expect(await page.evaluate(()=>document.getAnimations().some(a=>a.effect.target?.dataset.flow==="mid-8"&&a.effect.getKeyframes().some(k=>k.d))),"中缝按薪档变形");
      await page.evaluate(()=>Promise.all(document.getAnimations().map(a=>a.finished.catch(()=>{}))));
    };
    await $('[data-link="4,3"]').click();await state({profileMode:"split"});
    const trace=async base=>{
      const mid=$('[data-flow="mid-8"]');
      expect(await mid.getAttribute("fill")==="var(--lilac)"&&
        await $("[data-profile-share]").getAttribute("data-profile-share")===base,"紫带保持同一批记录 · "+base);
    };
    await trace("本档");
    await $('[data-link="4,3"]').dblclick();await checkMotion();
    await state({profileMode:"track"});
    await trace("全族");
    await $("[data-advance]").click();await state({profileMode:"track"});
    await $("[data-advance]").dblclick();await state({profileMode:"extract"});await checkMotion();
    await trace("组合");
    await page.emulateMedia({reducedMotion:"reduce"});
    expect((await $(".foot").innerText()).includes("占全族 3.3%，占组合 19.6%"),"抽出组合的双分母");
    await click("交换左右");await state({profileFlip:"1",cell:"4,3",fam:"J15"});
    await click("同档对照");await click("返回单族");await state({profileMode:"extract"});
    await page.reload();await $("[data-extract]").first().waitFor();await state({profileMode:"extract",profileFlip:"1"});
    await page.keyboard.press("Escape");await state({profileMode:"track"});
    await click("上一步");await state({profileMode:"split"});
    await $('[data-salary="5"]').click();await inspect("140 / 515 条");
    await $('[data-salary="8"]').click();
    await inspect("221 / 1,194 条");
    expect(await $("[data-combo]").count()===49,"完整门槛组合");
    await $('[data-combo="0,0"]').click();await state({cell:"4,3",profileMode:"split"});
    await $('[data-combo="0,0"]').dblclick();await state({cell:"0,0",profileMode:"track"});
    const small=$(".profile-bars button").nth(6);
    await small.click();await state({band:"8"});await small.dblclick();await state({band:"6"});
    await $('[data-combo="4,3"]').press("Enter");await state({cell:"4,3"});
    await go("scene=pay&payView=profile&fam=J23&cell=6,4&profileMode=extract");
    expect(await $('[data-empty="J23"]').count()===1&&!await $("[data-extract]").count(),"空组合斜纹且无连带");
    // 答卷中的三步示例。中缝两侧都应有邻族，变换分母后仍能核对同一批记录。
    await click("探索书签");
    await $(".examples summary").click();
    await page.getByText("同一批记录在薪档、全族和资历组合中各占多少",{exact:true}).click();
    await frame();
    await state({fam:"J26",fam2:"J31",cell:"3,3",band:"7",profileMode:"split",profileFlip:"0"});
    await inspect("47 / 442 条");
    const sample=async(label,share)=>{
      const mark=$('[data-flow="mid-7"]');
      expect(await mark.getAttribute("fill")==="var(--lilac)"&&
        (await $("[data-profile-share]").textContent()).includes("47 条 · 占"+label+" "+share),"中缝分母 · "+label);
      const p=await $("[data-stage]").boundingBox(),bar=await mark.boundingBox();
      expect(bar.x>p.x+p.width*.2&&bar.x+bar.width<p.x+p.width*.8,"示例保留两侧邻族");
    };
    await sample("本档","10.6%");
    await $('[data-combo="3,3"]').dblclick();await state({profileMode:"track"});await sample("全族","0.9%");
    await $("[data-advance]").dblclick();await state({profileMode:"extract"});await sample("组合","4.9%");
    await go("scene=pay&payView=profile&fam=J26&fam2=J36&cell=3,3&band=7&profileMode=pair");
    const joint=$('[data-joint-band="1"]');
    await joint.click();await state({band:"7"});await joint.dblclick();await state({band:"1"});
    await $('[data-salary="7"]').click();
    await inspect("−5.4 个百分点");await click("门槛矩阵");
    await state({payView:"grid",heat:"gap",payDetail:"joint",cell:"3,3",band:"7"});
    await inspect("−5.4 个百分点");
    await $('[data-joint-band="1"]').click();await inspect("+13.1 个百分点");
    await click("打开薪酬剖面");await state({band:"1",fam:"J26",fam2:"J36",profileMode:"pair"});
    await inspect("+13.1 个百分点");

    await go("scene=jobs&jview=ring&fam=J44&fam2=J38&ringK=8&w=2,1,1,1,0");
    const initial=await edges(),coords=await positions();
    expect(await $(".ring-tower [data-dist] rect").count()===51*14,"每族两侧各七档");
    expect(await $(".ring-tower").evaluateAll(towers=>towers.every(tower=>{
      const mat=tower.transform.baseVal.consolidate().matrix;
      const {width,height}=tower.ownerSVGElement.viewBox.baseVal;
      const dx=mat.e-width/2,dy=mat.f-height/2;
      // 局部负 y 为由圆心朝外的方向，局部横轴应与半径垂直。
      if(Math.abs(mat.a*dx+mat.b*dy)>1e-4 || -mat.c*dx-mat.d*dy<=0) return false;
      const row=Studio.monthly.row(tower.parentNode.dataset.id);
      return ["edu","exp"].every(k=>{
        const bars=Array.from(tower.querySelectorAll('[data-dist="'+k+'"] rect'));
        const length=bars.reduce((total,r)=>total+Number(r.getAttribute("width")),0);
        return bars.length===7&&length>0&&bars.every((r,i)=>{
          const x=Number(r.getAttribute("x")),w=Number(r.getAttribute("width"));
          return Math.abs(k==="edu"?x+w:x)<1e-5 &&
            Math.abs(w/length-row.counts[k][i]/row.n)<1e-5 &&
            (!i||Number(r.getAttribute("y"))<Number(bars[i-1].getAttribute("y")));
        });
      });
    })),"中线指向圆心，面向圆外时左学历、右经验，门槛从内向外升高");
    expect(await $("[data-chord]").evaluateAll(t=>{
      const rows=t.map(r=>[+r.dataset.distance,+r.getAttribute("stroke-width")]).sort((a,b)=>a[0]-b[0]);
      return rows.length>1&&rows.every((v,i)=>!i||v[1]>=rows[i-1][1]);
    }),"弦宽随差异单调增加");
    expect(coords.length>100,"职位编号");
    await select("近邻按什么排","sal");
    const salary=await edges();
    expect(await common()==="J03,J05,J08,J21,J37","共同近邻");
    await click("综合参照");expect(await edges()===salary,"参照不改变近邻");
    await click("放大");
    const zoom=await $(".zoom-level").innerText();
    await click("两族分布");await select("两族看哪项分布","edu");await click("只看差额");
    await state({ringDim:"sal",ringK:"8",ringPart:"edu",w:"2,1,1,1,0"});
    await inspect("33.8");await inspect("18.9");
    expect(zoom!=="100%"&&await $(".zoom-level").innerText()===zoom&&await edges()===salary,"侧栏不动主图");
    await select("近邻按什么排","edu");expect(!await common(),"无共同近邻");
    await select("近邻按什么排","all");
    expect(await edges()===initial&&await positions()===coords,"综合近邻及编号位置还原");
    await select("近邻数","1");expect(await $(".neighbor-pick").count()===1,"最少近邻");
    await select("近邻数","50");expect(await $("[data-common]").count()===49&&await $(".pair-edge").count()===1,"最大近邻去重");

    await page.emulateMedia({reducedMotion:"no-preference"});
    await go("scene=city&cityView=blocks&city=Y633&city2=S542");
    expect(await $('.block-pair.same').count()===2,"同段配对");
    await inspect("34.5%");await inspect("11.0%");
    const before=await blocks(),first=$('[data-block="1-2"]'),pos=await first.getAttribute("transform");
    await click("按查询段");
    expect(await page.evaluate(()=>document.getAnimations().some(t=>t.effect.target?.hasAttribute("data-block"))),"重排动画");
    expect(await blocks()===before&&await first.getAttribute("transform")!==pos,"重排保持全部块对的颜色");
    await click("城市相似度");await state({city:"Y633",city2:"S542",cityView:"core"});
    await click("分段学历");
    const degrees = () => $(".sd-body").innerText();
    const labels = ["J31", "111 / 428", "25.93%", "20 / 212", "9.43%", "31 / 217",
      "14.29%", "91 / 216", "疑似漏采 · 预期 115.9", "共同有效段为 S1，"];
    const displayed = await degrees();
    expect(labels.every(label => displayed.includes(label)), "共同有效段的学历反转");
    await select("核对职位族","J44");
    expect((await degrees()).includes("J44") && !(await degrees()).includes("111 / 428"),"切换职位族");
    await page.keyboard.press("Escape");
    await go("scene=city&cityView=core&city=F047&city2=B170");
    await click("分段学历");
    expect((await degrees()).includes("未采集") && (await degrees()).includes("采集组不同") &&
      await $(".sd-summary").count()===1, "跨组不显示共同有效对照");
    await page.keyboard.press("Escape");
    await page.emulateMedia({reducedMotion:"reduce"});
    await go(routes[4]);await click("扣除 J10");
    await inspect("余 9.6%");await inspect("82.5%");await inspect("46 次");
    await $(".share-breakdown summary").click();
    const sum=()=>$("[data-contribution]").evaluateAll(list=>list.reduce((x,node)=>x+Number(node.dataset.contribution),0));
    expect(Math.abs(await sum()-.7286)<.0001,"逐块贡献");
    await click("按城市");expect(Math.abs(await sum()-.7286)<.0001,"重排后贡献");
    await click("恢复 J10");await state({omitCommon:""});
    await page.setViewportSize({width:390,height:844});
    for(const route of [...routes,"scene=crystal&qualification=4,5&crystalBands=8,9","scene=lens","scene=pay&payView=profile","scene=pay&payView=profile&profileMode=extract"]){
      await go(route);
      expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&
        !/NaN|Infinity/.test(document.querySelector(".canvas").innerHTML+document.querySelector(".inspector").innerHTML)),route);
    }
    expect(!errors.length,"脚本异常");
    return "晶格、薪档、弦环、查询段、行业扣除与窄屏通过";
  }finally{
    page.off("pageerror",error);
    await page.setViewportSize({width:1440,height:900});
    await page.emulateMedia({reducedMotion:"no-preference"});
  }
}
