'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const M = require('./model.js');
const convert = (id,burn) => burn===undefined ? {type:'convert',id} : {type:'convert',id,burn};
const power = (id,burn) => burn===undefined ? {type:'power',id} : {type:'power',id,burn};
const pass = {type:'pass'}, finish = {type:'finish'};
const go = (s,cmd) => M.dispatch(s,cmd,M.actor(s));
const row = (s,cmd) => M.economy(s).find(x=>x.cmd.type===cmd.type && x.cmd.id===cmd.id);
const total = p=>p.bowls.reduce((a,b)=>a+b,0);

test('free trades charge the printed rates, move tokens from III to I and never spend the turn',()=>{
  for(const [id,spend,k,delta] of [['power-coin',1,'coins',1],['power-worker',3,'workers',1],['power-priest',5,'priests',1]]){
    const s=M.initial(), t=go(s,convert(id));
    assert.equal(t.players.witches[k],s.players.witches[k]+delta);
    assert.deepEqual(t.players.witches.bowls,[2+spend,5,5-spend]);
    assert.equal(M.actor(t),'witches');
    assert.equal(t.phase,'action');
    assert.equal(s.players.witches.bowls[2],5);
  }
  const s=go(M.initial(),convert('power-priest')), t=go(s,convert('priest-worker')), u=go(t,convert('worker-coin'));
  assert.equal(u.players.witches.priests,0);
  assert.equal(u.players.witches.workers,s.players.witches.workers);
  assert.equal(u.players.witches.coins,s.players.witches.coins+1);
  assert.throws(()=>go(u,convert('priest-worker')));
  const poor=M.initial();poor.players.witches.workers=0;
  assert.throws(()=>go(poor,convert('worker-coin')));
  const rich=M.initial();rich.players.witches.priests=7;
  assert.throws(()=>go(rich,convert('power-priest')));
  const wasted=go(rich,power('priest'));
  assert.equal(wasted.players.witches.priests,7);
  assert.equal(wasted.usedPower.priest,'witches');
  assert.match(wasted.log.at(-1),/0 祭司/);
  assert.equal(wasted.players.witches.bowls[2],2);
});

test('only the exact declared sacrifice may cover a shortfall; its tokens never circulate again',()=>{
  const s=M.initial(); s.players.witches.bowls=[3,6,3];
  for (const [cmd,required] of [[convert('power-priest'),2],[power('coins'),1]]) {
    const option=row(s,cmd);
    assert.equal(option.legal,true);
    assert.equal(option.burn,required);
    assert.deepEqual(option.cmd,{...cmd,burn:required});
    assert.throws(()=>go(s,cmd));
    for(const bad of [-1,0,required+1,1.5,'1']) assert.throws(()=>go(s,{...cmd,burn:bad}));
    const t=go(s,option.cmd);
    assert.deepEqual(t.players.witches.bowls,[3+3+required,6-2*required,0]);
    assert.equal(total(t.players.witches),12-required);
    assert.match(t.log.at(-1),/牺牲|燃烧/);
  }
  assert.throws(()=>go(s,convert('power-coin',1)));
  const short=M.initial();short.players.witches.bowls=[10,1,1];
  const unavailable=row(short,power('coins'));
  assert.equal(unavailable.legal,false);
  assert.throws(()=>go(short,unavailable.cmd));
  assert.throws(()=>go(short,{type:'burn',amount:1}));
});

test('each public resource action pays, advances, and binds one shared space until next round',()=>{
  for(const [id,amount,key,gain] of [['coins',4,'coins',7],['workers',4,'workers',2],['priest',3,'priests',1]]){
    let s=M.initial(['witches','engineers','desert']); const before=s.players.witches;
    s=go(s,power(id));
    assert.deepEqual(s.players.witches.bowls,[2+amount,5,5-amount]);
    assert.equal(s.players.witches[key],before[key]+gain);
    assert.equal(M.actor(s),'engineers');
    assert.equal(s.usedPower[id],'witches');
    assert.equal(row(s,power(id)).legal,false);
    assert.equal(row(s,power(id)).usedBy,'witches');
    assert.throws(()=>go(s,power(id)));
    assert.ok(!M.options(s).some(o=>o.cmd.type==='power' && o.cmd.id===id));
    s=go(go(go(s,pass),pass),pass);
    assert.equal(s.round,2);assert.equal(row(s,power(id)).usedBy,null);
    assert.equal(row(s,power(id)).legal,true);
    assert.equal(M.actor(s),'engineers');
  }
});

