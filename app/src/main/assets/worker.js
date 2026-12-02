import {loadSource,dropSource,thumbnail,detailRegion} from './engine.js';
import {exportParts} from './output.js';
let serial=Promise.resolve();
// An export worker belongs to one page selection and one set of non-compression options.
let current, alternative;
const sizes=new Map();
async function measure(m){
 const key=m.options.level==='custom'?JSON.stringify(['custom',m.options.threshold,m.options.dpi,m.options.quality]):m.options.level;
 const select=m.op==='prepare';
 let hit=[current,alternative].find(item=>item?.key===key);
 if(!hit){
  if(!select&&sizes.has(key))return sizes.get(key);
  const outputs=await exportParts(m.cards,m.options,status=>self.postMessage({id:m.id,status}));
  const size=outputs.reduce((r,{bytes})=>({count:r.count+1,total:r.total+bytes.length,max:Math.max(r.max,bytes.length)}),{count:0,total:0,max:0});
  hit={key,outputs,size};sizes.set(key,size);
 }
 if(select){current=hit;alternative=null;}else if(hit!==current){alternative=hit;}
 return hit.size;
}
self.onmessage=({data:m})=>{serial=serial.then(async()=>{try{
 let r;if(m.op==='load'){
 let file=m.file,name=m.name;
 if(file.type==='image/webp'||/\.webp$/i.test(name)){
  const bitmap=await createImageBitmap(file);try{const cv=new OffscreenCanvas(bitmap.width,bitmap.height);cv.getContext('2d').drawImage(bitmap,0,0);file=await cv.convertToBlob({type:'image/png'});name='image.png'}finally{bitmap.close()}
 }
 r=loadSource(m.sid,name,new Uint8Array(await file.arrayBuffer()),m.password,m.previewOnly);
 }
 else if(m.op==='drop')r=dropSource(m.sid);
 else if(m.op==='thumb')r=thumbnail(m.node,m.width);
 else if(m.op==='region')r=detailRegion(m.node,m.region);
 else if(m.op==='prepare'||m.op==='candidate')r=await measure(m);
 else if(m.op==='preparedOutput')r=current.outputs;
 else if(m.op==='export')r=await exportParts(m.cards,m.options,status=>self.postMessage({id:m.id,status}));
 else throw Error('未知任务');
 const transfer=r instanceof Uint8Array?[r.buffer]:[];self.postMessage({id:m.id,r},transfer);
 }catch(e){self.postMessage({id:m.id,error:e.message||String(e),code:e.code})}});};
self.postMessage({ready:true});
