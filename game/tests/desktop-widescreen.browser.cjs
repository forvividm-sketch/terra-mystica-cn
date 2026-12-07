'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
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

test('desktop widescreen layout renders 5-player double-expansion dashboard, terrain wheel, turn order ribbon, sheet toggle and zoom shortcuts', async () => {
  const b = await chromium.launch();
  try {
    const c = await b.newContext({ viewport: { width: 1680, height: 1050 }, offline: true });
    const p = await c.newPage();
    const errors = [];
    p.on('pageerror', e => errors.push(e.message));
    p.on('dialog', d => d.accept());

    const ids = ['witches', 'riverwalkers', 'ice-maidens', 'engineers', 'mermaids'];
    let s = g.initial(ids, 'fire-ice-merchants', 113005, 'v3', {
      map: 'lakes',
      final: 'random',
      variableOrder: true,
      startTerrains: { riverwalkers: 'plains', 'ice-maidens': 'swamp' },
      iceFavor: 'favor-earth-1',
    });
    while (s.phase !== 'action' && s.actions.length < 40) {
      s = g.dispatch(s, g.computer(s, 'hard'), g.actor(s));
    }
    assert.equal(s.phase, 'action');

    await p.goto(entry);
    await p.locator('#board .hex').first().waitFor();
    const packet = {
      difficulty: 'hard',
      human: 'witches',
      humans: ['witches'],
      botLevels: { riverwalkers: 'hard', 'ice-maidens': 'hard', engineers: 'hard', mermaids: 'hard' },
      game: g.encode(s),
    };
    await p.evaluate(([k, data]) => localStorage.setItem(k, JSON.stringify(data)), [key, packet]);
    await p.reload();
    await p.locator('#turnOrderBar .order-pill').first().waitFor();

    const metrics = await p.evaluate(() => {
      const box = sel => document.querySelector(sel).getBoundingClientRect();
      const cards = [...document.querySelectorAll('#players .faction-card')].map(el => el.getBoundingClientRect());
      return {
        clientW: document.documentElement.clientWidth,
        scrollW: document.documentElement.scrollWidth,
        deskW: box('.desk').width,
        roundPanel: box('#roundPanel'),
        mapSection: box('.map-section'),
        cultSection: box('#cultSection'),
        orderSection: box('#orderSection'),
        action: box('.action-panel'),
        economy: box('.economy-section'),
        market: box('#tileMarket'),
        sides: box('.factions-section'),
        cardCols: new Set(cards.map(r => Math.round(r.left))).size,
        pills: document.querySelectorAll('#turnOrderBar .order-pill').length,
        wheelCount: document.querySelectorAll('#terrainWheel .wheel-chip').length,
      };
    });

    assert.ok(metrics.scrollW <= metrics.clientW + 1, 'no horizontal overflow at 1680px');
    assert.ok(metrics.deskW >= 1500, 'widescreen container utilizes desktop width');
    // Top 3-column band: Round Scoring (left) | Map (center) | Cult over Order + Action (right)
    assert.ok(metrics.roundPanel.right <= metrics.mapSection.left + 1, 'round scoring sits to the left of map');
    assert.ok(metrics.mapSection.right <= metrics.cultSection.left + 1, 'map sits to the left of cult board');
    assert.ok(metrics.mapSection.width >= 980, 'center map claims enlarged widescreen stage');
    assert.ok(metrics.cultSection.height <= 435, 'compact original-style cult board avoids vertical bloat');
    assert.ok(metrics.cultSection.bottom <= metrics.orderSection.top + 1, 'turn order sits below cult board');
    assert.ok(metrics.orderSection.bottom <= metrics.action.top + 1, 'action panel sits below turn order');
    // Full-width horizontal bands below top hero: Public Actions -> Tile Market -> 5 Player Boards
    assert.ok(metrics.mapSection.bottom <= metrics.economy.top + 1, 'public actions sit below map');
    assert.ok(metrics.action.bottom <= metrics.economy.top + 1, 'public actions sit below right column');
    assert.ok(metrics.economy.bottom <= metrics.market.top + 1, 'tile market sits below public actions');
    assert.ok(metrics.market.bottom <= metrics.sides.top + 1, 'player boards sit below tile market');
    assert.equal(metrics.cardCols, 5, 'all 5 faction cards arrange in a 5-column horizontal row');
    assert.equal(metrics.pills, 5, 'all 5 seats shown in turn order bar');
    assert.ok(metrics.wheelCount >= 8, '7 cycle terrains + ice shown in terrain wheel');

    // Human Next-Step Action Coach renders clear step prompt + AI recommendation without mutating save
    const savedBeforeHint = await p.evaluate(k => localStorage.getItem(k), key);
    assert.equal(await p.locator('#nextStepBox').isVisible(), true);
    assert.match(await p.locator('#nextStepGuide').innerText(), /下一步/);
    assert.equal(await p.locator('#nextStepSuggestRow').isVisible(), true);
    assert.match(await p.locator('#nextStepSuggestText').innerText(), /建议行动：/);
    await p.locator('#nextStepLocate').click();
    assert.equal(await p.evaluate(k => localStorage.getItem(k), key), savedBeforeHint, 'locating suggested move is read-only');

    // Terrain wheel spade badge for Witches (home = forest)
    assert.match(await p.locator('#terrainWheel [data-wheel-terrain="forest"]').innerText(), /森林[\s\S]*家园/);
    assert.match(await p.locator('#terrainWheel [data-wheel-terrain="mountains"]').innerText(), /山地[\s\S]*1铲/);
    assert.match(await p.locator('#terrainWheel [data-wheel-terrain="plains"]').innerText(), /平原[\s\S]*3铲/);

    // Hovering terrain wheel filters board hexes
    await p.locator('#terrainWheel [data-wheel-terrain="mountains"]').hover();
    assert.equal(await p.locator('#board').getAttribute('data-filter-terrain'), 'mountains');
    await p.locator('#mapTitle').hover();
    assert.equal(await p.locator('#board').getAttribute('data-filter-terrain'), null);

    // Hovering a map hex shows live coordinate & spade info
    const firstHex = await p.locator('#board .hex').first().getAttribute('data-cell');
    await p.locator('#board .hex').first().hover();
    assert.ok((await p.locator('#hexHoverInfo').innerText()).includes(firstHex));
    const shotDir = process.env.TM_WIDESCREEN_SHOT;
    if (shotDir) await fs.mkdir(shotDir, { recursive: true });

    // Verify live Final Score Projection badges on #turnOrderBar and collapsible #scoreProjBox
    assert.equal(await p.locator('#turnOrderBar .order-pill .proj-badge').count(), 5, 'every seat pill displays live projected score');
    assert.ok(await p.locator('#turnOrderBar .order-pill[data-leader="true"]').count() >= 1, 'leader crown marked on turn order bar');
    assert.equal(await p.locator('#scoreProjBox').isVisible(), false, 'score projection breakdown starts collapsed');
    await p.locator('#toggleProjBtn').click();
    assert.equal(await p.locator('#toggleProjBtn').getAttribute('aria-expanded'), 'true');
    assert.equal(await p.locator('#scoreProjBox').isVisible(), true, 'score projection breakdown expands');
    assert.equal(await p.locator('#scoreProjBox .score-proj-row').count(), 5);
    const projText = await p.locator('#scoreProjBox').innerText();
    assert.match(projText, /连通/);
    assert.match(projText, /宗教/);
    assert.match(projText, /余源/);
    if (shotDir) {
      await p.screenshot({ path: path.join(shotDir, 'widescreen-1680-score-projection.png'), fullPage: false });
    }
    await p.reload();
    assert.equal(await p.locator('#scoreProjBox').isVisible(), true, 'score projection fold state persists across reload');
    await p.locator('#toggleProjBtn').click();
    assert.equal(await p.locator('#scoreProjBox').isVisible(), false);

    // Map toolbar button toggles both left (Round) and right (Cult + Order + Action) sidebars in one click
    const toggle = p.locator('#toggleSheets');
    assert.equal(await p.locator('#roundSheet').evaluate(el => el.open), true);
    assert.equal(await p.locator('#bonusSheet').evaluate(el => el.open), true);
    assert.equal(await p.locator('#favorMarket').evaluate(el => el.open), true);
    assert.equal(await p.locator('#townSupply').evaluate(el => el.open), true);
    assert.equal(await toggle.innerText(), '收回两侧面板');
    await toggle.click();
    assert.equal(await toggle.innerText(), '展开两侧面板');
    const oneClickPanoramic = await p.evaluate(() => ({
      roundCollapsed: document.querySelector('#roundPanel').dataset.collapsed,
      railCollapsed: document.querySelector('.desk-grid').dataset.railCollapsed,
      mapW: document.querySelector('.map-section').getBoundingClientRect().width,
    }));
    assert.equal(oneClickPanoramic.roundCollapsed, 'true');
    assert.equal(oneClickPanoramic.railCollapsed, 'true');
    assert.ok(oneClickPanoramic.mapW >= 1500, 'one-click toggle retracts both sidebars for panoramic map');
    await toggle.click();
    assert.equal(await toggle.innerText(), '收回两侧面板');
    assert.equal(await p.locator('#roundPanel').getAttribute('data-collapsed'), null);
    assert.equal(await p.locator('#cultSection').getAttribute('data-collapsed'), null);
    assert.equal(await p.locator('#orderSection').getAttribute('data-collapsed'), null);
    assert.equal(await p.locator('#actionPanel').getAttribute('data-collapsed'), null);

    // Keyboard zoom shortcuts: ] zooms in, 0 resets to 100%
    await p.keyboard.press(']');
    assert.equal(await p.locator('#zoomLevel').innerText(), '150%');
    await p.keyboard.press(']');
    assert.equal(await p.locator('#zoomLevel').innerText(), '250%');
    await p.keyboard.press('0');
    assert.equal(await p.locator('#zoomLevel').innerText(), '100%');

    if (shotDir) {
      await p.screenshot({ path: path.join(shotDir, 'widescreen-1680-top.png'), fullPage: false });
      await p.screenshot({ path: path.join(shotDir, 'widescreen-1680-full.png'), fullPage: true });
    }

    // Verify Advice box inside Action Panel collapses independently without collapsing Action Panel
    const savedBeforeFolds = await p.evaluate(k => localStorage.getItem(k), key);
    await p.locator('#toggleAdviceBox').click();
    assert.equal(await p.locator('#nextStepBox').getAttribute('data-collapsed'), 'true');
    assert.equal(await p.locator('#nextStepBody').isVisible(), false, 'advice body hides independently');
    assert.equal(await p.locator('#actionPanelBody').isVisible(), true, 'action panel remains open when advice is folded');
    await p.locator('#toggleAdviceBox').click();
    assert.equal(await p.locator('#nextStepBody').isVisible(), true, 'advice body re-expands');

    // Verify Round (left), Cult (right), Order, Action, Public Actions & Tile Market retract/expand controls
    await p.locator('#toggleRoundPanel').click();
    const afterRoundFold = await p.evaluate(() => ({
      roundW: document.querySelector('#roundPanel').getBoundingClientRect().width,
      mapW: document.querySelector('.map-section').getBoundingClientRect().width,
    }));
    assert.ok(afterRoundFold.roundW <= 44, 'round panel retracts to slim left bookmark strip');
    assert.ok(afterRoundFold.mapW >= metrics.mapSection.width + 130, 'map expands leftward when round panel retracts');

    await p.locator('#toggleCultPanel').click();
    const afterCultFold = await p.evaluate(() => ({
      cultH: document.querySelector('#cultSection').getBoundingClientRect().height,
      mapW: document.querySelector('.map-section').getBoundingClientRect().width,
    }));
    assert.ok(afterCultFold.cultH <= 48, 'cult panel retracts into compact right header strip');
    assert.ok(afterCultFold.mapW >= afterRoundFold.mapW + 65, 'map expands rightward when cult panel retracts');
    assert.match(await p.locator('#cultHeadSummary').innerText(), /火\d+.*水\d+.*地\d+.*风\d+/);

    // Folding Order + Action alongside Cult snaps the entire right rail to a 40px bookmark column
    await p.locator('#toggleOrderPanel').click();
    assert.match(await p.locator('#orderModeTag').innerText(), /当前：/);
    await p.locator('#toggleActionPanel').click();
    const afterFullRailFold = await p.evaluate(() => ({
      railCollapsed: document.querySelector('.desk-grid').dataset.railCollapsed,
      actionW: document.querySelector('#actionPanel').getBoundingClientRect().width,
      mapW: document.querySelector('.map-section').getBoundingClientRect().width,
    }));
    assert.equal(afterFullRailFold.railCollapsed, 'true', 'desk-grid enters full rail-collapsed bookmark mode');
    assert.ok(afterFullRailFold.actionW <= 44, 'right rail narrows to 40px vertical bookmark column');
    assert.ok(afterFullRailFold.mapW >= 1500, 'center map expands to full panoramic width across viewport');

    await p.locator('#toggleEconomyPanel').click();
    await p.locator('#toggleMarketPanel').click();
    const afterAllFold = await p.evaluate(() => ({
      econH: document.querySelector('#economySection').getBoundingClientRect().height,
      marketH: document.querySelector('#tileMarket').getBoundingClientRect().height,
    }));
    assert.ok(afterAllFold.econH <= 50, 'public actions panel collapses vertically');
    assert.ok(afterAllFold.marketH <= 50, 'tile market panel collapses vertically');
    assert.equal(await p.evaluate(k => localStorage.getItem(k), key), savedBeforeFolds, 'folding panels never mutates game save');

    if (shotDir) {
      await p.evaluate(() => window.scrollTo(0, 0));
      await p.screenshot({ path: path.join(shotDir, 'widescreen-1680-panoramic.png'), fullPage: false });
    }

    // Reload preserves fold states; clicking a legal map hex auto-expands Action Panel
    await p.reload();
    await p.locator('#board .hex').first().waitFor();
    assert.equal(await p.locator('#roundPanel').getAttribute('data-collapsed'), 'true');
    assert.equal(await p.locator('#cultSection').getAttribute('data-collapsed'), 'true');
    assert.equal(await p.locator('#orderSection').getAttribute('data-collapsed'), 'true');
    assert.equal(await p.locator('#actionPanel').getAttribute('data-collapsed'), 'true');
    assert.equal(await p.locator('#economySection').getAttribute('data-collapsed'), 'true');
    assert.equal(await p.locator('#tileMarket').getAttribute('data-collapsed'), 'true');

    await p.locator('#board .hex.legal').first().click();
    assert.equal(await p.locator('#actionPanel').getAttribute('data-collapsed'), null, 'selecting a map hex auto-expands action panel');

    await p.locator('#roundPanel').click();
    await p.locator('#toggleCultPanel').click();
    await p.locator('#toggleOrderPanel').click();
    await p.locator('#toggleEconomyPanel').click();
    await p.locator('#toggleMarketPanel').click();
    assert.equal(await p.locator('#roundPanel').getAttribute('data-collapsed'), null);
    assert.equal(await p.locator('#cultSection').getAttribute('data-collapsed'), null);
    assert.equal(await p.locator('#orderSection').getAttribute('data-collapsed'), null);
    assert.equal(await p.locator('#economySection').getAttribute('data-collapsed'), null);
    assert.equal(await p.locator('#tileMarket').getAttribute('data-collapsed'), null);

    // Verify Multi-Slot Save Manager: manual slot save, auto-backup on new game, slot restore & TMSAVE1 code import
    const midGameActionCount = s.actions.length;
    await p.locator('#saveMgrBtn').click();
    await p.locator('#saveDialog[open]').waitFor();
    await p.locator('#saveSlotName').fill('周六女巫残局');
    await p.locator('#saveCreateBtn').click();
    assert.match(await p.locator('#saveDialogStatus').innerText(), /已保存至槽位「周六女巫残局」/);
    await p.locator('#copyCurrentCodeBtn').click();
    const exportedCode = await p.locator('#saveCodeInput').inputValue();
    assert.match(exportedCode, /^TMSAVE1:/, 'generates compact UTF-8 Base64 save code');
    await p.locator('#closeSaveDialog').click();

    // Start a new classic game (overwriting active board) -> triggers automatic backup of unfinished game
    await p.locator('#newClassic').click();
    await p.locator('#localDialog[open]').waitFor();
    await p.locator('#startLocal').click();
    assert.notEqual(await p.locator('#moves').innerText(), '行动 ' + midGameActionCount);

    // Re-open Save Manager: verify both [自动备份] and manual slot exist, reject corrupt code, then restore slot
    await p.locator('#saveMgrBtn').click();
    await p.locator('#saveDialog[open]').waitFor();
    assert.equal(await p.locator('#saveSlotList .save-slot-item[data-auto="true"]').count(), 1, 'unfinished game auto-backed up before new game');
    assert.ok((await p.locator('#saveSlotList').innerText()).includes('周六女巫残局'));
    if (shotDir) {
      await p.locator('#saveDialog').screenshot({ path: path.join(shotDir, 'save-manager-dialog.png') });
    }
    await p.locator('#saveCodeInput').fill('TMSAVE1:corrupted-payload!!!');
    await p.locator('#loadCodeBtn').click();
    assert.equal(await p.locator('#saveDialogStatus').getAttribute('data-error'), 'true', 'corrupt save code rejected safely');

    await p.locator('#saveSlotList .save-slot-item').filter({ hasText: '周六女巫残局' }).locator('.save-btn-load').click();
    await p.locator('#saveDialog').waitFor({ state: 'hidden' });
    assert.equal(await p.locator('#moves').innerText(), '行动 ' + midGameActionCount, 'manual slot restores exact mid-game progress');
    assert.match(await p.locator('#scenarioTag').innerText(), /113005/);

    // Also verify pasting TMSAVE1 code restores cleanly after starting another game
    await p.locator('#restart').click();
    assert.notEqual(await p.locator('#moves').innerText(), '行动 ' + midGameActionCount);
    await p.locator('#saveMgrBtn').click();
    await p.locator('#saveCodeInput').fill(exportedCode);
    await p.locator('#loadCodeBtn').click();
    await p.locator('#saveDialog').waitFor({ state: 'hidden' });
    assert.equal(await p.locator('#moves').innerText(), '行动 ' + midGameActionCount, 'pasted TMSAVE1 code restores exact mid-game progress');

    // Verify #riverVariantField exposes Special Landscape & Ship-vs-Paid Dwelling in #riverPlanner
    let sl = g.initial(['auren', 'mermaids'], 'classic-base-draw', 7, 'v3', { landscapes: true });
    while (sl.setup) {
      const opts = g.options(sl);
      const pick = sl.phase === 'setup-bonus' && sl.active === 'auren'
        ? (opts.find(o => o.cmd.id === 'bonus-spade') || opts[0])
        : opts[0];
      sl = g.dispatch(sl, pick.cmd);
    }
    while (sl.active !== 'auren') sl = g.dispatch(sl, g.computer(sl, 'easy'), g.actor(sl));
    const spLandPlan = g.plans(sl, 'bonus-spade').find(pl => pl.cmd.landscape);
    assert.ok(spLandPlan, 'auren should have a bonus-spade special landscape plan');
    await p.evaluate(([k, data]) => localStorage.setItem(k, JSON.stringify(data)), [
      key,
      { difficulty: 'standard', human: 'auren', humans: ['auren'], botLevels: { mermaids: 'standard' }, game: g.encode(sl) },
    ]);
    await p.reload();
    await p.locator('#bonusSpade').click();
    await p.locator('#riverPrimary').selectOption(spLandPlan.cmd.cell);
    await p.locator('#riverTerrain').selectOption('forest');
    assert.equal(await p.locator('#riverVariantField').isVisible(), true, 'variant selector shown for normal vs special landscape');
    const landIdx = await p.locator('#riverVariant option').evaluateAll(opts => opts.findIndex(o => o.textContent.includes('铺设')));
    assert.ok(landIdx >= 0);
    await p.locator('#riverVariant').selectOption({ index: landIdx });
    assert.equal(await p.locator('#perform').innerText(), '确认铺设');
    assert.equal(await p.locator('#sfxToggleBtn').getAttribute('aria-pressed'), 'true');
    assert.equal(await p.locator('#bgmToggleBtn').getAttribute('aria-pressed'), 'true');
    await p.locator('#bgmToggleBtn').click();
    assert.equal(await p.locator('#bgmToggleBtn').getAttribute('aria-pressed'), 'false');
    await p.locator('#bgmToggleBtn').click();
    assert.equal(await p.locator('#bgmToggleBtn').getAttribute('aria-pressed'), 'true');
    await p.locator('#sfxToggleBtn').click();
    assert.equal(await p.locator('#sfxToggleBtn').getAttribute('aria-pressed'), 'false');
    await p.locator('#sfxToggleBtn').click();
    assert.equal(await p.locator('#sfxToggleBtn').getAttribute('aria-pressed'), 'true');

    await p.locator('#perform').click();
    assert.ok(await p.locator('#board .fx-burst-group .fx-hex-ring').count() >= 1, 'hex burst ring spawns on action');
    assert.ok(await p.locator('#board .fx-burst-group .fx-spark').count() >= 6, 'radial sparks spawn on action');
    assert.ok(await p.locator('#fxOverlay .fx-float-badge').count() >= 1, 'floating callout badge spawns on action');
    if (shotDir) {
      await p.screenshot({ path: path.join(shotDir, 'widescreen-1680-fx-burst.png'), fullPage: false });
    }
    const afterLand = g.decode(JSON.parse(await p.evaluate(k => localStorage.getItem(k), key)).game);
    assert.equal(afterLand.board.find(h => h.id === spLandPlan.cmd.cell).building, 'landscape');

    // Verify AI Speed Selector (normal -> slow -> fast -> paused), Single-Step (#botStepBtn), Map AI Spotlight & Digest, and Leech Source
    let paceGame = g.initial(['witches', 'engineers', 'desert'], 'classic-base-draw', 314, 'v3');
    while (paceGame.setup) paceGame = g.dispatch(paceGame, g.computer(paceGame, 'standard'), g.actor(paceGame));
    while (g.actor(paceGame) !== 'witches' || paceGame.phase !== 'action') {
      paceGame = g.dispatch(paceGame, g.computer(paceGame, 'standard'), g.actor(paceGame));
    }
    await p.evaluate(([k, data]) => localStorage.setItem(k, JSON.stringify(data)), [
      key,
      { difficulty: 'standard', human: 'witches', humans: ['witches'], botLevels: { engineers: 'standard', desert: 'standard' }, game: g.encode(paceGame) },
    ]);
    await p.reload();
    assert.equal(await p.locator('#botSpeedBtn').getAttribute('data-speed'), 'normal');
    assert.equal(await p.locator('#botStepBtn').isVisible(), false);
    await p.locator('#botSpeedBtn').click();
    assert.equal(await p.locator('#botSpeedBtn').getAttribute('data-speed'), 'slow');
    await p.locator('#botSpeedBtn').click();
    assert.equal(await p.locator('#botSpeedBtn').getAttribute('data-speed'), 'fast');
    await p.locator('#botSpeedBtn').click();
    assert.equal(await p.locator('#botSpeedBtn').getAttribute('data-speed'), 'paused');
    assert.equal(await p.locator('#botStepBtn').isVisible(), true);

    // Human performs an enabled public power action so turn passes straight to engineers (AI), which must pause instead of rushing
    const actionsBeforeHuman = paceGame.actions.length;
    await p.locator('#publicPowers .power-slot:not(:disabled)').first().click();
    await p.waitForTimeout(350);
    assert.equal(await p.locator('#moves').innerText(), '行动 ' + (actionsBeforeHuman + 1), 'AI stays paused until human steps');
    assert.match(await p.locator('#saveStatus').innerText(), /电脑已暂停/);
    assert.equal(await p.locator('#botStepBtn').isDisabled(), false);

    // Click #botStepBtn once -> executes strictly one AI move and pauses again
    await p.locator('#botStepBtn').click();
    await p.waitForFunction(expected => document.querySelector('#moves')?.textContent === '行动 ' + expected, actionsBeforeHuman + 2);
    await p.waitForTimeout(250);
    assert.equal(await p.locator('#moves').innerText(), '行动 ' + (actionsBeforeHuman + 2), 'single-step advances only one AI turn');
    let curActionNum = actionsBeforeHuman + 2;
    for (let extra = 0; extra < 4 && (await p.locator('#board [data-ai-spot="true"]').count()) === 0 && !(await p.locator('#botStepBtn').isDisabled()); extra++) {
      curActionNum++;
      await p.locator('#botStepBtn').click();
      await p.waitForFunction(expected => document.querySelector('#moves')?.textContent === '行动 ' + expected, curActionNum);
    }
    assert.ok(await p.locator('#board [data-ai-spot="true"]').count() >= 1, 'map spotlight ring marks hex touched by AI');
    assert.equal(await p.locator('#botDigestBox').isVisible(), true, 'recent AI digest box appears after AI move');
    assert.ok(await p.locator('#botDigestList .bot-digest-item').count() >= 1);
    if (shotDir) {
      await p.screenshot({ path: path.join(shotDir, 'widescreen-1680-ai-paused-digest.png'), fullPage: false });
    }

    // Switch back from paused -> normal, then test leech source highlight (data-leech-source + 来源 prompt)
    await p.locator('#botSpeedBtn').click();
    assert.equal(await p.locator('#botSpeedBtn').getAttribute('data-speed'), 'normal');
    assert.equal(await p.locator('#botStepBtn').isVisible(), false);

    // Find a state where witches has a leech offer with s.offer.cell
    let offerGame = g.initial(['engineers', 'witches'], 'classic-base-draw', 12, 'v3');
    let offerGuard = 0;
    while (offerGuard++ < 300 && !(offerGame.phase === 'offer' && g.actor(offerGame) === 'witches' && offerGame.offer?.cell)) {
      offerGame = g.dispatch(offerGame, g.computer(offerGame, 'standard'), g.actor(offerGame));
    }
    assert.equal(offerGame.phase, 'offer');
    assert.ok(offerGame.offer?.cell);
    await p.evaluate(([k, data]) => {
      localStorage.removeItem(k + '.botspeed');
      localStorage.setItem(k, JSON.stringify(data));
    }, [
      key,
      { difficulty: 'standard', human: 'witches', humans: ['witches'], botLevels: { engineers: 'standard' }, game: g.encode(offerGame) },
    ]);
    await p.reload();
    assert.equal(await p.locator('#board [data-leech-source="true"]').getAttribute('data-cell'), offerGame.offer.cell, 'leech source hex highlighted on map');
    assert.match(await p.locator('#actionDetail').innerText(), /来源：「/);
    assert.match(await p.locator('#nextStepGuide').innerText(), /来源：「/);
    if (shotDir) {
      await p.screenshot({ path: path.join(shotDir, 'widescreen-1680-leech-source.png'), fullPage: false });
    }

    // Verify LAN HTTP server (host.cjs publicFiles) serves tabletop-fx.js with 200 OK & works even under Windows reducedMotion
    const { startRoom } = require(path.join(root, 'lan/host.cjs'));
    const room = await startRoom({ bind: '127.0.0.1', port: 0, gameRoot: root });
    try {
      const httpCtx = await b.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
      const hp = await httpCtx.newPage();
      const failedUrls = [];
      hp.on('response', r => { if (r.status() >= 400) failedUrls.push(r.status() + ':' + r.url()); });
      hp.on('pageerror', e => errors.push(e.message));
      await hp.goto(room.localUrl);
      await hp.locator('#lanDialog[open]').waitFor();
      await hp.locator('#closeRoom').click();
      await hp.locator('#modeLocal').click();
      assert.equal(await hp.evaluate(() => typeof window.FrontierFX?.notifyRender), 'function', 'FrontierFX loaded over HTTP');
      await hp.locator('#board .hex.legal').first().click();
      assert.ok(await hp.locator('#board .fx-burst-group').count() >= 1, 'hex selection FX runs even when OS reducedMotion is set');
      assert.deepEqual(failedUrls, [], 'zero 404s on HTTP server');
      await httpCtx.close();
    } finally {
      await room.close();
    }

    assert.deepEqual(errors, []);
  } finally {
    await b.close();
  }
});
