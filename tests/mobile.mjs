// Run against the shipped WebView assets in Chromium; no Android build.
import {createServer} from 'node:http';import fs from 'node:fs/promises';import path from 'node:path';import {fileURLToPath} from 'node:url';import {createRequire} from 'node:module';import assert from 'node:assert/strict';
import {loupeFlow} from './loupe-flow.mjs';
import {estimateFlow} from './estimate-flow.mjs';
import {appearanceFlow} from './appearance-flow.mjs';
import {layoutFlow} from './layout-flow.mjs';
import {mu,save} from '../app/src/main/assets/engine.js';import {fixture} from './fixtures.mjs';
const require=createRequire(import.meta.url),{chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright');
const project=fileURLToPath(new URL('../',import.meta.url)),root=path.join(project,'app/src/main/assets'),out=path.join(project,'docs');
const server=createServer(async(req,res)=>{try{const p=path.resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname));if(!p.startsWith(root+path.sep))throw Error();const data=await fs.readFile(p);res.writeHead(200,{'Content-Type':({'.js':'application/javascript','.mjs':'application/javascript','.wasm':'application/wasm','.svg':'image/svg+xml','.css':'text/css','.html':'text/html'})[path.extname(p)]||'application/octet-stream'});res.end(data);}catch{res.writeHead(404);res.end();}});
await new Promise(ok=>server.listen(0,'127.0.0.1',ok));let browser;
function study(){const d=new mu.PDFDocument(),serif=d.addSimpleFont(new mu.Font('Times-Bold')),sans=d.addSimpleFont(new mu.Font('Helvetica'));const colors=['0.21 0.37 0.28','0.49 0.32 0.21','0.26 0.34 0.40','0.36 0.42 0.26'];for(let i=0;i<4;i++){let t=(s,x,y,font,size)=>'BT /'+font+' '+size+' Tf '+x+' '+y+' Td ('+s+') Tj ET\n';let cmd='0.98 0.97 0.92 rg 0 0 250 338 re f '+colors[i]+' rg '+t('FIELD NOTES    /    0'+(i+1),18,309,'B',9)+t(['Herbarium','Leaf Atlas','Observations','Index'][i],18,269,'A',28)+t('BOTANICAL COLLECTION',18,246,'B',8);
 if(i===0){cmd+='0.78 0.83 0.70 rg 18 67 214 160 re f 0.25 0.40 0.28 rg ';for(let j=0;j<6;j++){let x=65+j*6,y=80+j*18;cmd+=x+' '+y+' m '+(x-23)+' '+(y+10)+' '+(x-35)+' '+(y+25)+' '+(x-31)+' '+(y+40)+' c '+(x-4)+' '+(y+25)+' '+(x+2)+' '+(y+9)+' '+x+' '+y+' c f ';cmd+=x+' '+y+' m '+(x+13)+' '+(y+11)+' '+(x+29)+' '+(y+14)+' '+(x+40)+' '+(y+14)+' c '+(x+29)+' '+(y+2)+' '+(x+15)+' '+(y-1)+' '+x+' '+y+' c f ';}}
 else if(i===1){for(let j=0;j<6;j++){let x=22+(j%2)*100,y=75+Math.floor(j/2)*49;cmd+='0.86 0.85 0.76 rg '+x+' '+y+' 90 42 re f '+colors[i]+' rg '+t('Fig. '+(j+1),x+8,y+13,'A',14);}}
 else{for(let j=0;j<12;j++){cmd+=(j%4===0?colors[i]:'0.69 0.70 0.63')+' rg 18 '+(218-j*12)+' '+(j%3===0?125:192)+' '+(j%4===0?4:2)+' re f ';}}
 cmd+=colors[i]+' rg '+t('ARCHIVE   /   DECEMBER',18,27,'B',7)+t('0'+(i+1),212,27,'A',12);
 d.insertPage(-1,d.addPage([0,0,250,338],0,{Font:{A:serif,B:sans}},cmd));}let data=save(d);d.destroy();return Buffer.from(data);}
