import test from 'node:test';import assert from 'node:assert/strict';
import {encode,exportParts,settings} from '../app/src/main/assets/output.js';
import {mu,sources,loadSource,save} from '../app/src/main/assets/engine.js';import {input,textOf,fixture} from './fixtures.mjs';
import {megabytesToBytes} from '../app/src/main/assets/model.js';
test('目标 MB 边界精确到字节',()=>{
 assert.equal(megabytesToBytes(0.000249),249);
 assert.equal(megabytesToBytes(0.0002499),249);
 assert.equal(megabytesToBytes(0.000001),1);
});
const opts={mode:'single',level:'lossless'};
function widths(doc){let a=[];for(let i=1;i<doc.countObjects();i++){let ref=doc.newIndirect(i);if(ref.get('Subtype').asName()==='Image')a.push(ref.get('Width').asNumber());}return a;}
test('原页矢量文字、同图多处使用与四档实测像素',async()=>{let a=input('photos',2,true),series=[];for(let [name,expected] of [['lossless',1000],['high',417],['balanced',208],['compact',133]]){let r=await encode(a,{...opts,level:name});let d=new mu.PDFDocument(r.bytes);try{assert.ok(widths(d).includes(expected),name+': '+widths(d)+'; '+r.notes);assert.equal(textOf(d,1),'SAMPLE 2');assert.ok(r.bytes.length<=r.baseline);series.push(r.bytes.length);}finally{d.destroy()}}console.log('四档字节数：',series.join(' / '));assert.ok(series[0]>series[1]&&series[1]>series[2]&&series[2]>series[3]);});
test('按实际大小拆分，单页超限时明确失败',async()=>{let a=input('split',5);let one=await encode(a.slice(0,1),opts);let two=await encode(a.slice(0,2),opts);let cap=two.bytes.length;const outs=await exportParts(a,{...opts,mode:'size',value:cap/1e6});assert.equal(outs.reduce((s,o)=>s+o.pages,0),5);assert.ok(outs.every(o=>o.bytes.length<=cap));await assert.rejects(()=>exportParts(a,{...opts,mode:'size',value:(one.bytes.length-10)/1e6}),/第 1 页单独/);});
test('线性化、密码、结构修复、文档元数据清理',async()=>{let a=input('protect',2);let r=await encode(a,{...opts,metadata:true,clean:true,subset:true,linear:true,repair:true,password:'read-PDF'});const head=new TextDecoder().decode(r.bytes.slice(0,800));assert.match(head,/Linearized/);const d=new mu.PDFDocument(r.bytes);assert.equal(d.needsPassword(),true);assert.ok(d.authenticatePassword('read-PDF'));assert.equal(d.countPages(),2);d.destroy();assert.throws(()=>loadSource('locked','locked.pdf',r.bytes),/PASSWORD/);loadSource('locked','locked.pdf',r.bytes,'read-PDF');await assert.rejects(()=>encode(a.map(c=>({...c,node:{...c.node,sid:'locked'}})),opts),/输出打开密码/);});
test('仅可见画面移除文本层，普通压缩保留文本',async()=>{const a=input('privacy',1),r=await encode(a,{...opts,hidden:true});let d=new mu.PDFDocument(r.bytes);assert.equal(textOf(d,0),'');assert.ok(widths(d).length);d.destroy();});
test('自定义参数拒绝空值及无效阈值',()=>{assert.throws(()=>settings({level:'custom',dpi:300,threshold:200,quality:80}));assert.throws(()=>settings({level:'custom',dpi:100,threshold:'',quality:80}));assert.deepEqual(settings({level:'custom',dpi:'150',threshold:'225',quality:'78'}),[225,150,78]);});
