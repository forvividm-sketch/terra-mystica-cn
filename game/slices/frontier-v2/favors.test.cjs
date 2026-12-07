'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const f=require('./favors.js');
const player=(id='witches')=>({cult:f.initialCult(id),favors:[],bowls:[3,2,7]});
const charge=(p,n)=>{
  const [i,ii,iii]=p.bowls, a=Math.min(i,n), b=Math.min(ii+a,n-a);
  return [i-a,ii+a-b,iii+b];
};
test('classic supply has four unique triple advances and three copies of every ability',()=>{
  assert.equal(Object.keys(f.catalog).length,12);
  assert.equal(Object.values(f.catalog).reduce((n,t)=>n+t.copies,0),28);
  assert.equal(f.catalog['favor-air-3'].copies,1);
  const players=Object.fromEntries(['witches','engineers','desert','lakes'].map(id=>[id,player(id)]));
  players.engineers.favors=['favor-air-3','favor-water-1'];
  players.desert.favors=['favor-water-1'];
  players.lakes.favors=['favor-water-1'];
  players.witches.favors=['favor-earth-2'];
  const available=f.available({players},'witches');
  for(const unavailable of ['favor-air-3','favor-water-1','favor-earth-2']) assert.ok(!available.includes(unavailable));
  assert.ok(available.includes('favor-fire-2'));
});
test('cult tracks start on printed faction values and threshold power is cumulative, never retroactive',()=>{
  assert.deepEqual(f.initialCult('lakes'),{fire:1,water:1,earth:1,air:1});
  assert.deepEqual(f.initialCult('desert'),{fire:1,water:0,earth:1,air:0});
  const p=player(), first=f.gain(p,'favor-air-3',charge);
  assert.equal(first.cult.air,5);assert.deepEqual(first.bowls,[0,5,7]);
  assert.deepEqual(p,player());assert.deepEqual(first.favors,['favor-air-3']);
  assert.throws(()=>f.gain(first,'favor-air-3',charge));
  const next=f.advanceCult(first,'air',3,charge);
  assert.equal(next.cult.air,8);assert.deepEqual(next.bowls,[0,3,9]);
  const final=f.advanceCult(next,'air',3,charge); // No town key in the practice scenario.
  assert.equal(final.cult.air,9);assert.deepEqual(final.bowls,next.bowls);
});
test('favor rewards distinguish acquiring a tile, producing income, constructing, and passing',()=>{
  const p={...player(),favors:['favor-fire-1','favor-earth-2','favor-air-2','favor-water-1','favor-earth-1','favor-air-1']};
  assert.deepEqual(f.extraIncome(p),{coins:3,workers:1,power:5});
  assert.equal(f.buildPoints(p,'trading-post'),3);
  assert.equal(f.buildPoints(p,'dwelling'),2);
  assert.equal(f.buildPoints(p,'temple'),0);
  assert.deepEqual([0,1,2,3,4].map(n=>f.passPoints(p,n)),[0,2,3,3,4]);
  assert.equal(f.passPoints(player(),4),0);
});
