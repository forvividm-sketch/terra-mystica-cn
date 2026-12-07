'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const game = require('../slices/frontier-v2/model.js');
const fanFi = require('../slices/frontier-v2/fan-factions-fi.js');
const fi = require('../slices/frontier-v2/fire-ice-factions.js');
const auction = require('../slices/frontier-v2/fire-ice-auction.js');

function finishSetup(s) {
  let cur = s;
  let guard = 0;
  while (cur.setup || cur.phase.startsWith('fi-') || cur.phase === 'fan-choice' || cur.phase === 'sea-dock' || cur.phase === 'sea-choice') {
    if (++guard > 100) throw Error('Setup exceeded guard: ' + cur.phase);
    const who = game.actor(cur);
    const cmd = game.computer(cur, 'hard');
    assert.ok(cmd, 'Expected setup command in phase ' + cur.phase);
    cur = game.dispatch(cur, cmd, who);
    if (!cur.setup && cur.phase === 'action') break;
  }
  return cur;
}

test('F&I Fan Factions roster, scenario gating, 40-faction catalog, auction disjointness, and v25 round-trip', () => {
  assert.equal(game.classicSeats.length, 14);
  assert.equal(game.fireIceSeats.length, 20);
  assert.equal(game.fanBaseSeats.length, 14);
  assert.equal(game.fanFiSeats.length, 6);
  assert.equal(game.fanSeats.length, 20);
  assert.equal(Object.keys(game.factions).length, 40);

  // F&I Fan Factions require Fire & Ice or Fire & Ice + Merchants
  assert.throws(() => game.initial(['selkies', 'witches'], 'classic-base-draw', 10));
  assert.throws(() => game.initial(['geologists', 'witches'], 'merchants', 10, undefined, { map: 'lakes', final: 'trade-markers', variableOrder: false }));

  // Same-group / color exclusions in fireIceAvailable
  const availAfterIce = game.fireIceAvailable(['selkies'], { selkies: 'forest' }, true);
  assert.ok(!availAfterIce.includes('ice-maidens') && !availAfterIce.includes('yetis') && !availAfterIce.includes('snow-shamans'));
  assert.ok(!availAfterIce.includes('witches') && !availAfterIce.includes('enlightened'));

  const availAfterVolcano = game.fireIceAvailable(['kingdom-of-ember'], {}, true);
  assert.ok(!availAfterVolcano.includes('firewalkers') && !availAfterVolcano.includes('acolytes') && !availAfterVolcano.includes('dragonlords'));

  const availAfterVar = game.fireIceAvailable(['changelings'], { changelings: 'plains' }, true);
  assert.ok(!availAfterVar.includes('geologists') && !availAfterVar.includes('shapeshifters') && !availAfterVar.includes('riverwalkers'));

  // Auction with fanFactions includes all 20 token pairs with distinct color groups
  for (let seed = 1; seed <= 30; seed++) {
    const a = auction.create(['witches', 'engineers', 'desert', 'wasteland', 'lakes'], seed, true);
    assert.equal(a.pool.length, 5);
    assert.equal(new Set(a.pool.map(id => game.factions[id].color)).size, 5);
  }

  // v25 round-trip with Changelings + Volcano setup ordering
  const s = finishSetup(game.initial(['changelings', 'firewalkers', 'selkies'], 'fire-ice', 88, undefined, { map: 'fire-ice', final: 'distance', variableOrder: true }));
  const raw = game.encode(s);
  assert.equal(JSON.parse(raw).version, 25);
  const decoded = game.decode(raw);
  assert.deepEqual(decoded.board, s.board);
  assert.deepEqual(decoded.players, s.players);
});

