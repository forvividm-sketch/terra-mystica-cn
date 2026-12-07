'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const game=require('./model.js');

const pass={type:'pass'}, priest={type:'power',id:'priest'};
const send=(id,slot)=>({type:'send-priest',id,slot});
const act=(s,c)=>game.dispatch(s,c);
const has=(s,id,slot)=>game.cultOptions(s).some(o=>o.cmd.id===id && o.cmd.slot===slot);

test('a permanent order spends a priest, charges every crossed threshold, and can hold the turn for exchanges',()=>{
  let s=game.initial();
  assert.deepEqual(game.cultOptions(s),[]);
  s=act(act(s,priest),pass);
  const old=structuredClone(s), choice=game.cultOptions(s).find(o=>o.cmd.id==='air' && o.cmd.slot===0);
  assert.deepEqual([choice.from,choice.to,choice.power],[2,5,3]);
  assert.ok(game.options(s).some(o=>o.cmd.type==='send-priest'));
  const cmd={...choice.cmd,after:true}, next=act(s,cmd);
  assert.deepEqual(s,old);
  assert.equal(next.phase,'after');
  assert.equal(game.actor(next),'witches');
  assert.equal(next.cultOrders.air[0],'witches');
  assert.equal(next.players.witches.cult.air,5);
  assert.deepEqual(next.players.witches.bowls,[2,8,2]);
  assert.equal(next.players.witches.priests,0);
  assert.equal(game.priestSupply(next,'witches'),6);
  assert.deepEqual(game.cultOptions(next),[]);
  assert.deepEqual(game.decode(game.encode(next)),next);
  const decoded=JSON.parse(game.encode(next)); assert.equal(decoded.version,12);
  for(const version of [2,3,4,5]) assert.throws(()=>game.decode(JSON.stringify({...decoded,version})));
  assert.equal(act(next,{type:'finish'}).phase,'action');
});

test('returned priests leave the hand and free up personal supply instead of occupying a space',()=>{
  const s=game.initial();
  s.players.witches.priests=1;
  const next=act(s,send('air','return'));
  assert.equal(next.players.witches.cult.air,3); assert.deepEqual(next.players.witches.bowls,[1,6,5]);
  assert.equal(next.players.witches.priests,0); assert.equal(game.priestSupply(next,'witches'),7);
  assert.deepEqual(next.cultOrders,s.cultOrders);
  assert.equal(game.actor(next),'engineers');
  assert.equal(next.offer,null); assert.equal(next.players.witches.vp,s.players.witches.vp);
});

test('a cult order persists across rounds and is shared; repeated sends can use separate seats of the same cult',()=>{
  let s=game.initial();
  s.players.witches.priests=3; s.players.engineers.priests=2;
  s=act(s,send('water',0)); assert.ok(!has(s,'water',0));
  const saved=structuredClone(s);
  assert.throws(()=>act(s,send('water',0))); assert.deepEqual(s,saved);
  s=act(s,send('water',1)); s=act(s,send('water',2)); s=act(s,send('water',3));
  assert.deepEqual(s.cultOrders.water,['witches','engineers','witches','engineers']);
  assert.deepEqual(game.cultOptions(s).filter(o=>o.cmd.id==='water').map(o=>o.cmd.slot),['return']);
  s=act(s,send('water','return'));
  s=act(act(s,pass),pass);
  assert.equal(s.round,2);
  assert.deepEqual(s.cultOrders.water,['witches','engineers','witches','engineers']);
  assert.equal(s.players.witches.priests,1); assert.equal(game.priestSupply(s,'witches'),4);
});

test('all priest income and both acquisition prices respect hand plus permanently stationed pieces',()=>{
  let s=game.initial();
  s.cultOrders.fire[0]='witches';s.cultOrders.air[1]='witches';s.players.witches.priests=5;
  assert.equal(game.priestSupply(s,'witches'),0);
  assert.equal(game.income(s,'witches').priests,0);
  const free={type:'convert',id:'power-priest'};
  assert.ok(!game.economy(s).find(o=>o.cmd.id==='power-priest').legal);
  assert.throws(()=>act(s,free));
  const empty=act(s,priest);
  assert.equal(empty.players.witches.priests,5);assert.equal(empty.usedPower.priest,'witches');
  assert.equal(game.priestSupply(empty,'witches'),0);
  const out=act(s,{type:'convert',id:'priest-worker'});
  assert.equal(game.priestSupply(out,'witches'),1);assert.equal(game.income(out,'witches').priests,1);
  assert.equal(act(out,free).players.witches.priests,5);
  assert.equal(act(act(s,pass),pass).players.witches.priests,5);
});

test('a two-step seat may be chosen before the three; a full cult may still receive a permanent priest',()=>{
  const s=game.initial();
  s.players.witches.priests=2;s.players.witches.cult.fire=8;s.players.witches.cult.water=9;
  assert.ok(has(s,'fire',0));assert.ok(has(s,'fire',2));
  const next=act(s,send('fire',2));
  assert.deepEqual(next.cultOrders.fire,[null,null,'witches',null]);
  assert.equal(next.players.witches.cult.fire,9);assert.deepEqual(next.players.witches.bowls,s.players.witches.bowls);
  assert.equal(has(s,'water','return'),false);
  assert.throws(()=>act(s,send('water','return')));
  const block=act(s,send('water',0));
  assert.equal(block.cultOrders.water[0],'witches');assert.equal(block.players.witches.priests,1);
  assert.equal(block.players.witches.cult.water,9);assert.deepEqual(block.players.witches.bowls,s.players.witches.bowls);
  assert.throws(()=>act(s,{...send('fire',0),steps:0}));
});

test('no double spending, synthetic slots, injected rewards, out-of-turn commands or commands on an older host',()=>{
  const s=game.initial();
  assert.throws(()=>act(s,send('earth',0)));
  s.players.witches.priests=1;
  for(const cmd of [send('void',0),send('fire',-1),send('fire',4),send('fire','0'),
    {...send('air',0),power:4},{...send('fire','return'),after:false},{type:'send-priest',id:'fire'}]) {
    assert.throws(()=>act(s,cmd));
  }
  assert.throws(()=>game.dispatch(s,send('fire',0),'engineers'));
  for(const phase of ['offer','favor','after','done']) {
    const pending={...s,phase,offer:{to:'witches'}};
    assert.deepEqual(game.cultOptions(pending),[]);
    assert.throws(()=>act(pending,send('water','return')));
  }
  delete s.cultOrders;
  assert.deepEqual(game.cultOptions(s),[]);
  assert.equal(game.priestSupply(s,'witches'),6); assert.equal(game.income(s,'witches').priests,1);
  assert.throws(()=>act(s,send('fire',0)));
});
