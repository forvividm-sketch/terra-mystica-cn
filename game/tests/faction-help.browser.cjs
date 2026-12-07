'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs/promises');
const {pathToFileURL}=require('node:url');
let chromium;
try{({chromium}=require('playwright'));}
catch(e){if(e.code!=='MODULE_NOT_FOUND'||!process.env.APPDATA)throw e;({chromium}=require(path.join(process.env.APPDATA,'npm/node_modules/playwright')));}
const root=path.resolve(process.env.TM_TERM_GAME_ROOT||path.join(__dirname,'..'));
const file=pathToFileURL(path.join(root,'index.html')).href;
const saved=p=>p.evaluate(()=>localStorage.getItem('tm.frontier.v2'));
const tip=p=>p.locator('#termTooltip[role="tooltip"]');
const named=(section,id)=>section.locator('[data-term="'+id+'"]:visible').first();

async function run(fn){
  const browser=await chromium.launch();
  try{await fn(browser);}finally{await browser.close();}
}
async function open(browser,url=file,touch=false){
  const c=await browser.newContext({offline:url===file,hasTouch:touch,isMobile:touch,viewport:{width:touch?320:1440,height:900}});
  const p=await c.newPage(),errors=[];
  p.setDefaultTimeout(6000);p.on('dialog',d=>d.accept());p.on('pageerror',e=>errors.push(e.message));
  await p.goto(url);await p.locator('#players .faction-name').first().waitFor();
  return {p,errors};
}
async function inspect(p,node,mode,patterns){
  if(mode==='longpress'){
    await node.scrollIntoViewIfNeeded();
    const box=await node.boundingBox(),session=await p.context().newCDPSession(p);
    try{
      await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:box.x+box.width/2,y:box.y+box.height/2}]});
      await tip(p).waitFor();await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    }finally{await session.detach();}
  }else if(mode==='keyboard')await node.focus();else if(mode==='touch')await node.tap();else await node.hover();
  await tip(p).waitFor();
  const text=await tip(p).innerText();
  for(const pattern of patterns)assert.match(text,pattern);
  const b=await tip(p).boundingBox(),size=p.viewportSize();
  assert.ok(b.x>=-1&&b.y>=-1&&b.x+b.width<=size.width+1&&b.y+b.height<=size.height+1,'description stays in viewport');
  assert.ok(await node.evaluate(el=>!!el.closest('[aria-describedby~="termTooltip"]')||!!el.querySelector('[aria-describedby~="termTooltip"]')),'association with faction name');
  return text;
}
async function shot(p,id){
  if(!process.env.TM_TERM_SCREENSHOTS)return;
  await fs.mkdir(process.env.TM_TERM_SCREENSHOTS,{recursive:true});
  await p.screenshot({path:path.join(process.env.TM_TERM_SCREENSHOTS,id+'.png')});
}

test('board: hovering the visible faction name or focusing its peer reads abilities without changing the game',()=>run(async b=>{
  const {p,errors}=await open(b),old=await saved(p),board=p.locator('#players');
  const witch=board.locator('.faction-name').filter({hasText:'女巫'});
  assert.match(await witch.innerText(),/女巫/);
  await inspect(p,witch,'mouse',[/女巫/,/(固有|基础|特殊|派系)能力/,/城镇|建城/,/5\s*分/,/要塞/,/森林/,/免费/]);
  await shot(p,'faction-board');
  await p.keyboard.press('Escape');await tip(p).waitFor({state:'hidden'});
  await inspect(p,named(board,'faction-engineers'),'keyboard',[/工程师/,/工人/,/桥/,/要塞/,/3\s*分/]);
  assert.equal(await saved(p),old);
  await p.keyboard.press('Escape');await p.locator('#difficulty').selectOption('easy');
  for(const upgrade of ['升级贸易站','升级要塞']){
    await p.locator('[data-cell="B2"]').click();
    if(await p.locator('#choice').isVisible())await p.locator('#choice').selectOption({label:upgrade});
    assert.equal(await p.locator('#perform').innerText(),upgrade);await p.locator('#perform').click();
    for(let i=0;i<30;i++){
      await p.waitForFunction(()=>['#decline','#pass'].some(s=>!document.querySelector(s).hidden));
      if(await p.locator('#pass').isVisible())break;
      await p.locator('#decline').click();
    }
  }
  assert.equal(await p.locator('[data-faction="witches"] [data-stronghold-stock]').getAttribute('data-stronghold-stock'),'0');
  const built=await saved(p),text=await inspect(p,witch,'mouse',[/女巫/,/森林/,/免费/]);
  assert.doesNotMatch(text,/本局尚未建成要塞|本局未建要塞/);
  assert.equal(await saved(p),built);assert.deepEqual(errors,[]);
}));

test('Fire and Ice: riverwalker name in local setup explains both abilities before starting; cancel keeps the previous game',()=>run(async b=>{
  const {p,errors}=await open(b),old=await saved(p);
  await p.locator('#newFireIce').click();const dlg=p.locator('#localDialog[open]');
  await p.locator('#localHuman').selectOption('riverwalkers');
  await inspect(p,named(dlg,'faction-riverwalkers'),'mouse',[/河流行者/,/地形/,/祭司/,/要塞/,/(两|2)\s*座桥|桥.{0,6}(两|2)\s*座/,/免费/]);
  assert.ok(await tip(p).evaluate(t=>{const r=t.getBoundingClientRect();return t.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));}),'tip above modal');
  await shot(p,'faction-fire-ice-preview');
  await p.keyboard.press('Escape');await tip(p).waitFor({state:'hidden'});assert.ok(await dlg.isVisible());
  await p.locator('#closeLocal').click();assert.equal(await saved(p),old);assert.deepEqual(errors,[]);
}));

