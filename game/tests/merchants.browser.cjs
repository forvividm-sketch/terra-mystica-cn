'use strict';
const assert=require('node:assert/strict'),path=require('node:path'),{pathToFileURL}=require('node:url');
const root=path.resolve(__dirname,'..'),game=require('../slices/frontier-v2/model.js'),{startRoom}=require('../lan/host.cjs');
let chromium;try{({chromium}=require('playwright'));}catch(e){if(e.code!=='MODULE_NOT_FOUND'||!process.env.APPDATA)throw e;({chromium}=require(path.join(process.env.APPDATA,'npm/node_modules/playwright')));}
const key='tm.frontier.v2';
async function client(browser,url,width,offline=false){
  const ctx=await browser.newContext({offline,viewport:{width,height:900}}),page=await ctx.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());page.setDefaultTimeout(12000);
  await page.goto(url);return {ctx,page,errors};
}
async function layout(page,file){
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1),'page wider than viewport');
  const broken=await page.locator('img:visible').evaluateAll(async imgs=>(await Promise.all(imgs.map(async i=>{try{await i.decode();return null;}catch{return i.src;}}))).filter(Boolean));
  assert.deepEqual(broken,[]);
  if(process.env.TM_SEA_SHOTS){
    await require('node:fs/promises').mkdir(process.env.TM_SEA_SHOTS,{recursive:true});
    await page.locator('#board').scrollIntoViewIfNeeded();await page.screenshot({path:path.join(process.env.TM_SEA_SHOTS,file+'.png')});
  }
}
async function local(browser){
  const {ctx,page,errors}=await client(browser,pathToFileURL(path.join(root,'index.html')).href,320,true);
  try{
    await page.locator('#newMerchants').click();
    assert.equal(await page.locator('#localScenario').inputValue(),'merchants');assert.equal(await page.locator('#localHuman option').count(),14);
    assert.equal(await page.locator('#localFiMethod').isVisible(),false);assert.equal(await page.locator('#localFiOrder').isVisible(),false);
    await page.locator('#localScenario').selectOption('fire-ice-merchants');
    assert.equal(await page.locator('#localHuman option').count(),20);assert.equal(await page.locator('#localFiMethod').isVisible(),true);
    await page.locator('#localScenario').selectOption('merchants');await page.locator('#localFiMap').selectOption('lakes');
    await page.locator('#localSeed').fill('19');await page.locator('#localPreferNew').check();
    const expected=await page.locator('#localDraw [data-deck="roundTiles"] li').evaluateAll(els=>els.map(e=>e.dataset.card));
    assert.equal(expected.length,6);assert.ok(expected.every(k=>k.startsWith('ms-r')));
    assert.ok(await page.locator('#localDraw [data-deck="bonusPool"] [data-card^="ms-b-"]').count()>=2);
    await page.locator('#startLocal').click();await page.locator('#board .hex.legal').first().waitFor();
    const state=async()=>game.decode(await page.evaluate(k=>JSON.parse(localStorage.getItem(k)).game,key));
    assert.deepEqual((await state()).roundTiles,expected);
    for(let i=0;i<8;i++){
      if((await state()).phase==='sea-dock' && game.actor(await state())==='witches')break;
      await page.waitForFunction(()=>document.querySelector('#board .hex.legal')!==null);
      if((await state()).phase==='sea-dock')break;
      const s=await state(),river=s.board.filter(h=>h.terrain==='river');
      const near=game.options(s).find(o=>o.cell&&river.some(r=>{const h=s.board.find(x=>x.id===o.cell);return Math.max(Math.abs(h.q-r.q),Math.abs(h.r-r.r),Math.abs(h.q+h.r-r.q-r.r))===1;}));
      await page.locator(near?'#board [data-cell="'+near.cell+'"]':'#board .hex.legal').first().click();await page.locator('#perform').click();
    }
    await page.locator('#actionTitle').filter({hasText:'放置码头'}).waitFor();
    const dock=await page.locator('#board .hex.legal').first().getAttribute('data-cell');
    await page.locator('#board [data-cell="'+dock+'"]').click();await page.locator('#perform').click();
    await page.locator('#board [data-dock="witches"]').waitFor();await page.reload();
    await page.locator('#board [data-dock="witches"]').waitFor();assert.equal((await state()).fleet.docks.witches,dock);
    assert.ok(await page.locator('[data-fleet="witches"]').isVisible());
    await layout(page,'merchants-lakes-320');
    await page.locator('#newFireIce').click();await page.locator('#localScenario').selectOption('fire-ice-merchants');await page.locator('#localHuman').selectOption('ice-maidens');
    await page.locator('#startLocal').click();await page.locator('#fireIceAction').selectOption(JSON.stringify({type:'fi-terrain',id:'forest'}));await page.locator('#fireIceApply').click();
    assert.equal(await page.locator('#fireIceAction option').count(),16);await page.locator('#fireIceAction').selectOption(JSON.stringify({type:'fi-favor',id:'ms-f-water'}));
    await page.locator('#fireIceApply').click();assert.ok((await state()).players['ice-maidens'].favors.includes('ms-f-water'));assert.deepEqual(errors,[]);
    const rules=require('../slices/frontier-v2/fire-ice-auction.js');let seed=0;
    while(!rules.create(['witches','engineers'],seed).pool.includes('ice-maidens'))assert.ok(++seed<100);
    await page.locator('#newMerchants').click();await page.locator('#localScenario').selectOption('fire-ice-merchants');await page.locator('#localFiMethod').selectOption('auction');
    await page.locator('#localSeed').fill(String(seed));await page.locator('#startLocal').click();
    const auction=name=>page.locator('#localAuctionTable [data-auction="'+name+'"]');
    await auction('amount').fill('15');await auction('submit').click();await auction('faction').waitFor();await page.reload();
    await auction('faction').selectOption('ice-maidens');await auction('position').selectOption('1');await auction('submit').click();
    assert.equal((await state()).scenario,'fire-ice-merchants');assert.equal((await state()).players['ice-maidens'].vp,25);
    await page.locator('#fireIceApply').click();assert.equal(await page.locator('#fireIceAction option').count(),16);
    await page.locator('#fireIceAction').selectOption(JSON.stringify({type:'fi-favor',id:'ms-f-air'}));await page.locator('#fireIceApply').click();
    assert.ok((await state()).players['ice-maidens'].favors.includes('ms-f-air'));assert.deepEqual(errors,[]);
    console.log('PASS 320 px offline: 14/20 faction switch, seeded new-scroll preview, placement, dock and reload.');
  }finally{await ctx.close();}
}
async function trade(browser){
  const order=['witches','engineers'],cards=require('../slices/frontier-v2/merchants-components.js');
  let seed=0;while(!['ms-b-move','ms-b-trade'].every(id=>cards.draw(order,seed,undefined,true).bonusPool.includes(id))){assert.ok(++seed<200);}
  let s=game.initial(order,'merchants',seed,undefined,{map:'original',final:'trade-markers',variableOrder:false,preferNew:true});
  const homes={witches:['A3','C7'],engineers:['A2','C11']};
  for(let i=0;s.phase!=='action';i++){
    assert.ok(i<25,s.phase);const opts=game.options(s),id=game.actor(s);let pick;
    if(s.phase==='setup-dwelling')pick=opts.find(o=>o.cell===homes[id][s.board.filter(h=>h.owner===id).length]);
    else if(s.phase==='sea-dock')pick=opts.find(o=>o.cell===homes[id][0]);
    else if(s.phase==='setup-bonus')pick=opts.find(o=>id==='witches'?o.cmd.id==='ms-b-move':!o.cmd.id.startsWith('ms-b-'));
    else if(s.phase==='sea-choice')pick=opts.find(o=>o.cell==='B2');
    assert.ok(pick,s.phase+' '+id);s=game.dispatch(s,pick.cmd);
  }
  assert.ok(s.fleet.ships.witches.includes('B2'));assert.equal(game.actor(s),'witches');
  for(let i=0;s.round!==2||s.phase!=='action'||game.actor(s)!=='witches';i++){
    const opts=game.options(s),who=game.actor(s);let pick;
    if(s.phase==='action'){
      const planned=(who==='witches'?['A3','C7']:['A2']).find(id=>s.board.find(h=>h.id===id).building==='dwelling');
      if(s.round===1&&planned)pick=opts.find(o=>o.cmd.type==='upgrade'&&o.cell===planned);
      if(s.round===1&&!pick && who==='engineers')pick=opts.find(o=>o.cmd.type==='temple'&&o.cell==='A2');
      if(s.round===1&&!pick && who==='witches'&&!s.players.engineers.passed)pick=opts.find(o=>o.cmd.type==='temple'&&o.cell==='A3');
      if(!pick)pick=opts.find(o=>o.cmd.type==='pass'&&(who==='witches'?o.cmd.bonus==='ms-b-trade':o.cmd.bonus!=='ms-b-trade'));
    }else pick=opts.find(o=>o.cmd.type==='leech'&&o.cmd.accept)||opts.find(o=>o.cmd.type==='cult-spade-forfeit')||opts[0];
    assert.ok(i<35&&pick,'prepare commercially connected two-ship replay: '+s.phase+' '+who);s=game.dispatch(s,pick.cmd);
  }
  assert.equal(s.players.engineers.passed,true);assert.equal(s.board.find(h=>h.id==='A2').building,'temple');
  if(!s.players.witches.bowls[2])s=game.dispatch(s,{type:'burn'});
  const obtain=game.options(s).find(o=>o.cmd.type==='sea-obtain'&&o.cmd.source==='bonus');
  const packet={human:'witches',difficulty:'easy',botLevels:{engineers:'easy'},game:game.encode(s)};
  const {ctx,page,errors}=await client(browser,pathToFileURL(path.join(root,'index.html')).href,1440,true);
  try{
    await page.locator('#newMerchants').waitFor();
    await page.evaluate(([k,p])=>localStorage.setItem(k,JSON.stringify(p)),[key,packet]);await page.reload();
    await page.locator('#board [data-cell="B2"] [data-ship="witches"]').waitFor();
    const state=async()=>game.decode(await page.evaluate(k=>JSON.parse(localStorage.getItem(k)).game,key));
    assert.equal(await page.locator('#publicPowers [data-power^="sea-"]').count(),3);
    await page.locator('#publicPowers [data-power="sea-obtain"]').click();
    await page.locator('#board .legal[data-cell="B2"]').click();await page.locator('#perform').click();
    await page.locator('#publicPowers [data-power="sea-obtain"][data-used-by="witches"]').waitFor();
    assert.equal((await state()).fleet.ships.witches.filter(c=>c==='B2').length,2);
    await page.evaluate(([k,p])=>localStorage.setItem(k,JSON.stringify(p)),[key,packet]);await page.reload();
    await page.locator('#seaAction').selectOption(JSON.stringify(obtain.cmd));await page.locator('#seaApply').click();
    await page.locator('#board .legal[data-cell="B2"]').click();await page.locator('#perform').click();
    await page.locator('#board [data-cell="B2"] [data-ship="witches"][data-count="2"]').waitFor();
    const start=game.options(await state()).find(o=>o.cmd.type==='sea-begin'&&o.cmd.source==='board');
    await page.locator('#seaAction').selectOption(JSON.stringify(start.cmd));await page.locator('#seaApply').click();
    await page.locator('#board .legal[data-cell="A2"]').click();
    const target=game.options(await state()).filter(o=>o.cell==='A2'),second=target.findIndex(o=>o.cmd.ship===1);
    assert.ok(second>=0&&target.some(o=>o.cmd.ship===0));await page.locator('#choice').selectOption(String(second));await page.locator('#perform').click();
    if((await state()).phase==='sea-move'){
      const end=game.options(await state()).find(o=>o.cmd.type==='sea-end-move');
      await page.locator('#seaAction').selectOption(JSON.stringify(end.cmd));await page.locator('#seaApply').click();
    }
    await page.locator('#actionTitle').filter({hasText:'结算贸易'}).waitFor();
    await page.reload();await page.locator('#board .legal[data-cell="A2"]').click();
    const before=await state(),reward=game.options(before).filter(o=>o.cell==='A2')[1],offer=game.dispatch(before,reward.cmd);
    const rewards=await page.locator('#choice option').allTextContents();assert.ok(new Set(rewards).size>1);await page.locator('#choice').selectOption('1');await page.locator('#perform').click();
    await page.locator('#board [data-cell="A2"] [data-trade="witches"]').waitFor();const resolved=await state();
    assert.ok(resolved.fleet.markers.witches.includes('A2'));assert.ok(!resolved.fleet.ships.witches.includes('A2'));
    await layout(page,'merchants-trade-1440');
    assert.equal(offer.phase,'offer');assert.equal(offer.offer.to,'engineers');
    const answering={human:'engineers',difficulty:'easy',botLevels:{witches:'easy'},game:game.encode(offer)};
    await page.evaluate(([k,p])=>localStorage.setItem(k,JSON.stringify(p)),[key,answering]);await page.reload();await page.locator('#decline').click();
    assert.equal((await state()).players.witches.vp,offer.players.witches.vp);assert.ok((await state()).fleet.markers.witches.includes('A2'));
    assert.deepEqual(errors,[]);
    console.log('PASS offline replay: A3 dock, two ships at B2, second ship sails to A2 temple; reload trade choice and owner response, decline power without undoing the trade.');
  }finally{await ctx.close();}
}
async function lan(browser){
  const room=await startRoom({bind:'127.0.0.1',port:0,gameRoot:root}),clients=[];
  async function open(width){const c=await client(browser,room.localUrl,width);clients.push(c);await c.page.locator('#lanDialog[open]').waitFor();return c.page;}
  async function act(page,id,click){
    const wait=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/'+id&&r.request().method()==='POST');
    const [r]=await Promise.all([wait,click()]),snap=await r.json();assert.equal(r.status(),200,snap.error);return snap;
  }
  try{
    const host=await open(1440),guest=await open(320);
    let h=await act(host,'host',()=>host.locator('#hostRoom').click());const ht=h.token,code=h.code;
    await act(host,'config',()=>host.locator('[data-seat="wasteland"]').selectOption('ai.easy'));
    await act(host,'config',()=>host.locator('[data-seat="lakes"]').selectOption('ai.standard'));
    await guest.locator('#joinSeat').selectOption('engineers');await guest.locator('#joinCode').fill(code);
    const gt=(await act(guest,'join',()=>guest.locator('#joinRoom').click())).token;
    await host.waitForFunction(()=>!document.querySelector('#startRoom').disabled);
    await host.locator('#roomScenario').selectOption('fire-ice-merchants');await host.locator('#roomSeed').fill('19');
    await host.locator('#roomFiMap').selectOption('fjords');await host.locator('#roomFiFinal').selectOption('trade-markers');
    await host.locator('#roomFiOrder').check();await host.locator('#roomPreferNew').check();
    h=await act(host,'start',()=>host.locator('#startRoom').click());
    const deal=h.draft.deal;
    for(const [page,id,land] of [[host,'ice-maidens','forest'],[guest,'cultists',null]]){
      await page.locator('#pickForm:visible').waitFor();await page.locator('#pickFaction').selectOption(id);
      if(land)await page.locator('#pickTerrain').selectOption(land);
      if(id==='ice-maidens'){
        assert.equal(await page.locator('#pickFavor option').count(),16);
        await page.locator('#pickFavor').selectOption('ms-f-water');
      }
      h=await act(page,'pick-faction',()=>page.locator('#pickApply').click());
    }
    assert.equal(h.state.order.length,5);assert.deepEqual(h.state.roundTiles,deal.roundTiles);assert.deepEqual(h.state.bonus.pool,deal.bonusPool);
    assert.ok(h.state.players['ice-maidens'].favors.includes('ms-f-water'));
    await host.locator('.desk-title h2').filter({hasText:'海洋商人'}).waitFor();
    await host.locator('#board .hex.legal').first().click();h=await act(host,'action',()=>host.locator('#perform').click());
    await guest.reload();await guest.locator('.desk-title h2').filter({hasText:'海洋商人'}).waitFor();
    let checked=false;
    for(let i=0;h.state.phase!=='done';i++){
      assert.ok(i<950,'mixed human decision bound');const who=game.actor(h.state),token=who==='ice-maidens'?ht:gt;
      assert.ok(['ice-maidens','cultists'].includes(who),who);
      if(!checked && h.state.fleet.docks['ice-maidens']){
        await host.locator('#board [data-dock="ice-maidens"]').waitFor();await layout(host,'mixed-fjords-1440');checked=true;
      }
      const cmd=game.computer(h.state,'standard');assert.ok(cmd,who+' '+h.state.phase);
      const res=await fetch(new URL('api/action',room.localUrl),{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+token},body:JSON.stringify({revision:h.revision,cmd})});
      h=await res.json();assert.equal(res.status,200,who+' '+JSON.stringify(cmd)+' '+h.error);
    }
    assert.ok(checked);assert.equal(h.state.round,6);assert.deepEqual(game.decode(game.encode(h.state)),h.state);
    for(const page of [host,guest]){
      await page.locator('#finalLedger:visible').waitFor();assert.equal(await page.locator('[data-final-seat]').count(),5);
      assert.match(await page.locator('#finalRows').innerText(),/贸易标记/);
    }
    assert.deepEqual(clients.flatMap(c=>c.errors),[]);
    console.log('PASS 1440/320 px LAN: two independent human seats + three mixed-difficulty computers, cross-expansion draft, reconnect and shared six-round result.');
  }finally{for(const c of clients)await c.ctx.close();await room.close();}
}
(async()=>{const browser=await chromium.launch();try{await local(browser);await trade(browser);await lan(browser);}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
