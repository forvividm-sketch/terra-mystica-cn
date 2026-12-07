const {test}=require('node:test'),a=require('node:assert/strict'),g=require('../slices/frontier-v2/model.js');
test('solo: an actual deck opponent with no economy; scroll before dwellings, two initial sites and one marked',()=>{
  let s=g.initialSolo('witches',12,'automa');
  a.equal(s.phase,'setup-bonus');a.equal(s.active,'witches');a.equal(s.bonus.pool.length,5);a.ok(s.bonus.held.lakes);
  s=g.dispatch(s,g.options(s)[0].cmd);a.equal(s.phase,'setup-dwelling');a.equal(s.board.filter(h=>h.owner).length,0);
  s=g.dispatch(s,g.options(s)[0].cmd);a.equal(s.board.filter(h=>h.owner==='lakes').length,2);a.equal(s.active,'witches');
  s=g.dispatch(s,g.options(s)[0].cmd);a.equal(s.phase,'action');a.equal(s.solo.marked.length,1);
  a.equal(s.players.lakes.coins+s.players.lakes.workers+s.players.lakes.priests,0);a.deepEqual(s.players.lakes.bowls,[0,0,0]);
  a.deepEqual(g.decode(g.encode(s)),s);a.throws(()=>g.dispatch(s,{type:'solo-turn'}));
  a.throws(()=>g.initialSolo('lakes',12,'automa'));a.throws(()=>g.initialSolo('witches',12,'hard'));
});
for(const level of ['automalein','automa','automachtig','ultoma','alptrauma'])test('official solo starter: '+level+' plays six rounds and restores from action ledger',()=>{
  let s=g.initialSolo('engineers',414,level),botTurns=0;
  for(let i=0;i<520&&s.phase!=='done';i++){
    const actor=g.actor(s),c=g.computer(s,'standard');
    if(actor===s.solo.bot){
      a.deepEqual(c,{type:'solo-turn'});a.throws(()=>g.dispatch(s,{type:'pass'},actor));botTurns++;
    }
    s=g.dispatch(s,c);
    if(botTurns===2&&actor===s.solo.bot)a.deepEqual(g.decode(g.encode(s)),s);
    a.deepEqual(s.players.lakes.bowls,[0,0,0]);a.equal(s.players.lakes.coins+s.players.lakes.workers+s.players.lakes.priests,0);
    a.ok(s.board.filter(h=>h.owner==='lakes'&&h.building==='dwelling').length<=6);a.ok(!s.towns.some(t=>t.owner==='lakes'));
  }
  a.equal(s.phase,'done');a.ok(botTurns>=18);a.equal(s.finalScore.seats.lakes.resources,0);
  a.deepEqual(g.decode(g.encode(s)),s);a.equal(g.computer(s),null);a.deepEqual(g.replayStart(s),g.initialSolo('engineers',414,level));
});
