'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const m=require('./model.js');
const at=(s,id)=>s.board.find(h=>h.id===id);
const act=(s,cmd)=>m.dispatch(s,cmd,m.actor(s));
const favor=id=>({type:'favor',id:'favor-'+id});
const temple=id=>({type:'temple',id});
const available=(s,type)=>m.options(s).filter(o=>o.cmd.type===type);
const pass={type:'pass'};
function afterOffers(s){while(s.phase==='offer')s=act(s,{type:'leech',accept:false});return s;}
function tradeFixture(id,other='witches'){
  const s=m.initial([id,other===id?'engineers':other]);
  const tile=s.board.find(h=>h.owner===id && h.building==='dwelling');
  tile.building='trading-post';return [s,tile.id];
}

test('temples: faction prices, three pieces maximum, no trading rebate or temple VP in this exercise',()=>{
  for(const [id,coins,workers] of [['witches',5,2],['engineers',4,1],['desert',5,2],['wasteland',5,2],['lakes',6,3]]){
    const [s,tile]=tradeFixture(id), p=s.players[id];
    assert.throws(()=>act(s,{...temple(tile),favor:'favor-fire-3'}));
    const next=afterOffers(act(s,temple(tile)));
    assert.equal(at(next,tile).building,'temple');
    assert.equal(next.players[id].coins,p.coins-coins);assert.equal(next.players[id].workers,p.workers-workers);
    assert.equal(next.players[id].vp,p.vp);assert.equal(next.phase,'favor');assert.equal(m.actor(next),id);
    assert.equal(next.pendingFavor.remaining,id==='wasteland'?2:1);assert.equal(next.pendingFavor.cell,tile);
    assert.equal(m.income(next,id).priests,id==='engineers'?1:2);
    assert.equal(m.income(next,id).power,id==='engineers'?5:0);
    for(const h of s.board.filter(h=>!h.owner && h.terrain!=='river').slice(0,2))Object.assign(h,{owner:id,building:'temple'});
    assert.throws(()=>act(s,temple(tile)));
  }
});
test('temple, neighbor responses, favor and after window replay at each pending decision',()=>{
  let s=m.initial(m.seats);s=afterOffers(act(s,{type:'build',id:'C4'}));
  for(let i=1;i<m.seats.length;i++)s=act(s,pass);
  s=afterOffers(act(s,{type:'upgrade',id:'C4'}));s=act(s,{...temple('C4'),after:true});
  const replay=()=>assert.deepEqual(m.decode(m.encode(s)),s);
  replay();assert.deepEqual([s.offer,...s.queue].map(o=>o.to),['engineers','desert','wasteland']);
  while(s.phase==='offer'){s=act(s,{type:'leech',accept:false});replay();}
  assert.equal(s.phase,'favor');assert.equal(m.actor(s),'witches');assert.equal(available(s,'favor').length,12);
  for(const cmd of [pass,{type:'convert',id:'power-coin'},temple('C4'),{...favor('fire-3'),after:true}])assert.throws(()=>act(s,cmd));
  assert.throws(()=>m.dispatch(s,favor('water-2'),'engineers'));
  s=act(s,favor('water-2'));replay();assert.deepEqual(s.players.witches.favors,['favor-water-2']);
  assert.equal(s.phase,'after');assert.equal(m.actor(s),'witches');s=act(s,{type:'finish'});
  s=act(s,{type:'favor-action',id:'earth',after:true});replay();
  assert.equal(s.players.witches.cult.earth,1);assert.equal(s.phase,'after');
  s=act(s,{type:'finish'});assert.equal(available(s,'favor-action').length,0);
  s=act(s,pass);assert.equal(s.round,2);assert.equal(s.players.witches.favorActionUsed,false);
  const pkg=JSON.parse(m.encode(s));assert.equal(pkg.version,12);
  for(const version of [2,3,4])assert.throws(()=>m.decode(JSON.stringify({...pkg,version})));
});
test('Chaos picks two different available favors; supply exhaustion never strands a turn',()=>{
  const [s,tile]=tradeFixture('wasteland');let n=afterOffers(act(s,temple(tile)));
  n=act(n,favor('fire-3'));assert.equal(n.phase,'favor');assert.equal(n.pendingFavor.remaining,1);
  assert.ok(!available(n,'favor').some(o=>o.cmd.id==='favor-fire-3'));assert.throws(()=>act(n,favor('fire-3')));
  n=act(n,favor('air-1'));assert.notEqual(n.phase,'favor');assert.equal(n.players.wasteland.favors.length,2);
  s.players.wasteland.favors=Object.keys(m.favors).filter(id=>id!=='favor-water-3');
  n=act(afterOffers(act(s,temple(tile))),favor('water-3'));assert.notEqual(n.phase,'favor');assert.equal(n.pendingFavor,null);
  s.players.wasteland.favors=Object.keys(m.favors);n=afterOffers(act(s,temple(tile)));assert.notEqual(n.phase,'favor');
});
test('dwelling, bundled dig, public spade, trading post, and both passes receive exactly their held bonuses',()=>{
  function setup(){const s=m.initial();s.players.witches.favors=['favor-earth-1','favor-water-1','favor-air-1'];return s;}
  for(const cmd of [{type:'build',id:'C4'},{type:'transform',id:'A3',terrain:'forest',build:true},
    {type:'spatial',id:'spade',cell:'A3',terrain:'forest',build:true}]){
    const s=setup();assert.equal(act(s,cmd).players.witches.vp,22);s.round=2;assert.equal(act(s,cmd).players.witches.vp,24);
  }
  const s=setup(),up={type:'upgrade',id:'B2'};assert.equal(act(s,up).players.witches.vp,26);
  at(s,'B2').building='trading-post';assert.equal(act(s,pass).players.witches.vp,22);
  s.round=2;assert.equal(act(s,pass).players.witches.vp,22);
});
test('a round power favors capped cults and personal action, without spending another player\'s copy',()=>{
  let s=m.initial();s.players.witches.favors=['favor-water-2'];s.players.witches.cult.air=9;
  assert.ok(!available(s,'favor-action').some(o=>o.cmd.id==='air'));assert.throws(()=>act(s,{type:'favor-action',id:'air'}));
  s=act(s,{type:'favor-action',id:'earth'});assert.equal(s.players.witches.favorActionUsed,true);
  assert.throws(()=>act(s,{type:'favor-action',id:'earth'}));s.players.engineers.favors=['favor-water-2'];
  assert.ok(available(s,'favor-action').length);const before=s.players.engineers.cult.earth;
  s=act(s,{type:'favor-action',id:'earth'});assert.equal(s.players.engineers.cult.earth,before+1);
});

