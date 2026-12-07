'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const opts=require('../slices/frontier-v2/fire-ice-options.js');
const base=require('../slices/frontier-v2/classic-map.js'), game=require('../slices/frontier-v2/model.js');
function geometry(board,bridges=[]){
  const distance=(a,b)=>Math.max(Math.abs(a.q-b.q),Math.abs(a.r-b.r),Math.abs(a.q+a.r-b.q-b.r));
  const adj=new Map(board.map(a=>[a.id,board.filter(b=>distance(a,b)===1)]));
  for(const {a,b} of bridges){adj.get(a).push(board.find(h=>h.id===b));adj.get(b).push(board.find(h=>h.id===a));}
  return adj;
}
// F01 pp. 3-4, including the mermaid town across B3 and the three disconnected green houses.
function printedExample(){
  const pieces={witches:'A3 A10 B9 C7 C9 D1 E11 F2 F10 G8 G10 H7 I6 I7',
    mermaids:'A4 A8 A11 C3 C11 D2 D3 D7 E4 E5 H2',giants:'A5 A6 B5 C5 D6 E6 E7',
    fakirs:'B8 B12 D9 D11 E8 F5 F6 G6 H3 I4 I5'};
  const s={order:Object.keys(pieces),board:base.board(),bridges:[],towns:[{owner:'mermaids',river:'B3'}],
    players:{witches:{shipping:2},mermaids:{shipping:4},giants:{shipping:1},fakirs:{shipping:null}}};
  const byId=new Map(s.board.map(h=>[h.id,h]));
  for(const [id,list] of Object.entries(pieces))for(const key of list.split(' '))Object.assign(byId.get(key),{owner:id,building:'dwelling'});
  for(const key of ['C5','G8','D2','I4'])byId.get(key).building='stronghold';
  for(const key of ['C9','E7'])byId.get(key).building='sanctuary';
  return s;
}
test('four final tiles reproduce the same four-way board in the publisher examples',()=>{
  const s=printedExample(),before=structuredClone(s);
  const calculate=k=>opts.score(s,k,game.shippingReach,geometry);
  assert.deepEqual(calculate('distance').awards,{mermaids:15,fakirs:15,witches:6,giants:0});
  assert.deepEqual(calculate('stronghold-sanctuary').values,{mermaids:0,fakirs:0,witches:4,giants:3});
  assert.deepEqual(calculate('outposts').awards,{mermaids:12,fakirs:12,witches:12,giants:0});
  assert.deepEqual(calculate('settlements').values,{mermaids:6,fakirs:7,witches:4,giants:2});
  assert.deepEqual(s,before);
});
test('a bridge joins two settlements even if the scoring faction did not build the bridge',()=>{
  const s=printedExample();
  s.board=base.board().map(c=>c.id==='A3'||c.id==='C3'?{...c,owner:'witches',building:'dwelling'}:c);
  s.bridges=[];s.towns=[];
  assert.equal(opts.score(s,'settlements',game.shippingReach,geometry).values.witches,2);
  s.bridges=[{a:'A3',b:'C3',owner:'giants'}];
  assert.equal(opts.score(s,'settlements',game.shippingReach,geometry).values.witches,1);
});
test('scoring tile draw is reproducible and separate from the deck; pass order option preserves seating',()=>{
  const keys=new Set(Array.from({length:80},(_,seed)=>opts.drawTile(seed)));
  assert.deepEqual([...keys].sort(),Object.keys(opts.tiles).sort());
  assert.equal(opts.drawTile(0xffffffff),opts.drawTile(0xffffffff));
  assert.throws(()=>opts.drawTile(-1));assert.throws(()=>opts.drawTile('42'));
  const seats=['a','b','c','d'],passed=['c','b','a','d'];
  assert.deepEqual(opts.nextOrder(seats,passed,true),passed);
  assert.deepEqual(opts.nextOrder(seats,passed,false),['c','d','a','b']);
  assert.deepEqual(seats,['a','b','c','d']);
  assert.throws(()=>opts.nextOrder(seats,['c','b','c','a'],true));
});
