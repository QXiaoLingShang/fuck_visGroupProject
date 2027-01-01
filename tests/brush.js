// 从点的位置确定拖框，不依赖分辨率改变前的像素。独立核对集合、行数和两侧中位数。
async page => {
  const base=page.url().split("#")[0], checks=[], errors=[];
  const error=e=>errors.push(e.message);
  page.on("pageerror",error);
  const assert=(ok,msg)=>{if(!ok) throw Error(msg+" "+errors.join(" | "))};
  const wait=()=>page.evaluate(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))});
  const go=async hash=>{await page.goto(base+"#"+hash);await wait()};
  const click=name=>page.getByRole("button",{name,exact:true}).click();
  const shot=name=>page.screenshot({path:"output/playwright/brush-"+name+".png"});
  const marks=()=>page.locator(".scatter-dot").evaluateAll(nodes=>nodes.map(n=>{
    const d=n.__data__,p=n.getScreenCTM();
    const {x,y}=new DOMPoint(n.cx.baseVal.value,n.cy.baseVal.value).matrixTransform(p);
    return {id:d.id||d.city,x,y,n:d.n,bachelor:d.bachelor,gmean:d.gmean,median:d.median,premium:d.premium};
  }));
  const sum=rows=>rows.reduce((n,d)=>n+d.n,0);
  const median=(rows,k)=>{
    const a=rows.map(d=>d[k]).sort((x,y)=>x-y),i=a.length>>1;
    if(!a.length)return "—";
    const value=a.length%2?a[i]:(a[i-1]+a[i])/2;
    return k==="bachelor"?(value*100).toFixed(1)+"%":k==="premium"?(value*100).toFixed(2)+"%":value.toFixed(2);
  };
  let rows;
  async function verify(label,ids,preview=""){
    const state=await page.evaluate(()=>{
      const s=JV.state, list=sel=>Array.from(document.querySelectorAll(sel));
      return {ids:s.selection.split(",").filter(Boolean),chars:s.selection.length,box:!!s.brushRect,
        selected:list(".selected-marks circle").map(n=>n.__data__.id||n.__data__.city),
        table:list(".selection-list button").map(n=>n.firstChild.textContent),
        values:list(".selection-pane .kv b").map(n=>n.textContent),heading:document.querySelector(".selection-pane h2")?.textContent,
        key:s.scene==="jobs"?s.titlePay:s.scene==="industry"?"premium":s.cityPay};
    });
    const wanted=new Set(ids), chosen=rows.filter(d=>wanted.has(d.id)), other=rows.filter(d=>!wanted.has(d.id));
    for(const list of [state.ids,state.table])assert(new Set(list).size===ids.length && list.length===ids.length &&
      list.every(id=>wanted.has(id)),label+" 对象不符 "+list.length+" / "+ids.length);
    const visible=await marks();
    assert(state.selected.length===visible.filter(d=>wanted.has(d.id)).length && state.selected.every(id=>wanted.has(id)),label+" 高亮");
    const total=sum(chosen), expected=[total.toLocaleString("en-US")+" 条",
      ...[state.key,"bachelor"].map(k=>median(chosen,k)+" / "+median(other,k))];
    if(ids.length){
      assert(state.heading?.startsWith("选中 "+ids.length+" "),label+" 侧栏");
      assert(state.values.join()===expected.join(),label+" 统计 "+state.values+" / "+expected);
    }else assert(!state.heading&&!state.box,label+" 未清空");
    if(preview)assert(preview.startsWith(ids.length+" ")&&preview.endsWith(total.toLocaleString("en-US")+" 条记录"),label+" 预览 "+preview);
    checks.push({label,preview,count:ids.length,chars:state.chars,box:state.box,total,values:state.values});
    return state;
  }
  // 在原两次框选的数据边界附近找相邻点之间的空隙。其余数量使用全高矩形。
  async function drag(count,key="",label=String(count)){
    const dots=await marks(), plot=await page.locator(".plot").boundingBox();
    const title=await page.evaluate(()=>JV.state.scene==="jobs");
    const x0=Math.round(plot.x)+(title?50:74), y0=Math.round(plot.y)+(title?48:66);
    const right=Math.floor(plot.x+plot.width)-(title?20:28), bottom=Math.ceil(plot.y+plot.height)-(title?57:58);
    let start,end,inside;
    const old=count===118?[6.146445,9.176701,.404013,.834605]:count===751?[2.256668,43.368938,.034934,.920724]:null;
    const bounds=old?[plot.x+50+Math.log10(old[0])*(plot.width-70)/2,plot.y+48+(1-old[3])*(plot.height-105),
      plot.x+50+Math.log10(old[1])*(plot.width-70)/2,plot.y+48+(1-old[2])*(plot.height-105)]:[x0-2,y0-2,right+2,bottom+2];
    const [x,y,r,b]=old?bounds:bounds.map(Math.round);
    const offsets=Array.from({length:31},(_,i)=>i%2?(i+1)/2:-i/2);
    const heights=old?offsets:[0,...new Set(dots.map(d=>Math.floor(d.y-y)+1).sort((a,b)=>a-b))];
    outer:for(const dy of heights)for(const dx of old?offsets:[0]){
      const left=Math.max(x0-2,x+dx), top=Math.max(y0-2,y+dy);
      const sorted=dots.filter(d=>d.x>=left&&d.y>=top&&d.y<=b).sort((a,b)=>a.x-b.x);
      if(sorted.length<count)continue;
      const lo=count?sorted[count-1].x:left+7;
      const hi=count<sorted.length?Math.ceil(sorted[count].x)-1:right+2;
      const original=old && lo<=r && (count===sorted.length || sorted[count].x>r);
      if(!original && Math.ceil(lo)>hi)continue;
      const edge=original?r:Math.min(hi,Math.max(Math.ceil(lo),r));
      start=[left,top];end=[edge,b];inside=sorted.slice(0,count).map(d=>d.id);break outer;
    }
    assert(inside,label+" 无法定位拖框");
    const prev=await page.evaluate(()=>JV.state.selection.split(",").filter(Boolean));
    const ids=key==="Alt"?prev.filter(id=>!inside.includes(id)):key==="Control"?[...new Set([...prev,...inside])]:inside;
    if(key)await page.keyboard.down(key);
    await page.mouse.move(...start);await page.mouse.down();await page.mouse.move(...end,{steps:7});
    const preview=await page.locator(".plot .read-chip text").last().textContent({timeout:1800});
    const capture=checks.length<2;
    if(capture)await shot(label+"-preview");
    await page.mouse.up();if(key)await page.keyboard.up(key);
    await page.mouse.move(2,2);await wait();
    await verify(label,ids,preview);
    if(capture || count===978)await shot(label+"-result");
    return ids;
  }
  try{
    await page.setViewportSize({width:1366,height:768});await page.emulateMedia({reducedMotion:"reduce"});
    const route="scene=jobs&jview=titles";
    await go(route);rows=await marks();assert(rows.length===978,"高频职位全集");
    const small=await drag(118), large=await drag(751);
    const wideBox=await page.evaluate(()=>JV.state.brushRect);
    await click("撤销上一步");await wait();await verify("撤销",small);
    await page.goForward();await wait();await verify("前进",large);
    await page.goBack();await wait();await verify("后退",small);
    await drag(7);await drag(388);await drag(389);await drag(390);
    await drag(970);const all=await drag(978);
    await page.reload();await wait();await verify("全选刷新",all);
    await click("探索书签");await click("收藏当前视图");
    assert((await page.locator("dialog .item").first().innerText()).includes("选中 978 个职位"),"书签名称");
    await click("关闭");await page.keyboard.press("Escape");await verify("Esc",[]);
    await click("探索书签");await page.locator("dialog .item").first().click();await wait();await verify("全选书签",all);
    await drag(118,"Alt","剔除");await drag(118,"Control","追加");await verify("恢复全集",all);
    await drag(0);await drag(751);
    await click("放大");await wait();await verify("缩放后",large);
    const zoomed=await drag(130,"Shift","放大后重新框选");
    await page.getByLabel("职位薪资统计量").selectOption("median");await wait();
    const changed=await verify("中位数",zoomed);
    assert(!changed.box && changed.ids.length===130,"换统计量保留对象并清空矩形");
    await drag(350);await page.keyboard.press("Escape");
    await go(route+"&fam=J08&titleId=63c630be&titleRef=63c630be,df25af9b");
    await drag(751);await page.keyboard.press("Escape");await wait();
    await page.getByText("联合",{exact:true}).click();await page.locator(".tj-grid").waitFor();
    await click("返回散点");await wait();
    assert(await page.locator(".title-pins circle").count()===4,"恢复双码");await drag(978);
    for(const bad of ["bad",all[0]+","+all[0],all.join()+",x",all[0]+"&brushRect=0,0,x,1",small.join()+"&brushRect="+wideBox]){
      await go(route+"&selection="+bad);await verify("无效选区",[]);
      assert(await page.locator("#notice").isVisible()&&!page.url().includes("selection="),"无效选区提示与地址纠正");
    }
    for(const route of ["scene=industry&thin=1","scene=city&cityView=nation&smallCity=1"]){
      await go(route);rows=await marks();assert(rows.length>10,route);
      await drag(rows.length,"",route);await page.reload();await wait();await verify("刷新 "+route,rows.map(r=>r.id));
      await drag(5,"Alt","剔除 "+route);await drag(5,"Control","追加 "+route);
      await page.keyboard.press("Escape");await verify("清空 "+route,[]);
    }
    return {checks,errors};
  }finally{page.off("pageerror",error)}
}
