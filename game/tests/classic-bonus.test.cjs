'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const b=require('../slices/frontier-v2/classic-bonus.js');
const pool=['bonus-treasury','bonus-passage','bonus-spade','bonus-dwelling','bonus-trading'],order=['witches','engineers'];
test('bonus draft and exchange conserve tiles and award the pile to the taker',()=>{
  let s=b.create(pool,order);
  assert.throws(()=>b.create(pool.concat(pool[0]),order));
  s=b.take(s,'engineers',pool[0]).bonus;s=b.take(s,'witches',pool[3]).bonus;
  s=b.seedCoins(s);assert.equal(s.coins[pool[0]],0);assert.equal(s.coins[pool[1]],1);
  assert.deepEqual(b.available(s,'witches'),[pool[1],pool[2],pool[4]]);
  assert.throws(()=>b.take(s,'witches',pool[3]));
  const next=b.take(s,'witches',pool[1]);assert.equal(next.coins,1);assert.equal(next.bonus.coins[pool[1]],0);
  assert.equal(s.held.witches,pool[3]);assert.equal(next.bonus.held.witches,pool[1]);
  assert.ok(b.available(next.bonus,'engineers').includes(pool[3]));
  const kept=b.seedCoins(next.bonus);assert.equal(kept.coins[pool[2]],2);
  assert.equal(b.returnCard(kept,'witches').held.witches,null);
});
test('pass scores use actual buildings or permanent shipping and each income is separate',()=>{
  const board=[['dwelling',2],['trading-post',3],['stronghold',1],['sanctuary',1]].flatMap(([building,n])=>
    Array.from({length:n},()=>({owner:'witches',building})));
  for(const [id,expected] of [['bonus-dwelling',2],['bonus-trading',6],['bonus-monument',8],['bonus-voyage',6]]){
    const bonus={held:{witches:id}};
    assert.equal(b.passPoints(bonus,'witches',board,2),expected);
  }
  assert.deepEqual(b.income({held:{witches:'bonus-labour'}},'witches'),{workers:1,power:3,coins:0,priests:0});
});
test('fixed classic draft always leaves three cards and uses the original art names',()=>{
  const rules=require('../slices/frontier-v2/classic-bonus.js');
  for(let n=2;n<=5;n++){
    const seats=Array.from({length:n},(_,i)=>'p'+i);
    const pool=rules.fixed(seats);
    assert.equal(rules.create(pool,seats).pool.length,n+3);
    for(const id of ['bonus-passage','bonus-spade','bonus-cult'])assert.ok(pool.includes(id));
    assert.equal(rules.name('bonus-cult'),'朝礼令卷');
  }
});
