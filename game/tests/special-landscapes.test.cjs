'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const g = require('../slices/frontier-v2/model.js');
const land = require('../slices/frontier-v2/special-landscapes.js');
const finalRules = require('../slices/frontier-v2/classic-final.js');
const bonusRules = require('../slices/frontier-v2/classic-bonus.js');

function startPlay(ids, scenario = 'classic-base-draw', seed = 7, edition = 'v3', settings = { landscapes: true }) {
  let s = g.initial(ids, scenario, seed, edition, settings);
  while (s.setup) {
    const opts = g.options(s);
    s = g.dispatch(s, opts[0].cmd);
  }
  return s;
}

function setCell(s, cellId, patch) {
  return { ...s, board: s.board.map(h => (h.id === cellId ? { ...h, ...patch } : h)) };
}

function neighborsOf(s, cellId) {
  const target = s.board.find(h => h.id === cellId);
  const dirs = [[1, 0], [0, 1], [-1, 1], [-1, 0], [0, -1], [1, -1]];
  return dirs
    .map(([dq, dr]) => s.board.find(h => h.q === target.q + dq && h.r === target.r + dr))
    .filter(Boolean);
}

test('catalog covers all 20 factions and save format preserves v19-v22 when off while emitting v25 when enabled', () => {
  assert.equal(land.ids.length, 20);
  const sOffBase = g.initial(['auren', 'mermaids'], 'classic-base-draw', 3, 'v3');
  assert.equal(JSON.parse(g.encode(sOffBase)).version, 19);
  const sOffFi = g.initial(['yetis', 'witches'], 'fire-ice', 3, undefined);
  assert.equal(JSON.parse(g.encode(sOffFi)).version, 20);
  const sOffMerchants = g.initial(['yetis', 'witches'], 'fire-ice-merchants', 3, undefined);
  assert.equal(JSON.parse(g.encode(sOffMerchants)).version, 21);

  const sOn = g.initial(['auren', 'mermaids'], 'classic-base-draw', 3, 'v3', { landscapes: true });
  const raw = JSON.parse(g.encode(sOn));
  assert.equal(raw.version, 25);
  assert.equal(raw.settings.landscapes, true);
  assert.deepEqual(g.decode(g.encode(sOn)), sOn);
});

test('general rules: power 1 leech, un-upgradeable, once per faction, no cult-spade placement, and MX-04 double-spade guard', () => {
  let s = startPlay(['auren', 'mermaids']);
  s.active = 'auren';
  const own = s.board.find(h => h.owner === 'auren');
  const adj = neighborsOf(s, own.id).find(h => !h.owner && h.terrain !== 'river' && h.terrain !== 'forest');
  assert.ok(adj);
  const adjN2 = neighborsOf(s, adj.id).find(h => h.id !== own.id && !h.owner && h.terrain !== 'river');
  s = setCell(s, adjN2.id, { owner: 'mermaids', building: 'dwelling', terrain: 'lakes' });
  s.players.auren = { ...s.players.auren, workers: 10, coins: 15, bowls: [0, 0, 12] };
  s.players.mermaids = { ...s.players.mermaids, bowls: [6, 6, 0] };

  const placeOpt = g.options(s).find(o => o.cmd.type === 'transform' && o.cmd.id === adj.id && o.cmd.landscape === true);
  assert.ok(placeOpt, 'auren should have transform+landscape option');
  s = g.dispatch(s, placeOpt.cmd);
  assert.equal(s.board.find(h => h.id === adj.id).building, 'landscape');
  assert.equal(s.phase, 'offer');
  assert.equal(s.offer.to, 'mermaids');
  s = g.dispatch(s, { type: 'leech', accept: true });

  // Cannot upgrade landscape or place a second one
  s.active = 'auren';
  s.phase = 'action';
  assert.ok(!g.options(s).some(o => o.cmd.id === adj.id && o.cmd.type === 'upgrade'));
  assert.ok(!g.options(s).some(o => o.cmd.landscape));

  // No landscape placement in cult-spade
  let sc = startPlay(['auren', 'mermaids']);
  sc = { ...sc, phase: 'cult-spade', active: 'auren', firstPass: 'auren', cleanup: { queue: [['auren', 3]], remaining: 3, used: [] } };
  assert.ok(!g.options(sc).some(o => o.cmd.landscape));

  // MX-04: power-double-spade cannot use 2nd spade on a hex reachable ONLY via the newly placed Special Landscape
  let sd = startPlay(['auren', 'mermaids']);
  sd.active = 'auren';
  sd.board = sd.board.map(h => ({ ...h, owner: null, building: null }));
  // Linear chain: A1 (auren dwelling) - A2 (lakes, 1 spade to forest) - A3 (lakes, 1 spade to forest, not adjacent to A1)
  sd = setCell(sd, 'A1', { owner: 'auren', building: 'dwelling', terrain: 'forest' });
  sd = setCell(sd, 'A2', { terrain: 'lakes' });
  sd = setCell(sd, 'A3', { terrain: 'lakes' });
  sd.players.auren = { ...sd.players.auren, shipping: 0, bowls: [0, 0, 12], workers: 10, coins: 10 };
  const plans = g.plans(sd, 'double-spade');
  assert.ok(plans.some(p => p.cmd.cell === 'A2' && p.cmd.landscape && !p.cmd.second), 'can place landscape alone on A2');
  assert.ok(!plans.some(p => p.cmd.cell === 'A2' && p.cmd.landscape && p.cmd.second === 'A3'), 'MX-04 blocks 2nd spade on A3 reachable only via new landscape on A2');
});

