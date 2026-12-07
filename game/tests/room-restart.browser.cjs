'use strict';
const assert=require('node:assert/strict'),path=require('node:path'),os=require('node:os');
const fs=require('node:fs/promises'),{spawn}=require('node:child_process'),{once}=require('node:events');
const game=require('../slices/frontier-v2/model.js'),cli=path.resolve(__dirname,'../lan/host.cjs');
let chromium;try{({chromium}=require('playwright'));}catch(err){if(err.code!=='MODULE_NOT_FOUND'||!process.env.APPDATA)throw err;({chromium}=require(path.join(process.env.APPDATA,'npm/node_modules/playwright')));}
async function boot(file,port){
  const cp=spawn(process.execPath,[cli,'--bind','127.0.0.1','--port',String(port),'--save-file',file],{windowsHide:true,stdio:['ignore','pipe','pipe']});
  const ended=once(cp,'exit');let output='';
  const stop=async()=>{if(cp.exitCode===null&&cp.signalCode===null)cp.kill('SIGKILL');await ended;};
  try{
    const url=await new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(Error('Room startup timed out')),12000);
      const finish=(fn,v)=>{clearTimeout(timer);fn(v);};
      cp.stdout.setEncoding('utf8');cp.stdout.on('data',s=>{output+=s;const m=/http:\/\/127\.0\.0\.1:\d+\//.exec(output);if(m)finish(resolve,m[0]);});
      cp.stderr.setEncoding('utf8');cp.stderr.on('data',s=>{output+=s;});cp.once('error',e=>finish(reject,e));
      ended.then(()=>finish(reject,Error('房间启动失败：'+output)));
    });
    return {url,stop};
  }catch(e){await stop();throw e;}
}
async function command(url,route,data,token){
  const r=await fetch(new URL('api/'+route,url),{method:data?'POST':'GET',headers:{'content-type':'application/json',...(token?{authorization:'Bearer '+token}:{})},body:data?JSON.stringify(data):undefined});
  assert.equal(r.status,200,route+' status '+r.status);return r.json();
}
async function click(page,route,selector){
  const [r]=await Promise.all([page.waitForResponse(r=>new URL(r.url()).pathname==='/api/'+route&&r.request().method()==='POST'),page.locator(selector).click()]);
  assert.equal(r.status(),200,route+' status '+r.status());return r.json();
}
async function shot(page,name){
  const dir=process.env.TM_RESTART_SHOTS;if(!dir)return;
  await fs.mkdir(dir,{recursive:true});
  await page.screenshot({path:path.join(dir,name+'.png'),mask:[page.locator('#resumeCodes dd, #roomCode, #roomUrls, #resumeCode')],maskColor:'#d4dfd7'});
}
async function scenario(browser,dir,solo){
  const file=path.join(dir,solo?'automa.json':'ordinary.json'),contexts=[],errors=[];let room;
  try{
    room=await boot(file,0);const url=room.url;
    async function person(width){
      const ctx=await browser.newContext({viewport:{width,height:900}});contexts.push(ctx);const p=await ctx.newPage();
      p.setDefaultTimeout(12000);p.on('pageerror',e=>errors.push(e.message));
      await p.goto(url);await p.locator('#lanDialog[open]').waitFor();return p;
    }
    const h=await person(1440),g=await person(320);
    const claimed=await click(h,'host','#hostRoom');
    await g.locator('#joinSeat').selectOption('engineers');await g.locator('#joinCode').fill(claimed.code);
    const joined=await click(g,'join','#joinRoom');const tokens={witches:claimed.token,engineers:joined.token};
    let snap=joined;
    const mutate=async(route,fields,seat='witches')=>snap=await command(url,route,{revision:snap.revision,...fields},tokens[seat]);
    if(solo){
      await mutate('start-solo',{firstSeat:'engineers',settings:{mode:'fire-ice-merchants',map:'original',final:'none',human:'ice-maidens',humanTerrain:'forest',secondHuman:'engineers',secondTerrain:'mountains',terrain:'lakes',seed:29816,level:'automachtig'}});
    }else{
      await mutate('config',{seat:'desert',mode:'ai.hard'});await mutate('start',{});
    }
    function owner(s){const who=game.actor(s.state);return Object.keys(tokens).find(k=>(s.lineup?.[k]||k)===who);}
    const turn=cmd=>mutate('action',{cmd},owner(snap));
    if(solo){
      const seq=[{type:'fi-favor',id:'favor-fire-3'},...['bonus-passage','bonus-treasury'].map(id=>({type:'setup-bonus',id})),
        ...['A3','A2','C5','A10'].map(id=>({type:'setup-dwelling',id})),...['A3','A2'].map(id=>({type:'sea-dock',id})),
        {type:'upgrade',id:'A3'},{type:'leech',accept:true},{type:'upgrade',id:'A2'},{type:'leech',accept:false}];
      for(const cmd of seq)await turn(cmd);
      for(let i=0;!(snap.state.phase==='offer'&&snap.state.offer.trade&&snap.state.offer.from===snap.state.solo.bot&&owner(snap)==='engineers');i++){
        assert.ok(i<400&&snap.state.phase!=='done','expected a human response during an Automa trade');
        await turn(game.computer(snap.state,'standard'));
      }
    }else await turn({type:'build',id:'C4'});
    assert.equal(snap.state.phase,'offer');assert.equal(owner(snap),'engineers');
    const before=snap;
    await room.stop();room=await boot(file,Number(new URL(url).port)); // simulate loss of the host process without a graceful shutdown
    assert.equal((await fetch(new URL('api/state',url),{headers:{authorization:'Bearer '+tokens.engineers}})).status,401);
    const restored=await click(h,'host','#hostRoom');tokens.witches=restored.token;
    assert.equal(restored.restored,true);assert.deepEqual(restored.state,before.state);assert.deepEqual(restored.seats,before.seats);assert.deepEqual(restored.lineup,before.lineup);
    const code=await h.locator('#resumeCodes [data-seat="engineers"]').innerText();
    await g.locator('#resumeSeat').selectOption('engineers');await shot(g,solo?'solo-guest-320':'mixed-guest-320');
    await shot(h,solo?'solo-host-1440':'mixed-host-1440');await g.locator('#resumeCode').fill(code);
    const recovered=await click(g,'resume-seat','#resumeRoom');tokens.engineers=recovered.token;
    assert.equal(recovered.restored,true);assert.deepEqual(recovered.state,before.state);assert.ok(!recovered.resumeCodes);
    assert.equal(await g.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1),true);
    snap=await click(g,'action','#decline');const next=game.dispatch(before.state,{type:'leech',accept:false},game.actor(before.state));
    assert.deepEqual(snap.state.actions.slice(0,next.actions.length),next.actions);
    for(let i=0;snap.state.phase!=='done';i++){assert.ok(i<400);await turn(game.computer(snap.state,'standard'));}
    assert.deepEqual(game.decode(game.encode(snap.state)),snap.state);
    console.log('PASS killed and restarted host: '+(solo?'combined expansions, Automa export':'ordinary human seats + hard opponent')+', same pending offer, new seat credentials, completed round '+snap.state.round+'.');
    assert.deepEqual(errors,[]);
  }finally{for(const ctx of contexts)await ctx.close();if(room)await room.stop();}
}
(async()=>{const dir=await fs.mkdtemp(path.join(os.tmpdir(),'tm-lan-restart-'));let browser;
  try{browser=await chromium.launch();await scenario(browser,dir,false);await scenario(browser,dir,true);}
  finally{if(browser)await browser.close();if(path.dirname(dir)===path.resolve(os.tmpdir())&&path.basename(dir).startsWith('tm-lan-restart-'))await fs.rm(dir,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1;});
