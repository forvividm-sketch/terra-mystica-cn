'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),g=require('../slices/frontier-v2/model.js');
const h=(q,r,terrain,owner=null,building=owner?'dwelling':null)=>({id:q+':'+r,q,r,terrain,owner,building});
function position(order,startTerrains,board){
  const s=g.initial(order,'fire-ice',3,'v3',{map:'fire-ice',variableOrder:true,startTerrains});
  delete s.fiSetup;s.setup=null;s.phase='action';s.board=board;s.bonus=null;s.active=order[0];s.bridgeSites=[];
  return s;
}
test('F01 p5: the first free ice spade can be supplemented to stop short of ice, with no dwelling',()=>{
  const s=position(['yetis','engineers'],{yetis:'forest'},[h(0,0,'ice','yetis'),h(1,0,'plains')]);
  s.players.yetis.bowls=[0,0,3];s.players.yetis.workers=3;
  const p=g.plans(s,'spade').find(p=>p.cmd.cell==='1:0'&&p.cmd.terrain==='lakes');
  assert.ok(p);assert.equal(p.workerCost,3);assert.equal(p.spades,2);assert.equal(p.cmd.build,false);
  const n=g.dispatch(s,p.cmd);assert.equal(n.board[1].terrain,'lakes');assert.equal(n.board[1].owner,null);
  assert.deepEqual(n.players.yetis.bowls,[3,0,0]);assert.equal(n.players.yetis.workers,0);
});
test('BGG FAQ 5.4: leaving cult ten unlocks the same key for a different track',()=>{
  const s=position(['acolytes','witches'],{acolytes:'desert'},[h(0,0,'volcano','acolytes','stronghold'),h(1,0,'forest')]);
  Object.assign(s.players.acolytes,{keys:1,priests:1,cult:{fire:10,air:0,earth:0,water:8}});
  const n=g.dispatch(s,{type:'fi-volcano',id:'1:0',terrain:'volcano',build:false,element:'fire'});
  assert.equal(n.players.acolytes.cult.fire,6);
  const afterPass=g.dispatch(n,{type:'pass'});
  const a=g.dispatch(afterPass,{type:'send-priest',id:'water',slot:'return'});
  assert.equal(a.players.acolytes.cult.water,10);
  assert.equal(g.keysLeft(a,'acolytes'),0);
});
test('BGG FAQ 2.10, 5.5: round reward cannot spend future coins; each income priest resolves in sequence',()=>{
  const id='riverwalkers',s=position([id,'witches'],{riverwalkers:'plains'},[
    h(0,0,'plains',id,'temple'),h(1,0,'plains',id,'temple'),h(2,0,'plains',id,'temple'),h(3,0,'plains',id,'trading-post')
  ]);
  Object.assign(s.players[id],{coins:0,priests:1});s.players[id].cult.water=4;
  s.roundTiles[0]='round-dwelling-water';s.firstPass='witches';s.passOrder=['witches'];s.players.witches.passed=true;
  let n=g.dispatch(s,{type:'pass'});
  assert.equal(n.round,1);assert.equal(g.actor(n),id);
  assert.deepEqual(g.options(n).map(r=>r.cmd),[{type:'fi-priest'}]);
  n=g.dispatch(n,{type:'fi-priest'});
  assert.equal(n.round,2);assert.equal(n.players[id].coins,2);assert.equal(n.phase,'fi-choice');
  assert.ok(!g.options(n).some(r=>r.cmd.type==='fi-exchange'));
  n=g.dispatch(n,{type:'fi-unlock',terrain:'forest'});
  assert.equal(n.players[id].coins,0);assert.equal(n.players[id].priests,1);assert.equal(g.priestSupply(n,id),1);
  n=g.dispatch(n,{type:'fi-priest'});
  assert.equal(n.players[id].priests,2);assert.equal(n.active,'witches');assert.equal(n.phase,'action');
});
test('BGG FAQ 2.4: leech follows this round order even when printed seats have a different clockwise order',()=>{
  const s=position(['shapeshifters','witches','engineers'],{shapeshifters:'desert'},[
    h(0,0,'desert','shapeshifters'),h(1,0,'desert'),h(2,0,'forest','witches'),h(1,-1,'mountains','engineers')
  ]);
  s.turnOrder=['shapeshifters','engineers','witches'];
  let n=g.dispatch(s,{type:'build',id:'1:0'});assert.equal(g.actor(n),'engineers');
  n=g.dispatch(n,{type:'leech',accept:true});
  assert.equal(g.actor(n),'witches');assert.throws(()=>g.dispatch(n,{type:'fi-token',take:true}));
  n=g.dispatch(n,{type:'leech',accept:false});
  assert.equal(n.phase,'fi-benefit');assert.equal(n.active,'shapeshifters');
  const bowls=n.players.shapeshifters.bowls;
  n=g.dispatch(n,{type:'fi-token',take:false});
  assert.equal(n.active,'engineers');assert.equal(n.players.shapeshifters.vp,25);assert.deepEqual(n.players.shapeshifters.bowls,bowls);
});
test('ice maidens gain their printed stronghold pass bonus on the final pass, without round-six cult income',()=>{
  const id='ice-maidens',s=position([id,'witches'],{[id]:'desert'},[
    h(0,0,'ice',id,'stronghold'),h(1,0,'ice',id,'temple'),h(2,0,'ice',id,'temple'),h(3,0,'ice',id,'sanctuary')
  ]);
  s.players[id].cult.water=8;s.round=6;s.roundTiles[5]='round-dwelling-water';
  s.firstPass='witches';s.passOrder=['witches'];s.players.witches.passed=true;
  const n=g.dispatch(s,{type:'pass'});assert.equal(n.phase,'done');assert.equal(n.finalScore.seats[id].base,s.players[id].vp+6);
  assert.equal(n.players[id].priests,s.players[id].priests);
});
test('old saves reject settings injection; normalized expansion settings round trip before faction color selection',()=>{
  const classic=g.initial(['witches','engineers'],'classic-base-draw',13,'v3');
  const old=JSON.parse(g.encode(classic));assert.equal(old.version,19);
  assert.throws(()=>g.decode(JSON.stringify({...old,settings:{map:'fire-ice'}})));
  let s=g.initial(['dragonlords','yetis'],'fire-ice',13,'v3',{map:'revised',final:'random'});
  assert.equal(g.actor(s),'yetis');assert.deepEqual(g.decode(g.encode(s)),s);
  s=g.dispatch(s,{type:'fi-terrain',id:'plains'});assert.equal(g.actor(s),'dragonlords');
  assert.throws(()=>g.dispatch(s,{type:'fi-terrain',id:'plains'}));assert.deepEqual(g.decode(g.encode(s)),s);
  s=g.dispatch(s,{type:'fi-terrain',id:'forest'});assert.equal(s.phase,'setup-dwelling');
  assert.deepEqual(g.decode(g.encode(s)),s);
});
