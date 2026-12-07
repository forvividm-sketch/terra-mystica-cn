'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const g=require('../slices/frontier-v2/model.js');
const sanctuary=id=>({type:'sanctuary',id}), favor=id=>({type:'favor',id:'favor-'+id});
const at=(s,id)=>s.board.find(h=>h.id===id);
const quiet=s=>{while(s.phase==='offer')s=g.dispatch(s,{type:'leech',accept:false});return s;};
const hex=(id,q,r,building,owner='witches')=>({id,q,r,building,owner,terrain:g.factions[owner].terrain});
function townPosition(middle,last){
  const s=g.initial();
  s.board=[hex('A',0,0,'temple'),hex('B',1,0,middle),hex('C',2,0,last),
    hex('D',5,1,'temple'),hex('E',6,1,'temple'),hex('F',7,1,'trading-post')];
  return s;
}

// Sanctuary track on the five faction boards; the replaced temple stops producing income.
for(const [id,coins,workers,priests,tiles] of [
  ['witches',6,4,1,1],['engineers',6,3,1,1],['desert',6,4,1,1],['wasteland',8,4,1,2],['lakes',8,5,2,1]
]) test(id+' pays the printed sanctuary price once, returns a temple and takes its actual favors',()=>{
  const s=g.initial([id,id==='witches'?'engineers':'witches']), p=s.players[id];
  const site=s.board.find(h=>h.owner===id && h.building==='temple'),cmd=sanctuary(site.id);
  const original=structuredClone(s);let next=quiet(g.dispatch(s,{...cmd,after:true}));
  assert.deepEqual(s,original);assert.equal(at(next,site.id).building,'sanctuary');
  assert.equal(next.players[id].coins,p.coins-coins);assert.equal(next.players[id].workers,p.workers-workers);
  assert.equal(next.players[id].priests,p.priests);assert.equal(next.players[id].vp,p.vp);
  assert.equal(g.income(next,id).priests,priests);assert.equal(next.phase,'favor');
  for(let i=0;i<tiles;i++){
    assert.equal(next.pendingFavor.remaining,tiles-i);
    next=g.dispatch(next,favor(i===0?'earth-1':'water-1'));
    if(i===0 && tiles===2)assert.throws(()=>g.dispatch(next,favor('earth-1')));
  }
  assert.equal(next.phase,'after');assert.equal(next.players[id].favors.length,tiles);
  const other=s.board.find(h=>h.owner===id && h.id!==site.id);
  const turn=g.dispatch(g.dispatch(next,{type:'finish'}),{type:'pass'});
  at(turn,other.id).building='temple';
  Object.assign(turn.players[id],{coins:20,workers:10});
  assert.throws(()=>g.dispatch(turn,sanctuary(other.id)));
  for(const [c,w] of [[coins-1,workers],[coins,workers-1]]){
    const poor=structuredClone(s);Object.assign(poor.players[id],{coins:c,workers:w});
    assert.throws(()=>g.dispatch(poor,cmd));assert.deepEqual(poor.actions,[]);
  }
});

test('engineers replace the second temple income; swarmling sanctuary priests respect the supply limit',()=>{
  const s=g.initial(['engineers','witches']), p=s.players.engineers;
  for(const h of s.board)if(h.owner==='engineers')h.building='temple';
  const site=s.board.find(h=>h.owner==='engineers').id, before=g.income(s,'engineers');
  assert.equal(before.power,5);assert.equal(before.priests,1);
  const next=g.dispatch(s,sanctuary(site));assert.equal(g.income(next,'engineers').power,0);
  assert.equal(g.income(next,'engineers').priests,2);assert.equal(p.priests,0);
  const lakes=g.initial(['lakes','engineers']);lakes.players.lakes.priests=5;lakes.cultOrders.air[0]='lakes';
  const upgrade=g.dispatch(lakes,sanctuary(lakes.board.find(h=>h.owner==='lakes'&&h.building==='temple').id));
  assert.equal(g.income(upgrade,'lakes').priests,1);
});

test('the returned temple can be built again even when all three had been deployed',()=>{
  const s=g.initial();
  s.board=[hex('A',0,0,'temple'),hex('B',3,0,'temple'),hex('C',6,0,'temple'),
    hex('D',9,0,'trading-post'),hex('E',12,0,'dwelling','engineers')];
  assert.throws(()=>g.dispatch(s,{type:'temple',id:'D'}));
  const built=g.dispatch(s,sanctuary('B'));
  const back=g.dispatch(g.dispatch(built,favor('earth-3')),{type:'pass'});
  const rebuilt=g.dispatch(back,{type:'temple',id:'D'});
  assert.equal(rebuilt.board.filter(h=>h.building==='temple').length,3);
  assert.equal(at(rebuilt,'B').building,'sanctuary');
});

