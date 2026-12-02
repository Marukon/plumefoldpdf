import {$,el,notice,button,listen,modal,menu,form,Client,draftIO} from './ui.js';
import {uid,card,papers,number,range,replaceGroup,interleave,gridPages,divide,History,sourceIds} from './model.js';
import {inspectPage} from './loupe.js';
import {geometry} from './model.js';
import {editBox} from './crop-ui.js';
import {setupExport} from './export-ui.js';
const state=new History(),sel=new Set(),files=new Map(),engine=new Client();let tab='pages',intent='append',busy=true,restoreBlocked=false,revision=0;
const cards=()=>state.cards,chosen=()=>cards().filter(c=>sel.has(c.id));
let exportUI;
function go(name){tab=name;for(let k of ['pages','export'])$(k).hidden=k!==name;document.querySelectorAll('nav button').forEach(b=>b.dataset.tab===name?b.setAttribute('aria-current','page'):b.removeAttribute('aria-current'));if(name==='export')exportUI?.refresh();else exportUI?.invalidate();window.scrollTo(0,0);}
document.querySelectorAll('nav button').forEach(b=>b.onclick=()=>go(b.dataset.tab));
window.folioBack=()=>{if($('loupe')?.open){return $('loupe').folioBack?($('loupe').folioBack(),true):($('loupe').close(),true)}if($('sheet').open){$('sheet').close();return true}if(tab!=='pages'){go('pages');return true}if(sel.size){sel.clear();refreshSelection();return true}return false};
function commit(next){state.set(next);changed()}
function changed(){revision++;const exists=new Set(cards().map(c=>c.id));for(let k of sel)if(!exists.has(k))sel.delete(k);exportUI?.invalidate();render();if(tab==='export')exportUI?.refresh();remember();}
let persist=Promise.resolve();
function remember(){const snap={cards:cards(),ids:[...new Set(cards().flatMap(c=>sourceIds(c.node)))]};persist=persist.then(()=>draftIO('put','workspace',snap)).catch(()=>notice('草稿未能保存；退出前请先导出。'));}
function refreshSelection(){if($('scope').value==='selected')exportUI?.invalidate();const count=sel.size;$('selection').textContent=count?'已选 '+count+' 页':'';$('selectionbar').hidden=!count;
 for(const tile of $('grid').querySelectorAll('.tile')){let on=sel.has(tile.dataset.id);tile.setAttribute('aria-pressed',on);tile.querySelector('.tick').textContent=on?'✓':'';}}
const cache=new Map();let observer;const nodes=new WeakMap();
function inspect(i){return inspectPage(engine,cards().slice(),i,n=>geometry(n,src=>files.get(src.sid).info.dims[src.index]),n=>cache.get(JSON.stringify(n)))}
function sourceOrder(all){
 const order=[],seen=new Set();let prev=null;
 for(const c of all){
  const sids=sourceIds(c.node);
  if(sids.length!==1)return null;
  const sid=sids[0];
  if(sid!==prev){if(seen.has(sid))return null;seen.add(sid);order.push(sid);prev=sid;}
 }
 return order;
}
function render(){const all=cards(),n=all.length;$('empty').hidden=!!n;$('studio').hidden=!n;$('undo').disabled=!state.past.length;$('redo').disabled=!state.future.length;
 const grouped=sourceOrder(all);
 const ids=grouped??[...new Set(all.flatMap(c=>sourceIds(c.node)))];
 $('summary').textContent=n?ids.length+' 份来源 · '+n+' 页':'整理、拆分与合并 PDF';$('summary').classList.toggle('clickable',!!n);$('manageSources').hidden=!n;$('count').textContent='页面总览 · '+n;
 $('sources').replaceChildren(...ids.map(id=>el('span',files.get(id)?.name??'来源','chip')));
 observer?.disconnect();observer=new IntersectionObserver(entries=>{for(let e of entries)if(e.isIntersecting){const t=e.target;observer.unobserve(t);loadThumb(t)}},{rootMargin:'160px'});
 let frag=document.createDocumentFragment();
 all.forEach((c,i)=>{const b=el('button',null,'tile');b.dataset.id=c.id;b.setAttribute('aria-label','第 '+(i+1)+' 页，'+c.label);const thumb=el('span',null,'thumb'),tick=el('span',null,'tick'),caption=el('span',null,'caption');let im=el('img');im.alt='';thumb.append(im);caption.append(el('b',String(i+1).padStart(2,'0'),'num'),el('small',c.label));let grip=el('span',null,'grip');grip.setAttribute('aria-hidden','true');b.append(thumb,tick,grip,caption);nodes.set(b,c.node);
 b.onclick=()=>{if(suppress){suppress=false;return}sel.has(c.id)?sel.delete(c.id):sel.add(c.id);refreshSelection()};const slot=el('div',null,'page-slot'),zoom=button('',()=>inspect(i),'inspect-page');zoom.setAttribute('aria-label','放大查看第 '+(i+1)+' 页');zoom.title='放大查看';slot.append(b,zoom);frag.append(slot);observer.observe(b);});$('grid').replaceChildren(frag);refreshSelection();}
