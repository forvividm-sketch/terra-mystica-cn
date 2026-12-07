'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),g=require('../slices/frontier-v2/model.js');
const final=require('../slices/frontier-v2/classic-final.js'),mode='classic-base-draw',cell=(q,t,id,b='dwelling')=>({id:'x'+q,q,r:0,terrain:t,owner:id||null,building:id?b:null});
function near(id,b='dwelling'){
 let s=g.initial([id,'witches'],mode,3);while(s.setup)s=g.dispatch(s,g.options(s)[0].cmd);
 const home=g.factions[id].terrain;s={...s,board:[cell(0,home,id,b),cell(1,'river'),cell(2,home),cell(3,home),cell(4,'forest','witches')],bridges:[],bridgeSites:[],
 players:{...s.players,[id]:{...s.players[id],workers:9,priests:1,coins:20}}};
 return s;
}
test('v16 only holds new seats, disabling shipping and keeping the Fakir shovel cap, costs and first resources',()=>{
 for(const [id,clash] of [['dwarves','engineers'],['fakirs','desert']]){
  const s=g.initial([id,'witches'],mode,0);
  assert.equal(JSON.parse(g.encode(s)).version,16);assert.equal(s.players[id].shipping,null);assert.equal(g.shippingOption(s,id),null);
  assert.throws(()=>g.initial([id,clash],mode,0));assert.ok(g.classicSeats.includes(id));assert.deepEqual(g.decode(g.encode(s)),s);
 }
 const s=near('fakirs','stronghold'),n=g.dispatch(s,{type:'dig-rate'});
 assert.equal(n.players.fakirs.digRate,2);assert.equal(g.digOption({...n,active:'fakirs'}).nextRate,null);
 assert.equal(g.income(s,'fakirs').priests,1+require('../slices/frontier-v2/classic-bonus.js').income(s.bonus,'fakirs').priests);
});
test('paid range adds 4 just once and only when needed; bridge/direct adjacency has priority; final area is free',()=>{
 for(const id of ['dwarves','fakirs']){
  const s=near(id);const base=s.players[id],n=g.dispatch(s,{type:'build',id:'x2'});
  assert.equal(n.players[id].priests,base.priests-(id==='fakirs'?1:0));
  assert.equal(n.players[id].workers,base.workers-1-(id==='dwarves'?2:0));assert.equal(n.players[id].vp,base.vp+4);
  assert.equal(n.offer,null);assert.deepEqual(n.towns,[]);assert.equal(n.active,'witches');
  const net={...n,players:{...n.players,[id]:{...n.players[id],workers:0,priests:0}}};assert.equal(final.largest(net,id,g.shippingReach),2);
  const bridge={...s,bridges:[{a:'x0',b:'x2',owner:'witches'}]},direct=g.dispatch(bridge,{type:'build',id:'x2'});
  assert.equal(direct.players[id].vp,base.vp);assert.equal(direct.players[id].workers,base.workers-1);assert.equal(direct.players[id].priests,base.priests);
  assert.throws(()=>g.dispatch(s,{type:'build',id:'x3'}));const strong=near(id,'stronghold');
  const dest=id==='fakirs'?'x3':'x2';const far=g.dispatch(strong,{type:'build',id:dest});
  assert.equal(far.players[id].workers,strong.players[id].workers-1-(id==='dwarves'?1:0));
  const empty={...s,players:{...s.players,[id]:{...base,workers:1,priests:0}}};assert.throws(()=>g.dispatch(empty,{type:'build',id:'x2'}));
 }
});
test('a two-spade plan can use exactly one paid jump, on either target; no temporary shipping or remote cult cleanup',()=>{
 const s=near('dwarves');s.players.dwarves.bowls=[0,0,12];s.board=[cell(0,'mountains','dwarves'),cell(1,'forest'),cell(2,'forest'),cell(-2,'forest'),cell(-1,'river')];
 const opts=g.plans(s,'double-spade');
 for(const [first,second] of [['x1','x2'],['x2','x1']]){
  const plan=opts.find(o=>o.cell===first&&o.second===second&&!o.build&&o.terrain==='mountains');assert.ok(plan);
  assert.equal(plan.rangeVP,4);assert.equal(plan.workerCost,2);const n=g.dispatch(s,plan.cmd);
  assert.equal(n.players.dwarves.workers,s.players.dwarves.workers-2);assert.equal(n.players.dwarves.vp,s.players.dwarves.vp+4);
 }
 assert.ok(!opts.some(o=>o.cell==='x2'&&o.second==='x-2'));assert.ok(!opts.some(o=>o.cell==='x-2'&&o.second==='x2'));
 const clean={...s,phase:'cult-spade',cleanup:{remaining:1,queue:['dwarves'],used:[]}};assert.ok(!g.options(clean).some(o=>o.cell==='x2'));
 const card={...s,bonus:{...s.bonus,held:{...s.bonus.held,dwarves:'bonus-passage'}}};assert.ok(!g.shippingReach(card,'dwarves').has('x-2'));
});
test('original-map Dwarf tunnel from F11 to H10 replays its exact payment, score and active seat',()=>{
 let s=g.initial(['dwarves','witches'],mode,3);
 for(const id of ['F11','A3','A10','A2'])s=g.dispatch(s,{type:'setup-dwelling',id});
 for(const id of ['bonus-cult','bonus-priest'])s=g.dispatch(s,{type:'setup-bonus',id});
 const before=s.players.dwarves,cmd={type:'build',id:'H10',after:true};
 const at=g.options(s).find(o=>o.cmd.type==='build'&&o.cell==='H10');assert.match(at.detail,/隧道付 2 工人/);
 assert.deepEqual(g.decode(g.encode(s)),s);s=g.dispatch(s,cmd);
 assert.equal(s.phase,'after');assert.equal(s.players.dwarves.workers,before.workers-3);
 assert.equal(s.players.dwarves.coins,before.coins-2);assert.equal(s.players.dwarves.vp,before.vp+4);
 assert.deepEqual(g.decode(g.encode(s)),s);s=g.dispatch(s,{type:'finish'});assert.equal(s.active,'witches');
 const save=JSON.parse(g.encode(s));for(const version of [14,15])assert.throws(()=>g.decode(JSON.stringify({...save,version})));
});
