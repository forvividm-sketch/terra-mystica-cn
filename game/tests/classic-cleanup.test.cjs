'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {options}=require('../slices/frontier-v2/classic-cleanup.js');
const h=(id,terrain,owner=null)=>({id,terrain,owner});
const s={board:[h('A','lakes'),h('B','plains'),h('C','forest'),h('D','river'),h('E','plains','engineers'),
  h('F','desert'),h('G','swamp')],cleanup:{used:['G']}};
const near=new Map(['A','B','C','D','E','G'].map(id=>[id,1]));
test('cult spades can split over non-home tiles, never cross home or reach by temporary shipping',()=>{
  const cmds=options(s,'witches',2,near,'forest').map(o=>o.cmd);
  assert.deepEqual(cmds.filter(c=>c.id==='A').map(c=>[c.terrain,c.count]).sort(),[['forest',1],['plains',2],['swamp',1]]);
  assert.equal(cmds.filter(c=>c.id==='B').length,4);
  assert.deepEqual(cmds.filter(c=>c.id==='C').map(c=>[c.terrain,c.count]).sort(),
    [['lakes',1],['mountains',1],['swamp',2],['wasteland',2]]);
  assert.ok(cmds.every(c=>c.type==='cult-spade-forfeit' || 'ABC'.includes(c.id) && !c.build && !c.burn));
  assert.ok(cmds.some(c=>c.type==='cult-spade-forfeit'));
  assert.deepEqual(options(s,'witches',1,new Map(),'forest').map(o=>o.cmd),[{type:'cult-spade-forfeit'}]);
});
