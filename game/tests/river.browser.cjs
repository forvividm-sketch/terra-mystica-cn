'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const roots=[path.resolve(__dirname,'..'),path.resolve(__dirname,'../../../game')];
const root=roots.find(d=>fs.existsSync(path.join(d,'assets','classic-v1.0.1','manifest.json')));
const entry=pathToFileURL(path.join(root,'slices','frontier-v2','index.html')).href;
const captures=process.argv[2] && path.resolve(process.argv[2]);
let chromium;
try { ({chromium}=require('playwright')); }
catch(e){ if(e.code!=='MODULE_NOT_FOUND' || !process.env.APPDATA) throw e; ({chromium}=require(path.join(process.env.APPDATA,'npm/node_modules/playwright'))); }

async function scenario(browser,test) {
  const ctx=await browser.newContext({offline:true,viewport:{width:1440,height:960}});
  try {
    const p=await ctx.newPage(), faults=[], prompts=[];let allow=false;
    p.setDefaultTimeout(7000);
    p.on('pageerror',e=>faults.push(e.message));
    p.on('requestfailed',r=>faults.push(r.url()));
    p.on('request',r=>{if(/^https?:/.test(r.url())) faults.push('Unexpected remote request');});
    p.on('dialog',async d=>{prompts.push(d.message());if(allow)await d.accept();else await d.dismiss();});
    await p.goto(entry);
    await p.locator('#difficulty').selectOption('easy');
    await test(p,{prompts,allow(value){allow=value;}});
    assert.deepEqual(faults,[]);
  }finally{await ctx.close();}
}
const cell=(p,id)=>p.locator('[data-cell="'+id+'"]');
const tool=(p,id)=>p.locator('#publicPowers [data-power="'+id+'"]');
const saved=p=>p.evaluate(()=>localStorage.getItem('tm.frontier.v2'));
const stat=(p,key)=>p.locator('[data-faction=witches] [data-resource="'+key+'"] b').innerText().then(Number);
const bowls=p=>p.locator('[data-faction=witches] [data-bowl]').allTextContents().then(a=>a.map(v=>Number(v.match(/\d+$/)[0])));
async function hand(p){
  await p.waitForFunction(()=>!document.querySelector('#decline').hidden||!document.querySelector('#pass').hidden);
}
async function action(p){
  for(let i=0;i<20;i++){await hand(p);if(await p.locator('#pass').isVisible())return;await p.locator('#decline').click();}
  throw Error('Did not return to an action');
}
async function layout(p,width,name){
  await p.setViewportSize({width,height:width<400?800:960});
  const dims=await p.evaluate(async()=>{
    await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
    const rect=s=>document.querySelector(s).getBoundingClientRect().toJSON();
    const selector='.power-slot,#riverPlanner select,.action-buttons button:not([hidden])';
    return {w:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth,map:rect('.map-section'),turn:rect('.action-panel'),
      controls:[...document.querySelectorAll(selector)].filter(e=>e.getClientRects().length).map(e=>e.getBoundingClientRect().toJSON())};
  });
  assert.ok(dims.scroll<=dims.w+1,'Horizontal overflow');
  assert.ok(width<760?dims.map.bottom<=dims.turn.top+1:dims.map.right<=dims.turn.left+1);
  for(const r of dims.controls) assert.ok(r.width>12 && r.left>=-1 && r.right<=dims.w+1,'Clipped control');
  if(captures && name){fs.mkdirSync(captures,{recursive:true});await p.screenshot({path:path.join(captures,name+'.png'),fullPage:true});}
}
async function planDig(p){
  await tool(p,'double-spade').click();
  await p.locator('#riverPrimary').selectOption('A3');
  await p.locator('#riverTerrain').selectOption('forest');
  await p.locator('#riverBuild').check();
  await p.locator('#riverSecondary').selectOption('A2');
  await p.locator('#riverSecondTerrain').selectOption('lakes');
  assert.ok(await p.locator('#perform').isEnabled());
}
async function main(){
  const browser=await chromium.launch({headless:true});
  try{
    await scenario(browser,async(p,dialogs)=>{
      const before=await saved(p);
      assert.equal(await p.locator('#publicPowers button').count(),6);
      await planDig(p);await layout(p,320,'01-spade-plan-320');await layout(p,1440,'02-spade-plan-desktop');
      await p.locator('#riverCancel').click();assert.equal(await saved(p),before);
      assert.equal(await cell(p,'A3').getAttribute('data-terrain'),'lakes');
      await planDig(p);
      await p.locator('#perform').click();
      assert.match(dialogs.prompts.at(-1),/永久弃\s*1/);assert.equal(await saved(p),before);
      dialogs.allow(true);await p.locator('#perform').click();await hand(p);
      assert.equal(await cell(p,'A3').getAttribute('data-owner'),'witches');
      assert.equal(await cell(p,'A3').getAttribute('data-building'),'dwelling');
      assert.equal(await cell(p,'A2').getAttribute('data-terrain'),'lakes');
      assert.equal(await cell(p,'A2').getAttribute('data-building'),'');
      assert.deepEqual(await bowls(p),[8,3,0]);assert.equal(await stat(p,'coins'),11);assert.equal(await stat(p,'workers'),6);
      const next=await saved(p),log=await p.locator('#logList li').allTextContents();
      await p.reload();await hand(p);assert.equal(await saved(p),next);assert.deepEqual(await p.locator('#logList li').allTextContents(),log);
      await p.locator('#undo').click();await p.locator('#pass').waitFor();
      assert.equal(await cell(p,'A3').getAttribute('data-terrain'),'lakes');assert.equal(await cell(p,'A2').getAttribute('data-terrain'),'swamp');
      assert.deepEqual(await bowls(p),[2,5,5]);assert.equal(await stat(p,'workers'),7);
      await tool(p,'spade').click();await p.locator('#riverPrimary').selectOption('B3');
      assert.ok(await p.locator('#riverBuild').isChecked());assert.ok(await p.locator('#riverBuild').isDisabled());
      assert.equal(await p.locator('#riverSecondaryField').isVisible(),false);
      assert.equal(await p.locator('#perform').innerText(),'确认建造');
      await p.locator('#perform').click();await hand(p);
      assert.equal(await cell(p,'B3').getAttribute('data-owner'),'witches');
      assert.equal(await stat(p,'coins'),11);assert.equal(await stat(p,'workers'),6);
    });
    await scenario(browser,async(p)=>{
      const bridge=p.locator('[data-bridge-owner=witches]');
      await cell(p,'B3').click();await p.locator('#perform').click();await action(p);
      const before=await saved(p);
      await tool(p,'bridge').click();await cell(p,'B3').click();await cell(p,'A5').click();
      assert.equal(await p.locator('#riverPrimary').inputValue(),'B3');assert.equal(await p.locator('#riverSecondary').inputValue(),'A5');
      assert.equal(await saved(p),before);assert.equal(await p.locator('[data-bridge-preview]').count(),1);assert.equal(await bridge.count(),0);
      await p.locator('#perform').click();await action(p);
      assert.equal(await bridge.count(),1);
      assert.deepEqual([await bridge.getAttribute('data-bridge-a'),await bridge.getAttribute('data-bridge-b')].sort(),['A5','B3']);
      const url=await bridge.locator('image').getAttribute('href');
      assert.match(url,/classic-v1\.0\.1.*green-bridge\.png$/);
      assert.ok(await p.evaluate(async u=>{const i=new Image();i.src=u;await i.decode();return i.naturalWidth>0;},url));
      await layout(p,320,'03-built-bridge-320');await layout(p,1440,'04-built-bridge-desktop');
      await cell(p,'A5').click();assert.match(await p.locator('#perform').innerText(),/建造住宅/);
      await p.locator('#perform').click();await hand(p);assert.equal(await cell(p,'A5').getAttribute('data-owner'),'witches');
    });
    console.log('PASS real offline Chromium: cancel/confirm split-spade and burn, replay/undo, bridge art and far-bank dwelling, 320/1440 layouts.');
  }finally{await browser.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
