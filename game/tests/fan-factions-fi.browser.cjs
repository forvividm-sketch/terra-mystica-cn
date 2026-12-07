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

const gameUrl = pathToFileURL(path.resolve(__dirname, '../slices/frontier-v2/index.html')).href;

async function checkAssets(page) {
  const broken = await page.evaluate(() => {
    const bad = [];
    for (const img of document.querySelectorAll('img')) {
      if (img.offsetParent === null) continue;
      const s = img.src || '';
      if (!s.startsWith('file:') || !s.includes('/classic-v1.0.1/') || !img.complete || img.naturalWidth === 0) {
        bad.push('img:' + s);
      }
    }
    for (const img of document.querySelectorAll('svg image')) {
      const h = img.href?.baseVal || img.getAttribute('href') || '';
      if (!h.startsWith('file:') || !h.includes('/classic-v1.0.1/')) {
        bad.push('svg-image:' + h);
      }
    }
    return bad;
  });
  assert.deepEqual(broken, []);
}

test('F&I Fan Factions opt-in preserves 20/40 Fire & Ice roster, renders Changelings tri-color badges, Ember stack badges, Selkies river dwelling, and Snow Shamans pass selector', async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1600, height: 960 } });
    page.on('dialog', d => d.accept());
    await page.goto(gameUrl);

    // 1. Default Fire & Ice setup dropdown has 20 options; checking #localFanFactions expands to 40
    await page.click('#newFireIce');
    await page.waitForSelector('#localDialog[open]');
    assert.equal(await page.locator('#localFanFactions').isChecked(), false);
    assert.equal(await page.locator('#localHuman option').count(), 20);
    await page.check('#localFanFactions');
    assert.equal(await page.locator('#localHuman option').count(), 40);

    // 2. Verify Changelings tri-color badges, Firewalkers Pyro badge, Geologists Rocks badge
    await page.evaluate(() => {
      const F = window.Frontier;
      let s = F.initial(['changelings', 'firewalkers', 'selkies'], 'fire-ice', 301, undefined, {
        map: 'fire-ice', final: 'distance', variableOrder: false,
        startTerrains: { changelings: 'desert', firewalkers: 'wasteland', selkies: 'lakes' },
        changelingTerrains: { B: 'swamp', C: 'forest' }
      });
      while (s.setup || s.phase.startsWith('fi-')) {
        const who = F.actor(s);
        s = F.dispatch(s, F.computer(s, 'standard'), who);
      }
      localStorage.setItem('tm.frontier.v2', JSON.stringify({
        difficulty: 'standard',
        human: 'changelings',
        botLevels: { firewalkers: 'standard', selkies: 'standard' },
        game: F.encode(s)
      }));
    });
    await page.reload();
    await page.waitForSelector('.faction-card.changelings [data-changeling-supply="true"]');
    assert.equal(await page.locator('#board [data-piece-slot="A"]').count(), 1);
    assert.equal(await page.locator('#board [data-piece-slot="B"]').count(), 1);
    assert.equal(await page.locator('.faction-card.firewalkers [data-pyro]').count(), 1);
    await checkAssets(page);

    // 3. Verify Kingdom of Ember Volcano stack SVG badge & Geologists rocks status
    await page.evaluate(() => {
      const F = window.Frontier;
      let s = F.initial(['kingdom-of-ember', 'geologists'], 'fire-ice', 302, undefined, {
        map: 'original', final: 'none', variableOrder: false,
        startTerrains: { 'kingdom-of-ember': 'plains', geologists: 'desert' }
      });
      while (s.setup || s.phase.startsWith('fi-')) {
        const who = F.actor(s);
        s = F.dispatch(s, F.computer(s, 'standard'), who);
      }
      while (F.actor(s) !== 'kingdom-of-ember') {
        s = F.dispatch(s, F.computer(s, 'standard'), F.actor(s));
      }
      // Upgrade 1st Ember Dwelling -> Trading Post and stack Volcano tile under 2nd Dwelling
      const up = F.options(s).find(o => o.cmd.type === 'upgrade');
      s = F.dispatch(s, up.cmd, 'kingdom-of-ember');
      while (s.phase === 'offer') s = F.dispatch(s, { type: 'leech', accept: false }, F.actor(s));
      const st = F.options(s).find(o => o.cmd.type === 'fan-ember-stack');
      s = F.dispatch(s, st.cmd, 'kingdom-of-ember');
      localStorage.setItem('tm.frontier.v2', JSON.stringify({
        difficulty: 'standard',
        human: 'geologists',
        botLevels: { 'kingdom-of-ember': 'standard' },
        game: F.encode(s)
      }));
    });
    await page.reload();
    await page.waitForSelector('.faction-card.geologists [data-rocks="true"]');
    assert.equal(await page.locator('#board [data-ember-stacks="2"]').count(), 1);
    assert.equal(await page.locator('.faction-card.kingdom-of-ember [data-ember-status="true"]').count(), 1);
    await checkAssets(page);

    // 4. Verify Snow Shamans pass-track selector & Selkies river dwelling SVG rendering
    await page.evaluate(() => {
      const F = window.Frontier;
      let s = F.initial(['snow-shamans', 'geologists'], 'fire-ice', 304, undefined, {
        map: 'original', final: 'none', variableOrder: false,
        startTerrains: { 'snow-shamans': 'lakes', geologists: 'desert' }
      });
      while (s.setup || s.phase.startsWith('fi-')) {
        const who = F.actor(s);
        s = F.dispatch(s, F.computer(s, 'standard'), who);
      }
      while (F.actor(s) !== 'snow-shamans') {
        s = F.dispatch(s, F.computer(s, 'standard'), F.actor(s));
      }
      localStorage.setItem('tm.frontier.v2', JSON.stringify({
        difficulty: 'standard',
        human: 'snow-shamans',
        botLevels: { geologists: 'standard' },
        game: F.encode(s)
      }));
    });
    await page.reload();
    await page.waitForSelector('#bonusField:not([hidden])');
    const bonusOpts = await page.locator('#bonusPick option').allTextContents();
    assert.ok(bonusOpts.some(t => t.includes('免费升航运')));
    assert.ok(bonusOpts.some(t => t.includes('免费升铲率')));

    // Selkies river dwelling SVG rendering
    await page.evaluate(() => {
      const F = window.Frontier;
      let s = F.initial(['selkies', 'witches'], 'fire-ice', 305, undefined, {
        map: 'original', final: 'none', variableOrder: false,
        startTerrains: { selkies: 'lakes' }
      });
      while (s.setup || s.phase.startsWith('fi-')) {
        const who = F.actor(s);
        s = F.dispatch(s, F.computer(s, 'standard'), who);
      }
      // Place 2 non-adjacent Selkies dwellings next to a river space in replayable actions:
      // Let's check if Selkies can build a river dwelling after shipping/spade or test FrontierBoard.draw directly!
      const dist = (a, b) => Math.max(Math.abs(a.q - b.q), Math.abs(a.r - b.r), Math.abs(a.q + a.r - b.q - b.r));
      const rHex = s.board.find(h => h.terrain === 'river');
      s.board = s.board.map(h => h.id === rHex.id ? { ...h, owner: 'selkies', building: 'dwelling' } : h);
      window.FrontierBoard.draw(document.getElementById('board'), s, {});
    });
    assert.equal(await page.locator('#board [data-river-dwelling="true"]').count(), 1);
    await checkAssets(page);
  } finally {
    await browser.close();
  }
});
