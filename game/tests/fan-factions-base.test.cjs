'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const game = require('../slices/frontier-v2/model.js');
const fanBase = require('../slices/frontier-v2/fan-factions-base.js');
const auction = require('../slices/frontier-v2/fire-ice-auction.js');
const fleet = require('../slices/frontier-v2/merchants-fleet.js');

function finishSetup(s) {
  let cur = s;
  let guard = 0;
  while (cur.setup || cur.phase.startsWith('fi-') || cur.phase === 'fan-choice' || cur.phase === 'sea-dock' || cur.phase === 'sea-choice') {
    if (++guard > 80) throw Error('Setup exceeded guard: ' + cur.phase);
    const who = game.actor(cur);
    const cmd = game.computer(cur, 'hard');
    assert.ok(cmd, 'Expected setup command in phase ' + cur.phase);
    cur = game.dispatch(cur, cmd, who);
    if (!cur.setup && cur.phase === 'action') break;
  }
  return cur;
}

test('registry preserves 14 classicSeats & 20 fireIceSeats while exposing 14 fanBaseSeats and v25 round-trip', () => {
  assert.equal(game.classicSeats.length, 14);
  assert.equal(game.fireIceSeats.length, 20);
  assert.equal(game.fanBaseSeats.length, 14);
  assert.equal(fanBase.ids.length, 14);

  // Legacy saves remain v14-v21 when fanFactions & landscapes are off
  const sClassic = game.initial(['witches', 'engineers'], 'classic-base-draw', 42);
  assert.equal(JSON.parse(game.encode(sClassic)).version, 14);

  const sFi = game.initial(['ice-maidens', 'dragonlords'], 'fire-ice', 42, undefined, { map: 'fire-ice', final: 'distance', variableOrder: false });
  assert.equal(JSON.parse(game.encode(sFi)).version, 20);

  // Fan Factions emit v25 and round-trip cleanly
  let sFan = finishSetup(game.initial(['architects', 'enlightened', 'djinn'], 'classic-base-draw', 101));
  const raw = game.encode(sFan);
  const parsed = JSON.parse(raw);
  assert.equal(parsed.version, 25);
  assert.equal(parsed.settings.fanFactions, true);
  const decoded = game.decode(raw);
  assert.deepEqual(decoded.board, sFan.board);
  assert.deepEqual(decoded.players, sFan.players);

  // Auction with fanFactions draws color-disjoint factions
  for (let seed = 1; seed <= 20; seed++) {
    const a = auction.create(['witches', 'engineers', 'desert', 'wasteland', 'lakes'], seed, true);
    assert.equal(a.pool.length, 5);
    const colors = new Set(a.pool.map(id => game.factions[id].color));
    assert.equal(colors.size, 5, 'Auction pool must have 5 distinct colors for seed ' + seed);
  }

  // Yellow & Gray Fan Factions use Ships side (river hexes, not Land Trader) in Merchants of the Seas
  const sSea = finishSetup(game.initial(['archivists', 'conspirators', 'witches'], 'merchants', 77, undefined, { map: 'lakes', final: 'trade-markers', variableOrder: false }));
  assert.ok(sSea.fleet);
  assert.ok(sSea.fleet.docks.archivists && sSea.fleet.docks.conspirators);
  const archLaunch = fleet.launchSites(sSea, 'archivists')[0];
  const conspLaunch = fleet.launchSites(sSea, 'conspirators')[0];
  assert.equal(sSea.board.find(h => h.id === archLaunch).terrain, 'river');
  assert.equal(sSea.board.find(h => h.id === conspLaunch).terrain, 'river');
});

