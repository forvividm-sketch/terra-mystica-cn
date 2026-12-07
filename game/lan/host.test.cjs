'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const {resolve} = require('node:path');
const {existsSync} = require('node:fs');
const {startRoom} = require('./host.cjs');

const gameRoot = [resolve(__dirname, '..'), resolve(__dirname, '../../../game')].find(p=>existsSync(resolve(p,'assets/classic-v1.0.1/manifest.json')));
const ids = ['witches','engineers','desert','wasteland','lakes'];
const model = {
  seats:ids, initial(order){return {order, actions:[], n:0};},
  actor(s){return s.n < 10 ? s.order[s.n % s.order.length] : null;},
  computer(s,difficulty){return {value:difficulty};},
  dispatch(s,cmd,seat) {
    if (!['human','standard','easy'].includes(cmd.value)) throw Error('行动无效。');
    return {...s,n:s.n+1,actions:[...s.actions,[seat,cmd.value]]};
  }
};
async function fixture(t,override={}) {
  const room = await startRoom({port:0,bind:'127.0.0.1',gameRoot,model,...override});
  t.after(()=>room.close());
  const req = async (ep,body,token,headers={})=>{
    const h = {'content-type':'application/json',...headers};
    if (token) h.authorization = 'Bearer ' + token;
    const r = await fetch(new URL('api/'+ep,room.localUrl),{method:body===undefined?'GET':'POST',headers:h,body:body===undefined?undefined:JSON.stringify(body)});
    return {status:r.status,setCookie:r.headers.get('set-cookie'),...await r.json()};
  };
  return {room,req};
}
test('room manager, two guests, mixed AI and authoritative actions use separate seats',async t=>{
  const {req}=await fixture(t);
  const info=await req('info');
  assert.equal(info.canHost,true);
  assert.equal(info.state,undefined);
  assert.equal(info.code,undefined);
  assert.deepEqual(info.seats.map(s=>s.mode),['host','open','ai.standard','closed','closed']);
  let host=await req('host',{});
  assert.equal(host.status,200);
  const token=host.token;
  assert.ok(token && host.code && host.seat==='witches' && !host.state);
  assert.equal((await req('host',{})).status,409);
  assert.equal((await req('state')).status,401);
  assert.equal((await req('join',{code:'00000000'})).status,403);
  assert.equal((await req('start',{revision:host.revision},token)).status,409);
  host=await req('config',{revision:host.revision,seat:'wasteland',mode:'open'},token);
  assert.equal(host.status,200);
  const {code}=host;
  const a=await req('join',{code,seat:'wasteland'});
  const b=await req('join',{code});
  assert.equal(a.seat,'wasteland');
  assert.equal(b.seat,'engineers');
  assert.notEqual(a.token,b.token);
  assert.ok(a.code===undefined && b.code===undefined && a.joinUrls===undefined);
  assert.equal((await req('join',{code})).status,409);
  assert.equal((await req('config',{revision:b.revision,seat:'engineers',mode:'closed'},token)).status,409);
  assert.equal((await req('start',{revision:b.revision},a.token)).status,403);
  const s=await req('start',{revision:b.revision},token);
  assert.deepEqual(s.state.order,['witches','engineers','desert','wasteland']);
  assert.equal((await req('join',{code})).status,409);
  assert.equal((await req('action',{revision:s.revision,cmd:{value:'human'}},b.token)).status,403);
  assert.equal((await req('action',{revision:s.revision,cmd:{value:'illegal'}},token)).status,400);
  assert.equal((await req('action',{revision:s.revision,seat:'witches',cmd:{value:'human'}},a.token)).status,400);
  const first=await req('action',{revision:s.revision,cmd:{value:'human'}},token);
  assert.equal(first.status,200);
  assert.equal((await req('action',{revision:s.revision,cmd:{value:'human'}},token)).status,409);
  const second=await req('action',{revision:first.revision,cmd:{value:'human'}},b.token);
  assert.deepEqual(second.state.actions,[['witches','human'],['engineers','human'],['desert','standard']]);
  assert.deepEqual((await req('state',undefined,a.token)).state,second.state);
  assert.equal((await req('state',undefined,b.token)).seat,'engineers');
});
test('trusted local static routes are isolated from the application server and room state',async t=>{
  const {req,room}=await fixture(t);
  assert.equal((await fetch(room.localUrl,{redirect:'manual'})).status,302);
  const resource=await fetch(new URL('/src/art.js',room.localUrl));
  assert.equal(resource.status,200);
  assert.match(resource.headers.get('content-type'),/javascript/);
  const rules=await fetch(new URL('/slices/frontier-v2/favors.js',room.localUrl));
  assert.equal(rules.status,200);
  assert.match(rules.headers.get('content-type'),/javascript/);
  assert.equal((await fetch(new URL('/slices/frontier-v2/favors.test.cjs',room.localUrl))).status,404);
  assert.equal((await fetch(new URL('/slices/frontier-v2/towns.js',room.localUrl))).status,200);
  for(const module of ['classic-map','classic-bonus','classic-setup','classic-draw','classic-cleanup']) {
    assert.equal((await fetch(new URL('/slices/frontier-v2/'+module+'.js',room.localUrl))).status,200);
  }
  assert.equal((await fetch(new URL('/slices/frontier-v2/towns.test.cjs',room.localUrl))).status,404);
  assert.equal((await fetch(new URL('/lan/host.cjs',room.localUrl))).status,404);
  assert.equal((await fetch(new URL('/README.md',room.localUrl))).status,404);
  assert.equal((await req('state?token=wrong')).status,400);
  assert.equal((await req('host',{},null,{origin:'https://unrelated.invalid'})).status,403);
  assert.equal((await req('host',{},null,{'content-type':'text/plain'})).status,415);
  assert.equal((await req('host',{big:'x'.repeat(5000)})).status,413);
  const foreignHost=await new Promise((resolve,reject)=>{
    http.get(new URL('/api/info',room.localUrl),{headers:{Host:'fake.invalid'}},res=>{
      res.resume();resolve(res.statusCode);
    }).on('error',reject);
  });
  assert.equal(foreignHost,403);
  const meta=await req('info');
  assert.equal(meta.hostClaimed,false);
  assert.equal(meta.canHost,true);
});

