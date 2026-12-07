'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const g=require('./model.js');
const decline={type:'leech',accept:false}, pass={type:'pass'};
const quiet=s=>{while(s.phase==='offer')s=g.dispatch(s,decline);return s;};
const pack=(version,s)=>JSON.stringify({version,scenario:'frontier-two-rounds',order:s.order,actions:s.actions});
function beforeTown(start=g.initial()){
  let s=quiet(g.dispatch(start,{type:'build',id:'B3'}));
  s=g.dispatch(s,pass);
  s=quiet(g.dispatch(s,{type:'build',id:'C4'}));
  return quiet(g.dispatch(s,{type:'upgrade',id:'B3'}));
}

test('the fourth building upgrades into a town: leech first, tile next, optional conversions last',()=>{
  const s=beforeTown(),v=s.players.witches.vp;
  assert.equal(s.towns.length,0);
  const pending=g.dispatch(s,{type:'upgrade',id:'C4',after:true});
  assert.equal(pending.phase,'offer');assert.equal(g.actor(pending),'engineers');
  assert.equal(pending.towns.length,1); assert.equal(pending.players.witches.keys,1);
  assert.equal(pending.players.witches.vp,v+3+5);
  assert.throws(()=>g.dispatch(pending,{type:'town',id:'town-coins'},'witches'));
  const t=quiet(pending);
  assert.equal(t.phase,'town');assert.equal(g.actor(t),'witches');
  assert.equal(g.options(t).length,5);
  assert.deepEqual(g.decode(g.encode(t)),t);
  for(const cmd of [pass,{type:'town',id:'town-coins',vp:12},{type:'town',id:'town-voyage'}])assert.throws(()=>g.dispatch(t,cmd));
  const coins=t.players.witches.coins;
  const settled=g.dispatch(t,{type:'town',id:'town-coins'});
  assert.equal(settled.phase,'after');assert.equal(settled.players.witches.coins,coins+6);
  assert.equal(settled.players.witches.vp,v+13);assert.equal(settled.towns[0].tile,'town-coins');
  assert.throws(()=>g.dispatch(settled,{type:'town',id:'town-coins'}));
  assert.equal(g.dispatch(settled,{type:'finish'}).phase,'action');
});

test('historical games can continue past what would now be a town without new choices or rewards',()=>{
  let s=g.decode(pack(6,g.initial()));
  s=beforeTown(s);const old=quiet(g.dispatch(s,{type:'upgrade',id:'C4'}));
  assert.equal(old.phase,'action');assert.equal(old.players.witches.keys,0);
  assert.equal(old.towns,null);
  assert.deepEqual(g.decode(g.encode(old)),old);
  assert.deepEqual(old.actions.reduce((st,c)=>g.dispatch(st,c),g.replayStart(old)),old);
  assert.throws(()=>g.decode(pack(6,{...old,actions:[...old.actions,{type:'town',id:'town-coins'}]})));
  const fresh=g.initial();assert.deepEqual(fresh.towns,[]);assert.equal(JSON.parse(g.encode(fresh)).version,12);
});

test('fire 2 can found a town and use its new key for the immediate two cult steps',()=>{
  const s=beforeTown();
  s.phase='favor';s.pendingFavor={remaining:1,cell:'C3'};
  s.players.witches.cult.fire=8;
  const old=structuredClone(s), t=g.dispatch(s,{type:'favor',id:'favor-fire-2'});
  assert.deepEqual(s,old);assert.equal(t.phase,'town');
  assert.equal(t.towns.length,1);assert.equal(t.players.witches.keys,1);assert.equal(t.players.witches.cult.fire,10);
  assert.equal(t.players.witches.favors.filter(id=>id==='favor-fire-2').length,1);
  assert.equal(g.keysLeft(t,'witches'),0);
});

test('an available key opens an unoccupied summit through a priest or water favor; the seat is unique',()=>{
  const s=g.initial(),p=s.players.witches;
  p.keys=1;p.priests=1;p.cult.fire=9;p.cult.air=9;s.players.engineers.cult.fire=10;
  p.favors=['favor-water-2'];p.bowls=[0,5,7];
  assert.ok(!g.cultOptions(s).some(o=>o.cmd.id==='fire' && o.cmd.slot==='return'));
  for(const cmd of [{type:'send-priest',id:'air',slot:'return'},{type:'favor-action',id:'air'}]){
    const next=g.dispatch(s,cmd);
    assert.equal(next.players.witches.cult.air,10);assert.equal(g.keysLeft(next,'witches'),0);
    assert.deepEqual(next.players.witches.bowls,[0,2,10]);
  }
  assert.throws(()=>g.dispatch(s,{type:'favor-action',id:'fire'}));
});

test('Chaos may take its second favor before or after the newly founded town tile',()=>{
  const s=g.initial(['wasteland','engineers']);
  s.board=beforeTown().board.map(h=>h.owner==='witches'?{...h,owner:'wasteland',terrain:'wasteland'}:h);
  const temple=quiet(g.dispatch(s,{type:'temple',id:'B3',after:true}));
  assert.equal(temple.pendingFavor.remaining,2);
  const both=g.dispatch(temple,{type:'favor',id:'favor-fire-2'});
  assert.equal(both.phase,'town');assert.equal(both.pendingFavor.remaining,1);
  assert.equal(g.options(both).filter(o=>o.cmd.type==='town').length,5);
  assert.ok(g.options(both).some(o=>o.cmd.type==='favor'));
  const town={type:'town',id:'town-workers'},other={type:'favor',id:'favor-water-2'};
  const a=g.dispatch(both,town),b=g.dispatch(both,other);
  assert.equal(a.phase,'favor');assert.equal(b.phase,'town');
  const aa=g.dispatch(a,other),bb=g.dispatch(b,town);
  assert.equal(aa.phase,'after');assert.equal(bb.phase,'after');
  assert.deepEqual(aa.towns,bb.towns);assert.deepEqual(aa.players,bb.players);
  assert.equal(aa.players.wasteland.keys,1);
});

test('bridge placement and a dwelling built with free spades trigger the same town check',()=>{
  const s=g.initial(),set=(id,building)=>{const h=s.board.find(c=>c.id===id);Object.assign(h,{owner:'witches',building});};
  set('B3','trading-post');set('A5','trading-post');
  const bridge=g.plans(s,'bridge').find(o=>o.cmd.a==='A5' && o.cmd.b==='B3');
  const t=g.dispatch(s,bridge.cmd);
  assert.equal(t.phase,'town');assert.equal(t.offer,null);
  assert.deepEqual(t.towns[0].cells,['A5','B2','B3','C3']);
  const fresh=g.initial();
  fresh.board=fresh.board.map(h=>['B2','C4'].includes(h.id)?{...h,owner:'witches',building:'trading-post'}:h);
  const spade=g.plans(fresh,'spade').find(o=>o.cmd.cell==='B3' && o.cmd.build);
  const built=quiet(g.dispatch(fresh,spade.cmd));
  assert.equal(built.phase,'town');assert.deepEqual(built.towns[0].cells,['B2','B3','C3','C4']);
});
