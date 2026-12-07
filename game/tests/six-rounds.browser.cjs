'use strict';
const assert=require('node:assert/strict'),path=require('node:path'),{pathToFileURL}=require('node:url');
const root=path.resolve(__dirname,'..'),rule=require('../slices/frontier-v2/model.js'),{startRoom}=require('../lan/host.cjs');
let chromium;
try{({chromium}=require('playwright'));}catch(e){if(e.code!=='MODULE_NOT_FOUND'||!process.env.APPDATA)throw e;({chromium}=require(path.join(process.env.APPDATA,'npm/node_modules/playwright')));}
const scenario='frontier-six-rounds';
async function check(p,width){
  await p.setViewportSize({width,height:900});assert.equal(await p.locator('#roundTrack [data-round]').count(),6);
  if(!await p.locator('#roundSheet').evaluate(el=>el.open))await p.locator('#roundSheet summary').click();
  const count=await p.locator('#roundSheetList img').evaluateAll(async imgs=>{
    await Promise.all(imgs.map(img=>img.decode()));return imgs.filter(i=>i.naturalWidth && i.src.includes('classic-v1.0.1')).length;
  });assert.equal(count,6);
  assert.match(await p.locator('#roundSheetList li').last().innerText(),/第六轮无轮末奖励/);
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1));
}
async function page(ctx,url){
  const p=await ctx.newPage();p.setDefaultTimeout(9000);p.on('dialog',d=>d.accept());await p.goto(url);return p;
}
async function offline(b){
  const c=await b.newContext({offline:true});
  try{
    const p=await page(c,pathToFileURL(path.join(root,'slices/frontier-v2/index.html')).href);
    await p.locator('#localSetup').click();await p.locator('#localScenario').selectOption(scenario);await p.locator('#startLocal').click();
    await check(p,320);assert.match(await p.locator('#roundScore').innerText(),/住宅.*2 分/);
    let s=rule.initial(['witches','engineers'],scenario);
    while(s.round<6)s=rule.dispatch(s,{type:'pass'});
    s=rule.dispatch(s,{type:'pass'});
    await p.evaluate(game=>localStorage.setItem('tm.frontier.v2',JSON.stringify({human:'engineers',botLevels:{witches:'easy'},game})),rule.encode(s));
    await p.reload();await p.locator('#pass').click();await p.locator('#finalLedger').waitFor();
    const end=rule.dispatch(s,{type:'pass'});assert.equal(end.phase,'done');
    for(const id of end.order){
      assert.equal(await p.locator('[data-final-seat="'+id+'"] b').innerText(),end.finalScore.seats[id].total+' 分');
    }
    const summary=await p.locator('#finalLedger').innerText();await p.reload();assert.equal(await p.locator('#finalLedger').innerText(),summary);
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1));
    console.log('PASS offline six-round picker, score art, final ledger, refresh, narrow viewport.');
  }finally{await c.close();}
}
async function lan(b){
  const room=await startRoom({bind:'127.0.0.1',port:0,gameRoot:root}),cs=[];
  try{
    async function open(){const c=await b.newContext();cs.push(c);const p=await page(c,room.localUrl);await p.locator('#lanDialog[open]').waitFor();return p;}
    async function req(p,ep,op){
      const waiting=p.waitForResponse(r=>new URL(r.url()).pathname==='/api/'+ep && r.request().method()==='POST');
      await op();const r=await waiting;assert.equal(r.status(),200);return r.json();
    }
    const h=await open(),host=await req(h,'host',()=>h.locator('#hostRoom').click());
    await req(h,'config',()=>h.locator('select[data-seat=desert]').selectOption('closed'));
    const guest=await open();await guest.locator('#joinCode').fill(host.code);await req(guest,'join',()=>guest.locator('#joinRoom').click());
    await h.locator('#roomScenario').selectOption(scenario);
    let {state}=await req(h,'start',()=>h.locator('#startRoom').click());assert.equal(state.scenario,scenario);
    const sync=p=>p.waitForFunction(n=>!document.querySelector('#lanDialog').open && document.querySelector('#moves').textContent==='行动 '+n,state.actions.length);
    await sync(guest);await check(guest,1440);
    for(let i=0;i<12;i++){
      const p=rule.actor(state)==='witches'?h:guest;
      await sync(p);({state}=await req(p,'action',()=>p.locator('#pass').click()));
    }
    assert.equal(state.phase,'done');await sync(h);await sync(guest);
    assert.equal(await h.locator('#finalRows').innerText(),await guest.locator('#finalRows').innerText());
    console.log('PASS six rounds in a real two-client room, all twelve passes and identical final scores.');
  }finally{for(const c of cs)await c.close();await room.close();}
}
(async()=>{const b=await chromium.launch();try{await offline(b);await lan(b);}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
