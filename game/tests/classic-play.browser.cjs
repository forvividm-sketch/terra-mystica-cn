'use strict';
const assert=require('node:assert/strict'),path=require('node:path'),{pathToFileURL}=require('node:url');
const root=path.resolve(__dirname,'..'),g=require('../slices/frontier-v2/model.js'),{startRoom}=require('../lan/host.cjs');
let chromium;
try{({chromium}=require('playwright'));}catch(e){if(e.code!=='MODULE_NOT_FOUND'||!process.env.APPDATA)throw e;({chromium}=require(path.join(process.env.APPDATA,'npm/node_modules/playwright')));}
const mode='classic-base-five',key='tm.frontier.v2';
async function page(b,url,width,offline=false){
  const c=await b.newContext({offline,viewport:{width,height:900}}),p=await c.newPage(),errors=[];
  p.setDefaultTimeout(14000);p.on('pageerror',err=>errors.push(err.message));p.on('dialog',d=>d.accept());await p.goto(url);
  return {p,c,errors};
}
const read=p=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
async function place(p){
  await p.locator('[data-cell].legal').first().click();assert.match(await p.locator('#perform').innerText(),/住宅/);
  await p.locator('#perform').click();
}
async function pick(p){
  await p.locator('#bonusPick').selectOption({index:1});await p.locator('#perform').click();
}
async function offline(b){
  const {p,c,errors}=await page(b,pathToFileURL(path.join(root,'slices/frontier-v2/index.html')).href,320,true);
  try{
    await p.locator('#localSetup').click();await p.locator('#localScenario').selectOption(mode);await p.locator('#startLocal').click();
    assert.match(await p.locator('#scenarioTag').innerText(),/自由开局/);
    assert.equal(await p.locator('[data-cell]').count(),113);
    const hit=p.locator('[data-cell="I12"] .hex-hit'),small=(await hit.boundingBox()).width;
    await p.locator('#zoomIn').click();await p.locator('#zoomIn').click();
    assert.equal(await p.locator('#zoomLevel').innerText(),'250%');
    const large=(await hit.boundingBox()).width;assert.ok(large>=40 && large>small*2);
    const view=p.locator('#mapWindow'),b=await view.boundingBox(),pan=()=>view.evaluate(el=>[el.scrollLeft,el.scrollTop]);
    const [left,top]=await pan();
    await p.mouse.move(b.x+b.width*.83,b.y+b.height*.85);await p.mouse.down();
    await p.mouse.move(b.x+b.width*.16,b.y+b.height*.15,{steps:12});await p.mouse.up();
    const [right,bottom]=await pan();assert.ok(right>left && bottom>top);
    await hit.click();assert.match(await p.locator('#perform').innerText(),/住宅/);
    await p.locator('#mapFit').click();assert.deepEqual(await pan(),[0,0]);
    assert.equal(await p.locator('#zoomLevel').innerText(),'100%');assert.equal(await p.locator('[data-cell="I12"].selected').count(),1);
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1));
    await p.locator('#perform').click();await p.reload();
    await p.locator('#board [data-cell].legal').first().waitFor();await place(p);
    await p.locator('#bonusPick').waitFor();await pick(p);
    const started=g.decode((await read(p)).game);assert.equal(started.phase,'action');assert.equal(started.round,1);
    assert.equal(await p.locator('[data-held]').count(),2);assert.equal(await p.locator('#pass').isDisabled(),true);
    await p.locator('#bonusSheet summary').click();assert.equal(await p.locator('#bonusSheetList [data-bonus]').count(),5);
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1));
    await p.locator('#bonusPick').selectOption({index:1});await p.locator('#pass').click();
    await p.locator('#localSetup').click();
    const passed=g.decode((await read(p)).game);assert.ok(passed.actions.some(a=>a.type==='pass' && a.bonus));
    assert.deepEqual(errors,[]);console.log('PASS classic map on mobile, zoom and drag to I12, fit, offline human and AI setup, reload, scrolls and pass.');
  }finally{await c.close();}
}
async function lan(b){
  const room=await startRoom({bind:'127.0.0.1',port:0,gameRoot:root}),clients=[];
  async function req(p,ep,op){const wait=p.waitForResponse(r=>new URL(r.url()).pathname==='/api/'+ep && r.request().method()==='POST');
    await op();const res=await wait;assert.equal(res.status(),200);return res.json();}
  try{
    async function open(width){const q=await page(b,room.localUrl,width);clients.push(q);await q.p.locator('#lanDialog[open]').waitFor();return q.p;}
    const h=await open(1440),host=await req(h,'host',()=>h.locator('#hostRoom').click());
    await req(h,'config',()=>h.locator('select[data-seat=desert]').selectOption('closed'));const e=await open(320);
    await e.locator('#joinCode').fill(host.code);await req(e,'join',()=>e.locator('#joinRoom').click());
    await h.locator('#roomScenario').selectOption(mode);let {state}=await req(h,'start',()=>h.locator('#startRoom').click());
    const sync=p=>p.waitForFunction(n=>!document.querySelector('#lanDialog').open && document.querySelector('#moves').textContent==='行动 '+n,state.actions.length);
    const who=()=>g.actor(state)==='witches'?h:e;
    async function act(op){const p=who();await sync(p);({state}=await req(p,'action',()=>op(p)));}
    await act(place);await e.reload();
    for(let i=0;i<5;i++){
      if(state.phase==='setup-dwelling')await act(place);
      else if(state.phase==='setup-bonus')await act(pick);
    }
    assert.equal(state.phase,'action');assert.equal(state.board.filter(x=>x.owner).length,4);
    assert.equal(new Set(Object.values(state.bonus.held)).size,2);assert.ok(Object.values(state.bonus.held).every(id=>state.bonus.pool.includes(id)));
    while(state.phase!=='done'){
      assert.ok(state.actions.length<40);
      await act(async p=>{if(state.round<6){
        assert.ok(await p.locator('#pass').isDisabled());await p.locator('#bonusPick').selectOption({index:1});
      }else assert.equal(await p.locator('#bonusField').isVisible(),false);
        await p.locator('#pass').click();
      });
    }
    assert.equal(state.round,6);assert.deepEqual(g.decode(g.encode(state)),state);
    await sync(h);await sync(e);assert.equal(await e.locator('#finalRows').innerText(),await h.locator('#finalRows').innerText());
    for(const client of clients)assert.deepEqual(client.errors,[]);console.log('PASS two real LAN seats on classic map, setup order, reward selection, all six rounds and final ledger.');
  }finally{for(const {c} of clients)await c.close();await room.close();}
}
function scrollStart(id){
  let s=g.initial(['witches','engineers'],mode);
  while(s.setup){
    const o=g.options(s),pick=s.phase==='setup-dwelling'?o[0]:o.find(x=>s.active==='witches'?x.cmd.id===id:x.cmd.id!==id);
    s=g.dispatch(s,pick.cmd);
  }
  return s;
}
async function scrolls(b){
  const {p,c,errors}=await page(b,pathToFileURL(path.join(root,'slices/frontier-v2/index.html')).href,1440,true);
  try{
    for(const id of ['bonus-cult','bonus-spade','bonus-passage']){
      const s=scrollStart(id);
      await p.evaluate(([key,game])=>localStorage.setItem(key,JSON.stringify({human:'witches',difficulty:'easy',botLevels:{engineers:'easy'},game})),[key,g.encode(s)]);
      await p.reload();const holding=p.locator('[data-faction="witches"] [data-held="'+id+'"]');
      assert.ok(await holding.locator('img').evaluate(async img=>{await img.decode();return img.naturalWidth>0;}));
      if(id==='bonus-passage'){
        assert.match(await p.locator('[data-faction="witches"] [data-shipping]').innerText(),/临时 \+1/);
        const old=g.shippingReach(s,'witches'),after=g.shippingReach(s,'witches',2);
        const newly=s.board.filter(h=>!h.owner && after.has(h.id) && !old.has(h.id)).map(h=>h.id);
        assert.ok(newly.length);assert.ok((await p.locator('#shippingQuote').innerText()).includes(newly.join('、')));continue;
      }
      await p.locator('#afterChoice').check();
      if(id==='bonus-cult'){await p.locator('#bonusCultTrack').selectOption('water');await p.locator('#bonusCultApply').click();}
      else{await p.locator('#bonusSpade').click();await p.locator('#riverPrimary').selectOption('A4');
        await p.locator('#riverTerrain').selectOption('forest');await p.locator('#perform').click();}
      const next=g.decode((await read(p)).game);assert.equal(next.bonus.used.witches,true);assert.equal(next.phase,'after');
      if(id==='bonus-cult')assert.equal(next.players.witches.cult.water,s.players.witches.cult.water+1);
      else assert.equal(next.board.find(h=>h.id==='A4').terrain,'forest');
      assert.match(await holding.innerText(),/本轮已用/);
    }
    assert.deepEqual(errors,[]);console.log('PASS both scroll actions, held artwork, after-action window and temporary shipping preview.');
  }finally{await c.close();}
}
(async()=>{const browser=await chromium.launch();try{await offline(browser);await scrolls(browser);await lan(browser);}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
