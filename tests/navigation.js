// 源码和离线页使用同一套点击路径。每一组都从工作台或五问目录进入。
async page => {
  const base=page.url().split("#")[0], checks=[], errors=[];
  const topics=[
    ["市场探索","月薪分布 职位晶格 报价拆解 新人机会"],
    ["职位关系","差异矩阵 近邻弦环 具体职位 企业共招 多族组合"],
    ["薪酬分析","薪酬剖面 门槛矩阵 条件溢价 计酬方式"],
    ["地域画像","城市相似度 职位偏好 全国分型 采集分段"],
    ["行业洞察","行业分型 报价与覆盖 条件筛查 编码复核 企业内外报价"],
    ["全景总览","联合分布 构成流向 采集条码"],
  ];
  const titles={"联合分布":"全景总览","门槛矩阵":"门槛差异","报价与覆盖":"报价与企业覆盖","口径对照":"报价口径对照"};
  const click=(name,scope)=>page.locator(scope).getByRole("button",{name,exact:true}).click();
  const wait=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))});
  await page.emulateMedia({reducedMotion:"reduce"});
  for(const [width,height] of [[1280,720],[1366,768],[1440,900],[1920,1080]]) {
    await page.setViewportSize({width,height});
    for(const skin of ["obsidian","alabaster"]){
      await page.goto(base+"#scene=lens&skin="+skin);
      await wait();
      let y;
      for(const [topic,list] of topics){
        if(topic==="全景总览"){
          await click("视图导航","#mast");await click(topic,"dialog");
        } else await click(topic,"#mast");
        let xs;
        async function check(name,active=name) {
          await page.mouse.move(1,1);
          await wait();
          const state=await page.evaluate(()=>{
            const q=s=>document.querySelector(s),all=s=>Array.from(document.querySelectorAll(s));
            const box=n=>{const {x,y,width,height}=n.getBoundingClientRect();return [x,y,width,height].map(Math.round)};
            const tabs=all(".tabline>.tabs button");
            const blocked=all("#mast button,.heading .field,.heading button,.tabline button").filter(n=>{
              const [x,y,w,h]=box(n);
              return w && h && !n.contains(document.elementFromPoint(x+w/2,y+h/2));
            }).map(n=>n.textContent);
            return {title:q("h1").firstChild.textContent,skin:JV.state.skin,hash:location.hash,
              names:tabs.map(n=>n.textContent).join(" "),current:tabs.filter(n=>n.ariaPressed==="true").map(n=>n.textContent),
              marked:tabs.filter(n=>n.ariaCurrent).map(n=>n.ariaCurrent),coords:tabs.map(box),
              blocked,frame:box(q(".plot")),plot:!!q(".plot svg"),
              overflow:document.documentElement.scrollWidth>innerWidth+1 || q(".canvas").scrollWidth>q(".canvas").clientWidth+1,
              duplicates:all(".inspector button,.foot button,.heading button").filter(n=>tabs.some(t=>t.textContent===n.textContent.trim())).map(n=>n.textContent)};
          });
          const id=[width,skin,topic,name].join("-");
          const x=state.coords.map(r=>r[0]).join();
          xs??=x;y??=state.coords[0][1];
          if(state.names!==list || state.current.join()!==active || state.marked.join()!==(name===active?"page":"location") ||
             state.title!==(titles[name]||name) || state.skin!==skin || !state.plot || state.overflow ||
             state.duplicates.length || state.blocked.length || x!==xs || state.coords.some(r=>r[1]!==y)) errors.push(id);
          checks.push({topic,name,width,height,...state});
          if(width===1440 || errors.includes(id)) await page.screenshot({path:"output/playwright/"+id+".png"});
        }
        for(const name of list.split(" ")){
          await click(name,".tabline");await check(name);
          if(name==="行业分型"){
            await click("需求重叠",".heading");await check("需求重叠",name);
            await click(name,".tabline");
          }
          if(name==="条件筛查"){
            await click("口径对照",".heading");await check("口径对照",name);
            await click(name,".tabline");
          }
        }
      }
    }
  }
  return {checks,errors};
}