test('pregame leave or manager release returns a seat, revokes the old token and preserves other seats',async t=>{
  const {req}=await fixture(t);
  const host=await req('host',{}), own=host.token, code=host.code;
  const a=await req('join',{code});
  assert.equal((await req('leave',{revision:a.revision},own)).status,403);
  assert.equal((await req('release',{revision:a.revision,seat:'witches'},own)).status,409);
  assert.equal((await req('release',{revision:a.revision,seat:'engineers'},a.token)).status,403);
  assert.equal((await req('leave',{revision:a.revision-1},a.token)).status,409);
  const out=await req('leave',{revision:a.revision},a.token);
  assert.equal(out.status,200);
  assert.equal(out.left,true);
  assert.equal((await req('state',undefined,a.token)).status,401);
  const b=await req('join',{code,seat:'engineers'});
  assert.notEqual(b.token,a.token);
  const open=await req('config',{revision:b.revision,seat:'wasteland',mode:'open'},own);
  const c=await req('join',{code,seat:'wasteland'});
  assert.equal((await req('release',{revision:open.revision,seat:'engineers'},own)).status,409);
  const released=await req('release',{revision:c.revision,seat:'engineers'},own);
  assert.equal(released.status,200);
  assert.equal(released.seats.find(x=>x.id==='engineers').mode,'open');
  assert.equal((await req('state',undefined,b.token)).status,401);
  assert.equal((await req('state',undefined,c.token)).status,200);
  const next=await req('join',{code});
  const started=await req('start',{revision:next.revision},own);
  assert.equal(started.status,200);
  assert.equal((await req('release',{revision:started.revision,seat:'engineers'},own)).status,409);
  assert.equal((await req('leave',{revision:started.revision},next.token)).status,409);
  assert.equal((await req('state',undefined,next.token)).status,200);
});
test('only configured private IPv4 or loopback can be bound; repeated guesses throttled',async t=>{
  for (const bind of ['0.0.0.0','8.8.8.8','::','example.test']) {
    await assert.rejects(startRoom({port:0,bind,gameRoot,model}));
  }
  const {req}=await fixture(t);
  await req('host',{});
  let last;
  for(let i=0;i<14;i++) last=await req('join',{code:'no'});
  assert.equal(last.status,429);
});

