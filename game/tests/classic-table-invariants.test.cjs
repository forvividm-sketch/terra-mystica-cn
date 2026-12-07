'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const g=require('../slices/frontier-v2/model.js');
const limits={dwelling:8,'trading-post':4,temple:3,sanctuary:1,stronghold:1};
function verify(s){
  assert.ok(s.round>=1 && s.round<=6);
  assert.ok(s.phase==='done'?g.actor(s)===null:s.order.includes(g.actor(s)));
  const held=Object.values(s.bonus.held).filter(Boolean);
  assert.equal(held.length,new Set(held).size);
  for(const id of s.order){
    const p=s.players[id],buildings=s.board.filter(h=>h.owner===id);
    for(const amount of [p.workers,p.coins,p.vp,p.priests,g.priestSupply(s,id),...p.bowls]){
      assert.ok(Number.isSafeInteger(amount) && amount>=0,id+' has invalid stock');
    }
    assert.ok(p.bowls.reduce((sum,x)=>sum+x,0)<=12);
    assert.ok(s.bridges.filter(b=>b.owner===id).length<=3);
    assert.ok(buildings.every(h=>h.terrain===g.factions[id].terrain && Object.hasOwn(limits,h.building)));
    for(const [kind,max] of Object.entries(limits))assert.ok(buildings.filter(h=>h.building===kind).length<=max);
    for(const points of Object.values(p.cult))assert.ok(Number.isInteger(points) && points>=0 && points<=10);
  }
}
test('economies and inventories remain valid through seeded mixed-difficulty games and full replay',()=>{
  const tables=[['alchemists','halflings','giants','engineers','lakes'],['darklings','auren','fakirs','cultists','wasteland']];
  for(const [i,order] of tables.entries()){
    let s=g.initial(order,'classic-base-draw',i?2026:3);verify(s);
    while(s.phase!=='done'){
      const id=g.actor(s),command=g.computer(s,order.indexOf(id)%2?'easy':'standard');
      assert.ok(command);assert.ok(s.actions.length<600);
      s=g.dispatch(s,command,id);verify(s);
    }
    assert.equal(s.round,6);assert.ok(s.finalScore.winners.length);
    assert.deepEqual(g.decode(g.encode(s)),s);
  }
});
