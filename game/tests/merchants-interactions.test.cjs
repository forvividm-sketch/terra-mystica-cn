'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const game=require('../slices/frontier-v2/model.js');
const hex=(q,r,terrain,owner=null,building=owner?'dwelling':null)=>({id:q+':'+r,q,r,terrain,owner,building});
function setup(ids,board,settings={}){
  const mode=settings.startTerrains?'fire-ice-merchants':'merchants';
  const s=game.initial(ids,mode,3,'v3',{map:'original',final:'none',...settings});
  delete s.fiSetup;delete s.seaJobs;delete s.seaReturn;s.setup=null;s.phase='action';s.active=ids[0];
  s.board=board;s.bridgeSites=[];s.bridges=[];s.roundTiles[0]='round-spade-earth';
  for(const id of ids)Object.assign(s.players[id],{coins:15,workers:8,bowls:[2,4,6]});
  return s;
}
function get(s,where){
  const pick=game.options(s).find(o=>where(o.cmd,o));
  assert.ok(pick,'missing choice in '+s.phase+': '+where);return pick;
}
const take=(s,fn,actor)=>game.dispatch(s,get(s,fn).cmd,actor);
const noLeech=s=>game.dispatch(s,{type:'leech',accept:false});
test('trading with two strongholds waits for both owners, then grants one combined dig with only one build',()=>{
  const s=setup(['witches','engineers','desert'],[
    hex(0,0,'forest','witches'),hex(1,0,'river'),hex(2,0,'mountains','engineers','stronghold'),
    hex(1,1,'desert','desert','stronghold'),hex(-1,0,'lakes'),hex(0,-1,'mountains'),hex(-1,-1,'mountains')
  ]);s.fleet.ships.witches=['1:0','1:0',null];s.fleet.docks.witches='0:0';s.players.witches.shipping=1;
  const first=take(s,c=>c.type==='sea-begin'&&c.source==='board');
  let n=take(first,c=>c.type==='sea-sail'&&c.ship===1&&c.to==='2:0');
  n=take(n,c=>c.type==='sea-sail'&&c.ship===0&&c.to==='1:1');n=take(n,c=>c.type==='sea-end-move');
  assert.equal(n.phase,'sea-trade');
  n=take(n,c=>c.type==='sea-trade'&&c.cell==='1:1');assert.equal(game.actor(n),'desert');
  n=noLeech(n);assert.equal(n.phase,'sea-trade');assert.ok(!game.options(n).some(o=>o.cmd.type==='sea-dig'));
  n=take(n,c=>c.type==='sea-trade'&&c.cell==='2:0');assert.equal(game.actor(n),'engineers');
  n=noLeech(n);assert.equal(n.phase,'sea-choice');assert.equal(n.seaJobs[0].steps,2);
  assert.deepEqual(n.fleet.markers.witches,['1:1','2:0']);
  n=take(n,c=>c.type==='sea-dig'&&c.cell==='-1:0'&&c.build&&c.terrain==='forest');
  assert.equal(n.seaJobs[0].steps,1);assert.ok(!game.options(n).some(o=>o.cmd.type==='sea-dig'&&o.cmd.build));
  assert.ok(!game.options(n).some(o=>o.cmd.cell==='-1:-1'),'new dwelling cannot extend the original range');
  n=take(n,c=>c.type==='sea-dig'&&c.cell==='0:-1'&&!c.build&&c.terrain==='forest');
  assert.equal(n.board.find(c=>c.id==='0:-1').owner,null);assert.equal(n.phase,'action');assert.equal(n.active,'engineers');
});
test('two-stronghold trade still allows building the single dwelling on the second transformed home hex if the first skipped building',()=>{
  const s=setup(['witches','engineers','desert'],[
    hex(0,0,'forest','witches'),hex(1,0,'river'),hex(2,0,'mountains','engineers','stronghold'),
    hex(1,1,'desert','desert','stronghold'),hex(-1,0,'lakes'),hex(0,-1,'mountains')
  ]);s.fleet.ships.witches=['1:0','1:0',null];s.fleet.docks.witches='0:0';s.players.witches.shipping=1;
  let n=take(s,c=>c.type==='sea-begin'&&c.source==='board');
  n=take(n,c=>c.type==='sea-sail'&&c.ship===1&&c.to==='2:0');
  n=take(n,c=>c.type==='sea-sail'&&c.ship===0&&c.to==='1:1');n=take(n,c=>c.type==='sea-end-move');
  n=noLeech(take(n,c=>c.type==='sea-trade'&&c.cell==='1:1'));
  n=noLeech(take(n,c=>c.type==='sea-trade'&&c.cell==='2:0'));
  n=take(n,c=>c.type==='sea-dig'&&c.cell==='-1:0'&&!c.build&&c.terrain==='forest');
  assert.equal(n.seaJobs[0].steps,1);assert.equal(n.seaJobs[0].built,false);
  n=take(n,c=>c.type==='sea-dig'&&c.cell==='0:-1'&&c.build&&c.terrain==='forest');
  assert.equal(n.board.find(c=>c.id==='0:-1').owner,'witches');
  assert.equal(n.board.find(c=>c.id==='0:-1').building,'dwelling');
  assert.equal(n.phase,'action');assert.equal(n.active,'engineers');
});
test('a new dwelling triggers one trade per merchant owner and returns control to the builder for after-action conversion',()=>{
  let s=setup(['witches','fakirs','dwarves'],[hex(0,0,'forest','witches'),hex(1,0,'forest'),hex(0,1,'mountains','dwarves')]);
  s.fleet.ships.fakirs=['1:0','1:0',null];s.fleet.ships.dwarves=['1:0',null,null];
  let n=game.dispatch(s,{...get(s,c=>c.type==='build'&&c.id==='1:0').cmd,after:true});
  assert.equal(n.phase,'offer');assert.equal(game.actor(n),'dwarves');
  n=noLeech(n);assert.equal(n.phase,'sea-trade');assert.equal(game.actor(n),'fakirs');
  assert.throws(()=>game.dispatch(n,game.options(n)[0].cmd,'witches'));
  n=take(n,c=>c.type==='sea-trade');assert.equal(game.actor(n),'witches');
  n=noLeech(n);assert.equal(n.phase,'sea-trade');assert.equal(game.actor(n),'dwarves');
  n=take(n,c=>c.type==='sea-trade');assert.equal(game.actor(n),'witches');
  n=game.dispatch(n,{type:'leech',accept:true});
  assert.equal(n.phase,'after');assert.equal(game.actor(n),'witches');assert.equal(n.players.fakirs.workers,s.players.fakirs.workers+1);
  assert.deepEqual(n.fleet.ships.fakirs,[null,'1:0',null]);assert.equal(n.players.dwarves.workers,s.players.dwarves.workers+1);
  assert.equal(n.players.witches.vp,s.players.witches.vp);
});
test('pass-order variant resolves multiple land merchants after the builder using the current round order',()=>{
  const s=setup(['witches','fakirs','dwarves'],[hex(0,0,'forest','witches'),hex(1,0,'forest')],{variableOrder:true,startTerrains:{}});
  s.turnOrder=['dwarves','fakirs','witches'];s.fleet.ships.fakirs[0]='1:0';s.fleet.ships.dwarves[0]='1:0';
  let n=take(s,c=>c.type==='build'&&c.id==='1:0');
  assert.equal(game.actor(n),'dwarves');assert.deepEqual(n.fleet.trades.map(t=>t.id),['dwarves','fakirs']);
  n=noLeech(take(n,c=>c.type==='sea-trade'));assert.equal(game.actor(n),'fakirs');
  n=noLeech(take(n,c=>c.type==='sea-trade'));assert.equal(game.actor(n),'dwarves');assert.equal(n.phase,'action');
});
for(const id of ['dragonlords','acolytes'])test(id+' may settle from a ship but must still pay to turn the land into a volcano',()=>{
  const s=setup([id,'witches'],[hex(0,0,'volcano',id),hex(4,0,'river'),hex(5,0,'plains')],{startTerrains:{[id]:'desert'}});
  s.fleet.ships[id][0]='4:0';Object.assign(s.players[id],{coins:0,workers:0,cult:{fire:6,water:6,air:6,earth:6}});
  const o=get(s,c=>c.type==='fi-volcano'&&c.id==='5:0'&&c.build&&c.ship===0);
  assert.ok(!game.options(s).some(o=>o.cmd.type==='fi-volcano'&&o.cmd.build&&o.cmd.ship===undefined&&o.cmd.id==='5:0'));
  const n=game.dispatch(s,o.cmd);assert.equal(n.board[2].building,'dwelling');assert.equal(n.board[2].terrain,'volcano');
  assert.equal(n.players[id].coins,0);assert.equal(n.players[id].workers,0);
  assert.deepEqual(n.fleet.ships[id],[null,null,null]);
  if(id==='dragonlords')assert.ok(n.players[id].bowls.reduce((a,b)=>a+b,0)<12);
  else assert.ok(n.players[id].cult[o.cmd.element]<6);
  assert.deepEqual(s.fleet.ships[id],['4:0',null,null]);
});
for(const [id,home] of [['fakirs','desert'],['dwarves','mountains']])test(id+' cannot combine a merchant and range VP, even when declining to return the merchant',()=>{
  const s=setup([id,'witches'],[hex(0,0,home,id),hex(1,0,'river'),hex(2,0,home)]);
  s.fleet.ships[id][0]='2:0';s.players[id].priests=3;
  const rows=game.options(s).filter(o=>o.cmd.type==='build'&&o.cmd.id==='2:0');
  assert.equal(rows.length,2);
  for(const o of rows){
    const n=game.dispatch(s,o.cmd);assert.equal(n.players[id].vp,s.players[id].vp);
    assert.equal(n.players[id].priests,s.players[id].priests);
    assert.equal(n.fleet.ships[id][0],o.cmd.ship===undefined?'2:0':null);
  }
});
