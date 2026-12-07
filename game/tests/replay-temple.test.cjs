'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const model=require('../slices/frontier-v2/model.js');

const order=['witches','engineers'];
const pack=(version,actions)=>JSON.stringify({version,scenario:'frontier-two-rounds',order,actions});
const legacy=[
  {type:'build',id:'B3'},{type:'pass'},{type:'spatial',id:'bridge',a:'A5',b:'B3'},
  {type:'build',id:'A5'},{type:'pass'},
  {type:'spatial',id:'double-spade',burn:1,cell:'C4',terrain:'mountains',build:true,second:'D2',secondTerrain:'wasteland',after:true},
  {type:'leech',accept:true},{type:'finish'}
];
// Produced by the released v4 engine, before temple selection existed.
const checkpoints=[
  [3,'5c77cd94aaa172a1ff97ea5864801b7eb4585968b10114afe65f35bebd190d84'],
  [6,'adf542d966b2ebdd64500ba54e0a6c40f30b736b5572f328fb8d287cc3df957b'],
  [7,'4efda5f75076e8074a29919137469e00ca8c984e1569f98ef053a1236fa3d6d0']
];
function digest(s) {
  const players=s.order.map(id=>{const p=s.players[id];return [id,p.coins,p.workers,p.priests,p.vp,p.bowls,p.passed];});
  const v=[s.order,s.starter,s.active,s.firstPass,s.phase,s.round,model.actor(s),s.offer,s.queue,s.afterRequested,
    s.usedPower,s.bridges,s.board.map(h=>[h.id,h.q,h.r,h.terrain,h.owner,h.building]),players,s.log];
  return createHash('sha256').update(JSON.stringify(v)).digest('hex');
}
for(const [n,hash] of checkpoints) test('frozen v4 bridge/reaction history at move '+n,()=>{
  const s=model.decode(pack(4,legacy.slice(0,n)));
  assert.equal(digest(s),hash);
  assert.equal(s.bridges.length,1);
  assert.deepEqual(model.decode(model.encode(s)),s);
});

const lead=[
  {type:'build',id:'C4'},{type:'leech',accept:true},{type:'upgrade',id:'D4'},
  {type:'leech',accept:false},{type:'pass'}
];
const temple={type:'temple',id:'D4'}, favor={type:'favor',id:'favor-water-2'};
test('v5 reload retains the correct decision maker before and after a temple reaction',()=>{
  const stages=[
    [lead.concat(temple),'offer','witches'],
    [lead.concat(temple,{type:'leech',accept:true}),'favor','engineers'],
    [lead.concat(temple,{type:'leech',accept:true},favor),'action','engineers'],
    [lead.concat(temple,{type:'leech',accept:true},favor,{type:'favor-action',id:'earth'}),'action','engineers']
  ];
  for(const [actions,phase,actor] of stages) {
    const s=model.decode(pack(5,actions));
    assert.equal(s.phase,phase);
    assert.equal(model.actor(s),actor);
    assert.deepEqual(s.actions,actions);
    assert.deepEqual(model.decode(model.encode(s)),s);
  }
  assert.throws(()=>model.decode(pack(5,lead.concat(temple,favor))),'an unresolved neighbor decides first');
});

test('v4 accepts a legal predecessor but rejects temple commands at every version gate',()=>{
  assert.equal(model.decode(pack(4,lead)).board.find(c=>c.id==='D4').building,'trading-post');
  assert.throws(()=>model.decode(pack(4,lead.concat(temple))));
  assert.throws(()=>model.decode(pack(4,lead.concat({type:'upgrade',id:'D4',target:'temple'}))));
  assert.throws(()=>model.decode(pack(4,[favor])));
  assert.throws(()=>model.decode(pack(4,[{type:'favor-action',id:'earth'}])));
});
