'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),g=require('../slices/frontier-v2/model.js');
const mode='classic-base-draw',order=['auren','cultists','engineers'];
function ready(ids=order){
  let s=g.initial(ids,mode,3);while(s.setup)s=g.dispatch(s,g.options(s)[0].cmd);return s;
}
const at=(q,r,terrain,owner=null,building=owner?'dwelling':null)=>({id:q+':'+r,q,r,terrain,owner,building});
function fort(id){
  const s=ready(),p=s.players[id],home=g.factions[id].terrain;
  return {...s,active:id,board:[at(0,0,home,id,'trading-post'),at(1,0,home)],bridges:[],bridgeSites:[],
    players:{...s.players,[id]:{...p,workers:15,coins:20}}};
}
test('two new seats only in compatible original-map draws; v15 preserves original-map starts and rejects save downgrade or same color',()=>{
  assert.equal(g.seats.length,5);assert.ok(['auren','cultists'].every(id=>g.classicSeats.includes(id)));
  const s=g.initial(order,mode,0);
  assert.deepEqual([s.players.auren.vp,s.players.cultists.vp],[25,15]);assert.equal(s.players.auren.cult.water,1);
  assert.equal(s.players.cultists.cult.earth,1);assert.equal(s.players.cultists.coins,15);assert.deepEqual(s.players.cultists.bowls,[5,7,0]);
  assert.equal(JSON.parse(g.encode(s)).version,15);assert.equal(JSON.parse(g.encode(g.initial(g.seats,mode,0))).version,14);
  for(const scenario of g.scenarios.filter(k=>![mode,'fire-ice','merchants','fire-ice-merchants'].includes(k)))assert.throws(()=>g.initial(order,scenario));
  for(const expansion of ['fire-ice','merchants','fire-ice-merchants'])assert.equal(g.initial(order,expansion,0).scenario,expansion);
  assert.throws(()=>g.initial(['witches','auren'],mode,0));const save=JSON.parse(g.encode(s));
  assert.throws(()=>g.decode(JSON.stringify({...save,version:14})));assert.throws(()=>g.decode(JSON.stringify({...save,order:['witches','engineers']})));
  assert.deepEqual(g.decode(g.encode(s)),s);
});
test('Auren stronghold costs, immediate favor, subsequent once per round two-step and optional conversions remain distinct',()=>{
  const s=fort('auren');let n=g.dispatch(s,{type:'stronghold',id:'0:0'});
  assert.equal(n.players.auren.workers,11);assert.equal(n.players.auren.coins,14);assert.equal(n.phase,'favor');assert.equal(n.active,'auren');
  n=g.dispatch(n,{type:'favor',id:'favor-water-2'});assert.equal(n.active,'cultists');
  n={...n,active:'auren'};n=g.dispatch(n,{type:'auren-cult',element:'water',after:true});
  assert.equal(n.phase,'after');assert.equal(n.players.auren.cult.water,5);assert.ok(n.players.auren.strongholdUsed);assert.ok(!n.players.auren.favorActionUsed);
  n=g.dispatch(n,{type:'finish'});assert.throws(()=>g.dispatch({...n,active:'auren'},{type:'auren-cult',element:'air'}));
  assert.equal(g.income(n,'auren').power,2+require('../slices/frontier-v2/classic-bonus.js').income(n.bonus,'auren').power);
});
test('Cultists stronghold grants seven alongside round scoring; leech choices aggregate every offered response exactly once',()=>{
  const s=fort('cultists'),base=s.players.cultists.vp,cmd={type:'stronghold',id:'0:0'};
  s.roundTiles=['round-monument-air',...s.roundTiles.slice(1)];
  s.board=[...s.board,at(0,1,'forest','auren'),at(-1,0,'mountains','engineers')];
  const after=g.dispatch(s,cmd);assert.equal(after.phase,'offer');assert.equal(after.players.cultists.coins,12);
  assert.equal(after.players.cultists.vp,base+7+5);
  for(const [a,b,phase] of [[true,true,'cultists-reward'],[false,true,'cultists-reward'],[true,false,'cultists-reward'],[false,false,'action']]){
    let n=g.dispatch(after,{type:'leech',accept:a});assert.equal(n.phase,'offer');
    n=g.dispatch(n,{type:'leech',accept:b});assert.equal(n.phase,phase);
    if(phase==='cultists-reward'){
      assert.equal(g.actor(n),'cultists');assert.throws(()=>g.dispatch(n,{type:'cultists-cult',element:'water'},'engineers'));
      n=g.dispatch(n,{type:'cultists-cult',element:'water'});assert.equal(n.players.cultists.cult.water,1);
      assert.throws(()=>g.dispatch(n,{type:'cultists-cult',element:'fire'}));
    }else assert.equal(n.players.cultists.bowls[0],after.players.cultists.bowls[0]-1);
  }
  for(const id of ['auren','engineers'])s.players[id]={...s.players[id],bowls:[0,0,12]};
  const none=g.dispatch(s,cmd);assert.equal(none.phase,'action');assert.deepEqual(none.players.cultists.bowls,s.players.cultists.bowls);
});
test('real table resumes both neighbors, the subsequent Cultists step and after-action window using only the saved seed and commands',()=>{
  let s=g.initial(['cultists','auren','engineers'],mode,3);
  const sites={cultists:'E2',auren:'D1',engineers:'F1'};
  while(s.setup){const opts=g.options(s);s=g.dispatch(s,(opts.find(o=>o.cell===sites[s.active])||opts[0]).cmd);}
  s=g.dispatch(s,{type:'upgrade',id:'E2',after:true});assert.equal(g.actor(s),'auren');
  for(const cmd of [{type:'leech',accept:false},{type:'leech',accept:true},{type:'cultists-cult',element:'air'},{type:'finish'}]){
    assert.deepEqual(g.decode(g.encode(s)),s);s=g.dispatch(s,cmd);
    if(cmd.type==='cultists-cult')assert.equal(s.phase,'after');
  }
  assert.equal(s.active,'auren');assert.deepEqual(g.decode(g.encode(s)),s);
});
test('a blocked Cultists step survives until an earned favor establishes a town and frees a key',()=>{
  let s=fort('cultists');
  s.players.cultists={...s.players.cultists,cult:{fire:10,water:9,earth:9,air:9},keys:1};
  s.board=[at(0,0,'plains','cultists','trading-post'),at(1,0,'plains','cultists','trading-post'),
    at(1,-1,'plains','cultists'),at(0,-1,'plains','cultists'),at(-1,0,'forest','auren')];
  s=g.dispatch(s,{type:'temple',id:'0:0'});s=g.dispatch(s,{type:'leech',accept:true});
  assert.equal(s.phase,'favor');assert.ok(s.pendingCultist);assert.ok(!g.options(s).some(o=>o.cmd.type==='cultists-cult'));
  s=g.dispatch(s,{type:'favor',id:'favor-fire-2'});assert.equal(s.phase,'town');assert.ok(s.pendingCultist);
  s=g.dispatch(s,{type:'cultists-cult',element:'earth'});assert.equal(s.players.cultists.cult.earth,10);assert.equal(s.phase,'town');
  s=g.dispatch(s,g.options(s).find(o=>o.cmd.type==='town').cmd);assert.equal(s.phase,'action');
});