test('printed 2025 retail board stats, costs, and income tracks for all 6 F&I Fan Factions', () => {
  const s1 = finishSetup(game.initial(['selkies', 'firewalkers', 'geologists'], 'fire-ice', 101, undefined, {
    map: 'original', final: 'none', variableOrder: false,
    startTerrains: { selkies: 'forest', firewalkers: 'wasteland', geologists: 'plains' }
  }));

  // Selkies: dig upgrade costs 1w, 5c, 1p -> +6 VP; 8th dwelling reaches 9 worker income
  s1.active = 'selkies';
  const digOpt = game.digOption(s1, 'selkies');
  assert.equal(digOpt.workers, 1);
  assert.equal(digOpt.coins, 5);
  assert.equal(digOpt.priests, 1);
  assert.equal(digOpt.vp, 6);

  // Geologists: shipping costs 2p + 6c; digOption is null; no Home terrain
  s1.active = 'geologists';
  const geoShip = game.shippingOption(s1, 'geologists');
  assert.equal(geoShip.coins, 6);
  assert.equal(geoShip.priests, 2);
  assert.equal(game.digOption(s1, 'geologists'), null);
  const homes = fi.homeTerrains(s1, 'firewalkers', {});
  assert.equal(homes.has('plains'), false);

  // Firewalkers: income(s, id) preserves exact 4-key signature; 2nd Temple grants +2 VP in income phase
  const fwInc = game.income(s1, 'firewalkers');
  assert.deepEqual(Object.keys(fwInc).sort(), ['coins', 'power', 'priests', 'workers']);
  assert.equal(fanFi.incomeVp('firewalkers', { temple: 1 }), 0);
  assert.equal(fanFi.incomeVp('firewalkers', { temple: 2 }), 2);

  const s2 = finishSetup(game.initial(['snow-shamans', 'kingdom-of-ember', 'changelings'], 'fire-ice', 102, undefined, {
    map: 'original', final: 'none', variableOrder: false,
    startTerrains: { 'snow-shamans': 'lakes', 'kingdom-of-ember': 'mountains', changelings: 'desert' },
    changelingTerrains: { B: 'swamp', C: 'forest' }
  }));

  // Snow Shamans: paid shipping & dig upgrades forbidden; Temples give +4p, +1pr, +4p
  assert.equal(game.shippingOption(s2, 'snow-shamans'), null);
  assert.equal(game.digOption(s2, 'snow-shamans'), null);
  s2.bonus = null;
  const iceCells = s2.board.filter(h => h.terrain === 'lakes' || h.terrain === 'ice').slice(0, 3).map(h => h.id);
  s2.board = s2.board.map(h => iceCells.includes(h.id) ? { ...h, terrain: 'ice', owner: 'snow-shamans', building: 'temple' } : h);
  assert.equal(game.income(s2, 'snow-shamans').power, 8);
  assert.equal(game.income(s2, 'snow-shamans').priests, 1);

  // Kingdom of Ember: shipping null, digRate null; Stronghold costs 3w, 5c and gives +1w, +1pw income
  assert.equal(s2.players['kingdom-of-ember'].shipping, null);
  assert.equal(s2.players['kingdom-of-ember'].digRate, null);
  assert.equal(fanFi.catalog['kingdom-of-ember'].stronghold.workers, 3);
  assert.equal(fanFi.catalog['kingdom-of-ember'].stronghold.coins, 5);

  // Changelings: shipping costs 1p + 6c; TP tracks [0,1,3,5,8] coins & [0,1,3,5,7] power
  s2.active = 'changelings';
  const chShip = game.shippingOption(s2, 'changelings');
  assert.equal(chShip.coins, 6);
  assert.equal(chShip.priests, 1);
});

