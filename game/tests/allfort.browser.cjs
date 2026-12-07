'use strict';
const assert=require('node:assert/strict'),path=require('node:path'),{pathToFileURL}=require('node:url');
const root=path.resolve(__dirname,'..'),g=require('../slices/frontier-v2/model.js'),{startRoom}=require('../lan/host.cjs');
let chromium;
try{({chromium}=require('playwright'));}catch(e){if(e.code!=='MODULE_NOT_FOUND'||!process.env.APPDATA)throw e;({chromium}=require(path.join(process.env.APPDATA,'npm/node_modules/playwright')));}
const local=pathToFileURL(path.join(root,'slices/frontier-v2/index.html')).href;
const pass={type:'pass'},decline={type:'leech',accept:false};
function scenario(id){
  let s=g.initial(['witches',id]);
  function step(cmd){s=g.dispatch(s,cmd);while(s.phase==='offer')s=g.dispatch(s,decline);}
  step(pass);
  const building=s.board.find(h=>h.owner===id&&h.building==='dwelling').id;
  if(id==='desert')step({type:'convert',id:'power-coin'});
  if(id==='lakes'){step({type:'power',id:'workers'});step({type:'convert',id:'power-coin'});}
  step({type:'upgrade',id:building});step({type:'stronghold',id:building});
  if(id==='lakes'){
    step(pass);step(pass);
    step({type:'convert',id:'worker-coin'});
    const build=g.plans(s,'spade').find(o=>o.cmd.build);
    assert.ok(build);step(build.cmd);
  }
  return s;
}
async function client(b,url,width,offline=false){
  const c=await b.newContext({offline,viewport:{width,height:900}}),p=await c.newPage(),errors=[];
  p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());p.setDefaultTimeout(9000);await p.goto(url);
  return {c,p,errors};
}
const saved=p=>p.evaluate(()=>JSON.parse(localStorage.getItem('tm.frontier.v2')));
async function choose(p,id,label){
  await p.locator('[data-cell="'+id+'"]').click();
  if(await p.locator('#choice').isVisible())await p.locator('#choice').selectOption({label});
  assert.equal(await p.locator('#perform').innerText(),label);await p.locator('#perform').click();
}
async function offline(b){
  const {p,c,errors}=await client(b,local,320,true);
  try{
    await p.locator('#localSetup').click();await p.locator('#localHuman').selectOption('desert');
    for(const id of ['witches','engineers','lakes','wasteland'])await p.locator('[data-local-seat="'+id+'"]').selectOption(id==='lakes'?'standard':'easy');
    await p.locator('#startLocal').click();assert.equal(await p.locator('[data-faction]').count(),5);
    const pkt=await saved(p);assert.equal(pkt.human,'desert');assert.equal(pkt.botLevels.lakes,'standard');assert.equal(pkt.botLevels.engineers,'easy');
    await p.reload();assert.equal(await p.locator('[data-faction]').count(),5);assert.ok((await p.locator('#phaseLabel').innerText()).includes('游牧民'));
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1));
    await p.locator('#pass').click();
    await p.waitForFunction(()=>{
      const s=JSON.parse(JSON.parse(localStorage.getItem('tm.frontier.v2')).game);return s.actions.length>=3;
    });
    await p.reload();
    for(let i=0;i<150;i++){
      await p.waitForFunction(()=>document.querySelector('#actionTitle').textContent==='两轮练习结束' ||
        !document.getElementById('decline').hidden || !document.getElementById('pass').hidden,{},{timeout:45000});
      if((await p.locator('#actionTitle').innerText())==='两轮练习结束')break;
      await p.locator(await p.locator('#decline').isVisible()?'#decline':'#pass').click();
    }
    const finished=g.decode((await saved(p)).game);
    assert.equal(finished.phase,'done');
    assert.deepEqual(await p.locator('#logList li').allTextContents(),finished.log);
    for(const id of ['desert','lakes']){
      const s=scenario(id);
      await p.evaluate(packet=>localStorage.setItem('tm.frontier.v2',JSON.stringify(packet)),{difficulty:'easy',human:id,botLevels:{witches:'easy'},game:g.encode(s)});
      await p.reload();
      const o=g.options(s).find(o=>id==='desert'?o.cmd.type==='sandstorm'&&!o.cmd.build:o.cmd.type==='swarm-trade');
      assert.ok(o);await choose(p,o.cmd.id,o.label);
      const n=g.decode((await saved(p)).game);
      const before=s.players[id],after=n.players[id],cell=n.board.find(x=>x.id===o.cmd.id);
      assert.equal(before.coins,after.coins);assert.equal(before.workers,after.workers);assert.equal(after.strongholdUsed,true);
      if(id==='desert')assert.equal(cell.terrain,'desert');else assert.equal(cell.building,'trading-post');
      await p.locator('#undo').click();assert.deepEqual(g.decode((await saved(p)).game),s);
    }
    assert.deepEqual(errors,[]);console.log('PASS offline mixed AI setup, five factions, saved seating, sandstorm and free trading post, undo, mobile layout.');
  }finally{await c.close();}
}
async function lan(b){
  const start=scenario('wasteland'), room=await startRoom({bind:'127.0.0.1',port:0,gameRoot:root,model:{...g,initial:()=>start}});
  const clients=[];
  try{
    async function open(width){const h=await client(b,room.localUrl,width);clients.push(h);await h.p.locator('#lanDialog[open]').waitFor();return h.p;}
    async function req(p,ep,op){const wait=p.waitForResponse(r=>new URL(r.url()).pathname==='/api/'+ep && r.request().method()==='POST');await op();const r=await wait;assert.equal(r.status(),200);return r.json();}
    const h=await open(1440),host=await req(h,'host',()=>h.locator('#hostRoom').click());
    for(const [id,v] of [['engineers','closed'],['desert','closed'],['wasteland','open']])await req(h,'config',()=>h.locator('select[data-seat="'+id+'"]').selectOption(v));
    const p=await open(320);await p.locator('#joinCode').fill(host.code);await p.locator('#joinSeat').selectOption('wasteland');await req(p,'join',()=>p.locator('#joinRoom').click());
    let {state}=await req(h,'start',()=>h.locator('#startRoom').click());
    const sync=x=>x.waitForFunction(n=>!document.querySelector('#lanDialog').open&&document.querySelector('#moves').textContent==='行动 '+n,state.actions.length);
    async function act(op){await sync(p);({state}=await req(p,'action',op));}
    await act(()=>p.locator('#doubleApply').click());assert.equal(state.doubleRemaining,2);assert.equal(await p.locator('#pass').isVisible(),false);
    await act(()=>p.locator('#publicPowers [data-power=workers]').click());assert.equal(state.doubleRemaining,1);
    await p.reload();await sync(p);assert.match(await p.locator('#phaseLabel').innerText(),/双行动 2\/2/);
    await act(()=>p.locator('#pass').click());await sync(h);assert.equal(state.round,2);
    assert.deepEqual(await h.locator('#logList li').allTextContents(),state.log);
    for(const x of clients)assert.deepEqual(x.errors,[]);console.log('PASS two LAN seats, activate double turn, first action, reload, second action pass and matching logs.');
  }finally{for(const x of clients)await x.c.close();await room.close();}
}
(async()=>{const b=await chromium.launch();try{await offline(b);await lan(b);}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
