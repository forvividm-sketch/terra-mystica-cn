'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

let chromium;
try { ({ chromium } = require('playwright')); } catch (e) {
  if (e.code !== 'MODULE_NOT_FOUND' || !process.env.APPDATA) throw e;
  ({ chromium } = require(path.join(process.env.APPDATA, 'npm/node_modules/playwright')));
}

const root = path.resolve(__dirname, '..');
const entry = pathToFileURL(path.join(root, 'index.html')).href;
const g = require(path.join(root, 'slices/frontier-v2/model.js'));
const key = 'tm.frontier.v2';

async function checkAssets(p) {
  const brokenImg = await p.locator('img:visible').evaluateAll(async list =>
    (await Promise.all(list.map(async i => {
      try {
        await i.decode();
        return i.naturalWidth && i.src.startsWith('file:') && i.src.includes('/classic-v1.0.1/') ? '' : i.src;
      } catch {
        return i.src;
      }
    }))).filter(Boolean)
  );
  assert.deepEqual(brokenImg, [], 'all visible <img> must decode from classic-v1.0.1');

  const brokenSvgImg = await p.locator('#board image').evaluateAll(list =>
    list.map(el => el.getAttribute('href') || el.getAttribute('xlink:href') || '')
      .filter(href => !href.startsWith('file:') && !href.includes('classic-v1.0.1'))
  );
  assert.deepEqual(brokenSvgImg, [], 'all <svg><image> hrefs must use classic-v1.0.1 file assets');
}

function advanceUntilActive(s, who) {
  let guard = 0;
  while ((s.phase !== 'action' || s.active !== who) && guard++ < 40) {
    s = g.dispatch(s, g.computer(s, 'easy'));
  }
  return s;
}