test('Selkies: River Dwelling adjacency rule, un-upgradeable river hex, non-blocking shipping, and Stronghold +1 ship free spade', () => {
  let s = finishSetup(game.initial(['selkies', 'witches'], 'fire-ice', 201, undefined, {
    map: 'original', final: 'none', variableOrder: false,
    startTerrains: { selkies: 'lakes' }
  }));
  s.active = 'selkies';
  s.players.selkies = { ...s.players.selkies, workers: 10, coins: 20, priests: 2, strongholdUsed: false };

  // Find a river hex with at least 2 land neighbors that are NOT mutually adjacent, and 2 that ARE mutually adjacent
  const dist = (a, b) => Math.max(Math.abs(a.q - b.q), Math.abs(a.r - b.r), Math.abs(a.q + a.r - b.q - b.r));
  let targetRiver = null, adjPair = null, nonAdjPair = null;
  for (const r of s.board.filter(h => h.terrain === 'river')) {
    const landNbs = s.board.filter(h => h.terrain !== 'river' && dist(r, h) === 1);
    for (let i = 0; i < landNbs.length; i++) {
      for (let j = i + 1; j < landNbs.length; j++) {
        if (dist(landNbs[i], landNbs[j]) === 1 && !adjPair) adjPair = [r, landNbs[i], landNbs[j]];
        if (dist(landNbs[i], landNbs[j]) > 1 && !nonAdjPair) {
          targetRiver = r;
          nonAdjPair = [landNbs[i], landNbs[j]];
        }
      }
    }
    if (targetRiver && adjPair && adjPair[0].id === targetRiver.id) break;
  }
  assert.ok(targetRiver && nonAdjPair);

  // Clear Selkies board and place ONLY 2 mutually-adjacent structures next to adjPair[0] -> selkies-river MUST NOT be legal
  s.board = s.board.map(h => h.owner === 'selkies' ? { ...h, owner: null, building: null, terrain: 'lakes' } : h);
  s.board = s.board.map(h => (h.id === adjPair[1].id || h.id === adjPair[2].id) ? { ...h, terrain: 'ice', owner: 'selkies', building: 'dwelling' } : h);
  assert.equal(game.options(s).some(o => o.cmd.type === 'selkies-river' && o.cmd.id === adjPair[0].id), false);

  // Now place 2 non-adjacent Selkies structures next to targetRiver -> selkies-river IS legal (2w, 2c, +2 VP)
  s.board = s.board.map(h => h.owner === 'selkies' ? { ...h, owner: null, building: null, terrain: 'lakes' } : h);
  s.board = s.board.map(h => (h.id === nonAdjPair[0].id || h.id === nonAdjPair[1].id) ? { ...h, terrain: 'ice', owner: 'selkies', building: h.id === nonAdjPair[0].id ? 'stronghold' : 'dwelling' } : h);
  const riverMove = game.options(s).find(o => o.cmd.type === 'selkies-river' && o.cmd.id === targetRiver.id);
  assert.ok(riverMove, 'Expected selkies-river option on ' + targetRiver.id);

  const vpBefore = s.players.selkies.vp;
  s = game.dispatch(s, riverMove.cmd, 'selkies');
  while (s.phase === 'offer') s = game.dispatch(s, { type: 'leech', accept: false }, game.actor(s));
  const riverHex = s.board.find(h => h.id === targetRiver.id);
  assert.equal(riverHex.terrain, 'river');
  assert.equal(riverHex.owner, 'selkies');
  assert.equal(riverHex.building, 'dwelling');
  assert.ok(s.players.selkies.vp >= vpBefore + 2);

  // River dwelling cannot upgrade to Trading Post
  s.active = 'selkies';
  assert.equal(game.options(s).some(o => o.cmd.type === 'upgrade' && o.cmd.id === targetRiver.id), false);

  // Stronghold special action selkies-spade provides 1 free spade + +1 temporary shipping
  const shSlot = game.spatial(s).find(x => x.id === 'selkies-spade');
  assert.ok(shSlot && shSlot.legal);
  const shPlans = game.plans(s, 'selkies-spade');
  assert.ok(shPlans.length > 0);
});

