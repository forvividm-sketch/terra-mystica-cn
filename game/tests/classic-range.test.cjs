const test=require('node:test');
const assert=require('node:assert/strict');
const original=require('../slices/frontier-v2/classic-map.js');
const R=require('../slices/frontier-v2/classic-range.js');
function state(id,home){
  const s={board:original.board(),bridges:[],players:{[id]:{workers:0,priests:0}}};
  Object.assign(s.board.find(h=>h.id===home),{owner:id,building:'dwelling'});
  return s;
}
test('original terrain, occupied land and rivers may be jumped, but no river is a destination',()=>{
  const s=state('dwarves','A2');
  Object.assign(s.board.find(h=>h.id==='A3'),{owner:'witches',building:'sanctuary'});
  const range=R.reach(s,'dwarves');
  assert.equal(range.get('A4'),2,'can pass over a hostile structure');
  assert.equal(range.get('C3'),2,'can pass over river');
  assert.equal(range.get('B4'),undefined,'outside radius 2');
  assert.equal(range.get('A3'),undefined,'an adjacent space is never a paid jump');
  assert.ok([...range.keys()].every(id=>!s.board.some(h=>h.id===id&&h.terrain==='river')));
});
test('original B1 to C3 is a bent two-edge path; a vacant bridgehead cannot become a springboard',()=>{
  const s=state('fakirs','B1');
  s.bridges=[{a:'B1',b:'C3',owner:'fakirs'}];
  assert.equal(R.reach(s,'fakirs').get('C3'),2,'raw geometry; bridge connectivity is checked separately');
  assert.ok(!R.reach(s,'fakirs').has('D3'),'C3 does not extend the range');
  assert.deepEqual([...R.reach(s,'fakirs',[s.board.find(h=>h.id==='C3')])],[]);
  const f=s.board.find(h=>h.id==='B1');
  f.building='stronghold';
  assert.equal(R.reach(s,'fakirs').get('D3'),3);
  assert.equal(R.reach(s,'fakirs',[f],false).has('D3'),false);
});
test('payment quotes the surcharge alone, and only construction of the stronghold changes it',()=>{
  for(const id of ['dwarves','fakirs']){
    const s=state(id,id==='dwarves'?'A2':'A5'),p=s.players[id];
    const workers=id==='dwarves'?2:0,priests=id==='fakirs'?1:0;
    assert.deepEqual(R.payment(s,id),{workers,priests,vp:4,affordable:false});
    p.workers=1;
    assert.equal(R.payment(s,id).affordable,false);
    s.board.find(h=>h.owner===id).building='stronghold';
    assert.deepEqual(R.payment(s,id),{workers:workers?1:0,priests,vp:4,affordable:id==='dwarves'});
    p.priests=1;
    assert.equal(R.payment(s,id).affordable,true);
  }
  const normal=state('witches','A3');
  assert.deepEqual([...R.reach(normal,'witches')],[]);
  assert.equal(R.payment(normal,'witches'),null);
});
test('single-origin scoring reaches a chain one building at a time, independently of payment',()=>{
  const s=state('dwarves','A2');
  const byId=new Map(s.board.map(h=>[h.id,h]));
  Object.assign(byId.get('A4'),{owner:'dwarves',building:'temple'});
  Object.assign(byId.get('A6'),{owner:'dwarves',building:'dwelling'});
  assert.equal(R.payment(s,'dwarves').affordable,false);
  const first=R.reach(s,'dwarves',[byId.get('A2')]);
  assert.equal(first.get('A4'),2);
  assert.ok(!first.has('A6'));
  assert.equal(R.reach(s,'dwarves',[byId.get('A4')]).get('A6'),2);
  assert.deepEqual(s.players.dwarves,{workers:0,priests:0});
});
