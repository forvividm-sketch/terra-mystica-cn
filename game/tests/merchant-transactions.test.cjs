const test=require('node:test'),a=require('node:assert/strict');
const game=require('../slices/frontier-v2/model.js'),fleet=require('../slices/frontier-v2/merchants-fleet.js');
const make=ids=>{
  const s=game.initial(ids,'fire-ice-merchants',23,'v3',{map:'original',final:'trade-markers'});
  delete s.fiSetup;s.setup=null;s.active=ids[0];s.phase='action';
  s.board=[
    {id:'PORT',q:0,r:0,owner:ids[0],building:'dwelling',terrain:'forest'},
    {id:'SEA',q:1,r:0,owner:null,building:null,terrain:'river'},
    {id:'POST',q:2,r:0,owner:ids[1],building:'trading-post',terrain:'mountains'},
    {id:'HOME',q:1,r:1,owner:null,building:null,terrain:'forest'}
  ];s.bridgeSites=[];s.fleet=fleet.dock(s,ids[0],'PORT').fleet;
  for(const id of ids)Object.assign(s.players[id],{coins:20,workers:7,priests:2,bowls:[3,4,5],vp:24});
  return s;
};
const choose=(s,pred,who)=>{const row=game.mapOptions(s).find(pred);a.ok(row,s.phase+': '+JSON.stringify(game.mapOptions(s).slice(0,10)));return game.dispatch(s,row.cmd,who);};
test('acquire, sail, foreign trade, decline and resume after-window only after reward; input remains immutable',()=>{
  let s=make(['witches','engineers']);s.players.witches.shipping=1;s.roundTiles=['ms-r09',...s.roundTiles.slice(1)];
  const original=s,ref=structuredClone(s);
  s=game.dispatch(s,{type:'sea-obtain',source:'power',after:true});
  a.equal(s.phase,'sea-choice');s=choose(s,o=>o.cmd.type==='sea-launch');a.equal(s.phase,'after');
  a.deepEqual(original,ref);a.deepEqual(s.fleet.ships.witches,['SEA',null,null]);
  s=game.dispatch(s,{type:'finish'});s=choose(s,o=>o.cmd.type==='pass');a.equal(s.active,'witches');
  s=game.dispatch(s,{type:'sea-begin',source:'board',after:true});
  s=choose(s,o=>o.cmd.type==='sea-sail'&&o.cmd.to==='POST');
  if(s.phase==='sea-move')s=choose(s,o=>o.cmd.type==='sea-end-move');
  const score=s.players.witches.vp;
  s=choose(s,o=>o.cmd.type==='sea-trade');a.equal(game.actor(s),'engineers');a.throws(()=>game.dispatch(s,{type:'leech',accept:true},'witches'));
  s=game.dispatch(s,{type:'leech',accept:false});a.equal(s.active,'witches');a.equal(s.phase,'after');
  a.deepEqual(s.fleet.markers.witches,['POST']);a.equal(s.players.witches.vp-score,3);
  a.deepEqual(s.fleet.ships.witches,[null,null,null]);
});
test('a ship opens remote land and can pay the dwelling, but does not join final networks',()=>{
  let s=make(['witches','engineers']);s=fleet.launch(s,'witches','SEA');
  s.players.witches.coins=0;s.players.witches.workers=0;
  a.equal(game.shippingReach(s,'witches',0).has('HOME'),false);
  let row=game.options(s).find(o=>o.cmd.type==='build'&&o.cmd.id==='HOME'&&o.cmd.ship===0);a.ok(row);
  a.throws(()=>game.dispatch(s,{...row.cmd,ship:2}));
  s=game.dispatch(s,row.cmd);a.equal(s.board.find(h=>h.id==='HOME').owner,'witches');
  a.deepEqual(s.fleet.ships.witches,[null,null,null]);a.equal(s.players.witches.coins,0);
});
test('Yeti repeat on the maritime board needs both large structures; discount applies from the beginning',()=>{
  let s=make(['yetis','engineers']);s.usedPower['sea-obtain']='engineers';s.board[0].building='stronghold';
  a.ok(!game.mapOptions(s).some(o=>o.cmd.type==='sea-obtain'&&o.cmd.source==='power'));
  s={...s,board:[...s.board,{id:'YARD',q:0,r:1,owner:'yetis',building:'shipyard',terrain:'ice'}]};
  s=game.dispatch(s,{type:'sea-obtain',source:'power'});a.equal(s.players.yetis.bowls[2],2);
});
test('Giants cannot score trade spades for transforming their existing wasteland into itself',()=>{
  const s=make(['giants','engineers']);s.board=s.board.map(h=>h.id==='HOME'?{...h,terrain:'wasteland'}:h);
  s.players.giants.shipping=1;s.phase='sea-choice';s.seaJobs=[{id:'giants',kind:'dig',steps:2,restricted:0,allowed:['HOME']}];
  const digs=game.mapOptions(s).filter(o=>o.cmd.type==='sea-dig');a.ok(digs.length);a.ok(digs.every(o=>o.cmd.build));
  const before=s.players.giants.vp;s.roundTiles[0]='ms-r07';const n=game.dispatch(s,digs[0].cmd);a.equal(n.players.giants.vp,before);
});
test('Auren start with a key only with merchants; single expansion cannot silently enable a Fire and Ice final tile',()=>{
  const ids=['auren','engineers'];
  a.equal(game.initial(ids,'merchants',1).players.auren.keys,1);
  a.equal(game.initial(ids,'fire-ice',1).players.auren.keys,0);
  a.throws(()=>game.initial(ids,'merchants',1,'v3',{final:'distance'}));
});
