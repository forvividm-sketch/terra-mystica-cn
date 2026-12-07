'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const model=require('../slices/frontier-v2/model.js');

const order=['witches','engineers'];
const pack=(version,actions)=>JSON.stringify({version,scenario:'frontier-two-rounds',order,actions});
const lead=[
  {type:'build',id:'C4'},{type:'leech',accept:true},{type:'upgrade',id:'D4'},
  {type:'leech',accept:false},{type:'pass'},{type:'temple',id:'D4',after:true},
  {type:'leech',accept:true},{type:'favor',id:'favor-water-2'},{type:'finish'},
  {type:'favor-action',id:'earth'},{type:'pass'}
];
// Recorded with the shipped v5 engine. Include holdings, payment, quotes in the log and the pending responder.
const checkpoints=[
  [6,'offer','a8402e0877094f570e6bfb4c4555cea8b3cf4c778504bbed9a95b4735b8c8671'],
  [7,'favor','04387732055f4d4cc486942f9cacbb601f720230f35a5d3e4769d5eac722306f'],
  [8,'after','6d6f14141cd55a38db7cfc14e2b3a00a742052deccc93836bca40d9161b32825'],
  [11,'action','c57394a9cd0371f0c79d6f4cb0b494b1a0fe00bd125baa08a40fc84d0148d558']
];
function digest(s) {
  const p=s.order.map(id=>{const x=s.players[id];
    return [id,x.coins,x.workers,x.priests,x.vp,x.bowls,x.passed,x.cult,x.favors,x.favorActionUsed];});
  const fields=[s.round,s.phase,s.active,s.starter,s.firstPass,s.afterRequested,s.pendingFavor,s.offer,s.queue,
    s.board.map(h=>[h.id,h.owner,h.building,h.terrain]),p,s.actions,s.log];
  return createHash('sha256').update(JSON.stringify(fields)).digest('hex');
}
for(const [n,phase,hash] of checkpoints) test('frozen v5 temple/favor history at move '+n,()=>{
  const s=model.decode(pack(5,lead.slice(0,n)));
  assert.equal(digest(s),hash);
  assert.equal(s.phase,phase);
  assert.equal(Object.values(s.cultOrders).flat().filter(Boolean).length,0);
  assert.deepEqual(model.decode(model.encode(s)),s);
});
test('a v5 continuation may occupy a slot and another seat may return a priest, but never through a v5 header',()=>{
  const permanent={type:'send-priest',id:'air',slot:0,after:true};
  const returned={type:'send-priest',id:'air',slot:'return'};
  const before=model.decode(pack(5,lead));
  const s=model.dispatch(before,permanent);
  assert.equal(s.phase,'after');
  assert.equal(s.cultOrders.air[0],'witches');
  assert.equal(model.priestSupply(s,'witches'),model.priestSupply(before,'witches'));
  assert.deepEqual(model.decode(model.encode(s)),s);
  const next=model.dispatch(s,{type:'finish'}), end=model.dispatch(next,returned);
  assert.deepEqual(end.cultOrders,s.cultOrders);
  assert.equal(end.players.engineers.priests,0);
  assert.equal(model.priestSupply(end,'engineers'),7);
  assert.deepEqual(model.decode(pack(6,[...lead,permanent,{type:'finish'},returned])),end);
  assert.throws(()=>model.decode(pack(5,[...lead,permanent])));
  assert.throws(()=>model.decode(pack(5,[...lead,returned])));
  assert.throws(()=>model.decode(pack(6,[...lead,permanent,{type:'finish'},{type:'send-priest',id:'air',slot:0}])));
  assert.throws(()=>model.decode(pack(6,[...lead,{...permanent,owner:'engineers'}])));
});