test('auren Tree of Serenity awards +4 VP on advancing to space 10 of a Cult track', () => {
  let s = startPlay(['auren', 'mermaids']);
  const empty = s.board.find(h => !h.owner && h.terrain === 'forest');
  s = setCell(s, empty.id, { owner: 'auren', building: 'landscape', terrain: 'forest' });
  s.active = 'auren';
  s.players.auren = { ...s.players.auren, keys: 1, priests: 2, cult: { fire: 8, water: 0, earth: 0, air: 0 } };
  const vpBefore = s.players.auren.vp;
  const priestOpt = g.cultOptions(s).find(o => o.cmd.id === 'fire' && o.to === 10);
  assert.ok(priestOpt);
  s = g.dispatch(s, priestOpt.cmd);
  assert.equal(s.players.auren.cult.fire, 10);
  assert.equal(s.players.auren.vp, vpBefore + 4);
});

test('witches Raven\'s Blunder requires 2 Temples and lets new Towns choose +5 VP or +3 Cult', () => {
  let s = startPlay(['witches', 'mermaids']);
  s.active = 'witches';
  s.players.witches = { ...s.players.witches, workers: 10, coins: 20 };
  const own = s.board.find(h => h.owner === 'witches');
  const adj = neighborsOf(s, own.id).find(h => !h.owner && h.terrain !== 'river' && h.terrain !== 'forest');
  assert.ok(!g.options(s).some(o => o.cmd.landscape), 'blocked before 2 temples');

  // Set up connected structures around interior hex C4 so placing Raven's Blunder completes a 7-power 4-structure town
  s.board = s.board.map(h => (h.owner === 'witches' ? { ...h, owner: null, building: null } : h));
  const hub = s.board.find(h => h.id === 'C4');
  const ring = neighborsOf(s, hub.id).filter(h => h.terrain !== 'river' && !h.owner);
  s = setCell(s, hub.id, { owner: 'witches', building: 'trading-post', terrain: 'forest' });
  s = setCell(s, ring[0].id, { owner: 'witches', building: 'temple', terrain: 'forest' });
  s = setCell(s, ring[1].id, { owner: 'witches', building: 'temple', terrain: 'forest' });
  const target = ring[2];
  s = setCell(s, target.id, { terrain: 'lakes' });

  const place = g.options(s).find(o => o.cmd.type === 'transform' && o.cmd.id === target.id && o.cmd.landscape);
  assert.ok(place, 'allowed with 2 temples');
  const vpStart = s.players.witches.vp;
  const waterStart = s.players.witches.cult.water;
  s = g.dispatch(s, place.cmd);
  while (s.phase === 'offer') s = g.dispatch(s, { type: 'leech', accept: false });
  assert.equal(s.phase, 'town');
  s = g.dispatch(s, { type: 'town', id: 'town-coins' });
  assert.equal(s.phase, 'landscape-choice');
  const cultChoice = g.options(s).find(o => o.cmd.reward === 'cult' && o.cmd.element === 'water');
  assert.ok(cultChoice);
  s = g.dispatch(s, cultChoice.cmd);
  assert.equal(s.players.witches.cult.water, waterStart + 3);
  assert.ok(s.players.witches.vp >= vpStart + 5);
});

