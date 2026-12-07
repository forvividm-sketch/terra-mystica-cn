'use strict';
const assert=require('node:assert/strict'),path=require('node:path'),{pathToFileURL}=require('node:url');
const root=path.resolve(__dirname,'..'),g=require('../slices/frontier-v2/model.js'),{startRoom}=require('../lan/host.cjs');
let chromium;
try{({chromium}=require('playwright'));}catch(e){if(e.code!=='MODULE_NOT_FOUND'||!process.env.APPDATA)throw e;({chromium}=require(path.join(process.env.APPDATA,'npm/node_modules/playwright')));}
const mode='classic-base-draw',key='tm.frontier.v2';
async function client(b,url,width,offline=false){
  const c=await b.newContext({offline,viewport:{width,height:900}}),p=await c.newPage(),errors=[];
  p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());p.setDefaultTimeout(16000);await p.goto(url);return {p,c,errors};
}
const read=p=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)).game,key).then(g.decode);
async function load(p,s,id){
  await p.evaluate(([k,id,game])=>localStorage.setItem(k,JSON.stringify({human:id,difficulty:'easy',botLevels:{witches:'easy'},game})),[key,id,g.encode(s)]);
  await p.reload();
}
function setup(id){
  let s=g.initial([id,'witches'],mode,3);
  while(s.setup)s=g.dispatch(s,g.options(s)[0].cmd);
  return s;
}
function fort(id){
  let s=setup(id);const building=s.board.find(h=>h.owner===id).id;
  const pass=()=>g.options(s).find(o=>o.cmd.type==='pass').cmd;
  function step(cmd){s=g.dispatch(s,cmd);while(s.phase==='offer')s=g.dispatch(s,{type:'leech',accept:false});}
  while(s.round<3){if(s.phase==='cult-spade')step({type:'cult-spade-forfeit'});else step(pass());}
  step({type:'upgrade',id:building});step(pass());step({type:'stronghold',id:building});return s;
}
async function choose(page,o){
  await page.locator('[data-cell="'+o.cell+'"]').click();
  if(await page.locator('#choice').isVisible())await page.locator('#choice').selectOption({label:o.label});
  assert.equal(await page.locator('#perform').innerText(),o.label);await page.locator('#perform').click();
}
async function offline(b){
  const url=pathToFileURL(path.join(root,'slices/frontier-v2/index.html')).href,{p,c,errors}=await client(b,url,320,true);
  try{
    await p.locator('#localSetup').click();await p.locator('#localScenario').selectOption(mode);
    assert.equal(await p.locator('#localHuman option').count(),g.classicSeats.length);
    for(const [id,conflict] of [['alchemists','darklings'],['darklings','alchemists'],['halflings','cultists'],['giants','wasteland']]){
      await p.locator('#localHuman').selectOption(id);assert.ok(await p.locator('[data-local-seat="'+conflict+'"]').isDisabled());
    }
    await p.locator('#closeLocal').click();
    const bank=setup('alchemists');await load(p,bank,'alchemists');
    for(const id of ['vp-coin','coins-vp']){await p.locator('#convertChoice').selectOption(id);await p.locator('#convertApply').click();}
    let n=await read(p);assert.equal(n.players.alchemists.coins,bank.players.alchemists.coins-1);
    assert.equal(n.players.alchemists.vp,bank.players.alchemists.vp);assert.equal(n.active,'alchemists');
    const digStart=setup('darklings');await load(p,digStart,'darklings');
    const priestDig=g.options(digStart).find(o=>o.cmd.type==='transform' && !o.cmd.build && o.detail.includes('1 祭司'));
    assert.ok(priestDig);await p.locator('#afterChoice').check();await choose(p,priestDig);
    n=await read(p);assert.equal(n.players.darklings.workers,digStart.players.darklings.workers);
    assert.equal(n.players.darklings.priests,digStart.players.darklings.priests-1);assert.equal(n.players.darklings.vp,digStart.players.darklings.vp+2);
    const d=fort('darklings');assert.equal(d.phase,'darklings-convert');await load(p,d,'darklings');
    assert.equal(await p.locator('#digRateField').isVisible(),false);assert.match(await p.locator('[data-faction="darklings"]').innerText(),/祭司，得 2 分/);
    await p.locator('#darkConvertCount').selectOption('2');await p.locator('#darkConvertApply').click();
    n=await read(p);assert.equal(n.players.darklings.priests,d.players.darklings.priests+2);assert.equal(n.players.darklings.workers,d.players.darklings.workers-2);
    const h=fort('halflings');assert.equal(h.phase,'halfling-works');await load(p,h,'halflings');
    const dig=g.options(h).find(o=>o.cmd.type==='halfling-dig'&&o.cmd.terrain==='plains'&&o.cmd.count<3);
    assert.ok(dig);await choose(p,dig);await p.reload();const dug=await read(p);
    assert.match(await p.locator('#actionTitle').innerText(),new RegExp('剩 '+(3-dig.cmd.count)+' 铲'));
    assert.ok(dug.players.halflings.vp>=h.players.halflings.vp+dig.cmd.count);const house=g.options(dug).find(o=>o.cmd.type==='halfling-build'&&o.cell===dig.cell);
    assert.ok(house);await choose(p,house);const built=await read(p);assert.equal(built.board.find(h=>h.id===dig.cell).building,'dwelling');
    assert.equal(built.players.halflings.coins,dug.players.halflings.coins-2);assert.equal(built.players.halflings.workers,dug.players.halflings.workers-1);
    await load(p,h,'halflings');await p.locator('#finishWorks').click();assert.equal((await read(p)).halflingWorks,undefined);
    assert.deepEqual(errors,[]);console.log('PASS thirteen selectable factions, four color bans, Alchemist conversions, Darkling stronghold exchange, Halfling special dig, saved choice, paid house and early finish.');
  }finally{await c.close();}
}
async function lan(b){
  const room=await startRoom({bind:'127.0.0.1',port:0,gameRoot:root}),clients=[];
  async function open(w){const c=await client(b,room.localUrl,w);clients.push(c);await c.p.locator('#lanDialog[open]').waitFor();return c.p;}
  async function api(p,route,op){const wait=p.waitForResponse(r=>new URL(r.url()).pathname==='/api/'+route&&r.request().method()==='POST');
    const [r]=await Promise.all([wait,op()]),v=await r.json();assert.equal(r.status(),200,v.error);return v;}
  try{
    const h=await open(1440),host=await api(h,'host',()=>h.locator('#hostRoom').click());
    await api(h,'config',()=>h.locator('[data-seat="desert"]').selectOption('closed'));const e=await open(320);
    await e.locator('#joinCode').fill(host.code);await api(e,'join',()=>e.locator('#joinRoom').click());
    await h.locator('#roomScenario').selectOption(mode);await h.locator('#roomSeed').fill('3');await h.locator('#roomDraft').check();
    await api(h,'start',()=>h.locator('#startRoom').click());await h.locator('#pickFaction').selectOption('giants');await api(h,'pick-faction',()=>h.locator('#pickApply').click());
    await e.locator('#pickFaction').selectOption('alchemists');let {state:s}=await api(e,'pick-faction',()=>e.locator('#pickApply').click());
    const sync=p=>p.waitForFunction(n=>!document.querySelector('#lanDialog').open&&document.querySelector('#moves').textContent==='行动 '+n,s.actions.length);
    async function step(f){const p=g.actor(s)==='giants'?h:e;await sync(p);({state:s}=await api(p,'action',()=>f(p)));}
    while(s.setup)await step(async p=>{if(s.phase==='setup-dwelling')await p.locator('[data-cell].legal').first().click();else await p.locator('#bonusPick').selectOption({index:1});await p.locator('#perform').click();});
    async function pass(p){await p.locator('#bonusPick').selectOption({index:1});await p.locator('#pass').click();}
    async function decline(){while(s.phase==='offer')await step(p=>p.locator('#decline').click());}
    while(s.round<2){if(s.phase==='cult-spade')await step(p=>p.locator('#forfeitSpades').click());else await step(pass);}
    const post=g.options(s).find(o=>o.cmd.type==='upgrade');assert.ok(post);await step(p=>choose(p,post));await decline();await step(pass);
    const sh=g.options(s).find(o=>o.cmd.type==='stronghold');assert.ok(sh);await step(p=>choose(p,sh));await decline();await h.reload();await sync(h);
    const plans=g.plans(s,'giants-spades'),dig=plans.find(o=>!o.build && o.terrain==='wasteland');assert.ok(dig);
    const before=s.players.giants;await step(async p=>{
      await p.locator('#giantSpades').click();await p.locator('#riverPrimary').selectOption(dig.cell);await p.locator('#perform').click();
    });
    assert.equal(s.players.giants.strongholdUsed,true);assert.equal(s.players.giants.workers,before.workers);assert.equal(s.board.find(h=>h.id===dig.cell).terrain,'wasteland');
    await sync(h);await sync(e);assert.deepEqual(await e.locator('#logList li').allTextContents(),s.log);for(const x of clients)assert.deepEqual(x.errors,[]);
    console.log('PASS two actual LAN seats draft Giants and Alchemists, build stronghold and perform free double-spade after reconnect.');
  }finally{for(const x of clients)await x.c.close();await room.close();}
}
(async()=>{const b=await chromium.launch();try{await offline(b);await lan(b);}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
