'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { initial, preview, dispatch, computer, encode, decode } = require('./model.js');
const build = id => ({ type: 'build', id });
const leech = accept => ({ type: 'leech', accept });

test('fixed position: independent, connected hexes and three legal choices', () => {
  const s = initial();
  assert.equal(s.board.length, 27);
  assert.equal(new Set(s.board.map(h => h.q + ',' + h.r)).size, 27);
  assert.deepEqual(s.board.filter(h => preview(s, h.id).ok).map(h => h.id), ['B3','C2','C4']);
  assert.deepEqual(preview(s,'C4'), {ok:true,reason:'',coins:2,workers:1,amount:3,cost:2});
  assert.equal(preview(s,'B3').amount, 0);
  assert.equal(preview(s,'C2').amount, 0);
  s.players.witches.bowls[0] = 0;
  assert.notDeepEqual(s, initial());
});

test('illegal builds, resources and out-of-turn moves leave all state untouched', () => {
  const cases = [['C3','占'], ['B4','河'], ['A5','相邻'], ['A2','地形'], ['Z99','地块']];
  for (const [id,term] of cases) {
    const s = initial(), before = initial();
    assert.equal(preview(s,id).ok, false);
    assert.ok(preview(s,id).reason.includes(term));
    assert.throws(() => dispatch(s,build(id)));
    assert.deepEqual(s,before);
  }
  for (const resource of ['coins','workers']) {
    const s = initial();
    s.players.witches[resource] = 0;
    assert.equal(preview(s,'C4').ok, false);
    assert.throws(() => dispatch(s,build('C4')));
  }
  const s = initial();
  assert.equal(computer(s), null);
  assert.throws(() => dispatch(s,leech(true)));
  assert.throws(() => dispatch(s,build('C4'),'engineers'));
  assert.throws(() => dispatch(s,{ ...build('C4'), actor:'engineers' }));
  const t = dispatch(s,build('C4'),'witches');
  assert.throws(() => dispatch(t,leech(true),'witches'));
  assert.throws(() => dispatch(t,build('D2')));
  assert.deepEqual(s,initial());
});

test('builds cost faction prices, use neighbors\' buildings, and pause for a human', () => {
  const s = initial();
  const t = dispatch(s,build('C4'));
  assert.equal(t.players.witches.coins, s.players.witches.coins-2);
  assert.equal(t.players.witches.workers,s.players.witches.workers-1);
  assert.deepEqual(t.offer,{to:'engineers',amount:3,cost:2});
  assert.deepEqual(computer(t),leech(true));
  const u = dispatch(t,computer(t),'engineers');
  assert.equal(u.players.engineers.vp,t.players.engineers.vp-2);
  assert.deepEqual(u.players.engineers.bowls,[0,5,7]);
  assert.equal(u.active,'engineers');
  assert.deepEqual(computer(u),build('D2'));
  assert.deepEqual(preview(u,'D2'),{ok:true,reason:'',coins:1,workers:1,amount:2,cost:1});
  const v = dispatch(u,computer(u),'engineers');
  assert.equal(v.players.engineers.coins,s.players.engineers.coins-1);
  assert.equal(v.players.engineers.workers,s.players.engineers.workers-1);
  assert.deepEqual(v.offer,{to:'witches',amount:2,cost:1});
  assert.equal(computer(v),null);
  assert.throws(() => dispatch(v,leech(true),'engineers'));
  const yes = dispatch(v,leech(true),'witches'), no = dispatch(v,leech(false),'witches');
  assert.deepEqual(yes.players.witches.bowls,[0,7,5]);
  assert.equal(yes.players.witches.vp,19);
  assert.deepEqual(no.players.witches,v.players.witches);
  assert.equal(yes.phase,'done');
  assert.equal(no.phase,'done');
  assert.equal(computer(no),null);
  assert.throws(() => dispatch(yes,build('B3')));
  assert.match(yes.log.join('\n'),/女巫.*C4/);
  assert.match(yes.log.join('\n'),/工程师.*D2/);
  assert.match(yes.log.at(-1),/接受/);
  assert.match(no.log.at(-1),/放弃/);
});

test('remote building has no offer; on D2 the new neighbor counts only when adjacent', () => {
  for (const [id,amount] of [['B3',2],['C2',3]]) {
    const s = dispatch(initial(),build(id));
    assert.equal(s.phase,'build');
    assert.equal(s.offer,null);
    const t = dispatch(s,computer(s));
    assert.deepEqual(t.offer,{to:'witches',amount,cost:amount-1});
  }
});

test('charge bounded by bowl capacity and available VP, never bills for unusable steps', () => {
  for (const [bowls,vp,amount,cost,after] of [
    [[0,0,12],20,0,0,[0,0,12]], [[0,1,11],20,1,0,[0,0,12]],
    [[2,0,10],0,1,0,[1,1,10]], [[1,0,11],20,2,1,[0,0,12]],
    [[1,6,5],1,2,1,[0,6,6]]
  ]) {
    const s = initial();
    Object.assign(s.players.engineers,{bowls,vp});
    assert.equal(preview(s,'C4').amount,amount);
    assert.equal(preview(s,'C4').cost,cost);
    const t = dispatch(s,build('C4'));
    if (!amount) { assert.equal(t.offer,null); continue; }
    const u = dispatch(t,leech(true));
    assert.deepEqual(u.players.engineers.bowls,after);
    assert.equal(u.players.engineers.vp,vp-cost);
    assert.deepEqual(dispatch(t,leech(false)).players.engineers,t.players.engineers);
  }
});

test('replay every decision point, including unresolved offers and both endings', () => {
  function check(s) {
    assert.deepEqual(decode(encode(s)),s);
    if (s.phase === 'done') return;
    const cpu = computer(s);
    const choices = cpu ? [cpu] : s.phase === 'offer' ? [leech(true),leech(false)] :
      s.board.filter(h => preview(s,h.id).ok).map(h => build(h.id));
    for (const cmd of choices) check(dispatch(s,cmd));
  }
  check(initial());
});

test('rejects tampering, extra keys, invalid command field types and impossible history', () => {
  const raw = JSON.parse(encode(initial()));
  for (const input of [null, 'null', '{', ' '.repeat(9000), '[]',
    JSON.stringify({...raw,version:8}), JSON.stringify({...raw,log:['伪造']}),
    JSON.stringify({...raw,actions:null}), JSON.stringify({...raw,actions:[leech(true)]}),
    JSON.stringify({...raw,actions:[build('C3')]}),
    JSON.stringify({...raw,actions:[build('C4'),leech(1)]}),
    JSON.stringify({...raw,actions:[build('C4'),leech(false)]}),
    JSON.stringify({...raw,actions:[build('B3'),build('E4')]}),
    JSON.stringify({...raw,actions:[{...build('C4'),coins:10}]}),
    JSON.stringify({...raw,actions:[build('B3'),build('D2'),leech(true),build('C4')]})])
    assert.throws(() => decode(input));
});
