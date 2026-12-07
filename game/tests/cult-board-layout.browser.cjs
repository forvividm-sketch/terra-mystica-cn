'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs/promises'),path=require('node:path'),{pathToFileURL}=require('node:url');
let chromium;
try{({chromium}=require('playwright'));}catch(e){
  if(e.code!=='MODULE_NOT_FOUND'||!process.env.APPDATA)throw e;
  ({chromium}=require(path.join(process.env.APPDATA,'npm/node_modules/playwright')));
}
const root=path.resolve(process.env.TM_TERM_GAME_ROOT||path.join(__dirname,'..'));
const entry=pathToFileURL(path.join(root,'index.html')).href;
const g=require(path.join(root,'slices/frontier-v2/model.js')),key='tm.frontier.v2';
const scoreSteps=Array.from({length:11},(_,i)=>10-i),elements=['fire','water','earth','air'];
const charge=new Map([[10,3],[7,2],[5,2],[3,1]]);
const ladder=(p,el)=>p.locator('#cultBoard .cult-order[data-order="'+el+'"]');
const level=(p,el,n)=>ladder(p,el).locator('.cult-level[data-step="'+n+'"]');
const slot=(p,el,n)=>ladder(p,el).locator('button[data-slot="'+n+'"]');
const saved=p=>p.evaluate(k=>localStorage.getItem(k),key);
async function checkPage(fn){
  const b=await chromium.launch();
  try{
    const c=await b.newContext({viewport:{width:1440,height:1000},offline:true}),p=await c.newPage(),errors=[];
    p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());p.setDefaultTimeout(6500);
    await p.goto(entry);await p.locator('#cultBoard .cult-order-name').first().waitFor();
    await fn(p);assert.deepEqual(errors,[]);
  }finally{await b.close();}
}
async function restore(p,state){
  const human=state.order[0],packet={human,humans:[...state.order],botLevels:{},game:g.encode(state)};
  await p.evaluate(([k,data])=>localStorage.setItem(k,JSON.stringify(data)),[key,packet]);await p.reload();
  await p.locator('#cultBoard .cult-order-name').first().waitFor();
  assert.ok((await p.locator('#saveStatus').innerText()).includes('已恢复'));
}
async function capture(p,name){
  const dir=process.env.TM_CULT_SCREENSHOTS;if(!dir)return;
  await fs.mkdir(dir,{recursive:true});await p.locator('#cultSection').screenshot({path:path.join(dir,name+'.png')});
}
async function verifyLayout(p,s,width){
  assert.equal(await p.locator('#cultBoard [data-seat]').count(),0,'room seat selectors belong to the LAN lobby');
  await p.setViewportSize({width,height:width===320?900:960});await p.locator('#cultBoard').scrollIntoViewIfNeeded();
  const images=p.locator('#cultBoard .cult-token img,#cultBoard .cult-charge img');
  assert.ok(await images.count()>=s.order.length*5+16,'every player token and every charging node uses a visual piece');
  assert.ok(await images.evaluateAll(async list=>{await Promise.all(list.map(img=>img.decode()));return list.every(img=>img.naturalWidth>0);}));
  const layout=await p.locator('#cultBoard').evaluate(board=>{
    const box=el=>{const r=el.getBoundingClientRect();return [r.left,r.top,r.right,r.bottom];};
    return {width:document.documentElement.clientWidth,overflow:document.documentElement.scrollWidth,
      legend:[...board.querySelectorAll('.cult-legend-seat')].map(e=>[e.dataset.cultSeat,e.textContent]),
      tracks:[...board.querySelectorAll('.cult-order[data-order]')].map(track=>({id:track.dataset.order,rect:box(track),
        buttons:[...track.querySelectorAll('button[data-slot]')].map(box),
        steps:[...track.querySelectorAll('.cult-ladder > .cult-level')].map(cell=>({n:+cell.dataset.step,r:box(cell),
          gain:Number(cell.dataset.charge||0),crown:cell.hasAttribute('data-crown'),
          tokens:[...cell.querySelectorAll('.cult-marker')].map(el=>({id:el.dataset.cultSeat,seat:+el.dataset.number,num:el.textContent,aria:el.getAttribute('aria-label'),r:box(el)}))}))}))};
  });
  assert.deepEqual(layout.tracks.map(t=>t.id),elements);
  assert.ok(layout.overflow<=layout.width+1,'no page overflow at '+width);
  assert.deepEqual(layout.legend.map(x=>x[0]),s.order);
  layout.legend.forEach(([id,label],i)=>{assert.ok(label.includes(g.factions[id].name));assert.ok(label.includes(String(i+1)));});
  const cover=(a,b)=>Math.max(0,Math.min(a[2],b[2])-Math.max(a[0],b[0]))*Math.max(0,Math.min(a[3],b[3])-Math.max(a[1],b[1]));
  for(const [j,t] of layout.tracks.entries()){
    assert.deepEqual(t.steps.map(c=>c.n),scoreSteps,t.id+' descends from 10 to 0');
    assert.ok(t.rect[0]>=0&&t.rect[2]<=layout.width+1);
    if(j)assert.ok(layout.tracks[j-1].rect[2]<=t.rect[0]+1,'four columns stay side by side');
    assert.equal(t.buttons.length,5);
    for(const r of t.buttons)assert.ok(r[1]>=t.steps.at(-1).r[3]-1&&r[2]-r[0]>=33&&r[3]-r[1]>=29,'usable priest controls below level zero');
    for(const [i,c] of t.steps.entries()){
      if(i)assert.ok(c.r[1]>=t.steps[i-1].r[3]-1,'levels do not overlap');
      const ref=layout.tracks[0].steps[i].r;
      assert.ok(Math.abs(c.r[1]-ref[1])<2&&Math.abs(c.r[3]-ref[3])<2,'same score lines across tracks at '+width);
      assert.equal(c.gain,charge.get(c.n)||0);assert.equal(c.crown,c.n===10);
      const ids=s.order.filter(id=>s.players[id].cult[t.id]===c.n);assert.deepEqual(c.tokens.map(m=>m.id),ids);
      for(const [index,tok] of c.tokens.entries()){
        assert.equal(tok.seat,s.order.indexOf(tok.id)+1);
        assert.equal(tok.num.trim(),String(tok.seat));assert.ok(tok.aria.includes(g.factions[tok.id].name));
        const [x,y,right,bottom]=tok.r;assert.ok(right-x>=10&&bottom-y>=10,'seat number has a visible marker');
        assert.ok(x>=c.r[0]-1&&y>=c.r[1]-1&&right<=c.r[2]+1&&bottom<=c.r[3]+1,'marker stays inside level');
        for(const peer of c.tokens.slice(0,index))assert.ok(cover(tok.r,peer.r)<=1,'same-level markers do not overlap');
      }
    }
  }
}
test('four aligned ladders hold all five numbered seats in one cell on desktop, tablet and narrow mobile; a real summit stays at 10',()=>checkPage(async p=>{
  const ids=['witches','engineers','desert','wasteland','halflings'];let s=g.initial(ids,'classic-base-draw',1,'v3');
  assert.equal(s.order.filter(id=>s.players[id].cult.water===0).length,5);
  await restore(p,s);
  for(const width of [1440,768,320]){
    await verifyLayout(p,s,width);if(width!==768)await capture(p,'five-water-zero-'+width);
  }
  // Generate the summit by replaying only legal computer decisions from this same opening.
  while(!s.order.some(id=>elements.some(el=>s.players[id].cult[el]===10))&&s.phase!=='done'&&s.actions.length<650)
    s=g.dispatch(s,g.computer(s,'hard'),g.actor(s));
  const who=s.order.find(id=>elements.some(el=>s.players[id].cult[el]===10));assert.ok(who,'fixture must reach a legal summit');
  const el=elements.find(el=>s.players[who].cult[el]===10);
  await restore(p,s);await verifyLayout(p,s,320);
  const top=level(p,el,10).locator('.cult-marker[data-cult-seat="'+who+'"][data-summit="'+who+'"]');assert.equal(await top.count(),1);
  const before=await saved(p);await top.hover();const tip=p.locator('#termTooltip');await tip.waitFor();
  assert.ok((await tip.innerText()).includes(g.factions[who].name));assert.match(await tip.innerText(),/登顶|第\s*10\s*格/);
  await p.keyboard.press('Escape');assert.equal(await saved(p),before);await capture(p,'six-round-summit-320');
}));
test('the practice track shows a legal priest move, selection is read-only, reload and undo place both tokens and priests correctly',()=>checkPage(async p=>{
  const start=g.initial();await restore(p,start);
  assert.equal(await level(p,'air',2).locator('[data-cult-seat="witches"]').count(),1);
  const before=await saved(p),fire=ladder(p,'fire').locator('.cult-order-name');
  await fire.focus();await p.locator('#termTooltip').waitFor();assert.match(await p.locator('#termTooltip').innerText(),/两轮练习/);
  await p.keyboard.press('Escape');assert.equal(await saved(p),before);
  const grid=ladder(p,'fire').locator('.cult-level[tabindex="0"]');assert.equal(await grid.count(),1);await grid.focus();
  const focused=()=>p.evaluate(()=>[document.activeElement.closest('[data-order]')?.dataset.order,document.activeElement.dataset.step]);
  await p.keyboard.press('Home');assert.deepEqual(await focused(),['fire','10']);
  await p.keyboard.press('ArrowDown');assert.deepEqual(await focused(),['fire','9']);
  await p.keyboard.press('ArrowRight');assert.deepEqual(await focused(),['water','9']);
  await p.keyboard.press('End');assert.deepEqual(await focused(),['water','0']);
  await p.keyboard.press('Escape');assert.equal(await saved(p),before);
  await p.locator('#publicPowers button[data-power="priest"]').click();
  await p.locator('#pass').click(); // Engineers are the second hotseat human.
  const pre=await saved(p);
  await slot(p,'air',0).click();assert.equal(await saved(p),pre);
  assert.ok(await level(p,'air',5).evaluate(el=>el.hasAttribute('data-preview')),'preview destination only');
  assert.equal(await level(p,'air',2).locator('[data-cult-seat="witches"]').count(),1);
  await p.locator('#cultAfter').check();await p.locator('#cultApply').click();
  assert.equal(await level(p,'air',5).locator('[data-cult-seat="witches"]').count(),1);assert.equal(await slot(p,'air',0).getAttribute('data-owner'),'witches');
  const placed=await saved(p);await p.reload();await level(p,'air',5).waitFor();
  assert.equal(await saved(p),placed);assert.equal(await level(p,'air',5).locator('[data-cult-seat="witches"]').count(),1);
  await p.locator('#undo').click();assert.equal(await saved(p),pre);
  assert.equal(await level(p,'air',2).locator('[data-cult-seat="witches"]').count(),1);assert.equal(await slot(p,'air',0).getAttribute('data-owner'),'');
}));
test('a waiting LAN guest can inspect mid-track charge and use the ladder; neither the revision nor the game changes',async()=>{
  const {startRoom}=require(path.join(root,'lan/host.cjs')),room=await startRoom({bind:'127.0.0.1',port:0,gameRoot:root});
  let b;
  try{
    b=await chromium.launch();
    async function client(){
      const c=await b.newContext({viewport:{width:768,height:850}}),p=await c.newPage();p.setDefaultTimeout(8000);
      await p.goto(room.localUrl);await p.locator('#lanDialog[open]').waitFor();return p;
    }
    async function post(p,name,action){
      const [r]=await Promise.all([p.waitForResponse(x=>x.request().method()==='POST'&&new URL(x.url()).pathname==='/api/'+name),action()]);
      assert.equal(r.status(),200);return r.json();
    }
    const host=await client(),guest=await client(),{code}=await post(host,'host',()=>host.locator('#hostRoom').click());
    await post(host,'config',()=>host.locator('select[data-seat="desert"]').selectOption('closed'));
    await guest.locator('#joinCode').fill(code);await post(guest,'join',()=>guest.locator('#joinRoom').click());
    await post(host,'start',()=>host.locator('#startRoom').click());await guest.locator('#lanDialog').waitFor({state:'hidden'});
    const moves=await guest.locator('#moves').innerText(),writes=[];
    guest.on('request',r=>{if(r.method()==='POST')writes.push(new URL(r.url()).pathname);});
    const cell=level(guest,'earth',7);await cell.hover();await guest.locator('#termTooltip').waitFor();
    assert.match(await guest.locator('#termTooltip').innerText(),/地教|地轨/);
    assert.match(await guest.locator('#termTooltip').innerText(),/第\s*7\s*格[^。]*充\s*2\s*魔力/);
    await guest.keyboard.press('Escape');await cell.focus();await guest.keyboard.press('ArrowUp');
    assert.equal(await guest.evaluate(()=>document.activeElement.dataset.step),'8');
    assert.equal(await slot(guest,'earth',0).isDisabled(),true);assert.deepEqual(writes,[]);assert.equal(await guest.locator('#moves').innerText(),moves);
  }finally{if(b)await b.close();await room.close();}
});
