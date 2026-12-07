'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs');
const {pathToFileURL}=require('node:url');
const gameRoot=[path.resolve(__dirname,'..'),path.resolve(__dirname,'../../../game')].find(d=>fs.existsSync(path.join(d,'assets/classic-v1.0.1/manifest.json')));
const {startRoom}=require(path.join(gameRoot,'lan/host.cjs'));
const game=require(path.join(gameRoot,'slices/frontier-v2/model.js'));
const captures=process.argv[2] && path.resolve(process.argv[2]);
let chromium;
try {({chromium}=require('playwright'));} catch (e) {
  if (e.code!=='MODULE_NOT_FOUND'||!process.env.APPDATA) throw e;
  ({chromium}=require(path.join(process.env.APPDATA,'npm/node_modules/playwright')));
}

function watch(p) {
  const faults=[];
  p.setDefaultTimeout(10000);
  p.on('pageerror',e=>faults.push(e.message));
  p.on('requestfailed',req=>{if(req.failure()?.errorText!=='net::ERR_ABORTED')faults.push(new URL(req.url()).pathname);});
  return faults;
}
const power=(p,id)=>p.locator('#publicPowers button[data-power="'+id+'"]');
async function bowls(p,id='witches') {
  const labels=await p.locator('[data-faction="'+id+'"] [data-bowl]').allTextContents();
  return labels.map(x=>Number(x.match(/\d+$/)[0]));
}
async function resource(p,res,id='witches') {
  return Number(await p.locator('[data-faction="'+id+'"] [data-resource="'+res+'"] b').innerText());
}
async function shot(p,width,height,name) {
  await p.setViewportSize({width,height});
  const r=await p.evaluate(async()=>{
    await document.fonts.ready; await new Promise(f=>requestAnimationFrame(()=>requestAnimationFrame(f)));
    const box=id=>document.querySelector(id).getBoundingClientRect().toJSON();
    return {w:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth,
      map:box('.map-section'),turn:box('.action-panel'),economy:box('.economy-section'),exchange:box('.exchange-bar'),
      sides:box('.factions-section'),slots:[...document.querySelectorAll('.power-slot')].map(x=>x.getBoundingClientRect().toJSON())};
  });
  assert.ok(r.scroll<=r.w,'Horizontal overflow at '+width+'px');
  for(const rect of [r.turn,r.economy,r.exchange,...r.slots]) assert.ok(rect.left>=0 && rect.right<=r.w+.5 && rect.height>25,'Clipped control');
  assert.ok(r.slots[0].right<=r.slots[1].left+.5 && r.slots[1].right<=r.slots[2].left+.5);
  assert.ok(r.slots[0].bottom<=r.exchange.top+.5);
  if(width<760) assert.ok(r.map.bottom<=r.turn.top+.5 && r.turn.bottom<=r.economy.top+.5 && r.economy.bottom<=r.sides.top+.5);
  else assert.ok(r.map.bottom<=r.economy.top+.5 && r.turn.bottom<=r.economy.top+.5 && r.economy.bottom<=r.sides.top+.5);
  if(captures){fs.mkdirSync(captures,{recursive:true});await p.screenshot({path:path.join(captures,name+'.png'),fullPage:true});}
}

