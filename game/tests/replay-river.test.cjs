'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const game=require('../slices/frontier-v2/model.js');

const order=['witches','engineers','desert'];
const finish={type:'finish'}, pass={type:'pass'};
const oldMoves=[
  {type:'burn'},{type:'convert',id:'power-coin'},{type:'power',id:'workers',after:true},
  {type:'convert',id:'worker-coin'},finish,{type:'build',id:'D2',after:true},{type:'leech',accept:true},finish,
  {type:'power',id:'priest',take:false},pass,pass,pass,{type:'build',id:'C4',after:true},
  {type:'leech',accept:false},{type:'leech',accept:true},finish,pass,pass,pass
];
const fixtures=[
  [3,'after','witches','a13d9b6bdba871d94be2a4ae0ec0e63aa8620d61719b4d8abe2a6783a0167e55'],
  [6,'offer','witches','65ccf88c71f1b4403d560e8cb4e47051b7e41ecf565c9e21397ea5f3868d0a81'],
  [9,'action','witches','13d258c7df0181442bbc58a531b1c452e6b525b2ec5ce04e41a2fa6baa33d859'],
  [12,'action','witches','5ef4e7a947b80812d18b7492ce4686017df832a36cf2eab6dc863a0766635b46'],
  [14,'offer','desert','57c564b0433a3218ea5f0dfd40746a41e441a735048d805775f9627077d374dc'],
  [19,'done',null,'7bb020ecae19f22ee2e07658ee76254edbdae2c342d3107cb964f42588fbda0f']
];
const pack=(version,actions)=>JSON.stringify({version,scenario:'frontier-two-rounds',order,actions});
function digest(s) {
  const o=x=>x&&[x.to,x.amount,x.cost,x.from,x.cell];
  const fields=[s.order,s.starter,s.active,s.firstPass,s.phase,s.round,game.actor(s),o(s.offer),
    s.queue.map(o),s.afterRequested,Object.entries(s.usedPower).sort(),
    s.board.map(h=>[h.id,h.q,h.r,h.terrain,h.owner,h.building]),
    s.order.map(id=>{const p=s.players[id];return [id,p.coins,p.workers,p.priests,p.vp,p.bowls,p.passed];}),s.log];
  return createHash('sha256').update(JSON.stringify(fields)).digest('hex');
}
// Checkpoints were generated with the shipped v3 engine, before river actions existed.
for (const [n,phase,actor,hash] of fixtures) {
  test('frozen v3 history at command '+n+' retains resources, board, log and decision ownership',()=>{
    const actions=oldMoves.slice(0,n);
    const s=game.decode(pack(3,actions));
    assert.equal(s.phase,phase);
    assert.equal(game.actor(s),actor);
    assert.deepEqual(s.actions,actions);
    assert.equal(digest(s),hash);
    assert.deepEqual(game.decode(game.encode(s)),s);
  });
}

test('v4 planning command replays only at its real version, from a legal target and exact payment',()=>{
  const s=game.decode(pack(4,[]));
  const plan=game.plans(s,'spade').find(p=>p.cell && !p.cmd.burn);
  assert.ok(plan,'fixture needs an affordable, transformative one-spade plan');
  const cmd=plan.cmd;
  assert.deepEqual(game.decode(pack(4,[cmd])),game.dispatch(s,cmd,order[0]));
  for (const earlier of [2,3]) assert.throws(()=>game.decode(pack(earlier,[cmd])));
  for (const forged of [{...cmd,burn:9},{...cmd,cell:'Z99'},{...cmd,coins:99},{...cmd,seat:'engineers'}])
    assert.throws(()=>game.decode(pack(4,[forged])));
  assert.throws(()=>game.decode(pack(4,[cmd,cmd])),'no second claim on the same space');
});
