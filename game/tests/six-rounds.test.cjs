'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const g=require('../slices/frontier-v2/model.js'),final=require('../slices/frontier-v2/classic-final.js');
const mode='frontier-six-rounds', pass={type:'pass'};
test('six rounds: cult payout precedes income, sixth pass goes straight to scoring and replays once',()=>{
  let s=g.initial(['witches','engineers'],mode);
  assert.equal(s.scenario,mode);assert.equal(s.roundTiles.length,6);
  const initial=g.replayStart(s);assert.deepEqual(s,initial);
  for(let i=1;i<=6;i++){
    assert.equal(s.round,i);
    const before=s;
    s=g.dispatch(g.dispatch(s,pass),pass);
    assert.deepEqual(g.decode(g.encode(s)),s);
    if(i===6){
      for(const id of before.order){
        const p=before.players[id],n=s.players[id];
        for(const field of ['coins','workers','priests','bowls'])assert.deepEqual(p[field],n[field]);
        assert.equal(n.vp,s.finalScore.seats[id].total);
      }
      assert.deepEqual(s.finalScore,final.score(before,g.shippingReach));
    }else assert.equal(s.phase,'action');
  }
  assert.equal(s.phase,'done');assert.deepEqual(s.actions.reduce((a,c)=>g.dispatch(a,c),initial),s);
  assert.throws(()=>g.dispatch(s,pass));
  const packet=JSON.parse(g.encode(s));assert.throws(()=>g.decode(JSON.stringify({...packet,version:11})));
  assert.throws(()=>g.initial(['witches','engineers'],'unknown'));
});
test('round tile scores a dwelling immediately and a six-round table fulfils its cult reward',()=>{
  let s=g.initial(['witches','engineers'],mode);
  s.players.witches.cult.fire=8;s.players.witches.bowls=[0,12,0];
  s=g.dispatch(s,{type:'build',id:'B3'});assert.equal(s.players.witches.vp,22);
  s=g.dispatch(g.dispatch(s,pass),pass);
  assert.equal(s.round,2);assert.deepEqual(s.players.witches.bowls,[0,4,8]);
});
test('five rotating seats with both AI levels finish six rounds and reproduce the entire ledger',()=>{
  let s=g.initial(g.seats,mode),n=0;
  while(s.phase!=='done'){
    assert.ok(++n<1200);
    const id=g.actor(s),d=s.order.indexOf(id)%2?'easy':'standard';
    s=g.dispatch(s,g.computer(s,d),id);
  }
  assert.equal(s.round,6);assert.equal(Object.keys(s.finalScore.seats).length,5);
  assert.deepEqual(g.decode(g.encode(s)),s);
});
