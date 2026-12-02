import {$,el,listen,button,Client,publish} from './ui.js';
import {parts,range,number,sourceIds} from './model.js';
const presets=[['lossless','无损','原像素'],['high','高清','300 ppi'],['balanced','均衡','150 ppi'],['compact','小文件','96 ppi'],['custom','自定义','手动']];
export function setupExport({cards,chosen,files}){
 let level='lossless',worker=null,working=false,stamp=0;
 function invalidate(){stamp++;}
 function picks(){if($('scope').value==='all')return cards();if($('scope').value==='selected')return chosen();return range($('range').value,cards().length).map(i=>cards()[i]);}
 function options(){const o={level};for(let k of ['mode','value','threshold','dpi','quality','password'])o[k]=$(k).value;for(let k of ['clean','subset','metadata','hidden','linear','repair'])o[k]=$(k).checked;return o}
 function pageNumbers(p){const index=new Map(cards().map((c,i)=>[c.id,i+1]));let runs=[];for(const c of p){const n=index.get(c.id),last=runs.at(-1);if(last&&last[1]+1===n)last[1]=n;else runs.push([n,n]);}return runs.map(([a,b])=>a===b?a:a+'–'+b).join('、');}
 function refresh(){const scope=$('scope').value,mode=$('mode').value;$('scopeRange').hidden=scope!=='range';$('splitField').hidden=mode==='single';$('custom').hidden=level!=='custom';
 $('exportSub').textContent='当前工作台 '+cards().length+' 页';let labels={fixed:'每份页数',range:'分册页码（分号分隔）',cuts:'在哪些页后拆分',size:'每份上限（MB）',marks:'书签层级（含上级）'};$('splitLabel').textContent=labels[mode]||'';
 let valid=true;try{let selected=picks();if(!selected.length)throw Error(scope==='selected'?'请回到页面工作台勾选页面。':'请先添加页面。');$('plan').textContent=mode==='size'?('共 '+selected.length+' 页，每份最多 '+Math.floor(number($('value').value,.000001,9999)*1e6).toLocaleString()+' B'):parts(selected,mode,$('value').value).map((p,i)=>'第 '+(i+1)+' 份：第 '+pageNumbers(p)+' 页').join('　');}catch(e){valid=false;$('plan').textContent=e.message}
 $('save').textContent=mode==='single'?'保存 PDF':'保存分册 ZIP';
 $('save').disabled=!valid||working;}
 function drawLevels(){$('levels').replaceChildren(...presets.map(([k,title,sub])=>{let b=button(title,()=>{level=k;invalidate();drawLevels();refresh()},'preset');b.setAttribute('aria-pressed',k===level);b.append(el('small',sub));return b}));}
 drawLevels();$('export').addEventListener('input',e=>{if(e.target.id==='mode')$('value').value=({fixed:'5',range:'1;2',cuts:'1',size:'10',marks:'1'})[e.target.value]||'';invalidate();refresh()});
 function job(input,title){if(!input.length)throw Error('请先添加或选中页面。');return {input:[...input],title,options:options()};}
 async function run(j){
 worker=new Client();const cl=worker;const status=s=>{$('progress').querySelector('span').textContent=s;};$('progress').hidden=false;$('cancelWork').hidden=false;status('打开来源…');
 try{for(let sid of new Set(j.input.flatMap(c=>sourceIds(c.node)))){let s=files.get(sid);if(!s)throw Error('任务来源已移除。');await cl.call('load',{sid,file:s.file,password:s.password,name:s.name});}
 const out=await cl.call('export',{cards:j.input,options:j.options},status);
 return {outputs:out};
 }finally{cl.stop();if(worker===cl)worker=null;$('progress').hidden=true;}}
 listen('cancelWork',()=>worker?.stop());
 async function write(j,r){let blob,name;const stem=j.title.replace(/[\\/:*?"<>|]/g,'_');if(j.options.mode==='single'){blob=new Blob([r.outputs[0].bytes],{type:'application/pdf'});name=stem+'.pdf';}
 else{let zip=new JSZip();r.outputs.forEach((p,i)=>zip.file(stem+'_'+String(i+1).padStart(3,'0')+'.pdf',p.bytes));blob=await zip.generateAsync({type:'blob',compression:'STORE',mimeType:'application/zip'});name=stem+'_分册.zip';}await publish(blob,name);if(!window.FolioFiles&&$('scope').value==='selected'){$('scope').value='all';invalidate();refresh();}}
 window.addEventListener('folio-saved',()=>{if($('scope').value==='selected'){$('scope').value='all';invalidate();refresh();}});
 function defaultStem(input){const sids=[...new Set(input.flatMap(c=>sourceIds(c.node)))];if(sids.length===1){const name=files.get(sids[0])?.name;if(name)return name.replace(/\.[^.]+$/,'')+'_整理稿';}return '叠翎PDF_整理稿';}
 listen('save',async()=>{if(working)return;working=true;invalidate();refresh();let at=stamp;try{const input=picks(),j=job(input,defaultStem(input)),r=await run(j);if(stamp===at)await write(j,r);}finally{working=false;refresh()}});
 return {invalidate,refresh,clear(){worker?.stop();invalidate()}};
}