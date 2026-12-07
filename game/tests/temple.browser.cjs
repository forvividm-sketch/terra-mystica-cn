'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {fileURLToPath,pathToFileURL}=require('node:url');
let chromium;
try { ({chromium}=require('playwright')); }
catch(e){ if(e.code!=='MODULE_NOT_FOUND' || !process.env.APPDATA) throw e; ({chromium}=require(path.join(process.env.APPDATA,'npm/node_modules/playwright'))); }
const entry=pathToFileURL(path.resolve(process.argv[2]||path.join(__dirname,'../slices/frontier-v2/index.html'))).href;
const captures=process.argv[3] && path.resolve(process.argv[3]);
const saved=p=>p.evaluate(()=>localStorage.getItem('tm.frontier.v2'));
const tile=(p,id)=>p.locator('[data-cell="'+id+'"]');
const panel=(p,key)=>p.locator('[data-faction=witches] '+key);
async function turn(p){
  for(let i=0;i<10;i++){
    await p.waitForFunction(()=>!document.getElementById('pass').hidden||!document.getElementById('decline').hidden);
    if(await p.locator('#pass').isVisible())return;
    await p.locator('#decline').click();
  }
  throw Error('Did not return from neighbor responses');
}
async function layout(p,width){
  await p.setViewportSize({width,height:900});
  const dims=await p.evaluate(()=>{
    const rect=e=>{const r=e.getBoundingClientRect();return {x:r.left,right:r.right,height:r.height,width:r.width};};
    return {w:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth,controls:
      ['#favorChoice','#favorPreview','#perform'].map(s=>rect(document.querySelector(s)))};
  });
  assert.ok(dims.scroll<=dims.w+1,'page overflows');
  for(const c of dims.controls)assert.ok(c.x>=0 && c.right<=dims.w+1 && c.height>25 && c.width>30,'clipped favor control');
  if(captures){
    fs.mkdirSync(captures,{recursive:true});await p.screenshot({path:path.join(captures,'temple-favor-'+width+'.png'),fullPage:true});
  }
}
async function mixed(browser){
  const gameRoot=path.resolve(path.dirname(fileURLToPath(entry)),'../..'), {startRoom}=require(path.join(gameRoot,'lan/host.cjs'));
  const room=await startRoom({bind:'127.0.0.1',port:0,gameRoot}), problems=[], participants=[];
  try{
    async function participant(width){
      const ctx=await browser.newContext({viewport:{width,height:900}});
      participants.push(ctx);
      const p=await ctx.newPage();p.setDefaultTimeout(9000);
      p.on('pageerror',e=>problems.push(e.message));p.on('dialog',d=>d.accept());
      p.on('response',res=>{if(res.status()>=400)problems.push(res.status()+' '+new URL(res.url()).pathname);});
      await p.goto(room.localUrl);await p.locator('#lanDialog[open]').waitFor();return p;
    }
    async function change(p,endpoint,perform){
      const response=p.waitForResponse(r=>new URL(r.url()).pathname==='/api/'+endpoint && r.request().method()==='POST');
      await perform();const res=await response;assert.equal(res.status(),200);return res.json();
    }
    async function sync(p,state){
      await p.waitForFunction(n=>document.getElementById('moves').textContent==='行动 '+n && !document.getElementById('lanDialog').open,state.actions.length);
    }
    const host=await participant(1280),claim=await change(host,'host',()=>host.locator('#hostRoom').click());
    for(const [id,value] of [['engineers','closed'],['desert','closed'],['wasteland','open']])
      await change(host,'config',()=>host.locator('select[data-seat="'+id+'"]').selectOption(value));
    const red=await participant(390);
    await red.locator('#joinSeat').selectOption('wasteland');await red.locator('#joinCode').fill(claim.code);
    await change(red,'join',()=>red.locator('#joinRoom').click());
    let {state}=await change(host,'start',()=>host.locator('#startRoom').click());
    async function move(p,button,cell){
      await sync(p,state);if(cell)await tile(p,cell).click();
      ({state}=await change(p,'action',()=>p.locator(button).click()));
    }
    await move(host,'#perform','C4');await move(red,'#decline');
    await move(red,'#perform','C5');await move(host,'#decline');await move(host,'#pass');
    await move(red,'#perform','C5');assert.equal(state.phase,'offer');
    await sync(red,state);assert.equal(await red.locator('#favorChoice').isVisible(),false);
    await move(host,'#decline');assert.equal(state.pendingFavor.remaining,2);
    await sync(host,state);assert.match(await host.locator('#actionTitle').innerText(),/等待混沌法师选择恩惠/);
    await sync(red,state);await red.locator('#favorChoice').selectOption('favor-fire-3');await move(red,'#perform');
    assert.equal(state.pendingFavor.remaining,1);await red.reload();await sync(red,state);
    const choice=red.locator('#favorChoice');
    assert.equal(await choice.locator('[value="favor-fire-3"]').count(),0);
    assert.match(await red.locator('#favorCount').innerText(),/1/);
    await choice.selectOption('favor-earth-1');await move(red,'#perform');await sync(host,state);
    for(const p of [host,red]){
      await sync(p,state);
      assert.equal(await p.locator('[data-faction=wasteland] [data-favor]').count(),2);
      assert.deepEqual(await p.locator('#logList li').allTextContents(),state.log);
    }
    assert.deepEqual(problems,[]);
    console.log('PASS two LAN browsers: a passed neighbor responds before choices, Chaos takes distinct favors, reload between picks, matching logs.');
  }finally{for(const ctx of participants)await ctx.close();await room.close();}
}
(async()=>{
  const browser=await chromium.launch({headless:true});
  try{
    const ctx=await browser.newContext({offline:true,viewport:{width:1440,height:900}}),p=await ctx.newPage(),faults=[];
    p.setDefaultTimeout(7000);p.on('pageerror',e=>faults.push(e.message));
    p.on('request',r=>{if(/^https?:/.test(r.url()))faults.push('Unexpected network request');});
    p.on('requestfailed',r=>faults.push(r.url()));
    await p.goto(entry);await p.locator('#difficulty').selectOption('easy');
    for(const [expected,building] of [[/建造住宅/,'dwelling'],[/贸易站/,'trading-post']]){
      await tile(p,'C4').click();assert.match(await p.locator('#perform').innerText(),expected);
      await p.locator('#perform').click();await turn(p);assert.equal(await tile(p,'C4').getAttribute('data-building'),building);
    }
    await tile(p,'C4').click();assert.match(await p.locator('#perform').innerText(),/神庙/);
    assert.match(await p.locator('#actionDetail').innerText(),/5 钱币、2 工人/);
    const before=await saved(p);await p.locator('#favorSupply summary').click();
    assert.equal(await p.locator('#favorStock li').count(),12);assert.equal(await saved(p),before);
    await p.locator('#favorSupply summary').click();await p.locator('#afterChoice').check();
    await p.locator('#perform').click();await p.locator('#favorChoice').waitFor();
    assert.equal(await tile(p,'C4').getAttribute('data-building'),'temple');
    assert.equal(await p.locator('#pass').isVisible(),false);
    const pending=await saved(p);await p.reload();await p.locator('#favorChoice').waitFor();
    assert.equal(await saved(p),pending);assert.equal(await p.locator('#convertApply').isDisabled(),true);
    await p.locator('#undo').click();await turn(p);assert.equal(await saved(p),before);
    assert.equal(await tile(p,'C4').getAttribute('data-building'),'trading-post');
    await tile(p,'C4').click();await p.locator('#afterChoice').check();await p.locator('#perform').click();
    const select=p.locator('#favorChoice'), id='favor-water-2';
    await select.selectOption(id);
    assert.equal(await p.locator('#favorPreview img').evaluate(async e=>{await e.decode();return e.naturalWidth>0 && e.src.includes('favor-water-2.png');}),true);
    const prior=Number(await panel(p,'[data-cult=water] b').innerText());
    await layout(p,320);await layout(p,1440);
    await p.locator('#perform').click();await p.getByRole('button',{name:'结束本回合'}).waitFor();
    assert.equal(Number(await panel(p,'[data-cult=water] b').innerText()),prior+2);
    assert.match(await panel(p,'[data-favor="'+id+'"]').innerText(),/\S/);
    const settled=await saved(p);await p.reload();await p.getByRole('button',{name:'结束本回合'}).waitFor();assert.equal(await saved(p),settled);
    await p.locator('#perform').click();await turn(p);
    await p.locator('#favorActionTrack').selectOption('fire');
    const fire=Number(await panel(p,'[data-cult=fire] b').innerText());
    await p.locator('#afterChoice').check();await p.locator('#favorActionApply').click();
    await p.getByRole('button',{name:'结束本回合'}).waitFor();assert.equal(Number(await panel(p,'[data-cult=fire] b').innerText()),fire+1);
    assert.equal(await p.locator('#favorActionField').isVisible(),false);assert.deepEqual(faults,[]);
    console.log('PASS temple construction, saved pending favor, undo, neighbor response, water special action, original art and 320/1440 layouts.');
    await ctx.close();await mixed(browser);
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
