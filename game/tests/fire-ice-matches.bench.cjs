'use strict';
const assert=require('node:assert/strict'),game=require('../slices/frontier-v2/model.js');
const groups=[
  ['shapeshifters','yetis','acolytes','halflings','mermaids'],
  ['riverwalkers','ice-maidens','dragonlords','fakirs','wasteland'],
  ['riverwalkers','yetis','dragonlords','dwarves','cultists'],
  ['shapeshifters','ice-maidens','acolytes','alchemists','engineers']
];
let decisions=0,longest=0;
const actions={};
for(let seed=0;seed<48;seed++){
  const order=groups[seed%4],map=game.fireIceMaps[seed%3];
  let s=game.initial(order,'fire-ice',seed,'v3',{map,variableOrder:seed%2===1});
  while(s.phase!=='done'){
    const id=game.actor(s),difficulty=(order.indexOf(id)+Math.floor(seed/4))%3?'standard':'easy';
    const cmd=game.computer(s,difficulty);assert.ok(cmd,'seed '+seed+' '+id+' '+s.phase);
    actions[cmd.type]=(actions[cmd.type]||0)+1;
    s=game.dispatch(s,cmd,id);decisions++;
    assert.ok(s.actions.length<600,'decision loop in seed '+seed);
    for(const p of Object.values(s.players)){
      assert.ok([p.vp,p.workers,p.coins,p.priests,...p.bowls].every(n=>Number.isInteger(n)&&n>=0),'invalid balance in seed '+seed);
    }
  }
  longest=Math.max(longest,s.actions.length);assert.equal(s.round,6);
  assert.deepEqual(game.decode(game.encode(s)),s);
}
console.log(JSON.stringify({games:48,decisions,longest,actions},null,2));