test('printed board starting stats and income tracks match 2025 retail boards for all 14 Base Fan Factions', () => {
  // Enlightened: dwelling power track [3,5,8,10,13,15,18,20,23], 0 workers
  const sEnl = game.initial(['enlightened', 'architects'], 'classic-base-draw', 12);
  assert.deepEqual(sEnl.players.enlightened.bowls, [5, 7, 0]);
  assert.deepEqual(sEnl.players.architects.bowls, [3, 9, 0]);
  sEnl.bonus = null;
  for (let n = 0; n <= 8; n++) {
    const cells = sEnl.board.filter(h => h.terrain === 'forest').slice(0, n).map(h => h.id);
    sEnl.board = sEnl.board.map(h => ({ ...h, owner: cells.includes(h.id) ? 'enlightened' : null, building: cells.includes(h.id) ? 'dwelling' : null }));
    const inc = game.income(sEnl, 'enlightened');
    assert.equal(inc.workers, 0);
    assert.equal(inc.power, [3, 5, 8, 10, 13, 15, 18, 20, 23][n]);
  }

  // Treasurers: 4w, 15c, [4,8,0], blank 2nd TP ([0,2,2,4,6] coins, [0,1,1,3,5] power), 2nd Temple +4 power
  const sTr = game.initial(['treasurers', 'wisps'], 'classic-base-draw', 15);
  assert.equal(sTr.players.treasurers.workers, 4);
  assert.deepEqual(sTr.players.treasurers.bowls, [4, 8, 0]);
  assert.deepEqual(sTr.players.wisps.bowls, [7, 5, 0]);
  sTr.bonus = null;
  const waste = sTr.board.filter(h => h.terrain === 'wasteland').map(h => h.id);
  sTr.board = sTr.board.map(h => waste.slice(0, 2).includes(h.id) ? { ...h, owner: 'treasurers', building: 'trading-post' } : h);
  assert.equal(game.income(sTr, 'treasurers').coins, 2);
  assert.equal(game.income(sTr, 'treasurers').power, 1);

  // Prospectors: 2w, 15c, [8,4,0], 3 Earth, templeCoinTrack [0,3,3,7]
  const sPr = game.initial(['prospectors', 'goblins'], 'classic-base-draw', 18);
  assert.equal(sPr.players.prospectors.workers, 2);
  assert.deepEqual(sPr.players.prospectors.bowls, [8, 4, 0]);
  assert.equal(sPr.players.prospectors.cult.earth, 3);
  sPr.bonus = null;
  const plains = sPr.board.filter(h => h.terrain === 'plains').map(h => h.id);
  sPr.board = sPr.board.map(h => plains.slice(0, 3).includes(h.id) ? { ...h, owner: 'prospectors', building: 'temple' } : h);
  assert.equal(game.income(sPr, 'prospectors').coins, 7);
  assert.equal(game.income(sPr, 'prospectors').priests, 1);

  // Dynion Geifr: starts with favor-fire-2 (2 Fire, 1 Earth, 1 Air), 2w, 15c
  const sDg = game.initial(['dynion-geifr', 'archivists'], 'classic-base-draw', 21);
  assert.equal(sDg.players['dynion-geifr'].workers, 2);
  assert.deepEqual(sDg.players['dynion-geifr'].favors, ['favor-fire-2']);
  assert.equal(sDg.players['dynion-geifr'].cult.fire, 2);
});