test('alchemists Gloomy Workshop and giants Cave of Wisdom grant immediate track upgrades on placement', () => {
  // Alchemists: requires Stronghold; upgrades shipping + digRate without Priests
  let s = startPlay(['alchemists', 'witches']);
  s.active = 'alchemists';
  const own = s.board.find(h => h.owner === 'alchemists');
  s = setCell(s, own.id, { owner: 'alchemists', building: 'stronghold', terrain: 'swamp' });
  const adj = neighborsOf(s, own.id).find(h => !h.owner && h.terrain !== 'river' && h.terrain !== 'swamp');
  s = setCell(s, adj.id, { terrain: 'lakes' }); // 1 spade away
  s.players.alchemists = { ...s.players.alchemists, workers: 15, coins: 30, priests: 0 };
  const place = g.options(s).find(o => o.cmd.type === 'transform' && o.cmd.id === adj.id && o.cmd.landscape);
  assert.ok(place);
  s = g.dispatch(s, place.cmd);
  while (s.phase === 'offer') s = g.dispatch(s, { type: 'leech', accept: false });
  assert.equal(s.phase, 'landscape-choice');
  const both = g.options(s).find(o => o.cmd.ship && o.cmd.dig);
  assert.ok(both);
  const vpBefore = s.players.alchemists.vp;
  const rateBefore = s.players.alchemists.digRate;
  s = g.dispatch(s, both.cmd);
  assert.equal(s.players.alchemists.shipping, 1);
  assert.equal(s.players.alchemists.digRate, rateBefore - 1);
  assert.equal(s.players.alchemists.priests, 0);
  assert.equal(s.players.alchemists.vp, vpBefore + 2 + 6);

  // Giants: requires Temple; free digRate upgrade +6 VP
  let sg = startPlay(['giants', 'witches']);
  sg.active = 'giants';
  const gOwn = sg.board.find(h => h.owner === 'giants');
  sg = setCell(sg, gOwn.id, { owner: 'giants', building: 'temple', terrain: 'wasteland' });
  const gAdj = neighborsOf(sg, gOwn.id).find(h => !h.owner && h.terrain !== 'river' && h.terrain !== 'wasteland');
  sg.players.giants = { ...sg.players.giants, workers: 10, coins: 10, priests: 0 };
  const gPlace = g.options(sg).find(o => o.cmd.type === 'transform' && o.cmd.id === gAdj.id && o.cmd.landscape);
  assert.ok(gPlace);
  sg = g.dispatch(sg, gPlace.cmd);
  while (sg.phase === 'offer') sg = g.dispatch(sg, { type: 'leech', accept: false });
  assert.equal(sg.phase, 'landscape-choice');
  const gVp = sg.players.giants.vp;
  const gRate = sg.players.giants.digRate;
  sg = g.dispatch(sg, { type: 'landscape-giants', take: true });
  assert.equal(sg.players.giants.digRate, gRate - 1);
  assert.equal(sg.players.giants.vp, gVp + 6);
});

test('darklings Camp counts as a Dwelling for round, Earth-1 favor, and bonus-dwelling VP without allowing upgrade', () => {
  let s = startPlay(['darklings', 'witches']);
  s.active = 'darklings';
  s.roundTiles = ['round-dwelling-water', ...s.roundTiles.slice(1)];
  s.bonus = { ...s.bonus, held: { ...s.bonus.held, darklings: 'bonus-dwelling' } };
  const own = s.board.find(h => h.owner === 'darklings');
  s = setCell(s, own.id, { owner: 'darklings', building: 'stronghold', terrain: 'swamp' });
  const adj = neighborsOf(s, own.id).find(h => !h.owner && h.terrain !== 'river' && h.terrain !== 'swamp');
  s = setCell(s, adj.id, { terrain: 'lakes' }); // 1 spade
  s.players.darklings = { ...s.players.darklings, favors: ['favor-earth-1'], priests: 5, workers: 5, coins: 10 };
  const vpBefore = s.players.darklings.vp;
  const place = g.options(s).find(o => o.cmd.type === 'transform' && o.cmd.id === adj.id && o.cmd.landscape);
  assert.ok(place);
  s = g.dispatch(s, place.cmd);
  while (s.phase === 'offer') s = g.dispatch(s, { type: 'leech', accept: false });
  // +2 round dwelling VP + 2 favor-earth-1 VP + 2/spade darklings innate = +6 VP
  assert.equal(s.players.darklings.vp, vpBefore + 6);
  const dwellingsPlusCamp = s.board.filter(h => h.owner === 'darklings' && (h.building === 'dwelling' || h.building === 'landscape')).length;
  s.active = 'darklings';
  s.phase = 'action';
  const vpBeforePass = s.players.darklings.vp;
  const passMove = g.options(s).find(o => o.cmd.type === 'pass');
  s = g.dispatch(s, passMove.cmd);
  assert.equal(s.players.darklings.vp, vpBeforePass + dwellingsPlusCamp);
});