test('explicit same-browser recovery is room-scoped, seat-specific and time-limited',async t=>{
  const {req,room}=await fixture(t), origin=new URL(room.localUrl).origin;
  const host=await req('host',{});
  const a=await req('join',{code:host.code});
  for(const claim of [host,a]) {
    assert.ok(claim.setCookie && /; HttpOnly/i.test(claim.setCookie) && /; SameSite=Strict/i.test(claim.setCookie));
    assert.ok(/; Path=\/api(?:;|$)/i.test(claim.setCookie) && /; Max-Age=28800(?:;|$)/i.test(claim.setCookie));
    assert.ok(!claim.setCookie.includes(claim.token),'Recovery must be independent of the bearer token.');
  }
  const cookie=s=>s.setCookie.split(';',1)[0];
  const owner={cookie:cookie(host),origin}, guest={cookie:cookie(a),origin};
  assert.equal((await req('info')).recoverSeat,undefined);
  const privateInfo=await req('info',undefined,null,owner);
  assert.equal(privateInfo.recoverSeat,'witches');
  assert.ok(!privateInfo.token && !privateInfo.code);
  assert.equal((await req('info',undefined,null,guest)).recoverSeat,'engineers');
  assert.equal((await req('recover',{},null,{origin})).status,401);
  assert.equal((await req('recover',{},null,{cookie:guest.cookie})).status,403);
  assert.equal((await req('recover',{},null,{...guest,origin:'https://foreign.invalid'})).status,403);
  const started=await req('start',{revision:a.revision},host.token);
  for(const [headers,original] of [[owner,host],[guest,a]]) {
    const recovered=await req('recover',{},null,headers);
    assert.equal(recovered.seat,original.seat);
    assert.equal(recovered.revision,started.revision);
    assert.ok(recovered.token===original.token);
    assert.deepEqual(recovered.state,started.state);
  }
  const other=await fixture(t);
  assert.equal((await other.req('info',undefined,null,{cookie:guest.cookie})).recoverSeat,undefined);
  const time=Date.now(); const clock=t.mock.method(Date,'now',()=>time+28800001);
  assert.equal((await req('recover',{},null,owner)).status,401);
  clock.mock.restore();
  const port=room.port;
  await room.close();
  const again=await fixture(t,{port});
  assert.equal((await again.req('recover',{},null,owner)).status,401);
});

test('leaving or being released invalidates recovery even after the same seat has rejoined',async t=>{
  const {req,room}=await fixture(t), origin=new URL(room.localUrl).origin;
  const host=await req('host',{});
  let a=await req('join',{code:host.code});
  const old={cookie:a.setCookie.split(';',1)[0],origin};
  const left=await req('leave',{revision:a.revision},a.token,old);
  assert.ok(left.setCookie && /Max-Age=0/i.test(left.setCookie));
  a=await req('join',{code:host.code});
  assert.equal((await req('recover',{},null,old)).status,401);
  const current={cookie:a.setCookie.split(';',1)[0],origin};
  const released=await req('release',{revision:a.revision,seat:a.seat},host.token);
  assert.equal(released.status,200);
  assert.equal((await req('recover',{},null,current)).status,401);
});

for(const [action,field,expected] of [['shipping','shipping',1],['dig-rate','digRate',2]])
test('the room applies '+action+' exactly once and only for its acting seat',async t=>{
  const real=require(resolve(gameRoot,'slices/frontier-v2/model.js'));
  const {req}=await fixture(t,{model:real});
  const host=await req('host',{});
  await req('config',{revision:host.revision,seat:'desert',mode:'closed'},host.token);
  const guest=await req('join',{code:host.code,seat:'engineers'});
  let room=await req('start',{revision:guest.revision},host.token);
  const play=(cmd,token,revision=room.revision)=>req('action',{revision,cmd},token);
  assert.equal((await play({type:action},host.token)).status,400);
  room=await play({type:'power',id:'priest'},host.token);
  assert.equal(room.status,200);
  room=await play({type:'pass'},guest.token);
  assert.equal(room.status,200);
  const revision=room.revision;
  assert.equal((await play({type:action},guest.token)).status,403);
  room=await play({type:action},host.token);
  assert.equal(room.status,200);
  assert.equal((await play({type:action},host.token,revision)).status,409);
  const view=await req('state',undefined,guest.token);
  assert.deepEqual(view.state,room.state);
  assert.equal(view.state.players.witches[field],expected);
  assert.deepEqual(real.decode(real.encode(view.state)),view.state);
});

