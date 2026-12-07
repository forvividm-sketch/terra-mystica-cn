'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const game=require('../slices/frontier-v2/model.js');
const take=(s,predicate)=>{
  const o=game.options(s).find(x=>predicate(x.cmd,x));assert.ok(o,'missing choice in '+s.phase);return game.dispatch(s,o.cmd);
};
const replay=s=>assert.deepEqual(game.decode(game.encode(s)),s);
const sea=(ids=['witches','dwarves'],seed=21)=>game.initial(ids,'merchants',seed,'v3',{map:'fjords',final:'trade-markers'});
function playSetup(s){
  let left=32;while(s.setup||s.phase!=='action'){assert.ok(--left>0);s=game.dispatch(s,game.options(s)[0].cmd);}return s;
}
test('inland faction waits for first coastal dwelling, land trader selects inland storehouse, replays precede bonus draft',()=>{
  let s=sea();const setup=['A1','A6','A8','D10'];
  for(const id of setup)s=game.dispatch(s,{type:'setup-dwelling',id});
  assert.equal(s.phase,'sea-dock');assert.equal(game.actor(s),'dwarves');replay(s);
  assert.deepEqual(game.options(s).map(o=>o.cmd.id),['A6','A8']);
  assert.throws(()=>game.dispatch(s,{type:'sea-dock',id:'A1'},'witches'));
  s=take(s,c=>c.id==='A6');assert.deepEqual(s.fleet.docks,{witches:null,dwarves:'A6'});replay(s);
  s=playSetup(s);replay(s);
  // A1 and D10 are both genuinely inland; extend the first cluster to a riverbank.
  s=take(s,c=>c.type==='transform'&&c.build&&c.id==='B1');assert.equal(s.fleet.docks.witches,null);
  s=take(s,c=>c.type==='pass');assert.equal(s.active,'witches');
  const coast=s.board.find(h=>h.id==='C2');assert.equal(coast.terrain,'forest');
  s=take(s,c=>c.type==='build'&&c.id==='C2');assert.equal(s.fleet.docks.witches,'C2');replay(s);
});
test('ice maidens setup sea favor resolves before dwelling; the first scoring tile never awards setup advancement VP',()=>{
  let s=game.initial(['ice-maidens','witches'],'fire-ice-merchants',21,'v3',{
    map:'fjords',final:'none',startTerrains:{'ice-maidens':'plains'},iceFavor:'ms-f-fire'});
  const id='ice-maidens',p=s.players[id];
  assert.equal(s.phase,'sea-choice');assert.equal(s.roundTiles[0],'ms-r02');replay(s);
  const cult=take(s,c=>c.type==='sea-order'&&c.element==='air'&&c.slot===0);
  assert.equal(cult.players[id].coins,p.coins+4);assert.equal(cult.players[id].cult.air,p.cult.air+3);
  assert.equal(cult.players[id].priests,p.priests);assert.equal(cult.cultOrders.air[0],id);replay(cult);
  s=take(s,c=>c.type==='sea-advance');assert.equal(s.phase,'setup-dwelling');assert.equal(s.players[id].workers,p.workers+1);
  assert.equal(s.players[id].shipping,p.shipping+1);assert.equal(s.players[id].vp,p.vp+2);replay(s);
});
test('round-end ship before round income ship, including handover to original first passer',()=>{
  let s=playSetup(sea());
  // Both grants must remain independent when they have the same sea-choice phase.
  s.roundTiles[0]='ms-r10';s.players.dwarves.cult.water=4;s.players.dwarves.favors=['ms-f-water'];
  s.players.witches.cult.water=0;s.bonus.pool=s.bonus.pool.filter(id=>id!=='ms-b-move');s.bonus.held.witches='bonus-spade';
  s=take(s,c=>c.type==='pass'&&c.bonus!=='ms-b-move');s=take(s,c=>c.type==='pass'&&c.bonus!=='ms-b-move');
  assert.equal(s.round,1);assert.equal(game.actor(s),'dwarves');assert.equal(s.phase,'sea-choice');
  assert.equal(s.fleet.ships.dwarves.filter(Boolean).length,0);
  const at=s.fleet.docks.dwarves;s=take(s,c=>c.type==='sea-launch'&&c.cell===at);
  assert.equal(s.round,2);assert.equal(s.phase,'sea-choice');assert.equal(s.fleet.ships.dwarves.filter(Boolean).length,1);
  s=take(s,c=>c.type==='sea-launch'&&c.cell===at);
  assert.equal(s.round,2);assert.equal(s.phase,'action');assert.equal(game.actor(s),'witches');assert.equal(s.fleet.ships.dwarves.filter(Boolean).length,2);
});
test('passing voyage scroll scores printed range marker position, not the tunnel or carpet ability',()=>{
  for(const id of ['dwarves','fakirs']){
    let s=playSetup(sea([id,'witches']));s.bonus.held[id]='bonus-voyage';
    for(const level of [1,2,3,4]){
      const t=structuredClone(s);t.fleet.ranges[id]=level;const vp=t.players[id].vp;
      const n=take(t,c=>c.type==='pass');assert.equal(n.players[id].vp-vp,level*3,id+' marker '+level);
    }
  }
});
test('sea town pays face plus permanent track VP; capped range and no port do not invent benefits',()=>{
  for(const id of ['dwarves','witches']){
    let s=playSetup(sea([id,id==='witches'?'dwarves':'witches']));s.roundTiles[0]='ms-r02';
    s.phase='town';s.active=id;s.towns=[{owner:id,cells:s.board.filter(h=>h.owner===id).map(h=>h.id),tile:null}];
    const vp=s.players[id].vp,n=take(s,c=>c.id==='ms-t-shipping');
    assert.equal(n.players[id].vp-vp,id==='dwarves'?6:8);
    if(id==='dwarves'){
      assert.equal(n.fleet.ranges[id],2);
      s.fleet.ranges[id]=4;assert.equal(take(s,c=>c.id==='ms-t-shipping').players[id].vp-vp,4);
    }else{
      assert.equal(n.players[id].shipping,1);
      s.fleet.docks[id]=null;const t=take(s,c=>c.id==='ms-t-ships');assert.equal(t.phase,'action');
      assert.equal(t.players[id].vp-vp,3);assert.deepEqual(t.fleet.ships[id],[null,null,null]);
    }
  }
});
