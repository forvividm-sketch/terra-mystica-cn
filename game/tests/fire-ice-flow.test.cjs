const test=require('node:test'),assert=require('node:assert/strict');
const game=require('../slices/frontier-v2/model.js');
const start=(order,settings={})=>game.initial(order,'fire-ice',3,'v3',settings);
test('expansion seat pool and settings are separate from all classic saves',()=>{
  assert.equal(game.classicSeats.length,14);assert.equal(game.fireIceSeats.length,20);
  assert.throws(()=>game.initial(['yetis','witches'],'classic-base-draw',3));
  assert.throws(()=>start(['yetis','ice-maidens']));assert.throws(()=>start(['acolytes','dragonlords']));
  assert.throws(()=>start(['riverwalkers','shapeshifters']));
  assert.throws(()=>start(['yetis','witches'],{startTerrains:{yetis:'forest'}}));
  assert.throws(()=>start(['yetis','witches'],{variableOrder:1}));
  let s=start(['yetis','witches']);assert.equal(JSON.parse(game.encode(s)).version,20);
  const choose=game.options(s).find(x=>x.cmd.type==='fi-terrain');
  assert.ok(choose);assert.throws(()=>game.dispatch(s,choose.cmd,'witches'));
  s=game.dispatch(s,choose.cmd);assert.deepEqual(game.decode(game.encode(s)),s);
});
for(const [seed,order] of [
  [11,['ice-maidens','dragonlords','shapeshifters','witches','engineers']],
  [19,['acolytes','yetis','mermaids','giants','riverwalkers']]
])test('five mixed-difficulty seats play and reproduce a complete expansion table '+seed,()=>{
  let s=game.initial(order,'fire-ice',seed,'v3',{variableOrder:true,final:'outposts'});
  while(s.phase!=='done'){
    assert.ok(s.actions.length<900,'unexpected loop '+s.phase);
    const who=game.actor(s),cmd=game.computer(s,order.indexOf(who)%2?'easy':'standard');
    assert.ok(cmd,who+' '+s.phase);s=game.dispatch(s,cmd,who);
  }
  assert.equal(s.round,6);assert.deepEqual(game.decode(game.encode(s)),s);
  for(const p of Object.values(s.players)){assert.ok(Number.isFinite(p.vp));assert.ok(p.bowls.every(x=>Number.isInteger(x)&&x>=0));}
  assert.ok(s.finalScore.winners.length);assert.ok(s.finalScore.fireIce);
});
test('a known opening on the Fire & Ice board freezes A7 for the printed cost',()=>{
  let s=start(['yetis','dragonlords'],{map:'fire-ice',final:'outposts',variableOrder:true,startTerrains:{yetis:'forest',dragonlords:'swamp'}});
  const commands=[...['A8','A4','B12','C1'].map(id=>({type:'setup-dwelling',id})),
    {type:'setup-bonus',id:'bonus-priest'},{type:'setup-bonus',id:'bonus-cult'}];
  for(const cmd of commands)s=game.dispatch(s,cmd);
  const a=game.dispatch(s,{type:'transform',id:'A7',terrain:'ice',build:true});
  assert.equal(a.board.find(h=>h.id==='A7').owner,'yetis');assert.equal(s.players.yetis.workers-a.players.yetis.workers,4);
  assert.equal(s.players.yetis.coins-a.players.yetis.coins,2);assert.deepEqual(game.decode(game.encode(a)),a);
});
test('auction replay, not a supplied points table, sets the order and opening VP',()=>{
  const auction=require('../slices/frontier-v2/fire-ice-auction.js');
  const seats=['witches','engineers','lakes'];let a=auction.create(seats,3);
  while(a.phase!=='done')a=auction.apply(a,auction.computer(a,'standard'),a.actor);
  const outcome=auction.result(a),settings={auction:{seats,actions:a.actions},map:'revised',final:'settlements'};
  const s=start(outcome.order,settings);
  for(const id of outcome.order)assert.equal(s.players[id].vp,40-outcome.prices[id]);
  assert.deepEqual(game.decode(game.encode(s)),s);
  assert.throws(()=>start([...outcome.order].reverse(),settings));
  assert.throws(()=>start(outcome.order,{...settings,auction:{seats,actions:a.actions.slice(0,-1)}}));
});
