import {mu,assemble,original,save,isProtected,restrictions} from './engine.js';
import {number,parts,megabytesToBytes} from './model.js';
import {qpdf} from './qtool.js';
export const levels={lossless:null,high:[450,300,90],balanced:[225,150,78],compact:[144,96,60]};
export function settings(o){if(o.level==='custom'){const t=number(o.threshold,1,2400,true);return [t,number(o.dpi,1,t,true),number(o.quality,1,100,true)];}if(!Object.hasOwn(levels,o.level))throw Error('未知压缩档位');return levels[o.level];}
function interactive(doc){if(!doc.getTrailer().get('Root','AcroForm').isNull()||!doc.getTrailer().get('Root','OCProperties').isNull())return true;
 for(let i=0;i<doc.countPages();i++)if(doc.findPage(i).get('Annots').length)return true;return false;}
function scaleImages(doc,cfg,notes){
 if(interactive(doc)){notes.add('含表单、批注或可选图层，已保留原图像。');return;}
 const masks=new Set(),images=new Map(),held=[],positions=new Map();
 try{
 for(let i=1;i<doc.countObjects();i++){const obj=doc.newIndirect(i);if(obj.get('Subtype').asName()!=='Image')continue;
 for(let key of ['Mask','SMask']){let m=obj.get(key);if(m.isIndirect())masks.add(m.asIndirect());}
 if(obj.get('BitsPerComponent').asNumber()!==8||!(['DeviceRGB','DeviceGray'].includes(obj.get('ColorSpace').asName())||(obj.get('ColorSpace',0).asName()==='ICCBased'&&[1,3].includes(obj.get('ColorSpace',1,'N').asNumber())))||['Mask','SMask','ImageMask','Decode','Alternates','OC','SMaskInData'].some(k=>!obj.get(k).isNull()))continue;
 const image=doc.loadImage(obj);held.push(image);images.set(image.pointer,{image,obj,id:i});}
 const dev=new mu.Device({fillImage(im,m){let item=images.get(im.pointer);if(item){let z=Math.max(Math.hypot(m[0],m[1])/im.getWidth(),Math.hypot(m[2],m[3])/im.getHeight());positions.set(item.id,Math.max(positions.get(item.id)||0,z));} }});
 try{for(let i=0;i<doc.countPages();i++){let pg=doc.loadPage(i);try{pg.runPageContents(dev,mu.Matrix.identity)}finally{pg.destroy()}}dev.close();}finally{dev.destroy()}
 let changed=0;
 for(let {image,obj,id} of images.values()){
 const z=positions.get(id),w=image.getWidth(),h=image.getHeight();
 if(masks.has(id)||!z||w*h>32000000||w*h<1024)continue;
 // Classify original samples: resizing can introduce hundreds of edge colours in line art.
 const decoded=image.toPixmap();let pictorial=false;
 try{const px=decoded.getPixels(),step=decoded.getNumberOfComponents(),colors=new Set(),limit=step===1?32:256;
 if(step!==1&&step!==3)continue;
 for(let k=0;k<px.length&&colors.size<=limit;k+=step)colors.add(step===1?px[k]:px[k]*65536+px[k+1]*256+px[k+2]);
 pictorial=colors.size>limit;}finally{decoded.destroy()}
 if(!pictorial)continue;
 const ratio=72/z>cfg[0]?Math.min(1,cfg[1]*z/72):1;
 if(ratio===1&&obj.get('Filter').asName()!=='DCTDecode')continue;
 let W=Math.max(1,Math.round(w*ratio)),H=Math.max(1,Math.round(h*ratio)),cs=image.getColorSpace();
 const pix=new mu.Pixmap(cs,[0,0,W,H],false);
 try{const dev=new mu.DrawDevice(mu.Matrix.identity,pix);try{pix.clear(255);dev.fillImage(image,[W,0,0,H,0,0],1);dev.close()}finally{dev.destroy()}
 let data=pix.asJPEG(cfg[2]);const raw=obj.readRawStream();let len=raw.getLength();raw.destroy();if(data.length>=len)continue;
 obj.writeRawStream(data);obj.put('Filter','DCTDecode');obj.delete('DecodeParms');obj.put('Width',W);obj.put('Height',H);changed++;
 }finally{pix.destroy();cs.destroy()}}
 if(!changed)notes.add('没有可进一步缩小的照片。');
 }finally{held.forEach(x=>x.destroy());}
}
function visible(doc,dpi){
 const out=new mu.PDFDocument();
 try{for(let i=0;i<doc.countPages();i++){
 const page=doc.loadPage(i);
 try{const b=page.getBounds(),w=b[2]-b[0],h=b[3]-b[1],z=dpi/72,W=Math.ceil(w*z),H=Math.ceil(h*z);
 if(W>80000||H>80000)throw Error('第 '+(i+1)+' 页尺寸过大，请降低可见副本分辨率。');
 let xobj={},cmd='';const strip=Math.max(1,Math.min(1536,Math.floor(2500000/W)));
 for(let y=0;y<H;y+=strip){const end=Math.min(H,y+strip),pix=new mu.Pixmap(mu.ColorSpace.DeviceRGB,[0,y,W,end],false);
 try{pix.clear(255);let dev=new mu.DrawDevice(mu.Matrix.identity,pix);try{page.run(dev,[z,0,0,z,-b[0]*z,-b[1]*z]);dev.close()}finally{dev.destroy()}const im=new mu.Image(pix);try{xobj['I'+y]=out.addImage(im)}finally{im.destroy()}cmd+='q '+W/z+' 0 0 '+(end-y)/z+' 0 '+(h-end/z)+' cm /I'+y+' Do Q\n';}finally{pix.destroy()}}
 out.insertPage(-1,out.addPage([0,0,w,h],0,{XObject:xobj},cmd));}finally{page.destroy()}}
 return out;}catch(e){out.destroy();throw e}
}
function clearMeta(doc){doc.getTrailer().delete('Info');for(let i=1;i<doc.countObjects();i++){let obj=doc.newIndirect(i);if(obj.isDictionary()||obj.isStream())obj.delete('Metadata');}}
function check(bytes,n,password,repair){let d=new mu.PDFDocument(bytes);try{if(password&&(!d.needsPassword()||!d.authenticatePassword(password)))throw Error('输出口令验证失败。');if(d.countPages()!==n||d.wasRepaired())throw Error('输出结构检查失败。');if(repair)for(let i=0;i<n;i++){let p=d.loadPage(i);try{let b=p.getBounds(),k=96/Math.max(b[2]-b[0],b[3]-b[1]);p.toPixmap(mu.Matrix.scale(k,k),mu.ColorSpace.DeviceRGB,false).destroy();}finally{p.destroy()}}}finally{d.destroy()}}
async function finalize(bytes,o,cards){
 const args=[];if(o.clean)args.push('--remove-unreferenced-resources=yes');if(o.linear)args.push('--linearize');
 if(o.password){const admin=Array.from(crypto.getRandomValues(new Uint32Array(5)),x=>x.toString(36)).join('');args.push('--encrypt',o.password,admin,'256',...restrictions(cards),'--');}
 return args.length?qpdf({'input.pdf':bytes},[...args,'input.pdf','out.pdf']):bytes;
}
export async function encode(cards,o){
 if(!cards.length)throw Error('没有可导出的页面。');
 const cfg=settings(o),notes=new Set(),orig=original(cards);
 if(isProtected(cards)&&!o.password)throw Error('来源受密码保护，请设置输出打开密码。');
 if(o.password&&(/[\0\n\r]/.test(o.password)||new TextEncoder().encode(o.password).length>40))throw Error('密码限 40 个 UTF-8 字节且不能含换行。');
 let doc=await assemble(cards);
 try{
 if(o.hidden){let x=visible(doc,number(o.hiddenDpi??150,72,600,true));doc.destroy();doc=x;}
 if(o.metadata)clearMeta(doc);
 if(o.subset){if(interactive(doc))notes.add('交互资源依赖字库，跳过字体子集化。');else doc.subsetFonts();}
 let options='garbage=deduplicate,compress,compress-fonts,encrypt=none,objstms=yes';
 let baseline=save(doc,options),best=await finalize(baseline,o,cards),ref=orig?.bytes.length??best.length;
 if(cfg){scaleImages(doc,cfg,notes);let candidate=await finalize(save(doc,options),o,cards);if(candidate.length<best.length)best=candidate;}
 if(orig&&!orig.protectedFile&&!orig.doc.wasRepaired()&&![o.hidden,o.metadata,o.linear,o.subset,o.clean,o.repair,o.password].some(Boolean)&&orig.bytes.length<=best.length){best=orig.bytes;}
 check(best,cards.length,o.password,o.repair);return {bytes:best,baseline:ref,notes:[...notes]};
 }finally{doc.destroy();mu.shrinkStore(35)}
}
export async function exportParts(cards,o,progress=()=>{}){
 let result=[];
 if(o.mode!=='size'){let arr=parts(cards,o.mode,o.value);for(let i=0;i<arr.length;i++){progress('处理第 '+(i+1)+' / '+arr.length+' 份');result.push({...await encode(arr[i],o),pages:arr[i].length});}return result;}
 let cap=megabytesToBytes(number(o.value,0.000001,9999));
 for(let start=0;start<cards.length;){let end=start+1,best=null,lo=end,hi=cards.length;
 while(lo<=hi){end=best?Math.floor((lo+hi)/2):lo;progress('实测第 '+(start+1)+'–'+end+' 页');let a=await encode(cards.slice(start,end),o);
 if(a.bytes.length<=cap){best={...a,pages:end-start};lo=end+1;}else if(!best){throw Object.assign(Error('第 '+(start+1)+' 页单独为 '+a.bytes.length.toLocaleString()+' B，超过 '+cap.toLocaleString()+' B 上限。'),{code:'PART_TOO_LARGE'});}else hi=end-1;}
 result.push(best);start+=best.pages;}
 return result;
}
