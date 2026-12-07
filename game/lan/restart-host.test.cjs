'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {mkdtemp,readFile,rm,rename}=require('node:fs/promises'),{tmpdir}=require('node:os'),path=require('node:path');
const {startRoom}=require('./host.cjs'),game=require('../slices/frontier-v2/model.js');
async function fixture(t){
  const dir=await mkdtemp(path.join(tmpdir(),'tm-checkpoint-')),saveFile=path.join(dir,'room.json');
  let running;
  async function start(){running=await startRoom({saveFile,port:0,bind:'127.0.0.1'});}
  async function close(){if(running)await running.close();running=null;}
  t.after(async()=>{await close();await rm(dir,{recursive:true,force:true});});
  await start();
  async function req(api,data,token){
    const r=await fetch(running.localUrl+'api/'+api,{method:data?'POST':'GET',headers:{'content-type':'application/json',...(token?{authorization:'Bearer '+token}:{})},body:data?JSON.stringify(data):undefined});
    return {...await r.json(),status:r.status};
  }
  const h=await req('host',{}),g=await req('join',{code:h.code,seat:'engineers'});
  assert.equal(g.status,200);return {req,h,g,saveFile,close,start};
}
for(const phase of ['active','draft','auction','solo'])test('durable room restores '+phase+' and reserves the original guest slot',async t=>{
  const {req,h,g,close,start,saveFile}=await fixture(t);
  const cfg=await req('config',{revision:g.revision,seat:'desert',mode:'ai.hard'},h.token);
  let snap;
  if(phase==='solo')snap=await req('start-solo',{revision:cfg.revision,firstSeat:'engineers',settings:{mode:'fire-ice-merchants',map:'original',final:'none',human:'ice-maidens',humanTerrain:'forest',secondHuman:'engineers',secondTerrain:'mountains',terrain:'lakes',seed:29816,level:'automachtig'}},h.token);
  else if(phase==='active'){
    snap=await req('start',{revision:cfg.revision},h.token);
    const cmd=game.options(snap.state).find(o=>o.cmd.type==='upgrade').cmd;
    snap=await req('action',{revision:snap.revision,cmd},h.token);
  } else {
    snap=await req('start',{revision:cfg.revision,scenario:'fire-ice-merchants',seed:81,[phase]:true},h.token);
    if(phase==='draft')snap=await req('pick-faction',{revision:snap.revision,faction:'darklings'},h.token);
    else snap=await req('auction-action',{revision:snap.revision,cmd:require('../slices/frontier-v2/fire-ice-auction.js').computer(snap.draft.auction,'standard')},snap.draft.active==='witches'?h.token:g.token);
  }
  assert.equal(snap.status,200,snap.error);
  const disk=await readFile(saveFile,'utf8');for(const secret of [h.token,g.token])assert.ok(!disk.includes(secret));
  await close();await start();
  assert.equal((await req('state',null,h.token)).status,401);
  const info=await req('info');assert.equal(info.restored,true);assert.ok(!Object.hasOwn(info,'resumeCodes'));
  const owner=await req('host',{});assert.equal(owner.status,200);assert.deepEqual(owner.seats,snap.seats);
  assert.deepEqual(owner.draft,snap.draft);assert.deepEqual(owner.state,snap.state);assert.deepEqual(owner.lineup,snap.lineup);
  assert.equal((await req('join',{code:owner.code,seat:'engineers'})).status,409);
  assert.equal((await req('resume-seat',{seat:'engineers',code:'invalid'})).status,403);
  const code=owner.resumeCodes.engineers;assert.match(code,/^[a-f0-9]{12}$/);
  const guest=await req('resume-seat',{seat:'engineers',code});assert.equal(guest.status,200);
  assert.notEqual(guest.token,g.token);assert.ok(!Object.hasOwn(guest,'resumeCodes'));assert.deepEqual(guest.state,snap.state);
  assert.deepEqual((await req('state',null,owner.token)).resumeCodes,{});
  assert.notEqual((await req('resume-seat',{seat:'engineers',code})).status,200);
  const s=await req('state',null,owner.token);
  const active=s.draft?s.draft.active:Object.keys(s.lineup||{}).find(k=>s.lineup[k]===game.actor(s.state))||game.actor(s.state);
  const auth=active==='witches'?owner.token:guest.token;
  const next=s.draft?.auction?await req('auction-action',{revision:s.revision,cmd:require('../slices/frontier-v2/fire-ice-auction.js').computer(s.draft.auction,'standard')},auth):
    s.draft?await req('pick-faction',{revision:s.revision,faction:'engineers'},auth):
    await req('action',{revision:s.revision,cmd:game.computer(s.state,'standard')},auth);
  assert.equal(next.status,200,next.error);assert.ok(next.revision>s.revision);
  await close();await start();const third=await req('host',{});
  assert.deepEqual(third.state,next.state);assert.deepEqual(third.draft,next.draft);
  assert.equal((await req('resume-seat',{seat:'engineers',code})).status,403);
  assert.notEqual(third.resumeCodes.engineers,code);
});
test('failed synchronous commit preserves the advertised revision and previous chess record',async t=>{
  const {req,h,g,saveFile}=await fixture(t),was=await req('state',null,h.token);
  const dir=path.dirname(saveFile),sibling=dir+'-unavailable';await rename(dir,sibling);
  try{
    const fail=await req('config',{revision:g.revision,seat:'desert',mode:'ai.hard'},h.token);
    assert.equal(fail.status,503);assert.deepEqual(await req('state',null,h.token),was);
  }finally{await rename(sibling,dir);}
  assert.equal((await req('config',{revision:g.revision,seat:'desert',mode:'ai.hard'},h.token)).status,200);
});
test('a restarted five-seat mixed lobby reserves each guest independently without exposing tickets',async t=>{
  const {req,h,g,close,start}=await fixture(t);
  let p=await req('config',{revision:g.revision,seat:'desert',mode:'open'},h.token);
  const g2=await req('join',{code:h.code,seat:'desert'});assert.equal(g2.status,200);
  p=await req('config',{revision:g2.revision,seat:'wasteland',mode:'ai.hard'},h.token);
  p=await req('config',{revision:p.revision,seat:'lakes',mode:'ai.easy'},h.token);
  await close();await start();
  const n=await req('host',{}),{desert,engineers}=n.resumeCodes;
  assert.deepEqual(n.seats,p.seats);assert.notEqual(desert,engineers);
  assert.equal((await req('resume-seat',{seat:'desert',code:engineers})).status,403);
  assert.equal((await req('resume-seat',{seat:'witches',code:desert})).status,403);
  const d=await req('resume-seat',{seat:'desert',code:desert});assert.equal(d.status,200);
  assert.ok(!JSON.stringify(d).includes(engineers));assert.ok(!Object.hasOwn(d,'code'));
  const e=await req('resume-seat',{seat:'engineers',code:engineers});assert.equal(e.status,200);
  assert.equal((await req('config',{seat:'lakes',mode:'closed',revision:e.revision},d.token)).status,403);
  const s=await req('start',{revision:e.revision},n.token);assert.equal(s.status,200);assert.equal(s.state.order.length,5);
});
test('semantically invalid but checksummed save is preserved and the startup lock released',async t=>{
  const {saveFile,close,start}=await fixture(t),{openStore}=require('./room-store.cjs');
  await close();const file=openStore(saveFile),p=file.read();
  try{file.write({...p,seats:p.seats.map((s,i)=>i===0?{...s,mode:'ai.hard'}:s)});}finally{file.close();}
  const before=await readFile(saveFile,'utf8');
  await assert.rejects(start,/规则不兼容/);assert.equal(await readFile(saveFile,'utf8'),before);
  const reopened=openStore(saveFile);reopened.close();
});
