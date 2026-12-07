'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const {spawn}=require('node:child_process'),{once}=require('node:events'),{setTimeout:delay}=require('node:timers/promises');
const gameRoot=path.resolve(__dirname,'..'),win=process.platform==='win32';
let chromium;try{({chromium}=require('playwright'));}catch(e){if(e.code!=='MODULE_NOT_FOUND'||!process.env.APPDATA)throw e;({chromium}=require(path.join(process.env.APPDATA,'npm/node_modules/playwright')));}
function menu(base){
  const env={...process.env,LOCALAPPDATA:base,XDG_DATA_HOME:base};
  const starter=win?(process.env.ComSpec||'cmd.exe'):process.execPath;
  const args=win?['/d','/c','管理局域网存档.cmd','--bind','127.0.0.1','--port','0']:['lan/room-menu.cjs','--bind','127.0.0.1','--port','0'];
  const cp=spawn(starter,args,{cwd:gameRoot,env,stdio:'pipe',windowsHide:true});
  cp.stdin.on('error',()=>{});let buffer='';
  for(const stream of [cp.stdout,cp.stderr]){stream.setEncoding('utf8');stream.on('data',chunk=>{buffer+=chunk;});}
  const ended=once(cp,'close');
  function send(...lines){cp.stdin.write(lines.join('\n')+'\n');}
  async function address(){
    for(let i=0;i<150;i++){const url=/http:\/\/127\.0\.0\.1:\d+\//.exec(buffer);if(url)return url[0];if(cp.exitCode!==null)break;await delay(80);}
    throw Error('The menu did not open the requested room: '+buffer.slice(-400));
  }
  async function close(){if(cp.exitCode===null&&!cp.stdin.destroyed){send('0','0');cp.stdin.end();}const [code]=await ended;assert.equal(code,0,'menu exited: '+buffer.slice(-480));}
  return {send,address,close};
}
async function click(p,route,selector){
  const [r]=await Promise.all([p.waitForResponse(r=>r.request().method()==='POST'&&new URL(r.url()).pathname==='/api/'+route),p.locator(selector).click()]);
  assert.equal(r.status(),200,route);return r.json();
}
async function run(){
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'tm-library-menu-')),menus=[],contexts=[];
  let browser;
  try{
    browser=await chromium.launch();
    async function page(url,width){
      const ctx=await browser.newContext({viewport:{width,height:900}});contexts.push(ctx);
      const p=await ctx.newPage();p.setDefaultTimeout(10000);await p.goto(url);await p.locator('#lanDialog[open]').waitFor();return p;
    }
    // Exercise the shipped launcher rather than constructing a table through the test API.
    const source=menu(dir);menus.push(source);source.send('2','周末联赛','1','2','0');
    const url=await source.address(),h=await page(url,1440),g=await page(url,320);
    const original=await click(h,'host','#hostRoom');
    await g.locator('#joinSeat').selectOption('engineers');await g.locator('#joinCode').fill(original.code);
    await click(g,'join','#joinRoom');await h.waitForFunction(()=>!document.querySelector('#startRoom').disabled);
    await click(h,'start','#startRoom');
    await h.locator('[data-cell="C4"]').click();const frozen=await click(h,'action','#perform');
    assert.equal(frozen.state.offer.to,'engineers');
    const manager=menu(dir);menus.push(manager);manager.send('3','2','工程师吸魔前','4','1','另走一手');
    const {openLibrary}=require('../lan/room-library.cjs'),lib=openLibrary(path.join(dir,'TerraMystica','lan'));
    let tables=[];
    for(let i=0;i<100;i++){tables=lib.listTables();if(tables.some(t=>t.name==='另走一手'))break;await delay(60);}
    const index=tables.findIndex(t=>t.name==='另走一手');assert.ok(index>=0,'restore to a distinct table');
    manager.send('1',String(index+1),'0');const forkUrl=await manager.address();assert.notEqual(forkUrl,url);
    const branch=await page(forkUrl,1440),owner=await click(branch,'host','#hostRoom');
    assert.deepEqual(owner.state,frozen.state);assert.equal(owner.restored,true);
    const other=await page(forkUrl,320),code=await branch.locator('#resumeCodes [data-seat="engineers"]').innerText();
    await other.locator('#resumeSeat').selectOption('engineers');await other.locator('#resumeCode').fill(code);
    await click(other,'resume-seat','#resumeRoom');
    const a=await click(g,'action','#perform'),b=await click(other,'action','#decline');
    assert.equal(a.state.actions[frozen.state.actions.length].accept,true);
    assert.equal(b.state.actions[frozen.state.actions.length].accept,false);
    assert.deepEqual(a.state.actions.slice(0,frozen.state.actions.length),b.state.actions.slice(0,frozen.state.actions.length));
    assert.equal(lib.listBackups().length,1);assert.equal(lib.listTables().length,3);
    console.log('PASS: shipped menu, named table, live backup, recover to a new table, independent browsers accept/decline the same offer.');
  }finally{
    try{for(const ctx of contexts)await ctx.close();if(browser)await browser.close();}
    finally{try{await Promise.all(menus.map(m=>m.close()));}finally{if(path.dirname(dir)===path.resolve(os.tmpdir())&&path.basename(dir).startsWith('tm-library-menu-'))await fs.rm(dir,{recursive:true,force:true});}}
  }
}
run().catch(e=>{console.error(e);process.exitCode=1;});
