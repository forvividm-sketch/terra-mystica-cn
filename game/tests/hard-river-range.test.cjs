'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const game=require('../slices/frontier-v2/model.js'),fleet=require('../slices/frontier-v2/merchants-fleet.js');
const map=require('../slices/frontier-v2/merchants-map.js');
const water=(id,q,r)=>({id,q,r,terrain:'river',owner:null,building:null});
const land=(id,q,r,owner,building)=>({id,q,r,terrain:'plains',owner,building});
const rw='riverwalkers',hard=s=>game.computer(s,'hard');
function table({power=1,marked=false,noCanal=false}={}){
  const s=game.initial([rw,'engineers','witches'],'fire-ice-merchants',17,'v3',{map:noCanal?'fjords':'original',final:'none'});
  delete s.fiSetup;s.setup=null;s.phase='sea-trade';s.active=rw;
  s.board=[land('PORT',0,0,rw,'dwelling'),water('A',0,-1),water('B',0,1),water('D4',0,2),
    water('F4',8,6),water('T',9,6),land('FAR',10,6,'engineers','shipyard'),land('NOW',20,0,'witches','shipyard')];
  s.bridgeSites=[];s.fleet.docks[rw]='PORT';s.fleet.usedMove[rw]=true;
  s.fleet.ships[rw]=['NOW',null,null];s.fleet.trades=[{id:rw,ship:0,cell:'NOW'}];
  s.players[rw].shipping=1;s.players[rw].bowls=[0,2,power];s.bonus.held[rw]='bonus-treasury';
  if(marked)s.fleet.markers[rw]=['FAR'];return s;
}
function moveFrom(s,at){
  const move={...s,phase:'sea-move',fleet:{...s.fleet,trades:[],ships:{...s.fleet.ships,[rw]:[at,null,null]},
    movement:{id:rw,moved:[],source:'board'}}};
  return move;
}
test('hard Riverwalkers relaunch next to a compulsory canal when the fourth space is a payable unmarked shipyard',()=>{
  const s=table(),route=fleet.moveOptions(moveFrom(s,'B'),rw,map.canals(s.fireIce.map)).find(o=>o.cmd.to==='FAR');
  assert.deepEqual([route.steps,route.cmd.pay],[4,3]);
  assert.deepEqual(hard(s),{type:'sea-trade',ship:0,cell:'NOW',reward:'relaunch',at:'B'});
  assert.doesNotThrow(()=>game.dispatch(s,hard(s)));
});
test('no phantom fourth space when the canal, ready power or unused trade destination is missing',()=>{
  for(const input of [{power:0},{marked:true},{noCanal:true}]){
    const s=table(input);assert.ok(!game.options(moveFrom(s,'B')).some(o=>o.cmd.to==='FAR'));
    assert.equal(hard(s).at,'A',JSON.stringify(input));
  }
});
test('hard Riverwalkers park on the river tile that retains a paid four-space next sailing',()=>{
  const s=table();s.round=6;s.board=[water('START',0,0),...s.board.map(t=>t.id==='PORT'?{...t,q:20,r:2}:t)];
  const move=moveFrom(s,'START'),cmd=hard(move);
  assert.deepEqual(cmd,{type:'sea-sail',ship:0,to:'B',pay:0});
  assert.doesNotThrow(()=>game.dispatch(move,cmd));
});
test('a free close trade outranks the paid fourth space, and a fifth space needs the actual passage scroll',()=>{
  const s=table();s.board=[...s.board,land('NEAR',0,-2,'witches','dwelling')];
  assert.equal(hard(s).at,'A');
  const distant=table();
  distant.board=distant.board.map(t=>t.id==='FAR'?{...t,q:11}:t).concat(water('EXTRA',10,6));
  assert.equal(hard(distant).at,'A');
  const passage={...distant,bonus:{...distant.bonus,held:{...distant.bonus.held,[rw]:'bonus-passage'}}};
  const choice=fleet.moveOptions(moveFrom(passage,'B'),rw,map.canals('original')).find(o=>o.cmd.to==='FAR');
  assert.deepEqual([choice.steps,choice.cmd.pay],[5,3]);assert.equal(hard(passage).at,'B');
});
test('a pending port and an exhausted trade-marker supply are not future customers',()=>{
  const s=table();s.fleet.ships[rw][1]='FAR';s.fleet.trades.push({id:rw,ship:1,cell:'FAR'});
  const c=hard(s);assert.equal(c.reward,'relaunch');assert.equal(c.at,'A');
  const exhausted=table();exhausted.fleet.markers[rw]=Array.from({length:14},(_,n)=>'prior-'+n);
  assert.equal(hard(exhausted).at,'A'); // NOW consumes the last marker on relaunch.
});
test('joint ship assignment does not spend the same last power on a current trade and a future port',()=>{
  function crossing(power){
    const s=table({power});s.round=6;
    s.board=[water('START',0,0),...s.board.map(t=>t.id==='PORT'?{...t,q:20,r:2}:t),
      water('X',30,0),water('X2',31,0),land('PAY',32,0,'engineers','temple')];
    const move=moveFrom(s,'START');move.fleet.ships[rw][1]='X';return move;
  }
  const last=crossing(1),now=hard(last);assert.deepEqual(now,{type:'sea-sail',ship:1,to:'PAY',pay:3});
  assert.deepEqual(hard(game.dispatch(last,now)),{type:'sea-end-move'});
  const spare=crossing(2),park=hard(spare);assert.deepEqual(park,{type:'sea-sail',ship:0,to:'B',pay:0});
  assert.deepEqual(hard(game.dispatch(spare,park)),now);
});
