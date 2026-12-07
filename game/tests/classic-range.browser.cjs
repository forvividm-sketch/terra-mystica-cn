'use strict';
const assert=require('node:assert/strict'),path=require('node:path'),{pathToFileURL}=require('node:url');
const root=path.resolve(__dirname,'..'),g=require('../slices/frontier-v2/model.js'),{startRoom}=require('../lan/host.cjs');
let chromium;
try{({chromium}=require('playwright'));}catch(e){if(e.code!=='MODULE_NOT_FOUND'||!process.env.APPDATA)throw e;({chromium}=require(path.join(process.env.APPDATA,'npm/node_modules/playwright')));}
const mode='classic-base-draw',key='tm.frontier.v2';
async function client(b,url,width,offline=false){
  const c=await b.newContext({offline,viewport:{width,height:900}}),p=await c.newPage(),errors=[];
  p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());p.setDefaultTimeout(16000);
  await p.goto(url);return {p,c,errors};
}
const read=p=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)).game,key).then(g.decode);
function jump(s,id){
  const moves=g.options(s).filter(o=>o.detail.includes(id==='dwarves'?'隧道付':'飞毯付'));
  return moves.find(o=>o.cmd.type==='build' && !o.detail.includes('可吸')) ||
    moves.find(o=>o.cmd.type==='transform'&&!o.cmd.build);
}
async function choose(p,o){
  await p.locator('[data-cell="'+o.cell+'"]').click();if(await p.locator('#choice').isVisible())await p.locator('#choice').selectOption({label:o.label});
  assert.ok((await p.locator('#actionDetail').innerText()).includes(o.detail));
  await p.locator('#afterChoice').check();await p.locator('#perform').click();
}
function startFakir(){
  let s=g.initial(['fakirs','witches'],mode,3);
  while(s.setup){
    const opts=g.options(s),o=s.phase==='setup-bonus'?(opts.find(o=>s.active==='fakirs'?o.cmd.id==='bonus-priest':o.cmd.id!=='bonus-priest')||opts[0]):opts[0];
    s=g.dispatch(s,o.cmd);
  }
  return s;
}
async function offline(b){
  const url=pathToFileURL(path.join(root,'slices/frontier-v2/index.html')).href,{p,c,errors}=await client(b,url,320,true);
  try{
    await p.locator('#localSetup').click();await p.locator('#localScenario').selectOption(mode);await p.locator('#localHuman').selectOption('fakirs');
    assert.ok(await p.locator('[data-local-seat="desert"]').isDisabled());assert.equal(await p.locator('#localHuman option').count(),g.classicSeats.length);await p.locator('#closeLocal').click();
    const s=startFakir(),o=jump(s,'fakirs');assert.ok(o,'no reachable carpet landing');assert.match(o.detail,/飞毯付 1 祭司，得 4 分/);
    await p.evaluate(([k,game])=>localStorage.setItem(k,JSON.stringify({human:'fakirs',difficulty:'easy',botLevels:{witches:'easy'},game})),[key,g.encode(s)]);
    await p.reload();assert.match(await p.locator('[data-faction="fakirs"] [data-range]').innerText(),/飞毯.*1 祭司/);
    assert.match(await p.locator('[data-faction="fakirs"] [data-dig-rate]').innerText(),/最低 2/);assert.equal(await p.locator('#shippingField').isVisible(),false);
    await choose(p,o);await p.reload();const next=await read(p);
    assert.equal(next.players.fakirs.priests,s.players.fakirs.priests-1);assert.equal(next.players.fakirs.vp,s.players.fakirs.vp+4);
    assert.equal(next.phase,'after');assert.equal(await p.locator('[data-faction="fakirs"] [data-resource="vp"] b').innerText(),String(next.players.fakirs.vp));
    assert.deepEqual(errors,[]);console.log('PASS offline nine-faction roster, yellow color exclusion, Fakir flight payment, 4 VP, no shipping and reload.');
  }finally{await c.close();}
}
async function lan(b){
  const room=await startRoom({bind:'127.0.0.1',port:0,gameRoot:root}),clients=[];
  async function api(p,ep,op){const wait=p.waitForResponse(r=>new URL(r.url()).pathname==='/api/'+ep&&r.request().method()==='POST');
    const [r]=await Promise.all([wait,op()]),data=await r.json();assert.equal(r.status(),200,data.error);return data;}
  try{
    const page=await client(b,room.localUrl,1440);clients.push(page);const {p}=page;await p.locator('#lanDialog[open]').waitFor();
    await api(p,'host',()=>p.locator('#hostRoom').click());await api(p,'config',()=>p.locator('[data-seat="engineers"]').selectOption('closed'));
    await p.locator('#roomScenario').selectOption(mode);await p.locator('#roomSeed').fill('3');
    assert.equal(await p.locator('#computerPrefs').isVisible(),false);await p.locator('#roomDraft').check();
    const pref=await api(p,'bot-faction',()=>p.locator('[data-bot-seat="desert"]').selectOption('dwarves'));
    assert.equal(pref.seats.find(s=>s.id==='desert').preferredFaction,'dwarves');await p.locator('#roomDraft').uncheck();
    assert.equal(await p.locator('#computerPrefs').isVisible(),false);await p.locator('#roomDraft').check();
    assert.equal(await p.locator('[data-bot-seat="desert"]').inputValue(),'dwarves');await api(p,'start',()=>p.locator('#startRoom').click());
    await p.locator('#pickFaction').selectOption('dwarves');let snap=await api(p,'pick-faction',()=>p.locator('#pickApply').click());
    assert.equal(snap.lineup.witches,'dwarves');assert.notEqual(g.factions[snap.lineup.desert].color,'gray');
    let s=snap.state;const sync=()=>p.waitForFunction(n=>!document.querySelector('#lanDialog').open&&document.querySelector('#moves').textContent==='行动 '+n,s.actions.length);
    while(s.setup){
      await sync();assert.equal(s.active,'dwarves');
      ({state:s}=await api(p,'action',async()=>{
        if(s.phase==='setup-dwelling')await p.locator('[data-cell].legal').first().click();else await p.locator('#bonusPick').selectOption({index:1});
        await p.locator('#perform').click();
      }));
    }
    const o=jump(s,'dwarves');assert.ok(o);assert.match(o.detail,/隧道付 2 工人，得 4 分/);await p.reload();await sync();
    assert.match(await p.locator('[data-faction="dwarves"] [data-range]').innerText(),/隧道.*2 工人/);
    const expected=g.dispatch(s,{...o.cmd,after:true}),old=s.players.dwarves;
    ({state:s}=await api(p,'action',()=>choose(p,o)));await p.reload();await sync();
    assert.deepEqual(s.players.dwarves,expected.players.dwarves);assert.equal(s.players.dwarves.vp,old.vp+4);
    assert.ok(old.workers-s.players.dwarves.workers>=2);assert.equal(s.phase,'after');assert.deepEqual(page.errors,[]);
    console.log('PASS real LAN draft with AI preference, conflicting first pick and automatic fallback; Dwarf tunnel cost and 4 VP survive refresh.');
  }finally{for(const x of clients)await x.c.close();await room.close();}
}
(async()=>{const b=await chromium.launch();try{await offline(b);await lan(b);}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