test('the room allows one free Witches flight per round and never reuses a stale request',async t=>{
  const real=require(resolve(gameRoot,'slices/frontier-v2/model.js')), {req}=await fixture(t,{model:real});
  const host=await req('host',{}), w=host.token;
  await req('config',{revision:host.revision,seat:'desert',mode:'closed'},w);
  const guest=await req('join',{code:host.code,seat:'engineers'}), e=guest.token;
  let frame=await req('start',{revision:guest.revision},w);
  const post=(token,cmd,rev=frame.revision)=>req('action',{revision:rev,cmd},token);
  async function play(token,cmd){frame=await post(token,cmd);assert.equal(frame.status,200);}
  const fly={type:'witch-flight',id:'A5'}, pass={type:'pass'};
  assert.equal((await post(w,fly)).status,400);
  await play(w,{type:'upgrade',id:'B2'});await play(e,pass);
  await play(w,{type:'stronghold',id:'B2'});
  const before=frame, p=before.state.players.witches;
  assert.equal((await post(e,fly)).status,403);
  await play(w,{...fly,after:true});
  const next=frame.state.players.witches;
  assert.deepEqual([next.coins,next.workers,next.flightUsed],[p.coins,p.workers,true]);
  assert.equal(frame.state.phase,'after');await play(w,{type:'finish'});
  assert.equal((await post(w,fly,before.revision)).status,409);
  assert.equal((await post(w,{type:'witch-flight',id:'B3'})).status,400);
  await play(w,pass);await play(e,pass);
  assert.equal(frame.state.round,2);assert.equal(frame.state.players.witches.flightUsed,false);
  const vp=frame.state.players.witches.vp;
  await play(w,{type:'witch-flight',id:'B3'});
  assert.equal(frame.state.players.witches.vp,vp+2);
  assert.deepEqual((await req('state',undefined,e)).state,frame.state);
  assert.deepEqual(real.decode(real.encode(frame.state)),frame.state);
});

test('host selects six rounds, mixed seats resolve the last pass and see the same final ledger',async t=>{
  const g=require(resolve(gameRoot,'slices/frontier-v2/model.js')), {req}=await fixture(t,{model:g});
  const scenario='frontier-six-rounds', h=await req('host',{}), guest=await req('join',{code:h.code,seat:'engineers'});
  const mode={revision:guest.revision,scenario};
  assert.equal((await req('start',mode,guest.token)).status,403);
  assert.equal((await req('start',{...mode,scenario:'unknown'},h.token)).status,400);
  let f=await req('start',mode,h.token);
  assert.equal(f.status,200);assert.equal(f.state.scenario,scenario);
  for(let i=0;f.state.phase!=='done';i++){
    assert.ok(i<300);
    const id=g.actor(f.state),token=id==='witches'?h.token:guest.token;
    const cmd=f.state.phase==='action'?{type:'pass'}:g.computer(f.state,'easy');
    f=await req('action',{revision:f.revision,cmd},token);
    assert.equal(f.status,200);
  }
  assert.equal(f.state.round,6);assert.equal(f.state.order.length,3);
  assert.deepEqual((await req('state',undefined,guest.token)).state,f.state);
  assert.deepEqual(g.decode(g.encode(f.state)),f.state);
});

test('classic room authorizes free placements and reverse scroll choices with a live AI seat',async t=>{
  const g=require(resolve(gameRoot,'slices/frontier-v2/model.js')), {req}=await fixture(t,{model:g});
  const h=await req('host',{}), e=await req('join',{code:h.code,seat:'engineers'}), scenario='classic-base-five';
  const tokens={witches:h.token,engineers:e.token};
  let f=await req('start',{revision:e.revision,scenario},h.token);
  assert.equal(f.status,200);assert.equal(f.state.board.length,113);
  const move=(token,cmd,revision=f.revision)=>req('action',{revision,cmd},token);
  const first=g.options(f.state)[0].cmd,initialRev=f.revision;
  assert.equal((await move(e.token,first)).status,403);
  assert.equal((await move(h.token,{type:'pass'})).status,400);
  f=await move(h.token,first);assert.equal(f.status,200);
  assert.equal((await move(h.token,first,initialRev)).status,409);
  let steps=0;
  while(f.state.phase.startsWith('setup-')){
    assert.ok(steps++<12);const id=g.actor(f.state), cmd=g.options(f.state)[0].cmd;
    f=await move(tokens[id],cmd);assert.equal(f.status,200);
  }
  assert.equal(f.state.phase,'action');assert.equal(f.state.round,1);
  assert.equal(f.state.board.filter(h=>h.owner==='desert').length,3);
  assert.equal(Object.values(f.state.bonus.held).filter(Boolean).length,3);
  assert.deepEqual((await req('state',undefined,e.token)).state,f.state);
  assert.deepEqual(g.decode(g.encode(f.state)),f.state);
});

