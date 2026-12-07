'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const {existsSync} = require('node:fs');
const {mkdir} = require('node:fs/promises');
const root = [path.join(__dirname,'..'),path.resolve('game')].find(p=>existsSync(path.join(p,'lan','host.cjs')));
const {startRoom} = require(path.join(root,'lan','host.cjs'));
const model = require(path.join(root,'slices','frontier-v2','model.js'));
let pw;
try { pw = require('playwright'); }
catch (error) { if (!process.env.APPDATA) throw error; pw=require(path.join(process.env.APPDATA,'npm/node_modules/playwright')); }
const args=process.argv.slice(2), captures=args.find(v=>!v.startsWith('--'));
const onPrivate=args.includes('--private');
async function run() {
  const room=await startRoom({bind:onPrivate?undefined:'127.0.0.1',port:0,gameRoot:root});
  let browser;
  try {
    if(onPrivate) assert.ok(room.joinUrls.length,'Private adapter not available');
    const guestUrl=room.joinUrls[0] || room.localUrl;
    browser=await pw.chromium.launch({args:['--no-proxy-server']});
    const problems=[];
    async function participant(url,width,existing) {
      const c=existing || await browser.newContext({viewport:{width,height:900}});
      const page=await c.newPage();
      page.setDefaultTimeout(10000);
      page.on('pageerror',err=>problems.push(err.message));
      page.on('response',res=>{if(!res.url().includes('/api/') && res.status()>=400) problems.push(res.status()+' '+new URL(res.url()).pathname);});
      page.on('dialog',dialog=>dialog.accept());
      await page.goto(url); await page.locator('#lanDialog[open]').waitFor();
      return page;
    }
    async function change(p,endpoint,operation) {
      const [r]=await Promise.all([p.waitForResponse(x=>new URL(x.url()).pathname==='/api/'+endpoint && x.request().method()==='POST'),operation()]);
      assert.equal(r.status(),200,endpoint+' returned '+r.status());
      return r.json();
    }
    const host=await participant(room.localUrl,1390);
    const claimed=await change(host,'host',()=>host.locator('#hostRoom').click());
    const code=claimed.code; assert.match(code,/^\d{6}$/);
    await change(host,'config',()=>host.locator('select[data-seat=wasteland]').selectOption('open'));
    await change(host,'config',()=>host.locator('select[data-seat=lakes]').selectOption('ai.easy'));
    async function guest(id,w) {
      const p=await participant(guestUrl,w);
      await p.locator('#joinSeat').selectOption(id);await p.locator('#joinCode').fill(code);
      const joined=await change(p,'join',()=>p.locator('#joinRoom').click());
      assert.equal(joined.seat,id);assert.equal(joined.code,undefined);
      return p;
    }
    let gray=await guest('engineers',1180);
    const red=await guest('wasteland',390);
    const clients={witches:host,engineers:gray,wasteland:red};
    await host.waitForFunction(()=>!document.getElementById('startRoom').disabled);
    const shot=async(p,n,mask=[])=>{if(captures){await mkdir(captures,{recursive:true});await p.screenshot({path:path.join(captures,n+'.png'),mask,maskColor:'#c7d3c4',fullPage:false});}};
    await shot(host,'mixed-lobby',[host.locator('#roomCode'),host.locator('#roomUrls')]);
    let data=await change(host,'start',()=>host.locator('#startRoom').click());
    assert.equal(data.state.order.length,5);
    async function sync(p,s) {
      await p.waitForFunction(n=>document.querySelector('#moves')?.textContent==='行动 '+n &&
        !document.getElementById('lanDialog').open,s.actions.length);
    }
    for (const p of Object.values(clients)) {await sync(p,data.state);assert.equal(await p.locator('#players [data-faction]').count(),5);}
    await host.locator('[data-cell=C4]').click();
    data=await change(host,'action',()=>host.locator('#perform').click());
    assert.equal(data.state.offer.to,'engineers'); assert.deepEqual(data.state.queue.map(o=>o.to),['desert','wasteland']);
    await gray.reload(); await sync(gray,data.state);
    assert.match(await gray.locator('#offerQueue').innerText(),/工程师.*游牧民.*混沌法师/);
    const sameBrowser=gray.context();
    await gray.close();
    gray=await participant(guestUrl,1180,sameBrowser);
    const recovered=await change(gray,'recover',()=>gray.locator('#recoverRoom').click());
    assert.equal(recovered.seat,'engineers');
    assert.deepEqual(recovered.state,data.state);
    clients.engineers=gray;
    await sync(gray,data.state);
    data=await change(gray,'action',()=>gray.locator('#perform').click());
    assert.equal(data.state.players.engineers.vp,18);
    assert.equal(data.state.offer.to,'wasteland');
    assert.ok(data.state.log.some(line=>line.includes('游牧民接受')));
    await sync(red,data.state); await shot(red,'multiplayer-mobile');
    data=await change(red,'action',()=>red.locator('#decline').click());
    assert.equal(data.state.players.wasteland.vp,20);
    await sync(host,data.state); await shot(host,'multiplayer-map');
    const width=await red.evaluate(()=>[document.documentElement.clientWidth,document.documentElement.scrollWidth]);
    assert.equal(width[0],width[1],'Mobile horizontal overflow');
    let submitted=0;
    while(data.state.phase!=='done') {
      assert.ok(++submitted<100,'Match stalled');
      const who=model.actor(data.state), p=clients[who];
      assert.ok(p,'Server did not complete the bot turn');
      await sync(p,data.state);
      const button=data.state.phase==='offer'?'#decline':'#pass';
      data=await change(p,'action',()=>p.locator(button).click());
    }
    assert.equal(data.state.round,2);
    assert.deepEqual(model.decode(model.encode(data.state)),data.state);
    for (const p of Object.values(clients)) {
      await sync(p,data.state);
      assert.deepEqual(await p.locator('#logList li').allTextContents(),data.state.log);
    }
    const reset=await change(host,'rematch',()=>host.locator('#perform').click());
    assert.equal(reset.started,false);
    for (const p of Object.values(clients)) {await p.locator('#lanDialog[open]').waitFor();}
    assert.equal(reset.seats.filter(s=>s.mode==='human').length,2);
    assert.deepEqual(problems,[]);
    console.log('PASS three independent browser sessions + two server bots, private interface='+onPrivate+
      ', sequential leech, reload and closed-tab recovery, two rounds, identical logs, rematch, desktop/mobile.');
  } finally {if(browser) await browser.close();await room.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
