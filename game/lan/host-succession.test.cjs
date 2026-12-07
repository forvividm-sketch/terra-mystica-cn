'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const {startRoom,validateCheckpoint}=require('./host.cjs'),{openStore,readCheckpoint}=require('./room-store.cjs'),game=require('../slices/frontier-v2/model.js');
function checkpoint(modes,format=2){
  return {format,revision:32,seats:game.seats.map((id,i)=>({id,mode:modes[i]})),game:null,draft:null,lineup:null};
}
async function setup(t,p){
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'tm-room-succession-')),file=path.join(dir,'room.json');
  let room;const store=openStore(file);try{store.write(p);}finally{store.close();}
  async function boot(){room=await startRoom({port:0,bind:'127.0.0.1',saveFile:file});}
  t.after(async()=>{if(room)await room.close();await fs.rm(dir,{recursive:true,force:true});});
  await boot();
  async function req(api,data,token,headers={}){
    const r=await fetch(new URL('api/'+api,room.localUrl),{method:data?'POST':'GET',
      headers:{'content-type':'application/json',...(token?{authorization:'Bearer '+token}:{}),...headers},body:data?JSON.stringify(data):undefined});
    return {...await r.json(),status:r.status,cookie:r.headers.get('set-cookie')?.split(';')[0]};
  }
  return {file,req,origin:()=>new URL(room.localUrl).origin,restart:async()=>{await room.close();await boot();}};
}
test('legacy checkpoints keep the fixed owner; successor checkpoints require exactly one owner',()=>{
  const modes=['host','human','ai.easy','closed','closed'],swap=['human','host','ai.easy','closed','closed'];
  assert.equal(validateCheckpoint(checkpoint(modes,1)),true);assert.equal(validateCheckpoint(checkpoint(swap)),true);
  assert.throws(()=>validateCheckpoint(checkpoint(swap,1)));
  for(const bad of [['human',...modes.slice(1)],['host',...swap.slice(1)]])assert.throws(()=>validateCheckpoint(checkpoint(bad)));
});
test('former guest hosts a restored ordinary game, while the original host takes only the original turn',async t=>{
  const p=checkpoint(['human','host','ai.hard','closed','closed']);
  const s=game.initial(['witches','engineers','desert']);p.game=game.encode(game.dispatch(s,{type:'build',id:'C4'},'witches'));
  const {file,req,origin,restart}=await setup(t,p);
  assert.equal((await req('info')).hostSeat,'engineers');
  assert.equal((await req('resume-seat',{seat:'witches',code:'invalid'})).status,409);
  const h=await req('host',{});assert.equal(h.status,200);assert.equal(h.seat,'engineers');assert.equal(h.playingAs,'engineers');
  assert.deepEqual(h.state,game.decode(p.game));assert.deepEqual(Object.keys(h.resumeCodes),['witches']);
  assert.deepEqual((await req('info')).resumeSeats,['witches']);
  const g=await req('resume-seat',{seat:'witches',code:h.resumeCodes.witches});assert.equal(g.status,200);
  assert.equal(g.playingAs,'witches');assert.equal(g.hostSeat,'engineers');
  for(const k of ['resumeCodes','code','joinUrls'])assert.ok(!Object.hasOwn(g,k));
  for(const [actor,cookie] of [[h,h.cookie],[g,g.cookie]]){
    const recovered=await req('recover',{},null,{origin:origin(),cookie});assert.equal(recovered.token,actor.token);assert.equal(recovered.seat,actor.seat);
  }
  const move={revision:g.revision,cmd:{type:'leech',accept:false}};
  for(const route of ['config','rematch','start','start-solo','bot-faction','release']){
    const fields=route==='release'?{revision:g.revision,seat:'engineers'}:{revision:g.revision};
    assert.equal((await req(route,fields,g.token)).status,403,route);
  }
  assert.equal((await req('action',move,g.token)).status,403);
  const next=await req('action',move,h.token);assert.equal(next.status,200);assert.deepEqual(next.state.actions.slice(0,h.state.actions.length),h.state.actions);
  const disk=readCheckpoint(file).payload;assert.equal(disk.format,2);assert.deepEqual(disk.seats,p.seats);
  await restart();assert.equal((await req('state',null,h.token)).status,401);
  const after=await req('host',{});assert.equal(after.seat,'engineers');assert.deepEqual(after.state,next.state);assert.ok(after.resumeCodes.witches);
});
test('a non-first host starts and rematches the third-seat Automa variant without becoming first player',async t=>{
  const p=checkpoint(['human','closed','ai.hard','host','closed']),{req}=await setup(t,p),h=await req('host',{});
  assert.equal(h.seat,'wasteland');
  const g=await req('resume-seat',{seat:'witches',code:h.resumeCodes.witches});assert.equal(g.status,200);
  const settings={mode:'fire-ice-merchants',map:'original',final:'none',human:'ice-maidens',humanTerrain:'forest',secondHuman:'engineers',secondTerrain:'mountains',terrain:'lakes',seed:29816,level:'automachtig'};
  const draft=await req('start',{revision:g.revision,seed:2,scenario:'fire-ice-merchants',draft:true},h.token);
  assert.equal(draft.status,200);assert.equal(draft.draft.active,'witches');
  assert.equal((await req('cancel-draft',{revision:draft.revision},g.token)).status,403);
  const cancelled=await req('cancel-draft',{revision:draft.revision},h.token);assert.equal(cancelled.status,200);
  const c={revision:cancelled.revision,firstSeat:'witches',settings};
  let current=await req('start-solo',c,h.token);assert.equal(current.status,200,current.error);
  assert.deepEqual(current.state.order,['ice-maidens','engineers','lakes']);
  assert.deepEqual(current.seats.map(s=>s.id),['witches','wasteland','engineers']);
  assert.deepEqual(current.seats.map(s=>s.mode),['human','host','automa']);
  assert.equal(current.playingAs,'engineers');assert.equal(current.lineup.witches,'ice-maidens');
  for(let n=0;current.state.phase!=='done';n++){
    assert.ok(n<500);const who=game.actor(current.state),token=who==='ice-maidens'?g.token:h.token;
    current=await req('action',{revision:current.revision,cmd:game.computer(current.state,'standard')},token);
    assert.equal(current.status,200,current.error);
  }
  assert.equal((await req('rematch',{revision:current.revision},g.token)).status,403);
  const lobby=await req('rematch',{revision:current.revision},h.token);assert.deepEqual(lobby.seats,p.seats);
  const rel=await req('release',{revision:lobby.revision,seat:'witches'},h.token);assert.equal(rel.status,200);assert.equal(rel.seats[0].mode,'open');
  assert.equal((await req('state',null,g.token)).status,401);
  assert.equal((await req('join',{code:h.code,seat:'witches'})).status,200);assert.equal((await req('info')).hostSeat,'wasteland');
});
