'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const g=require('../slices/frontier-v2/model.js');
const improve={type:'dig-rate'},pass={type:'pass'},finish={type:'finish'},priest={type:'convert',id:'power-priest'};
const player=s=>s.players.witches;
const hasUpgrade=s=>g.options(s).some(o=>o.cmd.type===improve.type);

for(const id of g.seats)test(id+' pays the same price for each exchange step, never for a third',()=>{
  let s=g.initial([id,g.seats.find(k=>k!==id)]);
  assert.equal(s.players[id].digRate,3);
  Object.assign(s.players[id],{coins:10,workers:4,priests:2});
  const board=structuredClone(s.board);
  for(const [i,rate] of [2,1].entries()){
    assert.equal(g.digOption(s,id).legal,true);
    assert.equal(hasUpgrade(s),true);
    const old=s;s=g.dispatch(s,{...improve,after:true});
    const p=s.players[id];
    assert.deepEqual([p.digRate,p.coins,p.workers,p.priests,p.vp],[rate,5-5*i,2-2*i,1-i,26+6*i]);
    assert.equal(g.priestSupply(s,id),g.priestSupply(old,id)+1);
    assert.deepEqual(s.board,board);assert.equal(s.offer,null);assert.equal(s.phase,'after');
    assert.equal(old.players[id].digRate,rate+1);assert.throws(()=>g.dispatch(s,improve));
    s=g.dispatch(s,finish);if(!i)s=g.dispatch(s,pass);
  }
  Object.assign(s.players[id],{coins:9,workers:7,priests:1});
  assert.equal(hasUpgrade(s),false);
  assert.throws(()=>g.dispatch(s,improve));
});

test('no partial payment, off-turn upgrade, or caller-supplied rate',()=>{
  for(const [coins,workers,priests] of [[4,2,1],[5,1,1],[5,2,0],[5,2,1]]){
    const s=g.initial();Object.assign(player(s),{coins,workers,priests});
    const snapshot=structuredClone(s);
    if(coins<5||workers<2||!priests){assert.equal(g.digOption(s).legal,false);assert.throws(()=>g.dispatch(s,improve));}
    else {assert.throws(()=>g.dispatch(s,improve,'engineers'));assert.throws(()=>g.dispatch(s,{...improve,digRate:1}));}
    assert.deepEqual(s,snapshot);
  }
});

function onMap(rate,workers){
  const s=g.initial();
  const cell=(id,q,r,terrain,owner=null)=>({id,q,r,terrain,owner,building:owner?'dwelling':null});
  s.board=[cell('town',0,0,'forest','witches'),cell('near',1,0,'lakes'),cell('far',0,1,'plains')];
  s.bridgeSites=[];Object.assign(player(s),{digRate:rate,coins:5,workers,bowls:[0,0,12]});
  return s;
}
for(const rate of [3,2,1])test('ordinary digs, one free spade and two free spades at '+rate+' workers/spade',()=>{
  for(const [source,free] of [[null,0],['spade',1],['double-spade',2]]){
    // Plains is three steps from forest. Dwelling construction is billed separately.
    const bill=(3-free)*rate+1,s=onMap(rate,bill);
    const cmd=source?{type:'spatial',id:source,cell:'far',terrain:'forest',build:true}:
      {type:'transform',id:'far',terrain:'forest',build:true};
    if(source){
      const preview=g.plans(s,source).find(o=>o.cell==='far'&&o.build&&!o.second);
      assert.equal(preview.workerCost,bill);assert.equal(preview.coinCost,2);
    }
    const n=g.dispatch(s,cmd);
    assert.equal(player(n).workers,0);assert.equal(player(n).coins,3);
    assert.equal(n.board.find(h=>h.id==='far').owner,'witches');
    assert.throws(()=>g.dispatch(onMap(rate,bill-1),cmd));
    assert.equal(player(s).workers,bill);
  }
});

test('discount does not enable buying extra spades on the second hex of a split',()=>{
  const s=onMap(1,8);
  const plan=g.plans(s,'double-spade').find(o=>o.cell==='near'&&o.build&&o.second==='far'&&o.secondTerrain==='swamp');
  assert.ok(plan);assert.equal(plan.workerCost,1);assert.equal(plan.coinCost,2);
  const n=g.dispatch(s,plan.cmd);
  assert.equal(n.board.find(h=>h.id==='near').owner,'witches');
  assert.equal(n.board.find(h=>h.id==='far').owner,null);
  assert.equal(player(n).workers,7);
  assert.throws(()=>g.dispatch(s,{...plan.cmd,secondTerrain:'forest'}));
});

test('exchange rate persists across rounds and applies to a partial dig with no building',()=>{
  const n=g.dispatch(g.dispatch(g.dispatch(g.initial(),priest),improve),pass);
  const s=g.dispatch(n,pass);
  assert.equal(s.round,2);assert.equal(player(s).digRate,2);
  const field=onMap(2,2),partial={type:'transform',id:'far',terrain:'swamp',build:false};
  const out=g.dispatch(field,partial);
  assert.equal(player(out).workers,0);
  assert.equal(out.board.find(h=>h.id==='far').owner,null);
  assert.equal(out.board.find(h=>h.id==='far').terrain,'swamp');
  const free=g.dispatch(onMap(2,0),{type:'spatial',id:'spade',cell:'far',terrain:'swamp',build:false});
  assert.equal(player(free).workers,0);assert.equal(free.board.find(h=>h.id==='far').terrain,'swamp');
});

test('post-upgrade v9 reload and undo are reproducible; v8 keeps shipping and the original exchange rate',()=>{
  const start=g.decode(JSON.stringify({version:9,scenario:'frontier-two-rounds',order:['witches','engineers'],actions:[]}));
  const s=g.dispatch(start,priest),n=g.dispatch(s,{...improve,after:true}),pack=JSON.parse(g.encode(n));
  assert.equal(pack.version,9);assert.equal(n.phase,'after');
  assert.deepEqual(g.decode(g.encode(n)),n);assert.deepEqual(g.dispatch(g.replayStart(n),priest),s);
  const c=g.dispatch(n,{type:'convert',id:'worker-coin'});assert.equal(c.phase,'after');
  assert.equal(player(c).workers,player(n).workers-1);assert.equal(g.actor(g.dispatch(c,finish)),'engineers');
  const legacy=g.decode(JSON.stringify({...pack,version:8,actions:[priest]}));
  assert.equal(player(legacy).shipping,0);assert.equal(g.digOption(legacy),null);assert.equal(hasUpgrade(legacy),false);
  assert.equal(JSON.parse(g.encode(legacy)).version,8);assert.throws(()=>g.dispatch(legacy,improve));
  assert.deepEqual(g.dispatch(g.replayStart(legacy),priest),legacy);
  const cell=g.dispatch(legacy,{type:'transform',id:'A3',terrain:'forest',build:true});
  assert.equal(player(cell).workers,player(legacy).workers-4);
  for(const version of [2,3,4,5,6,7,8])assert.throws(()=>g.decode(JSON.stringify({...pack,version})));
});
