import {mu,save,loadSource} from '../app/src/main/assets/engine.js';
import {card} from '../app/src/main/assets/model.js';
export function fixture(count=4,photo=false){
 const doc=new mu.PDFDocument(),font=doc.addSimpleFont(new mu.Font('Helvetica')),images={};
 if(photo){const pix=new mu.Pixmap(mu.ColorSpace.DeviceRGB,[0,0,1000,700],false);
 let p=pix.getPixels(),seed=42;for(let i=0;i<p.length;i++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;p[i]=(seed>>>24);}
 let im=new mu.Image(pix);images.Pic=doc.addImage(im);im.destroy();pix.destroy();}
 for(let i=0;i<count;i++){let label='SAMPLE '+(i+1),cmd='BT /F 15 Tf 26 190 Td ('+label+') Tj ET\n0.16 0.35 0.26 rg 26 160 125 6 re f\n0.7 0.74 0.66 rg 26 148 92 3 re f\n'+(photo?'q 100 0 0 70 20 50 cm /Pic Do Q\n':'');
 doc.insertPage(-1,doc.addPage([0,0,180,240],0,{Font:{F:font},XObject:images},cmd));}
 const data=save(doc);doc.destroy();return data;
}
export function input(sid='a',n=4,photo=false){const data=fixture(n,photo),s=loadSource(sid,sid+'.pdf',data);return Array.from({length:n},(_,index)=>card({kind:'src',sid,index},sid+' · '+(index+1),s.marks[index]));}
export function textOf(d,i){const p=d.loadPage(i);try{const t=p.toStructuredText();try{return t.asText().trim()}finally{t.destroy()}}finally{p.destroy()}}