test('320px touch: Simpletons setup and seat show the actual Automa ability, not the faction that donated its pieces',()=>run(async b=>{
  const {p,errors}=await open(b,file,true),old=await saved(p);
  await p.locator('#newSolo').tap();const dlg=p.locator('#soloDialog[open]');
  await p.locator('#soloHuman').selectOption('witches');await p.locator('#soloOpponent').selectOption('simpletons');
  await inspect(p,p.locator('#soloOpponent'),'longpress',[/简朴族/,/建造|建成|建筑/,/2\s*分/]);
  await p.keyboard.press('Escape');
  const choices=dlg.locator('details.faction-index');
  await choices.locator('summary').tap();
  await inspect(p,named(choices,'automa-mimics'),'touch',[/拟态族/,/地形/,/2\s*分/]);
  assert.equal(await p.locator('#soloOpponent').inputValue(),'simpletons','inspecting a different candidate is not a selection');
  await choices.locator('summary').tap();await tip(p).waitFor({state:'hidden'});
  assert.equal(await saved(p),old);
  await p.locator('#startSolo').tap();await dlg.waitFor({state:'hidden'});const after=await saved(p);
  const name=p.locator('#players .faction-name').filter({hasText:'简朴族'});
  const text=await inspect(p,name,'touch',[/简朴族/,/Automa|单人盒/,/2\s*分/]);
  assert.doesNotMatch(text,/群居族|免费贸易站/);assert.equal(await saved(p),after);
  await shot(p,'faction-touch-simpletons');assert.deepEqual(errors,[]);
}));

test('LAN: waiting guest can hover a faction name without sending actions or advancing the room',()=>run(async b=>{
  const {startRoom}=require(path.join(root,'lan/host.cjs'));
  const room=await startRoom({bind:'127.0.0.1',port:0,gameRoot:root});
  async function post(p,method,act){
    const req=p.waitForResponse(r=>r.request().method()==='POST'&&new URL(r.url()).pathname==='/api/'+method);
    const [r]=await Promise.all([req,act()]);assert.equal(r.status(),200);return r.json();
  }
  try{
    const host=await open(b,room.localUrl),guest=await open(b,room.localUrl);
    const {code}=await post(host.p,'host',()=>host.p.locator('#hostRoom').click());
    await post(host.p,'config',()=>host.p.locator('select[data-seat="desert"]').selectOption('closed'));
    await guest.p.locator('#joinCode').fill(code);await post(guest.p,'join',()=>guest.p.locator('#joinRoom').click());
    await post(host.p,'start',()=>host.p.locator('#startRoom').click());
    const p=guest.p;await p.locator('#lanDialog').waitFor({state:'hidden'});
    const posts=[];p.on('request',r=>{if(r.method()==='POST')posts.push(new URL(r.url()).pathname);});
    const moves=await p.locator('#moves').innerText();
    await inspect(p,p.locator('#players .faction-name').filter({hasText:'工程师'}),'mouse',[/工程师/,/要塞/,/桥/]);
    assert.deepEqual(posts,[]);assert.equal(await p.locator('#moves').innerText(),moves);assert.deepEqual([...host.errors,...guest.errors],[]);
  }finally{await room.close();}
}));

test('cult board: all four track names, player progress and priest slots explain their own effects without choosing a move',()=>run(async b=>{
  const {p,errors}=await open(b),start=await saved(p),board=p.locator('#cultBoard');
  for(const [id,label] of Object.entries({fire:'火',water:'水',earth:'地',air:'风'})){
    const title=board.locator('[data-order="'+id+'"] .cult-order-name');
    const text=await inspect(p,title,'mouse',[new RegExp(label+'教'),/城钥|钥匙/,/练习/,/轮末/]);
    const x=text.replace(/\s/g,'');
    const separate=/3\D{1,10}5\D{1,10}7\D{1,10}10/.test(x)&&/1\D{1,10}2\D{1,10}2\D{1,10}3/.test(x);
    const combined=/3\D{1,10}1\D{1,10}5\D{1,10}2\D{1,10}7\D{1,10}2\D{1,10}10\D{1,10}3/.test(x);
    assert.ok(separate||combined,'thresholds and credited amounts: '+x);
  }
  await inspect(p,p.locator('#players [data-cult="fire"]').first(),'keyboard',[/火教/,/钥/]);
  const fire=board.locator('[data-order="fire"]');
  await inspect(p,fire.locator('[data-slot="0"]'),'mouse',[/常驻/,/3\s*格|\+\s*3/]);
  await inspect(p,fire.locator('[data-slot="return"]'),'mouse',[/退回|归还|返回/,/1\s*格|一格|\+\s*1/]);
  assert.equal(await fire.locator('[aria-pressed="true"]').count(),0);assert.equal(await saved(p),start);
  await p.locator('#localSetup').click();await p.locator('#localScenario').selectOption('frontier-six-rounds');
  await p.locator('#startLocal').click();await p.locator('#localDialog').waitFor({state:'hidden'});
  const six=await saved(p),title=fire.locator('.cult-order-name');
  const reward=/每.{0,8}4\s*格.{0,16}(?:充|得|\+)\s*4/;
  await inspect(p,title,'mouse',[/火教/,reward]);await shot(p,'cult-six-round-fire');
  const water=await inspect(p,board.locator('[data-order="water"] .cult-order-name'),'mouse',[/水教/]);
  assert.doesNotMatch(water,reward);assert.equal(await saved(p),six);assert.deepEqual(errors,[]);
}));
