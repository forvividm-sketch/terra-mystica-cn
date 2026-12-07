'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {startRoom}=require('../lan/host.cjs');
let chromium;
try { ({chromium}=require('playwright')); }
catch(error){
  if(error.code!=='MODULE_NOT_FOUND'||!process.env.APPDATA)throw error;
  ({chromium}=require(path.join(process.env.APPDATA,'npm/node_modules/playwright')));
}
const root=path.resolve(__dirname,'..');
const entry=pathToFileURL(path.join(root,'slices/frontier-v2/index.html')).href;
const bank=(p,id)=>p.locator('[data-cell="'+id+'"]');
const level=p=>p.locator('[data-faction="witches"] [data-shipping]');
async function build(p,id){await bank(p,id).click();await p.locator('#perform').click();}
async function priest(p){await p.locator('#convertChoice').selectOption('power-priest');await p.locator('#convertApply').click();}
async function humanTurn(p){
  for(let i=0;i<30;i++){
    await p.waitForFunction(()=>['decline','pass'].some(id=>!document.getElementById(id).hidden));
    if(await p.locator('#pass').isVisible())return;
    await p.locator('#decline').click();
  }
  throw Error('未回到女巫行动');
}
async function checkLayout(p,width){
  await p.setViewportSize({width,height:900});
  const bounds=await p.evaluate(()=>({width:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth,
    items:['shippingApply','shippingQuote'].map(id=>{const r=document.getElementById(id).getBoundingClientRect();return [r.left,r.right,r.width];})}));
  assert.ok(bounds.scroll<=width+1 && bounds.items.every(([l,r,w])=>w>0&&l>=-1&&r<=bounds.width+1));
}
async function offline(browser){
  const ctx=await browser.newContext({offline:true}),p=await ctx.newPage(),errors=[];
  try{
    p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url());});
    p.on('dialog',d=>d.accept());await p.goto(entry);await p.locator('#difficulty').selectOption('easy');
    assert.equal(await level(p).getAttribute('data-shipping'),'0');assert.ok(await p.locator('#shippingApply').isDisabled());
    await priest(p);await build(p,'B3');await humanTurn(p);
    assert.ok(!(await bank(p,'A5').getAttribute('class')).includes('legal'));
    for(const w of [320,1440])await checkLayout(p,w);
    await p.locator('#afterChoice').check();await p.locator('#shippingApply').click();
    assert.equal(await level(p).getAttribute('data-shipping'),'1');
    await p.reload();await p.getByRole('heading',{name:'行动后兑换',exact:true}).waitFor();
    assert.equal(await level(p).getAttribute('data-shipping'),'1');
    await p.locator('#undo').click();await humanTurn(p);assert.equal(await level(p).getAttribute('data-shipping'),'0');
    await p.locator('#shippingApply').click();await humanTurn(p);await bank(p,'A5').click();
    assert.match(await p.locator('#actionDetail').innerText(),/航运/);
    await p.locator('#perform').click();assert.equal(await bank(p,'A5').getAttribute('data-owner'),'witches');
    const old={version:7,scenario:'frontier-two-rounds',order:['witches','engineers'],actions:[{type:'build',id:'B3'},{type:'pass'}]};
    await p.evaluate(old=>localStorage.setItem('tm.frontier.v2',JSON.stringify({difficulty:'easy',game:JSON.stringify(old)})),old);
    await p.reload();await p.locator('#pass').waitFor();assert.equal(await p.locator('#shippingField').isVisible(),false);
    assert.equal(await level(p).count(),0);assert.ok(!(await bank(p,'A5').getAttribute('class')).includes('legal'));
    assert.deepEqual(errors,[]);console.log('PASS offline shipping: disabled without a priest, paid upgrade, reload, undo, river build, v7 replay, 320/1440.');
  }finally{await ctx.close();}
}
async function network(browser){
  const room=await startRoom({bind:'127.0.0.1',port:0,gameRoot:root}),contexts=[],errors=[];
  try{
    async function open(width){
      const ctx=await browser.newContext({viewport:{width,height:900}});contexts.push(ctx);
      const p=await ctx.newPage();p.on('dialog',d=>d.accept());p.on('pageerror',e=>errors.push(e.message));
      await p.goto(room.localUrl);await p.locator('#lanDialog[open]').waitFor();return p;
    }
    async function post(p,route,click){
      const res=p.waitForResponse(r=>new URL(r.url()).pathname==='/api/'+route && r.request().method()==='POST');
      await click();const r=await res;assert.equal(r.status(),200);return r.json();
    }
    const host=await open(1440),{code}=await post(host,'host',()=>host.locator('#hostRoom').click());
    await post(host,'config',()=>host.locator('select[data-seat="desert"]').selectOption('closed'));
    const guest=await open(320);await guest.locator('#joinCode').fill(code);await post(guest,'join',()=>guest.locator('#joinRoom').click());
    let {state}=await post(host,'start',()=>host.locator('#startRoom').click());
    const sync=p=>p.waitForFunction(n=>document.querySelector('#moves').textContent==='行动 '+n&&!document.querySelector('#lanDialog').open,state.actions.length);
    async function act(p,click){await sync(p);({state}=await post(p,'action',click));}
    await act(host,()=>build(host,'B3'));await act(guest,()=>guest.locator('#pass').click());
    await act(host,()=>priest(host));await act(host,()=>host.locator('#shippingApply').click());
    await sync(guest);assert.equal(await level(guest).getAttribute('data-shipping'),'1');
    assert.equal(await guest.locator('#shippingField').isVisible(),false);
    await guest.reload();await sync(guest);
    await act(host,()=>build(host,'A5'));await sync(guest);
    assert.equal(state.phase,'action');assert.equal(state.board.find(h=>h.id==='A5').owner,'witches');
    assert.equal(await bank(guest,'A5').getAttribute('data-owner'),'witches');
    assert.deepEqual(await guest.locator('#logList li').allTextContents(),state.log);assert.deepEqual(errors,[]);
    console.log('PASS two LAN clients: host advances shipping then builds across the river, guest reloads and sees identical level, board and log.');
  }finally{for(const ctx of contexts)await ctx.close();await room.close();}
}
(async()=>{const browser=await chromium.launch();try{await offline(browser);await network(browser);}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