async function loadThumb(t){let n=nodes.get(t),key=JSON.stringify(n);try{let url=cache.get(key);if(!url){let data=await engine.call('thumb',{node:n,width:250});if(!t.isConnected)return;url=URL.createObjectURL(new Blob([data],{type:'image/png'}));cache.set(key,url);if(cache.size>160){let old=cache.keys().next().value;URL.revokeObjectURL(cache.get(old));cache.delete(old);}}t.querySelector('img').src=url;}catch(e){if(t.isConnected)t.querySelector('.thumb').textContent='预览失败';}}
let gesture=null,suppress=false;
function startDrag(tile){
 if(!gesture||gesture.ready)return;
 gesture.ready=true;
 try{tile.setPointerCapture(gesture.pointerId)}catch{}
 const ids=sel.has(gesture.id)?new Set(sel):new Set([gesture.id]);
 gesture.ids=ids;
 const r=tile.getBoundingClientRect();
 const ghost=tile.cloneNode(true);
 ghost.classList.add('drag-ghost');
 ghost.style.width=r.width+'px';ghost.style.height=r.height+'px';ghost.style.left=r.left+'px';ghost.style.top=r.top+'px';
 if(ids.size>1)ghost.append(el('span',ids.size+' 页','drag-badge'));
 document.body.append(ghost);
 gesture.ghost=ghost;
 $('grid').classList.add('reordering');
 for(const s of $('grid').querySelectorAll('.page-slot'))if(ids.has(s.querySelector('.tile')?.dataset.id))s.classList.add('dragging');
}
$('grid').addEventListener('pointerdown',e=>{
 let tile=e.target.closest('.tile');if(!tile)return;
 suppress=false;
 gesture={id:tile.dataset.id,pointerId:e.pointerId,x:e.clientX,y:e.clientY,ready:false,ghost:null,ids:null,moved:false,lastSwap:0,scrollRaf:0,scrollDir:0};
 if(e.target.closest('.grip'))startDrag(tile);
 else gesture.timer=setTimeout(()=>{if(gesture){startDrag(tile);navigator.vibrate?.(18)}},200);
});
function stopAutoScroll(){if(gesture?.scrollRaf){cancelAnimationFrame(gesture.scrollRaf);gesture.scrollRaf=0;gesture.scrollDir=0;}}
function tickAutoScroll(){
 if(!gesture?.ready||!gesture.scrollDir){if(gesture)gesture.scrollRaf=0;return;}
 window.scrollBy(0,gesture.scrollDir*10);
 gesture.scrollRaf=requestAnimationFrame(tickAutoScroll);
}
function cleanup(cancelled){
 if(gesture){clearTimeout(gesture.timer);stopAutoScroll();gesture.ghost?.remove();}
 const wasMoved=cancelled&&gesture?.moved;
 $('grid').classList.remove('reordering');
 for(const s of $('grid').querySelectorAll('.page-slot')){s.classList.remove('dragging');s.style.transition='';s.style.transform='';}
 gesture=null;
 if(wasMoved)render();
}
window.addEventListener('pointermove',e=>{
 if(!gesture)return;
 if(!gesture.ready){if(Math.hypot(e.clientX-gesture.x,e.clientY-gesture.y)>12)cleanup(false);return;}
 const dx=e.clientX-gesture.x,dy=e.clientY-gesture.y;
 gesture.ghost.style.transform='translate3d('+dx+'px,'+dy+'px,0) scale(1.05)';
 const dir=e.clientY<84?-1:e.clientY>window.innerHeight-96?1:0;
 if(dir!==gesture.scrollDir){gesture.scrollDir=dir;if(dir&&!gesture.scrollRaf)gesture.scrollRaf=requestAnimationFrame(tickAutoScroll);else if(!dir)stopAutoScroll();}
 const now=performance.now();
 if(now-gesture.lastSwap<60)return;
 const grid=$('grid'),slots=[...grid.children];
 let dst=null;
 for(const s of slots){
  const tid=s.querySelector('.tile')?.dataset.id;
  if(!tid||gesture.ids.has(tid))continue;
  const r=s.getBoundingClientRect();
  if(e.clientX>=r.left-6&&e.clientX<=r.right+6&&e.clientY>=r.top-6&&e.clientY<=r.bottom+6){dst={slot:s,rect:r};break;}
 }
 if(dst){
  const dragged=slots.filter(s=>gesture.ids.has(s.querySelector('.tile')?.dataset.id));
  const draggedIdx=slots.indexOf(dragged[0]),dstIdx=slots.indexOf(dst.slot);
  if(draggedIdx===-1||dstIdx===-1)return;
  const forward=draggedIdx<dstIdx;
  const sameRow=Math.abs(dragged[0].getBoundingClientRect().top-dst.rect.top)<dst.rect.height*0.5;
  const readyToSwap=sameRow?(forward?e.clientX>dst.rect.left+dst.rect.width*0.18:e.clientX<dst.rect.right-dst.rect.width*0.18):true;
  if(!readyToSwap)return;
  const after=forward;
  const beforeOrder=slots.map(s=>s.querySelector('.tile').dataset.id).join(',');
  const first=new Map(slots.map(s=>[s,s.getBoundingClientRect()]));
  const anchor=after?dst.slot.nextSibling:dst.slot;
  for(const ds of dragged)if(ds!==anchor)grid.insertBefore(ds,anchor);
  const nextSlots=[...grid.children];
  if(nextSlots.map(s=>s.querySelector('.tile').dataset.id).join(',')!==beforeOrder){
   gesture.moved=true;gesture.lastSwap=now;
   for(const s of nextSlots){const f=first.get(s),l=s.getBoundingClientRect(),tx=f.left-l.left,ty=f.top-l.top;if(tx||ty){s.style.transition='none';s.style.transform='translate3d('+tx+'px,'+ty+'px,0)';}}
   void grid.offsetWidth;
   for(const s of nextSlots)if(s.style.transform){s.style.transition='transform 200ms cubic-bezier(.2,.8,.2,1)';s.style.transform='';}
  }
 }
});
$('grid').addEventListener('contextmenu',e=>e.preventDefault());window.addEventListener('pointercancel',()=>cleanup(true));
window.addEventListener('pointerup',()=>{
 if(gesture?.ready){
  const order=[...$('grid').querySelectorAll('.tile')].map(t=>t.dataset.id);
  const oldOrder=cards().map(c=>c.id);
  if(order.length===oldOrder.length&&order.some((id,i)=>id!==oldOrder[i])){const byId=new Map(cards().map(c=>[c.id,c]));commit(order.map(id=>byId.get(id)));}
  suppress=true;
 }
 cleanup(false);
});
function reorderSources(order){
 const buckets=new Map(order.map(id=>[id,[]]));
 for(const c of cards())buckets.get(sourceIds(c.node)[0])?.push(c);
 commit(order.flatMap(id=>buckets.get(id)));
}
async function openSourcesModal(){
 if(!cards().length)return;
 await modal('来源文件',(body,close)=>{
  const list=el('div',null,'source-list');
  body.append(list);
  function draw(){
   const all=cards();
   if(!all.length){close();return;}
   const grouped=sourceOrder(all);
   const ids=grouped??[...new Set(all.flatMap(c=>sourceIds(c.node)))];
   const counts=new Map();
   for(const c of all)for(const sid of sourceIds(c.node))counts.set(sid,(counts.get(sid)||0)+1);
   list.replaceChildren(...ids.map((sid,idx)=>{
    const name=files.get(sid)?.name??'来源';
    const row=el('div',null,'source-row');
    const info=el('div',null,'source-info');
    info.append(el('b',name,'source-name'),el('small',(counts.get(sid)||0)+' 页'));
    const ops=el('div',null,'source-ops');
    if(grouped&&ids.length>1){
     const up=button('↑',()=>{const next=[...ids];[next[idx-1],next[idx]]=[next[idx],next[idx-1]];reorderSources(next);draw();},'icon-btn');
     up.disabled=idx===0;up.setAttribute('aria-label','上移 '+name);
     const dn=button('↓',()=>{const next=[...ids];[next[idx],next[idx+1]]=[next[idx+1],next[idx]];reorderSources(next);draw();},'icon-btn');
     dn.disabled=idx===ids.length-1;dn.setAttribute('aria-label','下移 '+name);
     ops.append(up,dn);
    }
    const del=button('删除',()=>{
     const confirmBtn=button('确认移除',()=>{
      commit(cards().filter(c=>!sourceIds(c.node).includes(sid)));
      notice('已移除 '+name);
      draw();
     },'danger-btn');
     const cancelBtn=button('取消',()=>draw(),'icon-btn');
     ops.replaceChildren(confirmBtn,cancelBtn);
    },'danger-btn');
    ops.append(del);
    row.append(info,ops);
    return row;
   }));
  }
  draw();
 });
}
listen('summary',openSourcesModal);
listen('manageSources',openSourcesModal);
function pick(what){if(busy)return;intent=what;$('picker').click();}
for(let k of ['first','add'])listen(k,()=>pick('append'));
async function openFile(sid,file,name){
 let password='';for(;;){try{const info=await engine.call('load',{sid,file,name,password});return {sid,file,name,password,info};}catch(e){if(e.message!=='PASSWORD')throw e;const ans=await form('解锁 '+name,[['pw','文件密码','','password']],'','解锁');if(!ans)throw Error('已取消解锁');password=ans.pw;}}
}
listen('picker',async()=>{const incoming=[...$('picker').files];$('picker').value='';try{await acceptFiles(incoming,intent)}finally{void drainShared()}},'change');
async function acceptFiles(incoming,mode){if(!incoming.length)return;busy=true;const added=[];const targets=new Set(sel);let pages=[];try{for(const file of incoming){const sid=uid(),s=await openFile(sid,file,file.name);added.push(s);pages.push(...s.info.dims.map((_,i)=>card({kind:'src',sid,index:i},file.name.replace(/\.[^.]+$/,'')+' · '+(i+1),s.info.marks[i])));}
 if(mode==='replace'&&pages.length!==targets.size)throw Error('替换需要 '+targets.size+' 页；本次导入 '+pages.length+' 页。');
 for(const s of added){await draftIO('put','file:'+s.sid,{name:s.name,file:s.file});files.set(s.sid,s);}
 if(mode==='replace'){let i=0;commit(cards().map(c=>targets.has(c.id)?{...pages[i++],id:c.id,marks:c.marks}:c));}
 else if(mode==='insert'&&targets.size){let i=cards().findIndex(c=>targets.has(c.id));commit([...cards().slice(0,i),...pages,...cards().slice(i)]);}
 else commit([...cards(),...pages]);notice('已添加 '+pages.length+' 页');}
 catch(e){for(let s of added)if(!cards().some(c=>sourceIds(c.node).includes(s.sid))){files.delete(s.sid);await engine.call('drop',{sid:s.sid});await draftIO('delete','file:'+s.sid);}throw e}
 finally{busy=false}}
