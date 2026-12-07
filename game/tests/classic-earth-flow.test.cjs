'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),g=require('../slices/frontier-v2/model.js');
const mode='classic-base-draw',ids=['alchemists','darklings','halflings','giants'];
const cell=(q,t,id,b='dwelling')=>({id:'x'+q,q,r:0,terrain:t,owner:id||null,building:id?b:null});
function fixture(id,b='trading-post',terrain='mountains'){
 let s=g.initial([id,'witches'],mode,3);while(s.setup)s=g.dispatch(s,g.options(s)[0].cmd);
 return {...s,board:[cell(0,g.factions[id].terrain,id,b),cell(1,terrain),cell(2,'forest','witches')],bridges:[],bridgeSites:[],
   roundTiles:['round-spade-earth',...s.roundTiles.slice(1)],players:{...s.players,[id]:{...s.players[id],workers:12,priests:3,coins:20,bowls:[0,0,12]}}};
}
test('each earth faction starts in v17 and shares its home color with an incompatible opposite faction',()=>{
 for(const [i,id] of ids.entries()){
  const s=g.initial([id,'witches'],mode,0);assert.equal(JSON.parse(g.encode(s)).version,17);
  assert.deepEqual(g.decode(g.encode(s)),s);assert.throws(()=>g.initial([id,['darklings','alchemists','cultists','wasteland'][i]],mode,0));
 }
 const dark=g.initial(['darklings','witches'],mode,0);assert.equal(dark.players.darklings.priests,1);assert.equal(dark.players.darklings.workers,1);
 assert.equal(dark.players.darklings.digRate,null);assert.equal(g.digOption(dark,'darklings'),null);
});
test('ordinary and public spades differ for Darklings and score exactly the used steps for Halflings and Giants',()=>{
 for(const [id,t,spentW,spentP,vp] of [['darklings','forest',0,1,4],['halflings','forest',3,0,3],['giants','wasteland',6,0,4]]){
  const s=fixture(id),n=g.dispatch(s,{type:'transform',id:'x1',terrain:t,build:false}),p=s.players[id];
  assert.equal(n.players[id].vp,p.vp+vp);assert.equal(n.players[id].workers,p.workers-spentW);assert.equal(n.players[id].priests,p.priests-spentP);
 }
 const d=fixture('darklings');const plan=g.plans(d,'spade').find(o=>o.cell==='x1'&&o.terrain==='swamp'&&!o.build);
 assert.ok(plan);const used=g.dispatch(d,plan.cmd);assert.equal(used.players.darklings.priests,d.players.darklings.priests-2);
 assert.equal(used.players.darklings.vp,d.players.darklings.vp+6+4);
 const giant=fixture('giants','stronghold');assert.ok(!g.options(giant).some(o=>o.cmd.type==='transform'&&o.cmd.terrain!=='wasteland'));
 const free=g.plans(giant,'giants-spades')[0];assert.ok(free);const usedG=g.dispatch(giant,free.cmd);
 assert.equal(usedG.players.giants.vp,giant.players.giants.vp+4);assert.ok(usedG.players.giants.strongholdUsed);
});
test('Alchemist bank trades preserve turn and their stronghold charges twelve once, then two per actual spade',()=>{
 let s=fixture('alchemists');s.players.alchemists.bowls=[6,6,0];
 const base=s.players.alchemists;s=g.dispatch(s,{type:'convert',id:'vp-coin'});assert.equal(s.active,'alchemists');assert.equal(s.players.alchemists.vp,base.vp-1);
 s=g.dispatch(s,{type:'convert',id:'coins-vp'});assert.equal(s.players.alchemists.vp,base.vp);assert.equal(s.players.alchemists.coins,base.coins-1);
 s=g.dispatch(s,{type:'stronghold',id:'x0'});assert.deepEqual(s.players.alchemists.bowls,[0,6,6]);
 s={...s,active:'alchemists'};s=g.dispatch(s,{type:'transform',id:'x1',terrain:'forest',build:false});
 assert.deepEqual(s.players.alchemists.bowls,[0,4,8]);assert.equal(g.income(s,'alchemists').coins,6+require('../slices/frontier-v2/classic-bonus.js').income(s.bonus,'alchemists').coins);
});
test('Darklings optional stronghold exchange is capped by workers, priest supply and three; Halflings build after their dig',()=>{
 let d=fixture('darklings');d.players.darklings.priests=5;d=g.dispatch(d,{type:'stronghold',id:'x0'});
 assert.equal(d.phase,'darklings-convert');assert.deepEqual(g.options(d).map(o=>o.cmd.count),[0,1,2]);
 d=g.dispatch(d,{type:'darklings-convert',count:2});assert.equal(d.players.darklings.priests,7);assert.equal(d.players.darklings.workers,6);
 let h=fixture('halflings','trading-post','desert');const vp=h.players.halflings.vp;h=g.dispatch(h,{type:'stronghold',id:'x0'});
 assert.equal(h.phase,'halfling-works');h=g.dispatch(h,{type:'halfling-dig',id:'x1',terrain:'plains',count:1});
 assert.equal(h.players.halflings.vp,vp+3);assert.equal(h.halflingWorks.remaining,2);
 h.players.witches={...h.players.witches,bowls:[5,7,0]};h=g.dispatch(h,{type:'halfling-build',id:'x1'});
 assert.equal(h.phase,'offer');assert.equal(h.offer.from,'halflings');h=g.dispatch(h,{type:'leech',accept:false});assert.equal(h.active,'witches');
});
test('cleanup spades reward only actual use; a Giant changes a non-home hex for two and cannot spend one',()=>{
 for(const id of ['halflings','alchemists','darklings','giants']){
  let s=fixture(id,'stronghold');s.players[id].bowls=[0,12,0];s.players[id].passed=true;
  s.players.witches.passed=true;s.firstPass=id;s.phase='cult-spade';
  s.cleanup={queue:[id,'witches'],used:[],remaining:2};
  s.roundTiles=['round-trading-air',...s.roundTiles.slice(1)];s.players.witches.cult.air=4;
  const opt=g.options(s).find(o=>o.cell&&(id==='giants'||o.cmd.count===1));
  const n=g.dispatch(s,opt.cmd),p=n.players[id],v=opt.cmd.count;
  assert.equal(p.vp,s.players[id].vp+(id==='halflings'?v:0));assert.equal(p.bowls[2],id==='alchemists'?v*2:0);
  assert.equal(p.priests,s.players[id].priests);assert.equal(p.workers,s.players[id].workers);
  if(id==='giants'){assert.equal(v,2);assert.equal(n.active,'witches');assert.equal(n.board[1].terrain,'wasteland');
    assert.ok(!g.options({...s,cleanup:{...s.cleanup,remaining:1}}).some(o=>o.cell));}
  else {const stop=g.dispatch(s,{type:'cult-spade-forfeit'});assert.deepEqual(stop.players[id],s.players[id]);}
 }
});
test('save restores the actual halfling stronghold in the middle of its three spades and keeps old versions distinct',()=>{
 let s=g.initial(['halflings','witches'],mode,3);while(s.setup)s=g.dispatch(s,g.options(s)[0].cmd);
 const post=g.options(s).find(o=>o.cmd.type==='upgrade');s=g.dispatch(s,post.cmd);
 while(s.phase==='offer')s=g.dispatch(s,{type:'leech',accept:false});
 s=g.dispatch(s,g.options(s).find(o=>o.cmd.type==='pass').cmd);
 const sh=g.options(s).find(o=>o.cmd.type==='stronghold');assert.ok(sh);s=g.dispatch(s,sh.cmd);
 while(s.phase==='offer')s=g.dispatch(s,{type:'leech',accept:false});
 assert.equal(s.phase,'halfling-works');s=g.dispatch(s,g.options(s).find(o=>o.cmd.type==='halfling-dig').cmd);
 assert.deepEqual(g.decode(g.encode(s)),s);s=g.dispatch(s,{type:'halfling-finish'});
 assert.deepEqual(g.decode(g.encode(s)),s);const save=JSON.parse(g.encode(s));save.version=16;assert.throws(()=>g.decode(JSON.stringify(save)));
});
