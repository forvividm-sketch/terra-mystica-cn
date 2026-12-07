'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {startRoom}=require('../lan/host.cjs');
const game=require('../slices/frontier-v2/model.js');
let chromium;
try { ({chromium}=require('playwright')); }
catch(error) {
  if(error.code!=='MODULE_NOT_FOUND'||!process.env.APPDATA) throw error;
  ({chromium}=require(path.join(process.env.APPDATA,'npm/node_modules/playwright')));
}
const root=path.resolve(__dirname,'..');
const entry=pathToFileURL(path.join(root,'slices/frontier-v2/index.html')).href;
const rate=(p,id='witches')=>p.locator('[data-faction="'+id+'"] [data-dig-rate]');
const exchange=p=>p.locator('#convertChoice').selectOption('power-priest').then(()=>p.locator('#convertApply').click());
const land=(p,id)=>p.locator('[data-cell="'+id+'"]');
async function preview(p,workers){
  await land(p,'A3').click();
  await p.locator('#choice').selectOption({label:'改造并建住宅'});
  assert.match(await p.locator('#actionDetail').innerText(),new RegExp('2 钱币、'+workers+' 工人'));
}
async function offline(browser){
  const context=await browser.newContext({offline:true}),p=await context.newPage(),errors=[];
  try{
    p.setDefaultTimeout(7500);
    p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());
    p.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url());});
    await p.goto(entry);await p.locator('#difficulty').selectOption('easy');
    assert.equal(await rate(p).getAttribute('data-dig-rate'),'3');
    assert.ok(await p.locator('#digRateApply').isDisabled());await preview(p,4);
    for(const width of [320,1440]){
      await p.setViewportSize({width,height:900});
      const fits=await p.evaluate(()=>{
        const w=document.documentElement.clientWidth;
        return document.documentElement.scrollWidth<=w+1 &&
          ['digRateApply','digRateQuote'].every(id=>{
            const r=document.getElementById(id).getBoundingClientRect();return r.width>0&&r.left>=0&&r.right<=w+1;
          });
      });
      assert.ok(fits,'Upgrade controls fit '+width);
    }
    await exchange(p);await p.locator('#afterChoice').check();await p.locator('#digRateApply').click();
    await p.reload();await p.getByRole('heading',{name:'行动后兑换',exact:true}).waitFor();
    assert.equal(await rate(p).getAttribute('data-dig-rate'),'2');
    assert.match(await p.locator('#logList').innerText(),/6 分/);
    await p.locator('#undo').click();await preview(p,4);
    assert.equal(await rate(p).getAttribute('data-dig-rate'),'3');
    const old={version:8,scenario:'frontier-two-rounds',order:['witches','engineers'],actions:[]};
    await p.evaluate(game=>localStorage.setItem('tm.frontier.v2',JSON.stringify({difficulty:'easy',game:JSON.stringify(game)})),old);
    await p.reload();await preview(p,4);
    assert.equal(await rate(p).count(),0);assert.equal(await p.locator('#digRateField').isVisible(),false);
    assert.equal(await p.locator('#shippingField').isVisible(),true);
    assert.deepEqual(errors,[]);console.log('PASS offline dig rate: payment gate, pending exchange, reload, undo, v8 price and 320/1440.');
  }finally{await context.close();}
}
async function network(browser,legacy=false){
  const model=legacy ? {...game,initial(order){
    return game.decode(JSON.stringify({version:8,scenario:'frontier-two-rounds',order,actions:[]}));
  }} : game;
  const room=await startRoom({bind:'127.0.0.1',port:0,gameRoot:root,model}),contexts=[],errors=[];
  try{
    async function open(width){
      const context=await browser.newContext({viewport:{width,height:900}});contexts.push(context);
      const p=await context.newPage();p.setDefaultTimeout(8500);p.on('dialog',d=>d.accept());p.on('pageerror',e=>errors.push(e.message));
      await p.goto(room.localUrl);await p.locator('#lanDialog[open]').waitFor();return p;
    }
    async function post(p,name,click){
      const res=p.waitForResponse(r=>new URL(r.url()).pathname==='/api/'+name && r.request().method()==='POST');
      await click();const r=await res;assert.equal(r.status(),200);return r.json();
    }
    const host=await open(1440),{code}=await post(host,'host',()=>host.locator('#hostRoom').click());
    await post(host,'config',()=>host.locator('select[data-seat="desert"]').selectOption('closed'));
    const guest=await open(320);
    await guest.locator('#joinCode').fill(code);await post(guest,'join',()=>guest.locator('#joinRoom').click());
    let {state}=await post(host,'start',()=>host.locator('#startRoom').click());
    const sync=p=>p.waitForFunction(n=>!document.querySelector('#lanDialog').open && document.querySelector('#moves').textContent==='行动 '+n,state.actions.length);
    async function act(p,click){await sync(p);({state}=await post(p,'action',click));}
    if(legacy){
      await sync(host);await sync(guest);await preview(host,4);
      for(const p of [host,guest]){
        assert.equal(await rate(p).count(),0);assert.equal(await p.locator('#digRateField').isVisible(),false);
      }
      assert.ok(await host.locator('#shippingField').isVisible());assert.deepEqual(errors,[]);
      console.log('PASS v8 room snapshot: both clients keep the old three-worker rate without the new action.');return;
    }
    await act(host,()=>exchange(host));await act(host,()=>host.locator('#digRateApply').click());
    await sync(guest);assert.equal(await rate(guest).getAttribute('data-dig-rate'),'2');
    assert.equal(await rate(guest,'engineers').getAttribute('data-dig-rate'),'3');
    await guest.reload();await act(guest,()=>guest.locator('#pass').click());await sync(host);
    await preview(host,3);const {workers,coins}=state.players.witches;
    await act(host,()=>host.locator('#perform').click());await sync(guest);
    assert.equal(state.players.witches.workers,workers-3);assert.equal(state.players.witches.coins,coins-2);
    assert.equal(await land(guest,'A3').getAttribute('data-owner'),'witches');
    assert.deepEqual(await guest.locator('#logList li').allTextContents(),state.log);
    assert.deepEqual(errors,[]);console.log('PASS two LAN clients: independent rates, refresh, quoted and charged discounted transform plus dwelling, identical logs.');
  }finally{for(const c of contexts)await c.close();await room.close();}
}
(async()=>{const browser=await chromium.launch();try{await offline(browser);await network(browser);await network(browser,true);}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