test('voluntary burn even with ample bowl III is free, repeatable, permanent and only available on turn',()=>{
  let s=M.initial();
  const burn={type:'burn'};
  for(const bowls of [[2,3,6],[2,1,7]]) {
    s=go(s,burn);
    assert.deepEqual(s.players.witches.bowls,bowls);
    assert.equal(M.actor(s),'witches');
    assert.equal(s.phase,'action');
  }
  assert.throws(()=>go(s,burn));
  const t=go(M.initial(),{type:'upgrade',id:'B2',after:true});
  assert.equal(go(t,burn).phase,'after');
  assert.throws(()=>go(go(M.initial(),{type:'build',id:'C4'}),burn));
  assert.throws(()=>go(M.initial(),{...burn,after:true}));
  assert.deepEqual(M.decode(M.encode(s)),s);
});

test('paying for a public space can deliberately deny its entire return, including with sacrifice and post-conversions',()=>{
  let s=M.initial(), p=s.players.witches;
  s=go(s,{...power('coins'),take:false,after:true});
  assert.equal(s.players.witches.coins,p.coins);
  assert.deepEqual(s.players.witches.bowls,[6,5,1]);
  assert.equal(s.usedPower.coins,'witches');assert.equal(s.phase,'after');
  assert.match(s.log.at(-1),/放弃/);
  assert.deepEqual(M.decode(M.encode(s)),s);
  for(const invalid of [
    {...power('priest'),take:true},{...power('workers'),take:0},
    {...convert('power-coin'),take:false},{type:'pass',take:false}
  ]) assert.throws(()=>go(M.initial(),invalid));
  let t=go(M.initial(),convert('power-worker'));
  t=go(t,{...power('coins',2),take:false,after:true});
  assert.deepEqual(t.players.witches.bowls,[9,1,0]);assert.equal(t.players.witches.coins,13);
});

test('post-action exchange waits for every neighbor, then resumes only the original builder',()=>{
  let s=M.initial(M.seats);
  s=go(s,{type:'build',id:'C4',after:true});
  const seen=[];
  while(s.phase==='offer') {
    seen.push(M.actor(s));
    for(const cmd of [power('workers'),convert('power-coin'),finish]) assert.throws(()=>go(s,cmd));
    assert.ok(M.economy(s).every(o=>!o.legal));
    s=go(s,{type:'leech',accept:true});
  }
  assert.deepEqual(seen,['engineers','desert','wasteland']);
  assert.equal(s.phase,'after');assert.equal(M.actor(s),'witches');
  assert.throws(()=>M.dispatch(s,finish,'engineers'));
  for(const cmd of [pass,power('coins'),{type:'upgrade',id:'C4'}]) assert.throws(()=>go(s,cmd));
  s=go(s,convert('power-coin'));
  assert.equal(s.phase,'after');assert.equal(M.actor(s),'witches');
  assert.deepEqual(M.decode(M.encode(s)),s);
  s=go(s,finish);
  assert.equal(s.phase,'action');assert.equal(M.actor(s),'engineers');
  assert.throws(()=>go(s,finish));
});

test('power action can use its reward in the optional after window; command shapes are strict',()=>{
  let s=go(M.initial(),{...power('priest'),after:true});
  assert.equal(M.actor(s),'witches');assert.equal(s.phase,'after');
  s=go(s,convert('priest-worker'));
  assert.equal(s.players.witches.priests,0);
  assert.deepEqual(M.decode(M.encode(s)),s);
  for (const bad of [{...finish,after:true},{...convert('power-coin'),after:true},{type:'power',id:'bridge'}]) assert.throws(()=>go(s,bad));
  s=go(s,finish);assert.equal(M.actor(s),'engineers');
  for (const after of [false,1,'true',null]) assert.throws(()=>go(s,{...power('workers'),after}));
});

test('old saves preserve placements/resources/logs while v2 records cannot smuggle new commands',()=>{
  let s=M.initial();
  s=go(s,{type:'build',id:'C4'});s=go(s,{type:'leech',accept:false});
  const packet=JSON.parse(M.encode(s));assert.equal(packet.version,12);
  const old=M.decode(JSON.stringify({...packet,version:2}));
  assert.equal(old.towns,null);
  assert.deepEqual(old.board,s.board);assert.deepEqual(old.actions,s.actions);assert.deepEqual(old.log,s.log);
  for(const who of s.order) for(const key of ['coins','workers','priests','vp','bowls'])
    assert.deepEqual(old.players[who][key],s.players[who][key]);
  for(const cmd of [power('workers'),convert('power-coin'),{type:'pass',after:true},finish])
    assert.throws(()=>M.decode(JSON.stringify({...packet,version:2,actions:[cmd]})));
  const t=go(s,convert('power-coin'));
  assert.deepEqual(M.decode(M.encode(t)),t);
});
