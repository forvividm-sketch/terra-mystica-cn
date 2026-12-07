'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs/promises');
const {pathToFileURL}=require('node:url');
let chromium;
try{({chromium}=require('playwright'));}
catch(e){if(e.code!=='MODULE_NOT_FOUND'||!process.env.APPDATA)throw e;({chromium}=require(path.join(process.env.APPDATA,'npm/node_modules/playwright')));}

const root=path.resolve(process.env.TM_TERM_GAME_ROOT||path.join(__dirname,'..'));
const local=pathToFileURL(path.join(root,'index.html')).href,{startRoom}=require(path.join(root,'lan/host.cjs'));
const save=p=>p.evaluate(()=>localStorage.getItem('tm.frontier.v2'));
const byKey=(parent,key)=>parent.locator('[data-term="'+key+'"]').first();
const tip=p=>p.locator('#termTooltip[role="tooltip"]');
async function capture(p,file){
  const dir=process.env.TM_TERM_SCREENSHOTS;if(!dir)return;
  await fs.mkdir(dir,{recursive:true});await p.screenshot({path:path.join(dir,file+'.png')});
}
async function browserCase(run){
  const b=await chromium.launch();
  try{await run(b);}finally{await b.close();}
}
async function page(b,{touch=false,url=local}={}){
  const c=await b.newContext({hasTouch:touch,isMobile:touch,offline:url===local,viewport:{width:touch?320:1440,height:900}});
  const p=await c.newPage(),errors=[];
  p.setDefaultTimeout(6000);
  p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());
  await p.goto(url);await p.locator('#roundTrack [data-round]').first().waitFor({state:'attached'});return {p,errors};
}
async function expectTip(p,term,patterns,input='hover'){
  if(input==='focus'){
    await term.focus();
    await p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
  }else if(input==='tap')await term.tap();else await term.hover();
  const t=tip(p);await t.waitFor();
  const words=await t.innerText();for(const pattern of patterns)assert.match(words,pattern);
  const described=await term.evaluate(el=>[el,...el.querySelectorAll('[aria-describedby]')].some(n=>(n.getAttribute('aria-describedby')||'').split(/\s+/).includes('termTooltip')));
  assert.ok(described,'visible help is exposed to assistive technology');
  const box=await t.boundingBox(),vp=p.viewportSize();
  assert.ok(box.x>=-1&&box.x+box.width<=vp.width+1&&box.y>=-1&&box.y+box.height<=vp.height+1,'tip must fit the viewport');
  return words;
}
async function expand(p,id,touch=false){
  const d=p.locator('#'+id);
  if(!await d.evaluate(el=>el.open)){
    const summary=d.locator('summary');if(touch)await summary.tap();else await summary.click();
  }
}

test('file: card names explain the actual deal; keyboard, last round, modal redraw and dismissal never commit',()=>browserCase(async b=>{
  const {p,errors}=await page(b),before=await save(p);
  await p.locator('#newClassic').click();await p.locator('#localEdition').selectOption('v3');await p.locator('#localSeed').fill('0');
  const localForm=p.locator('#localDialog[open]'),temple=byKey(localForm,'round-temple');
  await expectTip(p,temple,[/立庙纪/,/4\s*分/]);
  // A visible rectangle outside a modal can still be painted behind its top layer.
  assert.ok(await tip(p).evaluate(t=>{
    const r=t.getBoundingClientRect(),v=t.style.pointerEvents;t.style.pointerEvents='auto';
    const el=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);t.style.pointerEvents=v;return t.contains(el);
  }),'help painted over the active dialog');
  await capture(p,'desktop-preview');
  await p.keyboard.press('Escape');await tip(p).waitFor({state:'hidden'});assert.ok(await localForm.isVisible());
  await p.locator('#localTitle').hover();
  await expectTip(p,byKey(localForm,'bonus-treasury'),[/铸币俸卷/,/(?:收|币).{0,8}6|6\s*(?:枚)?\s*(?:钱|币)/],'focus');
  const old=await byKey(localForm,'bonus-treasury').elementHandle();
  await p.locator('#localSeed').fill('3');assert.equal(await old.evaluate(el=>el.isConnected),false);
  await tip(p).waitFor({state:'hidden'});await p.locator('#closeLocal').click();assert.equal(await save(p),before);
  await p.locator('#newClassic').click();await p.locator('#localEdition').selectOption('v3');await p.locator('#localSeed').fill('0');
  await p.locator('#startLocal').click();
  await localForm.waitFor({state:'hidden'});const initial=await save(p);
  await expand(p,'bonusSheet');
  const scroll=byKey(p.locator('#bonusSheetList'),'bonus-priest');await expectTip(p,scroll,[/圣职俸卷/,/祭司\s*\+\s*1|1\s*(?:名|个)?\s*祭司/]);
  await p.keyboard.press('Escape');await tip(p).waitFor({state:'hidden'});
  await expand(p,'roundSheet');
  const final=p.locator('#roundSheetList li').nth(5),last=final.locator('[data-term]').first();
  const finalTerm=(await final.getAttribute('data-term'))?final:last;
  await expectTip(p,finalTerm,[/(第六轮|末轮).{0,8}(无|不)/],'focus');
  assert.equal(await save(p),initial);assert.deepEqual(errors,[]);
}));

