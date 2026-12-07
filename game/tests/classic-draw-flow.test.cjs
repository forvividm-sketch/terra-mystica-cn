'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),g=require('../slices/frontier-v2/model.js');
const draw=require('../slices/frontier-v2/classic-draw.js');
const mode='classic-base-draw',ids=['witches','lakes'];
function deck(){
  let s=g.initial(ids,mode,3);
  while(s.setup){
    const opts=g.options(s),o=opts.find(o=>s.phase==='setup-bonus'&&s.active==='lakes'&&o.cmd.id==='bonus-priest')||opts[0];
    s=g.dispatch(s,o.cmd);
  }
  return s;
}
function pass(s){return g.dispatch(s,g.options(s).find(o=>o.cmd.type==='pass').cmd);}
function rewardRound(){
  let s=deck();
  s=g.dispatch(s,g.economy(s).find(o=>o.cmd.type==='power'&&o.cmd.id==='priest').cmd);
  s=g.dispatch(s,{type:'send-priest',id:'air',slot:0});
  s=g.dispatch(s,{type:'send-priest',id:'air',slot:1});
  return pass(pass(s));
}
test('draw tables persist seed including 0 and replay the same hidden draw without replacing previous versions',()=>{
  for(const seed of [0,1,3,0xffffffff]){
    const s=g.initial(ids,mode,seed),d=draw.draw(ids,seed),save=JSON.parse(g.encode(s));
    assert.equal(save.version,14);assert.equal(save.seed,seed);assert.deepEqual(s.roundTiles,d.roundTiles);assert.deepEqual(s.bonus.pool,d.bonusPool);
    assert.deepEqual(g.decode(JSON.stringify(save)),s);assert.deepEqual(g.replayStart(s),s);
    for(const bad of [-1,0x100000000,0.5,'0',null,undefined])assert.throws(()=>g.decode(JSON.stringify({...save,seed:bad})));
    assert.throws(()=>g.decode(JSON.stringify({...save,version:13})));
  }
  assert.ok(draw.validSeed(g.initial(ids,mode).seed));
  const broken={...g.initial(ids,mode,0),seed:undefined};assert.throws(()=>g.encode(broken));assert.throws(()=>g.replayStart(broken));
  assert.equal(JSON.parse(g.encode(g.initial(ids,'classic-base-five'))).version,13);
});
test('actual first pass determines the next-round cult spade order, saved mid-selection; next income arrives only at the end',()=>{
  let s=rewardRound();
  assert.equal(s.round,1);assert.equal(s.phase,'cult-spade');assert.equal(s.firstPass,'lakes');
  assert.deepEqual(s.cleanup,{queue:['lakes','witches'],remaining:1,used:[]});
  assert.equal(s.active,'lakes');assert.deepEqual(g.decode(g.encode(s)),s);
  assert.ok(g.options(s).every(o=>['cult-spade','cult-spade-forfeit'].includes(o.cmd.type)));
  const opt=g.options(s).find(o=>o.cell);
  assert.throws(()=>g.dispatch(s,opt.cmd,'witches'));assert.throws(()=>g.dispatch(s,{...opt.cmd,build:true}));
  const before=s.players,coins=s.bonus.coins,terrain=s.board.find(h=>h.id===opt.cell).terrain;
  s=g.dispatch(s,opt.cmd);assert.equal(s.phase,'cult-spade');assert.equal(s.round,1);assert.equal(s.active,'witches');
  assert.deepEqual(s.bonus.coins,coins);assert.deepEqual(s.players,before);
  assert.notEqual(s.board.find(h=>h.id===opt.cell).terrain,terrain);assert.deepEqual(g.decode(g.encode(s)),s);
  s=g.dispatch(s,{type:'cult-spade-forfeit'});assert.equal(s.round,2);assert.equal(s.phase,'action');assert.equal(s.active,'lakes');
  assert.equal(s.log.filter(l=>l.includes('收入：')).length,4);assert.deepEqual(g.decode(g.encode(s)),s);
});
test('a two-spade reward may split only between different legal hexes; no extra workers or dwellings',()=>{
  const fixture=rewardRound(),s={...fixture,cleanup:{...fixture.cleanup,remaining:2}};
  const options=g.options(s);assert.ok(options.some(o=>o.cmd.count===2&&!o.cmd.build));
  const opt=options.find(o=>o.cmd.count===1),next=g.dispatch(s,opt.cmd);
  assert.equal(next.active,'lakes');assert.equal(next.cleanup.remaining,1);assert.deepEqual(next.cleanup.used,[opt.cell]);
  assert.ok(!g.options(next).some(o=>o.cell===opt.cell));assert.throws(()=>g.dispatch(next,{...opt.cmd,count:2}));
  assert.deepEqual(next.players,s.players);assert.deepEqual(next.board.filter(h=>h.building),s.board.filter(h=>h.building));
  const last=g.dispatch(next,{type:'cult-spade-forfeit'});assert.equal(last.active,'witches');assert.deepEqual(last.cleanup.used,[]);
});
test('cult spades use only permanent shipping, may be forfeited without a target and never award final-round actions',()=>{
  const real=rewardRound(),cell=(q,terrain,owner=null)=>({id:'x'+q,q,r:0,terrain,owner,building:owner?'dwelling':null});
  const s={...real,board:[cell(0,'lakes','lakes'),cell(1,'river'),cell(2,'plains')],bridges:[],
    bonus:{...real.bonus,held:{...real.bonus.held,lakes:'bonus-passage'}}};
  assert.deepEqual(g.options(s).map(o=>o.cmd),[{type:'cult-spade-forfeit'}]);
  const ships={...s,players:{...s.players,lakes:{...s.players.lakes,shipping:1}}};
  assert.ok(g.options(ships).some(o=>o.cell==='x2'));
  assert.throws(()=>g.dispatch(ships,{type:'convert',id:'priest-worker'}));assert.throws(()=>g.dispatch(ships,{type:'pass'}));
  let final=deck();final={...final,round:6,roundTiles:[...final.roundTiles.slice(0,5),'round-trading-air'],
    players:{...final.players,witches:{...final.players.witches,cult:{...final.players.witches.cult,air:8}}}};
  final=pass(pass(final));assert.equal(final.phase,'done');assert.equal(final.cleanup,undefined);
  assert.equal(final.log.filter(l=>l.includes('收入：')).length,2);
});