test('host opening preview equals the seeded deal shared by all room seats; malformed deals never start',async t=>{
  const g=require(resolve(gameRoot,'slices/frontier-v2/model.js')), d=require(resolve(gameRoot,'slices/frontier-v2/classic-draw.js'));
  const {req}=await fixture(t,{model:g}),h=await req('host',{}),e=await req('join',{code:h.code,seat:'engineers'});
  const body={revision:e.revision,scenario:'classic-base-draw',seed:0};
  for(const seed of [-5,2**32,'4',null])assert.equal((await req('start',{...body,seed},h.token)).status,400);
  assert.equal((await req('start',{...body,scenario:'frontier-two-rounds'},h.token)).status,400);
  assert.equal((await req('start',body,e.token)).status,403);
  const frame=await req('start',body,h.token);assert.equal(frame.status,200);
  assert.equal(frame.state.seed,0);const deal=d.draw(frame.state.order,0);
  assert.deepEqual(frame.state.roundTiles,deal.roundTiles);assert.deepEqual(frame.state.bonus.pool,deal.bonusPool);
  assert.deepEqual((await req('state',undefined,e.token)).state,frame.state);
});

test('drafted room keeps controller seats distinct from chosen factions across reconnect, AI picks and game actions',async t=>{
  const g=require(resolve(gameRoot,'slices/frontier-v2/model.js')), {req}=await fixture(t,{model:g});
  const h=await req('host',{}), e=await req('join',{seat:'engineers',code:h.code});
  const start={revision:e.revision,scenario:'classic-base-draw',seed:3,draft:true};
  assert.ok(h.canDraft);let f=await req('start',start,h.token);
  assert.equal(f.status,200);assert.equal(f.started,false);assert.equal(f.draft.deal.roundTiles.length,6);
  assert.equal((await req('cancel-draft',{revision:f.revision},e.token)).status,403);
  f=await req('cancel-draft',{revision:f.revision},h.token);assert.equal(f.status,200);assert.equal(f.draft,null);
  assert.ok(f.seats.some(s=>s.mode==='human'));f=await req('start',{...start,revision:f.revision},h.token);
  const pick=(token,faction,revision=f.revision)=>req('pick-faction',{faction,revision},token);
  assert.equal((await pick(e.token,'cultists')).status,403);
  assert.equal((await req('config',{revision:f.revision,seat:'desert',mode:'closed'},h.token)).status,409);
  assert.equal((await req('leave',{revision:f.revision},e.token)).status,409);
  const old=f.revision;f=await pick(h.token,'auren');assert.equal(f.status,200);
  assert.equal(f.draft.active,'engineers');assert.ok(!f.draft.available.includes('witches'));
  assert.deepEqual((await req('state',undefined,e.token)).draft,f.draft);
  assert.equal((await pick(e.token,'witches')).status,400);
  assert.equal((await pick(e.token,'cultists',old)).status,409);
  f=await pick(e.token,'cultists');assert.equal(f.status,200);
  assert.equal(f.draft,null);assert.equal(f.playingAs,'cultists');assert.equal(f.seat,'engineers');
  assert.equal(f.state.order.length,3);assert.equal(f.state.order[0],'auren');
  assert.equal(f.state.order[1],'cultists');assert.equal(f.state.seed,3);
  assert.equal(f.lineup.desert,f.state.order[2]);assert.ok(!['auren','witches','cultists'].includes(f.lineup.desert));
  assert.equal((await req('state',undefined,h.token)).playingAs,'auren');
  const cmd=g.options(f.state)[0].cmd;
  assert.equal((await req('action',{cmd,revision:f.revision},e.token)).status,403);
  f=await req('action',{cmd,revision:f.revision},h.token);assert.equal(f.status,200);
  assert.equal(f.state.board.find(x=>x.id===cmd.id).owner,'auren');
  while(f.state.setup){
    const id=g.actor(f.state);assert.ok(id==='auren'||id==='cultists');
    f=await req('action',{revision:f.revision,cmd:g.options(f.state)[0].cmd},id==='auren'?h.token:e.token);
    assert.equal(f.status,200);
  }
  assert.deepEqual(g.decode(g.encode(f.state)),f.state);
});