test('a Chaos sanctuary with no unowned favor can finish; the last available tile is not awarded twice',()=>{
  const s=g.initial(['wasteland','engineers']), id=s.board.find(h=>h.owner==='wasteland'&&h.building==='temple').id;
  const all=Object.keys(g.favors), last='favor-fire-1';
  for(const remaining of [0,1]){
    const input=structuredClone(s);
    input.players.wasteland.favors=all.filter(key=>remaining===0 || key!==last);
    const n=quiet(g.dispatch(input,{...sanctuary(id),after:true}));
    const done=remaining===0?n:g.dispatch(n,{type:'favor',id:last});
    assert.equal(done.phase,'after');assert.equal(done.pendingFavor,null);
    assert.equal(done.players.wasteland.favors.length,all.length);
  }
});

test('sanctuary upgrades offer power from opposing buildings; a neighboring sanctuary gives its owner three',()=>{
  let s=g.initial();
  s.board=[hex('W',0,0,'temple'),hex('E',1,0,'dwelling','engineers')];
  const offer=g.dispatch(s,sanctuary('W'));
  assert.equal(offer.phase,'offer');assert.equal(offer.offer.amount,1);
  assert.throws(()=>g.dispatch(offer,favor('air-2'),'witches'));
  const n=g.dispatch(g.dispatch(offer,{type:'leech',accept:true}),favor('earth-1'));
  const back=g.dispatch(n,{type:'upgrade',id:'E'});
  assert.equal(back.offer.to,'witches');assert.equal(back.offer.amount,3);assert.equal(back.offer.cost,2);
});

test('the local three-building exception grants a key before resolving the sanctuary favor',()=>{
  const s=townPosition('trading-post','temple');s.players.witches.cult.earth=7;
  const n=g.dispatch(s,sanctuary('A'));
  assert.equal(n.phase,'town');assert.deepEqual(n.towns.map(t=>t.cells),[['A','B','C']]);
  assert.equal(n.players.witches.keys,1);
  const summit=g.dispatch(n,favor('earth-3'));
  assert.equal(summit.players.witches.cult.earth,10);assert.equal(summit.phase,'town');
  const paid=g.dispatch(summit,{type:'town',id:'town-coins'});
  assert.equal(g.keysLeft(paid,'witches'),0);assert.equal(paid.towns.length,1);
});

test('a three-building six-power sanctuary cluster only qualifies once Fire 2 is taken',()=>{
  const n=g.dispatch(townPosition('dwelling','trading-post'),sanctuary('A'));
  assert.equal(n.phase,'favor');assert.equal(n.towns.length,0);
  const after=g.dispatch(n,favor('fire-2'));
  assert.deepEqual(after.towns.map(t=>t.cells),[['A','B','C']]);assert.equal(after.players.witches.keys,1);
});

test('v10 replays the sanctuary through its pending decisions; v9 retains both upgrades but not the sanctuary',()=>{
  const fresh=g.decode(JSON.stringify({version:10,scenario:'frontier-two-rounds',order:['witches','engineers'],actions:[]}));
  const s=g.dispatch(fresh,{...sanctuary('C3'),after:true});
  const wait=quiet(s),after=g.dispatch(wait,favor('earth-1'));
  for(const checkpoint of [s,wait,after]){
    const pkg=JSON.parse(g.encode(checkpoint));assert.equal(pkg.version,10);
    assert.deepEqual(g.decode(g.encode(checkpoint)),checkpoint);
    assert.deepEqual(checkpoint.actions.reduce((st,c)=>g.dispatch(st,c),g.replayStart(checkpoint)),checkpoint);
    for(let version=2;version<10;version++)assert.throws(()=>g.decode(JSON.stringify({...pkg,version})));
  }
  const legacy=g.decode(JSON.stringify({...JSON.parse(g.encode(fresh)),version:9}));
  assert.equal(JSON.parse(g.encode(legacy)).version,9);assert.deepEqual(g.replayStart(legacy),legacy);
  assert.ok(g.shippingOption(legacy));assert.ok(g.digOption(legacy));assert.throws(()=>g.dispatch(legacy,sanctuary('C3')));
  for(const wrong of ['B2','D3','Z9'])assert.throws(()=>g.dispatch(fresh,sanctuary(wrong)));
});
