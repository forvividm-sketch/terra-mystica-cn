'use strict';
const assert=require('node:assert/strict'),path=require('node:path'),{pathToFileURL}=require('node:url');
const game=require('../slices/frontier-v2/model.js'),key='tm.frontier.v2';
const components=require('../slices/frontier-v2/solo-components.js');
let chromium;try{({chromium}=require('playwright'));}catch(e){if(e.code!=='MODULE_NOT_FOUND'||!process.env.APPDATA)throw e;({chromium}=require(path.join(process.env.APPDATA,'npm/node_modules/playwright')));}
const settingsModes=['base','fire-ice','merchants','fire-ice-merchants'];
const file=pathToFileURL(path.join(__dirname,'../index.html')).href;
const riverNext=(s,id)=>{const a=s.board.find(h=>h.id===id);return s.board.some(b=>b.terrain==='river'&&Math.max(Math.abs(a.q-b.q),Math.abs(a.r-b.r),Math.abs(a.q+a.r-b.q-b.r))===1);};

async function run(b){
  const ctx=await b.newContext({offline:true,viewport:{width:320,height:900}}),p=await ctx.newPage(),errors=[];
  p.setDefaultTimeout(10000);p.on('pageerror',err=>errors.push(err.message));
  let confirmStart=true;p.on('dialog',d=>confirmStart?d.accept():d.dismiss());
  const get=sel=>p.locator('#'+sel),packet=()=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
  const state=async()=>game.decode((await packet()).game);
  const values=sel=>get(sel).locator('option').evaluateAll(os=>os.map(o=>o.value));
  const preview=()=>get('soloRoundList').locator('li').evaluateAll(rows=>rows.map(r=>r.dataset.tile));
  async function shot(name,focus){
    if(!process.env.TM_SOLO_SHOTS)return;
    const target=process.env.TM_SOLO_SHOTS;await require('node:fs/promises').mkdir(target,{recursive:true});
    if(focus)await focus.scrollIntoViewIfNeeded();await p.screenshot({path:path.join(target,name+'.png')});
  }
  await p.goto(file);await get('newSolo').click();
  assert.equal(await get('soloMode').inputValue(),'base');
  const modes=await values('soloMode');for(const mode of settingsModes)assert.ok(modes.includes(mode),mode);
  assert.equal((await values('soloOpponent')).length,10);
  await get('soloHuman').selectOption('giants');assert.ok(!(await values('soloOpponent')).includes('blight'));
  assert.match(await get('soloPairingNote').textContent(),/规则书.*巨人.*荒芜族/);
  await get('soloMode').selectOption('fire-ice');await get('soloHuman').selectOption('riverwalkers');await get('soloHumanTerrain').selectOption('mountains');
  assert.match(await get('soloPairingNote').textContent(),/官方选色规则待核/);
  assert.ok(!(await values('soloOpponent')).includes('symbionts'));await get('soloPeople').selectOption('2');
  assert.ok(!(await values('soloSecond')).includes('engineers'));assert.ok(!(await values('soloTerrain')).includes('mountains'));
  await get('soloPeople').selectOption('1');await get('soloMode').selectOption('base');await get('soloHuman').selectOption('witches');
  const original=await packet();await get('soloSeed').fill('1729');const first=await preview();assert.equal(first.length,6);
  await get('soloSeed').fill('9991');assert.notDeepEqual(await preview(),first);await get('soloSeed').fill('1729');assert.deepEqual(await preview(),first);
  assert.equal(await p.locator('#soloDraw,#soloFaces,#soloFaceRows').count(),0);
  confirmStart=false;await get('startSolo').click();assert.deepEqual(await packet(),original);await get('closeSolo').click();confirmStart=true;

  async function start(mode,seed){
    await get('newSolo').click();await get('soloMode').selectOption(mode);await get('soloSeed').fill(String(seed));
    const people=await values('soloHuman');
    const human=mode.includes('fire-ice')&&people.includes('ice-maidens')?'ice-maidens':'witches';
    await get('soloHuman').selectOption(human);
    const opponents=await values('soloOpponent'),opponent=opponents.find(id=>!['simpletons','intro'].includes(id));assert.ok(opponent);
    await get('soloOpponent').selectOption(opponent);
    await get('soloLevel').selectOption('automa');await get('soloPreview').locator('summary').click();const rounds=await preview();
    assert.deepEqual(rounds,components.drawRounds(seed,mode.includes('merchants'),'v3'));
    const previewFaces=await get('soloRoundList').locator('small').allTextContents();
    assert.equal(previewFaces.length,6);for(const face of previewFaces)assert.match(face,/让过 \+\d+ 分 · 轮牌宗教：[火水地风]/);
    assert.equal(rounds.length,6);assert.equal(await get('startSolo').isDisabled(),false,await get('soloWarning').textContent());
    assert.ok(await p.evaluate(()=>document.querySelector('#soloDialog').scrollWidth<=document.querySelector('#soloDialog').clientWidth+1));
    await get('startSolo').click();let s=await state();assert.ok(s.solo.full);assert.equal(s.solo.settings.mode,mode);
    assert.deepEqual(s.roundTiles,rounds);assert.equal(s.solo.opponent,opponent);
    assert.equal(JSON.parse((await packet()).game).version,24);assert.equal(s.solo.settings.faces,undefined);
    assert.equal(await p.locator('[data-automa] .faction-name').textContent(),s.solo.label);
    return {s,human};
  }
  async function initialTurns(human){
    for(let i=0;i<30;i++){
      const s=await state();if(s.phase==='action'&&game.actor(s)===human)return s;
      if(game.actor(s)===s.solo.bot){await p.waitForFunction(([k,n])=>JSON.parse(JSON.parse(localStorage.getItem(k)).game).actions.length>n,[key,s.actions.length]);continue;}
      if(s.phase==='setup-bonus'){await get('bonusPick').selectOption({index:1});await get('perform').click();}
      else if(s.phase==='setup-dwelling'||s.phase==='sea-dock'){
        const opts=game.options(s).filter(o=>o.cell);const h=opts.find(o=>riverNext(s,o.cell))||opts[0];assert.ok(h,s.phase);
        await p.locator('#board [data-cell="'+h.cell+'"]').click();await get('perform').click();
      }else if(s.phase.startsWith('fi-')&&await get('fireIceApply').isVisible()){await get('fireIceApply').click();}
      else if(s.phase.startsWith('sea-')&&await get('seaApply').isVisible()){await get('seaApply').click();}
      else throw Error('Unhandled opening: '+s.phase);
    }
    throw Error('Opening did not end.');
  }
  for(const [i,mode] of settingsModes.entries()){
    await p.setViewportSize({width:i%2?1440:320,height:900});
    const {s,human}=await start(mode,29813+i),active=await initialTurns(human);
    const title=await p.locator('.desk-title h2').textContent();assert.ok(title.includes(s.solo.label));
    assert.ok(await p.locator('#board [aria-label*="'+s.solo.label+'"]').count()>0);
    await p.reload();assert.deepEqual(await state(),active);
    await get('bonusPick').selectOption({index:1});await get('pass').click();
    await p.waitForFunction(k=>JSON.parse(JSON.parse(localStorage.getItem(k)).game).actions.some(c=>c.type==='solo-turn'),key);
    await get('undo').click();assert.deepEqual(await state(),active);
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1));
    if(i===settingsModes.length-1){
      // Replay a legal midgame into the isolated browser, then make the deciding move via the UI.
      let last=active,pre,cmd;
      for(let n=0;last.phase!=='done';n++){
        assert.ok(n<650);const bot=game.actor(last)===s.solo.bot,opts=game.options(last);
        const move=bot?game.computer(last):(opts.find(o=>o.cmd.type==='pass')||opts[0]).cmd;
        if(!bot&&last.round===6&&move.type==='pass'){pre=last;cmd=move;}
        last=game.dispatch(last,move);
      }
      assert.ok(pre);const save=await packet();
      await p.evaluate(([k,v])=>localStorage.setItem(k,JSON.stringify(v)),[key,{...save,game:game.encode(pre)}]);await p.reload();
      if(cmd.bonus)await get('bonusPick').selectOption(cmd.bonus);await get('pass').click();
      for(let i=0;i<40;i++){
        await p.waitForFunction(([k,h])=>{
          const g=window.Frontier,s=g.decode(JSON.parse(localStorage.getItem(k)).game);return s.phase==='done'||g.actor(s)===h;
        },[key,human]);
        const cursor=await state();if(cursor.phase==='done')break;
        const actual=last.actions[cursor.actions.length];assert.equal(actual?.type,'leech','Unexpected pending '+cursor.phase);
        await get(actual.accept?'perform':'decline').click();
      }
      await get('finalLedger').waitFor({state:'visible',timeout:30000});
      assert.deepEqual((await state()).finalScore,last.finalScore);assert.ok((await get('finalRows').innerText()).includes(s.solo.label));
      assert.ok(last.fleet.markers[s.solo.bot].length>0,'Automa trade never reached the coastal dwellings');
      assert.equal(await p.locator('#board [data-trade="'+s.solo.bot+'"]').count(),last.fleet.markers[s.solo.bot].length);
      await shot('solo-mixed-scoring-1440',get('finalLedger'));
      console.log('MIXED walk-through:',s.solo.settings,active.actions,last.log.filter(line=>line.includes('出口')).slice(0,2));
    }
  }
  await get('newSolo').click();await get('soloMode').selectOption('base');await get('soloPeople').selectOption('2');
  await get('soloHuman').selectOption('witches');await get('soloSecond').selectOption('engineers');
  assert.deepEqual(await values('soloOpponent'),['simpletons']);
  await get('soloSeed').fill('3120');await p.setViewportSize({width:320,height:900});
  await shot('solo-plus-seats-320',get('soloTitle'));await get('startSolo').click();
  let w=await state();assert.equal(w.order.length,3);assert.deepEqual((await packet()).humans,['witches','engineers']);
  const by=new Set();
  for(let n=0;n<30&&by.size<2;n++){
    w=await state();const who=game.actor(w);
    if(who===w.solo.bot){await p.waitForFunction(([k,n])=>JSON.parse(JSON.parse(localStorage.getItem(k)).game).actions.length>n,[key,w.actions.length]);continue;}
    if(w.phase==='setup-bonus'){await get('bonusPick').selectOption({index:1});await get('perform').click();}
    else if(w.phase==='setup-dwelling'){await p.locator('#board .hex.legal').first().click();await get('perform').click();}
    else if(w.phase==='action'){await get('bonusPick').selectOption({index:1});await get('pass').click();}
    else throw Error('Unhandled plus variant choice '+w.phase);
    by.add(who);
  }
  assert.deepEqual([...by].sort(),['engineers','witches']);const paired=await packet(),stable=await state();
  await p.reload();assert.deepEqual(await state(),stable);await get('undo').click();assert.ok((await state()).actions.length<stable.actions.length);
  const forged={...paired,humans:['witches',stable.solo.bot]};
  await p.evaluate(([k,v])=>localStorage.setItem(k,JSON.stringify(v)),[key,forged]);await p.reload();
  assert.match(await get('saveStatus').innerText(),/原档保留/);assert.deepEqual(await packet(),forged);
  for(const opponent of ['symbionts','gognomes','blight']){
    let t=game.initialSoloTable({mode:'base',human:'witches',opponent,terrain:'lakes',seed:123});
    for(let n=0;n<180&&t.phase!=='done';n++){
      if(game.actor(t)==='witches'&&(opponent==='symbionts'?t.solo.cubes.length:opponent==='gognomes'?t.solo.achieved.length:t.solo.blighted&&t.solo.fallow))break;
      t=game.dispatch(t,game.computer(t,'standard'));
    }
    assert.equal(game.actor(t),'witches');await p.evaluate(([k,v])=>localStorage.setItem(k,JSON.stringify(v)),[key,{human:'witches',botLevels:{},game:game.encode(t)}]);await p.reload();
    const bot=p.locator('[data-automa="'+opponent+'"]');assert.equal(await bot.locator('.faction-name').textContent(),t.solo.label);
    if(opponent==='symbionts'){assert.ok(t.solo.cubes.length);assert.equal(await p.locator('.hex[data-solo-cube]').count(),t.solo.cubes.length);
      assert.match(await p.locator('.hex[data-solo-cube]').first().getAttribute('aria-label'),/共生族工人方块/);}
    if(opponent==='gognomes'){
      assert.equal(await bot.locator('[data-automa-goal]').count(),3);assert.equal(await bot.locator('[data-automa-goal][data-complete="true"]').count(),t.solo.achieved.length);
    }
    if(opponent==='blight')assert.match(await bot.innerText(),/荒芜地形.*休耕地形/);
  }
  // A recorded v23 face stays on the old board. Only a confirmed new table uses v24.
  const settings={mode:'merchants',map:'original',final:'none',human:'engineers',opponent:'simpletons',level:'automa',seed:0,
    terrain:'lakes',humanTerrain:'mountains',draw:'all',faces:{6:{vp:7,cult:'fire'}}};
  const old={human:'engineers',botLevels:{},game:JSON.stringify({version:23,scenario:'solo-box',settings,actions:[{type:'setup-bonus',id:'ms-b-trade'}]})};
  await p.evaluate(([k,v])=>localStorage.setItem(k,JSON.stringify(v)),[key,old]);await p.reload();
  assert.match(await get('roundSheetList').locator('li').nth(5).textContent(),/让过 \+7 分 · 轮牌宗教：火/);
  await get('undo').click();const previous=await packet();assert.equal(JSON.parse(previous.game).version,23);
  assert.deepEqual((await state()).actions,[]);await get('newSolo').click();
  assert.equal(await get('soloSeed').inputValue(),'0');assert.ok(await get('startSolo').isEnabled());
  const printed=game.soloRoundPlan({mode:'merchants',seed:0}).rounds[5];
  const label=await get('soloRoundList').locator('li').nth(5).textContent();assert.ok(label.includes('让过 +'+printed.vp+' 分'));
  await get('closeSolo').click();assert.deepEqual(await packet(),previous);
  await get('newSolo').click();await get('startSolo').click();const fresh=await state();
  assert.equal(JSON.parse((await packet()).game).version,24);
  assert.deepEqual(fresh.solo.roundFaces[5],{vp:printed.vp,cult:printed.cult});assert.equal(fresh.solo.settings.faces,undefined);
  assert.deepEqual(errors,[]);await ctx.close();
}
(async()=>{const b=await chromium.launch();try{await run(b);console.log('PASS offline Automa: four rulesets, faction and color setup, variable six-round tiles, map placement, deck action, cancel, reload, undo and mixed-expansion end scoring at 320/1440.');}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
