import assert from 'node:assert/strict';
import path from 'node:path';
import {fixture} from './fixtures.mjs';

export async function appearanceFlow(browser,base,out){
 const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,colorScheme:'dark',locale:'zh-CN'});
 const page=await ctx.newPage();
 try{
 await page.goto(base);await page.waitForFunction(()=>document.documentElement.dataset.scheme==='dark');
 await page.locator('#picker').setInputFiles({name:'论文图版与扫描记录.pdf',mimeType:'application/pdf',buffer:Buffer.from(fixture(4))});
 await page.waitForFunction(()=>document.querySelectorAll('.tile img[src]').length===4);await page.click('.tile');await page.waitForFunction(()=>!document.querySelector('#notice').textContent);
 for(const width of [320,360,390,412]){
  await page.setViewportSize({width,height:844});await page.click('[data-tab=pages]');await lines(page,['.brand strong','.heading h1','#count','#selection','.tools button','#selectionbar button']);
  if(width===390)await page.screenshot({path:path.join(out,'04-暗色工作台.png')});
  assert.ok(await page.locator('#add').evaluate(e=>{const c=getComputedStyle(e);return c.backgroundColor==='rgb(160, 214, 186)'&&c.color==='rgb(17, 43, 32)'}),'暗色主操作对比度');
  await page.click('#layout');await lines(page,['#sheetTitle','.menu button']);await page.click('#close');
  await page.click('[data-tab=export]');await lines(page,['#levels button','#levels button small','#save','summary']);
  assert.equal(await page.locator('#levels button').evaluateAll(bs=>new Set(bs.map(b=>Math.round(b.getBoundingClientRect().top))).size),1);
  assert.ok(await page.locator('#levels').evaluate(e=>e.scrollWidth<=e.clientWidth+1),'default-size presets clipped');
  if(width===390)await page.screenshot({path:path.join(out,'05-暗色导出.png')});
 }
 await page.emulateMedia({colorScheme:'light'});await page.waitForFunction(()=>document.documentElement.dataset.scheme==='light');
 await page.emulateMedia({colorScheme:'dark'});await page.waitForFunction(()=>document.documentElement.dataset.scheme==='dark');
 await page.setViewportSize({width:320,height:680});await page.addStyleTag({content:':root{font-size:21px}'});await lines(page,['#levels button','#levels button small','#save']);
 // Exercise the external URI-to-File handoff separately from Chromium's picker.
 await page.route('**/incoming/test-doc',r=>r.fulfill({contentType:'application/octet-stream',body:Buffer.from(fixture(2))}));
 await page.evaluate(async()=>{let pending=true;window.FolioFiles={sharedFiles:()=>JSON.stringify(pending?[{key:'test-doc',type:'application/pdf',name:'外部材料.pdf'}]:[]),finishImport:k=>{if(k==='test-doc')pending=false}};await window.importSharedFiles()});
 assert.equal(await page.locator('.tile').count(),6);
 console.log('通过：320/360/390/412 px 单行布局、五档同排、放大文字、深浅即时切换及外部文件导入。');
 }finally{await ctx.close()}
}

async function lines(page,selectors){
 const issues=await page.evaluate(selectors=>{
  const errors=[];
  for(const css of selectors)for(const el of document.querySelectorAll(css)){
    if(!el.getClientRects().length)continue;
    for(const text of el.childNodes){if(text.nodeType!==3||!text.textContent.trim())continue;
      let r=document.createRange();r.selectNodeContents(text);let lines=new Set([...r.getClientRects()].filter(r=>r.width>.3).map(r=>Math.round(r.top)));
      if(lines.size>1)errors.push(css+': '+text.textContent+' 换行');}
    if(el.scrollWidth>el.clientWidth+1)errors.push(css+': 内容溢出');
  }
  if(document.documentElement.scrollWidth>innerWidth+1)errors.push('整页溢出');return errors;
 },selectors);assert.deepEqual(issues,[]);
}