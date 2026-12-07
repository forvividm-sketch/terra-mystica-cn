'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const setup=require('../slices/frontier-v2/classic-setup.js'),g=require('../slices/frontier-v2/model.js');
const bonus=require('../slices/frontier-v2/classic-bonus.js');
const order=['wasteland','desert','witches','engineers','lakes'];
function start(ids=order){
  const s=g.initial(ids,'frontier-six-rounds');
  const lands=ids.flatMap((id,r)=>Array.from({length:3},(_,q)=>({id:id+q,q,r,terrain:g.factions[id].terrain,building:null,owner:null})));
  const pool=Object.keys(bonus.catalog).slice(0,ids.length+3);
  return setup.begin(s,lands,bonus.create(pool,ids));
}
test('map-adjusted starting scores and faction resources precede the first income',()=>{
  const s=start();
  const seen=id=>{const p=s.players[id];return [p.coins,p.workers,p.priests,p.vp,...p.bowls];};
  assert.deepEqual(seen('witches'),[15,3,0,20,5,7,0]);assert.deepEqual(seen('desert'),[15,2,0,20,5,7,0]);
  assert.deepEqual(seen('lakes'),[20,8,0,20,3,9,0]);assert.deepEqual(seen('engineers'),[10,2,0,15,3,9,0]);
  assert.deepEqual(seen('wasteland'),[15,4,0,20,5,7,0]);assert.equal(s.active,'desert');
  assert.equal(s.players.witches.cult.air,2);assert.equal(s.players.wasteland.cult.fire,2);
});
test('snake placements skip Chaos, then extra Nomad and Chaos; choose cards in reverse full seat order',()=>{
  let s=start();const homes=[],cards=[];
  while(s.phase==='setup-dwelling'){
    const opts=setup.options(s), who=s.active;
    assert.ok(opts.every(o=>s.board.find(h=>h.id===o.cell).terrain===g.factions[who].terrain));
    homes.push(who);const {state,startIncome}=setup.apply(s,opts[0].cmd,who);
    assert.equal(startIncome,false);assert.equal(state.offer,null);assert.deepEqual(state.towns,[]);
    assert.equal(state.players[who].coins,s.players[who].coins);s=state;
  }
  assert.deepEqual(homes,['desert','witches','engineers','lakes','lakes','engineers','witches','desert','desert','wasteland']);
  while(s.phase==='setup-bonus'){
    const old=s,cmd=setup.options(old)[0].cmd;cards.push(old.active);
    const {state,startIncome}=setup.apply(old,cmd,old.active);s=state;
    assert.equal(startIncome,s.phase==='action');
    assert.throws(()=>setup.apply(s,cmd,old.active));
  }
  assert.deepEqual(cards,[...order].reverse());assert.equal(s.active,order[0]);
  assert.equal(s.actions.length,homes.length+cards.length);
  assert.deepEqual(bonus.available(s.bonus).map(k=>s.bonus.coins[k]),[1,1,1]);
  assert.equal(s.players.desert.workers,2,'First income is a single engine transition, not a setup resource grant.');
  const replay=s.actions.reduce((acc,cmd)=>setup.apply(acc,cmd,acc.active).state,start());
  assert.deepEqual(replay,s);
});
test('out-of-seat, occupied, wrong terrain and forged setup commands have no effect',()=>{
  let s=start(['witches','engineers']);const before=structuredClone(s);
  for(const [who,cmd] of [['engineers',{type:'setup-dwelling',id:'witches0'}],['witches',{type:'setup-dwelling',id:'engineers1'}],
    ['witches',{type:'setup-dwelling',id:'witches0',free:true}],['witches',{type:'pass'}]])
    assert.throws(()=>setup.apply(s,cmd,who));
  assert.deepEqual(s,before);
  for(let i=0;i<3;i++)s=setup.apply(s,setup.options(s)[0].cmd,s.active).state;
  assert.throws(()=>setup.apply(s,{type:'setup-dwelling',id:'witches0'},s.active));
});
