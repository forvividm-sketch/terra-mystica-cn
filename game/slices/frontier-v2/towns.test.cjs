'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const towns=require('./towns.js'), favors=require('./favors.js');
function board(groups,owner='witches'){
  const s={board:[],towns:[],order:[owner,'engineers'],players:{}}, adj=new Map();
  for(const id of s.order)s.players[id]={vp:20,coins:1,workers:1,priests:0,keys:0,cult:favors.initialCult(id),favors:[],bowls:[1,3,8]};
  for(const group of groups){
    let prev=null;
    for(const b of group) {
      const h={id:'H'+s.board.length,owner,building:b};s.board.push(h);adj.set(h.id,[]);
      if(prev){adj.get(h.id).push(prev);adj.get(prev.id).push(h);}prev=h;
    }
  }
  return {s,adj};
}
const charge=(p,n)=>{const [i,ii,iii]=p.bowls,a=Math.min(i,n),b=Math.min(ii+a,n-a);return [i-a,ii+a-b,iii+b];};
const api={charge,advanceCult:favors.advanceCult,priestSupply:(s,id)=>7-s.players[id].priests};
const city=['temple','trading-post','trading-post','dwelling'];
test('found every independent qualifying component once and retain rights when towns join',()=>{
  const {s,adj}=board([city,city,['dwelling']]);const copy=structuredClone(s);
  const next=towns.reconcile(s,'witches',adj);
  assert.deepEqual(s,copy);assert.equal(next.towns.length,2);
  assert.deepEqual(next.towns.map(t=>t.cells.length),[4,4]);assert.equal(next.players.witches.keys,2);
  assert.equal(next.players.witches.vp,30);assert.equal(towns.reconcile(next,'witches',adj),next);
  for(const id of [0,4]){adj.get('H'+id).push(s.board[8]);adj.get('H8').push(s.board[id]);}
  const merged=towns.reconcile(next,'witches',adj);
  assert.equal(merged.towns.length,2);assert.equal(merged.players.witches.keys,2);
  const cells=merged.towns.flatMap(t=>t.cells);
  assert.equal(new Set(cells).size,9);assert.equal(cells.length,9);
});
test('the fire favor lowers strength, not the number of buildings; all connected buildings belong',()=>{
  const {s,adj}=board([['temple','temple','dwelling','dwelling'],['temple','temple','temple']], 'lakes');
  assert.equal(towns.reconcile(s,'lakes',adj),s);
  s.players.lakes.favors=['favor-fire-2'];
  const next=towns.reconcile(s,'lakes',adj);
  assert.equal(next.towns.length,1);assert.equal(next.towns[0].cells.length,4);
  assert.equal(next.players.lakes.workers,4);
  const all=board([city.concat('dwelling')]);
  assert.equal(towns.reconcile(all.s,'witches',all.adj).towns[0].cells.length,5);
});
test('reserve physical tiles once; the same reward can be claimed twice but not a third time',()=>{
  const {s,adj}=board([city,city,city]);let next=towns.reconcile(s,'witches',adj);
  for(let i=0;i<2;i++) next=towns.reward(next,'witches',{type:'town',id:'town-coins'},api);
  assert.equal(next.players.witches.coins,13);assert.equal(next.players.witches.vp,45);
  assert.ok(!towns.available(next).includes('town-coins'));
  assert.ok(!towns.rewardOptions(next,'witches').some(o=>o.cmd.id==='town-coins'));
});
test('multi-cult town lets the player choose which contested summit to take with one key',()=>{
  const {s,adj}=board([city]);const next=towns.reconcile(s,'witches',adj);
  next.players.witches.cult={fire:9,water:9,earth:9,air:2};
  next.players.engineers.cult.water=10;
  const opts=towns.rewardOptions(next,'witches').filter(o=>o.cmd.id==='town-cults');
  assert.equal(opts.length,2);
  assert.deepEqual(opts.map(o=>o.cmd.summit).sort(),['earth','fire']);
  const end=towns.reward(next,'witches',opts.find(o=>o.cmd.summit==='earth').cmd,api);
  assert.deepEqual(end.players.witches.cult,{fire:9,water:9,earth:10,air:3});
  assert.deepEqual(end.players.witches.bowls,[0,1,11]);assert.equal(towns.keysLeft(end,'witches'),0);
  assert.equal(towns.cultCap(end,'witches','earth'),10);assert.equal(towns.cultCap(end,'witches','fire'),9);
});
test('a town reward still scores if the power bowls or the priest supply cannot take the reward',()=>{
  const {s,adj}=board([city,city]);
  s.players.witches.bowls=[0,0,12];s.players.witches.priests=7;
  let n=towns.reconcile(s,'witches',adj);
  n=towns.reward(n,'witches',{type:'town',id:'town-power'},api);
  n=towns.reward(n,'witches',{type:'town',id:'town-priest'},api);
  assert.deepEqual(n.players.witches.bowls,[0,0,12]);assert.equal(n.players.witches.priests,7);
  assert.equal(n.players.witches.vp,45);
});
test('ten original town tiles limit the number of towns, even before reserved rewards are selected',()=>{
  const {s,adj}=board(Array.from({length:11},()=>city));
  const n=towns.reconcile(s,'witches',adj);
  assert.equal(n.towns.length,10);assert.equal(n.players.witches.vp,70);
  assert.equal(n.players.witches.keys,10);
  assert.equal(towns.reconcile(n,'witches',adj),n);
});
test('two keys may be allocated among three open summits, without disturbing an existing summit',()=>{
  const {s,adj}=board([city,city,city]);
  const n=towns.reconcile(s,'witches',adj);
  n.players.witches.cult={fire:10,water:9,earth:9,air:9};
  const offers=towns.rewardOptions(n,'witches').filter(o=>o.cmd.id==='town-cults');
  assert.deepEqual(offers.map(o=>o.cmd.summit).sort(),['earth,air','water,air','water,earth']);
  assert.throws(()=>towns.reward(n,'witches',{type:'town',id:'town-cults',summit:'air,earth,water'},api));
  const a=towns.reward(n,'witches',offers[0].cmd,api);
  assert.equal(a.players.witches.cult.fire,10);assert.equal(towns.keysLeft(a,'witches'),0);
});
