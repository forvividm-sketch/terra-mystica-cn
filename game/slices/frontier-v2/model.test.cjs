'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const M = require('./model.js');
const build = id => ({type:'build',id});
const upgrade = id => ({type:'upgrade',id});
const transform = (id,terrain,build = false) => ({type:'transform',id,terrain,build});
const leech = accept => ({type:'leech',accept});
const pass = {type:'pass'};
const at = (s,id) => s.board.find(h => h.id === id);
const go = (s,cmd) => M.dispatch(s,cmd,M.actor(s));
const resolve = s => { while (s.phase === 'offer') s = go(s,leech(false)); return s; };

test('seats, isolated starting position, moves and strict actor validation',() => {
  const s = M.initial();
  assert.deepEqual(s.order,['witches','engineers']);
  assert.equal(s.round,1);
  assert.equal(M.actor(s),'witches');
  assert.equal(s.board.length,27);
  assert.ok(M.options(s).every(o => o.cmd && o.label && o.detail));
  for (const invalid of [[],['engineers'],['witches','witches'],['witches','nope']]) assert.throws(() => M.initial(invalid));
  assert.throws(() => M.dispatch(s,build('B3'),'engineers'));
  for (const cmd of [build('C3'),build('B4'),build('A5'),build('A2'),{...pass,seat:'witches'},null])
    assert.throws(() => go(s,cmd));
  assert.deepEqual(s,M.initial());
});

test('one spade, bundled home dwelling, and cheaper partial transformations have distinct outcomes',() => {
  const s = M.initial(), p = s.players.witches;
  const t = go(s,transform('A3','forest',true));
  assert.equal(at(t,'A3').building,'dwelling');
  assert.equal(at(t,'A3').terrain,'forest');
  assert.equal(t.players.witches.workers,p.workers-4);
  assert.equal(t.players.witches.coins,p.coins-2);
  const partial = M.options(s).find(o => o.cell === 'B1' && o.cmd.type === 'transform' && o.cmd.terrain !== 'forest');
  assert.ok(partial);
  const u = go(s,partial.cmd);
  assert.equal(at(u,'B1').owner,null);
  assert.equal(u.phase,'action');
  assert.equal(M.actor(u),'engineers');
  assert.throws(() => go(s,{...partial.cmd,build:true}));
  assert.throws(() => go(s,transform('B4','forest')));
  assert.throws(() => go(s,transform('A5','forest')));
  assert.throws(() => go(s,transform('A3','river')));
  assert.throws(() => go(s,transform('A3','lakes')));
  assert.throws(() => go(s,transform('B2','lakes')));
  const poor = M.initial(); poor.players.witches.workers=3;
  assert.throws(() => go(poor,transform('A3','forest',true)));
  assert.equal(at(s,'A3').terrain,'lakes');
});

test('upgrade bill, neighbor discount and leech calculate from opposing structures',() => {
  const s = M.initial(), p = s.players.witches;
  const remote = go(s,upgrade('B2'));
  assert.equal(at(remote,'B2').building,'trading-post');
  assert.equal(remote.phase,'action');
  assert.equal(remote.players.witches.vp,p.vp+3);
  assert.equal(remote.players.witches.workers,p.workers-2);
  assert.equal(remote.players.witches.coins,p.coins-6);
  const extended = resolve(go(s,build('C4')));
  const waiting = go(extended,pass);
  const near = go(waiting,upgrade('C4'));
  assert.equal(near.players.witches.coins,waiting.players.witches.coins-3);
  assert.equal(near.offer.to,'engineers');
  assert.equal(near.offer.amount,3);
  assert.equal(M.options(near).length,2);
  assert.equal(M.actor(go(near,leech(true))),'witches');
  assert.equal(go(near,leech(false)).players.engineers.vp,near.players.engineers.vp);
  const engRemote = go(s,pass);
  const e = go(engRemote,upgrade('D4'));
  assert.equal(e.players.engineers.workers,engRemote.players.engineers.workers-1);
  assert.equal(e.players.engineers.coins,engRemote.players.engineers.coins-4);
});

test('three adjacent factions each receive an offer in seat order; passed neighbors can respond',() => {
  const ids = ['engineers','witches','lakes','wasteland','desert'];
  let s = go(M.initial(ids),pass);
  const before = s;
  s = go(s,build('C4'));
  const seen = [];
  while (s.phase === 'offer') {
    seen.push(M.actor(s));
    if (s.offer.to === 'engineers') assert.equal(s.offer.amount,3);
    s = go(s,leech(seen.length !== 2));
  }
  assert.deepEqual(seen,['wasteland','desert','engineers']);
  assert.equal(M.actor(s),'lakes');
  assert.equal(s.players.engineers.passed,true);
  assert.deepEqual(before,go(M.initial(ids),pass));
});

