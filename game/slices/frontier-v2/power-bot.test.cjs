'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const game=require('./model.js');

test('both levels can turn a spare priest and four coins into end-round shipping points',()=>{
  const s=game.initial();
  s.round=2;
  for(const hex of s.board) if(!hex.owner && hex.terrain==='forest') hex.terrain='desert';
  Object.assign(s.players.witches,{coins:4,workers:0,priests:1,bowls:[12,0,0]});
  for(const difficulty of ['easy','standard']) {
    const cmd=game.computer(s,difficulty);
    assert.deepEqual(cmd,{type:'shipping'});
    const next=game.dispatch(s,cmd,'witches');
    assert.equal(next.players.witches.shipping,1);
    assert.equal(next.players.witches.vp,s.players.witches.vp+2);
  }
});

function position(resources) {
  const s=game.initial();
  Object.assign(s.players.witches,resources);
  return s;
}

test('both levels can choose the digging track instead of shipping when expansion is unaffordable',()=>{
  const s=position({coins:5,workers:2,priests:1,bowls:[12,0,0]});
  for(const h of s.board) if(!h.owner && h.terrain!=='river')h.terrain='desert';
  for(const level of ['easy','standard']){
    const cmd=game.computer(s,level);assert.deepEqual(cmd,{type:'dig-rate'});
    const p=game.dispatch(s,cmd).players.witches;
    assert.deepEqual([p.digRate,p.shipping,p.workers,p.coins,p.priests,p.vp],[2,0,0,0,0,26]);
  }
});

test('spends power to fund a scoring trade instead of passing without coins',()=>{
  const s=position({coins:0,workers:2,priests:0,bowls:[6,2,4]});
  assert.deepEqual(game.computer(s,'standard'),{type:'power',id:'coins'});
  const next=game.dispatch(s,game.computer(s,'standard'),'witches');
  assert.equal(next.players.witches.coins,7);
  assert.equal(game.actor(next),'engineers');
});

test('a spare priest can fund a scoring dwelling without spending power or the turn',()=>{
  const s=position({workers:0,priests:1,coins:2,bowls:[8,4,0]});
  s.round=2;
  const cmd=game.computer(s,'standard');
  assert.deepEqual(cmd,{type:'convert',id:'priest-worker'});
  const next=game.dispatch(s,cmd,'witches');
  assert.equal(game.actor(next),'witches');
  assert.equal(game.computer(next,'standard').type,'build');
});

test('standard leech choice depends on usable power, VP price and open actions',()=>{
  const s=game.dispatch(game.initial(),{type:'build',id:'C4'},'witches');
  const p=s.players.engineers;
  p.bowls=[0,10,2];p.coins=0;
  s.offer={...s.offer,amount:2,cost:1};
  assert.deepEqual(game.computer(s,'standard'),{type:'leech',accept:true});
  p.bowls=[0,7,5];
  assert.deepEqual(game.computer(s,'standard'),{type:'leech',accept:false});
});
