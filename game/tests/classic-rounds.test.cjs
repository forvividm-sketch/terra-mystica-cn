'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const r=require('../slices/frontier-v2/classic-rounds.js'),g=require('../slices/frontier-v2/model.js');
test('fixed training draw has six unique base tiles and no late spade scoring',()=>{
  assert.equal(new Set(r.fixed).size,6);
  assert.ok(r.fixed.every(id=>r.tiles[id] && id!=='round-temple'));
  assert.ok(!r.fixed.slice(4).includes('round-spade-earth'));
});
test('the monument scores either large building; temple erratum only scores a temple',()=>{
  const s={roundTiles:['round-monument-fire','round-temple','round-spade-earth'],round:1};
  for(const b of ['sanctuary','stronghold'])assert.equal(r.points(s,b),5);
  s.round=2;assert.equal(r.points(s,'temple'),4);assert.equal(r.points(s,'dwelling'),0);
  s.round=3;assert.equal(r.points(s,'spade',2),4);assert.equal(r.points(s,'sandstorm'),0);
});
test('round-end cult thresholds pay complete multiples and round six always skips the bonus',()=>{
  const s=g.initial(),id='witches';s.roundTiles=['round-trading-water','round-temple',...r.fixed.slice(0,4)];
  s.players[id].cult.water=9;assert.deepEqual(r.reward(s,id),{resource:'spades',count:2});
  s.cultOrders.air[1]=id;s.cultOrders.fire[0]=id;s.round=2;
  assert.deepEqual(r.reward(s,id),{resource:'coins',count:4});
  s.round=6;s.players[id].cult.water=10;assert.equal(r.reward(s,id),null);
});
