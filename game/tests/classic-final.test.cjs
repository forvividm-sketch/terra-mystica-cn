'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const rules=require('../slices/frontier-v2/classic-final.js'),g=require('../slices/frontier-v2/model.js');
test('split occupied scoring places before rounding; zero cult progress receives nothing',()=>{
  assert.deepEqual(rules.awards({a:9,b:9,c:9,d:9,e:0},[8,4,2]),{a:3,b:3,c:3,d:3,e:0});
  assert.deepEqual(rules.awards({a:8,b:6,c:6,d:6},[18,12,6]),{a:18,b:6,c:6,d:6});
});
test('only the largest network counts; a building on each bank can chain separate shipping legs',()=>{
  const s=g.initial(), p=s.players.witches;
  s.board=['forest','river','forest','river','forest','desert','forest'].map((terrain,q)=>({
    terrain,q,r:0,id:String(q),owner:terrain==='forest'?'witches':null,building:terrain==='forest'?'dwelling':null}));
  assert.equal(rules.largest(s,'witches',g.shippingReach),1);
  p.shipping=1;assert.equal(rules.largest(s,'witches',g.shippingReach),3);
  s.board[2].owner=null;s.board[2].building=null;
  assert.equal(rules.largest(s,'witches',g.shippingReach),1);
  p.shipping=0;s.bridges=[{a:'0',b:'4',owner:'witches'}];
  assert.equal(rules.largest(s,'witches',g.shippingReach),2);
});
test('final ledger optimizes legal resource conversion, awards each cult separately, and keeps tied winners',()=>{
  const s=g.initial();
  for(const p of Object.values(s.players))Object.assign(p,{vp:20,cult:{fire:4,water:0,earth:1,air:2},
    coins:2,workers:1,priests:1,bowls:[3,5,4]});
  const snapshot=structuredClone(s), ledger=rules.score(s,g.shippingReach);
  assert.deepEqual(s,snapshot);
  for(const id of s.order){
    const row=ledger.seats[id];
    assert.deepEqual(row.cults,{fire:6,water:0,earth:6,air:6});
    assert.deepEqual([row.area,row.size,row.coinValue,row.resources,row.total],[15,2,10,3,56]);
  }
  assert.deepEqual(ledger.winners,s.order);
});
