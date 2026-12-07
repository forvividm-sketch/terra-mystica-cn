'use strict';
const assert=require('node:assert/strict'),path=require('node:path'),{pathToFileURL}=require('node:url');
const {startRoom}=require('../lan/host.cjs'),game=require('../slices/frontier-v2/model.js'),rules=require('../slices/frontier-v2/fire-ice-auction.js');
const root=path.resolve(__dirname,'..'),baseKey='tm.frontier.v2';
let chromium;try{({chromium}=require('playwright'));}catch(e){if(e.code!=='MODULE_NOT_FOUND'||!process.env.APPDATA)throw e;({chromium}=require(path.join(process.env.APPDATA,'npm/node_modules/playwright')));}
async function client(browser,url,width,offline=false){
  const c=await browser.newContext({offline,viewport:{width,height:900}}),p=await c.newPage(),errors=[];
  p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());p.setDefaultTimeout(15000);await p.goto(url);return {p,c,errors};
}
const field=(p,prefix,n)=>p.locator('#'+prefix+' [data-auction="'+n+'"]');
async function ui(p,endpoint,click){
  const wait=p.waitForResponse(r=>new URL(r.url()).pathname==='/api/'+endpoint&&r.request().method()==='POST');
  const [r]=await Promise.all([wait,click()]),v=await r.json();assert.equal(r.status(),200,endpoint+': '+v.error);return v;
}
async function local(browser){
  const {c,p,errors}=await client(browser,pathToFileURL(path.join(root,'index.html')).href,320,true),box='localAuctionTable';
  try{
    await p.locator('#newFireIce').click();await p.locator('#localFiMethod').selectOption('auction');await p.locator('#localSeed').fill('53');
    await p.locator('[data-auction-seat="desert"]').selectOption('easy');await p.locator('#startLocal').click();
    await field(p,box,'amount').fill('10');await field(p,box,'submit').click();
    await field(p,box,'position').waitFor();await p.reload();await field(p,box,'position').waitFor();
    assert.ok(await p.locator('#localDialog').evaluate(e=>e.scrollWidth<=e.clientWidth+1));
    await field(p,box,'faction').selectOption('yetis');await field(p,box,'position').selectOption('1');await field(p,box,'submit').click();
    await p.locator('.desk-title h2').filter({hasText:'火与冰'}).waitFor();
    const pack=await p.evaluate(k=>JSON.parse(localStorage.getItem(k)),baseKey),s=game.decode(pack.game);
    assert.equal(s.order[0],'yetis');assert.equal(pack.human,'yetis');assert.equal(s.players.yetis.vp,30);
    assert.deepEqual(Object.values(pack.botLevels).sort(),['easy','standard']);
    assert.equal(await p.evaluate(k=>localStorage.getItem(k+'.auction'),baseKey),null);
    await p.reload();assert.equal(game.decode(await p.evaluate(k=>JSON.parse(localStorage.getItem(k)).game,baseKey)).players.yetis.vp,30);
    assert.deepEqual(errors,[]);console.log('PASS offline three-seat auction: survives reload mid-bid; a 10-point bid gives Yetis first position and 30 VP; both AI levels transfer to the final lineup.');
  }finally{await c.close();}
}
async function lan(browser){
  const room=await startRoom({bind:'127.0.0.1',port:0,gameRoot:root}),contexts=[];
  const open=async w=>{const o=await client(browser,room.localUrl,w);contexts.push(o);await o.p.locator('#lanDialog[open]').waitFor();return o.p;};
  try{
    const h=await open(1440),g=await open(320),host=await ui(h,'host',()=>h.locator('#hostRoom').click());
    await g.locator('#joinCode').fill(host.code);const guest=await ui(g,'join',()=>g.locator('#joinRoom').click());
    await h.waitForFunction(()=>!document.querySelector('#startRoom').disabled);await h.locator('#roomScenario').selectOption('fire-ice');await h.locator('#roomFiMethod').selectOption('auction');await h.locator('#roomSeed').fill('53');
    const box='roomAuctionPane',start=await ui(h,'start',()=>h.locator('#startRoom').click());assert.equal(start.draft.auction.actor,'witches');
    const request=async(token,revision,cmd)=>fetch(new URL('api/auction-action',room.localUrl),{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+token},body:JSON.stringify({revision,cmd})});
    assert.equal((await request(guest.token,start.revision,{type:'auction-bid',amount:10})).status,403);
    assert.equal((await request(host.token,start.revision,{type:'auction-bid',amount:41})).status,400);
    await field(h,box,'amount').fill('10');const bid=await ui(h,'auction-action',()=>field(h,box,'submit').click());
    assert.equal((await request(guest.token,start.revision,{type:'auction-pass'})).status,409);
    await g.reload();await field(g,box,'pass').waitFor();
    let v=await ui(g,'auction-action',()=>field(g,box,'pass').click());assert.equal(v.draft.auction.actor,'witches');assert.ok(v.revision>bid.revision);
    await field(h,box,'faction').selectOption('yetis');await field(h,box,'position').selectOption('1');
    v=await ui(h,'auction-action',()=>field(h,box,'submit').click());
    while(!v.started){
      const a=v.draft.auction,p=a.actor==='engineers'?g:h;assert.ok(['witches','engineers'].includes(a.actor));
      const opt=rules.computer(a,'easy');
      if(opt.type==='auction-pass')v=await ui(p,'auction-action',()=>field(p,box,'pass').click());
      else{
        if(opt.type==='auction-bid')await field(p,box,'amount').fill(String(opt.amount));
        else{await field(p,box,'faction').selectOption(opt.faction);await field(p,box,'position').selectOption(String(opt.position));}
        v=await ui(p,'auction-action',()=>field(p,box,'submit').click());
      }
    }
    await g.locator('.desk-title h2').filter({hasText:'火与冰'}).waitFor();
    assert.equal(v.state.players.yetis.vp,30);assert.equal(v.lineup.witches,'yetis');
    assert.deepEqual(game.decode(game.encode(v.state)),v.state);assert.deepEqual(contexts.flatMap(c=>c.errors),[]);
    console.log('PASS LAN browser auction: guest reconnect, stale and out-of-turn bids rejected, shared faction choices and paid starting scores.');
  }finally{for(const c of contexts)await c.c.close();await room.close();}
}
(async()=>{const b=await chromium.launch();try{await local(b);await lan(b);}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
