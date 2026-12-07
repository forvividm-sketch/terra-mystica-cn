'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const g=require('../slices/frontier-v2/model.js');

test('engineers build a complete crossing in play and score it on each pass, including the last',()=>{
  let s=g.initial();
  const pass={type:'pass'};
  function move(cmd){
    s=g.dispatch(s,cmd);
    while(s.phase==='offer')s=g.dispatch(s,{type:'leech',accept:false});
    assert.deepEqual(g.decode(g.encode(s)),s);
  }
  move(pass);
  move({type:'transform',id:'C4',terrain:'mountains',build:true});
  move(g.plans(s,'bridge').find(plan=>plan.cmd.a==='B5' && plan.cmd.b==='C4').cmd);
  move({type:'build',id:'B5'});
  move({type:'upgrade',id:'C4'});
  assert.equal(g.bridgePassPoints(s,'engineers'),0);
  move(g.economy(s).find(o=>o.legal && o.cmd.id==='workers').cmd);
  move({type:'stronghold',id:'C4'});
  assert.equal(g.bridgePassPoints(s,'engineers'),3);
  assert.equal(s.phase,'town');
  move({type:'town',id:'town-workers'});
  const before=s.players.engineers.vp;
  move(pass);
  assert.equal(s.round,2);
  assert.equal(s.players.engineers.vp,before+3);
  move(pass);move(pass);
  assert.equal(s.phase,'done');assert.equal(s.players.engineers.vp,before+6);
});
