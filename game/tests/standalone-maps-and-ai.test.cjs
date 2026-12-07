'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const game = require('../slices/frontier-v2/model.js');
const seaMap = require('../slices/frontier-v2/merchants-map.js');
const llmBot = require('../slices/frontier-v2/llm-bot.js');

test('allMaps exposes 5 maps while preserving legacy fireIceMaps and difficulties invariants', () => {
  assert.deepEqual(game.allMaps, ['original', 'revised', 'fire-ice', 'lakes', 'fjords']);
  assert.deepEqual(game.fireIceMaps, ['original', 'revised', 'fire-ice']);
  assert.deepEqual(game.difficulties, ['easy', 'standard', 'hard']);
});

test('classic-base-draw supports all 5 standalone maps without requiring Merchants while keeping default saves v14-v19', () => {
  const sDefault = game.initial(['witches', 'dwarves'], 'classic-base-draw', 42, 'v3');
  assert.equal(sDefault.customMap, undefined);
  assert.equal(sDefault.fleet, undefined);
  assert.equal(sDefault.players.dwarves.vp, 20);
  assert.equal(JSON.parse(game.encode(sDefault)).version, 19);

  const sExplicitOrig = game.initial(['witches', 'dwarves'], 'classic-base-draw', 42, 'v3', { map: 'original' });
  assert.equal(sExplicitOrig.customMap, undefined);
  assert.equal(JSON.parse(game.encode(sExplicitOrig)).version, 19);

  for (const mapKey of ['revised', 'fire-ice', 'lakes', 'fjords']) {
    const s = game.initial(['witches', 'dwarves', 'prospectors'], 'classic-base-draw', 108, 'v3', { map: mapKey });
    assert.equal(s.customMap, mapKey);
    assert.equal(s.fleet, undefined);
    assert.equal(s.merchants, undefined);
    assert.equal(s.board.length, mapKey === 'fire-ice' || mapKey === 'lakes' ? 112 : 113);
    assert.equal(s.players.witches.vp, seaMap.startVP(mapKey, 'witches'));
    assert.equal(s.players.dwarves.vp, seaMap.startVP(mapKey, 'dwarves'));
    assert.equal(s.players.prospectors.vp, 20);
    assert.equal(s.bridgeSites.length, seaMap.bridgeSites(mapKey).length);
    const encoded = game.encode(s);
    const parsed = JSON.parse(encoded);
    assert.equal(parsed.version, 25);
    assert.equal(parsed.settings.map, mapKey);
    assert.deepEqual(game.decode(encoded), s);
  }
});

test('fire-ice supports standalone lakes and fjords maps with B03/B04 starting VP while keeping classic 3 maps v20', () => {
  const sFi = game.initial(['yetis', 'dwarves'], 'fire-ice', 55, 'v3', {
    map: 'fire-ice', final: 'outposts', variableOrder: true, startTerrains: { yetis: 'forest' }
  });
  assert.equal(JSON.parse(game.encode(sFi)).version, 20);

  for (const mapKey of ['lakes', 'fjords']) {
    const s = game.initial(['yetis', 'dwarves', 'riverwalkers'], 'fire-ice', 77, 'v3', {
      map: mapKey, final: 'distance', variableOrder: true,
      startTerrains: { yetis: 'forest', riverwalkers: 'plains' }
    });
    assert.equal(s.fleet, undefined);
    assert.equal(s.fireIce.map, mapKey);
    assert.equal(s.players.yetis.vp, seaMap.startVP(mapKey, 'yetis'));
    assert.equal(s.players.dwarves.vp, seaMap.startVP(mapKey, 'dwarves'));
    assert.equal(s.players.riverwalkers.vp, seaMap.startVP(mapKey, 'riverwalkers'));
    const encoded = game.encode(s);
    assert.equal(JSON.parse(encoded).version, 25);
    assert.deepEqual(game.decode(encoded), s);
  }
});

