const clamp=(v,min,max)=>Math.min(max,Math.max(min,v));
const midpoint=(a,b)=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2});
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const template=`<header><div><b id="inspectTitle">页面细看</b><small id="inspectName"></small></div><button data-act="close" aria-label="关闭预览">完成</button></header>
<div class="inspect-stage" tabindex="0" aria-label="页面预览，双指或双击放大，单指拖动"><div class="inspect-paper"><img class="overview" alt="" draggable="false"><img class="detail" alt="" draggable="false" hidden></div></div>
<div class="inspect-controls"><div class="inspect-paging"><button data-act="prev" aria-label="上一页">‹</button><span class="inspect-pos"></span><button data-act="next" aria-label="下一页">›</button></div><div class="inspect-scale"><button data-act="minus" aria-label="缩小">−</button><button data-act="reset" title="恢复整页" aria-label="恢复整页"></button><button data-act="plus" aria-label="放大">＋</button></div></div>`;
export function inspectPage(engine,pages,start,dimensions,cached){
 if(document.querySelector('#loupe[open]')||!pages[start])return;
 const dialog=document.createElement('dialog');dialog.id='loupe';dialog.setAttribute('aria-labelledby','inspectTitle');dialog.innerHTML=template;document.body.append(dialog);
 const $=s=>dialog.querySelector(s),stage=$('.inspect-stage'),paper=$('.inspect-paper'),overview=$('.overview'),detail=$('.detail');
 const act=k=>$('[data-act="'+k+'"]');let i=start,node,pw,ph,fit=1,zoom=1,x=0,y=0,vw=0,vh=0,version=0,seq=0,busy=false,timer,animTimer,closed=false,localBase,localTile;
 const points=new Map();let touch=null,lastTap=null,group=false;
 const center=()=>({x:vw/2,y:vh/2});
 function point(e){let r=stage.getBoundingClientRect();return {x:e.clientX-r.left,y:e.clientY-r.top}}
 function repaint(animate=false){
  const s=fit*zoom,W=pw*s,H=ph*s;
  x=W<=vw?(vw-W)/2:clamp(x,vw-W,0);y=H<=vh?(vh-H)/2:clamp(y,vh-H,0);
  clearTimeout(animTimer);
  if(animate){paper.classList.add('animate');animTimer=setTimeout(()=>paper.classList.remove('animate'),240);}
  else paper.classList.remove('animate');
  paper.style.width=W+'px';paper.style.height=H+'px';paper.style.transform='translate3d('+x+'px,'+y+'px,0)';
  act('reset').textContent=Math.round(zoom*100)+'%';act('minus').disabled=zoom<=1;act('plus').disabled=zoom>=8;
  seq++;clearTimeout(timer);timer=setTimeout(paintDetail,animate?240:105);
 }
 function scaleTo(z,from,to=from,animate=false){
  let next=clamp(z,1,8),k=next/zoom;
  x=to.x-(from.x-x)*k;y=to.y-(from.y-y)*k;zoom=next;repaint(animate);
 }
 function resize(reset=false,animate=false){
  if(!node)return;
  const old=fit*zoom,anchor=reset?null:{x:(vw/2-x)/old,y:(vh/2-y)/old};
  vw=stage.clientWidth;vh=stage.clientHeight;if(!vw||!vh)return;
  fit=Math.min(vw/pw,vh/ph);if(reset)zoom=1;
  x=vw/2-(anchor?.x??pw/2)*fit*zoom;y=vh/2-(anchor?.y??ph/2)*fit*zoom;repaint(animate);
 }
 async function paintDetail(){
  if(busy||closed||!vw||!vh)return;busy=true;
  const stamp=seq,gen=version,s=fit*zoom,W=pw*s,H=ph*s,pad=36;
  const l=Math.max(0,-x-pad),t=Math.max(0,-y-pad),r=Math.min(W,vw-x+pad),b=Math.min(H,vh-y+pad);
  const cw=r-l,ch=b-t,d=Math.min(devicePixelRatio||1,3,3000/Math.max(cw,ch),Math.sqrt(4100000/(cw*ch)));
  let url;try{
   const bytes=await engine.call('region',{node,region:{x:l/s,y:t/s,scale:s*d,width:Math.ceil(cw*d),height:Math.ceil(ch*d)}});
   if(closed||stamp!==seq||gen!==version)return;
   url=URL.createObjectURL(new Blob([bytes],{type:'image/png'}));const preload=new Image();preload.src=url;await preload.decode();if(closed||stamp!==seq||gen!==version)return;
   detail.style.left=l/W*100+'%';detail.style.top=t/H*100+'%';detail.style.width=(Math.ceil(cw*d)/d)/W*100+'%';detail.style.height=(Math.ceil(ch*d)/d)/H*100+'%';
   detail.src=url;detail.hidden=false;detail.dataset.render=String(stamp);if(localTile)URL.revokeObjectURL(localTile);localTile=url;url=null;
  }catch{}
  finally{if(url)URL.revokeObjectURL(url);busy=false;if(!closed&&seq!==stamp){clearTimeout(timer);timer=setTimeout(paintDetail,35);}}
 }
 function show(n){
  i=n;const gen=++version,c=pages[i];node=c.node;[pw,ph]=dimensions(node);points.clear();lastTap=null;touch=null;group=false;
  $('#inspectName').textContent=c.label;$('.inspect-pos').textContent=(i+1)+' / '+pages.length;act('prev').disabled=i===0;act('next').disabled=i===pages.length-1;
  overview.removeAttribute('src');detail.hidden=true;detail.removeAttribute('src');if(localBase)URL.revokeObjectURL(localBase);if(localTile)URL.revokeObjectURL(localTile);localBase=localTile=null;
  const base=cached(node);if(base)overview.src=base;else engine.call('thumb',{node,width:460}).then(data=>{if(!closed&&gen===version){localBase=URL.createObjectURL(new Blob([data],{type:'image/png'}));overview.src=localBase;}}).catch(()=>{});
  resize(true);
 }
 function advance(step){if(i+step>=0&&i+step<pages.length)show(i+step)}
 function toggle(p){scaleTo(zoom>1.02?1:3,p,p,true)}
 act('prev').onclick=()=>advance(-1);act('next').onclick=()=>advance(1);
 act('close').onclick=()=>dialog.close();act('plus').onclick=()=>scaleTo(zoom*1.5,center());act('minus').onclick=()=>scaleTo(zoom/1.5,center());act('reset').onclick=()=>resize(true,true);
 dialog.folioBack=()=>{if(zoom>1.02){resize(true,true);return true}dialog.close();return true};
 dialog.addEventListener('cancel',e=>{if(zoom>1.02){e.preventDefault();resize(true,true);}});
 stage.onpointerdown=e=>{
  if(e.button!==0||points.size>=2)return;const p=point(e);stage.setPointerCapture(e.pointerId);points.set(e.pointerId,p);
  if(points.size===1){touch={start:p,time:performance.now(),moved:false};group=false}else{group=true;lastTap=null}
 };
 stage.onpointermove=e=>{
  const prev=points.get(e.pointerId);if(!prev)return;const next=point(e),before=[...points.values()];points.set(e.pointerId,next);
  if(points.size===2){const after=[...points.values()];scaleTo(zoom*distance(...after)/Math.max(1,distance(...before)),midpoint(...before),midpoint(...after));}
  else{if(touch&&distance(touch.start,next)>7)touch.moved=true;x+=next.x-prev.x;y+=next.y-prev.y;repaint();}
 };
 function end(e,cancel){
  if(!points.has(e.pointerId))return;const p=point(e);points.delete(e.pointerId);
  if(!points.size){let now=performance.now();if(!cancel&&!group&&touch&&!touch.moved&&now-touch.time<350){
    if(lastTap&&now-lastTap.time<350&&distance(lastTap.p,p)<28){toggle(p);lastTap=null}else lastTap={p,time:now};
   }else lastTap=null;touch=null;group=false;}
 }
 stage.onpointerup=e=>end(e,false);stage.onpointercancel=stage.onlostpointercapture=e=>end(e,true);
 stage.addEventListener('wheel',e=>{e.preventDefault();scaleTo(zoom*Math.exp(-e.deltaY*.002),point(e));},{passive:false});
 dialog.onkeydown=e=>{if(e.key==='+')scaleTo(zoom*1.5,center());else if(e.key==='-')scaleTo(zoom/1.5,center());else if(e.key==='0')resize(true);else if(e.target===stage&&e.key.startsWith('Arrow')){const v={ArrowLeft:[60,0],ArrowRight:[-60,0],ArrowUp:[0,60],ArrowDown:[0,-60]}[e.key];if(!v)return;x+=v[0];y+=v[1];repaint();}else return;e.preventDefault()};
 const watch=new ResizeObserver(()=>{if(stage.clientWidth!==vw||stage.clientHeight!==vh)resize()});
 const completed=new Promise(ok=>dialog.addEventListener('close',()=>{closed=true;clearTimeout(timer);clearTimeout(animTimer);watch.disconnect();if(localTile)URL.revokeObjectURL(localTile);if(localBase)URL.revokeObjectURL(localBase);dialog.remove();ok();},{once:true}));
 dialog.showModal();show(start);watch.observe(stage);return completed;
}