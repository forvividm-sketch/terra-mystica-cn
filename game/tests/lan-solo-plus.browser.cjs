'use strict';
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs/promises');
const {startRoom}=require('../lan/host.cjs'),game=require('../slices/frontier-v2/model.js'),gameRoot=path.resolve(__dirname,'..');
let chromium;try{({chromium}=require('playwright'));}catch(e){if(e.code!=='MODULE_NOT_FOUND'||!process.env.APPDATA)throw e;({chromium}=require(path.join(process.env.APPDATA,'npm/node_modules/playwright')));}
const saveKey='tm.frontier.v2',saved=p=>p.evaluate(k=>localStorage.getItem(k),saveKey);
const at=(p,id)=>p.locator('#'+id),route=(r,id,method)=>new URL(r.url()).pathname==='/api/'+id&&r.request().method()===method;
async function post(p,id,click){
  const [response]=await Promise.all([p.waitForResponse(r=>route(r,id,'POST')),click()]),result=await response.json();
  assert.equal(response.status(),200,id+': '+(result.error||response.status()));return result;
}
async function synced(p,revision){
  // Each client polls independently. An enabled action from the previous turn is not acknowledgement.
  await p.waitForResponse(async r=>route(r,'state','GET')&&r.ok()&&(await r.json()).revision===revision);
}
async function shot(p,name){
  if(!process.env.TM_LAN_SOLO_SHOTS)return;
  await fs.mkdir(process.env.TM_LAN_SOLO_SHOTS,{recursive:true});await p.screenshot({path:path.join(process.env.TM_LAN_SOLO_SHOTS,name+'.png')});
}
async function run(browser){
  const room=await startRoom({port:0,bind:'127.0.0.1',gameRoot}),errors=[],clients=[];
  try{
    async function open(ctx){
      const page=await ctx.newPage();page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());page.setDefaultTimeout(12000);
      await page.goto(room.localUrl);await page.locator('#lanDialog[open]').waitFor();return page;
    }
    async function client(width,seed){
      const ctx=await browser.newContext({viewport:{width,height:900}});clients.push(ctx);
      const save=JSON.stringify({human:'engineers',botLevels:{},game:game.encode(game.initialSolo('engineers',seed,'automa'))});
      await ctx.addInitScript(([k,v])=>{if(localStorage.getItem(k)===null)localStorage.setItem(k,v);},[saveKey,save]);
      return {ctx,page:await open(ctx),save};
    }
    const owner=await client(1440,31),visitor=await client(320,72),h=owner.page;let g=visitor.page;
    let snap=await post(h,'host',()=>at(h,'hostRoom').click());const hostToken=snap.token;
    assert.equal(snap.canSoloPlus,true,'room must advertise the official two-human variant');
    assert.ok(await at(h,'roomSoloPlus').isDisabled());assert.ok(await at(g,'roomSoloPlus').isHidden());
    const lobby=snap.seats;await at(g,'joinSeat').selectOption('engineers');await at(g,'joinCode').fill(snap.code);
    snap=await post(g,'join',()=>at(g,'joinRoom').click());const guestToken=snap.token;
    await at(h,'roomSoloPlus').click();await at(h,'closeSolo').click();assert.equal(await saved(h),owner.save);
    await at(h,'roomSoloPlus').click();await at(h,'soloMode').selectOption('fire-ice-merchants');
    await at(h,'soloFirstSeat').selectOption('engineers');await at(h,'soloHuman').selectOption('ice-maidens');await at(h,'soloHumanTerrain').selectOption('forest');
    await at(h,'soloSecond').selectOption('engineers');await at(h,'soloTerrain').selectOption('lakes');
    await at(h,'soloMap').selectOption('original');await at(h,'soloFinal').selectOption('none');await at(h,'soloLevel').selectOption('automachtig');await at(h,'soloSeed').fill('29816');
    assert.ok(await at(h,'soloOpponent').isDisabled());assert.equal(await at(h,'soloOpponent').inputValue(),'simpletons');assert.equal(await h.locator('#soloRoundList li').count(),6);
    await shot(h,'host-setup-1440');snap=await post(h,'start-solo',()=>at(h,'startSolo').click());
    assert.equal(snap.playingAs,'engineers');assert.equal(snap.lineup.engineers,'ice-maidens');assert.equal(snap.seats.length,3);
    assert.equal(snap.state.solo.settings.seed,29816);assert.equal(snap.state.solo.level,'automachtig');assert.equal(snap.state.solo.opponent,'simpletons');
    for(const p of [h,g])await p.locator('[data-automa="simpletons"] .faction-name').filter({hasText:'简朴族'}).waitFor();
    const humans=()=>game.actor(snap.state)==='ice-maidens'?g:h;
    async function step(cmd,choose){
      const p=humans(),length=snap.state.actions.length;
      await synced(p,snap.revision);
      snap=await post(p,'action',()=>choose(p));assert.deepEqual(snap.state.actions[length],cmd);
    }
    const take=(cmd,selector,value,button)=>step(cmd,async p=>{await at(p,selector).selectOption(value);await at(p,button).click();});
    const cell=(type,id)=>step({type,id},async p=>{await p.locator('#board [data-cell="'+id+'"]').click();await at(p,'perform').click();});
    const favor={type:'fi-favor',id:'favor-fire-3'};await take(favor,'fireIceAction',JSON.stringify(favor),'fireIceApply');
    for(const id of ['bonus-passage','bonus-treasury'])await take({type:'setup-bonus',id},'bonusPick',id,'perform');
    for(const id of ['A3','A2','C5','A10'])await cell('setup-dwelling',id);
    for(const id of ['A3','A2'])await cell('sea-dock',id);
    await cell('upgrade','A3');await step({type:'leech',accept:true},p=>at(p,'perform').click());
    await cell('upgrade','A2');assert.equal(snap.state.phase,'offer');assert.equal(game.actor(snap.state),'ice-maidens');
    // Closing only the guest tab loses sessionStorage. Its same-context cookie restores the pending offer.
    const pending=snap;await g.close();g=await open(visitor.ctx);
    snap=await post(g,'recover',()=>at(g,'recoverRoom').click());assert.deepEqual(snap.state,pending.state);
    assert.equal(snap.revision,pending.revision);assert.equal(snap.playingAs,'ice-maidens');assert.equal(await saved(g),visitor.save);
    await shot(g,'guest-recovered-offer-320');await step({type:'leech',accept:false},p=>at(p,'decline').click());
    assert.ok(snap.state.actions.some(c=>c.type==='solo-turn'),'host drives the third seat after both humans respond');
    const tradeWitness=[];let apiMoves=0;
    // Accelerate routine human choices through the same authenticated room endpoint. Click trade responses in the browser.
    while(snap.state.phase!=='done'){
      assert.ok(apiMoves<600,'six rounds must terminate');
      const s=snap.state,actor=game.actor(s);assert.ok(['ice-maidens','engineers'].includes(actor),'a client may not act as Automa');
      if(s.phase==='offer'&&s.offer.trade&&s.offer.from===s.solo.bot&&!tradeWitness.includes(actor)){
        tradeWitness.push(actor);await step({type:'leech',accept:true},p=>at(p,'perform').click());continue;
      }
      const res=await fetch(new URL('api/action',room.localUrl),{method:'POST',headers:{'content-type':'application/json',
        authorization:'Bearer '+(actor==='engineers'?hostToken:guestToken)},body:JSON.stringify({revision:snap.revision,cmd:game.computer(s,'standard')})});
      snap=await res.json();assert.equal(res.status,200,snap.error);apiMoves++;
    }
    assert.deepEqual([...tradeWitness].sort(),['engineers','ice-maidens']);assert.ok(snap.state.fleet.markers[snap.state.solo.bot].length);
    assert.equal(snap.state.round,6);assert.deepEqual(game.decode(game.encode(snap.state)),snap.state);
    for(const p of [h,g]){
      await at(p,'finalLedger').waitFor();assert.match(await at(p,'finalRows').innerText(),/简朴族/);
      assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1));
    }
    assert.equal(await at(g,'finalRows').innerText(),await at(h,'finalRows').innerText());await shot(h,'host-scoring-1440');
    const marks=snap.state.fleet.markers[snap.state.solo.bot].join('、');
    snap=await post(h,'rematch',()=>at(h,'perform').click());assert.equal(snap.started,false);assert.equal(snap.lineup,null);
    assert.deepEqual(snap.seats.map(s=>s.mode),lobby.map(s=>s.id==='engineers'?'human':s.mode));
    await at(h,'roomSoloPlus').waitFor();await g.locator('#lanDialog[open]').waitFor();assert.ok(await at(g,'roomSoloPlus').isHidden());
    snap=await post(h,'start',()=>at(h,'startRoom').click());assert.ok(snap.started&&!snap.state.solo);
    assert.equal(await saved(h),owner.save);assert.equal(await saved(g),visitor.save);assert.deepEqual(errors,[]);
    console.log('PASS LAN solo-plus: guest-first ice/engineers vs Simpletons, seed 29816. A3/A2 upgrades and both leech choices clicked; guest tab restored during leech. Trade responses:',tradeWitness.join('、'),'Automa exports:',marks,'routine API moves:',apiMoves,'; six-round replay, rematch, original lobby and separate offline saves intact.');
  }finally{for(const ctx of clients)await ctx.close();await room.close();}
}
(async()=>{const b=await chromium.launch();try{await run(b);}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