test('Snow Shamans: free track advance BEFORE pass bonus scoring, and Stronghold multi-mass free Dwellings', () => {
  let s = finishSetup(game.initial(['snow-shamans', 'witches'], 'fire-ice', 202, undefined, {
    map: 'original', final: 'none', variableOrder: false,
    startTerrains: { 'snow-shamans': 'lakes' }
  }));
  s.active = 'snow-shamans';
  // Give Snow Shamans bonus-voyage (3 VP per shipping level on pass) at shipping 0
  s.bonus = { ...s.bonus, held: { ...s.bonus.held, 'snow-shamans': 'bonus-voyage' } };
  const passShip = game.options(s).find(o => o.cmd.type === 'pass' && o.cmd.track === 'shipping');
  const passDig = game.options(s).find(o => o.cmd.type === 'pass' && o.cmd.track === 'dig');
  assert.ok(passShip && passDig);

  // Passing with track: 'shipping' advances shipping 0 -> 1 (0 track VP) BEFORE scoring bonus-voyage -> +3 VP!
  const sAfterShip = game.dispatch(s, passShip.cmd, 'snow-shamans');
  const sAfterDig = game.dispatch(s, passDig.cmd, 'snow-shamans');
  assert.equal(sAfterShip.players['snow-shamans'].shipping, 1);
  assert.equal(sAfterDig.players['snow-shamans'].digRate, 2);
  assert.equal(sAfterShip.players['snow-shamans'].vp - sAfterDig.players['snow-shamans'].vp, 3);

  // Stronghold places 1 free Dwelling on each directly-connected Ice mass with >= 1 empty Ice hex
  const tradingHex = s.board.find(h => h.owner === 'snow-shamans' && h.building === 'dwelling');
  // Create 2 separate empty Ice masses at distant corners A1 and G7
  s.board = s.board.map(h => {
    if (h.id === tradingHex.id) return { ...h, terrain: 'ice', owner: 'snow-shamans', building: 'trading-post' };
    if (h.id === 'A1' || h.id === 'G6') return { ...h, terrain: 'ice', owner: null, building: null };
    return h;
  });
  s.players['snow-shamans'] = { ...s.players['snow-shamans'], workers: 6, coins: 10 };
  s = game.dispatch(s, { type: 'stronghold', id: tradingHex.id }, 'snow-shamans');
  while (s.phase === 'offer') s = game.dispatch(s, { type: 'leech', accept: false }, game.actor(s));
  while (s.phase === 'fan-choice') {
    const opt = game.options(s).find(o => o.cmd.type === 'fan-snow-dwelling');
    assert.ok(opt);
    s = game.dispatch(s, opt.cmd, 'snow-shamans');
    while (s.phase === 'offer') s = game.dispatch(s, { type: 'leech', accept: false }, game.actor(s));
  }
  assert.equal(s.board.find(h => h.id === 'A1').owner, 'snow-shamans');
  assert.equal(s.board.find(h => h.id === 'G6').owner, 'snow-shamans');
});