test('host AI preference respects draft order and falls back if the matching color was claimed',async t=>{
  const g=require(resolve(gameRoot,'slices/frontier-v2/model.js'));
  for(const [guestFaction,blocked] of [['cultists',false],['engineers',true]]){
    const {req}=await fixture(t,{model:g}), h=await req('host',{}),e=await req('join',{code:h.code,seat:'engineers'});
    assert.ok(h.canPrefer);
    const pref={revision:e.revision,seat:'desert',faction:'dwarves'};
    assert.equal((await req('bot-faction',pref,e.token)).status,403);
    assert.equal((await req('bot-faction',{...pref,seat:'engineers'},h.token)).status,400);
    assert.equal((await req('bot-faction',{...pref,faction:'missing'},h.token)).status,400);
    let f=await req('bot-faction',pref,h.token);assert.equal(f.status,200);
    assert.equal(f.seats.find(s=>s.id==='desert').preferredFaction,'dwarves');
    f=await req('start',{revision:f.revision,scenario:'classic-base-draw',seed:0,draft:true},h.token);
    f=await req('pick-faction',{revision:f.revision,faction:'auren'},h.token);
    assert.equal((await req('bot-faction',{...pref,revision:f.revision},h.token)).status,409);
    f=await req('pick-faction',{revision:f.revision,faction:guestFaction},e.token);
    assert.equal(f.status,200);assert.equal(f.lineup.desert==='dwarves',!blocked);
    assert.equal(new Set(f.state.order.map(id=>g.factions[id].terrain)).size,3);
  }
});

test('choosing a first seat rotates clockwise order for the draft and the game while host authority stays put',async t=>{
  const g=require(resolve(gameRoot,'slices/frontier-v2/model.js')), {req}=await fixture(t,{model:g});
  const h=await req('host',{}),e=await req('join',{code:h.code,seat:'engineers'});
  const start={revision:e.revision,scenario:'classic-base-draw',seed:7,firstSeat:'desert',draft:true};
  assert.ok(h.canChooseStarter);
  assert.equal((await req('start',{...start,firstSeat:'lakes'},h.token)).status,400);
  assert.equal((await req('start',start,e.token)).status,403);
  let f=await req('start',start,h.token);assert.equal(f.status,200);assert.equal(f.draft.active,'witches');
  assert.deepEqual(f.draft.order,['desert','witches','engineers']);assert.equal(f.draft.picks.desert,'desert');
  f=await req('pick-faction',{revision:f.revision,faction:'mermaids'},h.token);
  f=await req('pick-faction',{revision:f.revision,faction:'giants'},e.token);
  assert.deepEqual(f.state.order,['desert','mermaids','giants']);assert.equal(f.state.starter,'desert');
  assert.equal(f.state.active,'mermaids');assert.equal(f.state.actions[0].type,'setup-dwelling');
  const s=await req('state',undefined,h.token);assert.equal(s.seat,'witches');assert.equal(s.playingAs,'mermaids');assert.ok(s.code);
});

test('room shares a printing-specific draft before faction choice and preserves the same pool on the board',async t=>{
  const g=require(resolve(gameRoot,'slices/frontier-v2/model.js')), {req}=await fixture(t,{model:g});
  const h=await req('host',{}),e=await req('join',{code:h.code,seat:'engineers'}),base={revision:e.revision,scenario:'classic-base-draw',seed:3};
  assert.deepEqual(h.editions,['early','v3']);
  assert.equal((await req('start',{...base,edition:'expansion'},h.token)).status,400);
  assert.equal((await req('start',{...base,edition:'v3',scenario:'frontier-six-rounds'},h.token)).status,400);
  let f=await req('start',{...base,edition:'early',draft:true},h.token);assert.equal(f.status,200);
  assert.equal(f.draft.edition,'early');const cards=f.draft.deal;
  assert.ok(!cards.roundTiles.includes('round-temple'));assert.ok(!cards.bonusPool.includes('bonus-voyage'));
  f=await req('pick-faction',{revision:f.revision,faction:'mermaids'},h.token);
  f=await req('pick-faction',{revision:f.revision,faction:'darklings'},e.token);
  assert.equal(f.state.edition,'early');assert.deepEqual(f.state.roundTiles,cards.roundTiles);assert.deepEqual(f.state.bonus.pool,cards.bonusPool);
  assert.deepEqual((await req('state',undefined,h.token)).state,f.state);assert.equal(JSON.parse(g.encode(f.state)).version,19);
});

