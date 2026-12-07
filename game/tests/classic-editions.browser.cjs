'use strict';
const assert=require('node:assert/strict'),path=require('node:path'),{pathToFileURL}=require('node:url');
const root=path.resolve(__dirname,'..'),g=require('../slices/frontier-v2/model.js'),draw=require('../slices/frontier-v2/classic-draw.js'),{startRoom}=require('../lan/host.cjs');
let chromium;
try{({chromium}=require('playwright'));}catch(e){if(e.code!=='MODULE_NOT_FOUND'||!process.env.APPDATA)throw e;({chromium}=require(path.join(process.env.APPDATA,'npm/node_modules/playwright')));}
const mode='classic-base-draw',key='tm.frontier.v2',read=p=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)).game,key).then(g.decode);
async function client(b,url,width,offline=false){
  const c=await b.newContext({offline,viewport:{width,height:900}}),p=await c.newPage(),errors=[];
  p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());p.setDefaultTimeout(16000);await p.goto(url);return {p,c,errors};
}
async function load(p,s){
  const packet={human:s.order[0],difficulty:'easy',botLevels:{[s.order[1]]:'easy'},game:g.encode(s)};
  await p.evaluate(([k,packet])=>localStorage.setItem(k,JSON.stringify(packet)),[key,packet]);await p.reload();return packet;
}
const preview=(p,prefix,group)=>p.locator('#'+prefix+'Draw [data-deck="'+group+'"] [data-card]').evaluateAll(el=>el.map(i=>i.dataset.card));
async function stock(p,edition,isCarpet){
  if(!await p.locator('#townSupply').evaluate(el=>el.open))await p.locator('#townSupply summary').click();
  const rows=p.locator('#townStock [data-tile]');
  assert.equal(await rows.count(),edition==='v3'?8:5);
  assert.equal(await rows.evaluateAll(li=>li.reduce((a,x)=>a+Number(x.dataset.left),0)),edition==='v3'?14:10);
  if(edition==='v3'){
    for(const tile of ['town-glory','town-two-keys',isCarpet?'town-carpet':'town-voyage']){
      assert.ok(await p.locator('#townStock [data-tile="'+tile+'"] img').evaluate(async img=>{await img.decode();return img.naturalWidth>0;}));
    }
    assert.equal(await p.locator('#townStock [data-tile="'+(isCarpet?'town-voyage':'town-carpet')+'"]').count(),0);
  }
}
function unclaimed(){
  let s=g.initial(['mermaids','witches'],mode,3,'v3');
  const seq={mermaids:['A4','D2'],witches:['I12','I6']},goals=[['transform','C3'],['transform','A3'],['upgrade','A4'],['upgrade','D2'],['stronghold','A4']];
  for(let n=0;n<60;n++){
    const opts=g.options(s);let choice;
    if(s.setup){const id=s.phase==='setup-dwelling'?seq[s.active].shift():null;choice=id?opts.find(o=>o.cmd.id===id):opts[0];}
    else if((choice=opts.find(o=>o.cmd.type==='river-town')))return g.dispatch(s,choice.cmd);
    else if(s.phase==='offer')choice=opts.find(o=>o.cmd.accept===false);
    else if(s.phase==='cult-spade')choice=opts.find(o=>o.cmd.type==='cult-spade-forfeit');
    else{
      if(s.active==='mermaids'&&goals.length){const [type,id]=goals[0];choice=opts.find(o=>o.cmd.type===type&&o.cmd.id===id&&(type!=='transform'||o.cmd.build&&o.cmd.terrain==='lakes'));if(choice)goals.shift();}
      choice||=opts.find(o=>o.cmd.type==='pass'&&o.cmd.bonus==='bonus-treasury')||opts.find(o=>o.cmd.type==='pass');
    }
    assert.ok(choice);s=g.dispatch(s,choice.cmd);
  }
  assert.fail('river town not reached');
}
async function offline(b){
  const url=pathToFileURL(path.join(root,'slices/frontier-v2/index.html')).href,{p,c,errors}=await client(b,url,320,true);
  try{
    const old=await load(p,g.initial(['mermaids','witches'],mode,0));assert.equal(JSON.parse(old.game).version,18);
    await stock(p,'');assert.deepEqual(await p.evaluate(k=>JSON.parse(localStorage.getItem(k)),key),old);
    await p.locator('#newClassic').click();await p.locator('#localSeed').fill('0');
    for(const edition of ['early','v3']){
      await p.locator('#localEdition').selectOption(edition);
      const deal=draw.draw(['mermaids','witches'],0,edition);
      assert.deepEqual(await preview(p,'local','roundTiles'),deal.roundTiles);assert.deepEqual(await preview(p,'local','bonusPool'),deal.bonusPool);
      assert.equal(deal.roundTiles.includes('round-temple'),edition==='v3');assert.equal(deal.bonusPool.includes('bonus-voyage'),edition==='v3');
    }
    await p.locator('#localEdition').selectOption('early');await p.locator('#startLocal').click();
    assert.equal((await read(p)).edition,'early');await stock(p,'early');await p.reload();await p.locator('#restart').click();
    assert.deepEqual((await read(p)).roundTiles,draw.draw(['mermaids','witches'],0,'early').roundTiles);
    await p.locator('#localSetup').click();assert.equal(await p.locator('#localEdition').inputValue(),'early');await p.locator('#closeLocal').click();
    const town=unclaimed();assert.equal(town.phase,'town');
    for(const id of ['town-glory','town-two-keys','town-voyage']){
      await load(p,town);await stock(p,'v3');await p.locator('#townChoice').selectOption(id);
      const opts=g.options(town).filter(o=>o.cmd.type==='town'&&o.cmd.id===id);
      const take=opts.find(o=>o.cmd.advance===false)||opts[0];assert.ok(take);
      if(await p.locator('#townSummit').isVisible()){
        if(id==='town-voyage')assert.equal(await p.locator('#townRewardLabel').innerText(),'航运奖励');
        await p.locator('#townSummit').selectOption(JSON.stringify(take.cmd));
      }
      await p.locator('#perform').click();await p.reload();const n=await read(p);assert.deepEqual(n,g.dispatch(town,take.cmd));assert.equal(n.towns[0].tile,id);
      if(id==='town-glory')assert.equal(n.players.mermaids.vp,town.players.mermaids.vp+11);
      if(id==='town-voyage')assert.equal(n.players.mermaids.shipping,town.players.mermaids.shipping);
    }
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1));assert.deepEqual(errors,[]);
    console.log('PASS old save untouched, early vs v3 same-seed card pools and stock, retained edition, actual river town claims for 11 VP, two keys and optional shipping.');
  }finally{await c.close();}
}
async function lan(b){
  const room=await startRoom({bind:'127.0.0.1',port:0,gameRoot:root}),clients=[];
  const open=async w=>{const c=await client(b,room.localUrl,w);clients.push(c);await c.p.locator('#lanDialog[open]').waitFor();return c.p;};
  async function api(p,ep,op){const wait=p.waitForResponse(r=>new URL(r.url()).pathname==='/api/'+ep&&r.request().method()==='POST');
    const [r]=await Promise.all([wait,op()]),data=await r.json();assert.equal(r.status(),200,data.error);return data;}
  try{
    const h=await open(1440),host=await api(h,'host',()=>h.locator('#hostRoom').click());
    await api(h,'config',()=>h.locator('[data-seat="desert"]').selectOption('closed'));const e=await open(320);
    await e.locator('#joinCode').fill(host.code);await api(e,'join',()=>e.locator('#joinRoom').click());await h.waitForFunction(()=>!document.querySelector('#startRoom').disabled);
    await h.locator('#roomScenario').selectOption(mode);await h.locator('#roomEdition').selectOption('v3');
    await h.locator('#roomSeed').fill('0');await h.locator('#roomDraft').check();
    const lobby=await api(h,'start',()=>h.locator('#startRoom').click());assert.equal(lobby.draft.edition,'v3');
    await e.locator('#draftStatus').filter({hasText:'基础 v3.0'}).waitFor();await h.locator('#pickFaction').selectOption('mermaids');
    await api(h,'pick-faction',()=>h.locator('#pickApply').click());await e.locator('#pickFaction').selectOption('fakirs');
    const {state}=await api(e,'pick-faction',()=>e.locator('#pickApply').click());assert.equal(state.edition,'v3');
    for(const p of [h,e])await p.locator('#scenarioTag').filter({hasText:'基础 v3.0'}).waitFor();
    await stock(h,'v3',false);await e.reload();await e.locator('#scenarioTag').filter({hasText:'基础 v3.0'}).waitFor();
    await stock(e,'v3',true);assert.deepEqual(state.roundTiles,draw.draw(state.order,0,'v3').roundTiles);
    for(const c of clients)assert.deepEqual(c.errors,[]);
    console.log('PASS two LAN browsers share v3 seeded draft and round tiles; physical transport stock shows the correct shipping or carpet face after reconnect.');
  }finally{for(const c of clients)await c.c.close();await room.close();}
}
(async()=>{const b=await chromium.launch();try{await offline(b);await lan(b);}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