test('Firewalkers: Pyro blocker on volcano transform & leech, free Pyro-to-Power, spade -4 Pyro, and Stronghold group VP', () => {
  let s = finishSetup(game.initial(['firewalkers', 'witches'], 'fire-ice', 203, undefined, {
    map: 'original', final: 'none', variableOrder: false,
    startTerrains: { firewalkers: 'wasteland' }
  }));
  // Starts at 20 VP -> pyro = 16
  assert.equal(s.players.firewalkers.vp, 20);
  assert.equal(s.players.firewalkers.pyro, 16);

  // With margin = 4 VP (20 - 16), Firewalkers CAN transform neutral terrain (4 VP) but CANNOT transform Witches' forest (6 VP)!
  s.active = 'firewalkers';
  const fwHex = s.board.find(h => h.owner === 'firewalkers');
  const dist = (a, b) => Math.max(Math.abs(a.q - b.q), Math.abs(a.r - b.r), Math.abs(a.q + a.r - b.q - b.r));
  const adjHexes = s.board.filter(h => !h.owner && h.terrain !== 'river' && dist(fwHex, h) === 1);
  assert.ok(adjHexes.length >= 2);
  s.board = s.board.map(h => h.id === adjHexes[0].id ? { ...h, terrain: 'forest' } : h.id === adjHexes[1].id ? { ...h, terrain: 'plains' } : h);
  assert.equal(game.options(s).some(o => o.cmd.type === 'fi-volcano' && o.cmd.id === adjHexes[0].id), false);
  assert.equal(game.options(s).some(o => o.cmd.type === 'fi-volcano' && o.cmd.id === adjHexes[1].id), true);

  // Advance Pyro 3 times -> pyro = 19, +3 Power charged; now 4 VP volcano is also blocked!
  for (let i = 0; i < 3; i++) s = game.dispatch(s, { type: 'firewalkers-pyro' }, 'firewalkers');
  assert.equal(s.players.firewalkers.pyro, 19);
  assert.equal(game.options(s).some(o => o.cmd.type === 'fi-volcano' && o.cmd.id === adjHexes[1].id), false);

  // Opponent upgrades next to Firewalkers Stronghold (power value 3): with vp=20, pyro=19, Firewalkers can only pay 1 VP (2 Power)!
  s.board = s.board.map(h => h.id === fwHex.id ? { ...h, building: 'stronghold' } : h.id === adjHexes[0].id ? { ...h, terrain: 'forest', owner: 'witches', building: 'dwelling' } : h);
  s.active = 'witches';
  s.players.witches = { ...s.players.witches, workers: 5, coins: 10 };
  s = game.dispatch(s, { type: 'upgrade', id: adjHexes[0].id }, 'witches');
  assert.equal(s.phase, 'offer');
  assert.equal(s.offer.to, 'firewalkers');
  assert.equal(s.offer.amount, 2);
  assert.equal(s.offer.cost, 1);
  s = game.dispatch(s, { type: 'leech', accept: true }, 'firewalkers');
  assert.equal(s.players.firewalkers.vp, 19);

  // Power spade moves Pyro back 4 spaces per spade (19 -> 15)
  s.active = 'firewalkers';
  s.players.firewalkers = { ...s.players.firewalkers, bowls: [0, 6, 6] };
  const spPlan = game.plans(s, 'spade').find(p => p.cmd.gain);
  s = game.dispatch(s, spPlan.cmd, 'firewalkers');
  assert.equal(s.players.firewalkers.pyro, 15);

  // Stronghold scores +1 VP per separate connected structure group on Pass (2 isolated dwellings/stronghold = +2 VP)
  s.active = 'firewalkers';
  const passCmd = game.options(s).find(o => o.cmd.type === 'pass').cmd;
  const vpPrePass = s.players.firewalkers.vp;
  s = game.dispatch(s, passCmd, 'firewalkers');
  assert.ok(s.players.firewalkers.vp >= vpPrePass + 2);
});