test('adjacent sanctuaries: only the responder can charge power, and only the builder takes the favor',async t=>{
  const real=require(resolve(gameRoot,'slices/frontier-v2/model.js')), {req}=await fixture(t,{model:real});
  const host=await req('host',{}), w=host.token;
  await req('config',{revision:host.revision,seat:'desert',mode:'closed'},w);
  const guest=await req('join',{code:host.code,seat:'engineers'}), e=guest.token;
  let frame=await req('start',{revision:guest.revision},w);
  const action=(token,cmd,rev=frame.revision)=>req('action',{revision:rev,cmd},token);
  async function move(token,cmd){frame=await action(token,cmd);assert.equal(frame.status,200);}
  const witchBuild={type:'sanctuary',id:'C3',after:true}, engineerBuild={type:'sanctuary',id:'D3'};
  await move(w,witchBuild);
  assert.equal(frame.state.phase,'offer');assert.equal(frame.state.offer.amount,2);
  assert.equal((await action(w,{type:'favor',id:'favor-air-3'})).status,403);
  await move(e,{type:'leech',accept:false});
  await move(w,{type:'favor',id:'favor-air-3'});
  await move(w,{type:'finish'});
  const before=frame.revision;
  await move(e,engineerBuild);
  assert.equal((await action(e,engineerBuild,before)).status,409);
  assert.equal(frame.state.offer.to,'witches');
  assert.deepEqual([frame.state.offer.amount,frame.state.offer.cost],[3,2]);
  await move(w,{type:'leech',accept:true});
  await move(e,{type:'favor',id:'favor-earth-1'});
  assert.deepEqual((await req('state',undefined,w)).state,frame.state);
  assert.deepEqual(real.decode(real.encode(frame.state)),frame.state);
});

test('five-seat Frontier match: three independent clients and both AI levels finish a replayable two-round game',async t=>{
  const ruleFile=[resolve(__dirname,'../frontier-v2/model.js'),resolve(gameRoot,'slices/frontier-v2/model.js')].find(existsSync);
  const real=require(ruleFile);
  const {req}=await fixture(t,{model:real});
  let s=await req('host',{});
  const own=s.token,code=s.code;
  s=await req('config',{revision:s.revision,seat:'wasteland',mode:'ai.easy'},own);
  s=await req('config',{revision:s.revision,seat:'lakes',mode:'open'},own);
  const e=await req('join',{code,seat:'engineers'}), l=await req('join',{code,seat:'lakes'});
  const humans=new Map([['witches',own],['engineers',e.token],['lakes',l.token]]);
  s=await req('start',{revision:l.revision},own);
  assert.deepEqual(s.state.order,real.seats);
  const startingSnapshot=s;
  assert.equal((await req('rematch',{revision:s.revision},own)).status,409);
  let decisions=0,sawOffer=false,sawSecond=false;
  while(real.actor(s.state)){
    assert.ok(++decisions<=256);
    const actor=real.actor(s.state), credential=humans.get(actor);
    assert.ok(credential,'Server must stop at a human choice.');
    const poll=await req('state',undefined,credential);
    assert.equal(poll.seat,actor);
    assert.deepEqual(poll.state,s.state);
    sawOffer ||= s.state.phase==='offer';
    sawSecond ||= s.state.round===2;
    s=await req('action',{revision:poll.revision,cmd:real.computer(poll.state,'easy')},credential);
    assert.equal(s.status,200);
  }
  assert.equal(s.state.phase,'done');
  assert.ok(sawOffer && sawSecond);
  assert.deepEqual(real.decode(real.encode(s.state)),s.state);
  assert.equal((await req('rematch',{revision:s.revision},e.token)).status,403);
  assert.equal((await req('rematch',{revision:startingSnapshot.revision},own)).status,409);
  const lobby=await req('rematch',{revision:s.revision},own);
  assert.equal(lobby.status,200);
  assert.equal(lobby.started,false);
  assert.equal(lobby.state,null);
  assert.deepEqual(lobby.seats,startingSnapshot.seats);
  assert.equal((await req('state',undefined,l.token)).revision,lobby.revision);
  const next=await req('start',{revision:lobby.revision},own);
  assert.deepEqual(next.state,startingSnapshot.state);
  assert.ok(next.revision>s.revision);
});