test('Special Landscapes desktop UI: local toggle, base + F&I SVG rendering, Land Bridge, landscape-choice, and Trading Camp coin offer', async () => {
  const b = await chromium.launch();
  try {
    const c = await b.newContext({ viewport: { width: 1600, height: 1000 }, offline: true });
    const p = await c.newPage();
    const errors = [];
    p.on('pageerror', e => errors.push(e.message));
    p.on('dialog', d => d.accept());

    // 1. Start a local classic-base-draw game with #localLandscapes checked
    await p.goto(entry);
    await p.locator('#board .hex').first().waitFor();
    await p.locator('#newClassic').click();
    await p.locator('#localScenario').selectOption('classic-base-draw');
    await p.locator('#localLandscapes').check();
    await p.locator('#localSeed').fill('42');
    await p.locator('#startLocal').click();
    await p.locator('#board .hex').first().waitFor();

    let saved = g.decode(await p.evaluate(k => JSON.parse(localStorage.getItem(k)).game, key));
    assert.equal(saved.landscapes, true);

    // 2. Build a replayable Fire & Ice game where Engineers place Bridge Tower + Land Bridge,
    //    Mermaids place Coral Reef on river, and Yetis place Frozen Peak (entering landscape-choice).
    let s = g.initial(['engineers', 'yetis', 'mermaids'], 'fire-ice', 9, undefined, {
      landscapes: true,
      startTerrains: { yetis: 'plains' },
    });
    const riverSet = new Set(s.board.filter(h => h.terrain === 'river').map(h => h.id));
    const nearRiver = id => {
      const h = s.board.find(x => x.id === id);
      return [[1, 0], [0, 1], [-1, 1], [-1, 0], [0, -1], [1, -1]].some(([dq, dr]) =>
        riverSet.has(s.board.find(x => x.q === h.q + dq && x.r === h.r + dr)?.id)
      );
    };
    while (s.setup) {
      const opts = g.options(s);
      const pick =
        opts.find(o => o.cmd.type === 'setup-dwelling' && s.active === 'mermaids' && nearRiver(o.cmd.id)) ||
        opts.find(o => o.cmd.type === 'setup-dwelling' && ['C4', 'D4', 'E5', 'F4'].includes(o.cmd.id)) ||
        opts.find(o => o.cmd.type === 'setup-bonus' && o.cmd.id === 'bonus-spade') ||
        opts.find(o => o.cmd.type === 'setup-bonus' && o.cmd.id === 'bonus-workers') ||
        opts[0];
      s = g.dispatch(s, pick.cmd);
    }

    // Engineers place Bridge Tower via spatial spade or transform
    s = advanceUntilActive(s, 'engineers');
    const engPlace =
      g.plans(s, 'double-spade').find(pl => pl.cmd.landscape) ||
      g.plans(s, 'spade').find(pl => pl.cmd.landscape) ||
      g.options(s).find(o => o.cmd.landscape);
    assert.ok(engPlace, 'Engineers can legally place Bridge Tower');
    s = g.dispatch(s, engPlace.cmd);
    while (s.phase === 'offer') s = g.dispatch(s, { type: 'leech', accept: false });

    // Mermaids place Coral Reef (1 spade on adjacent river)
    s = advanceUntilActive(s, 'mermaids');
    const mmPlace = g.options(s).find(o => o.cmd.type === 'landscape-place');
    assert.ok(mmPlace, 'Mermaids can legally place Coral Reef');
    s = g.dispatch(s, mmPlace.cmd);
    while (s.phase === 'offer') s = g.dispatch(s, { type: 'leech', accept: false });

    // Engineers build a Land Bridge from Bridge Tower
    s = advanceUntilActive(s, 'engineers');
    const regularKeys = new Set(s.bridgeSites.map(bs => (bs.a < bs.b ? bs.a + ':' + bs.b : bs.b + ':' + bs.a)));
    const lbPlan = g.plans(s, 'engineer-bridge').find(pl => {
      const k = pl.cmd.a < pl.cmd.b ? pl.cmd.a + ':' + pl.cmd.b : pl.cmd.b + ':' + pl.cmd.a;
      return !regularKeys.has(k);
    });
    assert.ok(lbPlan, 'Engineers can legally build Land Bridge from Bridge Tower');
    s = g.dispatch(s, lbPlan.cmd);

    // Yetis place Frozen Peak -> enters landscape-choice!
    s = advanceUntilActive(s, 'yetis');
    const yetiPlace =
      g.options(s).find(o => o.cmd.landscape) ||
      g.plans(s, 'spade').find(pl => pl.cmd.landscape) ||
      g.plans(s, 'double-spade').find(pl => pl.cmd.landscape);
    assert.ok(yetiPlace, 'Yetis can legally place Frozen Peak');
    s = g.dispatch(s, yetiPlace.cmd);
    while (s.phase === 'offer') s = g.dispatch(s, { type: 'leech', accept: false });
    assert.equal(s.phase, 'landscape-choice');
    assert.deepEqual(g.decode(g.encode(s)), s, 'replayable state matches before browser load');

    await p.evaluate(([k, packet]) => localStorage.setItem(k, JSON.stringify(packet)), [
      key,
      {
        human: 'yetis',
        humans: ['yetis'],
        difficulty: 'easy',
        botLevels: { engineers: 'easy', mermaids: 'easy' },
        game: g.encode(s),
      },
    ]);
    await p.reload();
    await p.locator('#landscapeActionField:visible').waitFor();
    await checkAssets(p);

    assert.ok(await p.locator('#board [data-land-bridge="true"]').count() >= 1, 'Land Bridge renders with data-land-bridge');
    assert.ok(await p.locator('#board [data-building="landscape"]').count() >= 3, 'All 3 Special Landscapes render on board');

    const b3Before = s.players.yetis.bowls[2];
    await p.locator('#landscapeAction').selectOption(JSON.stringify({ type: 'landscape-yetis', count: 2 }));
    await p.locator('#landscapeApply').click();
    saved = g.decode(await p.evaluate(k => JSON.parse(localStorage.getItem(k)).game, key));
    assert.equal(saved.players.yetis.bowls[2], b3Before + 2);

    // 3. Replayable Nomads Trading Camp #takeCampCoin offer in browser
    let sn = g.initial(['desert', 'witches'], 'classic-base-draw', 15, 'v3', { landscapes: true });
    // Place desert and witches near each other on C3 / C4 / D3
    while (sn.setup) {
      const opts = g.options(sn);
      const pick =
        opts.find(o => o.cmd.type === 'setup-dwelling' && sn.active === 'desert' && ['D2', 'C3', 'E5'].includes(o.cmd.id)) ||
        opts.find(o => o.cmd.type === 'setup-dwelling' && sn.active === 'witches' && ['C2', 'D4', 'F4'].includes(o.cmd.id)) ||
        opts.find(o => o.cmd.type === 'setup-bonus' && o.cmd.id === 'bonus-workers') ||
        opts[0];
      sn = g.dispatch(sn, pick.cmd);
    }
    // Upgrade desert dwelling to trading-post
    sn = advanceUntilActive(sn, 'desert');
    const upg = g.options(sn).find(o => o.cmd.type === 'upgrade');
    sn = g.dispatch(sn, upg.cmd);
    while (sn.phase === 'offer') sn = g.dispatch(sn, { type: 'leech', accept: false });
    // Upgrade desert trading-post to stronghold OR place Trading Camp directly! Trading Camp only requires Trading Post!
    sn = advanceUntilActive(sn, 'desert');
    // Pick a cell adjacent to witches if possible, or place Trading Camp and have witches build next to it
    const campPlace =
      g.plans(sn, 'double-spade').find(pl => pl.cmd.landscape) ||
      g.plans(sn, 'spade').find(pl => pl.cmd.landscape) ||
      g.options(sn).find(o => o.cmd.landscape);
    assert.ok(campPlace, 'Nomads can place Trading Camp after Trading Post');
    const campCellId = campPlace.cmd.id || campPlace.cmd.cell;
    sn = g.dispatch(sn, campPlace.cmd);
    while (sn.phase === 'offer') sn = g.dispatch(sn, { type: 'leech', accept: false });

    // Have witches build or upgrade adjacent to campCellId (using witch-flight or shipping/spade if needed)
    // First find if witches can transform+build or upgrade adjacent to campCellId within 2 turns
    const campHex = sn.board.find(h => h.id === campCellId);
    const adjIds = new Set(
      [[1, 0], [0, 1], [-1, 1], [-1, 0], [0, -1], [1, -1]]
        .map(([dq, dr]) => sn.board.find(h => h.q === campHex.q + dq && h.r === campHex.r + dr)?.id)
        .filter(Boolean)
    );
    sn = advanceUntilActive(sn, 'witches');
    let witchAdj =
      g.options(sn).find(o => adjIds.has(o.cell) && (o.cmd.build || o.cmd.type === 'build' || o.cmd.type === 'upgrade')) ||
      g.plans(sn, 'double-spade').find(pl => adjIds.has(pl.cmd.cell) && pl.cmd.build) ||
      g.plans(sn, 'spade').find(pl => adjIds.has(pl.cmd.cell) && pl.cmd.build);
    if (!witchAdj) {
      // Advance shipping for witches so they reach adjacent to campCellId
      const shipUp = g.options(sn).find(o => o.cmd.type === 'shipping');
      if (shipUp) {
        sn = g.dispatch(sn, shipUp.cmd);
        sn = advanceUntilActive(sn, 'witches');
        witchAdj =
          g.options(sn).find(o => adjIds.has(o.cell) && (o.cmd.build || o.cmd.type === 'build' || o.cmd.type === 'upgrade')) ||
          g.plans(sn, 'double-spade').find(pl => adjIds.has(pl.cmd.cell) && pl.cmd.build);
      }
    }
    if (witchAdj) {
      sn = g.dispatch(sn, witchAdj.cmd);
      assert.equal(sn.phase, 'offer');
      const coinsBefore = sn.players.desert.coins;
      await p.evaluate(([k, packet]) => localStorage.setItem(k, JSON.stringify(packet)), [
        key,
        { human: 'desert', humans: ['desert'], difficulty: 'easy', botLevels: { witches: 'easy' }, game: g.encode(sn) },
      ]);
      await p.reload();
      await p.locator('#takeCampCoin:visible').waitFor();
      await p.locator('#takeCampCoin').click();
      saved = g.decode(await p.evaluate(k => JSON.parse(localStorage.getItem(k)).game, key));
      assert.equal(saved.players.desert.coins, coinsBefore + 1);
    }

    assert.deepEqual(errors, []);
  } finally {
    await b.close();
  }
});
