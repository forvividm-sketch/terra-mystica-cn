'use strict';
const assert=require('node:assert/strict'),path=require('node:path'),{pathToFileURL}=require('node:url');
const root=path.resolve(__dirname,'..'),game=require('../slices/frontier-v2/model.js'),{startRoom}=require('../lan/host.cjs');
let chromium;try{({chromium}=require('playwright'));}catch(e){if(e.code!=='MODULE_NOT_FOUND'||!process.env.APPDATA)throw e;({chromium}=require(path.join(process.env.APPDATA,'npm/node_modules/playwright')));}
const key='tm.frontier.v2';
async function shot(p,name){
  const dir=process.env.TM_FIRE_ICE_SHOTS;if(!dir)return;
  await require('node:fs/promises').mkdir(dir,{recursive:true});
  await p.screenshot({path:path.join(dir,name+'.png')});
}
async function client(browser,url,width,offline=false){
  const context=await browser.newContext({offline,viewport:{width,height:900}}),p=await context.newPage(),errors=[];
  p.on('pageerror',err=>errors.push(err.message));p.on('dialog',d=>d.accept());p.setDefaultTimeout(15000);
  await p.goto(url);return {p,context,errors};
}
async function layout(p){
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1),'horizontal overflow');
  const broken=await p.locator('img:visible').evaluateAll(async list=>(await Promise.all(list.map(async i=>{try{await i.decode();return i.naturalWidth?'':i.src;}catch{return i.src;}}))).filter(Boolean));
  assert.deepEqual(broken,[]);
}
async function local(browser){
  const {p,context,errors}=await client(browser,pathToFileURL(path.join(root,'index.html')).href,320,true);
  const state=async()=>game.decode(await p.evaluate(k=>JSON.parse(localStorage.getItem(k)).game,key));
  try{
    await p.locator('#newFireIce').click();assert.equal(await p.locator('#localHuman option').count(),20);
    assert.equal(await p.locator('#localHuman').inputValue(),'yetis');
    await p.locator('#localFiOrder').check();await p.locator('#localFiFinal').selectOption('outposts');await p.locator('#localSeed').fill('17');
    await p.locator('#localFiMap').selectOption('fire-ice');
    await p.locator('#startLocal').click();await p.locator('#actionTitle').filter({hasText:'选择起始地形'}).waitFor();
    await p.locator('#fireIceAction').selectOption(JSON.stringify({type:'fi-terrain',id:'forest'}));await p.locator('#fireIceApply').click();
    await p.locator('#actionTitle').filter({hasText:'放置初始住宅'}).waitFor();const first=p.locator('#board .hex.legal').first();
    await first.click();await p.locator('#perform').click();await p.locator('#board [data-owner="yetis"][data-terrain="ice"]').waitFor();
    let saved=await state();assert.equal(saved.fireIce.map,'fire-ice');assert.equal(saved.fireIce.final,'outposts');assert.ok(saved.fireIce.variableOrder);
    assert.deepEqual(saved.order,['yetis','dragonlords']);assert.equal(saved.players.yetis.startingTerrain,'forest');
    await p.reload();await p.locator('#board [data-owner="yetis"][data-terrain="ice"]').waitFor();await layout(p);
    await p.locator('#mapWindow').scrollIntoViewIfNeeded();await shot(p,'offline-ice-320');
    assert.equal((await state()).players.yetis.startingTerrain,'forest');
    for(const id of ['acolytes','dragonlords']){
      let start=game.initial([id,'witches'],'fire-ice',5,undefined,{startTerrains:{[id]:'desert'}});
      while(start.setup){
        const options=game.options(start),pick=options.find(o=>o.cmd.type==='setup-bonus'&&(start.active===id?o.cmd.id==='bonus-spade':o.cmd.id!=='bonus-spade'))||options[0];
        start=game.dispatch(start,pick.cmd);
      }
      const restore=async()=>{
        await p.evaluate(([k,packet])=>localStorage.setItem(k,JSON.stringify(packet)),[key,{human:id,difficulty:'easy',botLevels:{witches:'easy'},game:game.encode(start)}]);await p.reload();
      };
      await restore();await p.locator('#bonusSpade').click();
      const ix=id==='acolytes'?3:0,cmd=game.plans(start,'bonus-spade')[ix].cmd;
      await p.locator('#riverPrimary').selectOption(String(ix));await p.locator('#afterChoice').check();await p.locator('#perform').click();
      assert.deepEqual(await state(),game.dispatch(start,{...cmd,after:true}));
      await restore();
      const volcano=game.options(start).find(o=>o.cmd.type==='fi-volcano'&&!o.cmd.build),at=game.options(start).filter(o=>o.cell===volcano.cell);
      await p.locator('#board [data-cell="'+volcano.cell+'"]').click();
      if(at.length>1)await p.locator('#choice').selectOption(String(at.findIndex(o=>JSON.stringify(o.cmd)===JSON.stringify(volcano.cmd))));
      await p.locator('#afterChoice').check();await p.locator('#perform').click();
      assert.deepEqual(await state(),game.dispatch(start,{...volcano.cmd,after:true}));assert.ok(await p.locator('#board [data-cell="'+volcano.cell+'"][data-terrain="volcano"]').count());
    }
    assert.deepEqual(errors,[]);
    console.log('PASS 320 px offline setup, ice vs volcano, rule-legal opening on the expansion map, image decoding and saved terrain after reload.');
  }finally{await context.close();}
}
async function lan(browser){
  const room=await startRoom({bind:'127.0.0.1',port:0,gameRoot:root}),people=[];
  const open=async width=>{const c=await client(browser,room.localUrl,width);people.push(c);await c.p.locator('#lanDialog[open]').waitFor();return c.p;};
  async function ui(p,ep,click){
    const wait=p.waitForResponse(r=>new URL(r.url()).pathname==='/api/'+ep&&r.request().method()==='POST');
    const [r]=await Promise.all([wait,click()]),data=await r.json();assert.equal(r.status(),200,data.error);return data;
  }
  const tokenById={};
  try{
    const h=await open(1440),a=await open(320),b=await open(915);
    const host=await ui(h,'host',()=>h.locator('#hostRoom').click());tokenById.witches=host.token;
    await ui(h,'config',()=>h.locator('[data-seat="wasteland"]').selectOption('open'));
    await ui(h,'config',()=>h.locator('[data-seat="lakes"]').selectOption('ai.easy'));
    for(const [page,id] of [[a,'engineers'],[b,'wasteland']]){
      await page.locator('#joinSeat').selectOption(id);await page.locator('#joinCode').fill(host.code);
      tokenById[id]=(await ui(page,'join',()=>page.locator('#joinRoom').click())).token;
    }
    await h.waitForFunction(()=>!document.querySelector('#startRoom').disabled);
    await h.locator('#roomScenario').selectOption('fire-ice');await h.locator('#roomFiMap').selectOption('fire-ice');
    await h.locator('#roomFiOrder').check();await h.locator('#roomFiFinal').selectOption('distance');await h.locator('#roomSeed').fill('3');
    await ui(h,'bot-faction',()=>h.locator('[data-bot-seat="desert"]').selectOption('dragonlords'));
    await ui(h,'bot-faction',()=>h.locator('[data-bot-seat="lakes"]').selectOption('halflings'));
    await ui(h,'start',()=>h.locator('#startRoom').click());
    for(const [p,id,land] of [[h,'ice-maidens','forest'],[a,'riverwalkers','plains'],[b,'engineers',null]]){
      await p.locator('#pickForm:visible').waitFor();await p.locator('#pickFaction').selectOption(id);
      if(land)await p.locator('#pickTerrain').selectOption(land);
      if(id==='ice-maidens')await p.locator('#pickFavor').selectOption('favor-earth-2');
      if(id==='riverwalkers')assert.ok((await p.locator('#draftOrder').innerText()).includes('沃土馈赠'));
      await ui(p,'pick-faction',()=>p.locator('#pickApply').click());
    }
    await h.locator('.desk-title h2').filter({hasText:'火与冰'}).waitFor();
    await h.locator('#board .hex.legal').first().click();let snap=await ui(h,'action',()=>h.locator('#perform').click());
    assert.equal(snap.state.board.filter(x=>x.owner==='ice-maidens'&&x.terrain==='ice').length,1);
    assert.ok(snap.state.players['ice-maidens'].favors.includes('favor-earth-2'));
    await a.reload();await a.locator('.desk-title h2').filter({hasText:'火与冰'}).waitFor();await layout(a);await shot(h,'lan-five-1440');
    for(let i=0;snap.state.phase!=='done';i++){
      assert.ok(i<500,'human decision limit');
      const id=game.actor(snap.state),slot=Object.keys(tokenById).find(k=>snap.lineup[k]===id);assert.ok(slot,id);
      const cmd=game.computer(snap.state,'easy');assert.ok(cmd,id+' '+snap.state.phase);
      const res=await fetch(new URL('api/action',room.localUrl),{method:'POST',headers:{authorization:'Bearer '+tokenById[slot],'content-type':'application/json'},body:JSON.stringify({revision:snap.revision,cmd})});
      const data=await res.json();assert.equal(res.status,200,id+' '+JSON.stringify(cmd)+' '+(data.error||''));snap=data;
    }
    assert.deepEqual(snap.state.fireIce.final,'distance');assert.equal(snap.state.round,6);
    assert.deepEqual(game.decode(game.encode(snap.state)),snap.state);
    for(const p of [h,a,b]){
      await p.locator('#finalLedger:visible').waitFor();assert.equal(await p.locator('#finalRows [data-final-seat]').count(),5);
      assert.ok((await p.locator('#finalRows').innerText()).includes('最远距离'));await layout(p);
    }
    assert.deepEqual(people.flatMap(c=>c.errors),[]);
    console.log('PASS 3 independent human seats + easy and standard AI: visible draft reserves terrains, legal first placement, reconnect, six rounds, all five expansion final-score rows and replay.');
  }finally{for(const c of people)await c.context.close();await room.close();}
}
(async()=>{const browser=await chromium.launch();try{await local(browser);await lan(browser);}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