test('town and favor supply descriptions are available before taking a reward',()=>browserCase(async b=>{
  const {p,errors}=await page(b);await expand(p,'townSupply');
  const t=byKey(p.locator('#townStock'),'town-coins'),start=await save(p);
  await expectTip(p,t,[/铸币之城/,/5\s*分/,/6\s*(钱|币)/],'focus');assert.equal(await save(p),start);
  await p.keyboard.press('Escape');await p.locator('#difficulty').selectOption('easy');
  for(let i=0;i<2;i++){
    await p.locator('[data-cell="C4"]').click();await p.locator('#perform').click();
    await p.waitForFunction(()=>!document.querySelector('#pass').hidden||!document.querySelector('#decline').hidden);
    if(await p.locator('#decline').isVisible())await p.locator('#decline').click();
    await p.locator('#pass').waitFor();
  }
  await p.locator('[data-cell="C4"]').click();await expand(p,'favorSupply');
  const before=await save(p);
  await expectTip(p,byKey(p.locator('#favorStock'),'favor-fire-2'),[/炉城盟誓/,/火.{0,10}2/,/6/]);
  assert.equal(await save(p),before);assert.deepEqual(errors,[]);
}));

test('320px touch: a tap on a static term or a long press on an action only inspects; the next normal tap still acts',()=>browserCase(async b=>{
  const {p,errors}=await page(b,{touch:true});await expand(p,'townSupply',true);
  const before=await save(p);await expectTip(p,byKey(p.locator('#townStock'),'town-coins'),[/铸币之城/,/6/],'tap');
  await capture(p,'touch-town');
  await p.locator('#townSupply summary').tap();await tip(p).waitFor({state:'hidden'});
  const btn=p.locator('#publicPowers button[data-power="priest"]');
  assert.ok(await btn.isEnabled());await btn.scrollIntoViewIfNeeded();
  const box=await btn.boundingBox(),session=await p.context().newCDPSession(p);
  try{
    await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:box.x+box.width/2,y:box.y+box.height/2}]});
    await tip(p).waitFor();await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    assert.match(await tip(p).innerText(),/祭司/);assert.equal(await save(p),before);
    await btn.tap();
    await p.waitForFunction(original=>localStorage.getItem('tm.frontier.v2')!==original,before);
  }finally{await session.detach();}
  assert.deepEqual(errors,[]);
}));

test('LAN: reading help from a waiting guest seat never sends an action',()=>browserCase(async b=>{
  const room=await startRoom({bind:'127.0.0.1',port:0,gameRoot:root});
  try{
    async function post(p,id,action){
      const [response]=await Promise.all([p.waitForResponse(r=>r.request().method()==='POST'&&new URL(r.url()).pathname==='/api/'+id),action()]);
      assert.equal(response.status(),200);return response.json();
    }
    const host=await page(b,{url:room.localUrl}),guest=await page(b,{url:room.localUrl});
    const {code}=await post(host.p,'host',()=>host.p.locator('#hostRoom').click());
    await post(host.p,'config',()=>host.p.locator('select[data-seat="desert"]').selectOption('closed'));
    await guest.p.locator('#joinCode').fill(code);await post(guest.p,'join',()=>guest.p.locator('#joinRoom').click());
    await post(host.p,'start',()=>host.p.locator('#startRoom').click());
    const p=guest.p;await p.locator('#lanDialog').waitFor({state:'hidden'});
    const writes=[];p.on('request',r=>{if(r.method()==='POST')writes.push(new URL(r.url()).pathname);});
    const moves=await p.locator('#moves').innerText();
    await expand(p,'townSupply');await expectTip(p,byKey(p.locator('#townStock'),'town-coins'),[/5\s*分/,/6\s*(钱|币)/]);
    await p.keyboard.press('Escape');await tip(p).waitFor({state:'hidden'});
    assert.deepEqual(writes,[]);assert.equal(await p.locator('#moves').innerText(),moves);
    assert.deepEqual([...host.errors,...guest.errors],[]);
  }finally{await room.close();}
}));
