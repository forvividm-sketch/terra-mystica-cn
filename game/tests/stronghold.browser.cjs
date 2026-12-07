'use strict';
const assert=require('node:assert/strict'), path=require('node:path'), {pathToFileURL}=require('node:url');
const {startRoom}=require('../lan/host.cjs');
let chromium;
try{({chromium}=require('playwright'));}catch(e){
  if(e.code!=='MODULE_NOT_FOUND'||!process.env.APPDATA)throw e;
  ({chromium}=require(path.join(process.env.APPDATA,'npm/node_modules/playwright')));
}
const root=path.resolve(__dirname,'..'), entry=pathToFileURL(path.join(root,'slices/frontier-v2/index.html')).href;
const cell=(p,id)=>p.locator('[data-cell="'+id+'"]'), stock=p=>p.locator('[data-faction=witches] [data-stronghold-stock]');
async function select(p,id,label){
  await cell(p,id).click();
  if(await p.locator('#choice').isVisible())await p.locator('#choice').selectOption({label});
  assert.equal(await p.locator('#perform').innerText(),label);
}
const post=async(p,route,op)=>{
  const res=p.waitForResponse(r=>r.request().method()==='POST' && new URL(r.url()).pathname==='/api/'+route);
  await op();const r=await res;assert.equal(r.status(),200);return r.json();
};
async function configurePage(ctx,url,errors){
  const p=await ctx.newPage();p.setDefaultTimeout(8000);p.on('dialog',d=>d.accept());p.on('pageerror',e=>errors.push(e.message));
  await p.goto(url);return p;
}
async function ready(p){for(let i=0;i<30;i++){
  await p.waitForFunction(()=>['#decline','#pass'].some(s=>!document.querySelector(s).hidden));
  if(await p.locator('#pass').isVisible())return;
  await p.locator('#decline').click();
}throw Error('Turn did not resume');}
async function offline(browser){
  const ctx=await browser.newContext({offline:true}),errors=[];
  try{
    const p=await configurePage(ctx,entry,errors);await p.locator('#difficulty').selectOption('easy');
    await select(p,'B2','升级贸易站');await p.locator('#perform').click();await ready(p);
    await select(p,'B2','升级要塞');assert.match(await p.locator('#actionDetail').innerText(),/6 钱币、4 工人/);
    await p.locator('#perform').click();await ready(p);
    assert.equal(await stock(p).getAttribute('data-stronghold-stock'),'0');
    assert.equal(await cell(p,'B2').locator('image.piece').evaluate(async el=>{
      const img=new Image();img.src=el.getAttribute('href');await img.decode();
      return img.naturalWidth>0 && /classic-v1\.0\.1.*green-stronghold\.png/.test(img.src);
    }),true);
    await select(p,'A5','飞行建宅');
    for(const width of [320,1440]){
      await p.setViewportSize({width,height:900});
      const fits=await p.evaluate(()=>{
        const w=document.documentElement.clientWidth;
        return document.documentElement.scrollWidth<=w+1 && ['[data-flight]','[data-stronghold-stock]','#perform'].every(s=>{
          const r=document.querySelector(s).getBoundingClientRect();return r.width>0 && r.left>=-1 && r.right<=w+1;
        });
      });assert.ok(fits,'Stronghold controls fit at '+width);
    }
    const purse=()=>p.locator('[data-faction=witches] [data-resource=coins] b,[data-faction=witches] [data-resource=workers] b').allTextContents();
    const before=await purse();await p.locator('#afterChoice').check();await p.locator('#perform').click();
    await p.reload();await p.getByRole('heading',{name:'行动后兑换',exact:true}).waitFor();
    assert.deepEqual(await purse(),before);assert.equal(await cell(p,'A5').getAttribute('data-owner'),'witches');
    assert.equal(await p.locator('[data-flight]').getAttribute('data-flight'),'used');
    await p.locator('#undo').click();await ready(p);
    assert.equal(await cell(p,'A5').getAttribute('data-owner'),'');assert.equal(await p.locator('[data-flight]').getAttribute('data-flight'),'ready');
    const v10={version:10,scenario:'frontier-two-rounds',order:['witches','engineers'],actions:[{type:'upgrade',id:'B2'},{type:'pass'}]};
    await p.evaluate(v=>localStorage.setItem('tm.frontier.v2',JSON.stringify({difficulty:'easy',game:JSON.stringify(v)})),v10);
    await p.reload();await cell(p,'B2').click();assert.equal(await stock(p).count(),0);
    assert.equal(await p.locator('#perform').innerText(),'升级神庙');assert.deepEqual(errors,[]);
    console.log('PASS offline: stronghold art and cost, free flight to A5, reload/undo, v10 and 320/1440.');
  }finally{await ctx.close();}
}
function engineersReady(order){
  const game=require('../slices/frontier-v2/model.js'),no={type:'leech',accept:false};
  return game.decode(JSON.stringify({version:11,scenario:'frontier-two-rounds',order,actions:[
    {type:'pass'},{type:'transform',id:'C4',terrain:'mountains',build:true},no,
    {type:'spatial',id:'bridge',a:'B5',b:'C4'},{type:'build',id:'B5'},{type:'upgrade',id:'C4'},no,
    {type:'power',id:'workers',burn:2},{type:'stronghold',id:'C4'},no,{type:'town',id:'town-workers'}
  ]}));
}
async function network(browser,bridge=false){
  const model=bridge?{...require('../slices/frontier-v2/model.js'),initial:engineersReady}:undefined;
  const room=await startRoom({bind:'127.0.0.1',port:0,gameRoot:root,model}),clients=[],errors=[];
  try{
    async function open(w){
      const c=await browser.newContext({viewport:{width:w,height:900}});clients.push(c);
      const p=await configurePage(c,room.localUrl,errors);await p.locator('#lanDialog[open]').waitFor();return p;
    }
    const host=await open(1440),{code}=await post(host,'host',()=>host.locator('#hostRoom').click());
    await post(host,'config',()=>host.locator('select[data-seat=desert]').selectOption('closed'));
    const guest=await open(320);await guest.locator('#joinCode').fill(code);await post(guest,'join',()=>guest.locator('#joinRoom').click());
    let {state}=await post(host,'start',()=>host.locator('#startRoom').click());
    const sync=p=>p.waitForFunction(n=>document.querySelector('#moves').textContent==='行动 '+n && !document.querySelector('#lanDialog').open,state.actions.length);
    async function act(p,op){await sync(p);({state}=await post(p,'action',op));}
    if(bridge){
      await sync(guest);const score=state.players.engineers.vp;
      assert.equal(await guest.locator('[data-bridge-vp]').getAttribute('data-bridge-vp'),'3');
      assert.match(await guest.locator('#pass').innerText(),/桥.*3 分/);
      guest.removeAllListeners('dialog');const prompts=[];
      guest.on('dialog',async d=>{prompts.push(d.message());if(prompts.length===1)await d.dismiss();else await d.accept();});
      let submitted=0;guest.on('request',r=>{if(r.method()==='POST' && new URL(r.url()).pathname==='/api/action')submitted++;});
      await guest.locator('#pass').click();assert.match(prompts[0],/桥梁得 3 分/);
      assert.equal(submitted,0);assert.equal(await guest.locator('[data-faction=engineers] [data-resource=vp] b').innerText(),String(score));
      await act(guest,()=>guest.locator('#pass').click());assert.equal(state.players.engineers.vp,score+3);
      await guest.reload();await sync(guest);assert.equal(submitted,1);assert.equal(state.round,2);
      await act(host,()=>host.locator('#pass').click());await act(guest,()=>guest.locator('#pass').click());
      assert.equal(state.phase,'done');assert.equal(state.players.engineers.vp,score+6);assert.equal(submitted,2);
      for(const p of [host,guest]){await sync(p);assert.deepEqual(await p.locator('#logList li').allTextContents(),state.log);}
      assert.deepEqual(errors,[]);console.log('PASS engineer bridge: pass score visible; cancel, confirm, reload and final pass agree on both clients.');return;
    }
    const build=(p,id,label)=>act(p,async()=>{await select(p,id,label);await p.locator('#perform').click();});
    await build(host,'B2','升级贸易站');await act(guest,()=>guest.locator('#pass').click());await build(host,'B2','升级要塞');
    await build(host,'A5','飞行建宅');await guest.reload();await sync(guest);
    assert.equal(await guest.locator('[data-flight]').getAttribute('data-flight'),'used');
    assert.equal(await cell(guest,'A5').getAttribute('data-owner'),'witches');
    assert.deepEqual(await guest.locator('#logList li').allTextContents(),state.log);assert.deepEqual(errors,[]);
    console.log('PASS two LAN clients: trade upgrade, stronghold, far-bank flight, guest reload, same board and log.');
  }finally{for(const c of clients)await c.close();await room.close();}
}
(async()=>{const b=await chromium.launch();try{await offline(b);await network(b);await network(b,true);}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
