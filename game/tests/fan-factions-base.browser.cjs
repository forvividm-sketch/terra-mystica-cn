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

test('Base Fan Factions opt-in toggle preserves default 14/20 dropdowns, renders badges, wyrm tokens, and interactive fan-choice UI', async () => {
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1600, height: 960 } });
    page.on('dialog', d => d.accept());
    await page.goto(gameUrl);

    // 1. Default Classic setup dropdown has 14 options; checking #localFanFactions expands to 28
    await page.click('#newClassic');
    await page.waitForSelector('#localDialog[open]');
    assert.equal(await page.locator('#localFanFactions').isChecked(), false);
    assert.equal(await page.locator('#localHuman option').count(), 14);
    await page.check('#localFanFactions');
    assert.equal(await page.locator('#localHuman option').count(), 28);

    // 2. Start a local game as Treasurers vs Time Travelers & Djinn
    await page.selectOption('#localHuman', 'treasurers');
    await page.selectOption('#localBots [data-local-seat="time-travelers"]', 'standard');
    await page.selectOption('#localBots [data-local-seat="djinn"]', 'standard');
    await page.click('#startLocal');

    // Step through setup until Treasurers reaches Round 1 Income fan-choice (treasurers-deposit)
    await page.waitForFunction(() => {
      const s = JSON.parse(localStorage.getItem('tm.frontier.v2')).game;
      const d = window.Frontier.decode(s);
      return d.phase === 'setup-dwelling' || d.phase === 'setup-bonus' || d.phase === 'fan-choice';
    });

    await page.evaluate(() => {
      let s = window.Frontier.decode(JSON.parse(localStorage.getItem('tm.frontier.v2')).game);
      while (s.setup || s.phase.startsWith('fi-')) {
        const who = window.Frontier.actor(s);
        s = window.Frontier.dispatch(s, window.Frontier.computer(s, 'standard'), who);
      }
      const bots = Object.fromEntries(s.order.filter(id => id !== 'treasurers').map(id => [id, 'standard']));
      localStorage.setItem('tm.frontier.v2', JSON.stringify({
        difficulty: 'standard',
        human: 'treasurers',
        botLevels: bots,
        game: window.Frontier.encode(s)
      }));
    });
    await page.reload();
    await page.waitForSelector('#landscapeActionField:not([hidden])');
    const fanLabel = await page.locator('#landscapeActionField label').textContent();
    assert.match(fanLabel, /粉丝派系/);
    await page.click('#landscapeApply');

    // Verify Time Travelers round-track indicators and Treasurers treasury badge
    assert.equal(await page.locator('#roundTrack [data-tt-active="true"]').count(), 2);
    assert.equal(await page.locator('.faction-card.treasurers [data-treasury="true"]').count(), 1);
    await checkAssets(page);

    // 3. Verify Atlanteans setup-town UI & Children of the Wyrm river token SVG rendering
    await page.evaluate(() => {
      const F = window.Frontier;
      let s2 = F.initial(['atlanteans', 'architects'], 'classic-base-draw', 52);
      while (s2.phase === 'setup-dwelling') s2 = F.dispatch(s2, F.options(s2)[0].cmd, F.actor(s2));
      localStorage.setItem('tm.frontier.v2', JSON.stringify({
        difficulty: 'standard',
        human: 'atlanteans',
        botLevels: { architects: 'standard' },
        game: F.encode(s2)
      }));
    });
    await page.reload();
    await page.waitForSelector('#townField:not([hidden])');
    assert.match(await page.locator('#actionTitle').textContent(), /初始城镇板块/);

    await page.evaluate(() => {
      const F = window.Frontier;
      let s = F.initial(['children-of-the-wyrm', 'witches'], 'classic-base-draw', 65);
      // Place Wyrm coastal dwelling & pick bonus-monument (+2w) so Wyrm has 3+2+2 = 7w and 12c!
      while (s.phase === 'setup-dwelling') {
        const who = F.actor(s), opts = F.options(s);
        const coastal = opts.find(o => {
          const h = s.board.find(x => x.id === o.cell);
          return s.board.some(r => r.terrain === 'river' && Math.max(Math.abs(h.q - r.q), Math.abs(h.r - r.r), Math.abs(h.q + h.r - r.q - r.r)) === 1);
        }) || opts[0];
        s = F.dispatch(s, coastal.cmd, who);
      }
      while (s.phase === 'setup-bonus') {
        const who = F.actor(s), opts = F.options(s);
        const pick = who === 'children-of-the-wyrm' ? (opts.find(o => o.cmd.id === 'bonus-monument' || o.cmd.id === 'bonus-labour') || opts[0]) : opts[0];
        s = F.dispatch(s, pick.cmd, who);
      }
      // Burn 2 from Bowl II -> +4 to Bowl III -> take 7 coins power action!
      while (F.actor(s) !== 'children-of-the-wyrm') s = F.dispatch(s, F.computer(s, 'standard'), F.actor(s));
      s = F.dispatch(s, { type: 'burn' }, 'children-of-the-wyrm');
      s = F.dispatch(s, { type: 'burn' }, 'children-of-the-wyrm');
      s = F.dispatch(s, { type: 'power', id: 'coins' }, 'children-of-the-wyrm');
      while (F.actor(s) !== 'children-of-the-wyrm') s = F.dispatch(s, F.computer(s, 'standard'), F.actor(s));
      const up = F.options(s).find(o => o.cmd.type === 'upgrade');
      s = F.dispatch(s, up.cmd, 'children-of-the-wyrm');
      while (F.actor(s) !== 'children-of-the-wyrm') s = F.dispatch(s, F.computer(s, 'standard'), F.actor(s));
      // Convert power/priest if needed for 4th worker, then build Stronghold
      if (s.players['children-of-the-wyrm'].workers < 4 && s.players['children-of-the-wyrm'].bowls[1] >= 4) {
        s = F.dispatch(s, { type: 'burn' }, 'children-of-the-wyrm');
        s = F.dispatch(s, { type: 'burn' }, 'children-of-the-wyrm');
        s = F.dispatch(s, { type: 'convert', id: 'power-worker' }, 'children-of-the-wyrm');
      }
      const sh = F.options(s).find(o => o.cmd.type === 'stronghold');
      s = F.dispatch(s, sh.cmd, 'children-of-the-wyrm');
      while (F.actor(s) !== 'children-of-the-wyrm') s = F.dispatch(s, F.computer(s, 'standard'), F.actor(s));
      const wr = F.options(s).find(o => o.cmd.type === 'wyrm-river');
      s = F.dispatch(s, wr.cmd, 'children-of-the-wyrm');
      localStorage.setItem('tm.frontier.v2', JSON.stringify({
        difficulty: 'standard',
        human: 'children-of-the-wyrm',
        botLevels: { witches: 'standard' },
        game: F.encode(s)
      }));
    });
    await page.reload();
    await page.waitForSelector('[data-wyrm-token="true"]');
    assert.equal(await page.locator('[data-wyrm-token="true"]').count(), 1);
    await checkAssets(page);
  } finally {
    await browser.close();
  }
});
