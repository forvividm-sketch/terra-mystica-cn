'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const game=require('../slices/frontier-v2/model.js');
const fleet=require('../slices/frontier-v2/merchants-fleet.js');
const hex=(id,q,r,terrain,owner=null,building='dwelling')=>({id,q,r,terrain,owner,building:owner?building:null});
const freeze=o=>{if(o&&typeof o==='object'&&!Object.isFrozen(o)){Object.freeze(o);Object.values(o).forEach(freeze);}return o;};
function table(ids,board){
  const s=game.initial(ids,'fire-ice-merchants',23,'v3',{map:'original',final:'none'});
  delete s.fiSetup;s.setup=null;s.phase='action';s.active=ids[0];s.board=board;s.bridgeSites=[];
  for(const id of ids)Object.assign(s.players[id],{coins:0,workers:0,priests:0,vp:25,bowls:[0,0,0]});
  return s;
}
function hard(s){
  const o=game.computer(s,'hard');assert.ok(o);assert.doesNotThrow(()=>game.dispatch(s,o,game.actor(s)));
  return o;
}
test('hard fleet reserves a unique port for the ship with no alternative; deterministic on frozen state',()=>{
  let s=table(['witches','engineers'],[
    hex('R',0,0,'river'),hex('S',2,-1,'river'),hex('TEMPLE',1,-1,'mountains','engineers','temple'),
    hex('HUT',-1,0,'mountains','engineers'),hex('PORT',0,1,'forest','witches')
  ]);s.fleet.ships.witches=['R','S',null];s.players.witches.shipping=1;s.fleet.docks.witches='PORT';
  s.fleet=fleet.moveStart(s,'witches');s.phase='sea-move';
  const snapshot=JSON.stringify(s);freeze(s);const first=hard(s);assert.deepEqual(hard(s),first);assert.equal(JSON.stringify(s),snapshot);
  assert.ok((first.ship===0 && first.to==='HUT') || (first.ship===1 && first.to==='TEMPLE'),JSON.stringify(first));
  s=game.dispatch(s,first);const second=hard(s);assert.equal(second.type,'sea-sail');
  assert.equal(new Set([first.to,second.to]).size,2);
});
test('hard does not liquidate a three-point endgame ship for a one-point dwelling trade',()=>{
  const s=table(['witches','engineers'],[
    hex('R',0,0,'river'),hex('HUT',1,0,'mountains','engineers'),hex('PORT',-1,0,'forest','witches'),
    hex('S',4,0,'river')
  ]);s.round=6;s.roundTiles[5]='ms-r06';s.fleet.ships.witches=['R','S',null];s.players.witches.shipping=1;
  s.bonus.held.witches='ms-b-ships';s.fleet=fleet.moveStart(s,'witches');s.fleet.movement.moved=[1];s.phase='sea-move';
  assert.equal(game.computer(s,'standard').to,'HUT');
  assert.deepEqual(hard(s),{type:'sea-end-move'});
});
test('shapeshifters conserve VP when no income or useful conversion remains; build their scarce token pool early',()=>{
  const s=table(['shapeshifters','engineers'],[]);s.phase='fi-benefit';s.fiToken=true;
  s.players.shapeshifters.bowls=[0,0,1];s.players.shapeshifters.currentTerrain='forest';
  assert.equal(hard(s).take,true);
  s.round=6;s.players.shapeshifters.bowls=[2,3,9];
  assert.equal(game.computer(s,'standard').take,true);assert.equal(hard(s).take,false);
});
test('Acolytes pay with their safe lead rather than surrendering a tied cult; Dragonlords preserve ready power',()=>{
  for(const id of ['acolytes','dragonlords']){
    const s=table([id,'engineers'],[hex('V',0,0,'volcano',id),hex('LAND',1,0,'plains'),hex('E',5,-1,'mountains','engineers')]);
    s.round=6;s.roundTiles[5]='ms-r04';Object.assign(s.players[id],{coins:2,workers:1,bowls:[1,0,1],startingTerrain:'wasteland',cult:{fire:6,air:6,water:0,earth:0}});
    s.players.engineers.cult={fire:6,air:0,earth:0,water:0};const c=hard(s);
    assert.equal(c.type,'fi-volcano');assert.equal(c.build,true);
    if(id==='acolytes')assert.equal(c.element,'air');else assert.equal(c.remove,'1,0,0');
  }
});
test('Riverwalkers unlock a useful riverbank terrain with a real priest choice',()=>{
  const id='riverwalkers',s=table([id,'engineers'],[
    hex('D',0,0,'plains',id),hex('R',1,0,'river'),hex('X',2,0,'forest'),hex('Y',1,1,'forest'),hex('E',3,-1,'mountains','engineers')
  ]);
  Object.assign(s.players[id],{startingTerrain:'plains',unlocked:['plains'],coins:6,workers:3});
  s.phase='fi-choice';s.fiPriests=['income'];s.fiResume={active:id,phase:'action'};
  const c=hard(s);assert.equal(c.type,'fi-unlock');assert.equal(c.terrain,'forest');
});
test('Yetis take the discounted occupied public action when it restores a cash-poor position',()=>{
  const id='yetis',s=table([id,'engineers'],[
    hex('SH',0,0,'ice',id,'stronghold'),hex('E',4,0,'mountains','engineers')
  ]);
  s.players[id].startingTerrain='forest';s.players[id].bowls=[0,0,3];s.players[id].workers=7;s.usedPower.coins='engineers';
  const c=hard(s);assert.deepEqual(c,{type:'power',id:'coins'});
  assert.equal(game.dispatch(s,c).players[id].coins,7);
});
test('Ice Maidens exploit their stronghold and build a scoring temple before their last pass',()=>{
  const id='ice-maidens',s=table([id,'engineers'],[
    hex('SH',0,0,'ice',id,'stronghold'),hex('TP',1,0,'ice',id,'trading-post'),hex('E',5,0,'mountains','engineers')
  ]);
  s.players[id].startingTerrain='forest';s.players[id].coins=5;s.players[id].workers=2;s.round=6;s.roundTiles[5]='ms-r06';
  const c=hard(s);assert.equal(c.type,'temple');assert.equal(c.id,'TP');
});
test('two expansion games with five hard seats finish and replay to the last decision',()=>{
  for(const [mode,ids] of [
    ['fire-ice-merchants',['ice-maidens','acolytes','riverwalkers','engineers','halflings']],
    ['merchants',['auren','giants','fakirs','alchemists','cultists']]
  ]){
    let s=game.initial(ids,mode,731,'v3',{map:'fjords',final:'random',variableOrder:mode==='fire-ice-merchants'});
    while(s.phase!=='done'&&s.actions.length<1250)s=game.dispatch(s,game.computer(s,'hard'));
    assert.equal(s.round,6);assert.equal(s.phase,'done');assert.deepEqual(game.decode(game.encode(s)),s);
    assert.equal(game.computer(s,'hard'),null);
  }
});
