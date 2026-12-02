import assert from 'node:assert/strict';import path from 'node:path';
export async function loupeFlow(browser,base,out,pdf){
 const ctx=await browser.newContext({viewport:{width:320,height:690},deviceScaleFactor:2,isMobile:true,hasTouch:true});const p=await ctx.newPage();
 try{await p.goto(base);await p.locator('#picker').setInputFiles({name:'植物标本图册.pdf',mimeType:'application/pdf',buffer:pdf});await p.waitForFunction(()=>document.querySelectorAll('.tile img[src]').length===4);await p.locator('.tile').nth(1).click();await p.getByRole('button',{name:'放大查看第 1 页',exact:true}).click();await p.waitForFunction(()=>document.querySelector('#loupe .detail')?.dataset.render);
 const cdp=await ctx.newCDPSession(p),stage=await p.locator('.inspect-stage').boundingBox(),cx=stage.x+stage.width/2,cy=stage.y+stage.height/2;
 const send=(type,pts)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:pts.map(([x,y],id)=>({x,y,id}))});
 const pos=()=>p.locator('.inspect-paper').evaluate(e=>({x:new DOMMatrix(getComputedStyle(e).transform).m41,y:new DOMMatrix(getComputedStyle(e).transform).m42,w:e.offsetWidth}));
 const z=()=>p.locator('[data-act=reset]').textContent();
 await send('touchStart',[[cx-22,cy],[cx+22,cy]]);await send('touchMove',[[cx-55,cy],[cx+55,cy]]);await send('touchEnd',[]);assert.equal(await z(),'250%');const old=await pos();await send('touchStart',[[cx,cy]]);await send('touchMove',[[cx+36,cy-41]]);await send('touchEnd',[]);const moved=await pos();assert.ok(moved.x-old.x>30&&old.y-moved.y>34);
 await p.waitForTimeout(180);await p.waitForFunction(()=>{let i=document.querySelector('#loupe .detail'),s=document.querySelector('.inspect-stage');return i?.naturalWidth>s.clientWidth*1.8&&parseFloat(i.style.width)<75});
 await p.screenshot({path:path.join(out,'06-局部放大.png')});
 await p.click('[data-act=reset]');assert.equal(await z(),'100%');
 for(let n=0;n<2;n++){await send('touchStart',[[cx+26,cy-18]]);await send('touchEnd',[])}assert.equal(await z(),'300%');
 await p.click('[data-act=next]');assert.equal(await z(),'100%');assert.match(await p.locator('.inspect-pos').textContent(),/2 \/ 4/);
 await p.evaluate(()=>window.folioBack());await p.waitForFunction(()=>!document.querySelector('#loupe'));assert.equal(await p.locator('.tile[aria-pressed=true]').count(),1);assert.match(await p.locator('.tile[aria-pressed=true]').getAttribute('aria-label'),/第 2 页/);
 await p.click('#layout');await p.getByRole('button',{name:'放大预览',exact:true}).click();await p.click('[data-act=plus]');assert.equal(await z(),'150%');await p.evaluate(()=>window.folioBack());assert.equal(await z(),'100%');assert.ok(await p.locator('#loupe').isVisible());await p.click('[data-act=close]');
 console.log('通过：缩略图直接进入、双指 2.5×、拖动、双击 3×、高清局部重绘、切页、返回保留选区。');
 }finally{await ctx.close()}
}