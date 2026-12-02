import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {mu} from '../app/src/main/assets/engine.js';

export async function layoutFlow(page){
 const webp=await page.evaluate(async()=>{let c=document.createElement('canvas');c.width=80;c.height=40;let g=c.getContext('2d');g.fillStyle='#435f45';g.fillRect(0,0,80,40);return (await new Promise(ok=>c.toBlob(b=>b.arrayBuffer().then(a=>ok([...new Uint8Array(a)])),'image/webp')))});
 await page.locator('#picker').setInputFiles({name:'标本.webp',mimeType:'image/webp',buffer:Buffer.from(webp)});await page.waitForFunction(()=>document.querySelectorAll('.tile img[src]').length===1);
 await page.click('.tile');await page.click('#layout');await page.getByRole('button',{name:'裁剪边缘',exact:true}).click();
 await page.getByLabel('左边距（%）').fill('10');await page.getByLabel('右边距（%）').fill('10');await page.getByRole('button',{name:'应用到选中页'}).click();
 await page.click('#layout');await page.getByRole('button',{name:'自定分割线',exact:true}).click();await page.getByLabel('分割位置（%）').fill('35');await page.getByRole('button',{name:'应用到选中页'}).click();
 await page.waitForFunction(()=>document.querySelectorAll('.tile').length===2);await page.click('[data-tab="export"]');let pending=page.waitForEvent('download');await page.click('#save');let dl=await pending;let doc=new mu.PDFDocument(new Uint8Array(await fs.readFile(await dl.path())));
 try{assert.equal(doc.countPages(),2);for(const [i,share] of [.35,.65].entries()){let pg=doc.loadPage(i);try{let b=pg.getBounds();assert.ok(Math.abs(b[2]-b[0]-841.89*.8*share)<.05);assert.ok(Math.abs(b[3]-b[1]-595.276)<.05);}finally{pg.destroy()}}}finally{doc.destroy()}
 console.log('通过：WebP 图片导入、可视裁剪、自定分割线、导出尺寸回读。');
}