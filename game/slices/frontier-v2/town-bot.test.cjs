'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const game=require('./model.js');
test('standard prefers the sanctuary that completes a three-building town to expanding elsewhere',()=>{
  const s=game.initial();
  for(const id of ['B2','B3'])Object.assign(s.board.find(h=>h.id===id),{owner:'witches',building:'trading-post'});
  const cmd=game.computer(s,'standard');
  assert.deepEqual(cmd,{type:'sanctuary',id:'C3'});
  const next=game.dispatch(s,cmd);
  assert.deepEqual(new Set(next.towns[0].cells),new Set(['B2','B3','C3']));
  assert.equal(next.players.witches.keys,1);
});
test('standard sees an immediate town beyond the bridge even with a scoring trade available',()=>{
  const s=game.initial(), who='witches';
  const occupied=(id,b)=>Object.assign(s.board.find(h=>h.id===id),{owner:who,terrain:'forest',building:b});
  occupied('B2','trading-post');occupied('B3','dwelling');occupied('A5','temple');
  const cmd=game.computer(s,'standard');
  assert.equal(cmd.type,'spatial');assert.equal(cmd.id,'bridge');
  const next=game.dispatch(s,cmd);
  assert.equal(next.phase,'town');
  assert.deepEqual(new Set(next.towns[0].cells),new Set(['B2','B3','C3','A5']));
});
test('standard upgrades in a non-trade scoring round when it is worth an entire town',()=>{
  const s=game.initial();s.round=2;
  for(const [id,building] of [['C4','trading-post'],['B3','dwelling']]){
    Object.assign(s.board.find(h=>h.id===id),{owner:'witches',building});
  }
  // Four buildings worth six power, so a trading-post upgrade qualifies; another dwelling can too.
  const cmd=game.computer(s,'standard'), next=game.dispatch(s,cmd);
  assert.equal(next.towns.length,1);
});