let draining=false;
async function drainShared(){
 const bridge=window.FolioFiles;if(!bridge?.sharedFiles||busy||draining||restoreBlocked)return;
 draining=true;
 try{for(;;){let group=JSON.parse(bridge.sharedFiles());if(!group.length)break;
   try{busy=true;let incoming=[];for(let entry of group){const res=await fetch('/incoming/'+encodeURIComponent(entry.key));if(!res.ok)throw Error('无法读取 '+entry.name+'，请从系统选择器重新添加。');incoming.push(new File([await res.blob()],entry.name,{type:entry.type}));}
   go('pages');await acceptFiles(incoming,'append');await persist;}catch(e){notice(e.message)}finally{busy=false;bridge.finishImport(group[0].key);}
 }}finally{draining=false}
}
window.importSharedFiles=drainShared;
listen('undo',()=>{state.undo();changed()});listen('redo',()=>{state.redo();changed()});
listen('select',async()=>{let k=await menu('选择页面',[['all','全部'],['odd','奇数页'],['even','偶数页'],['invert','反选'],['range','按页码'],['clear','清空选择']]);if(!k)return;let picked;if(k==='range'){let a=await form('按页码选择',[['r','页码','1,3–5']]);if(!a)return;picked=new Set(range(a.r,cards().length));}
 const old=new Set(sel);sel.clear();cards().forEach((c,i)=>{if(k==='all'||(k==='odd'&&i%2===0)||(k==='even'&&i%2===1)||(k==='invert'&&!old.has(c.id))||picked?.has(i))sel.add(c.id)});refreshSelection()});
