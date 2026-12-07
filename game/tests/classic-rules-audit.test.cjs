const test=require('node:test');
const assert=require('node:assert/strict');
const M=require('../slices/frontier-v2/model.js');

// B01 pp. 9-10; BGG FAQ 2.1 and 2.12. Replace the map with a two-land teaching position.
function fixture(target,mode='classic-base-draw'){
  const s=M.initial(['witches','engineers'],mode,712);
  s.board=[{id:'A1',q:0,r:0,terrain:'forest',owner:'witches',building:'dwelling'},
    {id:'A2',q:1,r:0,terrain:target,owner:null,building:null}];
  s.setup=null;s.phase='action';s.active='witches';
  s.players.witches.workers=21;s.players.witches.coins=4;s.players.witches.bowls=[0,0,12];
  s.bonus.held.witches='bonus-spade';s.roundTiles[0]='round-spade-earth';
  return s;
}
function digs(s,target,build=false){
  return M.mapOptions(s).map(o=>o.cmd).filter(cmd=>cmd.type==='transform' && cmd.id==='A2' && cmd.terrain===target && cmd.build===build);
}
test('paid transform may leave an empty home hex, stop short, and score the actual 1 or 6 spades',()=>{
  const s=fixture('forest');
  const outcomes=digs(s,'mountains').map(cmd=>M.dispatch(s,cmd,'witches'));
  assert.deepEqual(outcomes.map(out=>[21-out.players.witches.workers,out.players.witches.vp-s.players.witches.vp])
    .sort((a,b)=>a[0]-b[0]),[[3,2],[18,12]]);
  assert.ok(outcomes.every(out=>out.board[1].terrain==='mountains' && out.board[1].owner===null));
  assert.equal(digs(s,'forest').length,0,'no round trip back to the starting terrain');
});
test('ordinary digging cannot pass the home terrain or reverse direction in the same action',()=>{
  const s=fixture('lakes');
  // Blue to grey via green is forbidden. The legal way is blue-black-brown-yellow-red-grey.
  const choices=digs(s,'mountains');
  assert.equal(choices.length,1);
  const out=M.dispatch(s,choices[0],'witches');
  assert.equal(s.players.witches.workers-out.players.witches.workers,15);
  assert.equal(out.players.witches.vp-s.players.witches.vp,10);
  s.players.witches.workers=14;
  assert.equal(digs(s,'mountains').length,0,'the cheaper route through a home forest must not leak');
});
test('two routes ending at home may both build; cost and spade points reflect the chosen path',()=>{
  const s=fixture('lakes');
  const paths=digs(s,'forest',true).map(cmd=>M.dispatch(s,cmd,'witches'));
  assert.deepEqual(paths.map(out=>[s.players.witches.workers-out.players.witches.workers,
    s.players.witches.coins-out.players.witches.coins,out.players.witches.vp-s.players.witches.vp])
    .sort((a,b)=>a[0]-b[0]),[[4,2,2],[19,2,12]]);
  assert.ok(paths.every(out=>out.board[1].owner==='witches' && out.board[1].building==='dwelling'));
});
test('the bonus spade requires actual terraforming; public spade power may still be forfeited',()=>{
  const s=fixture('forest');
  const plans=M.plans(s,'bonus-spade');
  assert.ok(plans.length>0,'an empty home terrain can itself be transformed');
  assert.ok(plans.every(p=>p.cell && p.spades>0 && p.cmd.terrain!=='forest'),'no special action without its effect');
  assert.throws(()=>M.dispatch(s,{type:'spatial',id:'bonus-spade',cell:'A2',terrain:'forest',build:true},'witches'));
  assert.ok(M.plans(s,'spade').some(p=>p.cmd.take===false));
});
test('v13 replay keeps the older transform menu and bonus-spade action',()=>{
  const s=fixture('forest','classic-base-five');
  assert.equal(digs(s,'mountains').length,0);
  assert.ok(M.plans(s,'bonus-spade').some(p=>p.cell==='A2' && p.cmd.build && p.spades===0));
});