test('round transition applies only visible income, keeps first passer as starter, and has no third collection',() => {
  let s = M.initial(), t = go(s,upgrade('B2'));
  assert.equal(M.actor(t),'engineers');
  t = go(t,pass);
  const incomes = Object.fromEntries(t.order.map(id => [id,M.income(t,id)]));
  const u = go(t,pass);
  assert.equal(M.actor(u),'engineers');
  assert.equal(u.starter,'engineers');
  assert.equal(u.round,2);
  for (const id of u.order) {
    for (const k of ['workers','coins','priests']) assert.equal(u.players[id][k],t.players[id][k]+incomes[id][k]);
    assert.equal(u.players[id].passed,false);
    assert.equal(u.players[id].bowls.reduce((a,b)=>a+b,0),12);
  }
  assert.equal(incomes.witches.workers,M.income(s,'witches').workers-1);
  assert.ok(incomes.witches.coins>0 && incomes.witches.power>0);
  assert.equal(u.players.witches.vp,t.players.witches.vp);
  const v = go(go(u,pass),build('B3'));
  assert.equal(v.players.witches.vp,u.players.witches.vp+2);
  const done = go(v,pass);
  assert.equal(done.phase,'done');
  assert.equal(M.actor(done),null);
  assert.deepEqual(M.options(done),[]);
  for (const id of done.order) assert.equal(done.players[id].workers,v.players[id].workers);
  assert.throws(() => go(done,pass));
});

test('power capacities and VP caps are applied separately for each responder',() => {
  const s = M.initial(['witches','engineers','desert','wasteland']);
  s.players.engineers.bowls = [0,0,12];
  s.players.desert.vp = 0;
  s.players.wasteland.bowls = [0,1,11];
  const t = go(s,build('C4'));
  assert.equal(t.offer.to,'desert');
  assert.equal(t.offer.amount,1);
  assert.equal(t.offer.cost,0);
  const u = go(t,leech(false));
  assert.equal(u.offer.to,'wasteland');
  assert.equal(u.offer.amount,1);
  const v = go(u,leech(true));
  assert.deepEqual(v.players.wasteland.bowls,[0,0,12]);
  assert.equal(M.actor(v),'engineers');
});

test('income tracks: faction-specific dwelling gaps, four trading posts, engineer temple and priest supply',() => {
  for (const [id,expected] of [
    ['witches',[1,2,3,4,5,6,7,8,8]],['engineers',[0,1,2,2,3,4,4,5,6]]
  ]) {
    const s=M.initial();
    s.board.forEach(h => {h.owner=null; h.building=null;});
    for (let d=0;d<=8;d++) {
      if (d) Object.assign(s.board[d-1],{owner:id,building:'dwelling'});
      assert.equal(M.income(s,id).workers,expected[d]);
    }
    for (let t=0;t<=4;t++) {
      if (t) Object.assign(s.board[8+t],{owner:id,building:'trading-post'});
      assert.equal(M.income(s,id).coins,2*t);
      assert.equal(M.income(s,id).power,[0,1,2,4,6][t]);
    }
    for (let t=1;t<=3;t++) {
      Object.assign(s.board[13+t],{owner:id,building:'temple'});
      const powerTemple=id==='engineers' && t>=2;
      assert.equal(M.income(s,id).priests,t-Number(powerTemple));
      assert.equal(M.income(s,id).power,6+(powerTemple?5:0));
    }
    s.players[id].priests=7;
    assert.equal(M.income(s,id).priests,0);
    s.active=id;
    assert.deepEqual(M.options(s).filter(o => ['build','upgrade'].includes(o.cmd.type) || o.cmd.build),[]);
  }
});

test('engineers get the direct-neighbor trade price and actual neighbors receive the offer',() => {
  let s=M.initial();
  s=resolve(go(s,build('C4')));
  const eng=s.players.engineers, upgraded=go(s,upgrade('D4'));
  assert.equal(upgraded.players.engineers.coins,eng.coins-2);
  assert.equal(upgraded.players.engineers.workers,eng.workers-1);
  assert.equal(upgraded.offer.to,'witches');
  assert.equal(upgraded.offer.amount,1);
  assert.equal(upgraded.offer.cost,0);
});

