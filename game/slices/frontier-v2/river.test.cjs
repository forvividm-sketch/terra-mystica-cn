'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const game=require('./model.js');
const cell=(s,id)=>s.board.find(h=>h.id===id);
const pick=(s,id,predicate)=>{const plan=game.plans(s,id).find(predicate);assert.ok(plan,id+' plan missing');return plan;};
const act=(s,cmd)=>game.dispatch(s,cmd,game.actor(s));
const pass={type:'pass'};
function hut(s,id,owner) {
  const h=cell(s,id);Object.assign(h,{owner,building:'dwelling',terrain:game.factions[owner].terrain});
}
function stocked(ids) {
  const s=game.initial(ids);s.players[s.active].bowls=[0,2,10]; return s;
}

test('printed practice bridge sites have two river hexes in common and require an owned endpoint',()=>{
  for (const s of [stocked(),stocked(game.seats)]) {
    assert.ok(s.bridgeSites.length);
    const d=(a,b)=>Math.max(Math.abs(a.q-b.q),Math.abs(a.r-b.r),Math.abs(a.q+a.r-b.q-b.r));
    for (const site of s.bridgeSites) {
      const a=cell(s,site.a), b=cell(s,site.b);
      assert.equal(d(a,b),2);
      assert.equal(s.board.filter(h=>h.terrain==='river' && d(a,h)===1 && d(b,h)===1).length,2);
    }
    assert.ok(game.plans(s,'bridge').every(o=>o.cmd.take===false));
    assert.ok(!game.plans(s,'engineer-bridge').length);
  }
});

test('building a bridge has no leech; it creates a direct connection to otherwise unreachable land',()=>{
  const s=stocked();hut(s,'B3','witches');
  assert.ok(!game.options(s).some(o=>o.cmd.type==='build' && o.cell==='A5'));
  const plan=pick(s,'bridge',p=>p.cell && [p.cell,p.second].includes('B3'));
  const next=act(s,plan.cmd);
  assert.equal(game.actor(next),'engineers');assert.equal(next.offer,null);assert.deepEqual(next.players.witches.bowls,[3,2,7]);
  assert.equal(next.bridges.length,1);assert.equal(s.bridges.length,0);assert.equal(next.usedPower.bridge,'witches');
  const again=act(next,pass);
  assert.ok(game.options(again).some(o=>o.cmd.type==='build' && o.cell==='A5'));
});

test('a bridge is direct for neighbors on both ends; engineers may build one without claiming the public action',()=>{
  const s=stocked(['engineers','witches']);hut(s,'A5','engineers');hut(s,'B3','witches');
  const plan=pick(s,'engineer-bridge',p=>p.cell);
  const n=act(s,plan.cmd);
  assert.equal(n.players.engineers.workers,s.players.engineers.workers-2);
  assert.equal(n.usedPower.bridge,undefined);assert.equal(n.offer,null);
  assert.ok(game.plans(n,'bridge').every(p=>p.cmd.take===false));
  const next=act(n,{type:'upgrade',id:'B3'});
  assert.equal(next.players.witches.coins,n.players.witches.coins-3);
  assert.deepEqual([next.offer.to,next.offer.amount],['engineers',1]);
  const opposite=act(next,{type:'leech',accept:false});
  const back=act(opposite,{type:'upgrade',id:'A5'});
  assert.equal(back.players.engineers.coins,opposite.players.engineers.coins-2);
  assert.equal(back.offer.to,'witches');assert.equal(back.offer.amount,2);
});

test('spades are atomically paid; optional dwelling keeps printed price and second-round score',()=>{
  const s=stocked();s.round=2;
  const single=pick(s,'spade',p=>p.cell==='A3' && p.build);assert.equal(single.workerCost,1);
  const n=act(s,single.cmd);
  assert.equal(cell(n,'A3').terrain,'forest');assert.equal(cell(n,'A3').owner,'witches');
  assert.equal(n.players.witches.workers,6);assert.equal(n.players.witches.coins,11);
  assert.equal(n.players.witches.vp,22);assert.equal(n.usedPower.spade,'witches');
  assert.deepEqual(n.players.witches.bowls,[4,2,6]);
  const distant=pick(s,'spade',p=>p.cell==='B1' && p.build);
  assert.equal(distant.workerCost,7);
  const before=JSON.stringify(s);
  assert.throws(()=>act(s,{...single.cmd,cell:'A5'}));assert.throws(()=>act(s,{...single.cmd,burn:1}));
  assert.throws(()=>game.dispatch(s,single.cmd,'engineers'));assert.equal(JSON.stringify(s),before);
});

test('double spades may split only after first reaches home; no new reach, second house or bought second spade',()=>{
  const s=stocked(), plans=game.plans(s,'double-spade');
  const p=pick(s,'double-spade',o=>o.cell==='A3' && o.build && o.second==='A2');
  assert.equal(p.terrain,'forest');assert.equal(p.secondTerrain,'lakes');
  assert.equal(p.workerCost,1);
  const n=act(s,p.cmd);
  assert.equal(cell(n,'A3').owner,'witches');assert.equal(cell(n,'A2').owner,null);
  assert.equal(cell(n,'A2').terrain,'lakes');assert.equal(s.usedPower['double-spade'],undefined);
  assert.ok(!plans.some(o=>o.cell==='A2' && o.second && o.terrain!=='forest'));
  assert.ok(!plans.some(o=>o.cell==='B3' && o.second));
  for(const cmd of [{...p.cmd,second:'A3'},{...p.cmd,second:'A5'},{...p.cmd,secondTerrain:'forest'},{...p.cmd,secondBuild:true}])
    assert.throws(()=>act(s,cmd));
});

