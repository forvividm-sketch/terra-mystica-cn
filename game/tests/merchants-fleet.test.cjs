const test=require('node:test');
const assert=require('node:assert/strict');
const f=require('../slices/frontier-v2/merchants-fleet.js');
function state(id='witches',enemy='engineers'){
  const cell=(id,q,r,terrain,owner=null,building=null)=>({id,q,r,terrain,owner,building});
  const player=()=>({shipping:1,bowls:[3,2,2],coins:0,workers:0,vp:20,priests:0});
  return {order:[id,enemy],players:{[id]:player(),[enemy]:player()},board:[
    cell('dock',0,0,'forest',id,'dwelling'),cell('r1',1,0,'river'),cell('r2',2,0,'river'),
    cell('enemy',1,1,'mountains',enemy,'dwelling'),cell('land',3,0,'forest'),cell('remote',5,0,'river'),
    cell('hill',6,0,'mountains',enemy,'temple'),cell('inland',0,-2,'forest',id,'dwelling')
  ],fleet:f.create([id,enemy])};
}
const moves=(s,id='witches',cs=[])=>f.moveOptions(s,id,cs);
const start=(s,id='witches',source='board')=>({...s,fleet:f.moveStart(s,id,source)});
const go=(s,id,to,ship=0,canals=[])=>{
  const o=moves(s,id,canals).find(x=>x.cmd.ship===ship&&x.cmd.to===to);
  assert.ok(o,'unavailable '+to);
  return f.moveApply(s,id,o.cmd,canals);
};
const end=(s,id='witches')=>s.fleet.movement?f.moveApply(s,id,{type:'sea-end-move'}):s;
function deployed(s,id,n=1) {
  s=f.dock(s,id,'dock');for(let i=0;i<n;i++)s=f.launch(s,id,f.landTrader(id)?'dock':'r1');return s;
}
test('dock, launch space, dock/yard distinction, physical stock and immutable maps',()=>{
  let s=state(); const raw=JSON.stringify(s);
  assert.deepEqual(f.dockSites(s,'witches'),['dock']); assert.deepEqual(f.launchSites(s,'witches'),[]);
  const withDock=deployed(s,'witches',3);assert.equal(JSON.stringify(s),raw);
  assert.deepEqual(withDock.fleet.ships.witches,['r1','r1','r1']);assert.deepEqual(f.launchSites(withDock,'witches'),[]);
  assert.throws(()=>f.launch(withDock,'witches','r2'));assert.throws(()=>f.dock(s,'witches','inland'));
  s.board[4]={...s.board[4],owner:'witches',building:'trading-post'};
  assert.deepEqual(f.yardSites(s,'witches'),['land']);s.board[4].building='shipyard';s=f.autoDock(s,'witches');
  assert.deepEqual(f.launchSites(s,'witches',true),['r2']);assert.deepEqual(new Set(f.launchSites(s,'witches')),new Set(['r1','r2']));
});
test('movement has no empty use, stops on trade, accepts canal edge, can return only with sufficient movement',()=>{
  let s=start(deployed(state(),'witches'));const canals=[{a:'r2',b:'remote'}];
  assert.ok(!moves(s).some(x=>x.cmd.type==='sea-end-move'));
  assert.ok(moves(s).some(x=>x.cmd.to==='r1'&&x.cmd.pay!==0));
  assert.ok(moves(s,'witches',canals).some(x=>x.cmd.to==='remote'));
  assert.ok(!moves(s).some(x=>x.cmd.to==='remote'||x.cmd.to==='land'));
  assert.throws(()=>f.moveApply(s,'witches',{type:'sea-sail',ship:0,to:'r1',pay:0},canals));
  s=end(go(s,'witches','enemy'));assert.deepEqual(s.fleet.trades,[{id:'witches',ship:0,cell:'enemy'}]);
  const t=f.tradeApply(s,'witches',f.tradeOptions(s,'witches')[0].cmd);
  assert.equal(t.state.players.witches.workers,1);assert.equal(t.state.players.witches.vp,21);
  assert.equal(t.offer.to,'engineers');assert.equal(t.offer.cost,0);assert.deepEqual(t.state.fleet.markers.witches,['enemy']);
  assert.deepEqual(t.state.fleet.ships.witches,[null,null,null]);assert.equal(t.state.fleet.usedMove.witches,true);
  assert.ok(!f.resetRound(t.state).fleet.usedMove.witches);assert.ok(!f.shipReach(s,'witches').has('land'));
});
test('concurrent trades reserve distinct spaces, trader chooses order and cannot exceed 15 markers',()=>{
  let s=deployed(state(),'witches',2);s.board=s.board.map((c,i)=>i===0?{...c,owner:'engineers',building:'trading-post'}:c);
  s=start(s);s=go(s,'witches','enemy');
  assert.ok(!moves(s).some(o=>o.cmd.ship===1&&o.cmd.to==='enemy'));
  s=end(go(s,'witches','dock',1));
  const o=f.tradeOptions(s,'witches').find(o=>o.cmd.cell==='dock');let t=f.tradeApply(s,'witches',o.cmd);
  assert.deepEqual(t.state.players.witches.bowls,[1,4,2]);assert.equal(t.state.players.witches.coins,1);
  assert.equal(t.state.fleet.trades.length,1); assert.deepEqual(t.state.fleet.markers.witches,['dock']);
  s=deployed(state(),'witches',2);s.fleet.markers.witches=Array.from({length:14},(_,i)=>'x'+i);
  s.board=s.board.map((c,i)=>i===0?{...c,owner:'engineers',building:'trading-post'}:c);
  s=go(start(s),'witches','enemy');assert.ok(!moves(s).some(o=>o.cmd.ship===1&&o.cmd.to==='dock'));
});
test('swarm may use bowl II, riverwalkers reach three extra, no borrowing opponent boats',()=>{
  let s=deployed(state('lakes'),'lakes');s.players.lakes.bowls=[0,1,0];s.players.lakes.shipping=0;
  s=go(start(s,'lakes'),'lakes','enemy');assert.deepEqual(s.players.lakes.bowls,[1,0,0]);
  s=deployed(state('riverwalkers'),'riverwalkers');s=start(s,'riverwalkers');
  assert.ok(moves(s,'riverwalkers',[{a:'r2',b:'remote'}]).some(o=>o.cmd.to==='hill'));
  assert.equal(moves(s,'engineers').length,0);assert.throws(()=>f.moveApply(s,'engineers',{type:'sea-end-move'}));
});
test('land traders travel through water and occupied land, stop only on land, and trigger on a new dwelling',()=>{
  let s=state('dwarves');assert.deepEqual(f.dockSites(s,'dwarves'),['dock','inland']);
  s=deployed(s,'dwarves',2);s=start(s,'dwarves');
  assert.ok(!moves(s,'dwarves').some(o=>o.cmd.to==='r1'));
  assert.ok(moves(s,'dwarves').some(o=>o.cmd.to==='enemy'));
  s.fleet.ships.dwarves=['land','land',null];s.fleet.movement=null;
  assert.deepEqual([...f.shipReach(s,'dwarves')],[['land',[0,1]]]);
  s.board=s.board.map((c,i)=>i===4?{...c,owner:'engineers',building:'dwelling'}:c);
  const built=f.townTrade(s,'engineers','land');assert.equal(built.fleet.trades.length,1);
  const t=f.tradeApply(built,'dwarves',f.tradeOptions(built,'dwarves')[0].cmd);
  assert.deepEqual(t.state.fleet.ships.dwarves,[null,'land',null]);
  assert.equal(f.townTrade(t.state,'engineers','land').fleet.trades.length,0);
});
test('sea settlers may sacrifice one adjacent piece; no water or occupied land enters build set',()=>{
  let s=deployed(state('halflings'),'halflings',2);s.fleet.ships.halflings[1]='r2';
  assert.deepEqual(f.shipReach(s,'halflings').get('land'),[1]);assert.ok(!f.shipReach(s,'halflings').has('enemy'));
  const n=f.consume(s,'halflings',1);assert.equal(n.players.halflings.workers,1);
  assert.deepEqual(n.fleet.ships.halflings,['r1',null,null]);assert.throws(()=>f.consume(n,'halflings',1));
});
test('land range tracks match punched tiles; engineer/swarm/other costs and printed exceptions',()=>{
  for(const [id,ranges] of [['dwarves',[2,2,3,3]],['fakirs',[2,3,4,4]]]){
    let s=state(id);for(let i=0;i<4;i++){
      assert.equal(f.mobility(s,id),i+1);assert.equal(f.range(s,id),ranges[i]);
      s.fleet=f.advanceRange(s.fleet,id);
    }assert.equal(f.mobility(s,id),4);
  }
  const s=state();assert.deepEqual(f.yardCost(s,'engineers'),{coins:6,workers:3});
  assert.deepEqual(f.yardCost(s,'lakes'),{coins:8,workers:5});assert.deepEqual(f.shipCost(s,'lakes'),{coins:2,workers:2});
  assert.equal(f.yardReward(s,'cultists').ship,0);assert.equal(f.yardReward(s,'engineers').shipping,undefined);
  assert.equal(f.yardReward(s,'dragonlords').tokens,1);
});
function arrival(id,building,enemy='engineers'){
  let s=deployed(state(id,enemy),id);
  s.board=s.board.map(c=>c.id==='enemy'?{...c,building}:c);
  return end(go(start(s,id),id,'enemy'),id);
}
function trade(s,id,reward,extra={}){
  const o=f.tradeOptions(s,id).find(o=>o.cmd.reward===reward&&Object.entries(extra).every(([k,v])=>o.cmd[k]===v));
  assert.ok(o,'missing '+reward);return f.tradeApply(s,id,o.cmd);
}
test('trade reward and the separate opponent decision depend only on the visited structure',()=>{
  let s=arrival('witches','temple','yetis'),t=trade(s,'witches','power');
  assert.deepEqual(t.state.players.witches.bowls,[0,5,2]);assert.equal(t.offer.amount,2);
  t=trade(s,'witches','cult',{element:'earth'});assert.deepEqual(t.effects.cult,{element:'earth',steps:1});
  s=arrival('witches','sanctuary','yetis');
  assert.equal(trade(s,'witches','priest').effects.priests,1);
  t=trade(s,'witches','cult',{element:'air'});assert.equal(t.effects.cult.steps,2);assert.equal(t.offer.amount,4);
  s.players.yetis={...s.players.yetis,vp:0};assert.equal(trade(s,'witches','priest').offer.amount,1);
  s.players.yetis={...s.players.yetis,bowls:[0,0,10]};assert.equal(trade(s,'witches','priest').offer,null);
  assert.equal(trade(s,'witches','priest').state.players.witches.vp,22);
});
test('stronghold commodity applies once with faction-specific exceptions',()=>{
  let s=arrival('giants','stronghold');let t=trade(s,'giants','spades');
  assert.deepEqual(t.effects,{spades:2});assert.equal(t.state.players.giants.coins,2);
  s=arrival('witches','stronghold','giants');assert.deepEqual(trade(s,'witches','spades').effects,{spades:1,avoidTerrain:'wasteland'});
  s=arrival('dragonlords','stronghold');t=trade(s,'dragonlords','token');assert.deepEqual(t.effects,{});
  assert.equal(t.state.players.dragonlords.bowls[0],s.players.dragonlords.bowls[0]+1);
  s=arrival('acolytes','stronghold');t=trade(s,'acolytes','cult',{element:'water'});
  assert.deepEqual(t.effects,{cult:{element:'water',steps:2}});assert.equal(t.state.players.acolytes.coins,2);
  s=arrival('acolytes','sanctuary');assert.ok(!f.tradeOptions(s,'acolytes').some(o=>o.cmd.reward==='priest'));
  s=arrival('riverwalkers','stronghold');assert.deepEqual(trade(s,'riverwalkers','spades').effects,{});
});
test('shipyard/market re-launches the same traded piece even with zero in stock, or resets only the faction action',()=>{
  let s=deployed(state(),'witches',3);
  s.board=s.board.map(c=>c.id==='enemy'?{...c,building:'shipyard'}:c);
  s=end(go(start(s),'witches','enemy',2));
  const saved=JSON.stringify(s),ret=trade(s,'witches','relaunch',{at:'r1'});
  assert.deepEqual(ret.state.fleet.ships.witches,['r1','r1','r1']);assert.equal(ret.state.players.witches.vp,22);
  assert.equal(ret.state.fleet.movement,null);assert.equal(JSON.stringify(s),saved);
  assert.deepEqual(ret.state.fleet.markers.witches,['enemy']);
  assert.throws(()=>f.moveStart(ret.state,'witches'));
  const reset=trade(s,'witches','reset').state;assert.deepEqual(reset.fleet.ships.witches,['r1','r1',null]);
  assert.equal(reset.fleet.usedMove.witches,false);assert.doesNotThrow(()=>f.moveStart(reset,'witches'));
  assert.equal(f.tradeOptions(reset,'witches').length,0);
});
test('temporary passage only advances land tracks while held and is capped; merchant and ship launch keep land and river distinct',()=>{
  let s=state('fakirs');s.bonus={held:{fakirs:'bonus-passage'}};assert.equal(f.range(s,'fakirs',true),3);
  assert.equal(f.mobility(s,'fakirs',true),2);assert.equal(f.range(s,'fakirs'),2);
  s.players.fakirs.passed=true;assert.equal(f.mobility(s,'fakirs',true),1);
  s=f.dock(s,'fakirs','inland');assert.deepEqual(f.launchSites(s,'fakirs'),['inland']);
  s.board=s.board.map(h=>h.id==='land'?{...h,owner:'fakirs',building:'market'}:h);
  assert.deepEqual(f.launchSites(s,'fakirs',true),['land']);assert.throws(()=>f.launch(s,'fakirs','r1'));
});
test('forged trade reward, extra fields and stale moves cannot change state',()=>{
  const s=arrival('witches','dwelling'),snapshot=JSON.stringify(s),cmd=f.tradeOptions(s,'witches')[0].cmd;
  assert.throws(()=>f.tradeApply(s,'engineers',cmd));assert.throws(()=>f.tradeApply(s,'witches',{...cmd,reward:'reset'}));
  assert.throws(()=>f.tradeApply(s,'witches',{...cmd,foo:0}));assert.equal(JSON.stringify(s),snapshot);
});