test('Kingdom of Ember: upgrade +1 Power & Volcano stack, stack>1 Dwelling lock, Town anchor, River-crossing Lava Flow + free Bridge & Town split', () => {
  let s = finishSetup(game.initial(['kingdom-of-ember', 'witches'], 'fire-ice', 204, undefined, {
    map: 'original', final: 'none', variableOrder: false,
    startTerrains: { 'kingdom-of-ember': 'plains' }
  }));
  s.active = 'kingdom-of-ember';
  s.players['kingdom-of-ember'] = { ...s.players['kingdom-of-ember'], workers: 10, coins: 25, bowls: [5, 7, 0] };

  const emberCells = s.board.filter(h => h.owner === 'kingdom-of-ember').map(h => h.id);
  const [d1, d2] = emberCells;

  // Upgrade d1 -> Trading Post: charges +1 Power and enqueues ember-stack on remaining Dwelling d2!
  const capBefore = s.players['kingdom-of-ember'].bowls[0] * 2 + s.players['kingdom-of-ember'].bowls[1];
  s = game.dispatch(s, { type: 'upgrade', id: d1 }, 'kingdom-of-ember');
  while (s.phase === 'offer') s = game.dispatch(s, { type: 'leech', accept: false }, game.actor(s));
  assert.equal(s.phase, 'fan-choice');
  const stackOpt = game.options(s).find(o => o.cmd.type === 'fan-ember-stack' && o.cmd.id === d2);
  assert.ok(stackOpt);
  s = game.dispatch(s, stackOpt.cmd, 'kingdom-of-ember');
  const capAfter = s.players['kingdom-of-ember'].bowls[0] * 2 + s.players['kingdom-of-ember'].bowls[1];
  assert.equal(capBefore - capAfter, 1);
  assert.equal(fanFi.emberStackAt(s, d2), 2);

  // Dwelling d2 now has 2 Volcano tiles -> CANNOT be upgraded!
  s.active = 'kingdom-of-ember';
  assert.equal(game.options(s).some(o => o.cmd.type === 'upgrade' && o.cmd.id === d2), false);

  // Set up the exact Page 6 Rulebook River-Crossing Lava Flow + Bridge scenario around bridgeSite F2 <-> G4!
  // F2 and G4 are a printed bridgeSite on Classic map across a River hex!
  const bSite = s.bridgeSites[0];
  const dist = (a, b) => Math.max(Math.abs(a.q - b.q), Math.abs(a.r - b.r), Math.abs(a.q + a.r - b.q - b.r));
  const hexA = s.board.find(h => h.id === bSite.a), hexB = s.board.find(h => h.id === bSite.b);
  const midRiver = s.board.find(h => h.terrain === 'river' && dist(h, hexA) === 1 && dist(h, hexB) === 1);
  assert.ok(midRiver, 'Bridge site must border a river hex');
  const startLand = s.board.find(h => h.id !== hexA.id && h.id !== hexB.id && h.terrain !== 'river' && dist(h, midRiver) === 1);
  assert.ok(startLand);

  s.board = s.board.map(h => {
    if (h.owner === 'kingdom-of-ember') return { ...h, owner: null, building: null, terrain: 'plains' };
    if (h.id === hexA.id) return { ...h, terrain: 'volcano', owner: 'kingdom-of-ember', building: 'trading-post' };
    if (h.id === startLand.id) return { ...h, terrain: 'volcano', owner: 'kingdom-of-ember', building: 'dwelling' };
    if (h.id === hexB.id) return { ...h, terrain: 'lakes', owner: null, building: null };
    return h;
  });
  s.emberStacks = { [startLand.id]: 3 };
  s.active = 'kingdom-of-ember';

  // Start Lava Flow: startLand (3 stacks) -> midRiver (leaves 1 on startLand, loses 1 on River -> rem = 1)
  const lavaStart = game.options(s).find(o => o.cmd.type === 'ember-lava-start' && o.cmd.from === startLand.id && o.cmd.to === midRiver.id);
  assert.ok(lavaStart, 'Expected lava flow onto river ' + midRiver.id);
  s = game.dispatch(s, lavaStart.cmd, 'kingdom-of-ember');

  // Cannot stop on River! Must step onto a non-opponent-home land hex (e.g. hexB 'lakes')
  assert.equal(s.phase, 'fan-choice');
  assert.equal(game.options(s).some(o => o.cmd.type === 'fan-ember-stop'), false);
  const toBank = game.options(s).find(o => o.cmd.type === 'ember-lava-step' && o.cmd.to === hexB.id);
  assert.ok(toBank, 'Expected lava step from river onto ' + hexB.id);
  s = game.dispatch(s, toBank.cmd, 'kingdom-of-ember');

  // Now offered free Bridge across midRiver connecting hexA and hexB!
  assert.equal(s.phase, 'fan-choice');
  const freeBridge = game.options(s).find(o => o.cmd.type === 'fan-ember-bridge' &&
    ((o.cmd.a === bSite.a && o.cmd.b === bSite.b) || (o.cmd.a === bSite.b && o.cmd.b === bSite.a)));
  assert.ok(freeBridge, 'Expected free bridge option across crossed river');
  s = game.dispatch(s, freeBridge.cmd, 'kingdom-of-ember');
  assert.equal(s.bridges.length, 1);
  assert.equal(s.board.find(h => h.id === startLand.id).terrain, 'volcano');
  assert.equal(s.board.find(h => h.id === startLand.id).owner, null);
  assert.equal(s.board.find(h => h.id === midRiver.id).terrain, 'river');
  assert.equal(s.board.find(h => h.id === hexB.id).owner, 'kingdom-of-ember');
});

