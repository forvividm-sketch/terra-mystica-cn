'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const game=require('../slices/frontier-v2/model.js');
const rw='riverwalkers',blue='mermaids',green='witches';
const hex=(id,q,r,terrain,owner=null,building=null)=>({id,q,r,terrain,owner,building});
function table(second,extra={}){
  const s=game.initial([rw,blue,green],'fire-ice-merchants',565,'v3',{map:'original',final:'none'});
  delete s.fiSetup;s.setup=null;s.phase='sea-trade';s.active=rw;s.round=6;s.roundTiles[5]='ms-r04';s.bridgeSites=[];
  s.board=[hex('DOCK',-6,0,'plains',rw,'dwelling'),hex('LAUNCH',-5,0,'river'),hex('A',0,0,'lakes',blue,'shipyard'),
    hex('B',1,0,'river'),hex('C',2,0,'river'),hex('D',3,0,'river'),hex('E',4,0,'river'),
    hex('CUSTOMER',5,0,'forest',green,'shipyard'),hex('PENDING',1,-1,'forest',green,'dwelling')];
  for(const id of s.order)Object.assign(s.players[id],{coins:10,workers:7,priests:3,vp:30,bowls:[0,0,0]});
  Object.assign(s.players[rw],{shipping:1,startingTerrain:'plains',unlocked:['plains'],bowls:[0,0,1]});
  s.fleet.docks[rw]='DOCK';s.fleet.usedMove[rw]=true;s.fleet.ships[rw]=['A',second,null];
  s.fleet.trades=[{id:rw,ship:0,cell:'A'},...(second==='PENDING'?[{id:rw,ship:1,cell:'PENDING'}]:[])];
  s.fleet.markers[rw]=['PENDING'];if(second==='PENDING')s.fleet.markers[rw]=[];
  s.seaReturn={active:rw,phase:'advance'};
  Object.assign(s.players[rw],extra);return s;
}
const hard=s=>game.computer(s,'hard');
test('hard does not reset movement for a second ship already committed to a dwelling trade',()=>{
  const s=table('PENDING');
  const pick=hard(s);assert.notEqual(pick.reward,'reset','both ships would be off the board after this queue');
  assert.doesNotThrow(()=>game.dispatch(s,pick,rw));
});
test('hard resets for a real fourth-step customer but not a marked or unaffordable one',()=>{
  const good=table('B');
  assert.equal(hard(good).reward,'reset','a different ship can trade for real after resetting');
  const marked=table('B');marked.fleet.markers[rw].push('CUSTOMER');
  assert.equal(hard(marked).reward,'relaunch','already-traded yard');
  const empty=table('B',{bowls:[0,0,0]});
  assert.equal(hard(empty).reward,'relaunch','four steps need one spendable power');
});
test('reset lookahead settles a guaranteed charge but does not invent power or customers from queued stops',()=>{
  function three(bowls){
    const s=table('B',{bowls});s.fleet.ships[rw][2]='PENDING';s.fleet.markers[rw]=[];
    s.fleet.trades.push({id:rw,ship:2,cell:'PENDING'});s.board.find(h=>h.id==='PENDING').building='trading-post';
    return s;
  }
  const charged=three([0,2,0]),old=JSON.stringify(charged),cmd=hard(charged);
  assert.equal(cmd.reward,'reset');assert.equal(JSON.stringify(charged),old,'projection must not consume actual pieces or power');
  let n=game.dispatch(charged,cmd,rw);
  n=game.dispatch(n,{type:'sea-trade',ship:2,cell:'PENDING',reward:'goods'},rw);
  assert.deepEqual(n.fleet.ships[rw],[null,'B',null]);assert.deepEqual(n.players[rw].bowls,[0,0,2]);
  const dry=three([0,0,0]);assert.equal(hard(dry).reward,'relaunch','queued trading post cannot charge empty bowls');
  let spent=three([0,2,0]);spent.fleet.markers[rw]=['CUSTOMER'];
  const first=hard(spent);
  if(first.reward==='goods')spent=game.dispatch(spent,first,rw);
  assert.equal(hard(spent).reward,'relaunch','the queued stop will get marked too; neither customer can trade again');
});
test('trading after a bonus move does not value a board action that is already available',()=>{
  const s=table('B');s.fleet.usedMove[rw]=false;
  assert.equal(hard(s).reward,'relaunch');
});
