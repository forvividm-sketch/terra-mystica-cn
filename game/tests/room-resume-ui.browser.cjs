'use strict';
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs/promises');
const {startRoom}=require('../lan/host.cjs'),game=require('../slices/frontier-v2/model.js');
let chromium;try{({chromium}=require('playwright'));}catch(e){if(e.code!=='MODULE_NOT_FOUND'||!process.env.APPDATA)throw e;({chromium}=require(path.join(process.env.APPDATA,'npm/node_modules/playwright')));}
// Simulate a restarted endpoint behind an already open tab, including rejected claims and disk errors.
(async()=>{
  const room=await startRoom({port:0,bind:'127.0.0.1'}),browser=await chromium.launch();
  try{
    const rows=[{id:'witches',mode:'host'},{id:'engineers',mode:'human'}],state=game.initial(['witches','engineers']);
    const secret='abcdef012345',errors=[];let hostClaimed=false,guestClaimed=false,restored=true;
    const save=JSON.stringify({human:'engineers',botLevels:{witches:'easy'},game:game.encode(state)});
    async function pageFor(host){
      const page=await browser.newPage({viewport:{width:host?1440:320,height:820}});
      page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(5000);
      await page.addInitScript(save=>{localStorage.setItem('tm.frontier.v2',save);sessionStorage.setItem('tm.frontier.v2.seat','old');sessionStorage.setItem('tm.frontier.v2.mode','lan');},save);
      await page.route('**/api/**',async route=>{
        const req=route.request(),endpoint=new URL(req.url()).pathname.split('/').pop(),q=req.postDataJSON();
        let status=200,body={};
        const snap={seat:host?'witches':'engineers',state,revision:4,started:true,lineup:null,seats:rows,draft:null,persistent:true,restored,...(host?{joinUrls:['http://192.168.0.3:8790/'],resumeCodes:guestClaimed?{}:{engineers:secret}}:{})};
        if(endpoint==='info')body={protocol:1,canHost:host,hostClaimed,seats:rows,started:true,openSeats:[],...(restored?{persistent:true,restored,resumeSeats:hostClaimed&&!guestClaimed?['engineers']:[]}:{})};
        else if(endpoint==='state'&&req.headers().authorization==='Bearer old'){status=401;body={error:'席位已失效'};}
        else if(endpoint==='state')body=snap;
        else if(endpoint==='host'){hostClaimed=true;body={...snap,token:'owner'};}
        else if(endpoint==='resume-seat'&&q.seat==='engineers'&&q.code.toLowerCase()===secret){guestClaimed=true;body={...snap,token:'visitor'};}
        else if(endpoint==='resume-seat'){status=403;body={error:'席位恢复码无效。'};}
        else {status=503;body={error:'房主存档未能写入，本次操作未生效。'};}
        await route.fulfill({status,json:body});
      });
      await page.goto(room.localUrl);return page;
    }
    const h=await pageFor(true),g=await pageFor(false);
    await h.locator('#hostRoom').click();await h.locator('#resumeCodes [data-seat="engineers"]').waitFor();
    assert.equal(await h.locator('#resumeCodes [data-seat="engineers"]').innerText(),secret);
    assert.ok(await h.locator('#roomUrls').isVisible());assert.ok(await h.locator('#roomCodeField').isHidden());
    await h.locator('#closeRoom').click();await h.locator('#modeLan').click();await h.locator('#resumeCodes [data-seat="engineers"]').waitFor();
    await g.locator('#resumeSeat').selectOption('engineers');await g.locator('#resumeCode').fill('000000000000');await g.locator('#resumeRoom').click();
    await g.locator('#lanStatus').filter({hasText:'席位恢复码无效'}).waitFor();
    assert.ok(await g.locator('#lanDialog').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    if(process.env.TM_RESUME_UI_SHOTS){
      const dir=process.env.TM_RESUME_UI_SHOTS;await fs.mkdir(dir,{recursive:true});
      await h.screenshot({path:path.join(dir,'room-seats-1440.png')});await g.screenshot({path:path.join(dir,'seat-code-320.png')});
    }
    for(const p of [h,g])assert.equal(await p.evaluate(()=>localStorage.getItem('tm.frontier.v2')),save);
    assert.equal(await g.locator('#resumeCodes [data-seat]').count(),0);
    await g.locator('#resumeCode').fill(secret.toUpperCase());await g.locator('#resumeRoom').click();await g.locator('#lanDialog').waitFor({state:'hidden'});
    await h.locator('#resumeCodes [data-seat="engineers"]').waitFor({state:'detached'});
    assert.equal(await g.evaluate(()=>sessionStorage.getItem('tm.frontier.v2.seat')),'visitor');
    assert.equal(await g.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    await h.locator('#closeRoom').click();await h.locator('#board [data-cell="B3"]').click();await h.locator('#perform').click();
    await h.locator('#saveStatus').filter({hasText:'未能写入'}).waitFor();
    // A failed claim or action never enters seat credentials or recovery codes into the offline game.
    for(const p of [h,g])assert.equal(await p.evaluate(()=>localStorage.getItem('tm.frontier.v2')),save);
    restored=false;const old=await pageFor(false);await old.locator('#lanStatus').filter({hasText:'席位'}).waitFor();
    assert.ok(await old.locator('#resumeRoom').isHidden());assert.deepEqual(errors,[]);
    console.log('PASS stale token, host re-claim and private seat codes, guest 320px invalid/valid claim, retained offline games and legacy room.');
  }finally{await browser.close();await room.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