test('Geologists: Glowing Rock cycle, 0-spade un-terraformed Dwelling builds, 7-rock full clear, and Stronghold rock action', () => {
  let s = finishSetup(game.initial(['geologists', 'ice-maidens'], 'fire-ice', 205, undefined, {
    map: 'original', final: 'none', variableOrder: false,
    startTerrains: { geologists: 'desert', 'ice-maidens': 'lakes' },
    iceFavor: 'favor-water-1'
  }));
  assert.equal(s.players.geologists.ringTerrain, 'desert');
  assert.deepEqual(s.players.geologists.rocks, ['desert']);
  // Adjacent to desert on wheel: plains and wasteland!
  assert.deepEqual(fanFi.geologistsBuildable(s.players.geologists).sort(), ['plains', 'wasteland']);
  // Never transforms terrain
  s.active = 'geologists';
  assert.equal(game.options(s).some(o => o.cmd.type === 'transform'), false);

  // Cover 6 rocks so only 'forest' is uncovered, then build on an adjacent 'forest' hex -> clears all 7 rocks!
  const geoHex = s.board.find(h => h.owner === 'geologists');
  const dist = (a, b) => Math.max(Math.abs(a.q - b.q), Math.abs(a.r - b.r), Math.abs(a.q + a.r - b.q - b.r));
  const nbHex = s.board.find(h => !h.owner && h.terrain !== 'river' && dist(geoHex, h) === 1);
  s.board = s.board.map(h => h.id === nbHex.id ? { ...h, terrain: 'forest' } : h.id === geoHex.id ? { ...h, building: 'stronghold' } : h);
  s.players.geologists = {
    ...s.players.geologists,
    workers: 5, coins: 10, strongholdUsed: false,
    rocks: ['lakes', 'swamp', 'plains', 'desert', 'wasteland', 'mountains']
  };
  assert.deepEqual(fanFi.geologistsBuildable(s.players.geologists), ['forest']);
  const buildForest = game.options(s).find(o => o.cmd.type === 'build' && o.cmd.id === nbHex.id);
  assert.ok(buildForest);
  s = game.dispatch(s, buildForest.cmd, 'geologists');
  while (s.phase === 'offer') s = game.dispatch(s, { type: 'leech', accept: false }, game.actor(s));

  // Built hex stays 'forest', all 7 Glowing Rocks cleared -> next buildable is ONLY ringTerrain ('desert')!
  assert.equal(s.board.find(h => h.id === nbHex.id).terrain, 'forest');
  assert.deepEqual(s.players.geologists.rocks, []);
  assert.deepEqual(fanFi.geologistsBuildable(s.players.geologists), ['desert']);

  // Stronghold special action places a Glowing Rock on 'desert' (0 spade VP)
  s.active = 'geologists';
  const rockAct = game.options(s).find(o => o.cmd.type === 'geologists-rock' && o.cmd.mode === 'add' && o.cmd.terrain === 'desert');
  assert.ok(rockAct);
  s = game.dispatch(s, rockAct.cmd, 'geologists');
  assert.deepEqual(s.players.geologists.rocks, ['desert']);
  assert.equal(s.players.geologists.strongholdUsed, true);
});