test('original factions have stable portraits and faction-board income at every slot',() => {
  for (const [id,name,bust,base,coins,power] of [
    ['desert','游牧民','nomads',1,[0,2,4,7,11],[0,1,2,3,4]],
    ['wasteland','混沌法师','chaos-magicians',1,[0,2,4,6,8],[0,1,2,4,6]],
    ['lakes','群居族','swarmlings',2,[0,2,4,6,9],[0,2,4,6,8]]
  ]) {
    assert.equal(M.factions[id].name,name);
    assert.equal(M.factions[id].portrait,'faction-bust-'+bust);
    const s=M.initial([id,'witches']);
    s.board.forEach(h => {h.owner=null; h.building=null;});
    for (let i=0;i<=8;i++) {
      if(i) Object.assign(s.board[i-1],{owner:id,building:'dwelling'});
      assert.equal(M.income(s,id).workers,base+Math.min(7,i));
    }
    Object.assign(s.board[12],{owner:id,building:'temple'});
    for(let i=0;i<=4;i++){
      if(i) Object.assign(s.board[12+i],{owner:id,building:'trading-post'});
      assert.equal(M.income(s,id).coins,coins[i]);
      assert.equal(M.income(s,id).power,power[i]);
      assert.equal(M.income(s,id).priests,1);
    }
  }
  assert.equal(M.factions.witches.portrait,'faction-bust-witches');
  assert.equal(M.factions.engineers.portrait,'faction-bust-engineers');
});

test('printed costs of three additional factions apply to direct, bundled and upgrade actions',() => {
  for (const [id,home,neighborLand,dc,dw,tc,tw] of [
    ['desert','desert','wasteland',2,1,3,2],['wasteland','wasteland','mountains',2,1,3,2],
    ['lakes','lakes','forest',3,2,4,3]
  ]) {
    function fixture(near) {
      const s=M.initial([id,'witches']);
      s.board.forEach(h => {h.owner=null; h.building=null;});
      Object.assign(at(s,'C3'),{owner:id,building:'dwelling',terrain:home});
      Object.assign(at(s,'C2'),{terrain:home});
      Object.assign(at(s,'B3'),{terrain:neighborLand});
      if(near) Object.assign(at(s,'C4'),{owner:'witches',building:'dwelling',terrain:'forest'});
      return s;
    }
    for (const [cmd,c,w,near] of [
      [build('C2'),dc,dw,false],[transform('B3',home,true),dc,dw+3,false],
      [upgrade('C3'),tc,tw,true],[upgrade('C3'),tc*2,tw,false]
    ]) {
      const s=fixture(near), result=go(s,cmd);
      assert.equal(result.players[id].coins,s.players[id].coins-c);
      assert.equal(result.players[id].workers,s.players[id].workers-w);
      assert.equal(result.phase,near?'offer':'action');
    }
  }
});

test('save replay accepts legal multiplayer choices, rejects incompatible or forged commands',() => {
  let s = M.initial(['witches','desert','engineers']);
  s = go(s,build('C4'));
  for (const state of [M.initial(),s,go(s,leech(false))]) assert.deepEqual(M.decode(M.encode(state)),state);
  const raw = JSON.parse(M.encode(s));
  for (const data of [null,{...raw,version:1},{...raw,foo:true},{...raw,actions:[upgrade('D4')]},
    {...raw,actions:[{type:'pass',x:1}]},{...raw,actions:Array(1000).fill(pass)}])
    assert.throws(() => M.decode(JSON.stringify(data)));
  assert.throws(() => M.decode(''.padEnd(100000,' ')));
});

test('two difficulty policies are deterministic, distinct, legal, and complete games at every seat count',() => {
  const s = M.initial();
  assert.notDeepEqual(M.computer(s,'easy'),M.computer(s,'standard'));
  for (let size=2;size<=5;size++) {
    let u = M.initial(M.seats.slice(0,size));
    while (u.phase!=='done' && u.actions.length < 200) {
      const difficulty = u.order.indexOf(M.actor(u))%2 ? 'easy' : 'standard';
      const cmd = M.computer(u,difficulty);
      assert.deepEqual(M.computer(u,difficulty),cmd);
      u = go(u,cmd);
    }
    assert.equal(u.phase,'done');
    assert.deepEqual(M.decode(M.encode(u)),u);
    assert.equal(M.computer(u,'standard'),null);
  }
});

test('standard outperforms easy from each seat on the compact exercise',() => {
  for (const id of ['witches','engineers']) {
    let s=M.initial();
    for (let turn=0;s.phase!=='done' && turn<200;turn++) {
      s=go(s,M.computer(s,M.actor(s)===id?'standard':'easy'));
    }
    assert.equal(s.phase,'done');
    assert.ok(s.players[id].vp>s.players[s.order.find(other => other!==id)].vp);
  }
});