const need=()=>{if(!sel.size)throw Error('请先点选要处理的页面。');};
function wrap(fn){need();commit(cards().map(c=>sel.has(c.id)?{...c,node:fn(c.node)}:c))}
listen('turn',()=>wrap(child=>({kind:'rotate',child,angle:90})));
listen('del',()=>{need();let n=sel.size;commit(cards().filter(c=>!sel.has(c.id)));notice('已移除 '+n+' 页，可撤销')});
listen('move',async()=>{need();let a=await form('移动选中页',[['p','移动后的起始页码','1','number']]);if(!a)return;let others=cards().filter(c=>!sel.has(c.id)),i=number(a.p,1,others.length+1,true)-1;commit([...others.slice(0,i),...chosen(),...others.slice(i)])});
listen('extract',()=>{need();$('scope').value='selected';go('export')});
const paperOptions=Object.keys(papers).map(x=>[x,x]).concat([['custom','自定义毫米']]);
function sheetSize(a){let s=a.paper==='custom'?[number(a.w,5,2000)*72/25.4,number(a.h,5,2000)*72/25.4]:papers[a.paper];return a.land==='yes'?[s[1],s[0]]:s;}
listen('newBlank',async()=>{if(busy)return;let a=await form('新建空白页',paperFields);if(a)commit([card({kind:'blank',size:sheetSize(a)},'空白页')]);});
const paperFields=[['paper','纸张','A4',paperOptions],['land','方向','no',[['no','纵向'],['yes','横向']]],['w','自定义宽（mm）',210,'number'],['h','自定义高（mm）',297,'number']];
listen('layout',async()=>{let k=await menu('页面工具',[['blank','插入空白页'],['insert','在选区前插入'],['copy','复制选中页'],['replace','替换选中页'],['left','向左旋转'],['reverse','反转页序'],['inter','正背面交叉'],['crop','裁剪边缘'],['size','调整纸张'],['grid','多页合一'],['divide','单页分格'],['cut','自定分割线'],['preview','放大预览'],['clear','清空工作台']]);if(!k)return;
 if(k==='clear'){if(await menu('清空工作台和本机草稿？',[['yes','清空'],['','取消']])==='yes'){exportUI.clear();state.cards=[];state.past=[];state.future=[];changed();await persist;await draftIO('clear');for(const id of files.keys())await engine.call('drop',{sid:id});files.clear();notice('已清空工作台');}return;}
 if(k==='blank'){let a=await form('插入空白页',paperFields);if(!a)return;let i=cards().findIndex(c=>sel.has(c.id));if(i<0)i=cards().length;commit([...cards().slice(0,i),card({kind:'blank',size:sheetSize(a)},'空白页'),...cards().slice(i)]);return;}
 if(k==='inter'){let a=await form('正背面交叉合并',[['split','正面组共有几页',Math.ceil(cards().length/2),'number'],['rev','背面次序','yes',[['yes','背面倒序'],['no','保持顺序']]]]);if(a){let i=number(a.split,1,cards().length-1,true);commit(interleave(cards().slice(0,i),cards().slice(i),a.rev==='yes'));}return;}
 if(k==='reverse'){const list=(sel.size?chosen():cards()).slice().reverse();let i=0;commit(cards().map(c=>!sel.size||sel.has(c.id)?list[i++]:c));return;}
 need();if(k==='insert'||k==='replace'){pick(k);return}if(k==='left'){wrap(child=>({kind:'rotate',child,angle:270}));return}
 if(k==='copy'){commit(cards().flatMap(c=>sel.has(c.id)?[c,{...c,id:uid()}]:[c]));return}
 if(k==='preview'){await inspect(cards().indexOf(chosen()[0]));return}
 if(k==='crop'){let box=await editBox(engine,chosen()[0]);if(box)wrap(child=>({kind:'crop',child,box}));return}
 if(k==='cut'){let a=await editBox(engine,chosen()[0],true);if(!a)return;let boxes=a.axis==='x'?[[0,0,a.pos,1],[a.pos,0,1,1]]:[[0,0,1,a.pos],[0,a.pos,1,1]];commit(cards().flatMap(c=>sel.has(c.id)?boxes.map((box,i)=>card({kind:'crop',child:c.node,box},c.label+' · '+(i+1),i?[]:c.marks)):[c]));return}
 if(k==='size'){let a=await form('调整纸张',[...paperFields,['fit','内容','yes',[['yes','等比缩放居中'],['no','按原尺寸居中']]]]);if(a)wrap(child=>({kind:'size',child,size:sheetSize(a),fit:a.fit==='yes'}));return}
 let fields=[['rows','行数',k==='grid'?2:1,'number'],['cols','列数',2,'number']];if(k==='grid')fields.push(...paperFields,['gap','单格内边距（mm）',2,'number'],['order','填充顺序','row',[['row','按行'],['col','按列']]]);let a=await form(k==='grid'?'多页合一':'单页分格',fields);if(!a)return;let rows=number(a.rows,1,12,true),cols=number(a.cols,1,12,true);
 if(k==='divide'){commit(cards().flatMap(c=>sel.has(c.id)?divide(c,rows,cols):[c]));return}
 let sz=sheetSize(a),gap=number(a.gap,0,100)*72/25.4;if(2*gap>=Math.min(sz[0]/cols,sz[1]/rows))throw Error('内边距超过格子尺寸。');commit(replaceGroup(cards(),sel,gridPages(chosen(),rows,cols,sz,gap,a.order==='col')));
});
exportUI=setupExport({cards,chosen,files});
let cols=localStorage.getItem('folio-cols')==='3'?'3':'2';
function applyCols(){$('grid').dataset.cols=cols;$('cols').textContent=cols+'列';}
listen('cols',()=>{cols=cols==='2'?'3':'2';localStorage.setItem('folio-cols',cols);applyCols();});
applyCols();
go('pages');render();
async function restore(){busy=true;try{let snap=await draftIO('get','workspace');if(!snap?.cards?.length)return;for(const sid of snap.ids){let f=await draftIO('get','file:'+sid);if(!f)throw Error('草稿来源缺失');files.set(sid,await openFile(sid,f.file,f.name));}state.cards=snap.cards;restoreBlocked=false;render();if(tab==='export')exportUI.refresh();notice('已恢复 '+cards().length+' 页草稿');}catch(e){restoreBlocked=false;throw e}finally{busy=false}}
restore().then(drainShared).catch(e=>{notice('草稿未能打开：'+e.message);return drainShared();});