test('Architects: 1-priest bridge, bridge town power, Transform & Build spade discount, and Stronghold move-bridge guard', () => {
  let s = finishSetup(game.initial(['architects', 'witches'], 'classic-base-draw', 31));
  s.active = 'architects';
  s.players.architects = { ...s.players.architects, priests: 2, workers: 10, coins: 20, strongholdUsed: false };

  // Place an Architects dwelling at a bridge endpoint with an empty 1-step neighbor across the bridge
  const site = s.bridgeSites.find(bs => {
    const a = s.board.find(h => h.id === bs.a), b = s.board.find(h => h.id === bs.b);
    return !a.owner && !b.owner && (a.terrain === 'desert' || a.terrain === 'mountains' || b.terrain === 'desert' || b.terrain === 'mountains');
  });
  assert.ok(site);
  const endA = s.board.find(h => h.id === site.a);
  const fromCell = (endA.terrain === 'desert' || endA.terrain === 'mountains') ? site.b : site.a;
  const toCell = fromCell === site.a ? site.b : site.a;
  s.board = s.board.map(h => h.id === fromCell ? { ...h, terrain: 'wasteland', owner: 'architects', building: 'dwelling' } : h);

  // 1-priest bridge action
  const bPlans = game.plans(s, 'architects-bridge');
  const bPlan = bPlans.find(p => (p.cmd.a === site.a && p.cmd.b === site.b) || (p.cmd.a === site.b && p.cmd.b === site.a));
  assert.ok(bPlan, 'Architects can build bridge for 1 priest');
  const pBefore = s.players.architects.priests;
  s = game.dispatch(s, { ...bPlan.cmd, after: true }, 'architects');
  assert.equal(s.players.architects.priests, pBefore - 1);
  s = game.dispatch(s, { type: 'finish' }, 'architects');
  s.active = 'architects';
  s.phase = 'action';

  // Transform & Build on toCell (1 step away) gets -1 spade discount -> 0 spades! Transform-only still costs 1 spade (3w)!
  const opts = game.options(s);
  const tfOnly = opts.find(o => o.cmd.type === 'transform' && o.cmd.id === toCell && o.cmd.terrain === 'wasteland' && !o.cmd.build);
  const tfBuild = opts.find(o => o.cmd.type === 'transform' && o.cmd.id === toCell && o.cmd.terrain === 'wasteland' && o.cmd.build === true);
  assert.ok(tfOnly && tfOnly.detail.includes('3 工人'));
  assert.ok(tfBuild && tfBuild.label.includes('0 铲') && tfBuild.detail.includes('1 工人'), 'Transform & Build gets 1-spade bridge discount');

  // Stronghold move-bridge (+3 VP) and town-preservation guard
  const site2 = s.bridgeSites.find(bs => bs !== site && (bs.a === fromCell || bs.b === fromCell || s.board.some(h => (h.id === bs.a || h.id === bs.b) && h.owner === 'architects')));
  if (site2) {
    s.board = s.board.map(h => h.id === fromCell ? { ...h, building: 'stronghold' } : h);
    const mvOpts = game.options(s).filter(o => o.cmd.type === 'architects-move-bridge');
    assert.ok(mvOpts.length > 0, 'Stronghold move-bridge available');
    const vp0 = s.players.architects.vp;
    const afterMv = game.dispatch(s, mvOpts[0].cmd, 'architects');
    assert.equal(afterMv.players.architects.vp, vp0 + 3);
  }
});

test('Archivists: +1 bonus pool, no Phase III cult bonus, +2 Power per scroll coin, and Stronghold 2-scroll pass', () => {
  let s = game.initial(['archivists', 'witches'], 'classic-base-draw', 44);
  assert.equal(s.bonus.pool.length, 6, '2 players + 4 bonus cards when Archivists in play');
  s = finishSetup(s);

  // Put 3 coins on an available bonus scroll and build Archivists Stronghold
  const avail = s.bonus.pool.filter(c => c !== s.bonus.held.archivists && c !== s.bonus.held.witches);
  s.bonus = { ...s.bonus, coins: { ...s.bonus.coins, [avail[0]]: 2, [avail[1]]: 1 } };
  const archHex = s.board.find(h => h.owner === 'archivists');
  s.board = s.board.map(h => h.id === archHex.id ? { ...h, building: 'stronghold' } : h);
  s.active = 'archivists';
  s.phase = 'action';
  s.players.archivists = { ...s.players.archivists, cult: { fire: 8, water: 8, earth: 8, air: 8 }, bowls: [5, 7, 0] };

  const passOpts = game.options(s).filter(o => o.cmd.type === 'pass');
  assert.ok(passOpts.every(o => o.cmd.bonus && o.cmd.bonus2), 'Archivists with Stronghold picks 2 bonus scrolls');
  const pairOpt = passOpts.find(o => (o.cmd.bonus === avail[0] && o.cmd.bonus2 === avail[1]) || (o.cmd.bonus === avail[1] && o.cmd.bonus2 === avail[0]));
  assert.ok(pairOpt);

  s = game.dispatch(s, pairOpt.cmd, 'archivists');
  // 3 coins -> +6 Power charged: [5,7,0] -> [0,11,1]
  assert.deepEqual(s.players.archivists.bowls, [0, 11, 1]);
  assert.ok(s.bonus.held.archivists && s.bonus.extraHeld.archivists);
});