test('FrontierLlmBot parses valid JSON/fenced choices, falls back to Hard AI on invalid/HTTP/timeout, and leaks zero secrets', async () => {
  let s = game.initial(['witches', 'engineers'], 'classic-base-draw', 99, 'v3', { map: 'fjords' });
  while (s.setup) s = game.dispatch(s, game.computer(s, 'hard'));
  assert.equal(s.phase, 'action');

  const legal = llmBot.collectLegalMoves(s, game);
  assert.ok(legal.length >= 3);
  const pickIdx = Math.min(2, legal.length - 1);

  // 1. Clean JSON choice
  const okRes = await llmBot.chooseAsync(
    s,
    { enabled: true, endpoint: 'https://mock.local/v1/chat/completions', apiKey: 'sk-test-secret-999', model: 'mock-gpt' },
    game,
    async (_url, init) => {
      assert.equal(init.headers.Authorization, 'Bearer sk-test-secret-999');
      return {
        ok: true,
        status: 200,
        json: async () => ({ choices: [{ message: { content: JSON.stringify({ choice: pickIdx, reason: '扩张河岸据点' }) } }] })
      };
    }
  );
  assert.equal(okRes.source, 'llm');
  assert.equal(okRes.index, pickIdx);
  assert.equal(okRes.reason, '扩张河岸据点');
  assert.deepEqual(okRes.cmd, legal[pickIdx].cmd);
  const next = game.dispatch(s, okRes.cmd);
  assert.ok(!game.encode(next).includes('sk-test-secret-999'));

  // 2. Markdown-fenced JSON
  const fencedRes = await llmBot.chooseAsync(
    s,
    { enabled: true, endpoint: 'https://mock.local/v1/chat/completions', model: 'mock-gpt' },
    game,
    async () => ({
      ok: true,
      status: 200,
      json: async () => ({ choices: [{ message: { content: '```json\n{"choice": 0, "reason": "稳健推进"}\n```' } }] })
    })
  );
  assert.equal(fencedRes.source, 'llm');
  assert.equal(fencedRes.index, 0);

  // 3. Out-of-bounds index falls back to Hard AI
  const expectedHard = game.computer(s, 'hard');
  const oobRes = await llmBot.chooseAsync(
    s,
    { enabled: true, endpoint: 'https://mock.local/v1/chat/completions', model: 'mock-gpt' },
    game,
    async () => ({
      ok: true,
      status: 200,
      json: async () => ({ choices: [{ message: { content: '{"choice": 99999}' } }] })
    })
  );
  assert.equal(oobRes.source, 'fallback-hard');
  assert.deepEqual(oobRes.cmd, expectedHard);

  // 4. HTTP 500 falls back to Hard AI
  const httpErrRes = await llmBot.chooseAsync(
    s,
    { enabled: true, endpoint: 'https://mock.local/v1/chat/completions', model: 'mock-gpt' },
    game,
    async () => ({ ok: false, status: 500, json: async () => ({}) })
  );
  assert.equal(httpErrRes.source, 'fallback-hard');
  assert.equal(httpErrRes.error, 'HTTP 500');
  assert.deepEqual(httpErrRes.cmd, expectedHard);

  // 5. Timeout falls back to Hard AI via AbortController
  const timeoutRes = await llmBot.chooseAsync(
    s,
    { enabled: true, endpoint: 'https://mock.local/v1/chat/completions', model: 'mock-gpt', timeoutMs: 1000 },
    game,
    (_url, init) => new Promise((_resolve, reject) => {
      init.signal.addEventListener('abort', () => {
        const err = new Error('The operation was aborted');
        err.name = 'AbortError';
        reject(err);
      });
    })
  );
  assert.equal(timeoutRes.source, 'fallback-hard');
  assert.equal(timeoutRes.error, '请求超时');
  assert.deepEqual(timeoutRes.cmd, expectedHard);

  // 6. Ping helper
  const pingOk = await llmBot.ping(
    { endpoint: 'https://mock.local/v1/chat/completions', model: 'mock-gpt' },
    async () => ({ ok: true, status: 200, json: async () => ({ choices: [{ message: { content: '{"choice":0}' } }] }) })
  );
  assert.equal(pingOk.ok, true);
});

test('enhanced Hard AI completes full 6-round standalone-map matches with Special Landscapes and 20 Fan Factions', () => {
  const scenarios = [
    {
      seats: ['enlightened', 'prospectors', 'goblins', 'atlanteans'],
      mode: 'classic-base-draw',
      seed: 314,
      settings: { map: 'fjords', landscapes: true, fanFactions: true }
    },
    {
      seats: ['geologists', 'kingdom-of-ember', 'selkies', 'witches'],
      mode: 'fire-ice',
      seed: 628,
      settings: { map: 'lakes', final: 'settlements', variableOrder: true, landscapes: true, fanFactions: true }
    }
  ];
  for (const cfg of scenarios) {
    let s = game.initial(cfg.seats, cfg.mode, cfg.seed, 'v3', cfg.settings);
    let guard = 0;
    while (s.phase !== 'done') {
      assert.ok(++guard < 1600, `${cfg.mode} exceeded step guard at ${s.phase}`);
      const cmd = game.computer(s, 'hard');
      assert.ok(cmd, `${cfg.mode} missing hard move for ${game.actor(s)} in ${s.phase}`);
      s = game.dispatch(s, cmd);
    }
    assert.equal(s.round, 6);
    assert.ok(s.finalScore);
    const encoded = game.encode(s);
    assert.equal(JSON.parse(encoded).version, 25);
    assert.deepEqual(game.decode(encoded), s);
  }
});
