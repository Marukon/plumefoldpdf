import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {createRequire} from 'node:module';
import {fixture} from './fixtures.mjs';

export async function estimateFlow(browser,url){
 const context=await browser.newContext({viewport:{width:320,height:760},colorScheme:'dark',isMobile:true,hasTouch:true,acceptDownloads:true});
 const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 page.setDefaultTimeout(20000);
 const measured=async()=>{await page.waitForSelector('#estimate[data-bytes]');return Number(await page.locator('#estimate').getAttribute('data-bytes'));};
 const save=async()=>{const event=page.waitForEvent('download');await page.click('#save');return fs.readFile(await (await event).path());};
 const level=name=>page.locator('#levels').getByRole('button',{name:new RegExp('^'+name)}).click();
 try{
  await page.goto(url);
  await page.locator('#picker').setInputFiles({name:'双页图册.pdf',mimeType:'application/pdf',buffer:Buffer.from(fixture(2,true))});
  await page.locator('#manageSources').waitFor();
  assert.equal(await page.locator('#manageSources').innerText(),'管理来源 ▾');
  const colors=()=>page.locator('#manageSources').evaluate(b=>{const s=getComputedStyle(b);return [s.color,s.backgroundColor]});
  assert.deepEqual(await colors(),['rgb(17, 43, 32)','rgb(160, 214, 186)']);
  await page.evaluate(()=>{window.FolioFiles={isNight:()=>true,systemPalette:()=>JSON.stringify({green:'#b4caff','on-accent':'#122d56'})};updatePlumeTheme()});
  assert.deepEqual(await colors(),['rgb(18, 45, 86)','rgb(180, 202, 255)']);
  await page.evaluate(()=>{delete window.FolioFiles;updatePlumeTheme()});
  if(process.env.FOLIO_SOURCE_SCREEN)await page.screenshot({path:process.env.FOLIO_SOURCE_SCREEN});
  await page.click('[data-tab=export]');const original=await measured();
  await level('高清');await level('均衡');const balanced=await measured();assert.ok(original>balanced);
  await level('无损');await page.click('#budgetPanel summary');await page.fill('#budget','0.02');await page.click('#suggest');
  await page.waitForSelector('#applyAdvice:visible');assert.match(await page.locator('#advice').innerText(),/推荐：均衡/);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  if(process.env.FOLIO_ESTIMATE_SCREEN){await page.locator('#budget').blur();await page.locator('#budgetPanel').locator('..').screenshot({path:process.env.FOLIO_ESTIMATE_SCREEN});}
  await page.click('#applyAdvice');assert.equal(await measured(),balanced);
  assert.match(await page.locator('#levels [aria-pressed=true]').innerText(),/均衡/);
  assert.equal((await save()).length,balanced);
  await page.fill('#budget','0.000001');await page.click('#suggest');await page.waitForFunction(()=>document.querySelector('#advice').textContent.includes('未达目标'));
  await page.selectOption('#mode','fixed');await page.fill('#value','1');const total=await measured();
  assert.match(await page.locator('#estimate').innerText(),/2 份合计/);
  const zip=createRequire(import.meta.url)(process.env.JSZIP_PATH||'jszip'),z=await zip.loadAsync(await save());
  const lengths=await Promise.all(Object.values(z.files).map(async f=>(await f.async('uint8array')).length));
  assert.equal(total,lengths.reduce((a,b)=>a+b,0));assert.equal(Math.max(...lengths),Number(await page.locator('#estimate').getAttribute('data-max')));
  await page.fill('#budget',String((Math.max(...lengths)+2)/1e6));await page.click('#suggest');
  await page.waitForFunction(()=>document.querySelector('#advice').textContent.includes('当前档位已达标'));
  await page.selectOption('#scope','range');await page.fill('#range','2');await measured();assert.match(await page.locator('#estimate').innerText(),/1 份合计/);
  await page.selectOption('#mode','single');await page.locator('#export details.panel summary').click();
  await page.check('#metadata');await page.fill('#password','folio-test');const locked=await measured();assert.equal((await save()).length,locked);
  await page.selectOption('#mode','size');await page.fill('#value','0.025');await level('无损');
  await page.waitForFunction(()=>document.querySelector('#estimate').textContent.includes('超过'));
  await page.fill('#budget','0.025');await page.click('#suggest');await page.waitForSelector('#applyAdvice:visible');await page.click('#applyAdvice');
  assert.ok(await measured()<=25000);assert.equal(await page.locator('#password').inputValue(),'folio-test');assert.ok(await page.isChecked('#metadata'));
  await level('自定义');await page.fill('#dpi','0');await page.waitForFunction(()=>!document.querySelector('#estimate').dataset.bytes&&!document.querySelector('#estimate').textContent.includes('正在'));
  await page.fill('#dpi','100');await measured();
  assert.deepEqual(errors,[]);
  console.log('大小验证：无损 '+original+' B、均衡 '+balanced+' B、两份合计 '+total+' B；加密输出 '+locked+' B。');
 }finally{await context.close();}
}
