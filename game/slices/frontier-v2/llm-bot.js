(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.FrontierLlmBot = factory();
  }
})(globalThis, function () {
  'use strict';

  const STORAGE_KEY = 'tm.frontier.llm.v1';

  function defaultConfig() {
    return {
      enabled: false,
      endpoint: 'https://api.openai.com/v1/chat/completions',
      apiKey: '',
      model: 'gpt-4o-mini',
      timeoutMs: 12000,
      temperature: 0.2
    };
  }

  function normalizeConfig(raw = {}) {
    const base = defaultConfig();
    const timeout = Number(raw.timeoutMs);
    const temp = Number(raw.temperature);
    return {
      enabled: raw.enabled === true,
      endpoint: typeof raw.endpoint === 'string' && raw.endpoint.trim() ? raw.endpoint.trim() : base.endpoint,
      apiKey: typeof raw.apiKey === 'string' ? raw.apiKey.trim() : '',
      model: typeof raw.model === 'string' && raw.model.trim() ? raw.model.trim() : base.model,
      timeoutMs: Number.isFinite(timeout) ? Math.min(60000, Math.max(1000, Math.round(timeout))) : base.timeoutMs,
      temperature: Number.isFinite(temp) ? Math.min(1.5, Math.max(0, temp)) : base.temperature
    };
  }

  function cmdKey(cmd) {
    if (!cmd || typeof cmd !== 'object') return '';
    return Object.keys(cmd).sort().map(k => k + '=' + String(cmd[k])).join(';');
  }

  function collectLegalMoves(s, game) {
    const base = game.options(s) || [];
    const extra = [];
    if (s.phase === 'action' && typeof game.spatial === 'function' && typeof game.plans === 'function') {
      for (const slot of game.spatial(s)) {
        if (!slot.legal) continue;
        for (const plan of game.plans(s, slot.id)) {
          if (plan.cmd?.take === false) continue;
          extra.push({
            cmd: plan.cmd,
            label: slot.label + ' · ' + plan.label,
            detail: plan.detail,
            ...(plan.cell ? { cell: plan.cell } : {})
          });
        }
      }
    }
    const all = [...base, ...extra];
    const seen = new Set();
    const deduped = [];
    for (const item of all) {
      const k = cmdKey(item.cmd);
      if (!k || seen.has(k)) continue;
      seen.add(k);
      deduped.push(item);
    }
    if (deduped.length <= 64) return deduped;

    // Keep prompt compact on huge branching turns while always retaining Hard AI's recommendation & Pass.
    const hardCmd = game.computer(s, 'hard');
    const hardK = cmdKey(hardCmd);
    const kept = [];
    const used = new Set();
    const pushItem = it => {
      if (!it) return;
      const k = cmdKey(it.cmd);
      if (used.has(k)) return;
      used.add(k);
      kept.push(it);
    };
    pushItem(deduped.find(o => cmdKey(o.cmd) === hardK));
    for (const o of deduped) {
      if (['stronghold', 'sanctuary', 'temple', 'upgrade', 'shipyard', 'build', 'selkies-river', 'ember-lava-start', 'send-priest', 'shipping', 'dig-rate', 'pass'].includes(o.cmd.type)) {
        pushItem(o);
        if (kept.length >= 56) break;
      }
    }
    for (const o of deduped) {
      if (kept.length >= 64) break;
      pushItem(o);
    }
    return kept;
  }

  function summarizeState(s, who, legalOptions, game) {
    const players = {};
    for (const id of s.order) {
      const p = s.players[id];
      const own = s.board.filter(h => h.owner === id && h.building);
      players[id] = {
        name: game.factions[id]?.name || id,
        vp: p.vp,
        coins: p.coins,
        workers: p.workers,
        priests: p.priests,
        bowls: p.bowls,
        cult: p.cult,
        shipping: p.shipping,
        digRate: p.digRate,
        passed: !!p.passed,
        favors: p.favors || [],
        structures: own.map(h => h.id + ':' + h.building + (h.pieceSlot ? '(' + h.pieceSlot + ')' : '')),
        ...(p.pyro !== undefined ? { pyro: p.pyro } : {}),
        ...(p.rocks ? { ringTerrain: p.ringTerrain, rocks: p.rocks } : {}),
        ...(p.changelingTerrains ? { changelingTerrains: p.changelingTerrains } : {}),
        ...(p.chashTrack !== undefined ? { chashTrack: p.chashTrack } : {}),
        ...(p.lamps !== undefined ? { lamps: p.lamps } : {}),
        ...(p.treasures !== undefined ? { treasures: p.treasures } : {})
      };
    }
    return {
      scenario: s.scenario || 'classic-base-draw',
      map: s.fireIce?.map || s.customMap || 'original',
      round: s.round,
      phase: s.phase,
      roundTile: s.roundTiles?.[s.round - 1] || null,
      finalTile: s.fireIce?.final || null,
      actingSeat: who,
      actingFaction: game.factions[who]?.name || who,
      players,
      options: legalOptions.map((o, index) => ({
        index,
        label: o.label,
        detail: o.detail,
        cmd: o.cmd
      }))
    };
  }

  function buildMessages(s, who, legalOptions, game) {
    const summary = summarizeState(s, who, legalOptions, game);
    return [
      {
        role: 'system',
        content: 'You are an expert Terra Mystica (神秘大地) AI player. Choose strictly ONE legal move from `options` by index. Respond ONLY with a compact JSON object: {"choice": <integer index>, "reason": "<short Chinese tactical note under 25 chars>"}.'
      },
      {
        role: 'user',
        content: JSON.stringify(summary)
      }
    ];
  }

  function parseDecision(rawText, legalOptions) {
    if (typeof rawText !== 'string' || !rawText.trim()) {
      return { ok: false, error: '大模型返回内容为空。' };
    }
    const text = rawText.trim();
    const candidates = [];
    const fence = /```(?:json)?\s*([\s\S]*?)```/i.exec(text);
    if (fence) candidates.push(fence[1].trim());
    const braceStart = text.indexOf('{');
    const braceEnd = text.lastIndexOf('}');
    if (braceStart >= 0 && braceEnd > braceStart) {
      candidates.push(text.slice(braceStart, braceEnd + 1));
    }
    candidates.push(text);

    for (const snippet of candidates) {
      try {
        const parsed = JSON.parse(snippet);
        if (typeof parsed === 'number' && Number.isInteger(parsed) && parsed >= 0 && parsed < legalOptions.length) {
          return { ok: true, index: parsed, cmd: legalOptions[parsed].cmd, reason: '' };
        }
        if (parsed && typeof parsed === 'object') {
          const idx = parsed.choice ?? parsed.index ?? parsed.actionIndex;
          if (Number.isInteger(idx) && idx >= 0 && idx < legalOptions.length) {
            return {
              ok: true,
              index: idx,
              cmd: legalOptions[idx].cmd,
              reason: typeof parsed.reason === 'string' ? parsed.reason.slice(0, 60) : ''
            };
          }
          if (parsed.cmd && typeof parsed.cmd === 'object') {
            const targetKey = cmdKey(parsed.cmd);
            const foundIdx = legalOptions.findIndex(o => cmdKey(o.cmd) === targetKey);
            if (foundIdx >= 0) {
              return {
                ok: true,
                index: foundIdx,
                cmd: legalOptions[foundIdx].cmd,
                reason: typeof parsed.reason === 'string' ? parsed.reason.slice(0, 60) : ''
              };
            }
          }
        }
      } catch {
        // Try next extraction candidate
      }
    }

    const intMatch = /^\s*(\d+)\s*$/.exec(text);
    if (intMatch) {
      const idx = Number(intMatch[1]);
      if (Number.isInteger(idx) && idx >= 0 && idx < legalOptions.length) {
        return { ok: true, index: idx, cmd: legalOptions[idx].cmd, reason: '' };
      }
    }
    return { ok: false, error: '大模型输出未匹配合法行动索引。' };
  }

  async function chooseAsync(s, rawConfig, game, fetchImpl = globalThis.fetch) {
    const who = game.actor(s);
    if (!who || s.phase === 'done') return { cmd: null, source: 'none' };
    const fallbackCmd = game.computer(s, 'hard');
    const legalOptions = collectLegalMoves(s, game);
    if (legalOptions.length <= 1) {
      return { cmd: legalOptions[0]?.cmd || fallbackCmd, source: 'trivial', reason: '' };
    }
    const cfg = normalizeConfig(rawConfig);
    if (!cfg.enabled || !cfg.endpoint || typeof fetchImpl !== 'function') {
      return { cmd: fallbackCmd, source: 'hard', reason: '' };
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), cfg.timeoutMs);
    try {
      const headers = { 'Content-Type': 'application/json' };
      if (cfg.apiKey) headers.Authorization = 'Bearer ' + cfg.apiKey;
      const body = JSON.stringify({
        model: cfg.model,
        temperature: cfg.temperature,
        messages: buildMessages(s, who, legalOptions, game)
      });
      const res = await fetchImpl(cfg.endpoint, {
        method: 'POST',
        headers,
        body,
        signal: controller.signal
      });
      if (!res || !res.ok) {
        throw Error('HTTP ' + (res?.status || 'ERR'));
      }
      const data = await res.json();
      const content = data?.choices?.[0]?.message?.content ?? data?.content ?? '';
      const parsed = parseDecision(content, legalOptions);
      if (!parsed.ok) throw Error(parsed.error);
      return {
        cmd: parsed.cmd,
        index: parsed.index,
        source: 'llm',
        reason: parsed.reason
      };
    } catch (err) {
      return {
        cmd: fallbackCmd,
        source: 'fallback-hard',
        error: err?.name === 'AbortError' ? '请求超时' : (err?.message || '请求失败')
      };
    } finally {
      clearTimeout(timer);
    }
  }

  async function ping(rawConfig, fetchImpl = globalThis.fetch) {
    const cfg = normalizeConfig(rawConfig);
    if (!cfg.endpoint || typeof fetchImpl !== 'function') return { ok: false, error: '接口地址无效。' };
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), cfg.timeoutMs);
    try {
      const headers = { 'Content-Type': 'application/json' };
      if (cfg.apiKey) headers.Authorization = 'Bearer ' + cfg.apiKey;
      const res = await fetchImpl(cfg.endpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          model: cfg.model,
          temperature: 0,
          max_tokens: 24,
          messages: [
            { role: 'system', content: 'Reply strictly with {"choice":0}' },
            { role: 'user', content: '{"options":[{"index":0}]}' }
          ]
        }),
        signal: controller.signal
      });
      if (!res || !res.ok) return { ok: false, error: 'HTTP ' + (res?.status || 'ERR') };
      const data = await res.json();
      const content = data?.choices?.[0]?.message?.content ?? '';
      return content ? { ok: true, preview: String(content).trim().slice(0, 60) } : { ok: false, error: '未收到 choices[0].message.content' };
    } catch (err) {
      return { ok: false, error: err?.name === 'AbortError' ? '连接超时' : (err?.message || '网络不可达') };
    } finally {
      clearTimeout(timer);
    }
  }

  return Object.freeze({
    STORAGE_KEY,
    defaultConfig,
    normalizeConfig,
    cmdKey,
    collectLegalMoves,
    summarizeState,
    buildMessages,
    parseDecision,
    chooseAsync,
    ping
  });
});
