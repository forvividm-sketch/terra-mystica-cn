const test=require('node:test');
const assert=require('node:assert/strict');
const powers=require('../slices/frontier-v2/classic-faction-powers.js');
const {cultCap}=require('../slices/frontier-v2/towns.js');

function board(){
  return {order:['auren','cultists'],players:{
    auren:{cult:{fire:9,water:8,earth:7,air:10},keys:1},
    cultists:{cult:{fire:5,water:5,earth:10,air:1},keys:1}
  }};
}
test('Auren moves on one track only, cannot idle, and may lose an excess step to the cap',()=>{
  const s=board(), before=structuredClone(s);
  assert.deepEqual(powers.cultMoves(s,'auren',2,cultCap),[{element:'water',to:9},{element:'earth',to:9}]);
  assert.deepEqual(s,before);
  s.players.auren.keys=2;
  assert.deepEqual(powers.cultMoves(s,'auren',2,cultCap),[
    {element:'fire',to:10},{element:'water',to:10},{element:'earth',to:9}
  ]);
});

test('only actual offers count; one accept earns a single cult choice after the whole group responds',()=>{
  assert.equal(powers.leechReward(0,false),null);
  for(const n of [1,2,3,4]){
    assert.equal(powers.leechReward(n,false),'power');
    assert.equal(powers.leechReward(n,true),'cult');
  }
});

test('a town key can unlock the pending Cultists choice; occupied track tens stay excluded',()=>{
  const s=board();
  s.players.cultists={cult:{fire:9,water:9,earth:9,air:9},keys:0};
  assert.deepEqual(powers.cultMoves(s,'cultists',1,cultCap),[]);
  s.players.cultists.keys++;
  assert.deepEqual(powers.cultMoves(s,'cultists',1,cultCap),[
    {element:'fire',to:10},{element:'water',to:10},{element:'earth',to:10}
  ]);
  s.players.cultists.cult.water=10;
  assert.deepEqual(powers.cultMoves(s,'cultists',1,cultCap),[]);
});

const M=require('../slices/frontier-v2/model.js');
function templeCase(builder){
  const s=M.initial([builder,'engineers','desert'],'classic-base-draw',12031);
  s.phase='action';s.active=builder;s.setup=null;s.bridges=[];s.bridgeSites=[];
  const tile=(id,q,r,owner,building)=>({id,q,r,owner,building,terrain:M.factions[owner].terrain});
  s.board=[
    tile('B2',0,0,builder,'trading-post'),tile('B3',1,0,builder,'temple'),
    tile('C2',0,1,builder,'dwelling'),tile('C3',1,1,builder,'dwelling'),
    tile('B1',-1,0,'engineers','temple'),tile('A2',0,-1,'desert','dwelling')
  ];
  s.players[builder].coins=15;s.players[builder].workers=8;
  return s;
}
const play=(s,cmd)=>M.dispatch(s,cmd,M.actor(s));
const types=s=>new Set(M.options(s).map(o=>o.cmd.type));
test('last neighbor acceptance earns an immediately usable Cultists step after a Fire-2 town key',()=>{
  let s=templeCase('cultists');
  s.players.cultists.cult={fire:9,water:9,earth:9,air:9};
  s.players.engineers.cult.fire=10;s.players.engineers.keys=1;
  s=play(s,{type:'temple',id:'B2',after:true});
  assert.equal(M.actor(s),'engineers');assert.deepEqual(types(s),new Set(['leech']));
  assert.equal(s.offer.amount,2);
  s=play(s,{type:'leech',accept:false});
  assert.equal(M.actor(s),'desert');assert.deepEqual(types(s),new Set(['leech']));
  s=play(s,{type:'leech',accept:true});
  assert.equal(M.actor(s),'cultists');assert.deepEqual(types(s),new Set(['favor']));
  // Four structures with power 6 found a town upon taking Fire 2. Someone else owns Fire 10.
  s=play(s,{type:'favor',id:'favor-fire-2'});
  assert.equal(s.players.cultists.keys,1);
  assert.deepEqual(types(s),new Set(['town','cultists-cult']));
  s=play(s,{type:'cultists-cult',element:'earth'});
  assert.equal(s.players.cultists.cult.earth,10);
  assert.deepEqual(types(s),new Set(['town']));
  s=play(s,{type:'town',id:'town-coins'});
  assert.equal(s.phase,'after');
});
test('first acceptance cannot interrupt later responses, duplicate the reward or evade the mandatory step',()=>{
  let s=templeCase('cultists');
  s=play(s,{type:'temple',id:'B2'});
  s=play(s,{type:'leech',accept:true});
  assert.equal(M.actor(s),'desert');assert.deepEqual(types(s),new Set(['leech']));
  s=play(s,{type:'leech',accept:true});
  assert.deepEqual(types(s),new Set(['cultists-cult','favor']));
  s=play(s,{type:'favor',id:'favor-earth-3'});
  assert.deepEqual(types(s),new Set(['cultists-cult']));
  assert.throws(()=>play(s,{type:'finish'}));
  const before=s.players.cultists.cult.water;
  s=play(s,{type:'cultists-cult',element:'water'});
  assert.equal(s.players.cultists.cult.water,before+1);
  assert.equal(M.actor(s),'engineers');
});
test('all decline is one power; no eligible neighbor is no benefit even on exactly the same build',()=>{
  for(const full of [false,true]){
    let s=templeCase('cultists');
    s.players.cultists.bowls=[5,7,0];
    if(full)for(const id of ['engineers','desert'])s.players[id].bowls=[0,0,12];
    s=play(s,{type:'temple',id:'B2'});
    while(s.phase==='offer')s=play(s,{type:'leech',accept:false});
    assert.deepEqual(s.players.cultists.bowls,full?[5,7,0]:[4,8,0]);
    assert.deepEqual(types(s),new Set(['favor']));
  }
});
test('Auren stronghold gives one favor, allows simultaneous town choice, then one special action this round',()=>{
  let s=templeCase('auren');
  s=play(s,{type:'stronghold',id:'B2'});
  while(s.phase==='offer')s=play(s,{type:'leech',accept:false});
  assert.deepEqual(types(s),new Set(['favor','town']));
  s=play(s,{type:'town',id:'town-workers'});
  assert.deepEqual(types(s),new Set(['favor']));
  s=play(s,{type:'favor',id:'favor-earth-3'});
  assert.equal(M.actor(s),'engineers');
  for(const id of ['engineers','desert']){
    assert.equal(M.actor(s),id);
    s=play(s,M.options(s).find(o=>o.cmd.type==='pass').cmd);
  }
  assert.equal(M.actor(s),'auren');assert.equal(s.round,1);
  const before=s.players.auren.cult.air;
  s=play(s,{type:'auren-cult',element:'air'});
  assert.equal(s.players.auren.cult.air,before+2);
  assert.throws(()=>play(s,{type:'auren-cult',element:'water'}));
});
