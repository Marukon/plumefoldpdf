import test from 'node:test';import assert from 'node:assert/strict';
import {mu,loadSource,save,dropSource,detailRegion} from '../app/src/main/assets/engine.js';
test('高清窗口对应编辑后的页面坐标，只生成所需像素',()=>{
 const d=new mu.PDFDocument();d.insertPage(-1,d.addPage([0,0,400,400],0,{},'1 0 0 rg 20 320 60 60 re f 0 0.8 0 rg 220 320 60 60 re f 0 0 1 rg 20 120 60 60 re f'));let b=save(d);d.destroy();loadSource('lens','detail.pdf',b);
 function color(node,x,y){let data=detailRegion(node,{x,y,scale:8,width:21,height:16});let im=new mu.Image(data),p=im.toPixmap();try{assert.equal(p.getWidth(),21);assert.equal(p.getHeight(),16);return [...p.getPixels().slice(0,3)]}finally{p.destroy();im.destroy()}}
 try{const src={kind:'src',sid:'lens',index:0};assert.deepEqual(color(src,40,40),[255,0,0]);assert.deepEqual(color(src,240,40),[0,204,0]);assert.deepEqual(color({kind:'crop',box:[.5,0,1,1],child:src},40,40),[0,204,0]);assert.deepEqual(color({kind:'rotate',angle:90,child:src},350,45),[255,0,0]);}finally{dropSource('lens')}
});