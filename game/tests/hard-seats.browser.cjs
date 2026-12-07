'use strict';
const assert=require('node:assert/strict'),path=require('node:path'),{pathToFileURL}=require('node:url');
const root=path.resolve(__dirname,'..'),game=require('../slices/frontier-v2/model.js'),{startRoom}=require('../lan/host.cjs');
let chromium;try{({chromium}=require('playwright'));}catch(e){if(e.code!=='MODULE_NOT_FOUND'||!process.env.APPDATA)throw e;({chromium}=require(path.join(process.env.APPDATA,'npm/node_modules/playwright')));}
const key='tm.frontier.v2';
const packet=page=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
async function makeClient(browser,url,width,offline){
  const ctx=await browser.newContext({offline,viewport:{width,height:900}}),page=await ctx.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());page.setDefaultTimeout(20000);await page.goto(url);
  return {page,ctx,errors};
}
async function layout(page,container){
  assert.ok(await page.locator(container).evaluate(el=>el.scrollWidth<=el.clientWidth+1),'horizontal overflow');
}
async function offlineSeats(browser){
  const {page,ctx,errors}=await makeClient(browser,pathToFileURL(path.join(root,'index.html')).href,320,true);
  try{
    await page.locator('#newClassic').click();const humans=page.locator('#localPeople'),bots=page.locator('#localComputerCount');
    for(const count of [1,2,3,4,5]){
      await humans.selectOption(String(count));assert.equal(await bots.locator('option').count(),6-count);
      assert.ok(await page.locator('#startLocal').isEnabled());
      assert.equal(await page.locator('[data-local-seat]').evaluateAll(els=>els.filter(e=>e.value==='human').length),count-1);
      assert.ok(await page.locator('#localSeatCount').innerText().then(t=>t.includes(count+' 位本机真人')));
    }
    await layout(page,'#localDialog');await page.locator('#startLocal').click();
    let p=await packet(page),s=game.decode(p.game);assert.equal(p.humans.length,5);assert.deepEqual(p.botLevels,{});
    const seen=new Set();
    for(let i=0;i<3;i++){
      seen.add(s.active);await page.locator('#board .hex.legal').first().click();await page.locator('#perform').click();p=await packet(page);s=game.decode(p.game);
      assert.equal(s.actions.length,i+1);
    }
    assert.equal(seen.size,3);await page.reload();assert.equal((await packet(page)).humans.length,5);
    await page.locator('#undo').click();s=game.decode((await packet(page)).game);assert.equal(s.actions.length,2);
    await page.locator('#newMerchants').click();await page.locator('#localScenario').selectOption('fire-ice-merchants');
    await humans.selectOption('1');await bots.selectOption('4');
    let active=await page.locator('[data-local-seat]').evaluateAll(els=>els.filter(e=>e.selectedIndex>0).map(e=>e.dataset.localSeat));
    assert.equal(active.length,4);
    for(const [i,id] of active.entries())await page.locator('[data-local-seat="'+id+'"]').selectOption(['hard','easy','standard','hard'][i]);
    await page.locator('#localSeed').fill('8305');await page.locator('#startLocal').click();
    const opened=await packet(page);assert.deepEqual(opened.botLevels,Object.fromEntries(active.map((id,i)=>[id,['hard','easy','standard','hard'][i]])));
    const live=page.locator('[data-live-level="'+active[1]+'"]');await live.selectOption('hard');await page.reload();await live.waitFor();
    assert.equal(await live.inputValue(),'hard');assert.equal((await packet(page)).botLevels[active[1]],'hard');
    assert.equal((await packet(page)).botLevels[active[2]],'standard');
    assert.equal(game.decode((await packet(page)).game).scenario,'fire-ice-merchants');await layout(page,'html');
    await page.locator('#newFireIce').click();await page.locator('#localFiMethod').selectOption('auction');
    await humans.selectOption('2');await bots.selectOption('1');await page.locator('#localSeed').fill('53');
    const seats=await page.locator('[data-auction-seat]').evaluateAll(els=>els.filter(e=>e.value!=='closed').map(e=>[e.dataset.auctionSeat,e.value]));
    const hard=seats.find(x=>x[1]!=='human')[0],second=seats.find(x=>x[1]==='human')[0];
    await page.locator('[data-auction-seat="'+hard+'"]').selectOption('hard');await page.locator('#startLocal').click();
    const rules=require('../slices/frontier-v2/fire-ice-auction.js'),field=n=>page.locator('#localAuctionTable [data-auction="'+n+'"]'),acted=new Set();
    for(let i=0;;i++){
      const saved=await page.evaluate(k=>JSON.parse(localStorage.getItem(k+'.auction')),key);if(!saved)break;
      assert.ok(i<120);if(i===1)await page.reload();const a=rules.replay(saved.seats,saved.seed,saved.actions);
      acted.add(a.actor);assert.ok(a.actor==='witches'||a.actor===second);
      const cmd=rules.computer(a,'easy');
      if(cmd.type==='auction-pass')await field('pass').click();
      else{
        if(cmd.type==='auction-bid')await field('amount').fill(String(cmd.amount));
        else{await field('faction').selectOption(cmd.faction);await field('position').selectOption(String(cmd.position));}
        await field('submit').click();
      }
    }
    assert.equal(acted.size,2);const won=await packet(page),auction=game.decode(won.game).fireIce.auction;
    const lineup=rules.result(rules.replay(auction.seats,53,auction.actions)).lineup;
    assert.deepEqual(won.humans,[lineup.witches,lineup[second]]);assert.deepEqual(won.botLevels,{[lineup[hard]]:'hard'});
    await page.locator('#localSetup').click();assert.equal(await page.locator('[data-auction-seat="'+hard+'"]').inputValue(),'hard');
    assert.equal(await page.locator('[data-auction-seat="'+second+'"]').inputValue(),'human');await page.locator('#closeLocal').click();
    assert.deepEqual(errors,[]);console.log('PASS 320px offline: 1–5 humans, five hotseat actors, undo and reload, one human/four bots with independent levels.');
  }finally{await ctx.close();}
}
async function roomSeats(browser){
  const room=await startRoom({bind:'127.0.0.1',port:0,gameRoot:root}),clients=[];
  async function open(width){const c=await makeClient(browser,room.localUrl,width,false);clients.push(c);await c.page.locator('#lanDialog[open]').waitFor();return c.page;}
  async function click(page,route,cb){
    const response=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/'+route&&r.request().method()==='POST');
    const [r]=await Promise.all([response,cb()]),result=await r.json();assert.equal(r.status(),200,result.error);return result;
  }
  try{
    const h=await open(1440),g=await open(320);let next=await click(h,'host',()=>h.locator('#hostRoom').click());
    const host=next.token,code=next.code;assert.ok(next.difficulties.includes('hard'));
    for(const [id,mode] of [['desert','ai.hard'],['wasteland','ai.easy'],['lakes','ai.standard']])
      next=await click(h,'config',()=>h.locator('[data-seat="'+id+'"]').selectOption(mode));
    await g.locator('#joinSeat').selectOption('engineers');await g.locator('#joinCode').fill(code);
    const guest=(await click(g,'join',()=>g.locator('#joinRoom').click())).token;
    await h.waitForFunction(()=>!document.querySelector('#startRoom').disabled);await h.locator('#roomScenario').selectOption('fire-ice-merchants');
    await h.locator('#roomSeed').fill('5355');
    next=await click(h,'bot-faction',()=>h.locator('[data-bot-seat="desert"]').selectOption('riverwalkers'));
    next=await click(h,'start',()=>h.locator('#startRoom').click());
    for(const [page,id] of [[h,'witches'],[g,'dwarves']]){
      await page.locator('#pickForm:visible').waitFor();await page.locator('#pickFaction').selectOption(id);
      next=await click(page,'pick-faction',()=>page.locator('#pickApply').click());
    }
    assert.equal(next.lineup.desert,'riverwalkers');await g.reload();
    await g.locator('[data-faction="riverwalkers"] .seat-label').filter({hasText:'困难电脑'}).waitFor();
    await layout(g,'html');await layout(h,'html');
    let witness=false;
    for(let i=0;next.state.phase!=='done';i++){
      assert.ok(i<1300,'AI exceeded action bound');
      const state=next.state,who=game.actor(state),token=who===next.lineup.witches?host:guest;
      assert.ok([next.lineup.witches,next.lineup.engineers].includes(who));
      const cmd=game.computer(state,'easy'),before=state.actions.length;
      const result=await fetch(new URL('api/action',room.localUrl),{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+token},body:JSON.stringify({revision:next.revision,cmd})});
      next=await result.json();assert.equal(result.status,200,next.error);if(next.state.actions.length>before+1)witness=true;
    }
    assert.ok(witness);assert.equal(next.state.round,6);assert.deepEqual(game.decode(game.encode(next.state)),next.state);
    await h.locator('#finalLedger:visible').waitFor();await g.locator('#finalLedger:visible').waitFor();
    assert.deepEqual(clients.flatMap(c=>c.errors),[]);console.log('PASS 1440/320 LAN: two browser seats plus hard Riverwalkers/easy/standard computers, mixed expansions, reconnect and six rounds.');
  }finally{for(const c of clients)await c.ctx.close();await room.close();}
}
(async()=>{const browser=await chromium.launch();try{await offlineSeats(browser);await roomSeats(browser);}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