test('income tiles pay exactly at the next collection and do not produce after the last pass',()=>{
  let s=m.initial();const who='witches',p=s.players[who],base=m.income(s,who);
  p.favors=['favor-fire-1','favor-earth-2','favor-air-2'];
  const inc=m.income(s,who);assert.deepEqual(inc,{coins:base.coins+3,workers:base.workers+1,power:base.power+5,priests:base.priests});
  s=act(act(s,pass),pass);const collected=s.players[who];
  assert.equal(collected.coins,p.coins+inc.coins);assert.equal(collected.workers,p.workers+inc.workers);
  assert.deepEqual(collected.bowls,[0,4,8]);s=act(act(s,pass),pass);
  assert.equal(s.phase,'done');assert.equal(s.players[who].coins,collected.coins);assert.deepEqual(s.players[who].bowls,collected.bowls);
});
test('both bots use temples, choose legal tiles, and spend their personal cult action',()=>{
  for(const difficulty of ['easy','standard']){
    const [s,site]=tradeFixture('witches');
    for(const h of s.board) if(!h.owner && h.terrain!=='river')h.terrain='desert';
    Object.assign(s.players.witches,{coins:5,workers:2,priests:0,bowls:[12,0,0]});
    const build=m.computer(s,difficulty);assert.deepEqual(build,temple(site));
    const pending=afterOffers(act(s,build)), tile=m.computer(pending,difficulty);
    assert.equal(tile.type,'favor');assert.ok(act(pending,tile).players.witches.favors.includes(tile.id));
    const c=m.initial(), p=c.players.witches;
    Object.assign(p,{coins:0,workers:0,priests:0,bowls:[12,0,0],favors:['favor-water-2']});
    const cmd=m.computer(c,difficulty);assert.equal(cmd.type,'favor-action');
    if(difficulty==='standard')assert.equal(cmd.id,'air','air 2 → 3 earns Power immediately');
    assert.equal(act(c,cmd).players.witches.favorActionUsed,true);
  }
});
test('clients reading older LAN snapshots show prior options and income without inventing temple commands',()=>{
  const [s]=tradeFixture('engineers');delete s.pendingFavor;
  for(const p of Object.values(s.players)){delete p.favors;delete p.cult;delete p.favorActionUsed;}
  assert.equal(available(s,'temple').length,0);assert.equal(available(s,'favor-action').length,0);
  assert.deepEqual(m.income(s,'engineers'),{workers:0,coins:2,priests:1,power:1});
});
