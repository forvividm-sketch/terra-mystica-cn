'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const game=require('../slices/frontier-v2/model.js');

test('new base-map solo games use the published starting VP for each human, and 20 for Automa',()=>{
  const groups={15:['engineers','cultists','darklings'],20:['wasteland','dwarves','halflings','mermaids','desert','lakes','witches'],
    25:['alchemists','auren','giants'],30:['fakirs']};
  for(const [points,ids] of Object.entries(groups))for(const human of ids){
    const s=game.initialSoloTable({seed:2027,human});
    assert.equal(s.players[human].vp,+points,human);
    assert.equal(s.players[s.solo.bot].vp,20);
  }
});

test('the second human uses the same VP table; the historical v22 starter is unchanged',()=>{
  const s=game.initialSoloTable({seed:2027,human:'engineers',secondHuman:'fakirs'});
  assert.deepEqual(s.order.map(id=>s.players[id].vp),[15,30,20]);
  const old=game.initialSolo('engineers',2027);
  assert.equal(game.decode(game.encode(old)).players.engineers.vp,15);
});
