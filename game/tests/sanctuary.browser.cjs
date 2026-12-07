'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {startRoom}=require('../lan/host.cjs');
let chromium;
try{({chromium}=require('playwright'));}
catch(e){if(e.code!=='MODULE_NOT_FOUND'||!process.env.APPDATA)throw e;({chromium}=require(path.join(process.env.APPDATA,'npm/node_modules/playwright')));}
const root=path.resolve(__dirname,'..');
const captureDir=process.argv[2]&&path.resolve(process.argv[2]);
const entry=pathToFileURL(path.join(root,'slices/frontier-v2/index.html')).href;
const cell=p=>p.locator('[data-cell="C3"]'),stock=p=>p.locator('[data-faction="witches"] [data-sanctuary-stock]');
async function artCheck(p){
  assert.match(await cell(p).getAttribute('aria-label'),/女巫圣所/);
  assert.equal(await cell(p).locator('image.piece').evaluate(async node=>{
    const img=new Image();img.src=node.getAttribute('href');await img.decode();
    return img.naturalWidth>0 && /classic-v1\.0\.1.*green-sanctuary\.png/.test(img.src);
  }),true);
  assert.equal(await stock(p).getAttribute('data-sanctuary-stock'),'0');
}
async function offline(browser){
  const ctx=await browser.newContext({offline:true}),p=await ctx.newPage(),errors=[];
  try{
    p.on('dialog',d=>d.accept());p.on('pageerror',e=>errors.push(e.message));
    p.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url());});p.setDefaultTimeout(6500);
    await p.goto(entry);await p.locator('#difficulty').selectOption('easy');
    await cell(p).click();
    assert.match(await p.locator('#perform').innerText(),/圣所/);
    assert.match(await p.locator('#actionDetail').innerText(),/6 钱币、4 工人/);
    await p.locator('#favorSupply summary').click();assert.equal(await p.locator('#favorStock li').count(),12);
    await p.locator('#afterChoice').check();await p.locator('#perform').click();
    await p.locator('#favorChoice').waitFor();await artCheck(p);
    assert.match(await p.locator('#actionTitle').innerText(),/C3.*圣所恩惠/);
    await p.reload();await p.locator('#favorChoice').waitFor();
    for(const w of [320,1440]){
      await p.setViewportSize({width:w,height:900});
      const fits=await p.evaluate(()=>{
        const width=document.documentElement.clientWidth;
        return document.documentElement.scrollWidth<=width+1 && ['#favorChoice','#perform','[data-sanctuary-stock]'].every(s=>{
          const r=document.querySelector(s).getBoundingClientRect();return r.width>0 && r.left>=-1 && r.right<=width+1;
        });
      });assert.ok(fits,'visible controls fit at '+w);
      if(captureDir){
        require('node:fs').mkdirSync(captureDir,{recursive:true});
        await p.screenshot({path:path.join(captureDir,'sanctuary-'+w+'.png'),fullPage:true});
      }
    }
    await p.locator('#undo').click();
    assert.equal(await cell(p).getAttribute('data-building'),'temple');
    assert.equal(await stock(p).getAttribute('data-sanctuary-stock'),'1');
    await cell(p).click();await p.locator('#afterChoice').check();await p.locator('#perform').click();
    await p.locator('#favorChoice').selectOption('favor-water-2');await p.locator('#perform').click();
    await p.getByRole('button',{name:'结束本回合'}).waitFor();await artCheck(p);
    await p.evaluate(()=>localStorage.setItem('tm.frontier.v2',JSON.stringify({difficulty:'easy',
      game:JSON.stringify({version:9,scenario:'frontier-two-rounds',order:['witches','engineers'],actions:[]})})));
    await p.reload();await cell(p).click();assert.equal(await stock(p).count(),0);
    assert.ok(await p.locator('#perform').isDisabled());assert.deepEqual(errors,[]);
    console.log('PASS offline: original sanctuary sprite, favor preview, reload, undo, exchange, v9 gating, 320/1440.');
  }finally{await ctx.close();}
}
async function network(browser){
  const room=await startRoom({bind:'127.0.0.1',port:0,gameRoot:root}),clients=[],errors=[];
  try{
    async function open(width){
      const c=await browser.newContext({viewport:{width,height:900}});clients.push(c);
      const p=await c.newPage();p.setDefaultTimeout(8000);p.on('pageerror',e=>errors.push(e.message));
      await p.goto(room.localUrl);await p.locator('#lanDialog[open]').waitFor();return p;
    }
    async function post(p,route,op){
      const wait=p.waitForResponse(r=>new URL(r.url()).pathname==='/api/'+route && r.request().method()==='POST');
      await op();const r=await wait;assert.equal(r.status(),200,route);return r.json();
    }
    const host=await open(1440),{code}=await post(host,'host',()=>host.locator('#hostRoom').click());
    await post(host,'config',()=>host.locator('select[data-seat="desert"]').selectOption('closed'));
    const guest=await open(320);await guest.locator('#joinCode').fill(code);await post(guest,'join',()=>guest.locator('#joinRoom').click());
    let {state}=await post(host,'start',()=>host.locator('#startRoom').click());
    const sync=p=>p.waitForFunction(n=>document.querySelector('#moves').textContent==='行动 '+n && !document.querySelector('#lanDialog').open,state.actions.length);
    async function act(p,op){await sync(p);({state}=await post(p,'action',op));}
    await act(host,async()=>{await cell(host).click();await host.locator('#perform').click();});
    assert.equal(state.phase,'offer');await sync(guest);await artCheck(guest);
    await act(guest,()=>guest.locator('#decline').click());assert.equal(state.phase,'favor');
    await sync(guest);assert.match(await guest.locator('#actionDetail').innerText(),/C3.*圣所/);
    await host.reload();await sync(host);
    await act(host,async()=>{await host.locator('#favorChoice').selectOption('favor-earth-1');await host.locator('#perform').click();});
    for(const p of [host,guest]){
      await sync(p);await artCheck(p);assert.deepEqual(await p.locator('#logList li').allTextContents(),state.log);
    }
    assert.deepEqual(errors,[]);
    console.log('PASS two LAN clients: leech before sanctuary favor, host reload, matching stock, pieces and logs.');
  }finally{for(const c of clients)await c.close();await room.close();}
}
(async()=>{const b=await chromium.launch();try{await offline(b);await network(b);}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
