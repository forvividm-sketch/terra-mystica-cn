'use strict';
const assert=require('node:assert/strict'),path=require('node:path'),{pathToFileURL}=require('node:url');
const root=path.resolve(__dirname,'..'),g=require('../slices/frontier-v2/model.js'),{startRoom}=require('../lan/host.cjs');
let chromium;
try{({chromium}=require('playwright'));}catch(e){if(e.code!=='MODULE_NOT_FOUND'||!process.env.APPDATA)throw e;({chromium}=require(path.join(process.env.APPDATA,'npm/node_modules/playwright')));}
const mode='classic-base-draw',key='tm.frontier.v2',read=p=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)).game,key).then(g.decode);
async function client(b,url,width,offline=false){
  const c=await b.newContext({offline,viewport:{width,height:900}}),p=await c.newPage(),errors=[];
  p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());p.setDefaultTimeout(16000);await p.goto(url);return {p,c,errors};
}
function banks(start){
  const spots={mermaids:['A4','D2'],witches:['I12','I6']},todo=[['transform','C3'],['transform','A3'],['upgrade','A4'],['upgrade','D2'],['stronghold','A4']];
  let s=start;const route=[];
  while(true){
    assert.ok(route.length<60);const opts=g.options(s);if(opts.some(o=>o.cmd.type==='river-town'))return {s,route};
    let o;
    if(s.setup){const id=s.phase==='setup-dwelling'?spots[s.active].shift():null;o=id?opts.find(o=>o.cmd.id===id):opts[0];}
    else if(s.phase==='offer')o=opts.find(o=>o.cmd.accept===false);
    else if(s.phase==='cult-spade')o=opts.find(o=>o.cmd.type==='cult-spade-forfeit');
    else{
      if(s.active==='mermaids'&&todo.length){
        const [kind,cell]=todo[0];o=opts.find(o=>o.cmd.type===kind&&o.cmd.id===cell&&(kind!=='transform'||(o.cmd.build&&o.cmd.terrain==='lakes')));
        if(o)todo.shift();
      }
      o||=opts.find(o=>o.cmd.type==='pass'&&o.cmd.bonus==='bonus-treasury')||opts.find(o=>o.cmd.type==='pass');
    }
    assert.ok(o);route.push(o);s=g.dispatch(s,o.cmd);
  }
}
async function play(p,o){
  const cmd=o.cmd;
  if(o.cell){
    await p.locator('[data-cell="'+o.cell+'"]').click();if(await p.locator('#choice').isVisible())await p.locator('#choice').selectOption({label:o.label});
    assert.equal(await p.locator('#perform').innerText(),o.label);await p.locator('#perform').click();
  }else if(cmd.type==='setup-bonus'){await p.locator('#bonusPick').selectOption(cmd.id);await p.locator('#perform').click();}
  else if(cmd.type==='pass'){if(cmd.bonus)await p.locator('#bonusPick').selectOption(cmd.bonus);await p.locator('#pass').click();}
  else if(cmd.type==='leech')await p.locator('#decline').click();
  else if(cmd.type==='cult-spade-forfeit')await p.locator('#forfeitSpades').click();
  else assert.fail(cmd.type);
}
async function local(b){
  const url=pathToFileURL(path.join(root,'slices/frontier-v2/index.html')).href,{p,c,errors}=await client(b,url,320,true);
  try{
    const old=g.encode(g.initial());
    await p.evaluate(([k,game])=>localStorage.setItem(k,JSON.stringify({difficulty:'easy',game})),[key,old]);await p.reload();
    await p.locator('#newClassic').click();assert.equal(await p.locator('#localScenario').inputValue(),mode);await p.locator('#closeLocal').click();
    assert.equal(await p.evaluate(k=>JSON.parse(localStorage.getItem(k)).game,key),old);assert.match(await p.locator('#scenarioTag').innerText(),/两轮/);
    await p.locator('#newClassic').click();assert.equal(await p.locator('#localHuman option').count(),14);
    await p.locator('#localHuman').selectOption('mermaids');assert.ok(await p.locator('[data-local-seat="lakes"]').isDisabled());
    await p.locator('[data-local-seat="witches"]').selectOption('closed');await p.locator('#localFirst').selectOption('engineers');
    await p.locator('#localSeed').fill('3');await p.locator('#startLocal').click();
    await p.waitForFunction(k=>JSON.parse(JSON.parse(localStorage.getItem(k)).game).actions.length>=1,key);
    const n=await read(p);assert.deepEqual(n.order,['engineers','mermaids']);assert.match(await p.locator('#phaseLabel').innerText(),/美人鱼/);
    assert.match(await p.locator('[data-faction="mermaids"] [data-shipping]').innerText(),/航运 1 级/);
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1));
    const before=banks(g.initial(['mermaids','witches'],mode,3)).s;
    await p.evaluate(([k,game])=>localStorage.setItem(k,JSON.stringify({human:'mermaids',botLevels:{witches:'easy'},difficulty:'easy',game})),[key,g.encode(before)]);
    await p.reload();assert.equal(before.phase,'after');assert.equal(before.players.mermaids.shipping,2);
    await p.locator('#riverTownPick').selectOption('B2');assert.match(await p.locator('#actionDetail').innerText(),/A3、A4、C3、D2/);await p.locator('#perform').click();
    await p.reload();assert.equal(await p.locator('[data-cell="B2"][data-town-river="mermaids"] .river-town-mark').count(),1);
    await p.locator('#townChoice').selectOption('town-coins');await p.locator('#perform').click();
    const later=await read(p);assert.equal(later.phase,'after');assert.equal(later.active,'mermaids');assert.equal(later.towns[0].river,'B2');
    assert.equal(later.board.find(h=>h.id==='B2').building,null);assert.equal(later.players.mermaids.keys,before.players.mermaids.keys+1);
    assert.equal(await p.locator('#riverTownField').isVisible(),false);assert.deepEqual(errors,[]);
    console.log('PASS quick classic entry, safe cancel, fourteen factions, AI first without changing the human, free shipping upgrade, optional river town and reloaded reward.');
  }finally{await c.close();}
}
async function lan(b,computer){
  const room=await startRoom({bind:'127.0.0.1',port:0,gameRoot:root}),clients=[];
  async function open(w){const q=await client(b,room.localUrl,w);clients.push(q);await q.p.locator('#lanDialog[open]').waitFor();return q.p;}
  async function api(p,ep,op){const wait=p.waitForResponse(r=>new URL(r.url()).pathname==='/api/'+ep&&r.request().method()==='POST');
    const [r]=await Promise.all([wait,op()]),data=await r.json();assert.equal(r.status(),200,data.error);return data;}
  try{
    const h=await open(1440),host=await api(h,'host',()=>h.locator('#hostRoom').click());
    if(!computer)await api(h,'config',()=>h.locator('[data-seat="desert"]').selectOption('closed'));const e=await open(320);
    await e.locator('#joinCode').fill(host.code);await api(e,'join',()=>e.locator('#joinRoom').click());
    await h.waitForFunction(()=>!document.querySelector('#startRoom').disabled);
    await h.locator('#roomScenario').selectOption(mode);await h.locator('#roomSeed').fill('3');await h.locator('#roomDraft').check();
    if(computer)await api(h,'bot-faction',()=>h.locator('[data-bot-seat="desert"]').selectOption('mermaids'));
    await h.locator('#roomFirst').selectOption(computer?'desert':'engineers');let snap=await api(h,'start',()=>h.locator('#startRoom').click());
    if(computer){
      assert.deepEqual(snap.draft.order,['desert','witches','engineers']);assert.equal(snap.draft.picks.desert,'mermaids');assert.equal(snap.draft.active,'witches');
      await h.reload();await h.locator('#pickForm').waitFor();assert.equal(await h.locator('#pickFaction option[value="lakes"]').count(),0);
      console.log('PASS a preferred AI faction drafts first in the rotated LAN order.');return;
    }
    assert.equal(snap.draft.active,'engineers');await e.locator('#pickFaction').selectOption('mermaids');await api(e,'pick-faction',()=>e.locator('#pickApply').click());
    await h.locator('#pickFaction').selectOption('witches');snap=await api(h,'pick-faction',()=>h.locator('#pickApply').click());
    let state=snap.state;assert.deepEqual(state.order,['mermaids','witches']);const {route}=banks(state);
    const sync=p=>p.waitForFunction(n=>!document.querySelector('#lanDialog').open&&document.querySelector('#moves').textContent==='行动 '+n,state.actions.length);
    async function step(fn){const p=g.actor(state)==='mermaids'?e:h;await sync(p);({state}=await api(p,'action',()=>fn(p)));}
    for(const o of route)await step(p=>play(p,o));
    assert.equal(state.phase,'after');const river=g.options(state).find(o=>o.cmd.type==='river-town'&&o.cmd.id==='B3');
    await step(p=>play(p,river));await e.reload();await sync(e);
    await step(async p=>{await p.locator('#townChoice').selectOption('town-coins');await p.locator('#perform').click();});
    assert.equal(state.phase,'after');await sync(h);await sync(e);assert.equal(await h.locator('[data-cell="B3"][data-town-river="mermaids"]').count(),1);
    assert.deepEqual(await h.locator('#logList li').allTextContents(),state.log);for(const x of clients)assert.deepEqual(x.errors,[]);
    console.log('PASS real two-seat LAN game with guest first, four rounds of construction, map declaration at B3, visible mark to both players and reward after reconnect.');
  }finally{for(const c of clients)await c.c.close();await room.close();}
}
(async()=>{const b=await chromium.launch();try{await local(b);await lan(b,true);await lan(b,false);}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