try{
 browser=await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{})});
 if(process.env.FOLIO_ONLY_ESTIMATE){await estimateFlow(browser,'http://127.0.0.1:'+server.address().port+'/index.html');}else if(process.env.FOLIO_ONLY_LOUPE){await loupeFlow(browser,'http://127.0.0.1:'+server.address().port+'/index.html',out,study());}else if(process.env.FOLIO_ONLY_APPEARANCE){await appearanceFlow(browser,'http://127.0.0.1:'+server.address().port+'/index.html',out);}else{
 const ctx=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:1,isMobile:true,hasTouch:true,locale:'zh-CN',acceptDownloads:true});const page=await ctx.newPage();page.setDefaultTimeout(12000);
 page.on('requestfailed',r=>console.error(r.url(),r.failure()));page.on('worker',w=>w.on('console',msg=>console.log('worker',msg.text())));page.on('pageerror',e=>console.error('pageerror',e.message));page.on('console',m=>{if(m.type()==='error'&&!m.text().includes('404'))console.error('console:',m.text().slice(0,500))});
 await page.goto('http://127.0.0.1:'+server.address().port+'/index.html');await page.locator('#first').waitFor();if(!process.env.FOLIO_ONLY_LAYOUT){await page.screenshot({path:path.join(out,'01-开始.png')});
 await page.locator('#picker').setInputFiles([{name:'植物标本图册.pdf',mimeType:'application/pdf',buffer:study()},{name:'附录.pdf',mimeType:'application/pdf',buffer:Buffer.from(fixture(2))}]);
 await page.waitForFunction(()=>document.querySelectorAll('.tile img[src]').length===6);await page.locator('.tile').nth(0).click();await page.locator('.tile').nth(2).click();await page.waitForFunction(()=>!document.querySelector('#notice').textContent);await page.screenshot({path:path.join(out,'02-页面工作台.png')});
 await page.click('#del');assert.equal(await page.locator('.tile').count(),4);await page.click('#undo');assert.equal(await page.locator('.tile').count(),6);
 await page.locator('.tile').nth(1).click();await page.click('#turn');await page.click('#move');await page.locator('#sheet input').fill('1');await page.locator('#sheet form button').click();await page.waitForFunction(()=>document.querySelector('.tile')?.getAttribute('aria-label').includes('图册 · 2'));assert.match(await page.locator('.tile').first().getAttribute('aria-label'),/图册 · 2/);
 await page.click('[data-tab="export"]');await page.getByRole('button',{name:'均衡 150 ppi'}).click();await page.evaluate(()=>{new MutationObserver(()=>{if(document.querySelector('#notice').textContent)console.log('NOTICE: '+document.querySelector('#notice').textContent)}).observe(document.querySelector('#notice'),{childList:true})});page.on('console',m=>{if(m.text().startsWith('NOTICE:'))console.log(m.text())});let download=page.waitForEvent('download');await page.click('#save');let dl=await download;const d=new mu.PDFDocument(new Uint8Array(await fs.readFile(await dl.path())));assert.equal(d.countPages(),6);d.destroy();
 await page.selectOption('#mode','fixed');await page.fill('#value','2');download=page.waitForEvent('download');await page.click('#save');dl=await download;assert.match(dl.suggestedFilename(),/zip$/);
 const zip=require(process.env.JSZIP_PATH||'jszip');const z=await zip.loadAsync(await fs.readFile(await dl.path()));assert.equal(Object.keys(z.files).length,3);for(let f of Object.values(z.files)){let part=new mu.PDFDocument(await f.async('uint8array'));assert.equal(part.countPages(),2);part.destroy();}
 await page.reload();await page.waitForFunction(()=>document.querySelectorAll('.tile').length===6);assert.match(await page.locator('.tile').first().getAttribute('aria-label'),/图册 · 2/);
 // Exercise the dedicated handle with real touch events, not synthetic click handlers.
 const touch=await ctx.newCDPSession(page);const handle=await page.locator('.tile').nth(0).locator('.grip').boundingBox(),dst=await page.locator('.tile').nth(1).boundingBox();
 const x=handle.x+10,y=handle.y+10,X=dst.x+dst.width*.76,Y=dst.y+dst.height*.4;
 await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});await touch.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:X,y:Y}]});await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await page.waitForFunction(()=>document.querySelector('.tile')?.getAttribute('aria-label').includes('图册 · 1'));
 await page.setViewportSize({width:320,height:640});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await page.click('#layout');await page.getByRole('button',{name:'插入空白页',exact:true}).click();await page.getByRole('button',{name:'应用',exact:true}).click();await page.waitForFunction(()=>document.querySelectorAll('.tile').length===7);
 console.log('通过：导入、双选、删除撤销、旋转移页、压缩预览、下载回读、队列 ZIP 三分册、恢复和 320px 视口。');
}
 const clean=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,acceptDownloads:true});const layoutPage=await clean.newPage();layoutPage.setDefaultTimeout(12000);await layoutPage.goto(page.url());await layoutFlow(layoutPage);
 if(!process.env.FOLIO_ONLY_LAYOUT){await estimateFlow(browser,page.url());await appearanceFlow(browser,page.url(),out);await loupeFlow(browser,page.url(),out,study());}
 }
}finally{if(browser)await browser.close();await new Promise(ok=>server.close(ok));}
