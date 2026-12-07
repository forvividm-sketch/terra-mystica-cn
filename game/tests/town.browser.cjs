'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
let chromium;
try {({chromium}=require('playwright'));}
catch(e){if(e.code!=='MODULE_NOT_FOUND'||!process.env.APPDATA)throw e;({chromium}=require(path.join(process.env.APPDATA,'npm/node_modules/playwright')));}
const entry=path.resolve(process.argv[2]||path.join(__dirname,'../slices/frontier-v2/index.html'));
const captures=process.argv[3]&&path.resolve(process.argv[3]);
async function roomCheck(browser){
  const root=path.resolve(path.dirname(entry),'../..'),{startRoom}=require(path.join(root,'lan/host.cjs'));
  const room=await startRoom({bind:'127.0.0.1',port:0,gameRoot:root}),contexts=[],errors=[];
  try{
    async function open(width){
      const ctx=await browser.newContext({viewport:{width,height:900}});contexts.push(ctx);
      const p=await ctx.newPage();p.setDefaultTimeout(9000);p.on('dialog',d=>d.accept());p.on('pageerror',e=>errors.push(e.message));
      await p.goto(room.localUrl);await p.locator('#lanDialog[open]').waitFor();return p;
    }
    async function post(p,route,click){
      const response=p.waitForResponse(r=>new URL(r.url()).pathname==='/api/'+route && r.request().method()==='POST');
      await click(); const r=await response;assert.equal(r.status(),200);return r.json();
    }
    const host=await open(1440),{code}=await post(host,'host',()=>host.locator('#hostRoom').click());
    await post(host,'config',()=>host.locator('select[data-seat="desert"]').selectOption('closed'));
    const guest=await open(320);await guest.locator('#joinCode').fill(code);await post(guest,'join',()=>guest.locator('#joinRoom').click());
    let {state}=await post(host,'start',()=>host.locator('#startRoom').click());
    const sync=p=>p.waitForFunction(n=>document.querySelector('#moves').textContent==='行动 '+n&&!document.querySelector('#lanDialog').open,state.actions.length);
    async function act(p,click){await sync(p);({state}=await post(p,'action',click));}
    async function build(id){
      await act(host,async()=>{await host.locator('[data-cell="'+id+'"]').click();await host.locator('#perform').click();});
      while(state.phase==='offer')await act(guest,()=>guest.locator('#decline').click());
    }
    await build('B3');await act(guest,()=>guest.locator('#pass').click());
    await build('C4');await build('C4');await build('C4');
    assert.equal(state.phase,'favor');
    await act(host,async()=>{await host.locator('#favorChoice').selectOption('favor-fire-2');await host.locator('#perform').click();});
    assert.equal(state.phase,'town');
    await sync(guest);assert.equal(await guest.locator('#townChoice').isVisible(),false);
    assert.match(await guest.locator('#actionTitle').innerText(),/等待女巫/);
    await host.reload();await sync(host);
    await act(host,async()=>{await host.locator('#townChoice').selectOption('town-workers');await host.locator('#perform').click();});
    await sync(guest);
    for(const p of [host,guest]){
      assert.equal(await p.locator('[data-town-tile="town-workers"]').count(),1);
      assert.deepEqual(await p.locator('#logList li').allTextContents(),state.log);
    }
    assert.deepEqual(errors,[]);console.log('PASS two LAN browsers: fire favor lowers threshold to six, visitor waits, host reloads before tile selection, holdings and logs agree.');
  }finally{for(const ctx of contexts)await ctx.close();await room.close();}
}
async function main(){
  const browser=await chromium.launch({headless:true});
  try{
    const context=await browser.newContext({offline:true,viewport:{width:1440,height:960}});
    const p=await context.newPage(),errors=[];
    p.setDefaultTimeout(7000);p.on('pageerror',e=>errors.push(e.message));
    p.on('request',r=>{if(/^https?:/.test(r.url()))errors.push(r.url());});p.on('dialog',d=>d.accept());
    await p.goto(pathToFileURL(entry).href);
    assert.equal(await p.locator('#townStock [data-tile]').count(),5);
    const own=p.locator('[data-faction="witches"]'), take=p.locator('#perform');
    const save=()=>p.evaluate(()=>localStorage.getItem('tm.frontier.v2'));
    await p.locator('#difficulty').selectOption('easy');
    async function hand(){
      for(let i=0;i<25;i++){
        await p.waitForFunction(()=>['decline','pass','townField'].some(id=>!document.getElementById(id).hidden));
        if(await p.locator('#decline').isVisible())await p.locator('#decline').click();else return;
      }
      throw Error('No human decision');
    }
    for(const id of ['B3','C4','C4','B3']){
      await hand();await p.locator('[data-cell="'+id+'"]').click();await take.click();
    }
    await hand();await p.locator('#townChoice').waitFor();
    const before=await save();
    assert.equal(await p.locator('#board [data-town]').count(),4);assert.equal(await take.isEnabled(),false);
    await p.locator('#townChoice').selectOption('town-coins');
    const art=p.locator('#townPreview img');
    assert.ok(await art.evaluate(async el=>{await el.decode();return el.naturalWidth>0 && el.src.includes('town-coins');}));
    assert.equal(await save(),before);
    for(const width of [320,1440]){
      await p.setViewportSize({width,height:900});
      const layout=await p.evaluate(()=>({width:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth,
        fields:[...document.querySelectorAll('#townChoice,#perform')].map(e=>{const r=e.getBoundingClientRect();return [r.left,r.right];})}));
      assert.ok(layout.scroll<=width+1 && layout.fields.every(([l,r])=>l>=-1&&r<=layout.width+1));
      if(captures){fs.mkdirSync(captures,{recursive:true});await p.locator('.action-panel').screenshot({path:path.join(captures,'town-claim-'+width+'.png')});}
    }
    await p.reload();await p.locator('#townChoice').waitFor();assert.equal(await save(),before);
    await p.locator('#townChoice').selectOption('town-coins');await take.click();
    await own.locator('[data-town-tile="town-coins"]').waitFor();
    assert.equal(Number(await own.locator('[data-resource="vp"] b').innerText()),36);
    assert.deepEqual(await own.locator('[data-keys-free]').getAttribute('data-keys-free'),'1');
    await p.locator('#townSupply summary').click();
    assert.equal(await p.locator('#townStock [data-tile="town-coins"]').getAttribute('data-left'),'1');
    await p.reload();await own.locator('[data-town-tile="town-coins"]').waitFor();
    await p.locator('#undo').click();await p.locator('#townChoice').waitFor();
    assert.equal(await take.isEnabled(),false);assert.deepEqual(errors,[]);
    console.log('PASS town from four real buildings: original tile art, map membership, award, key, stock, reload, undo, 320/1440 and offline assets.');
    const build=id=>({type:'build',id}), up=id=>({type:'upgrade',id}), leech=accept=>({type:'leech',accept});
    // Taken from a completed v6 round-one sequence, including both trading posts that would found a v7 town.
    const old={version:6,scenario:'frontier-two-rounds',order:['witches','engineers'],actions:[
      build('B3'),build('D2'),leech(false),build('C4'),leech(true),build('E4'),up('C4'),leech(true),up('D2'),leech(false),up('B3'),up('D4'),leech(false)
    ]};
    await p.evaluate(game=>localStorage.setItem('tm.frontier.v2',JSON.stringify({difficulty:'easy',game:JSON.stringify(game)})),old);
    await p.reload();await p.locator('#pass').waitFor();assert.equal(await p.locator('#townSupply').isVisible(),false);
    assert.equal(await p.locator('#undo').isEnabled(),true);
    await p.locator('#undo').click();await p.locator('#decline').waitFor();
    assert.equal(await p.locator('#townChoice').isVisible(),false);
    assert.equal(JSON.parse(JSON.parse(await save()).game).actions.length,old.actions.length-1);
    await p.locator('#restart').click();await p.locator('#townSupply').waitFor();assert.deepEqual(errors,[]);
    console.log('PASS v6 town-eligible position restores and undoes under its original rules; a fresh game enables towns.');
    await context.close();
    if(!process.argv.includes('--offline-only'))await roomCheck(browser);
  }finally{await browser.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