test('explicit burn, waiver, after window, v4 replay and previous version rejection',()=>{
  let s=game.initial();
  const p=pick(s,'double-spade',o=>o.cell==='A3' && o.build && o.second==='A2');
  assert.equal(p.cmd.burn,1);const bad={...p.cmd};delete bad.burn;
  assert.throws(()=>act(s,bad));s=act(s,{...p.cmd,after:true});
  assert.equal(s.phase,'after');assert.deepEqual(s.players.witches.bowls,[8,3,0]);
  assert.deepEqual(game.decode(game.encode(s)),s);
  const save=JSON.parse(game.encode(s));assert.equal(save.version,12);
  for (const version of [2,3]) assert.throws(()=>game.decode(JSON.stringify({...save,version})));
  s=act(s,{type:'finish'});
  const decline=pick(s,'bridge',o=>o.cmd.take===false);
  s=act(s,decline.cmd);assert.equal(s.usedPower.bridge,'engineers');assert.equal(s.bridges.length,0);
  s=act(act(s,pass),pass);assert.equal(s.round,2);assert.deepEqual(s.usedPower,{});
});

test('on home terrain either spade action may build with zero digging, but loses every free spade',()=>{
  for (const id of ['spade','double-spade']) {
    const s=stocked();
    const only=game.plans(s,id).filter(x=>x.cell==='B3' && x.terrain==='forest');
    assert.equal(only.length,1);
    const p=only[0];
    assert.equal(p.build,true);assert.equal(p.second,null);assert.equal(p.coinCost,2);assert.equal(p.workerCost,1);
    const n=act(s,p.cmd);
    assert.equal(n.players.witches.workers,6);assert.equal(n.players.witches.coins,11);
    assert.equal(cell(n,'B3').owner,'witches');
    assert.throws(()=>act(s,{...p.cmd,second:'A3',secondTerrain:'forest'}));
    assert.throws(()=>act(s,{...p.cmd,build:false}));
  }
});

test('three used bridges exhaust both placement actions; public denial remains possible',()=>{
  const s=stocked(['engineers','witches']);hut(s,'A5','engineers');
  s.bridges=['B1','C1','D1'].map(a=>({owner:'engineers',a,b:'A1'}));
  assert.equal(game.plans(s,'engineer-bridge').length,0);
  assert.ok(game.plans(s,'bridge').every(p=>p.cmd.take===false));
  assert.throws(()=>act(s,{type:'spatial',id:'engineer-bridge',a:'A5',b:'B3'}));
});

test('five-seat spade dwelling pauses for three independent neighbors, then returns for post-action trades',()=>{
  const s=game.initial(game.seats), p=pick(s,'spade',o=>o.cell==='C4' && o.build);
  let n=act(s,{...p.cmd,after:true});
  assert.equal(n.phase,'offer');
  assert.deepEqual([n.offer,...n.queue].map(o=>[o.to,o.amount]),[['engineers',3],['desert',1],['wasteland',1]]);
  assert.deepEqual(game.decode(game.encode(n)),n);
  for (const accept of [false,true,false]) n=act(n,{type:'leech',accept});
  assert.equal(n.phase,'after');assert.equal(game.actor(n),'witches');
  const t=act(n,{type:'convert',id:'power-coin'});
  assert.equal(t.players.witches.coins,n.players.witches.coins+1);
  assert.equal(game.actor(act(t,{type:'finish'})),'engineers');
});

test('free spades turn either way, stop upon reaching home, and cannot further fund an opposing route',()=>{
  const s=game.initial();
  const once=game.plans(s,'spade'), twice=game.plans(s,'double-spade');
  assert.ok(once.some(o=>o.cell==='A3' && o.terrain==='swamp' && !o.build && o.workerCost===0));
  for (const t of ['lakes','mountains']) assert.ok(once.some(o=>o.cell==='B3' && o.terrain===t && !o.build));
  assert.ok(twice.some(o=>o.cell==='A3' && o.terrain==='plains' && o.workerCost===0));
  assert.ok(!twice.some(o=>o.cell==='A3' && o.terrain==='mountains')); // Beyond forest.
  assert.ok(!once.some(o=>o.cell==='A3' && o.terrain==='plains')); // Extra worker on a detour.
  const split=twice.find(o=>o.cell==='A3' && o.build && o.second==='A2' && o.secondTerrain==='plains');
  assert.ok(split);
  assert.equal(cell(act(s,split.cmd),'A2').terrain,'plains');
  assert.ok(twice.every(o=>!o.second || o.terrain==='forest'));
  assert.ok(once.every(o=>o.cell!=='B2' && o.cell!=='C3'));
});
