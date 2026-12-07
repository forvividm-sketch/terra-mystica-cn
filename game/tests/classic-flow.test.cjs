'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const g=require('../slices/frontier-v2/model.js'),bonus=require('../slices/frontier-v2/classic-bonus.js');
const ids=['witches','engineers'],mode='classic-base-five';
function prepared(cards={}){
  let s=g.initial(ids,mode);
  while(s.setup){
    const opts=g.options(s);
    const o=opts.find(o=>s.phase==='setup-bonus'&&o.cmd.id===cards[s.active])||opts[0];
    s=g.dispatch(s,o.cmd);
  }
  return s;
}
test('classic setup uses original map, v13 replay and one first income grant, without disturbing older modes',()=>{
  let s=g.initial(ids,mode);
  assert.equal(s.board.length,113);assert.equal(s.bridgeSites.length,29);assert.equal(s.scenario,mode);
  assert.equal(JSON.parse(g.encode(s)).version,13);
  while(s.phase.startsWith('setup-')){
    assert.deepEqual(g.decode(g.encode(s)),s);
    s=g.dispatch(s,g.options(s)[0].cmd);
  }
  assert.equal(s.round,1);assert.equal(s.phase,'action');assert.equal(s.active,ids[0]);
  for(const id of ids){
    const p=s.players[id],inc=g.income(s,id);
    assert.equal(p.workers,(id==='witches'?3:2)+inc.workers);
    assert.equal(p.coins,(id==='witches'?15:10)+inc.coins);
    assert.equal(p.vp,id==='witches'?20:15);
  }
  assert.equal(s.log.filter(l=>l.includes('收入：')).length,2);assert.deepEqual(g.decode(g.encode(s)),s);
  for(const other of ['frontier-two-rounds','frontier-six-rounds']){
    const legacy=g.initial(ids,other);assert.equal(JSON.parse(g.encode(legacy)).version,12);
    assert.throws(()=>g.dispatch(legacy,{type:'setup-bonus',id:'bonus-cult'}));
  }
  const wrong=JSON.parse(g.encode(s));wrong.version=12;assert.throws(()=>g.decode(JSON.stringify(wrong)));
});
test('pass exchanges an available card, credits piled coins, scores only discarded cards and seeds only the three free cards',()=>{
  let s=prepared();
  const simulate=(before,id)=>{
    const held=before.bonus.held[id],opts=g.options(before).filter(o=>o.cmd.type==='pass');
    assert.equal(opts.length,3);assert.ok(opts.every(o=>o.cmd.bonus!==held));
    assert.throws(()=>g.dispatch(before,{type:'pass'}));assert.throws(()=>g.dispatch(before,{type:'pass',bonus:held}));
    const cmd=opts[0].cmd, r=before.round,newCard=cmd.bonus,oldC=before.players[id].coins;
    const oldVp=before.players[id].vp,delta=bonus.passPoints(before.bonus,id,before.board,before.players[id].shipping);
    const next=g.dispatch(before,cmd,id);
    assert.equal(next.bonus.held[id],newCard);
    assert.equal(next.players[id].vp,oldVp+delta);
    assert.equal(next.players[id].coins,oldC+before.bonus.coins[newCard]+(r!==next.round?g.income(next,id).coins:0));
    return next;
  };
  while(s.round<6){s=simulate(s,'witches');const old=s;s=simulate(s,'engineers');
    assert.ok(bonus.available(s.bonus).every(k=>s.bonus.coins[k]>=1));assert.equal(s.round,old.round+1);}
  const coins={...s.bonus.coins};s=g.dispatch(s,{type:'pass'});s=g.dispatch(s,{type:'pass'});
  assert.equal(s.phase,'done');assert.deepEqual(s.bonus.coins,coins);assert.ok(s.finalScore?.winners.length);
  assert.deepEqual(g.decode(g.encode(s)),s);
});
test('cult bonus and spade bonus use separate once-per-round actions, without consuming public spaces or charging power',()=>{
  let s=prepared({witches:'bonus-cult',engineers:'bonus-spade'});
  assert.equal(s.bonus.held.witches,'bonus-cult');assert.equal(s.bonus.held.engineers,'bonus-spade');
  const start=s.players.witches.cult.air, cmd={type:'bonus-cult',element:'air',after:true};
  s=g.dispatch(s,cmd);assert.equal(s.phase,'after');assert.equal(s.players.witches.cult.air,start+1);assert.ok(s.bonus.used.witches);
  s=g.dispatch(s,{type:'finish'});const p=s.players.engineers;
  const plans=g.plans(s,'bonus-spade'),o=plans.find(o=>!o.cmd.build&&!o.workerCost);
  assert.ok(o);assert.ok(!plans.some(q=>q.cmd.take===false));
  s=g.dispatch(s,o.cmd);assert.deepEqual(s.players.engineers.bowls,p.bowls);
  assert.ok(s.bonus.used.engineers);assert.deepEqual(s.usedPower,{});
  assert.throws(()=>g.dispatch(s,{type:'bonus-cult',element:'air'}));assert.deepEqual(g.decode(g.encode(s)),s);
});
test('temporary shipping reaches an action target but gives no neighbor, permanent shipping, town or final-area connection',()=>{
  let s=prepared({witches:'bonus-passage'});assert.equal(s.bonus.held.witches,'bonus-passage');
  const cell=(q,terrain,owner=null)=>({id:'x'+q,q,r:0,terrain,owner,building:owner?'dwelling':null});
  s={...s,board:[cell(0,'forest','witches'),cell(1,'river'),cell(2,'forest'),cell(3,'river'),cell(4,'mountains','engineers')],
    bridgeSites:[],bridges:[]};
  assert.equal(s.players.witches.shipping,0);assert.equal(g.shippingReach(s,'witches').get('x2'),1);
  assert.equal(g.shippingReach(s,'witches',0).has('x2'),false);
  const n=g.dispatch(s,{type:'build',id:'x2'});
  assert.equal(n.offer,null);assert.deepEqual(n.towns,[]);assert.equal(n.active,'engineers');
  assert.equal(n.players.witches.shipping,0);
  const score=require('../slices/frontier-v2/classic-final.js').score(n,g.shippingReach);
  assert.equal(score.seats.witches.size,1);
  assert.equal(g.shippingReach({...s,phase:'done'},'witches').has('x2'),false);
});
test('using the cult scroll does not use the separate favor action; taking a new scroll resets only its receiving seat',()=>{
  let s=prepared({witches:'bonus-cult'});
  s={...s,players:{...s.players,witches:{...s.players.witches,favors:['favor-water-2']}}};
  const card={type:'bonus-cult',element:'fire'},favor={type:'favor-action',id:'fire'};
  s=g.dispatch(s,card);
  s=g.dispatch(s,g.options(s).find(o=>o.cmd.type==='pass').cmd);
  assert.ok(s.bonus.used.witches);assert.equal(s.players.witches.favorActionUsed,false);
  assert.throws(()=>g.dispatch(s,card));s=g.dispatch(s,favor);assert.ok(s.players.witches.favorActionUsed);
  s=g.dispatch(s,g.options(s).find(o=>o.cmd.type==='pass').cmd);
  assert.equal(s.round,2);assert.equal(s.bonus.used.witches,false);assert.equal(s.players.witches.favorActionUsed,false);
});
