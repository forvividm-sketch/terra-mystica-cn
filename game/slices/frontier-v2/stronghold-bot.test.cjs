'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),g=require('./model.js');

test('both difficulties take a free flight and consume the once-per-round action',()=>{
  let s=g.initial();
  for(const cmd of [{type:'upgrade',id:'B2'},{type:'pass'},{type:'stronghold',id:'B2'}])s=g.dispatch(s,cmd);
  for(const level of ['easy','standard']){
    const cmd=g.computer(s,level);assert.equal(cmd.type,'witch-flight');
    const n=g.dispatch(s,cmd);assert.equal(n.players.witches.flightUsed,true);
    assert.equal(n.players.witches.workers,s.players.witches.workers);
  }
});

test('standard engineers can choose a stronghold when a completed bridge can pay at both passes',()=>{
  const s=g.initial(['engineers','witches']);
  s.board.find(h=>h.id==='D4').building='trading-post';
  for(const id of ['B5','C4'])Object.assign(s.board.find(h=>h.id===id),{owner:'engineers',building:'dwelling',terrain:'mountains'});
  s.bridges=[{owner:'engineers',a:'B5',b:'C4'}];
  const cmd=g.computer(s,'standard');assert.deepEqual(cmd,{type:'stronghold',id:'D4'});
  assert.equal(g.bridgePassPoints(g.dispatch(s,cmd),'engineers'),3);
});
