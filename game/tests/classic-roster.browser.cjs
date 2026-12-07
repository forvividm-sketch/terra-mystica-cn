'use strict';
const assert=require('node:assert/strict'),path=require('node:path'),{pathToFileURL}=require('node:url');
const root=path.resolve(__dirname,'..'),g=require('../slices/frontier-v2/model.js'),{startRoom}=require('../lan/host.cjs');
let chromium;
try{({chromium}=require('playwright'));}catch(e){if(e.code!=='MODULE_NOT_FOUND'||!process.env.APPDATA)throw e;({chromium}=require(path.join(process.env.APPDATA,'npm/node_modules/playwright')));}
const mode='classic-base-draw';
async function client(b,url,width,offline=false){
  const c=await b.newContext({offline,viewport:{width,height:900}}),p=await c.newPage(),errors=[];
  p.setDefaultTimeout(15000);p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());await p.goto(url);return {c,p,errors};
}
async function offline(b){
  const url=pathToFileURL(path.join(root,'slices/frontier-v2/index.html')).href,{c,p,errors}=await client(b,url,320,true);
  try{
    await p.locator('#localSetup').click();assert.equal(await p.locator('#localHuman option').count(),5);
    await p.locator('#localScenario').selectOption(mode);assert.equal(await p.locator('#localHuman option').count(),g.classicSeats.length);
    await p.locator('#localHuman').selectOption('auren');assert.ok(await p.locator('[data-local-seat="witches"]').isDisabled());
    for(const id of ['cultists','desert','lakes'])await p.locator('[data-local-seat="'+id+'"]').selectOption('easy');
    assert.ok(await p.locator('[data-local-seat="wasteland"]').isDisabled());await p.locator('#localSeed').fill('3');await p.locator('#startLocal').click();
    assert.equal(await p.locator('[data-faction]').count(),5);await p.reload();
    const pkg=await p.evaluate(()=>JSON.parse(localStorage.getItem('tm.frontier.v2'))),s=g.decode(pkg.game);
    assert.equal(pkg.human,'auren');assert.equal(pkg.botLevels.cultists,'easy');assert.equal(s.order.length,5);assert.ok(!s.order.includes('witches'));
    for(const id of ['auren','cultists'])assert.ok(await p.locator('[data-faction="'+id+'"] .faction-portrait').evaluate(async img=>{await img.decode();return img.naturalWidth>0;}));
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1));assert.deepEqual(errors,[]);
    console.log('PASS offline seven-faction roster, five-seat cap, color exclusion, pictures, AI levels and mobile refresh.');
  }finally{await c.close();}
}
async function lan(b){
  const room=await startRoom({bind:'127.0.0.1',port:0,gameRoot:root}),clients=[];
  async function open(width){const x=await client(b,room.localUrl,width);clients.push(x);await x.p.locator('#lanDialog[open]').waitFor();return x.p;}
  async function api(p,ep,op){const wait=p.waitForResponse(r=>new URL(r.url()).pathname==='/api/'+ep && r.request().method()==='POST');
    const [r]=await Promise.all([wait,op()]),data=await r.json();assert.equal(r.status(),200,data.error);return data;}
  try{
    const h=await open(1440),host=await api(h,'host',()=>h.locator('#hostRoom').click());
    await api(h,'config',()=>h.locator('[data-seat="desert"]').selectOption('closed'));
    const p=await open(320);await p.locator('#joinCode').fill(host.code);await api(p,'join',()=>p.locator('#joinRoom').click());
    await h.locator('#roomScenario').selectOption(mode);await h.locator('#roomSeed').fill('3');await h.locator('#roomDraft').check();
    let snap=await api(h,'start',()=>h.locator('#startRoom').click());assert.equal(snap.draft.active,'witches');
    await api(h,'cancel-draft',()=>h.locator('#cancelDraft').click());assert.ok(await h.locator('#startRoom').isVisible());
    snap=await api(h,'start',()=>h.locator('#startRoom').click());await h.reload();await h.locator('#pickForm').waitFor();
    await h.locator('#pickFaction').selectOption('auren');snap=await api(h,'pick-faction',()=>h.locator('#pickApply').click());
    await p.reload();await p.locator('#pickForm').waitFor();assert.equal(await p.locator('#pickFaction option[value="witches"]').count(),0);
    await p.locator('#pickFaction').selectOption('cultists');snap=await api(p,'pick-faction',()=>p.locator('#pickApply').click());
    assert.equal(snap.seat,'engineers');assert.equal(snap.playingAs,'cultists');assert.deepEqual(snap.lineup,{witches:'auren',engineers:'cultists'});
    let state=snap.state;const sync=page=>page.waitForFunction(n=>!document.querySelector('#lanDialog').open && document.querySelector('#moves').textContent==='行动 '+n,state.actions.length);
    async function act(f){const page=g.actor(state)==='auren'?h:p;await sync(page);({state}=await api(page,'action',()=>f(page)));}
    while(state.setup)await act(async page=>{
      if(state.phase==='setup-dwelling'){
        const id=state.active==='auren'?'D1':'E2',target=page.locator('[data-cell="'+id+'"].legal');
        await (await target.count()?target:page.locator('[data-cell].legal').first()).click();
      }else await page.locator('#bonusPick').selectOption({index:1});
      await page.locator('#perform').click();
    });
    async function building(page,id,label){
      await page.locator('[data-cell="'+id+'"]').click();
      if(await page.locator('#choice').isVisible())await page.locator('#choice').selectOption({label});
      assert.equal(await page.locator('#perform').innerText(),label);await page.locator('#perform').click();
    }
    await act(page=>building(page,'D1','升级贸易站 · 邻居价'));await act(page=>page.locator('#decline').click());
    await act(page=>building(page,'E2','升级贸易站 · 邻居价'));await act(page=>page.locator('#perform').click());
    assert.equal(state.phase,'cultists-reward');await p.reload();await sync(p);const before=state.players.cultists.cult.earth;
    await act(async page=>{await page.locator('#factionCultTrack').selectOption('earth');await page.locator('#factionCultApply').click();});
    assert.equal(state.players.cultists.cult.earth,before+1);
    const fort=g.options(state).find(o=>o.cmd.type==='stronghold' && o.cmd.id==='D1');
    await act(page=>building(page,'D1',fort.label));await act(page=>page.locator('#decline').click());
    await act(async page=>{assert.match(await page.locator('#actionTitle').innerText(),/要塞/);await page.locator('#favorChoice').selectOption({index:1});await page.locator('#perform').click();});
    assert.equal(state.players.auren.favors.length,1);await act(async page=>{await page.locator('#bonusPick').selectOption({index:1});await page.locator('#pass').click();});
    const at=state.players.auren.cult.water;
    await act(async page=>{await page.locator('#factionCultTrack').selectOption('water');await page.locator('#afterChoice').check();await page.locator('#factionCultApply').click();});
    assert.equal(state.players.auren.cult.water,at+2);assert.equal(state.phase,'after');assert.equal(state.players.auren.strongholdUsed,true);
    await h.reload();await sync(h);await sync(p);assert.match(await h.locator('[data-faction="auren"] .seat-label').innerText(),/房主.*本席/);
    assert.match(await p.locator('[data-faction="cultists"] .seat-label').innerText(),/真人.*本席/);
    assert.deepEqual(await h.locator('#logList li').allTextContents(),state.log);for(const x of clients)assert.deepEqual(x.errors,[]);
    console.log('PASS two LAN browsers, draft cancellation and reconnect, shared-color ban, reassigned seats, Cultists leech bonus, Auren stronghold favor and +2 action after reload.');
  }finally{for(const x of clients)await x.c.close();await room.close();}
}
(async()=>{const b=await chromium.launch();try{await offline(b);await lan(b);}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
