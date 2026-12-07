const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const g = require(path.resolve(__dirname, '../slices/frontier-v2/model.js'));

test('projectFinalScore computes live breakdown, pending pass VP, and matches official finalScore at game end (Classic)', () => {
  let s = g.initial(['witches', 'alchemists', 'engineers'], 'classic-base-draw', 42, 'v3');
  while (s.setup) {
    s = g.dispatch(s, g.computer(s, 'standard'), g.actor(s));
  }
  for (let i = 0; i < 14 && s.phase !== 'done'; i++) {
    s = g.dispatch(s, g.computer(s, 'standard'), g.actor(s));
  }

  const mid = g.projectFinalScore(s);
  assert.ok(mid, 'returns projection object');
  assert.equal(mid.sixRounds, true);
  assert.equal(mid.isFinal, false);
  assert.equal(mid.ranked.length, 3);
  assert.ok(mid.leaders.length >= 1);

  for (const id of s.order) {
    const ps = mid.seats[id];
    const p = s.players[id];
    const coinVal = p.coins + p.workers + p.priests + p.bowls[2] + Math.floor(p.bowls[1] / 2);
    assert.equal(ps.coinValue, coinVal);
    assert.equal(ps.resources, Math.floor(coinVal / (id === 'alchemists' ? 2 : 3)), `resource ratio for ${id}`);
    assert.equal(ps.total, ps.base + ps.area + ps.cultTotal + ps.resources + ps.fireIce + ps.soloEnd);
  }
  assert.ok(mid.seats[mid.ranked[0]].total >= mid.seats[mid.ranked[1]].total);
  assert.ok(mid.seats[mid.ranked[1]].total >= mid.seats[mid.ranked[2]].total);

  // Play to completion and verify formula with pre-endgame base VP matches s.finalScore point-for-point
  let guard = 0;
  while (s.phase !== 'done' && guard++ < 900) {
    s = g.dispatch(s, g.computer(s, 'standard'), g.actor(s));
  }
  assert.equal(s.phase, 'done');
  assert.ok(s.finalScore);

  const preFinalPlayers = Object.fromEntries(
    s.order.map(id => [id, { ...s.players[id], vp: s.finalScore.seats[id].base }])
  );
  const liveAtEnd = g.projectFinalScore({ ...s, phase: 'action', finalScore: null, players: preFinalPlayers });
  const wrappedFinal = g.projectFinalScore(s);
  assert.equal(wrappedFinal.isFinal, true);
  for (const id of s.order) {
    assert.equal(liveAtEnd.seats[id].total, s.finalScore.seats[id].total, `exact final total for ${id}`);
    assert.equal(liveAtEnd.seats[id].area, s.finalScore.seats[id].area);
    assert.equal(liveAtEnd.seats[id].resources, s.finalScore.seats[id].resources);
    assert.deepEqual(liveAtEnd.seats[id].cults, s.finalScore.seats[id].cults);
  }
  assert.deepEqual(liveAtEnd.leaders, s.finalScore.winners);
});

test('projectFinalScore matches Fire & Ice + Merchants extra final scoring tile', () => {
  let s = g.initial(['mermaids', 'dwarves', 'yetis'], 'fire-ice-merchants', 99, 'v3', {
    map: 'lakes',
    final: 'trade-markers',
    variableOrder: true,
  });
  let guard = 0;
  while (s.phase !== 'done' && guard++ < 1100) {
    if (guard === 45) {
      const mid = g.projectFinalScore(s);
      assert.equal(mid.extraTile, 'trade-markers');
    }
    s = g.dispatch(s, g.computer(s, 'standard'), g.actor(s));
  }
  assert.equal(s.phase, 'done');
  const preFinalPlayers = Object.fromEntries(
    s.order.map(id => [id, { ...s.players[id], vp: s.finalScore.seats[id].base }])
  );
  const liveAtEnd = g.projectFinalScore({ ...s, phase: 'action', finalScore: null, players: preFinalPlayers });
  for (const id of s.order) {
    assert.equal(liveAtEnd.seats[id].fireIce, s.finalScore.seats[id].fireIce, `trade-markers award for ${id}`);
    assert.equal(liveAtEnd.seats[id].total, s.finalScore.seats[id].total, `total with expansion tile for ${id}`);
  }
});

test('projectFinalScore handles Solo Box Automa zero-resource rule and soloEnd points', () => {
  let s = g.initialSoloTable({
    mode: 'fire-ice',
    human: 'witches',
    opponent: 'simpletons',
    level: 'automa',
    seed: 77,
    map: 'fire-ice',
    final: 'distance',
  });
  let guard = 0;
  while (s.phase !== 'done' && guard++ < 800) {
    if (guard === 25) {
      const mid = g.projectFinalScore(s);
      assert.equal(mid.seats[s.solo.bot].resources, 0, 'Automa never scores leftover resources');
    }
    s = g.dispatch(s, g.computer(s, 'standard'), g.actor(s));
  }
  assert.equal(s.phase, 'done');
  const botId = s.solo.bot;
  const soloEndBonus = g.projectFinalScore({ ...s, phase: 'action', finalScore: null }).seats[botId].soloEnd;
  const preFinalPlayers = Object.fromEntries(
    s.order.map(id => [id, { ...s.players[id], vp: s.finalScore.seats[id].base - (id === botId ? soloEndBonus : 0) }])
  );
  const liveAtEnd = g.projectFinalScore({ ...s, phase: 'action', finalScore: null, players: preFinalPlayers });
  for (const id of s.order) {
    assert.equal(liveAtEnd.seats[id].total, s.finalScore.seats[id].total, `solo final total for ${id}`);
  }
});