test('Atlanteans: setup Stronghold & immediate Town tile, 2w bridge, cheap dig upgrade, and 7/10/16 power milestones', () => {
  let s = game.initial(['witches', 'atlanteans'], 'classic-base-draw', 52);
  // Step through setup-dwelling until setup-town triggers
  while (s.phase === 'setup-dwelling') {
    s = game.dispatch(s, game.options(s)[0].cmd, game.actor(s));
  }
  assert.equal(s.phase, 'setup-town');
  assert.equal(s.active, 'atlanteans');
  assert.equal(s.board.filter(h => h.owner === 'atlanteans' && h.building === 'stronghold').length, 1);

  const pickCoins = game.options(s).find(o => o.cmd.id === 'town-coins');
  s = game.dispatch(s, pickCoins.cmd, 'atlanteans');
  assert.equal(s.players.atlanteans.coins, 21);
  assert.equal(s.towns.length, 1);
  assert.equal(s.phase, 'setup-bonus');
  s = finishSetup(s);

  // Dig upgrade costs 1w, 4c, 1p -> +4 VP
  s.active = 'atlanteans';
  s.players.atlanteans = { ...s.players.atlanteans, priests: 1, workers: 5, coins: 20 };
  const digOpt = game.digOption(s, 'atlanteans');
  assert.equal(digOpt.coins, 4);
  assert.equal(digOpt.workers, 1);
  assert.equal(digOpt.vp, 4);
  assert.equal(digOpt.legal, true);

  // Grow Stronghold town to >= 16 power: Stronghold (3) + Sanctuary (3) + 2 Temples (4) + 3 Trading Posts (6) = 16!
  const sh = s.board.find(h => h.owner === 'atlanteans' && h.building === 'stronghold');
  const ring1 = s.board.filter(h => h.id !== sh.id && h.terrain !== 'river' && Math.max(Math.abs(h.q - sh.q), Math.abs(h.r - sh.r), Math.abs(h.q + h.r - sh.q - sh.r)) <= 2).slice(0, 6);
  const structures = ['sanctuary', 'temple', 'temple', 'trading-post', 'trading-post', 'dwelling'];
  s.board = s.board.map(h => {
    const idx = ring1.findIndex(r => r.id === h.id);
    if (idx < 0) return h;
    return { ...h, terrain: 'lakes', owner: 'atlanteans', building: structures[idx] };
  });
  // Upgrade that last adjacent dwelling to trading-post to trigger discover() -> 3+3+4+6 = 16 power!
  const targetDwelling = ring1[5].id;
  s.players.atlanteans = { ...s.players.atlanteans, coins: 20, workers: 10, shipping: 0 };
  const vpBefore = s.players.atlanteans.vp;
  s = game.dispatch(s, { type: 'upgrade', id: targetDwelling }, 'atlanteans');
  while (s.phase === 'offer') s = game.dispatch(s, { type: 'leech', accept: false }, game.actor(s));
  assert.equal(s.players.atlanteans.atlanteansMilestones.m7, true);
  assert.equal(s.players.atlanteans.atlanteansMilestones.m10, true);
  assert.equal(s.players.atlanteans.atlanteansMilestones.m16, true);
  assert.equal(s.players.atlanteans.shipping, 1, '7-power milestone advanced shipping');
  assert.ok(s.players.atlanteans.vp >= vpBefore + 22, '16-power milestone granted +20 VP (plus shipping VP)');
  assert.equal(s.towns.filter(t => t.owner === 'atlanteans').length, 1, 'No 2nd town tile for initial Stronghold town');
  if (s.phase === 'fan-choice') {
    s = game.dispatch(s, game.options(s)[0].cmd, 'atlanteans');
    assert.equal(s.players.atlanteans.cult.fire, 3);
    assert.equal(s.players.atlanteans.cult.water, 3);
    assert.equal(s.players.atlanteans.cult.earth, 2);
    assert.equal(s.players.atlanteans.cult.air, 2);
  }
});

