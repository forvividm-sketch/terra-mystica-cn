'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const root = path.resolve(__dirname, '..');
const game = require('../slices/frontier-v2/model.js');
const { startRoom } = require('../lan/host.cjs');

let chromium;
try {
  ({ chromium } = require('playwright'));
} catch (e) {
  if (e.code !== 'MODULE_NOT_FOUND' || !process.env.APPDATA) throw e;
  ({ chromium } = require(path.join(process.env.APPDATA, 'npm/node_modules/playwright')));
}

const SAVE_KEY = 'tm.frontier.v2';
const LLM_KEY = 'tm.frontier.llm.v1';

async function checkLayoutAndImages(page) {
  const noOverflow = await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1);
  assert.ok(noOverflow, 'horizontal overflow detected');
  const broken = await page.locator('img:visible').evaluateAll(async list =>
    (await Promise.all(list.map(async i => {
      try {
        await i.decode();
        return i.naturalWidth ? '' : i.src;
      } catch {
        return i.src;
      }
    }))).filter(Boolean)
  );
  assert.deepEqual(broken, []);
}

async function testLocalStandaloneMapsAndLlm(browser) {
  const context = await browser.newContext({ viewport: { width: 1600, height: 960 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', err => errors.push(err.message));
  page.on('dialog', d => d.accept());
  page.setDefaultTimeout(15000);

  // Install a deterministic mock fetch before page scripts run so LLM ping & move decisions work offline.
  await page.addInitScript(() => {
    window.__llmCalls = [];
    const realFetch = window.fetch?.bind(window);
    window.fetch = async (url, init) => {
      const target = String(url);
      if (target.startsWith('https://mock-llm.local/')) {
        const body = JSON.parse(init?.body || '{}');
        window.__llmCalls.push({ url: target, auth: init?.headers?.Authorization || '', model: body.model });
        return new Response(
          JSON.stringify({ choices: [{ message: { content: '{"choice": 0, "reason": "模拟大模型首步落子"}' } }] }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return realFetch ? realFetch(url, init) : Promise.reject(new Error('offline'));
    };
  });

  try {
    await page.goto(pathToFileURL(path.join(root, 'slices/frontier-v2/index.html')).href);
    await checkLayoutAndImages(page);

    // 1. Verify standalone 5 maps in classic-base-draw AND fire-ice
    await page.locator('#newClassic').click();
    await page.locator('#localDialog[open]').waitFor();
    assert.equal(await page.locator('#localBaseMap:visible').count(), 1);
    assert.deepEqual(
      await page.locator('#localBaseMap option').evaluateAll(opts => opts.map(o => o.value)),
      ['original', 'revised', 'fire-ice', 'lakes', 'fjords']
    );

    await page.locator('#localScenario').selectOption('fire-ice');
    assert.equal(await page.locator('#localBaseMap:visible').count(), 0);
    assert.deepEqual(
      await page.locator('#localFiMap option').evaluateAll(opts => opts.map(o => o.value)),
      ['original', 'revised', 'fire-ice', 'lakes', 'fjords']
    );

    // Switch back to classic-base-draw, choose standalone 'lakes' map, set computer seat to 'hard'
    await page.locator('#localScenario').selectOption('classic-base-draw');
    await page.locator('#localBaseMap').selectOption('lakes');
    await page.locator('#localSeed').fill('88');
    await page.locator('[data-local-seat="engineers"]').selectOption('hard');
    await page.locator('#startLocal').click();

    await page.locator('#scenarioTag').filter({ hasText: '湖区地图' }).waitFor();
    assert.equal(await page.locator('#board .hex').count(), 112);
    // Canals should NOT render when Merchants is off
    assert.equal(await page.locator('#board .canal-link').count(), 0);

    // 2. Configure LLM AI via #llmDialog
    await page.locator('#llmConfigBtn').click();
    await page.locator('#llmDialog[open]').waitFor();
    await page.locator('#llmEnabled').check();
    await page.locator('#llmEndpoint').fill('https://mock-llm.local/v1/chat/completions');
    await page.locator('#llmApiKey').fill('sk-browser-secret-token');
    await page.locator('#llmModel').fill('deepseek-chat');
    await page.locator('#llmTestBtn').click();
    await page.locator('#llmStatus').filter({ hasText: '连接成功' }).waitFor();
    await page.locator('#llmSaveBtn').click();

    assert.equal(await page.locator('#llmConfigBtn').getAttribute('data-llm-active'), 'true');

    // Place Witches' first setup dwelling -> triggers Engineers (Hard AI + LLM enabled) setup dwelling via mock LLM!
    await page.locator('#board .hex.legal').first().click();
    await page.locator('#perform').click();

    await page.waitForFunction(() => (window.__llmCalls?.length || 0) >= 1);
    await page.locator('#saveStatus').filter({ hasText: '模拟大模型首步落子' }).waitFor();

    const calls = await page.evaluate(() => window.__llmCalls);
    assert.ok(calls.length >= 1);
    assert.equal(calls[0].auth, 'Bearer sk-browser-secret-token');
    assert.equal(calls[0].model, 'deepseek-chat');

    // Verify API key is stored ONLY in LLM_KEY and NEVER in game save SAVE_KEY
    const savedPacket = await page.evaluate(k => localStorage.getItem(k), SAVE_KEY);
    assert.ok(savedPacket && !savedPacket.includes('sk-browser-secret-token'));
    const savedLlm = await page.evaluate(k => JSON.parse(localStorage.getItem(k)), LLM_KEY);
    assert.equal(savedLlm.enabled, true);
    assert.equal(savedLlm.model, 'deepseek-chat');

    // Check 320px responsive layout with the new #llmConfigBtn
    await page.setViewportSize({ width: 320, height: 800 });
    await checkLayoutAndImages(page);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
}

async function testLanStandaloneMap(browser) {
  const room = await startRoom({ bind: '127.0.0.1', port: 0, gameRoot: root });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', err => errors.push(err.message));
  page.on('dialog', d => d.accept());
  page.setDefaultTimeout(15000);

  async function ui(ep, click) {
    const wait = page.waitForResponse(r => new URL(r.url()).pathname === '/api/' + ep && r.request().method() === 'POST');
    const [r] = await Promise.all([wait, click()]);
    const data = await r.json();
    assert.equal(r.status(), 200, data.error);
    return data;
  }

  try {
    await page.goto(room.localUrl);
    await page.locator('#lanDialog[open]').waitFor();
    await ui('host', () => page.locator('#hostRoom').click());
    await ui('config', () => page.locator('[data-seat="engineers"]').selectOption('closed'));
    await page.locator('#roomScenario').selectOption('classic-base-draw');
    await page.locator('#roomBaseMap').selectOption('fjords');
    await page.locator('#roomSeed').fill('77');
    const snap = await ui('start', () => page.locator('#startRoom').click());
    assert.equal(snap.state.customMap, 'fjords');
    assert.equal(snap.state.players.witches.vp, 15);
    await page.locator('#scenarioTag').filter({ hasText: '峡湾地图' }).waitFor();
    await checkLayoutAndImages(page);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
    await room.close();
  }
}

(async () => {
  const browser = await chromium.launch();
  try {
    await testLocalStandaloneMapsAndLlm(browser);
    await testLanStandaloneMap(browser);
    console.log('PASS standalone 5-map selection in Classic/Fire-Ice + LLM AI adapter + 320px/1600px layout & LAN sync.');
  } finally {
    await browser.close();
  }
})().catch(err => {
  console.error(err);
  process.exitCode = 1;
});
