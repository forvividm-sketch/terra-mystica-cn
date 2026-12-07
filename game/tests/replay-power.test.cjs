'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
const model = require('../slices/frontier-v2/model.js');

// These commands and hashes came from the shipped v2 engine, before power actions were added.
const compact = ['witches','engineers'];
const table = ['witches','engineers','desert','wasteland','lakes'];
const yes = {type:'leech',accept:true};
const no = {type:'leech',accept:false};
const pass = {type:'pass'};
const legacyMoves = [
  {type:'build',id:'C4'},yes,yes,no,pass,pass,pass,pass,
  {type:'upgrade',id:'C4'},no,yes,no,pass,
  {type:'upgrade',id:'D4'},no,yes,pass,pass,pass,pass,pass
];
const checkpoints = [
  ['opening',compact,0,1,'action','witches','7088b83590985d6a49f953c16444901e78882daa9fc50bd6091053ab6c441726'],
  ['waiting for the second human neighbor',table,3,1,'offer','wasteland','86c979b7c9dcf0cde09a556af9aacd447223d2cf5929cf903ee5db5c0f7a4007'],
  ['after every player collected the next round income',table,13,2,'action','engineers','f077fc7dfcaa17ec2b7e0ce695a3ef6fb84fa72e9f52a4513931ffe08f4be68a'],
  ['finished second round',table,21,2,'done',null,'b58e7783902e1f6ccfc82f002edb689b86c78d3fc45c6e92176e7d74ce1a8e5c']
];

function legacyDigest(s) {
  const offer = o => o && [o.to,o.amount,o.cost,o.from,o.cell];
  // Named fields in arrays make the snapshot insensitive to new bookkeeping or key order.
  const fields = [s.order,s.starter,s.active,s.firstPass,s.phase,s.round,model.actor(s),
    offer(s.offer),s.queue.map(offer),s.board.map(h=>[h.id,h.q,h.r,h.terrain,h.owner,h.building]),
    s.order.map(id=>{
      const p=s.players[id];
      return [id,p.coins,p.workers,p.priests,p.vp,p.bowls,p.passed];
    }),s.log];
  return createHash('sha256').update(JSON.stringify(fields)).digest('hex');
}

for (const [name,order,count,round,phase,actor,digest] of checkpoints) {
  test('frozen v2 save: ' + name,()=>{
    const actions=legacyMoves.slice(0,count);
    const s=model.decode(JSON.stringify({version:2,scenario:'frontier-two-rounds',order,actions}));
    assert.equal(s.round,round);
    assert.equal(s.phase,phase);
    assert.equal(model.actor(s),actor);
    assert.deepEqual(s.actions,actions);
    assert.equal(legacyDigest(s),digest);
    assert.deepEqual(model.decode(model.encode(s)),s,'second save must not change the imported state');
  });
}

test('new economics cannot be smuggled into a version 2 action history',()=>{
  for (const cmd of [{type:'power',id:'coins'},{type:'convert',id:'power-coin'},
    {type:'build',id:'C4',after:true}]) {
    const save=JSON.stringify({version:2,scenario:'frontier-two-rounds',order:compact,actions:[cmd]});
    assert.throws(()=>model.decode(save));
  }
});

test('mixed policies preserve resource and bowl invariants through a replay at every decision',()=>{
  const total=p=>p.bowls.reduce((sum,n)=>sum+n,0);
  for (const n of [2,3,4,5]) {
    for (const offset of [0,1]) {
      const order=table.slice(offset).concat(table.slice(0,offset)).slice(0,n);
      let s=model.initial(order), count=0;
      while (s.phase!=='done') {
        const actor=model.actor(s), previous=s;
        const difficulty=(order.indexOf(actor)+offset)%2===0 ? 'standard':'easy';
        const cmd=model.computer(s,difficulty);
        assert.ok(cmd,'AI stopped early');
        s=model.dispatch(s,cmd,actor);
        for (const id of order) {
          const p=s.players[id];
          for (const x of [p.coins,p.workers,p.priests,p.vp,...p.bowls])
            assert.ok(Number.isSafeInteger(x) && x>=0,'negative or fractional balance: '+id);
          assert.ok(p.priests<=7);
          assert.ok(total(p)<=total(previous.players[id]),'spent power cannot create discs');
        }
        assert.deepEqual(model.decode(model.encode(s)),s);
        assert.ok(++count<384,'mixed game did not finish');
      }
    }
  }
});
