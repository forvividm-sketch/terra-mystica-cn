'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const g=require('../slices/frontier-v2/model.js');
const sail={type:'shipping'}, pass={type:'pass'};
const hut=(id,q,r,owner,building='dwelling')=>({id,q,r,owner,building,terrain:g.factions[owner].terrain});
const land=(id,q,r,terrain='forest')=>({id,q,r,terrain,owner:null,building:null});
function scenario(...board){
  const s=g.initial();Object.assign(s,{board,bridgeSites:[],bridges:[]});
  Object.assign(s.players.witches,{shipping:1,bowls:[0,0,12]});return s;
}
for(const faction of g.seats)test(faction+' pays four coins and one priest per level and scores the new space',()=>{
  let s=g.initial([faction,g.seats.find(id=>id!==faction)]);
  assert.equal(s.players[faction].shipping,0);assert.throws(()=>g.dispatch(s,sail));
  Object.assign(s.players[faction],{coins:16,priests:4});
  for(const [i,points] of [22,25,29].entries()){
    const old=s;s=g.dispatch(s,{...sail,after:true});const p=s.players[faction];
    assert.deepEqual([p.shipping,p.vp,p.coins,p.priests],[i+1,points,12-4*i,3-i]);
    assert.equal(g.priestSupply(s,faction),g.priestSupply(old,faction)+1);
    assert.equal(s.phase,'after');assert.throws(()=>g.dispatch(s,sail));
    s=g.dispatch(s,{type:'finish'});if(i===0)s=g.dispatch(s,pass);
  }
  assert.throws(()=>g.dispatch(s,sail));
});
test('river distance follows branches and stops at land and empty bridgeheads',()=>{
  const s=scenario(hut('home',0,0,'witches'),land('r1',1,0,'river'),land('r2',2,0,'river'),
    land('fork',1,1,'river'),land('one',2,-1),land('two',3,0),land('bend',1,2),
    land('beyond',4,0,'river'),land('far',5,0),land('bridgehead',0,-3),land('bridgeriver',0,-4,'river'),land('remote',0,-5));
  s.bridges=[{owner:'engineers',a:'home',b:'bridgehead'}];
  for(const n of [0,1,2,3]){
    const reach=g.shippingReach(s,'witches',n);
    assert.equal(reach.get('bridgehead'),0);assert.equal(reach.get('one'),n>=1?1:undefined);
    for(const id of ['two','bend'])assert.equal(reach.get(id),n>=2?2:undefined);
    for(const id of ['r1','r2','fork','far','remote'])assert.equal(reach.has(id),false);
  }
});
test('a river grants no neighbor discount or power, a bridge grants both; a rival cannot claim an occupied bank',()=>{
  const s=scenario(hut('home',0,0,'witches'),land('left',1,0,'river'),land('bank',2,0),land('right',3,0,'river'),hut('rival',4,0,'engineers'));
  s.players.engineers.shipping=1;
  const n=g.dispatch(s,{type:'build',id:'bank'});
  assert.equal(n.offer,null);assert.ok(g.options(n).every(o=>o.cmd.id!=='bank'));
  assert.ok(g.plans(n,'double-spade').every(o=>o.cell!=='bank' && o.second!=='bank'));
  const t=g.dispatch(n,pass), upgrade={type:'upgrade',id:'bank'};
  const plain=g.dispatch(t,upgrade);assert.equal(plain.players.witches.coins,t.players.witches.coins-6);assert.equal(plain.offer,null);
  const bridged=g.dispatch({...t,bridges:[{owner:'engineers',a:'bank',b:'rival'}]},upgrade);
  assert.equal(bridged.players.witches.coins,t.players.witches.coins-3);assert.equal(bridged.offer.to,'engineers');
});
test('shipping does not join towns; a bridge joins the same four buildings',()=>{
  const s=scenario(hut('home',0,0,'witches','temple'),hut('t1',-1,0,'witches','trading-post'),
    hut('t2',-2,0,'witches','trading-post'),land('river',1,0,'river'),land('bank',2,0));
  const build={type:'build',id:'bank'};
  assert.equal(g.dispatch(s,build).towns.length,0);
  const n=g.dispatch({...s,bridges:[{owner:'witches',a:'home',b:'bank'}]},build);
  assert.equal(n.towns.length,1);assert.equal(n.phase,'town');
});
test('power spades may target either bank only when reachable before the action',()=>{
  const s=scenario(hut('home',0,0,'witches'),land('river',1,0,'river'),land('bank',2,0,'lakes'),
    land('same-bank',-1,0,'mountains'),land('inland',3,0,'mountains'));
  const plans=g.plans(s,'double-spade');
  for(const [cell,second] of [['bank','same-bank'],['same-bank','bank']]){
    const p=plans.find(o=>o.cell===cell && o.build && o.second===second && o.secondTerrain==='forest');assert.ok(p);
    const n=g.dispatch(s,p.cmd);assert.equal(n.board.find(h=>h.id===cell).owner,'witches');
    assert.equal(n.board.find(h=>h.id===second).owner,null);assert.equal(n.board.find(h=>h.id===second).terrain,'forest');
    assert.throws(()=>g.dispatch(s,{...p.cmd,second:'inland'}));
  }
  assert.ok(plans.every(o=>o.cell!=='inland' && o.second!=='inland'));
  assert.ok(g.options(s).some(o=>o.cmd.type==='transform' && o.cmd.id==='bank' && o.cmd.build));
});
test('v8 restores the post-shipping window; v7 cannot sail or gain shipping on replay',()=>{
  const s=g.decode(JSON.stringify({version:8,scenario:'frontier-two-rounds',order:['witches','engineers'],actions:[]}));
  const convert={type:'convert',id:'power-priest'}, ready=g.dispatch(s,convert);
  assert.throws(()=>g.dispatch(ready,sail,'engineers'));assert.throws(()=>g.dispatch(ready,{...sail,vp:4}));
  assert.throws(()=>g.dispatch({...ready,players:{...ready.players,witches:{...ready.players.witches,coins:3}}},sail));
  const n=g.dispatch(ready,{...sail,after:true}),save=JSON.parse(g.encode(n));
  assert.equal(save.version,8);assert.deepEqual(g.decode(JSON.stringify(save)),n);assert.deepEqual(g.replayStart(n),s);
  for(const version of [2,3,4,5,6,7])assert.throws(()=>g.decode(JSON.stringify({...save,version})));
  const old=g.decode(JSON.stringify({...save,version:7,actions:[convert]}));
  assert.equal(JSON.parse(g.encode(old)).version,7);assert.throws(()=>g.dispatch(old,sail));assert.deepEqual(g.dispatch(g.replayStart(old),convert),old);
});
