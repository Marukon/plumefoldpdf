import {$,el,listen,button,Client,publish,formatSize} from './ui.js';
import {parts,range,number,sourceIds,megabytesToBytes} from './model.js';
const presets=[['lossless','无损','原像素'],['high','高清','300 ppi'],['balanced','均衡','150 ppi'],['compact','小文件','96 ppi'],['custom','自定义','手动']];
export function setupExport({cards,chosen,files}){
 let level='lossless',session=null,timer,saveInProgress=false,searchId=0,proposal=null,paused=false;
 const levelName=k=>presets.find(p=>p[0]===k)[1];
 function resetAdvice(){
  searchId++;proposal=null;$('advice').textContent='';$('applyAdvice').hidden=true;
 }
 function invalidate(){
  clearTimeout(timer);const old=session;session=null;old?.client.stop();resetAdvice();paused=false;
  $('progress').hidden=true;showEstimate('');
 }
 function showEstimate(text,size){
  const out=$('estimate');out.textContent=text;
  if(size){out.dataset.bytes=size.total;out.dataset.max=size.max;out.title=size.total.toLocaleString()+' B';}
  else{delete out.dataset.bytes;delete out.dataset.max;out.removeAttribute('title');}
 }
 function picks(){if($('scope').value==='all')return cards();if($('scope').value==='selected')return chosen();return range($('range').value,cards().length).map(i=>cards()[i]);}
 function options(){const o={level};for(let k of ['mode','value','threshold','dpi','quality','password'])o[k]=$(k).value;for(let k of ['clean','subset','metadata','hidden','linear','repair'])o[k]=$(k).checked;return o}
 function pageNumbers(p){const index=new Map(cards().map((c,i)=>[c.id,i+1]));let runs=[];for(const c of p){const n=index.get(c.id),last=runs.at(-1);if(last&&last[1]+1===n)last[1]=n;else runs.push([n,n]);}return runs.map(([a,b])=>a===b?a:a+'–'+b).join('、');}
 function refresh(){const scope=$('scope').value,mode=$('mode').value;$('scopeRange').hidden=scope!=='range';$('splitField').hidden=mode==='single';$('custom').hidden=level!=='custom';
 $('exportSub').textContent='当前工作台 '+cards().length+' 页';let labels={fixed:'每份页数',range:'分册页码（分号分隔）',cuts:'在哪些页后拆分',size:'每份上限（MB）',marks:'书签层级（含上级）'};$('splitLabel').textContent=labels[mode]||'';
 let valid=true;try{let selected=picks();if(!selected.length)throw Error(scope==='selected'?'请回到页面工作台勾选页面。':'请先添加页面。');$('plan').textContent=mode==='size'?('共 '+selected.length+' 页，每份最多 '+megabytesToBytes(number($('value').value,.000001,9999)).toLocaleString()+' B'):parts(selected,mode,$('value').value).map((p,i)=>'第 '+(i+1)+' 份：第 '+pageNumbers(p)+' 页').join('　');}catch(e){valid=false;$('plan').textContent=e.message}
 $('save').textContent=mode==='single'?'保存 PDF':'保存分册 ZIP';
 $('save').disabled=!valid||saveInProgress;
 $('suggest').disabled=!valid||saveInProgress;
 if(!valid){showEstimate($('plan').textContent);return;}
 if(!$('export').hidden&&!session&&!paused){showEstimate('正在估算…');clearTimeout(timer);timer=setTimeout(()=>start(),320);}
 }
 function drawLevels(){$('levels').replaceChildren(...presets.map(([k,title,sub])=>{let b=button(title,()=>{if(level===k)return;level=k;invalidate();drawLevels();refresh()},'preset');b.setAttribute('aria-pressed',k===level);b.append(el('small',sub));return b}));}
 drawLevels();
 $('export').addEventListener('input',e=>{
  if(e.target.id==='budget'){resetAdvice();return;}
  if(e.target.id==='mode')$('value').value=({fixed:'5',range:'1;2',cuts:'1',size:'10',marks:'1'})[e.target.value]||'';
  invalidate();refresh();
 });
 function formatEstimate(size,mode){
  return mode==='single'?formatSize(size.total):size.count+' 份合计 '+formatSize(size.total)+' · 最大 '+formatSize(size.max);
 }
 function prepare(s){
  showEstimate('正在估算…');
  s.measured=s.ready.then(()=>s.client.call('prepare',{cards:s.input,options:s.options},msg=>{
   if(session===s&&saveInProgress)$('progress').querySelector('span').textContent=msg;
  }));
  s.measured.then(size=>{if(session===s)showEstimate(formatEstimate(size,s.options.mode),size);},
   e=>{if(session===s)showEstimate(e.message);});
 }
 function start(){
  clearTimeout(timer);
  if(session)return session;
  const s={input:picks(),options:options(),client:new Client()};session=s;
  s.ready=(async()=>{for(const sid of new Set(s.input.flatMap(c=>sourceIds(c.node)))){
   const src=files.get(sid);if(!src)throw Error('任务来源已移除。');
   await s.client.call('load',{sid,file:src.file,password:src.password,name:src.name});
  }})();
  prepare(s);return s;
 }
 listen('suggest',async()=>{
  resetAdvice();const id=searchId,mb=$('budget').valueAsNumber,cap=megabytesToBytes(mb);
  if(!Number.isSafeInteger(cap)||cap<1){$('advice').textContent='请输入大于等于 0.000001 MB 的目标大小。';$('budget').focus();return;}
  paused=false;const s=start(),active=()=>session===s&&searchId===id;
  let smallest=null;
  try{
   try{await s.measured;}catch(e){if(e.code!=='PART_TOO_LARGE')throw e;}
   // Try standard presets in quality order; keep every non-compression option unchanged.
   const candidates=presets.filter(([k])=>k!=='custom').map(([level])=>({level}));
   if(level==='custom')candidates.push({level,threshold:s.options.threshold,dpi:s.options.dpi,quality:s.options.quality});
   candidates.push({level:'custom',threshold:'96',dpi:'72',quality:'45'});
   for(const cfg of candidates){
    if(!active())return;
    const label=cfg.level==='custom'?'自定义（'+cfg.dpi+' ppi，质量 '+cfg.quality+'）':levelName(cfg.level);
    $('advice').textContent='正在评估：'+label+'…';
    let size;
    try{size=await s.client.call('candidate',{cards:s.input,options:{...s.options,...cfg}});}
    catch(e){if(e.code==='PART_TOO_LARGE')continue;throw e;}
    if(!active())return;
    const item={cfg,label,size};
    if(!smallest||size.max<smallest.size.max)smallest=item;
    if(size.max<=cap){offer(s,item,true);return;}
   }
   if(!active())return;
   if(smallest)offer(s,smallest,false);
   else $('advice').textContent='所有候选档位均超过当前分册上限。可提高「每份上限」后重试。';
  }catch(e){if(active())$('advice').textContent=e.message;}
 });
 function offer(s,item,fits){
  const same=Object.entries(item.cfg).every(([k,v])=>s.options[k]===v);
  const sizeLabel=(s.options.mode==='single'?'':'最大分册 ')+formatSize(item.size.max)+'（'+item.size.max.toLocaleString()+' B）';
  $('advice').textContent=(fits?(same?'当前档位已达标：':'推荐：'):'未达目标。实测最小：')+item.label+'，'+sizeLabel+'。';
  proposal=item;$('applyAdvice').textContent=fits?'应用推荐':'应用最小档位';$('applyAdvice').hidden=same;
 }
 listen('applyAdvice',()=>{
  if(!session||!proposal)return;
  const {cfg}=proposal;level=cfg.level;
  for(const k of ['threshold','dpi','quality'])if(k in cfg)$(k).value=cfg[k];
  session.options=options();resetAdvice();drawLevels();prepare(session);refresh();$('advice').textContent='已应用：'+levelName(level)+'。';
 });
 listen('cancelWork',()=>{invalidate();paused=true;showEstimate('已取消，可重新保存。');});
 async function write(j,r,s){let blob,name;const stem=j.title.replace(/[\\/:*?"<>|]/g,'_');if(j.options.mode==='single'){blob=new Blob([r.outputs[0].bytes],{type:'application/pdf'});name=stem+'.pdf';}
 else{let zip=new JSZip();r.outputs.forEach((p,i)=>zip.file(stem+'_'+String(i+1).padStart(3,'0')+'.pdf',p.bytes));blob=await zip.generateAsync({type:'blob',compression:'STORE',mimeType:'application/zip'});name=stem+'_分册.zip';}if(session!==s)return;await publish(blob,name);if(!window.FolioFiles&&$('scope').value==='selected'){$('scope').value='all';invalidate();refresh();}}
 window.addEventListener('folio-saved',()=>{if($('scope').value==='selected'){$('scope').value='all';invalidate();refresh();}});
 function defaultStem(input){const sids=[...new Set(input.flatMap(c=>sourceIds(c.node)))];if(sids.length===1){const name=files.get(sids[0])?.name;if(name)return name.replace(/\.[^.]+$/,'')+'_整理稿';}return '叠翎PDF_整理稿';}
 listen('save',async()=>{
  if(saveInProgress)return;
  resetAdvice();paused=false;const s=start();saveInProgress=true;refresh();
  $('progress').hidden=false;$('cancelWork').hidden=false;$('progress').querySelector('span').textContent='准备保存…';
  try{await s.measured;const outputs=await s.client.call('preparedOutput');if(session===s)await write({title:defaultStem(s.input),options:s.options},{outputs},s);}
  catch(e){if(session===s)throw e;}
  finally{saveInProgress=false;$('progress').hidden=true;refresh();}
 });
 return {invalidate,refresh,clear:invalidate};
}
