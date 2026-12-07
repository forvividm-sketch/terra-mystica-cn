'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),{startRoom}=require('./host.cjs');
const game=require('../slices/frontier-v2/model.js');
const base={mode:'base',map:'original',final:'none',human:'witches',secondHuman:'engineers',
  humanTerrain:'forest',secondTerrain:'mountains',terrain:'lakes',seed:3120,level:'automa'};
async function lobby(t,model=game){
  const room=await startRoom({model,bind:'127.0.0.1',port:0});t.after(()=>room.close());
  async function req(api,data,token){
    const response=await fetch(new URL('api/'+api,room.localUrl),{
      method:data===undefined?'GET':'POST',headers:{'content-type':'application/json',...(token?{authorization:'Bearer '+token}:{})},
      body:data===undefined?undefined:JSON.stringify(data)
    });
    return {...await response.json(),status:response.status};
  }
  const host=await req('host',{});
  return {req,host,join:seat=>req('join',{code:host.code,seat}),settings:(revision,firstSeat=host.seat,settings=base)=>({revision,firstSeat,settings})};
}
test('Automa variant is negotiated separately from ordinary computer modes',async t=>{
  const {req,host,join,settings}=await lobby(t,{...game,initialSoloTable:undefined});
  const guest=await join('engineers');
  assert.equal(host.canSoloPlus,false);assert.equal((await req('info')).canSoloPlus,false);
  assert.equal((await req('start-solo',settings(guest.revision),host.token)).status,404);
});
test('incomplete v23 card pools do not advertise v24 rooms or expose solo via ordinary start',async t=>{
  const {req,host,join}=await lobby(t,{...game,soloRoundPlan:()=>({complete:false}),scenarios:[...game.scenarios,'solo-box']});
  assert.equal(host.canSoloPlus,false);assert.ok(!host.scenarios.includes('solo-box'));
  const guest=await join('engineers');
  assert.equal((await req('start',{revision:guest.revision,scenario:'solo-box'},host.token)).status,400);
});
test('only the host can start the variant with exactly one guest, a current revision and an official setup',async t=>{
  const {req,host,join,settings}=await lobby(t);
  assert.equal(host.canSoloPlus,true);assert.equal((await req('info')).canSoloPlus,true);
  assert.equal((await req('start-solo',settings(host.revision),host.token)).status,409);
  const guest=await join('engineers'),cmd=settings(guest.revision);
  assert.equal((await req('start-solo',cmd)).status,401);
  assert.equal((await req('start-solo',cmd,guest.token)).status,403);
  assert.equal((await req('start-solo',settings(host.revision),host.token)).status,409);
  for(const firstSeat of ['desert','other'])assert.equal((await req('start-solo',{...cmd,firstSeat},host.token)).status,400);
  for(const change of [{secondHuman:null},{secondTerrain:'plains'},{humanTerrain:null},{mode:'intro'},
    {seed:-2},{seed:'3'},{level:'hard'},{map:'unknown'},{final:'trade-markers'},{terrain:'forest'},
    {version:23},{opponent:'simpletons'},{draw:'all'},{faces:{}},{actions:[]}]){
    const response=await req('start-solo',{...cmd,settings:{...base,...change}},host.token);
    assert.equal(response.status,400,JSON.stringify(change));
  }
  const {level,...partial}=base;
  assert.equal((await req('start-solo',{...cmd,settings:partial},host.token)).status,400);
  const same=await req('state',undefined,host.token);assert.equal(same.state,null);assert.equal(same.revision,guest.revision);
  const opened=await req('config',{revision:same.revision,seat:'desert',mode:'open'},host.token);
  assert.equal(opened.status,200);const third=await join('desert');
  assert.equal((await req('start-solo',settings(third.revision),host.token)).status,409);
  assert.equal((await req('state',undefined,third.token)).started,false);
});
test('ordinary faction selection cannot be displaced by an Automa start',async t=>{
  const {req,host,join,settings}=await lobby(t);const guest=await join('engineers');
  const draft=await req('start',{revision:guest.revision,scenario:'classic-base-draw',seed:31,draft:true},host.token);
  assert.equal(draft.status,200);assert.ok(draft.draft);
  assert.equal((await req('start-solo',settings(draft.revision),host.token)).status,409);
  assert.deepEqual((await req('state',undefined,guest.token)).draft,draft.draft);
});
for(const [i,level] of game.soloLevels.entries())test('two authenticated humans and a host-run card deck finish six rounds: '+level,async t=>{
  const {req,host,join,settings}=await lobby(t,{...game,computer(){throw Error('A regular computer cannot control an Automa room.');}});
  const cfg=await req('config',{revision:host.revision,seat:'lakes',mode:'open'},host.token);
  assert.equal(cfg.status,200);
  const guest=await join('lakes'),initialSeats=guest.seats,swapped=!(i%2);
  const first=swapped?guest:host,second=swapped?host:guest;
  const mode=['base','fire-ice','merchants','fire-ice-merchants','fire-ice-merchants'][i];
  const setup={...base,mode,level,seed:4000+i,...(mode.includes('fire-ice')?
    {human:'ice-maidens',humanTerrain:'desert',final:'distance'}:{}),...(mode.includes('merchants')?{map:'fjords'}:{})};
  let p=await req('start-solo',settings(guest.revision,first.seat,setup),host.token);
  assert.equal(p.status,200);assert.equal(p.state.solo.version,24);
  const a=p.seats.find(r=>r.mode==='automa');assert.ok(a);assert.equal(p.seats.length,3);
  assert.deepEqual(p.seats.map(r=>r.mode),['host','human','automa']);
  assert.deepEqual(p.lineup,{[first.seat]:setup.human,[second.seat]:setup.secondHuman,[a.id]:p.state.solo.bot});
  assert.equal(p.playingAs,p.lineup[host.seat]);assert.equal(p.state.order[2],p.lineup[a.id]);
  assert.equal(p.state.solo.opponent,'simpletons');assert.equal(p.state.solo.level,level);
  const info=await req('info');assert.deepEqual(info.seats,p.seats);assert.deepEqual(info.openSeats,[]);
  const peer=await req('state',undefined,guest.token);assert.equal(peer.playingAs,p.lineup[guest.seat]);
  assert.equal(peer.code,undefined);assert.deepEqual(peer.state,p.state);
  assert.equal((await req('start-solo',settings(p.revision),host.token)).status,409);
  const owners={[setup.human]:first,[setup.secondHuman]:second};
  const active=owners[game.actor(p.state)],other=active===first?second:first;
  const action={revision:p.revision,cmd:game.computer(p.state,'easy')};
  assert.equal((await req('action',action,other.token)).status,403);
  assert.equal((await req('action',{...action,cmd:{type:'solo-turn'}},active.token)).status,400);
  let local=game.initialSoloTable({...setup,opponent:'simpletons'}),cards=0;
  assert.deepEqual(p.state,local);
  for(let n=0;p.state.phase!=='done';n++){
    assert.ok(n<500);const who=game.actor(local),cmd=game.computer(local,'standard');
    const rev=p.revision;
    local=game.dispatch(local,cmd,who);
    while(game.actor(local)===local.solo.bot){
      local=game.dispatch(local,{type:'solo-turn'},local.solo.bot);cards++;
    }
    p=await req('action',{revision:rev,cmd},owners[who].token);
    assert.equal(p.status,200,p.error);assert.deepEqual(p.state,local);
    if(n===0)assert.equal((await req('action',{revision:rev,cmd},owners[who].token)).status,409);
  }
  assert.ok(cards>=12);assert.equal(local.round,6);
  assert.deepEqual(game.decode(game.encode(local)),local);
  assert.equal((await req('rematch',{revision:p.revision},guest.token)).status,403);
  const rematch=await req('rematch',{revision:p.revision},host.token);
  assert.equal(rematch.status,200);assert.deepEqual(rematch.seats,initialSeats);assert.equal(rematch.lineup,null);
  assert.equal((await req('state',undefined,guest.token)).seat,guest.seat);
});
