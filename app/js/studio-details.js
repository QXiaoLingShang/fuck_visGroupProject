/* 共招组合与城市职位偏好共用的图形和布局。 */
(function () {
  "use strict";
  const {h,btn,txt,soft}=Studio;
  const rect=(g,x,y,w,H,c,r=0)=>g.append("rect").attr("x",x).attr("y",y)
    .attr("width",w).attr("height",H).attr("rx",r).attr("fill",c);
  const dot=(g,x,y,r,c)=>g.append("circle").attr("cx",x).attr("cy",y).attr("r",r).attr("fill",c);
  const text=(g,x,y,t,color=soft,size=13,anchor="middle",weight=500)=>txt(g,x,y,t,color,anchor,size,weight);
  const row=(...children)=>h(".row",null,...children);
  const link=(t,fn)=>btn(t,fn,"link");
  const section=(...children)=>h(".detail-section",null,...children);
  const legend=(entries,controls)=>h(".chart-guide.details-key",null,h(".encoding",null,entries.map(([c,t])=>
    h(".key",null,c?h("i.key-mark",{style:"--swatch:"+c}):null,t))),controls);
  function dimensions(svg,width,height,minWidth=710,minHeight=460) {
    const w=Math.max(width,minWidth),H=Math.max(minHeight,height);
    svg.attr("viewBox",[0,0,w,H]).style("min-width",w+"px").style("min-height",H+"px");
    return {w,H,fs:Math.min(17,Math.max(12,w/67))};
  }
  Studio.detail={rect,dot,text,row,link,section,legend,dimensions};
})();