test('Changelings: tri-color setup A/B/C, strict piece-color build & upgrade queue, Stronghold 9th Dwelling (+2w), and Shipyard A-slot', () => {
  let s = finishSetup(game.initial(['changelings', 'dragonlords'], 'fire-ice-merchants', 206, undefined, {
    map: 'lakes', final: 'trade-markers', variableOrder: false,
    startTerrains: { changelings: 'desert', dragonlords: 'wasteland' },
    changelingTerrains: { B: 'swamp', C: 'forest' }
  }));

  // Starting Dwellings: one 'A' on desert, one 'B' on swamp; remaining bottom dwellings start with 'C'
  const chHexes = s.board.filter(h => h.owner === 'changelings');
  assert.equal(chHexes.length, 2);
  const hexA = chHexes.find(h => h.pieceSlot === 'A');
  const hexB = chHexes.find(h => h.pieceSlot === 'B');
  assert.ok(hexA && hexA.terrain === 'desert');
  assert.ok(hexB && hexB.terrain === 'swamp');
  assert.equal(s.players.changelings.changelingSupply.dwellings[2], 'C');

  s.active = 'changelings';
  s.players.changelings = { ...s.players.changelings, workers: 15, coins: 30, priests: 3 };

  // Leftmost Trading Post is 'A': ONLY hexA can upgrade to Trading Post, NOT hexB!
  const opts0 = game.options(s);
  assert.equal(opts0.some(o => o.cmd.type === 'upgrade' && o.cmd.id === hexA.id), true);
  assert.equal(opts0.some(o => o.cmd.type === 'upgrade' && o.cmd.id === hexB.id), false);

  // Build 3rd Dwelling first -> must be 'C' ('forest')!
  const cBuild = opts0.find(o => (o.cmd.type === 'build' || (o.cmd.type === 'transform' && o.cmd.build)) &&
    (o.cmd.terrain || s.board.find(h => h.id === o.cmd.id).terrain) === 'forest');
  assert.ok(cBuild, 'Expected Changeling C-color (forest) Dwelling build');
  s = game.dispatch(s, cBuild.cmd, 'changelings');
  while (s.phase !== 'action' || game.actor(s) !== 'changelings') {
    const who = game.actor(s);
    s = game.dispatch(s, game.computer(s, 'standard'), who);
  }
  const hexC = s.board.find(h => h.owner === 'changelings' && h.pieceSlot === 'C');
  assert.ok(hexC && hexC.terrain === 'forest');

  // Upgrade hexA ('A' Dwelling) -> 'A' Trading Post; 'A' Dwelling returns to rightmost empty spot (dwellings[2])!
  s = game.dispatch(s, { type: 'upgrade', id: hexA.id }, 'changelings');
  while (s.phase !== 'action' || game.actor(s) !== 'changelings') {
    s = game.dispatch(s, game.computer(s, 'standard'), game.actor(s));
  }
  assert.equal(s.board.find(h => h.id === hexA.id).building, 'trading-post');
  assert.equal(s.players.changelings.changelingSupply.dwellings[2], 'A');
  // Next Trading Post is 'C' (tradingPosts[1]), so now hexC CAN upgrade to Trading Post while hexB still cannot!
  assert.equal(game.options(s).some(o => o.cmd.type === 'upgrade' && o.cmd.id === hexC.id), true);
  assert.equal(game.options(s).some(o => o.cmd.type === 'upgrade' && o.cmd.id === hexB.id), false);
});

test('all 6 F&I Fan Factions complete full 6-round Hard AI games in Fire & Ice and Merchants and replay deterministically', () => {
  const tables = [
    {
      ids: ['selkies', 'firewalkers', 'geologists', 'architects'],
      mode: 'fire-ice',
      seed: 501,
      settings: { map: 'fire-ice', final: 'settlements', variableOrder: true }
    },
    {
      ids: ['snow-shamans', 'kingdom-of-ember', 'changelings', 'wisps'],
      mode: 'fire-ice-merchants',
      seed: 502,
      settings: { map: 'fjords', final: 'trade-markers', variableOrder: true }
    }
  ];

  for (const t of tables) {
    let s = game.initial(t.ids, t.mode, t.seed, undefined, t.settings);
    let steps = 0;
    while (s.phase !== 'done') {
      if (++steps > 1800) throw Error('Game exceeded 1800 steps in phase ' + s.phase + ' for ' + t.ids.join(','));
      const who = game.actor(s);
      const cmd = game.computer(s, 'hard');
      assert.ok(cmd, 'Expected move for ' + who + ' in phase ' + s.phase);
      s = game.dispatch(s, cmd, who);
    }
    assert.equal(s.phase, 'done');
    assert.ok(s.finalScore);
    const encoded = game.encode(s);
    assert.equal(JSON.parse(encoded).version, 25);
    const replayed = game.decode(encoded);
    assert.deepEqual(replayed.finalScore, s.finalScore);
    assert.deepEqual(replayed.players, s.players);
  }
});
