'use strict';
const assert=require('node:assert/strict'),path=require('node:path'),{pathToFileURL}=require('node:url');
const root=path.resolve(__dirname,'..'),g=require('../slices/frontier-v2/model.js'),draw=require('../slices/frontier-v2/classic-draw.js'),{startRoom}=require('../lan/host.cjs');
let chromium;
try{({chromium}=require('playwright'));}catch(e){if(e.code!=='MODULE_NOT_FOUND'||!process.env.APPDATA)throw e;({chromium}=require(path.join(process.env.APPDATA,'npm/node_modules/playwright')));}
const mode='classic-base-draw',storage='tm.frontier.v2';
async function client(b,url,width,offline){
  const c=await b.newContext({offline,viewport:{width,height:900}}),p=await c.newPage(),errors=[];
  p.on('pageerror',err=>errors.push(err.message));p.on('dialog',d=>d.accept());p.setDefaultTimeout(15000);await p.goto(url);
  return {c,p,errors};
}
const cards=(p,scope,kind)=>p.locator('#'+scope+'Draw [data-deck="'+kind+'"] [data-card]').evaluateAll(rows=>rows.map(li=>li.dataset.card));
const gameOf=p=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)).game,storage).then(g.decode);
async function preview(p,scope){
  await p.locator('#'+scope+'Scenario').selectOption(mode);
  const input=p.locator('#'+scope+'Seed'),start=p.locator(scope==='local'?'#startLocal':'#startRoom');
  await input.fill('4294967296');assert.ok(await start.isDisabled());assert.equal(await input.getAttribute('aria-invalid'),'true');
  await input.fill('3');const first=await cards(p,scope,'roundTiles');assert.equal(first.length,6);
  await p.locator('#'+scope+'Reroll').click();assert.notEqual(await input.inputValue(),'3');
  await input.fill('3');assert.deepEqual(await cards(p,scope,'roundTiles'),first);
  assert.ok(await p.locator('#'+scope+'Draw img').evaluateAll(async imgs=>{await Promise.all(imgs.map(i=>i.decode()));return imgs.every(i=>i.naturalWidth>0);}));
  return {roundTiles:first,bonusPool:await cards(p,scope,'bonusPool')};
}
async function offline(b){
  const url=pathToFileURL(path.join(root,'slices/frontier-v2/index.html')).href,{c,p,errors}=await client(b,url,320,true);
  try{
    await p.locator('#localSetup').click();const expected=await preview(p,'local');
    assert.deepEqual(expected,draw.draw(['witches','engineers'],3));
    const fits=()=>p.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1 && document.querySelector('#localDialog').scrollWidth<=document.querySelector('#localDialog').clientWidth+1);
    assert.ok(await fits());await p.locator('#startLocal').click();let s=await gameOf(p);
    assert.deepEqual(s.roundTiles,expected.roundTiles);assert.deepEqual(s.bonus.pool,expected.bonusPool);
    assert.equal(s.seed,3);assert.match(await p.locator('#scenarioTag').innerText(),/局号 3/);
    await p.locator('[data-cell="I12"]').click();await p.locator('#perform').click();await p.reload();
    s=await gameOf(p);assert.equal(s.board.find(h=>h.id==='I12').owner,'witches');
    await p.locator('#restart').click();s=await gameOf(p);assert.equal(s.seed,3);assert.deepEqual(s.actions,[]);
    assert.deepEqual(s.roundTiles,expected.roundTiles);
    while(s.setup)s=g.dispatch(s,g.options(s)[0].cmd);
    let long=null;
    while(s.phase!=='done'){
      const opts=g.options(s);long=opts.find(o=>s.active==='witches' && o.cmd.type==='transform' && o.cmd.steps);
      if(long)break;s=g.dispatch(s,opts.find(o=>['pass','cult-spade-forfeit'].includes(o.cmd.type)).cmd);
    }
    assert.ok(long);
    await p.evaluate(([k,game])=>localStorage.setItem(k,JSON.stringify({human:'witches',difficulty:'easy',botLevels:{engineers:'easy'},game})),[storage,g.encode(s)]);
    await p.reload();await p.locator('[data-cell="'+long.cell+'"]').click();await p.locator('#choice').selectOption({label:long.label});
    assert.match(await p.locator('#actionDetail').innerText(),/→/);await p.locator('#afterChoice').check();await p.locator('#perform').click();
    const next=await gameOf(p);assert.deepEqual(next.actions.at(-1),{...long.cmd,after:true});assert.equal(next.phase,'after');
    assert.equal(next.players.witches.workers,s.players.witches.workers-long.cmd.steps*s.players.witches.digRate);
    assert.deepEqual(errors,[]);
    console.log('PASS offline seeded draw preview and reroll, mobile fit, artwork, persisted deal, same-deal restart and paid long transform.');
  }finally{await c.close();}
}
async function lan(b){
  const room=await startRoom({bind:'127.0.0.1',port:0,gameRoot:root}),clients=[];
  async function open(width){const q=await client(b,room.localUrl,width,false);clients.push(q);await q.p.locator('#lanDialog[open]').waitFor();return q.p;}
  async function api(p,ep,op){const resp=p.waitForResponse(r=>new URL(r.url()).pathname==='/api/'+ep && r.request().method()==='POST');
    await op();const r=await resp;assert.equal(r.status(),200);return r.json();}
  try{
    const h=await open(1440),host=await api(h,'host',()=>h.locator('#hostRoom').click());
    for(const [id,value] of [['engineers','closed'],['desert','closed'],['lakes','open']])await api(h,'config',()=>h.locator('[data-seat="'+id+'"]').selectOption(value));
    const l=await open(320);await l.locator('#joinCode').fill(host.code);await api(l,'join',()=>l.locator('#joinRoom').click());
    const shown=await preview(h,'room');let {state}=await api(h,'start',()=>h.locator('#startRoom').click());
    assert.deepEqual(state.roundTiles,shown.roundTiles);assert.deepEqual(state.bonus.pool,shown.bonusPool);
    const sync=p=>p.waitForFunction(n=>!document.querySelector('#lanDialog').open && document.querySelector('#moves').textContent==='行动 '+n,state.actions.length);
    async function act(f){const p=g.actor(state)==='witches'?h:l;await sync(p);({state}=await api(p,'action',()=>f(p)));}
    while(state.setup)await act(async p=>{
      if(state.phase==='setup-dwelling')await p.locator('[data-cell].legal').first().click();
      else await p.locator('#bonusPick').selectOption(state.active==='lakes'?'bonus-priest':'bonus-cult');
      await p.locator('#perform').click();
    });
    await act(p=>p.locator('[data-power="priest"]').click());
    for(const slot of [1,2])await act(async p=>{await p.getByRole('button',{name:new RegExp('风教 · 第 '+slot+' 常驻席')}).click();await p.locator('#cultApply').click();});
    async function pass(p){if(state.round<6)await p.locator('#bonusPick').selectOption({index:1});await p.locator('#pass').click();}
    await act(pass);await act(pass);assert.equal(state.phase,'cult-spade');assert.equal(state.active,'lakes');
    const dig=g.options(state).find(o=>o.cell);
    await l.reload();await sync(l);assert.match(await l.locator('#actionTitle').innerText(),/轮末奖励铲/);
    assert.equal(await l.locator('#afterField').isVisible(),false);
    await act(async p=>{
      await p.locator('[data-cell="'+dig.cell+'"]').click();
      if(await p.locator('#choice').isVisible())await p.locator('#choice').selectOption({label:dig.label});
      await p.locator('#perform').click();
    });
    assert.equal(state.board.find(h=>h.id===dig.cell).terrain,dig.cmd.terrain);
    assert.equal(state.active,'witches');await h.reload();await sync(h);
    await act(p=>p.locator('#forfeitSpades').click());assert.equal(state.round,2);assert.equal(state.starter,'lakes');
    while(state.phase!=='done'){
      assert.ok(state.actions.length<42);if(state.phase==='cult-spade')await act(p=>p.locator('#forfeitSpades').click());else await act(pass);
    }
    await sync(h);await sync(l);assert.equal(await l.locator('#finalRows').innerText(),await h.locator('#finalRows').innerText());
    assert.deepEqual(g.decode(g.encode(state)),state);for(const x of clients)assert.deepEqual(x.errors,[]);
    console.log('PASS real LAN seeded preview, two seats, setup, ordered cleanup after reconnect: use spade or forfeit, six rounds and identical final ledger.');
  }finally{for(const q of clients)await q.c.close();await room.close();}
}
(async()=>{const b=await chromium.launch();try{await offline(b);await lan(b);}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