test('halflings Driller discounts adjacent transformations by 1 Spade (min 1) and cultists Cult Palace breaks Cult ties', () => {
  let s = startPlay(['halflings', 'mermaids']);
  s.active = 'halflings';
  const own = s.board.find(h => h.owner === 'halflings');
  s = setCell(s, own.id, { owner: 'halflings', building: 'landscape', terrain: 'plains' });
  const adj = neighborsOf(s, own.id).find(h => !h.owner && h.terrain !== 'river');
  // Make adj 'mountains' (3 steps from plains -> discounted to 2 spades!)
  s = setCell(s, adj.id, { terrain: 'mountains' });
  s.players.halflings = { ...s.players.halflings, workers: 10, coins: 10 };
  const opt = g.options(s).find(o => o.cmd.type === 'transform' && o.cmd.id === adj.id && !o.cmd.build && o.cmd.terrain === 'plains');
  assert.ok(opt);
  assert.match(opt.detail, /2 铲/);

  // Cultists Cult Palace breaks tie on final cult scoring
  let sc = startPlay(['cultists', 'mermaids']);
  const cultCell = sc.board.find(h => !h.owner && h.terrain !== 'river');
  sc = setCell(sc, cultCell.id, { owner: 'cultists', building: 'landscape', terrain: 'plains' });
  sc.players.mermaids = { ...sc.players.mermaids, cult: { fire: 5, water: 0, earth: 0, air: 0 } };
  sc.players.cultists = { ...sc.players.cultists, cult: { fire: 5, water: 0, earth: 0, air: 0 } };
  const scored = finalRules.score(sc, g.shippingReach).seats;
  assert.equal(scored.cultists.cults.fire, 8, 'Cultists win sole 1st place (8 VP) instead of splitting tie');
  assert.equal(scored.mermaids.cults.fire, 4, 'Mermaids take 2nd place (4 VP)');
  assert.equal(scored.cultists.cults.water, 0, 'Space 0 still scores 0 VP');
});

test('engineers Bridge Tower builds Land Bridges along corner edges and scores Stronghold bridge pass VP', () => {
  let s = startPlay(['engineers', 'witches']);
  s.active = 'engineers';
  s.board = s.board.map(h => (h.owner === 'engineers' ? { ...h, owner: null, building: null } : h));
  // Interior hex C4 has all 6 neighbors on-board
  s = setCell(s, 'C4', { owner: 'engineers', building: 'landscape', terrain: 'mountains' });
  const sites = land.landBridgeSites(s);
  assert.ok(sites.length > 0, 'interior Bridge Tower has valid Land Bridge corner targets');
  const site = sites[0];
  const otherEnd = site.a === 'C4' ? site.b : site.a;
  s = setCell(s, otherEnd, { owner: 'engineers', building: 'stronghold', terrain: 'mountains' });
  s.players.engineers = { ...s.players.engineers, workers: 4 };
  const bridgePlan = g.plans(s, 'engineer-bridge').find(p => p.cmd.a === site.a && p.cmd.b === site.b);
  assert.ok(bridgePlan, 'Engineers can build Land Bridge with 2 workers');
  s = g.dispatch(s, bridgePlan.cmd);
  assert.equal(s.bridges.length, 1);
  // Pass with Stronghold scores 3 VP for connecting Bridge Tower and Stronghold via Land Bridge
  s.active = 'engineers';
  const vpBefore = s.players.engineers.vp;
  const passCmd = g.options(s).find(o => o.cmd.type === 'pass').cmd;
  s = g.dispatch(s, passCmd);
  assert.ok(s.players.engineers.vp >= vpBefore + 3);
});

test('dwarves Great Tunnel skips 2 spaces and allows worker-free Tunneling in cult-spade; fakirs Flight School grants +2 coins', () => {
  let s = startPlay(['dwarves', 'fakirs']);
  s.board = s.board.map(h => ({ ...h, owner: null, building: null }));
  s = setCell(s, 'A1', { owner: 'dwarves', building: 'landscape', terrain: 'mountains' });
  const a1 = s.board.find(h => h.id === 'A1');
  const dist3 = s.board.find(h => {
    if (h.terrain === 'river') return false;
    const dq = h.q - a1.q, dr = h.r - a1.r;
    return Math.max(Math.abs(dq), Math.abs(dr), Math.abs(dq + dr)) === 3;
  });
  assert.ok(dist3);
  s = setCell(s, dist3.id, { terrain: 'wasteland' }); // 1 spade from mountains
  s.active = 'dwarves';
  s.players.dwarves = { ...s.players.dwarves, workers: 6, coins: 10 };
  assert.ok(g.options(s).some(o => o.cmd.id === dist3.id), 'Great Tunnel reaches distance 3 in action phase');

  // Cult-spade Tunneling without paying workers
  const sc = { ...s, phase: 'cult-spade', active: 'dwarves', firstPass: 'dwarves', players: { ...s.players, dwarves: { ...s.players.dwarves, workers: 0 } }, cleanup: { queue: [['dwarves', 1]], remaining: 1, used: [] } };
  const cultTunnel = g.options(sc).find(o => o.cmd.type === 'cult-spade' && o.cmd.id === dist3.id && o.cmd.terrain === 'mountains');
  assert.ok(cultTunnel, 'Great Tunnel allows cult-spade tunneling at distance 3 with 0 workers');
  const afterCult = g.dispatch(sc, cultTunnel.cmd);
  assert.equal(afterCult.board.find(h => h.id === dist3.id).terrain, 'mountains');

  // Fakirs Flight School +2 coins on Carpet Flight
  let sf = startPlay(['fakirs', 'witches']);
  sf.board = sf.board.map(h => ({ ...h, owner: null, building: null }));
  sf = setCell(sf, 'A1', { owner: 'fakirs', building: 'landscape', terrain: 'desert' });
  const b1 = sf.board.find(h => h.id === 'A1');
  const dist2 = sf.board.find(h => {
    if (h.terrain === 'river') return false;
    const dq = h.q - b1.q, dr = h.r - b1.r;
    return Math.max(Math.abs(dq), Math.abs(dr), Math.abs(dq + dr)) === 2;
  });
  sf = setCell(sf, dist2.id, { terrain: 'desert' });
  sf.active = 'fakirs';
  sf.players.fakirs = { ...sf.players.fakirs, priests: 2, workers: 3, coins: 5 };
  const coinsBefore = sf.players.fakirs.coins;
  const flyBuild = g.options(sf).find(o => o.cmd.type === 'build' && o.cmd.id === dist2.id);
  assert.ok(flyBuild);
  sf = g.dispatch(sf, flyBuild.cmd);
  assert.equal(sf.players.fakirs.coins, coinsBefore);
});

