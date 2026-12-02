import * as mu from './vendor/mupdf/mupdf.js';
import {geometry,sourceIds} from './model.js';
import {qpdf} from './qtool.js';
export {mu};
const M=mu.Matrix,I=M.identity,RGB=mu.ColorSpace.DeviceRGB;
export const sources=new Map();
export function save(doc,opts='garbage=compact,compress'){let b=doc.saveToBuffer(opts);try{return b.asUint8Array().slice()}finally{b.destroy()}}
function sizeOf(n){let s=sources.get(n.sid);if(!s)throw Error('缺少来源，请重新导入文件。');return s.dims[n.index];}
export const size=n=>geometry(n,sizeOf);
function boxSize(b){return [b[2]-b[0],b[3]-b[1]]}
function fit([w,h],[x,y,W,H],scale=true){let k=scale?Math.min(W/w,H/h):1;return [k,0,0,k,x+(W-w*k)/2,y+(H-h*k)/2]}
function clip(dev,w,h,mat){let path=new mu.Path();path.rect(0,0,w,h);dev.clipPath(path,false,mat);path.destroy();}
function draw(n,dev,mat){
 let [w,h]=size(n);clip(dev,w,h,mat);
 try{
 if(n.kind==='src'){let p=sources.get(n.sid).doc.loadPage(n.index);try{let b=p.getBounds();p.run(dev,M.concat(M.translate(-b[0],-b[1]),mat));}finally{p.destroy()}}
 else if(n.kind==='grid'){const {rows,cols,gap,column}=n,cw=w/cols,ch=h/rows;n.items.forEach((c,i)=>{let r=column?i%rows:Math.floor(i/cols),k=column?Math.floor(i/rows):i%cols;draw(c,dev,M.concat(fit(size(c),[k*cw+gap,r*ch+gap,cw-2*gap,ch-2*gap]),mat));});}
 else if(n.child){let [cw,ch]=size(n.child),inner;
 if(n.kind==='rotate'){inner=M.rotate(n.angle);const b=mu.Rect.transform([0,0,cw,ch],inner);inner=M.concat(inner,M.translate(-b[0],-b[1]));}
 else if(n.kind==='crop')inner=M.translate(-cw*n.box[0],-ch*n.box[1]);
 else inner=fit([cw,ch],[0,0,w,h],n.fit);
 draw(n.child,dev,M.concat(inner,mat));}
 }finally{dev.popClip()}
}
export function thumbnail(node,width=256){
 let [w,h]=size(node),z=width/Math.max(w,h),pix=new mu.Pixmap(RGB,[0,0,Math.max(1,Math.ceil(w*z)),Math.max(1,Math.ceil(h*z))],false);
 let dev=new mu.DrawDevice(I,pix);try{pix.clear(255);draw(node,dev,M.scale(z,z));dev.close();return pix.asPNG().slice();}finally{dev.destroy();pix.destroy()}
}
// Render just the visible rectangle of the edited page at the display's pixel density.
export function detailRegion(node,{x,y,scale,width,height}){
 if(![x,y,scale,width,height].every(Number.isFinite)||scale<=0||width<1||height<1||width>3072||height>3072||width*height>4400000)throw Error('预览区域尺寸无效');
 const pix=new mu.Pixmap(RGB,[0,0,Math.ceil(width),Math.ceil(height)],false);
 const dev=new mu.DrawDevice(I,pix);
 try{pix.clear(255);draw(node,dev,[scale,0,0,scale,-x*scale,-y*scale]);dev.close();return pix.asPNG().slice();}
 finally{dev.destroy();pix.destroy()}
}
function writerPage(nodes){
 let buf=new mu.Buffer(),writer=new mu.DocumentWriter(buf,'pdf','');
 try{for(let n of nodes){let [w,h]=size(n),dev=writer.beginPage([0,0,w,h]);try{draw(n,dev,I);writer.endPage()}finally{dev.destroy()}}writer.close();return buf.asUint8Array().slice();}finally{writer.destroy();buf.destroy()}
}
function convertImage(data,name){
 const doc=mu.Document.openDocument(data,name),buf=new mu.Buffer(),writer=new mu.DocumentWriter(buf,'pdf','');
 try{for(let i=0;i<doc.countPages();i++){const page=doc.loadPage(i);try{let bounds=page.getBounds(),[w,h]=boxSize(bounds),sheet=w>h?[841.89,595.276]:[595.276,841.89];const dev=writer.beginPage([0,0,...sheet]);try{page.run(dev,M.concat(M.translate(-bounds[0],-bounds[1]),fit([w,h],[0,0,...sheet])));writer.endPage()}finally{dev.destroy()}}finally{page.destroy()}}writer.close();return buf.asUint8Array().slice();}finally{writer.destroy();buf.destroy();doc.destroy()}
}
export function loadSource(sid,name,data,password='',previewOnly=false){
 const pdf=/\.pdf$/i.test(name)||new TextDecoder().decode(data.subarray(0,8)).includes('%PDF-');
 const bytes=pdf?data:convertImage(data,name);
 const doc=new mu.PDFDocument(bytes);
 try{const protectedFile=!doc.getTrailer().get('Encrypt').isNull();
 if(protectedFile){let auth=doc.authenticatePassword(password);if(!auth||(!previewOnly&&!(auth&4)&&(!doc.hasPermission('edit')||!doc.hasPermission('assemble'))))throw Error('PASSWORD');}
 let count=doc.countPages();if(!count)throw Error('文件没有页面。');const dims=[],marks=Array.from({length:count},()=>[]);
 function outline(items,level){for(let it of items||[]){if(it.page>=0&&it.page<count)marks[it.page].push([level,it.title||'书签']);if(it.down)outline(it.down,level+1);}}
 outline(doc.loadOutline(),1);
 for(let i=0;i<count;i++){let p=doc.loadPage(i);try{dims.push(boxSize(p.getBounds()))}finally{p.destroy()}}
 dropSource(sid);sources.set(sid,{doc,bytes,name,password,protectedFile,dims,marks});
 return {dims,marks,name,protectedFile,count};
 }catch(e){doc.destroy();throw e}
}
export function dropSource(sid){sources.get(sid)?.doc.destroy();sources.delete(sid)}
function base(n){while(n.kind==='rotate'||n.kind==='crop')n=n.child;return n}
function adjust(doc,index,n){
 if(n.kind!=='rotate'&&n.kind!=='crop')return;
 adjust(doc,index,n.child);
 let pg=doc.loadPage(index);try{
 if(n.kind==='rotate'){let obj=pg.getObject();obj.put('Rotate',(obj.getInheritable('Rotate').asNumber()+n.angle+360)%360);}
 else {let b=pg.getBounds(),[w,h]=boxSize(b),r=n.box.map((v,i)=>v*(i%2?h:w)+b[i%2]);let pdfBox=mu.Rect.transform(r,M.invert(pg.getTransform()));pg.getObject().put('CropBox',pdfBox);}
 }finally{pg.destroy()}
}
export function original(cards){const f=cards[0]?.node,s=sources.get(f?.sid);return f?.kind==='src'&&s&&cards.length===s.dims.length&&cards.every((c,i)=>c.node.kind==='src'&&c.node.sid===f.sid&&c.node.index===i)?s:null;}
export async function assemble(cards){
 const same=original(cards);if(same){let d=new mu.PDFDocument(same.bytes);if(same.protectedFile)d.authenticatePassword(same.password);return d;}
 const files={},paths=new Map(),args=['--empty','--pages'];let last,seq=[];
 function flush(){if(last){args.push(last.path);if(last.pw)args.push('--password='+last.pw);args.push(seq.join(','));}seq=[]}
 for(let c of cards){let b=base(c.node),key,ix;if(b.kind==='src'){
   key=paths.get(b.sid);if(!key){const s=sources.get(b.sid);key={path:'s'+paths.size+'.pdf',pw:s.password};paths.set(b.sid,key);files[key.path]=s.bytes;}ix=b.index+1;
 }else{key={path:'g'+Object.keys(files).length+'.pdf'};files[key.path]=writerPage([b]);ix=1}
 if(key!==last){flush();last=key}seq.push(ix);}
 flush();const bytes=await qpdf(files,[...args,'--','out.pdf']);let doc=new mu.PDFDocument(bytes);
 try{cards.forEach((c,i)=>adjust(doc,i,c.node));rebuildMarks(doc,cards);return doc;}catch(e){doc.destroy();throw e}
}
function rebuildMarks(doc,cards){
 let items=[];cards.forEach((c,i)=>c.marks?.forEach(([depth,title])=>items.push({depth,title,i})));if(!items.length)return;
 const root=doc.addObject({Type:'Outlines'}),stack=[{ref:root,kids:[],count:0}];
 for(const item of items){const level=Math.max(1,Math.min(item.depth,stack.length));stack.length=level;let parent=stack[level-1],ref=doc.addObject({Title:doc.newString(item.title),Parent:parent.ref,Dest:[doc.findPage(item.i),'Fit']});const prev=parent.kids.at(-1);
 if(prev){prev.put('Next',ref);ref.put('Prev',prev)}else parent.ref.put('First',ref);
 parent.kids.push(ref);parent.ref.put('Last',ref);for(let level of stack)level.ref.put('Count',++level.count);stack.push({ref,kids:[],count:0});}
 doc.getTrailer().get('Root').put('Outlines',root);
}
export function restrictions(cards){
 const docs=[...new Set(cards.flatMap(c=>sourceIds(c.node)))].map(k=>sources.get(k)).filter(s=>s.protectedFile).map(s=>s.doc);if(!docs.length)return [];
 const all=k=>docs.every(d=>d.hasPermission(k));
 return ['--print='+(all('print-hq')?'full':all('print')?'low':'none'),'--extract='+(all('copy')?'y':'n'),'--annotate='+(all('annotate')?'y':'n'),'--form='+(all('form')?'y':'n'),'--assemble='+(all('assemble')?'y':'n'),'--modify-other='+(all('edit')?'y':'n')];
}
export function isProtected(cards){return cards.some(c=>sourceIds(c.node).some(s=>sources.get(s)?.protectedFile))}
