'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const m=require('./model.js');

function blockedHomes(power,land) {
  const s=m.initial();
  s.round=2;
  s.board=s.board.map(h=>!h.owner && h.terrain!=='river' ? {...h,terrain:land} : h);
  Object.assign(s.players.witches,{coins:2,workers:1,priests:0,bowls:[12-power,0,power]});
  return s;
}
for(const [land,power,id] of [['lakes',4,'spade'],['swamp',6,'double-spade']]) {
  test('standard converts a scarce worker into a scoring dwelling via '+id,()=>{
    const s=blockedHomes(power,land), cmd=m.computer(s,'standard');
    const next=m.dispatch(s,cmd,'witches');
    assert.equal(next.usedPower[id],'witches');
    assert.equal(next.players.witches.workers,0);
    assert.equal(next.players.witches.vp,22);
    assert.equal(next.board.filter(h=>h.owner==='witches').length,3);
    assert.deepEqual(m.computer(s,'standard'),cmd);
  });
}

test('standard spends the spare spade to prepare another home terrain',()=>{
  const s=blockedHomes(6,'lakes');
  s.usedPower.spade='engineers';
  const cmd=m.computer(s,'standard');
  assert.equal(cmd.id,'double-spade');
  assert.ok(cmd.second);
  assert.equal(cmd.secondTerrain,'forest');
});

test('standard builds a bridge to reach an otherwise inaccessible home hex',()=>{
  const s=blockedHomes(3,'plains');
  const b=s.board.find(h=>h.id==='B3');
  Object.assign(b,{terrain:'forest',owner:'witches',building:'dwelling'});
  s.board.find(h=>h.id==='A5').terrain='forest';
  assert.ok(!m.options(s).some(o=>o.cmd.type==='build' && o.cmd.id==='A5'));
  const cmd=m.computer(s,'standard'), next=m.dispatch(s,cmd,'witches');
  assert.equal(next.bridges.length,1);
  assert.deepEqual(new Set([next.bridges[0].a,next.bridges[0].b]),new Set(['A5','B3']));
  const follow=m.dispatch(next,{type:'pass'},'engineers');
  assert.ok(m.options(follow).some(o=>o.cmd.type==='build' && o.cmd.id==='A5'));
});