test('mermaids Coral Reef, lakes Breeding Ground, wasteland Chaos Portal, and desert Trading Camp work per official rules', () => {
  // Mermaids Coral Reef: 1 spade on adjacent river
  let sm = startPlay(['mermaids', 'witches']);
  sm.active = 'mermaids';
  const mOwn = sm.board.find(h => h.owner === 'mermaids' && neighborsOf(sm, h.id).some(x => x.terrain === 'river'));
  assert.ok(mOwn);
  const riverHex = neighborsOf(sm, mOwn.id).find(x => x.terrain === 'river' && !x.owner);
  sm.players.mermaids = { ...sm.players.mermaids, workers: 5, coins: 5 };
  const reefOpt = g.options(sm).find(o => o.cmd.type === 'landscape-place' && o.cmd.id === riverHex.id);
  assert.ok(reefOpt);
  sm = g.dispatch(sm, reefOpt.cmd);
  while (sm.phase === 'offer') sm = g.dispatch(sm, { type: 'leech', accept: false });
  assert.equal(sm.board.find(h => h.id === riverHex.id).building, 'landscape');
  assert.equal(sm.board.find(h => h.id === riverHex.id).terrain, 'river');

  // Swarmlings (lakes) Breeding Ground: Town -> City at 14 power
  let sl = startPlay(['lakes', 'witches']);
  sl.board = sl.board.map(h => ({ ...h, owner: null, building: null }));
  const c4 = sl.board.find(h => h.id === 'C4');
  const ring = [c4, ...neighborsOf(sl, 'C4').filter(h => h.terrain !== 'river')];
  const more = ring.flatMap(h => neighborsOf(sl, h.id)).filter(h => h.terrain !== 'river' && !ring.some(x => x.id === h.id));
  const cluster = [...ring, ...more].slice(0, 10);
  sl = setCell(sl, cluster[0].id, { owner: 'lakes', building: 'sanctuary', terrain: 'lakes' });
  sl = setCell(sl, cluster[1].id, { owner: 'lakes', building: 'stronghold', terrain: 'lakes' });
  sl = setCell(sl, cluster[2].id, { owner: 'lakes', building: 'landscape', terrain: 'lakes' });
  sl = setCell(sl, cluster[3].id, { owner: 'lakes', building: 'dwelling', terrain: 'lakes' });
  sl.active = 'lakes';
  sl.players.lakes = { ...sl.players.lakes, workers: 20, coins: 40 };
  const up = g.options(sl).find(o => o.cmd.type === 'upgrade' && o.cmd.id === cluster[3].id);
  assert.ok(up);
  sl = g.dispatch(sl, up.cmd);
  assert.equal(sl.phase, 'town');
  sl = g.dispatch(sl, { type: 'town', id: 'town-coins' });
  assert.equal(sl.towns.filter(t => t.owner === 'lakes').length, 1);

  // Add Temple(2) + Temple(2) + Dwelling(1) -> power 9 + 5 = 14 -> upgrades to City (2nd Town tile)!
  sl = setCell(sl, cluster[4].id, { owner: 'lakes', building: 'temple', terrain: 'lakes' });
  sl = setCell(sl, cluster[5].id, { owner: 'lakes', building: 'temple', terrain: 'lakes' });
  sl = setCell(sl, cluster[6].id, { terrain: 'lakes' });
  sl.active = 'lakes';
  sl.phase = 'action';
  const bCity = g.options(sl).find(o => o.cmd.type === 'build' && o.cmd.id === cluster[6].id);
  sl = g.dispatch(sl, bCity.cmd);
  assert.equal(sl.phase, 'town', '14 power triggers City (2nd Town tile)');
  sl = g.dispatch(sl, { type: 'town', id: 'town-workers' });
  assert.equal(sl.towns.filter(t => t.owner === 'lakes').length, 2);

  // Chaos Magicians (wasteland) Chaos Portal: free placement on any Wasteland when Stronghold is built
  let sw = startPlay(['wasteland', 'witches']);
  sw.active = 'wasteland';
  const wOwn = sw.board.find(h => h.owner === 'wasteland');
  sw = setCell(sw, wOwn.id, { owner: 'wasteland', building: 'trading-post', terrain: 'wasteland' });
  sw.players.wasteland = { ...sw.players.wasteland, workers: 10, coins: 15 };
  const shOpt = g.options(sw).find(o => o.cmd.type === 'stronghold' && o.cmd.id === wOwn.id);
  sw = g.dispatch(sw, shOpt.cmd);
  while (sw.phase === 'offer') sw = g.dispatch(sw, { type: 'leech', accept: false });
  assert.equal(sw.phase, 'landscape-choice');
  const remoteWaste = g.options(sw).find(o => o.cmd.type === 'landscape-chaos');
  assert.ok(remoteWaste);
  sw = g.dispatch(sw, remoteWaste.cmd);
  assert.equal(sw.board.find(h => h.id === remoteWaste.cmd.id).building, 'landscape');

  // Nomads (desert) Trading Camp: opponent builds adjacent -> Nomads can take 1 Coin with 0 VP loss
  let sn = startPlay(['desert', 'witches']);
  const dPost = sn.board.find(h => h.owner === 'desert');
  sn = setCell(sn, dPost.id, { owner: 'desert', building: 'trading-post', terrain: 'desert' });
  const campCell = neighborsOf(sn, dPost.id).find(h => !h.owner && h.terrain !== 'river');
  sn = setCell(sn, campCell.id, { owner: 'desert', building: 'landscape', terrain: 'desert' });
  const oppBuild = neighborsOf(sn, campCell.id).find(h => !h.owner && h.terrain !== 'river' && h.id !== dPost.id);
  sn = setCell(sn, oppBuild.id, { terrain: 'forest' });
  sn.active = 'witches';
  sn.players.witches = { ...sn.players.witches, shipping: 5, workers: 5, coins: 10 };
  sn.players.desert = { ...sn.players.desert, bowls: [0, 0, 12] }; // 0 capacity! Still can take 1 coin!
  const wCell = neighborsOf(sn, oppBuild.id).find(h => h.id !== campCell.id && h.terrain !== 'river');
  sn = setCell(sn, wCell.id, { owner: 'witches', building: 'dwelling', terrain: 'forest' });
  const dCoins = sn.players.desert.coins, dVp = sn.players.desert.vp;
  sn = g.dispatch(sn, g.options(sn).find(o => o.cmd.type === 'build' && o.cmd.id === oppBuild.id).cmd);
  assert.equal(sn.phase, 'offer');
  assert.equal(sn.offer.to, 'desert');
  const coinOpt = g.options(sn).find(o => o.cmd.accept === 'coin');
  assert.ok(coinOpt, 'Nomads can take 1 coin even when power bowls are full');
  sn = g.dispatch(sn, coinOpt.cmd);
  assert.equal(sn.players.desert.coins, dCoins + 1);
  assert.equal(sn.players.desert.vp, dVp);
});

