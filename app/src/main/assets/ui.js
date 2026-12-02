export const $=id=>document.getElementById(id);
export function el(tag,text,cls){let e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e}
let t;export function notice(msg){$('notice').textContent=msg;clearTimeout(t);t=setTimeout(()=>$('notice').textContent='',5200)}
export function listen(id,fn,event='click'){$(id).addEventListener(event,e=>Promise.resolve().then(()=>fn(e)).catch(e=>notice(e.message)))}
export function button(text,fn,cls){let b=el('button',text,cls);b.onclick=()=>Promise.resolve().then(fn).catch(e=>notice(e.message));return b}
export async function modal(title,build){const d=$('sheet'),body=$('sheetBody');if(d.open)d.close();$('sheetTitle').textContent=title;body.replaceChildren();return new Promise(resolve=>{let value=null;
 const close=val=>{value=val;d.close()};d.addEventListener('close',()=>resolve(value),{once:true});build(body,close);d.showModal();});}
listen('close',()=>$('sheet').close());
$('sheet').addEventListener('click',e=>{if(e.target!==$('sheet'))return;const r=$('sheet').getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)$('sheet').close();});
export function menu(title,items){return modal(title,(b,close)=>{let m=el('div',null,'menu');b.append(m);for(let [k,v] of items)m.append(button(v,()=>close(k)));});}
export function form(title,fields,help='',action='应用'){
 return modal(title,(b,close)=>{let f=el('form');b.append(f);let controls={};for(let [id,name,initial,opts] of fields){let lab=el('label',name),inp=el(Array.isArray(opts)?'select':'input');if(Array.isArray(opts))for(let [v,t] of opts)inp.add(new Option(t,v));else inp.type=opts||'text';inp.value=initial;lab.append(inp);f.append(lab);controls[id]=inp;}if(help)b.prepend(el('p',help));let ok=el('button',action,'primary');ok.type='submit';f.append(ok);f.onsubmit=e=>{e.preventDefault();close(Object.fromEntries(Object.entries(controls).map(([k,i])=>[k,i.value])))};});
}
export const formatSize=n=>n>=1e6?(n/1e6).toFixed(2)+' MB':n>=1000?(n/1000).toFixed(1)+' kB':n+' B';
export class Client{
 constructor(){this.w=new Worker('./worker.js',{type:'module'});this.jobs=new Map();this.seq=0;this.outbox=[];
 this.w.onmessage=({data:d})=>{if(d.ready){this.ready=true;this.outbox.splice(0).forEach(m=>this.w.postMessage(m));return;}let j=this.jobs.get(d.id);if(!j)return;if(d.status){j.progress?.(d.status);return}this.jobs.delete(d.id);d.error?j.no(Object.assign(Error(d.error),{code:d.code})):j.ok(d.r)};
 this.w.onerror=e=>this.stop(e.message||'PDF 引擎未能启动，请更新 Android System WebView。');}
 call(op,p={},progress){if(this.closed)return Promise.reject(Error(this.closed));return new Promise((ok,no)=>{let id=++this.seq;this.jobs.set(id,{ok,no,progress});const m={id,op,...p};if(this.ready)this.w.postMessage(m);else this.outbox.push(m)})}
 stop(reason='已取消'){this.closed=reason;this.w.terminate();this.jobs.forEach(j=>j.no(Error(reason)));this.jobs.clear()}
}
const db=new Promise((resolve,reject)=>{const r=indexedDB.open('folio-mobile',1);r.onupgradeneeded=()=>r.result.createObjectStore('draft');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)});
export async function draftIO(action,key,value){let d=await db;return new Promise((ok,no)=>{let t=d.transaction('draft',action==='get'?'readonly':'readwrite'),s=t.objectStore('draft');let r=action==='get'?s.get(key):action==='put'?s.put(value,key):action==='clear'?s.clear():s.delete(key);t.oncomplete=()=>ok(r.result);t.onabort=t.onerror=()=>no(t.error||Error('草稿存储失败'))})}
export async function publish(blob,name){
 if(!window.FolioFiles){const a=el('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);return;}
 const api=window.FolioFiles;let err=api.begin(name,blob.type,blob.size);if(err)throw Error(err);
 for(let p=0;p<blob.size;p+=49152){let arr=new Uint8Array(await blob.slice(p,p+49152).arrayBuffer());err=api.append(btoa(String.fromCharCode(...arr)));if(err)throw Error(err);}
 err=api.finish();if(err)throw Error(err);
}
window.folioSaved=(msg,ok)=>{notice(msg);if(ok)window.dispatchEvent(new CustomEvent('folio-saved'));};
