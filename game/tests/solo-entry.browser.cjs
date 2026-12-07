'use strict';
const assert=require('node:assert/strict'),path=require('node:path'),{pathToFileURL}=require('node:url');
const game=require('../slices/frontier-v2/model.js'),key='tm.frontier.v2';
let chromium;try{({chromium}=require('playwright'));}catch(e){if(e.code!=='MODULE_NOT_FOUND'||!process.env.APPDATA)throw e;({chromium}=require(path.join(process.env.APPDATA,'npm/node_modules/playwright')));}
(async()=>{
  const b=await chromium.launch();
  try{
    const c=await b.newContext({offline:true,viewport:{width:320,height:900}}),p=await c.newPage(),errors=[];
    p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());p.setDefaultTimeout(15000);
    const packet=()=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)),key),state=async()=>game.decode((await packet()).game);
    await p.goto(pathToFileURL(path.join(__dirname,'../index.html')).href);
    await p.locator('#newSolo:visible').waitFor();const before=await packet();await p.locator('#newSolo').click();await p.locator('#closeSolo').click();assert.deepEqual(await packet(),before);
    await p.locator('#newSolo').click();await p.locator('#soloMode').selectOption('intro');assert.equal(await p.locator('#soloHuman option').count(),2);assert.equal(await p.locator('#soloLevel option').count(),5);
    await p.locator('#soloHuman').selectOption('engineers');await p.locator('#soloLevel').selectOption('automa');
    await p.locator('#soloSeed').fill('4294967296');assert.ok(await p.locator('#startSolo').isDisabled());
    await p.locator('#soloSeed').fill('3120');await p.locator('#startSolo').click();
    let s=await state();assert.equal(s.scenario,'solo-simpletons');assert.equal(s.solo.level,'automa');assert.equal(s.active,'engineers');
    assert.equal(await p.locator('#difficultyField').isVisible(),false);
    await p.locator('#bonusPick').selectOption({index:1});await p.locator('#perform').click();
    for(let i=0;i<2;i++){await p.locator('#board .hex.legal').first().click();await p.locator('#perform').click();}
    s=await state();assert.equal(s.phase,'action');assert.ok(await p.locator('#board [data-solo-mark]').count()>0);
    const humanMove=game.options(s).find(o=>o.cmd.type==='upgrade');
    assert.ok(humanMove);await p.locator('[data-cell="'+humanMove.cell+'"]').click();await p.locator('#perform').click();
    await p.waitForFunction(k=>JSON.parse(JSON.parse(localStorage.getItem(k)).game).actions.some(a=>a.type==='solo-turn'),key);
    s=await state();await p.reload();assert.deepEqual(await state(),s);
    assert.equal(await p.locator('[data-faction="lakes"] .faction-name').textContent(),'简朴族');
    const body=await p.locator('main').innerText();assert.doesNotMatch(body,/群居族/);assert.match(body,/余牌/);
    await p.locator('#undo').click();assert.ok((await state()).actions.length<s.actions.length);
    await p.setViewportSize({width:1440,height:900});
    let prev;
    for(let i=0;s.phase!=='done';i++){
      assert.ok(i<650);if(game.actor(s)==='engineers')prev=s;
      const available=game.options(s),cmd=game.actor(s)!=='engineers'?game.computer(s):(available.find(o=>o.cmd.type==='pass')||available[0]).cmd;
      s=game.dispatch(s,cmd);
    }
    const saved=await packet();await p.evaluate(([k,v])=>localStorage.setItem(k,JSON.stringify(v)),[key,{...saved,game:game.encode(prev)}]);
    await p.reload();
    const row=game.options(prev).find(o=>o.cmd.type==='pass');assert.ok(row,prev.phase);await p.locator('#pass').click();
    await p.locator('#finalLedger:visible').waitFor({timeout:30000});
    assert.deepEqual((await state()).finalScore,s.finalScore);assert.equal(await p.locator('[data-final-seat]').count(),2);
    assert.doesNotMatch(await p.locator('#finalRows').innerText(),/群居族/);assert.deepEqual(errors,[]);
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1));await c.close();
    console.log('PASS official Simpletons: two entry factions, five deck levels, no replacement on cancel, legal placement, marked buildings, automated card, refresh/undo and six-round scoring at 320/1440.');
  }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