test('Fire & Ice 6 Special Landscapes: ice-maidens, yetis, dragonlords, acolytes, shapeshifters, riverwalkers', () => {
  // Ice Maidens Winterfall: Temple grants 1 immediate Spade
  let si = startPlay(['ice-maidens', 'witches'], 'fire-ice', 5, undefined, { landscapes: true, startTerrains: { 'ice-maidens': 'plains' } });
  si.active = 'ice-maidens';
  const iOwn = si.board.find(h => h.owner === 'ice-maidens');
  const iLand = neighborsOf(si, iOwn.id).find(h => !h.owner && h.terrain !== 'river');
  si = setCell(si, iLand.id, { owner: 'ice-maidens', building: 'landscape', terrain: 'ice' });
  si = setCell(si, iOwn.id, { owner: 'ice-maidens', building: 'trading-post', terrain: 'ice' });
  const iSpadeTarget = neighborsOf(si, iOwn.id).find(h => !h.owner && h.terrain !== 'river' && h.id !== iLand.id);
  si = setCell(si, iSpadeTarget.id, { terrain: 'plains' }); // starting terrain -> 1 spade to ice!
  si.players['ice-maidens'] = { ...si.players['ice-maidens'], workers: 10, coins: 15 };
  si = g.dispatch(si, g.options(si).find(o => o.cmd.type === 'temple' && o.cmd.id === iOwn.id).cmd);
  if (si.phase === 'favor') si = g.dispatch(si, g.options(si)[0].cmd);
  while (si.phase === 'offer') si = g.dispatch(si, { type: 'leech', accept: false });
  assert.equal(si.phase, 'landscape-choice');
  const spadeMove = g.options(si).find(o => o.cmd.type === 'landscape-ice-spade');
  assert.ok(spadeMove, 'Winterfall offers immediate 1-spade transform after building Temple');
  si = g.dispatch(si, spadeMove.cmd);
  assert.equal(si.board.find(h => h.id === spadeMove.cmd.id).terrain, spadeMove.cmd.terrain);

  // Yetis Frozen Peak: +2 Power tokens from supply to Bowl III
  let sy = startPlay(['yetis', 'witches'], 'fire-ice', 5, undefined, { landscapes: true, startTerrains: { yetis: 'plains' } });
  sy.active = 'yetis';
  const yOwn = sy.board.find(h => h.owner === 'yetis');
  const yAdj = neighborsOf(sy, yOwn.id).find(h => !h.owner && h.terrain !== 'river');
  sy = setCell(sy, yAdj.id, { terrain: 'plains' });
  sy.players.yetis = { ...sy.players.yetis, workers: 10, coins: 10 };
  const b3Before = sy.players.yetis.bowls[2];
  const yPlace = g.options(sy).find(o => o.cmd.type === 'transform' && o.cmd.id === yAdj.id && o.cmd.landscape);
  sy = g.dispatch(sy, yPlace.cmd);
  while (sy.phase === 'offer') sy = g.dispatch(sy, { type: 'leech', accept: false });
  assert.equal(sy.phase, 'landscape-choice');
  sy = g.dispatch(sy, { type: 'landscape-yetis', count: 2 });
  assert.equal(sy.players.yetis.bowls[2], b3Before + 2);

  // Dragonlords Lava Pond: requires Sanctuary; adds +1 Bowl III token at start of next round
  let sd = startPlay(['dragonlords', 'witches'], 'fire-ice', 5, undefined, { landscapes: true, startTerrains: { dragonlords: 'plains' } });
  const dCells = sd.board.filter(h => !h.owner && h.terrain !== 'river').slice(0, 2);
  sd = setCell(sd, dCells[0].id, { owner: 'dragonlords', building: 'sanctuary', terrain: 'volcano' });
  sd = setCell(sd, dCells[1].id, { owner: 'dragonlords', building: 'landscape', terrain: 'volcano' });
  const totalTokensR1 = sd.players.dragonlords.bowls.reduce((a, b) => a + b, 0);
  while (sd.round === 1) {
    const pass = g.options(sd).find(o => o.cmd.type === 'pass');
    sd = g.dispatch(sd, pass ? pass.cmd : g.options(sd)[0].cmd);
  }
  const totalTokensR2 = sd.players.dragonlords.bowls.reduce((a, b) => a + b, 0);
  assert.equal(totalTokensR2, totalTokensR1 + 1, 'Lava Pond adds 1 new token to Bowl III at round start');

  // Acolytes Altar of Sacrifice: -3 Cult on wheel terrain (never volcano/ice); downward cult crossing charges power
  let sa = startPlay(['acolytes', 'yetis'], 'fire-ice', 5, undefined, { landscapes: true, startTerrains: { acolytes: 'swamp', yetis: 'plains' } });
  sa.active = 'acolytes';
  const aOwn = sa.board.find(h => h.owner === 'acolytes');
  const aAdj = neighborsOf(sa, aOwn.id).find(h => !h.owner && h.terrain !== 'river');
  const aVol = neighborsOf(sa, aOwn.id).find(h => !h.owner && h.terrain !== 'river' && h.id !== aAdj.id);
  sa = setCell(sa, aAdj.id, { terrain: 'desert' });
  if (aVol) sa = setCell(sa, aVol.id, { terrain: 'volcano' });
  sa.players.acolytes = { ...sa.players.acolytes, cult: { fire: 8, water: 3, earth: 3, air: 3 }, bowls: [6, 6, 0] };
  assert.ok(!g.options(sa).some(o => o.cmd.type === 'landscape-place' && aVol && o.cmd.id === aVol.id), 'cannot transform volcano into Altar');
  const altarOpt = g.options(sa).find(o => o.cmd.type === 'landscape-place' && o.cmd.id === aAdj.id && o.cmd.element === 'fire');
  assert.ok(altarOpt);
  sa = g.dispatch(sa, altarOpt.cmd);
  while (sa.phase === 'offer') sa = g.dispatch(sa, { type: 'leech', accept: false });
  assert.equal(sa.players.acolytes.cult.fire, 5);
  sa.active = 'acolytes';
  sa.phase = 'action';
  const nextTarget = neighborsOf(sa, aAdj.id).find(h => !h.owner && h.terrain !== 'river' && h.terrain !== 'volcano' && h.terrain !== 'ice');
  if (nextTarget) {
    sa = setCell(sa, nextTarget.id, { terrain: 'lakes' });
    const bBefore = [...sa.players.acolytes.bowls];
    const volOpt = g.options(sa).find(o => o.cmd.type === 'fi-volcano' && o.cmd.id === nextTarget.id && o.cmd.element === 'fire');
    assert.ok(volOpt);
    sa = g.dispatch(sa, volOpt.cmd);
    while (sa.phase === 'offer') sa = g.dispatch(sa, { type: 'leech', accept: false });
    assert.ok(sa.players.acolytes.bowls[2] > bBefore[2] || sa.players.acolytes.bowls[1] > bBefore[1]);
  }

  // Shapeshifters Spectral Polestar: free home terrain shift
  let ss = startPlay(['shapeshifters', 'witches'], 'fire-ice', 5, undefined, { landscapes: true, startTerrains: { shapeshifters: 'plains' } });
  ss.active = 'shapeshifters';
  const sOwn = ss.board.find(h => h.owner === 'shapeshifters');
  const sAdj = neighborsOf(ss, sOwn.id).find(h => !h.owner && h.terrain !== 'river' && h.terrain !== 'plains');
  ss = setCell(ss, sAdj.id, { terrain: 'swamp' });
  ss.players.shapeshifters = { ...ss.players.shapeshifters, workers: 10, coins: 10 };
  const sPlace = g.options(ss).find(o => o.cmd.type === 'transform' && o.cmd.id === sAdj.id && o.cmd.landscape);
  ss = g.dispatch(ss, sPlace.cmd);
  while (ss.phase === 'offer') ss = g.dispatch(ss, { type: 'leech', accept: false });
  assert.equal(ss.phase, 'landscape-choice');
  const shiftToLakes = g.options(ss).find(o => o.cmd.terrain === 'lakes');
  assert.ok(shiftToLakes);
  assert.ok(!g.options(ss).some(o => o.cmd.terrain === 'forest'), 'cannot shift to opponent Witches home terrain');
  ss = g.dispatch(ss, shiftToLakes.cmd);
  assert.equal(ss.players.shapeshifters.currentTerrain, 'lakes');

  // Riverwalkers Floating Palace: 1 Priest on adjacent river
  let sr = startPlay(['riverwalkers', 'witches'], 'fire-ice', 5, undefined, { landscapes: true, startTerrains: { riverwalkers: 'plains' } });
  sr.active = 'riverwalkers';
  const rOwn = sr.board.find(h => h.owner === 'riverwalkers');
  const rRiver = neighborsOf(sr, rOwn.id).find(h => h.terrain === 'river' && !h.owner);
  assert.ok(rRiver);
  sr.players.riverwalkers = { ...sr.players.riverwalkers, priests: 2 };
  const rPlace = g.options(sr).find(o => o.cmd.type === 'landscape-place' && o.cmd.id === rRiver.id);
  assert.ok(rPlace);
  sr = g.dispatch(sr, rPlace.cmd);
  while (sr.phase === 'offer') sr = g.dispatch(sr, { type: 'leech', accept: false });
  assert.equal(sr.board.find(h => h.id === rRiver.id).building, 'landscape');
  assert.equal(sr.players.riverwalkers.priests, 1);
});

test('full 6-round Hard AI games complete cleanly with landscapes enabled in both Base and Fire & Ice + Merchants', () => {
  let sb = g.initial(['auren', 'mermaids', 'engineers', 'desert'], 'classic-base-draw', 19, 'v3', { landscapes: true });
  while (sb.phase !== 'done' && sb.actions.length < 700) {
    sb = g.dispatch(sb, g.computer(sb, 'hard'));
  }
  assert.equal(sb.phase, 'done');
  assert.ok(sb.board.some(h => h.building === 'landscape'), 'Hard AI placed at least one Special Landscape in base game');
  assert.deepEqual(g.decode(g.encode(sb)), sb);

  let sm = g.initial(['riverwalkers', 'yetis', 'darklings', 'desert'], 'fire-ice-merchants', 23, undefined, { landscapes: true });
  while (sm.phase !== 'done' && sm.actions.length < 900) {
    sm = g.dispatch(sm, g.computer(sm, 'hard'));
  }
  assert.equal(sm.phase, 'done');
  assert.deepEqual(g.decode(g.encode(sm)), sm);
});