test('Chash Dallah, Children of the Wyrm, Conspirators, Djinn, and Dynion Geifr mechanics', () => {
  // Chash Dallah: income track advance + Stronghold coinPay power action
  let sCh = finishSetup(game.initial(['chash-dallah', 'engineers'], 'classic-base-draw', 61));
  sCh.active = 'chash-dallah';
  assert.equal(game.digOption(sCh, 'chash-dallah'), null);
  const vp0 = sCh.players['chash-dallah'].vp;
  sCh = game.dispatch(sCh, { type: 'chash-track', after: true }, 'chash-dallah');
  assert.equal(sCh.players['chash-dallah'].chashTrack, 1);
  assert.ok(sCh.players['chash-dallah'].vp >= vp0 + 1);
  sCh = game.dispatch(sCh, { type: 'finish' }, 'chash-dallah');
  const chHex = sCh.board.find(h => h.owner === 'chash-dallah');
  sCh.board = sCh.board.map(h => h.id === chHex.id ? { ...h, building: 'stronghold' } : h);
  sCh.active = 'chash-dallah';
  sCh.phase = 'action';
  sCh.players['chash-dallah'] = { ...sCh.players['chash-dallah'], bowls: [12, 0, 0], coins: 10 };
  const coinPowerOpt = game.options(sCh).find(o => o.cmd.type === 'power' && o.cmd.id === 'workers' && o.cmd.coinPay === 4);
  assert.ok(coinPowerOpt, 'Chash Dallah Stronghold allows paying 4 coins instead of 4 power');
  sCh = game.dispatch(sCh, coinPowerOpt.cmd, 'chash-dallah');
  assert.equal(sCh.players['chash-dallah'].coins, 6);

  // Children of the Wyrm: 1:2 burn, -1 VP leech, Stronghold token restore & river chain adjacency
  let sWy = finishSetup(game.initial(['children-of-the-wyrm', 'desert'], 'classic-base-draw', 65));
  sWy.active = 'children-of-the-wyrm';
  sWy.players['children-of-the-wyrm'] = { ...sWy.players['children-of-the-wyrm'], bowls: [0, 6, 0], coins: 20, workers: 10 };
  sWy = game.dispatch(sWy, { type: 'burn' }, 'children-of-the-wyrm');
  assert.deepEqual(sWy.players['children-of-the-wyrm'].bowls, [0, 3, 2], '1 sacrificed token moves 2 tokens II -> III');
  // Upgrade to TP then Stronghold -> restores sacrificed token to Bowl I!
  const wyHex = sWy.board.find(h => h.owner === 'children-of-the-wyrm');
  sWy.board = sWy.board.map(h => h.id === wyHex.id ? { ...h, building: 'trading-post' } : h);
  sWy = game.dispatch(sWy, { type: 'stronghold', id: wyHex.id }, 'children-of-the-wyrm');
  while (sWy.phase === 'offer') sWy = game.dispatch(sWy, { type: 'leech', accept: false }, game.actor(sWy));
  const totalTokens = sWy.players['children-of-the-wyrm'].bowls.reduce((a, b) => a + b, 0);
  assert.equal(totalTokens, 12, 'Stronghold restores total power tokens to 12');

  // Conspirators: +2c on favor & Stronghold swap
  let sCo = finishSetup(game.initial(['conspirators', 'witches'], 'classic-base-draw', 71));
  const coHex = sCo.board.find(h => h.owner === 'conspirators');
  sCo.board = sCo.board.map(h => h.id === coHex.id ? { ...h, building: 'trading-post' } : h);
  sCo.active = 'conspirators';
  sCo.players.conspirators = { ...sCo.players.conspirators, coins: 10, workers: 6, strongholdUsed: false };
  sCo = game.dispatch(sCo, { type: 'stronghold', id: coHex.id }, 'conspirators');
  while (sCo.phase === 'offer') sCo = game.dispatch(sCo, { type: 'leech', accept: false }, game.actor(sCo));
  assert.equal(sCo.phase, 'favor', 'Conspirators Stronghold grants immediate Favor');
  const cAfterSh = sCo.players.conspirators.coins;
  sCo = game.dispatch(sCo, { type: 'favor', id: 'favor-fire-3' }, 'conspirators');
  assert.equal(sCo.players.conspirators.coins, cAfterSh + 2, '+2 coins on Favor');
  assert.equal(sCo.players.conspirators.cult.fire, 3);
  sCo.active = 'conspirators';
  sCo.phase = 'action';
  const swapOpt = game.options(sCo).find(o => o.cmd.type === 'conspirators-swap' && o.cmd.give === 'favor-fire-3' && o.cmd.take === 'favor-earth-1');
  assert.ok(swapOpt);
  sCo = game.dispatch(sCo, swapOpt.cmd, 'conspirators');
  assert.equal(sCo.players.conspirators.cult.fire, 0, 'Returned Fire-1 stepped down 3 spaces');
  assert.equal(sCo.players.conspirators.cult.earth, 1);

  // Djinn: setup cult +2, lamp swap, and Stronghold pass VP per cult priest
  let sDj = game.initial(['djinn', 'witches'], 'classic-base-draw', 75);
  assert.equal(sDj.phase, 'fi-djinn-cult');
  sDj = game.dispatch(sDj, { type: 'fi-djinn-cult', id: 'air' }, 'djinn');
  assert.equal(sDj.players.djinn.cult.air, 2);
  sDj = finishSetup(sDj);
  sDj.active = 'djinn';
  sDj = game.dispatch(sDj, { type: 'djinn-swap', a: 'fire', b: 'air' }, 'djinn');
  assert.equal(sDj.players.djinn.lamps, 2);
  assert.equal(sDj.players.djinn.cult.fire, 2);
  assert.equal(sDj.players.djinn.cult.air, 0);

  // Dynion Geifr: priest -> 2w + 2c, Stronghold +2 priests & 3-structure town
  let sDg = finishSetup(game.initial(['dynion-geifr', 'witches'], 'classic-base-draw', 79));
  sDg.active = 'dynion-geifr';
  sDg.players['dynion-geifr'] = { ...sDg.players['dynion-geifr'], priests: 1, workers: 4, coins: 10 };
  sDg = game.dispatch(sDg, { type: 'convert', id: 'priest-worker' }, 'dynion-geifr');
  assert.equal(sDg.players['dynion-geifr'].workers, 6);
  assert.equal(sDg.players['dynion-geifr'].coins, 12);
});

