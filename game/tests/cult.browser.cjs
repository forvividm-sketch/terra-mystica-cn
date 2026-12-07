'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs');
const {pathToFileURL,fileURLToPath}=require('node:url');
let chromium;
try { ({chromium}=require('playwright')); }
catch(e){ if(e.code!=='MODULE_NOT_FOUND'||!process.env.APPDATA) throw e; ({chromium}=require(path.join(process.env.APPDATA,'npm/node_modules/playwright'))); }
const entry=pathToFileURL(path.resolve(process.argv[2]||path.join(__dirname,'../slices/frontier-v2/index.html'))).href;
const captures=process.argv[3]&&path.resolve(process.argv[3]);
const saved=p=>p.evaluate(()=>localStorage.getItem('tm.frontier.v2'));
const slot=(p,element,number)=>p.locator('#cultBoard [data-order="'+element+'"] [data-slot="'+number+'"]');
async function returnTurn(p){
  for(let i=0;i<12;i++){
    await p.waitForFunction(()=>!document.querySelector('#pass').hidden||!document.querySelector('#decline').hidden);
    if(await p.locator('#pass').isVisible())return;
    await p.locator('#decline').click();
  }
  throw Error('No human action after leech');
}
async function layout(p,width){
  await p.setViewportSize({width,height:900});
  await p.locator('#cultSection').scrollIntoViewIfNeeded();
  const sizes=await p.evaluate(()=>({
    viewport:document.documentElement.clientWidth,total:document.documentElement.scrollWidth,
    controls:[...document.querySelectorAll('#cultBoard button,#cultApply')].map(b=>{
      const r=b.getBoundingClientRect();return [r.left,r.right,r.width,r.height];
    })
  }));
  assert.ok(sizes.total<=sizes.viewport+1,'horizontal page overflow');
  for(const [left,right,w,h] of sizes.controls)assert.ok(left>=0&&right<=sizes.viewport+1&&w>=34&&h>=30,'clipped or too small');
  if(captures){fs.mkdirSync(captures,{recursive:true});await p.locator('#cultSection').screenshot({path:path.join(captures,'cult-board-'+width+'.png')});}
}
async function roomCheck(browser){
  const root=path.resolve(path.dirname(fileURLToPath(entry)),'../..');
  const {startRoom}=require(path.join(root,'lan/host.cjs'));
  const room=await startRoom({bind:'127.0.0.1',port:0,gameRoot:root}),ctxs=[],problems=[];
  try{
    async function player(width){
      const ctx=await browser.newContext({viewport:{width,height:900}});ctxs.push(ctx);
      const p=await ctx.newPage();p.setDefaultTimeout(9000);
      p.on('pageerror',e=>problems.push(e.message));p.on('dialog',d=>d.accept());
      await p.goto(room.localUrl);await p.locator('#lanDialog[open]').waitFor();return p;
    }
    async function post(p,route,act){
      const response=p.waitForResponse(r=>new URL(r.url()).pathname==='/api/'+route && r.request().method()==='POST');
      await act();const res=await response;assert.equal(res.status(),200);return res.json();
    }
    const sync=(p,state)=>p.waitForFunction(n=>document.querySelector('#moves').textContent==='行动 '+n&&!document.querySelector('#lanDialog').open,state.actions.length);
    const host=await player(1440),{code}=await post(host,'host',()=>host.locator('#hostRoom').click());
    await post(host,'config',()=>host.locator('select[data-seat="desert"]').selectOption('closed'));
    const guest=await player(320);await guest.locator('#joinCode').fill(code);
    await post(guest,'join',()=>guest.locator('#joinRoom').click());
    let {state}=await post(host,'start',()=>host.locator('#startRoom').click());
    async function act(p,click){await sync(p,state);({state}=await post(p,'action',click));}
    await act(host,()=>host.locator('[data-power=priest]').click());
    await act(guest,async()=>{await guest.locator('#convertChoice').selectOption('power-priest');await guest.locator('#convertApply').click();});
    await sync(host,state);assert.equal(await slot(host,'air',0).isDisabled(),true,'out of turn, despite owning a priest');
    await act(guest,async()=>{await slot(guest,'air',0).click();await guest.locator('#cultApply').click();});
    await sync(host,state);await sync(guest,state);
    for(const p of [host,guest]){
      assert.equal(await slot(p,'air',0).getAttribute('data-owner'),'engineers');
      assert.equal(await slot(p,'air',0).isDisabled(),true,'the first seat stays occupied');
    }
    await host.reload();await sync(host,state);assert.equal(await slot(host,'air',0).isDisabled(),true);
    await act(host,async()=>{await slot(host,'air',1).click();await host.locator('#cultApply').click();});
    await sync(guest,state);
    for(const p of [host,guest]){
      assert.equal(await slot(p,'air',1).getAttribute('data-owner'),'witches');
      assert.deepEqual(await p.locator('#logList li').allTextContents(),state.log);
    }
    assert.deepEqual(problems,[]);
    console.log('PASS two LAN browsers: turn ownership, permanent public seat, refresh, remaining +2 choice and matching logs.');
  }finally{for(const ctx of ctxs)await ctx.close();await room.close();}
}
(async()=>{
  const b=await chromium.launch({headless:true});
  try{
    const ctx=await b.newContext({offline:true,viewport:{width:1440,height:900}}),p=await ctx.newPage(),issues=[];
    p.setDefaultTimeout(6500);p.on('pageerror',e=>issues.push(e.message));p.on('requestfailed',r=>issues.push(r.url()));
    p.on('request',r=>{if(/^https?:/.test(r.url()))issues.push('Unexpected network request');});
    p.on('dialog',d=>d.accept());
    await p.goto(entry);await p.locator('#difficulty').selectOption('easy');
    assert.equal(await p.locator('#cultBoard [data-order]').count(),4);
    assert.equal(await slot(p,'air',0).isDisabled(),true);
    await p.locator('#publicPowers [data-power=priest]').click();await returnTurn(p);
    const balance=p.locator('[data-faction=witches] .priest-stock'), air=p.locator('[data-faction=witches] [data-cult=air] b');
    assert.match(await balance.innerText(),/手中 1.*供应 6.*常驻 0/);
    const origin=await saved(p);
    await slot(p,'air',0).click();assert.equal(await saved(p),origin);
    assert.equal(await slot(p,'air',0).getAttribute('aria-pressed'),'true');
    await layout(p,320);await layout(p,1440);
    await p.locator('#cultCancel').click();assert.equal(await saved(p),origin);
    await slot(p,'air',0).click();await p.locator('#cultAfter').check();await p.locator('#cultApply').click();
    await p.waitForFunction(()=>document.querySelector('#actionTitle').textContent.includes('行动后兑换'));
    assert.equal(await air.innerText(),'5');assert.equal(await slot(p,'air',0).getAttribute('data-owner'),'witches');
    assert.match(await balance.innerText(),/手中 0.*供应 6.*常驻 1/);
    assert.deepEqual(await p.locator('[data-faction=witches] [data-bowl]').allTextContents(),['Ⅰ · 2','Ⅱ · 8','Ⅲ · 2']);
    const next=await saved(p);await p.reload();assert.equal(await saved(p),next);
    assert.equal(await slot(p,'air',0).getAttribute('data-owner'),'witches');
    await p.locator('#undo').click();assert.equal(await saved(p),origin);
    await slot(p,'air','return').click();await p.locator('#cultAfter').check();await p.locator('#cultApply').click();
    assert.equal(await air.innerText(),'3');assert.equal(await slot(p,'air',0).getAttribute('data-owner'),'');
    assert.match(await balance.innerText(),/手中 0.*供应 7.*常驻 0/);
    assert.deepEqual(issues,[]);
    console.log('PASS offline public order, cumulative power, priest supply, return, preview/cancel/reload/undo and 320/1440 layouts.');
    await ctx.close();
    await roomCheck(b);
  }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
