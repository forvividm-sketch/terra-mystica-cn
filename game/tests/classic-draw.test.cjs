'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {draw}=require('../slices/frontier-v2/classic-draw.js');
test('explicit printings draw only their physical cards and never disturb an older deal',()=>{
  const order=['mermaids','halflings','giants','darklings','dwarves'];
  const originalRounds=new Set(),originalScrolls=new Set();
  for(let seed=0;seed<100;seed++){
    const e=draw(order,seed,'early'),v=draw(order,seed,'v3');assert.deepEqual(v,draw(order,seed));
    assert.equal(e.bonusPool.length,8);assert.equal(new Set(e.roundTiles).size,6);
    assert.ok(!e.roundTiles.slice(-2).includes('round-spade-earth'));
    e.roundTiles.forEach(k=>originalRounds.add(k));e.bonusPool.forEach(k=>originalScrolls.add(k));
  }
  assert.equal(originalRounds.size,8);assert.equal(originalScrolls.size,9);
  assert.ok(!originalRounds.has('round-temple'));assert.ok(!originalScrolls.has('bonus-voyage'));
  for(const invalid of ['extra',null,4])assert.throws(()=>draw(order,1,invalid));
});
test('future additions to the catalog cannot change saved deal 3',()=>{
  assert.deepEqual(draw(['witches','engineers'],3),{
    roundTiles:['round-trading-air','round-monument-fire','round-town-earth','round-dwelling-fire','round-temple','round-monument-air'],
    bonusPool:['bonus-priest','bonus-cult','bonus-voyage','bonus-passage','bonus-treasury']});
});
test('deals match the table size, keep scoring spades out of the last two slots and survive replay',()=>{
  const allRound=new Set(),allBonus=new Set(),deals=new Set();
  for(let seed=0;seed<250;seed++){
    const order=Array.from({length:2+seed%4},(_,i)=>i);
    const deal=draw(order,seed);
    assert.deepEqual(draw(order,seed),deal);
    assert.equal(new Set(deal.roundTiles).size,6);
    assert.equal(new Set(deal.bonusPool).size,order.length+3);
    assert.ok(!deal.roundTiles.slice(-2).includes('round-spade-earth'));
    deal.roundTiles.forEach(t=>allRound.add(t));deal.bonusPool.forEach(t=>allBonus.add(t));
    deals.add(deal.roundTiles.join(':'));
  }
  assert.equal(allRound.size,9);assert.equal(allBonus.size,10);assert.ok(deals.size>200);
  assert.deepEqual(draw([0,1],0xffffffff),draw([1,2],0xffffffff));
  for(const v of [-1,1.2,2**32,null,'7',undefined])assert.throws(()=>draw([0,1],v));
  assert.throws(()=>draw([0],1));assert.throws(()=>draw([0,1,2,3,4,5],1));
});