async function offline(browser) {
  const ctx=await browser.newContext({offline:true,viewport:{width:1440,height:960}});
  try {
    const p=await ctx.newPage(), faults=watch(p), prompts=[], network=[];
    let accept=false;
    p.on('dialog',async d=>{prompts.push(d.message());if(accept)await d.accept();else await d.dismiss();});
    p.on('request',r=>{if(/^https?:/.test(r.url())) network.push(new URL(r.url()).pathname);});
    const saved=()=>p.evaluate(()=>localStorage.getItem('tm.frontier.v2'));
    const log=()=>p.locator('#logList li').allTextContents();
    await p.goto(pathToFileURL(path.join(gameRoot,'index.html')).href);
    await power(p,'workers').waitFor();
    assert.deepEqual((await p.locator('#publicPowers button').evaluateAll(buttons=>buttons.map(b=>b.dataset.power))).sort(),
      ['bridge','coins','double-spade','priest','spade','workers']);
    assert.equal(await p.locator('#convertChoice option').count(),5);
    await shot(p,1440,960,'01-desktop');
    await shot(p,320,740,'02-narrow');
    await p.locator('#convertChoice').selectOption('power-coin');
    await p.locator('#convertApply').click();
    assert.deepEqual(await bowls(p),[3,5,4]);
    assert.equal(await resource(p,'coins'),14);
    assert.equal(await p.locator('#pass').isVisible(),true);
    const beforeBurn=await saved();
    await p.locator('#burnPower').click();
    assert.match(prompts.at(-1),/永久弃 1 枚/);
    assert.equal(await saved(),beforeBurn);
    accept=true; await p.locator('#burnPower').click();
    assert.deepEqual(await bowls(p),[3,3,5]);

    await p.locator('#afterChoice').check();
    await power(p,'workers').click();
    assert.equal(await resource(p,'workers'),9);
    assert.deepEqual(await bowls(p),[7,3,1]);
    assert.equal(await power(p,'workers').getAttribute('data-used-by'),'witches');
    assert.equal(await power(p,'workers').isDisabled(),true);
    assert.equal(await p.locator('#pass').isVisible(),false);
    const beforeReload=await saved(), oldLog=await log();
    await p.reload();
    await p.getByRole('heading',{name:'行动后兑换'}).waitFor();
    assert.equal(await saved(),beforeReload); assert.deepEqual(await log(),oldLog);
    assert.equal(await power(p,'workers').getAttribute('data-used-by'),'witches');
    await p.locator('#convertChoice').selectOption('worker-coin');
    await p.locator('#convertApply').click();
    assert.equal(await resource(p,'workers'),8); assert.equal(await resource(p,'coins'),15);
    assert.equal(await p.locator('#actionTitle').innerText(),'行动后兑换');
    await p.locator('#perform').click();
    const packet=JSON.parse(await saved());
    assert.ok(JSON.parse(packet.game).actions.some(x=>x.type==='finish'));
    assert.deepEqual(faults,[]); assert.deepEqual(network,[]);
    console.log('PASS offline exchange keeps turn; cancelled/confirmed permanent burn; occupied public action; post-action saves, resumes, converts, finishes; 320/1440 layouts.');
  } finally {await ctx.close();}
}
async function lan(browser) {
  const room=await startRoom({bind:'127.0.0.1',port:0,gameRoot});
  const contexts=[];
  try{
    async function person() {
      const c=await browser.newContext();contexts.push(c);
      const p=await c.newPage(); const faults=watch(p);p.on('dialog',d=>d.accept());
      await p.goto(room.localUrl);await p.locator('#lanDialog[open]').waitFor();
      return {p,faults};
    }
    async function change(p,api,start) {
      const [r]=await Promise.all([p.waitForResponse(x=>new URL(x.url()).pathname==='/api/'+api && x.request().method()==='POST'),start()]);
      assert.equal(r.status(),200);return r.json();
    }
    const waitState=(p,s)=>p.waitForFunction(n=>!document.getElementById('lanDialog').open &&
      document.getElementById('moves').textContent==='行动 '+n,s.actions.length);
    const h=await person(), host=h.p;
    let data=await change(host,'host',()=>host.locator('#hostRoom').click());
    const e=await person(),guest=e.p;
    await guest.locator('#joinSeat').selectOption('engineers');await guest.locator('#joinCode').fill(data.code);
    await change(guest,'join',()=>guest.locator('#joinRoom').click());
    await host.waitForFunction(()=>!document.getElementById('startRoom').disabled);
    data=await change(host,'start',()=>host.locator('#startRoom').click());
    await waitState(host,data.state);await waitState(guest,data.state);
    assert.equal(data.state.order.length,3);
    data=await change(host,'action',()=>power(host,'workers').click());
    await waitState(guest,data.state); await waitState(host,data.state);
    for(const p of [guest,host]){
      assert.equal(await power(p,'workers').isDisabled(),true);
      assert.equal(await power(p,'workers').getAttribute('data-used-by'),'witches');
    }
    assert.equal(await power(guest,'coins').isEnabled(),true);
    assert.equal(await power(host,'coins').isEnabled(),false);
    const seats={witches:host,engineers:guest};
    let count=0;
    while(data.state.round===1){
      assert.ok(++count<90,'Round did not settle');
      const p=seats[game.actor(data.state)];assert.ok(p,'AI was not resolved');
      await waitState(p,data.state);
      const button=data.state.phase==='offer'?'#decline':data.state.phase==='after'?'#perform':'#pass';
      data=await change(p,'action',()=>p.locator(button).click());
    }
    await waitState(host,data.state);await waitState(guest,data.state);
    assert.equal(game.actor(data.state),'engineers');
    for(const p of [host,guest])assert.equal(await power(p,'workers').getAttribute('data-used-by'),'');
    assert.equal(await power(guest,'workers').isEnabled(),true);
    data=await change(guest,'action',()=>power(guest,'workers').click());
    await waitState(host,data.state);
    assert.equal(await power(host,'workers').getAttribute('data-used-by'),'engineers');
    assert.deepEqual(h.faults,[]);assert.deepEqual(e.faults,[]);
    console.log('PASS two real browsers plus one server AI: public action owner replicated, opponent blocked, round 2 resets, new owner replicated.');
  }finally{for(const c of contexts)await c.close();await room.close();}
}
(async()=>{const browser=await chromium.launch();try{await offline(browser);await lan(browser);}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