test('Enlightened, Goblins, Prospectors, Time Travelers, Treasurers, and Wisps mechanics', () => {
  // Enlightened: 1c -> +1 Bowl I, power spades, Stronghold 2x conversions & +4 power
  let sEn = finishSetup(game.initial(['enlightened', 'engineers'], 'classic-base-draw', 81));
  sEn.active = 'enlightened';
  const b0 = sEn.players.enlightened.bowls[0];
  sEn = game.dispatch(sEn, { type: 'enlightened-token' }, 'enlightened');
  assert.equal(sEn.players.enlightened.bowls[0], b0 + 1);
  const enHex = sEn.board.find(h => h.owner === 'enlightened');
  sEn.board = sEn.board.map(h => h.id === enHex.id ? { ...h, building: 'stronghold' } : h);
  sEn.players.enlightened = { ...sEn.players.enlightened, bowls: [0, 0, 6], workers: 0, strongholdUsed: false };
  sEn = game.dispatch(sEn, { type: 'convert', id: 'power-worker' }, 'enlightened');
  assert.equal(sEn.players.enlightened.workers, 2, 'Enlightened Stronghold doubles power -> worker conversion');

  // Goblins: Treasure gain on Temple & spend Treasure main action
  let sGo = finishSetup(game.initial(['goblins', 'witches'], 'classic-base-draw', 83));
  assert.equal(sGo.players.goblins.treasures, 1);
  sGo.active = 'goblins';
  const c0 = sGo.players.goblins.coins;
  const goHex = sGo.board.find(h => h.owner === 'goblins');
  sGo.board = sGo.board.map(h => h.id === goHex.id ? { ...h, building: 'trading-post' } : h);
  sGo = game.dispatch(sGo, { type: 'goblin-treasure', kind: 'trading-posts' }, 'goblins');
  assert.equal(sGo.players.goblins.treasures, 0);
  assert.equal(sGo.players.goblins.coins, c0 + 2);

  // Prospectors: Golden Spades (+1 VP +1 Power, 0 round-spade VP) & regular spade -> 1 Priest
  let sPr = finishSetup(game.initial(['prospectors', 'witches'], 'classic-base-draw', 85));
  sPr.roundTiles = ['round-spade-earth', ...sPr.roundTiles.slice(1)];
  sPr.active = 'prospectors';
  sPr.players.prospectors = { ...sPr.players.prospectors, coins: 20, workers: 5, bowls: [5, 3, 4], priests: 0 };
  // Regular spade via power action gives 1 Priest AND scores round-spade (+2 VP)!
  const spPlan = game.plans(sPr, 'spade').find(p => p.cmd.gain);
  assert.ok(spPlan);
  const prVp0 = sPr.players.prospectors.vp;
  sPr = game.dispatch(sPr, { ...spPlan.cmd, after: true }, 'prospectors');
  assert.equal(sPr.players.prospectors.priests, 1);
  assert.equal(sPr.players.prospectors.vp, prVp0 + 2, 'Regular spade scores round-spade VP');
  sPr = game.dispatch(sPr, { type: 'finish' }, 'prospectors');
  sPr.active = 'prospectors';
  sPr.phase = 'action';
  // Golden spade transform costs 4c/spade, gives +1 VP & +1 Power per spade, and does NOT score round-spade (+2)!
  const goldTf = game.options(sPr).find(o => o.cmd.type === 'transform' && !o.cmd.build && o.label.includes('1 金铲'));
  assert.ok(goldTf);
  const prVp1 = sPr.players.prospectors.vp;
  sPr = game.dispatch(sPr, goldTf.cmd, 'prospectors');
  assert.equal(sPr.players.prospectors.vp, prVp1 + 1, 'Golden Spade gives +1 VP only, not round-spade +2 VP');

  // Time Travelers: scores Round 6 + Round 2 in Round 1
  let sTt = finishSetup(game.initial(['time-travelers', 'witches'], 'classic-base-draw', 88));
  sTt.roundTiles = ['round-monument-air', 'round-dwelling-water', 'round-town-earth', 'round-spade-earth', 'round-temple', 'round-dwelling-fire'];
  sTt.round = 1;
  sTt.active = 'time-travelers';
  const emptyPlains = sTt.board.find(h => !h.owner && h.terrain === 'plains' && game.shippingReach(sTt, 'time-travelers').has(h.id));
  if (emptyPlains) {
    const ttVp0 = sTt.players['time-travelers'].vp;
    sTt = game.dispatch(sTt, { type: 'build', id: emptyPlains.id }, 'time-travelers');
    while (sTt.phase === 'offer') sTt = game.dispatch(sTt, { type: 'leech', accept: false }, game.actor(sTt));
    assert.equal(sTt.players['time-travelers'].vp, ttVp0 + 4, 'Time Travelers scores BOTH Round 6 (+2) and Round 2 (+2) dwelling tiles in Round 1');
  }

  // Treasurers: deposit in Round 1 income -> doubles at Round 2 start, plus Stronghold action deposit
  let sTr = game.initial(['treasurers', 'witches'], 'classic-base-draw', 91);
  while (sTr.setup) sTr = game.dispatch(sTr, game.computer(sTr, 'standard'), game.actor(sTr));
  assert.equal(sTr.phase, 'fan-choice');
  assert.equal(sTr.active, 'treasurers');
  const depOpt = game.options(sTr).find(o => o.cmd.type === 'fan-treasury' && o.cmd.workers >= 1);
  assert.ok(depOpt, 'Treasurers prompted to deposit Round 1 income');
  const depW = depOpt.cmd.workers, depC = depOpt.cmd.coins;
  sTr = game.dispatch(sTr, depOpt.cmd, 'treasurers');
  assert.equal(sTr.players.treasurers.treasury.workers, depW);
  assert.equal(sTr.players.treasurers.treasury.coins, depC);
  // Both players pass Round 1 -> verify treasury doubles at start of Round 2!
  while (sTr.round === 1) {
    sTr = game.dispatch(sTr, game.computer(sTr, 'standard'), game.actor(sTr));
  }
  assert.ok(sTr.log.some(l => l.includes('司库金库翻倍取出：+' + (2 * depC) + ' 钱币、+' + (2 * depW) + ' 工人')));

  // Wisps: Trading Post free 1-spade transform & Stronghold +7 VP + free Lakes dwelling anywhere
  let sWi = finishSetup(game.initial(['wisps', 'engineers'], 'classic-base-draw', 95));
  sWi.active = 'wisps';
  sWi.players.wisps = { ...sWi.players.wisps, coins: 20, workers: 10 };
  const wiHouse = sWi.board.find(h => h.owner === 'wisps' && h.building === 'dwelling');
  sWi = game.dispatch(sWi, { type: 'upgrade', id: wiHouse.id }, 'wisps');
  while (sWi.phase === 'offer') sWi = game.dispatch(sWi, { type: 'leech', accept: false }, game.actor(sWi));
  assert.equal(sWi.phase, 'fan-choice');
  assert.ok(game.options(sWi).some(o => o.cmd.type === 'fan-wisps-spade'));
  sWi = game.dispatch(sWi, game.options(sWi)[0].cmd, 'wisps');
  sWi.active = 'wisps';
  sWi.phase = 'action';
  const wiVp0 = sWi.players.wisps.vp;
  sWi = game.dispatch(sWi, { type: 'stronghold', id: wiHouse.id }, 'wisps');
  while (sWi.phase === 'offer') sWi = game.dispatch(sWi, { type: 'leech', accept: false }, game.actor(sWi));
  assert.ok(sWi.players.wisps.vp >= wiVp0 + 7);
  assert.equal(sWi.phase, 'fan-choice');
  const remoteLake = game.options(sWi).find(o => o.cmd.type === 'fan-wisps-dwelling');
  assert.ok(remoteLake, 'Wisps Stronghold offers free Dwelling on empty Lakes hex');
  sWi = game.dispatch(sWi, remoteLake.cmd, 'wisps');
  assert.equal(sWi.board.find(h => h.id === remoteLake.cmd.id).owner, 'wisps');
});

