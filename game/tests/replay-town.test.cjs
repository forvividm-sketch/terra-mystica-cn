'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const model=require('../slices/frontier-v2/model.js');

const order=['witches','engineers'],pass={type:'pass'},decline={type:'leech',accept:false};
const lead=[{type:'build',id:'B3'},pass,{type:'build',id:'C4'},decline,
  {type:'upgrade',id:'B3'},{type:'upgrade',id:'C4',after:true},decline,{type:'finish'},pass,pass,pass];
const town={type:'town',id:'town-coins'};
const pack=(version,actions)=>JSON.stringify({version,scenario:'frontier-two-rounds',order,actions});
// Frozen under the shipped v6 model: the four connected structures have seven power from move 6.
const checkpoints=[
  [6,'offer','288e548d8714838726745f51b4f7c5eb60102b3dfd14c564bd4bb9837eb984a6'],
  [7,'after','92481b630fbf7e6ba2cec93daf7f8b7387a46577821e3c22fbf035944597f332'],
  [9,'action','2a67dd79cfda553c16cffc17ba819da294cdd6564f0272f0965d3f10ba8c2b3a'],
  [11,'done','e818f29db1fed9ac749e642365e552348882975ed8b2c6f7348d195fa0e49880']
];
function digest(s){
  const p=s.order.map(id=>{const x=s.players[id];
    return [id,x.coins,x.workers,x.priests,x.vp,x.bowls,x.passed,x.cult,x.favors,x.favorActionUsed];});
  const fields=[s.round,s.phase,s.active,s.starter,s.firstPass,s.offer,s.queue,s.afterRequested,s.pendingFavor,
    s.usedPower,s.cultOrders,s.bridges,s.board.map(h=>[h.id,h.terrain,h.owner,h.building]),p,s.actions,s.log];
  return createHash('sha256').update(JSON.stringify(fields)).digest('hex');
}
for(const [n,phase,hash] of checkpoints)test('frozen v6 closing-town history at move '+n,()=>{
  const s=model.decode(pack(6,lead.slice(0,n)));
  assert.equal(digest(s),hash);
  assert.equal(s.phase,phase);
  assert.equal(s.towns,null);
  assert.equal(JSON.parse(model.encode(s)).version,6);
  assert.deepEqual(model.decode(model.encode(s)),s);
});
test('undo and continued play keep the original rules; v7 games must resolve the town',()=>{
  const s=model.decode(pack(6,lead.slice(0,6)));
  const undoStart=model.replayStart(s);
  const rebuilt=lead.slice(0,6).reduce((x,c)=>model.dispatch(x,c),undoStart);
  assert.deepEqual(rebuilt,s);
  const finished=lead.slice(6).reduce((x,c)=>model.dispatch(x,c),rebuilt);
  assert.equal(digest(finished),checkpoints[3][2]);
  assert.deepEqual(model.decode(model.encode(finished)),finished);
  const v7=model.decode(pack(7,lead.slice(0,7)));
  assert.equal(v7.phase,'town');
  assert.deepEqual(model.replayStart(v7),model.decode(pack(7,[])));
  assert.throws(()=>model.decode(pack(7,lead)));
  for(const version of [2,3,4,5,6])assert.throws(()=>model.decode(pack(version,[...lead.slice(0,7),town])));
  const claimed=model.dispatch(v7,town);
  assert.equal(claimed.phase,'after');
  assert.equal(claimed.players.witches.vp,36);
  assert.deepEqual(model.decode(model.encode(claimed)),claimed);
});
