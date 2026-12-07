'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const rules=require('../slices/frontier-v2/classic-halfling.js');
const cells=[['A','swamp'],['B','desert'],['C','lakes'],['D','plains'],['E','mountains'],['F','plains','cultists']];
const setup=()=>({board:cells.map(([id,terrain,owner])=>({id,terrain,owner:owner||null,building:owner?'dwelling':null})),
  halflingWorks:{remaining:3,used:[],homes:[],digging:true}});
const reach=new Map(['A','B','C','D','F'].map(id=>[id,0]));
const list=s=>rules.options(s,reach,true);
function use(s,id,terrain,count){
  const choice=list(s).find(o=>o.cmd.type==='halfling-dig' && o.cmd.id===id && o.cmd.terrain===terrain && o.cmd.count===count);
  assert.ok(choice);return {...s,...rules.dig(s,choice.cmd)};
}
test('one immediate dwelling can follow several free transformations, but may never extend reach or spend extra workers',()=>{
  let s=setup();
  assert.ok(list(s).some(o=>o.cmd.type==='halfling-build' && o.cmd.id==='D'));
  const initial=s;s=use(s,'A','plains',1);
  assert.equal(initial.board[0].terrain,'swamp');assert.equal(s.halflingWorks.remaining,2);
  assert.ok(!list(s).some(o=>o.cmd.type==='halfling-build' && o.cmd.id==='D'));
  s=use(s,'C','plains',2);
  assert.deepEqual(s.halflingWorks.homes,['A','C']);assert.equal(s.halflingWorks.remaining,0);
  assert.deepEqual(list(s).map(o=>o.cmd.type),['halfling-build','halfling-build','halfling-finish']);
  assert.deepEqual(rules.options(s,reach,false).map(o=>o.cmd.type),['halfling-finish']);
});
test('a partial second transformation ends digging; original home may dig outward, but cannot be passed on the way',()=>{
  let s=use(setup(),'B','plains',1);
  assert.ok(list(s).every(o=>o.cmd.type!=='halfling-dig' || !['B','E','F'].includes(o.cmd.id)));
  s=use(s,'C','forest',1);assert.equal(s.halflingWorks.digging,false);
  assert.deepEqual(list(s).map(o=>o.cmd.type),['halfling-build','halfling-finish']);
  assert.ok(list(setup()).some(o=>o.cmd.type==='halfling-dig' && o.cmd.id==='D'));
  assert.ok(!list(setup()).some(o=>o.cmd.id==='A' && o.cmd.terrain==='desert' && o.cmd.count===2));
});