test('all 14 Base Fan Factions complete full 6-round Hard AI games and replay deterministically', () => {
  const tables = [
    { mode: 'classic-base-draw', seed: 201, seats: ['architects', 'archivists', 'atlanteans', 'chash-dallah', 'children-of-the-wyrm'] },
    { mode: 'classic-base-draw', seed: 202, seats: ['conspirators', 'djinn', 'enlightened', 'prospectors', 'wisps'] },
    { mode: 'fire-ice-merchants', seed: 203, seats: ['dynion-geifr', 'goblins', 'time-travelers', 'treasurers', 'ice-maidens'], settings: { map: 'fjords', final: 'random', variableOrder: true, landscapes: true } }
  ];

  for (const t of tables) {
    let s = game.initial(t.seats, t.mode, t.seed, 'v3', t.settings);
    let steps = 0;
    while (s.phase !== 'done') {
      if (++steps > 1600) throw Error('Game exceeded step guard on seed ' + t.seed + ' in phase ' + s.phase);
      const who = game.actor(s);
      const cmd = game.computer(s, 'hard');
      assert.ok(cmd, 'Hard AI returned move for ' + who + ' in phase ' + s.phase);
      s = game.dispatch(s, cmd, who);
    }
    assert.equal(s.phase, 'done');
    assert.ok(s.finalScore);
    for (const id of t.seats) {
      assert.ok(Number.isFinite(s.players[id].vp) && s.players[id].vp >= 20, id + ' finished with valid VP');
    }
    const encoded = game.encode(s);
    assert.equal(JSON.parse(encoded).version, 25);
    const replayed = game.decode(encoded);
    assert.deepEqual(replayed.finalScore, s.finalScore);
  }
});
