(function () {
  'use strict';

  const STORAGE_KEY = 'tm.frontier.v2.fx';
  const PREFS_VERSION = 2;
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const CULT_NAMES = { fire: '火', water: '水', earth: '地', air: '风' };
  const PIECE_LABELS = {
    dwelling: '建造住宅',
    'trading-post': '升级贸易站',
    temple: '兴建神庙',
    stronghold: '筑起要塞',
    sanctuary: '建立圣所',
    shipyard: '建造船厂',
    landscape: '铺设特殊地形',
  };

  let prefs = { v: PREFS_VERSION, sfx: true, bgm: true, motion: true };
  let audioCtx = null;
  let noiseBuffer = null;
  let bgmTimer = null;
  let bgmStep = 0;
  let bgmStarted = false;
  let lastHoverAt = 0;
  let lastSnapshot = null;
  let overlayEl = null;

  function loadPrefs() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && parsed.v === PREFS_VERSION) {
        if (typeof parsed.sfx === 'boolean') prefs.sfx = parsed.sfx;
        if (typeof parsed.bgm === 'boolean') prefs.bgm = parsed.bgm;
        if (typeof parsed.motion === 'boolean') prefs.motion = parsed.motion;
      }
    } catch {}
  }

  function savePrefs() {
    try {
      prefs.v = PREFS_VERSION;
      localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
    } catch {}
  }

  function ensureAudio() {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    try {
      if (!audioCtx) audioCtx = new Ctx();
      if (!noiseBuffer && audioCtx) {
        const len = Math.floor(audioCtx.sampleRate * 0.5);
        noiseBuffer = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
        const data = noiseBuffer.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      }
      return audioCtx;
    } catch {
      return null;
    }
  }

  function withAudio(enabled, fn) {
    if (!enabled) return;
    const ctx = ensureAudio();
    if (!ctx) return;
    if (ctx.state === 'running') {
      try { fn(ctx); } catch {}
      return;
    }
    try {
      const p = ctx.resume();
      if (p && typeof p.then === 'function') {
        p.then(() => {
          if (ctx.state === 'running') {
            try { fn(ctx); } catch {}
          }
        }).catch(() => {});
      }
    } catch {}
  }

  function envGain(ctx, peak, attack, decay, startAt) {
    const g = ctx.createGain();
    const t0 = Math.max(ctx.currentTime, startAt ?? ctx.currentTime);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(Math.max(0.0002, peak), t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + attack + decay);
    g.connect(ctx.destination);
    return { g, t0, end: t0 + attack + decay + 0.03 };
  }

  function playNoiseBurst(ctx, { freq = 800, q = 1.5, type = 'bandpass', peak = 0.18, attack = 0.004, decay = 0.09, startAt, slideTo }) {
    if (!noiseBuffer) return;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    const t0 = Math.max(ctx.currentTime, startAt ?? ctx.currentTime);
    filter.frequency.setValueAtTime(freq, t0);
    if (slideTo) filter.frequency.exponentialRampToValueAtTime(slideTo, t0 + attack + decay);
    filter.Q.setValueAtTime(q, t0);
    const { g, end } = envGain(ctx, peak, attack, decay, t0);
    src.connect(filter);
    filter.connect(g);
    src.start(t0);
    src.stop(end);
  }

  function playTone(ctx, { freq = 220, slideTo, type = 'triangle', peak = 0.18, attack = 0.006, decay = 0.18, startAt, filterFreq }) {
    const osc = ctx.createOscillator();
    osc.type = type;
    const t0 = Math.max(ctx.currentTime, startAt ?? ctx.currentTime);
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + attack + decay);
    const { g, end } = envGain(ctx, peak, attack, decay, t0);
    if (filterFreq) {
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(filterFreq, t0);
      osc.connect(lp);
      lp.connect(g);
    } else {
      osc.connect(g);
    }
    osc.start(t0);
    osc.stop(end);
  }

  // --- Tabletop Procedural Foley SFX ---
  function playWoodTap(pitch = 1, volume = 1) {
    withAudio(prefs.sfx, ctx => {
      const t = ctx.currentTime;
      playTone(ctx, { freq: 210 * pitch, slideTo: 72 * pitch, type: 'triangle', peak: 0.28 * volume, attack: 0.003, decay: 0.095, startAt: t });
      playNoiseBurst(ctx, { freq: 1450 * pitch, q: 2.2, peak: 0.14 * volume, attack: 0.002, decay: 0.036, startAt: t });
    });
  }

  function playHeavyMonument() {
    withAudio(prefs.sfx, ctx => {
      const t = ctx.currentTime;
      playTone(ctx, { freq: 125, slideTo: 44, type: 'sine', peak: 0.36, attack: 0.005, decay: 0.26, startAt: t });
      playNoiseBurst(ctx, { freq: 480, slideTo: 190, q: 1.3, peak: 0.22, attack: 0.004, decay: 0.16, startAt: t });
      playTone(ctx, { freq: 220, type: 'triangle', peak: 0.14, attack: 0.015, decay: 0.42, startAt: t + 0.03 });
      playTone(ctx, { freq: 329.63, type: 'sine', peak: 0.12, attack: 0.02, decay: 0.46, startAt: t + 0.05 });
    });
  }

  function playSpadeDig() {
    withAudio(prefs.sfx, ctx => {
      const t = ctx.currentTime;
      playNoiseBurst(ctx, { freq: 980, slideTo: 310, q: 1.0, peak: 0.24, attack: 0.005, decay: 0.15, startAt: t });
      playTone(ctx, { freq: 132, slideTo: 52, type: 'triangle', peak: 0.22, attack: 0.004, decay: 0.12, startAt: t + 0.015 });
    });
  }

  function playCoinClink(count = 1) {
    withAudio(prefs.sfx, ctx => {
      const n = Math.min(3, Math.max(1, count));
      for (let i = 0; i < n; i++) {
        const t = ctx.currentTime + i * 0.06;
        const shift = 1 + i * 0.05;
        playTone(ctx, { freq: 2350 * shift, type: 'sine', peak: 0.12, attack: 0.002, decay: 0.15, startAt: t });
        playTone(ctx, { freq: 3520 * shift, type: 'sine', peak: 0.08, attack: 0.002, decay: 0.10, startAt: t });
      }
    });
  }

  const CULT_SCALE = [293.66, 329.63, 369.99, 392.00, 440.00, 493.88, 554.37, 587.33, 659.25, 739.99, 880.00];
  function playCultChime(step = 1, isSummit = false) {
    withAudio(prefs.sfx, ctx => {
      const idx = Math.max(0, Math.min(10, Number(step) || 0));
      const base = CULT_SCALE[idx];
      const t = ctx.currentTime;
      playTone(ctx, { freq: base, type: 'sine', peak: 0.18, attack: 0.008, decay: 0.38, startAt: t });
      playTone(ctx, { freq: base * 2, type: 'sine', peak: 0.07, attack: 0.005, decay: 0.24, startAt: t });
      if (isSummit) {
        [587.33, 739.99, 880.00, 1174.66].forEach((f, i) => {
          playTone(ctx, { freq: f, type: 'triangle', peak: 0.14, attack: 0.01, decay: 0.52, startAt: t + 0.075 * (i + 1) });
        });
      }
    });
  }

  function playArcanePower(isBurn = false) {
    withAudio(prefs.sfx, ctx => {
      const t = ctx.currentTime;
      if (isBurn) {
        playNoiseBurst(ctx, { freq: 1500, slideTo: 480, q: 1.7, peak: 0.16, attack: 0.008, decay: 0.20, startAt: t });
        playTone(ctx, { freq: 220, slideTo: 146.83, type: 'sawtooth', peak: 0.08, attack: 0.01, decay: 0.22, startAt: t, filterFreq: 900 });
      } else {
        playTone(ctx, { freq: 523.25, slideTo: 783.99, type: 'sine', peak: 0.13, attack: 0.01, decay: 0.25, startAt: t });
        playTone(ctx, { freq: 1046.5, type: 'sine', peak: 0.06, attack: 0.015, decay: 0.20, startAt: t + 0.03 });
      }
    });
  }

  function playWaterShip() {
    withAudio(prefs.sfx, ctx => {
      const t = ctx.currentTime;
      playNoiseBurst(ctx, { freq: 540, slideTo: 980, q: 1.5, peak: 0.15, attack: 0.02, decay: 0.22, startAt: t });
      playTone(ctx, { freq: 175, slideTo: 68, type: 'triangle', peak: 0.16, attack: 0.004, decay: 0.09, startAt: t });
    });
  }

  function playBridgeTimber() {
    playWoodTap(0.84, 1);
    setTimeout(() => playWoodTap(1.12, 0.95), 65);
  }

  function playTownFanfare() {
    withAudio(prefs.sfx, ctx => {
      const t = ctx.currentTime;
      [261.63, 329.63, 392.00, 523.25].forEach((f, i) => {
        playTone(ctx, { freq: f, type: 'triangle', peak: 0.18, attack: 0.012, decay: 0.58, startAt: t + i * 0.08 });
        playTone(ctx, { freq: f * 2, type: 'sine', peak: 0.07, attack: 0.01, decay: 0.38, startAt: t + i * 0.08 });
      });
    });
  }

  function playRoundHorn(isFinal = false) {
    withAudio(prefs.sfx, ctx => {
      const t = ctx.currentTime;
      const notes = isFinal ? [196.00, 293.66, 392.00, 493.88, 587.33] : [196.00, 293.66, 392.00];
      notes.forEach((f, i) => {
        playTone(ctx, { freq: f, type: 'triangle', peak: 0.16, attack: 0.035, decay: isFinal ? 0.8 : 0.52, startAt: t + i * 0.07 });
      });
    });
  }

  function playPaperSlide(opening = true) {
    withAudio(prefs.sfx, ctx => {
      playNoiseBurst(ctx, {
        freq: opening ? 1050 : 1650,
        slideTo: opening ? 1750 : 950,
        q: 1.8,
        peak: 0.10,
        attack: 0.005,
        decay: 0.075,
      });
    });
  }

  function playHoverTick() {
    const now = performance.now();
    if (now - lastHoverAt < 65) return;
    lastHoverAt = now;
    withAudio(prefs.sfx, ctx => {
      playTone(ctx, { freq: 560, slideTo: 360, type: 'sine', peak: 0.045, attack: 0.002, decay: 0.028 });
    });
  }

  // --- Melodic Medieval Fantasy Tabletop BGM (Lute + Celesta + Warm Chords) ---
  // 16-beat Dorian/Fantasy loop: Dm -> Bb -> F -> C
  const BGM_CHORDS = [
    [146.83, 220.00, 293.66], // Dm (D3 A3 D4)
    [116.54, 174.61, 293.66], // Bb (Bb2 F3 D4)
    [174.61, 261.63, 349.23], // F  (F3 C4 F4)
    [130.81, 196.00, 329.63], // C  (C3 G3 E4)
  ];
  const BGM_MELODY = [
    587.33, 440.00, 523.25, 587.33, // bar 1 (D5 A4 C5 D5)
    659.25, 587.33, 440.00, 392.00, // bar 2 (E5 D5 A4 G4)
    523.25, 440.00, 349.23, 440.00, // bar 3 (C5 A4 F4 A4)
    392.00, 440.00, 523.25, 329.63, // bar 4 (G4 A4 C5 E4)
  ];

  function stopBgm() {
    bgmStarted = false;
    if (bgmTimer) { clearInterval(bgmTimer); bgmTimer = null; }
  }

  function playBgmBeat(ctx) {
    if (!prefs.bgm || ctx.state !== 'running') return;
    const step = bgmStep % 16;
    const bar = Math.floor(step / 4);
    bgmStep++;
    const t = ctx.currentTime + 0.01;

    // On beat 0 of each 4-beat bar, strum warm medieval accompaniment chord
    if (step % 4 === 0) {
      const chord = BGM_CHORDS[bar];
      chord.forEach((f, idx) => {
        playTone(ctx, {
          freq: f,
          type: 'triangle',
          peak: 0.068,
          attack: 0.04,
          decay: 2.1,
          startAt: t + idx * 0.035,
          filterFreq: 950,
        });
      });
    }

    // Plucked acoustic lute / harp melody note
    const note = BGM_MELODY[step];
    if (note) {
      playTone(ctx, {
        freq: note,
        type: 'triangle',
        peak: 0.085,
        attack: 0.008,
        decay: 0.62,
        startAt: t,
        filterFreq: 1800,
      });
      // Delicate harmonic overtone (celesta sparkle on beats 0 & 2)
      if (step % 2 === 0) {
        playTone(ctx, {
          freq: note * 2,
          type: 'sine',
          peak: 0.026,
          attack: 0.006,
          decay: 0.36,
          startAt: t,
        });
      }
    }
  }

  function startBgm() {
    stopBgm();
    if (!prefs.bgm) return;
    bgmStarted = true;
    withAudio(true, ctx => {
      if (!prefs.bgm || !bgmStarted) return;
      playBgmBeat(ctx);
      if (bgmTimer) clearInterval(bgmTimer);
      bgmTimer = setInterval(() => {
        if (!prefs.bgm) { stopBgm(); return; }
        if (audioCtx && audioCtx.state === 'running') playBgmBeat(audioCtx);
      }, 580);
    });
  }

  // --- Visual Overlay, Particle Sparks & SVG Burst Effects ---
  function getOverlay() {
    if (overlayEl && document.body.contains(overlayEl)) return overlayEl;
    overlayEl = document.getElementById('fxOverlay');
    if (!overlayEl) {
      overlayEl = document.createElement('div');
      overlayEl.id = 'fxOverlay';
      overlayEl.className = 'fx-overlay';
      overlayEl.setAttribute('aria-hidden', 'true');
      document.body.append(overlayEl);
    }
    return overlayEl;
  }

  function spawnFloatingBadge(targetEl, text, tone = 'gold', offsetY = 0) {
    if (!prefs.motion || !targetEl || !text) return;
    const rect = targetEl.getBoundingClientRect();
    if (!rect.width && !rect.height) return;
    if (rect.bottom < -40 || rect.top > window.innerHeight + 40) return;
    const badge = document.createElement('span');
    badge.className = 'fx-float-badge fx-tone-' + tone;
    badge.textContent = text;
    badge.style.left = Math.round(rect.left + rect.width / 2) + 'px';
    badge.style.top = Math.round(rect.top + rect.height * 0.32 + offsetY) + 'px';
    getOverlay().append(badge);
    const cleanup = () => badge.remove();
    badge.addEventListener('animationend', cleanup, { once: true });
    setTimeout(cleanup, 1650);
  }

  function showMapBanner(text, tone = 'round') {
    if (!prefs.motion) return;
    const host = document.querySelector('.map-field');
    if (!host) return;
    host.querySelectorAll('.fx-herald-banner').forEach(n => n.remove());
    const banner = document.createElement('div');
    banner.className = 'fx-herald-banner fx-banner-' + tone;
    banner.setAttribute('aria-hidden', 'true');
    banner.textContent = text;
    host.append(banner);
    const cleanup = () => banner.remove();
    banner.addEventListener('animationend', cleanup, { once: true });
    setTimeout(cleanup, 2450);
  }

  function triggerHexBurst(cellId, kind = 'build') {
    if (!prefs.motion) return null;
    const hexEl = document.querySelector('#board .hex[data-cell="' + cellId + '"]');
    if (!hexEl) return null;
    const g = document.createElementNS(SVG_NS, 'g');
    g.setAttribute('class', 'fx-burst-group fx-burst-' + kind);
    g.setAttribute('pointer-events', 'none');
    g.setAttribute('aria-hidden', 'true');

    const ring1 = document.createElementNS(SVG_NS, 'circle');
    ring1.setAttribute('class', 'fx-hex-ring');
    ring1.setAttribute('r', '16');
    g.append(ring1);

    const ring2 = document.createElementNS(SVG_NS, 'circle');
    ring2.setAttribute('class', 'fx-hex-ring fx-hex-ring-outer');
    ring2.setAttribute('r', '24');
    g.append(ring2);

    // 8 radial star-sparks for juicy tabletop impact
    const sparkCount = kind === 'select' ? 6 : 8;
    const dist = kind === 'select' ? 28 : 42;
    for (let i = 0; i < sparkCount; i++) {
      const ang = (Math.PI * 2 * i) / sparkCount;
      const spark = document.createElementNS(SVG_NS, 'circle');
      spark.setAttribute('class', 'fx-spark');
      spark.setAttribute('r', kind === 'select' ? '2.4' : '3.2');
      spark.style.setProperty('--dx', Math.round(Math.cos(ang) * dist) + 'px');
      spark.style.setProperty('--dy', Math.round(Math.sin(ang) * dist) + 'px');
      g.append(spark);
    }

    const hit = hexEl.querySelector('.hex-hit');
    if (hit) hexEl.insertBefore(g, hit);
    else hexEl.append(g);

    const piece = hexEl.querySelector('.piece');
    if (piece && (kind === 'build' || kind === 'monument')) {
      piece.classList.remove('fx-piece-drop');
      void piece.getBoundingClientRect();
      piece.classList.add('fx-piece-drop');
      setTimeout(() => piece.classList.remove('fx-piece-drop'), 520);
    }

    setTimeout(() => g.remove(), 860);
    return hexEl;
  }

  function notifySelect(cellId) {
    if (!cellId) return;
    triggerHexBurst(cellId, 'select');
    playWoodTap(1.32, 0.65);
  }

  function pulseAttr(el, attr, ms = 780) {
    if (!prefs.motion || !el) return;
    el.setAttribute(attr, 'true');
    setTimeout(() => el.removeAttribute(attr), ms);
  }

  function snapshotKey(s) {
    return [s.scenario || '', s.seed ?? '', (s.order || []).join(',')].join('|');
  }

  function factionName(s, id) {
    if (s.solo && s.solo.bot === id) return s.solo.label || s.solo.name || '简朴族';
    return window.Frontier?.factions?.[id]?.name || id;
  }

  function notifyRender(s) {
    if (!s || !Array.isArray(s.board) || !Array.isArray(s.actions)) return;
    const sig = snapshotKey(s);
    const prev = lastSnapshot;
    lastSnapshot = { sig, state: s };

    // New game started in the same session!
    if (prev && prev.sig !== sig) {
      showMapBanner('⚔️ 新对局开启 · 第 ' + (s.round || 1) + ' 轮', 'round');
      playRoundHorn(false);
      return;
    }
    if (!prev) return;

    const old = prev.state;
    if (s.actions.length === old.actions.length) return;

    if (s.actions.length < old.actions.length) {
      playWoodTap(0.76, 0.75);
      showMapBanner('↩️ 已撤回上一步行动', 'round');
      return;
    }

    if (s.actions.length - old.actions.length > 4) {
      playWoodTap(1.0, 0.8);
      return;
    }

    let playedPrimarySound = false;
    let primaryHexEl = null;

    // 1. Hex board changes: terrain transformations & building placements/upgrades
    const oldHexMap = new Map(old.board.map(h => [h.id, h]));
    for (const h of s.board) {
      const oh = oldHexMap.get(h.id);
      if (!oh) continue;
      const dug = oh.terrain !== h.terrain;
      const built = oh.building !== h.building && !!h.building;
      if (built) {
        const isBig = h.building === 'stronghold' || h.building === 'sanctuary' || h.building === 'landscape';
        const hexEl = triggerHexBurst(h.id, isBig ? 'monument' : 'build');
        primaryHexEl = primaryHexEl || hexEl;
        const whoTag = h.owner ? factionName(s, h.owner) + ' · ' : '';
        spawnFloatingBadge(hexEl, whoTag + (PIECE_LABELS[h.building] || '建造'), isBig ? 'gold' : 'emerald', -10);
        if (!playedPrimarySound) {
          if (isBig) playHeavyMonument();
          else if (h.building === 'temple') playCultChime(6, false);
          else playWoodTap(h.building === 'trading-post' ? 0.95 : 1.08, 1);
          playedPrimarySound = true;
        }
      } else if (dug) {
        const hexEl = triggerHexBurst(h.id, 'terraform');
        primaryHexEl = primaryHexEl || hexEl;
        spawnFloatingBadge(hexEl, '⛏️ 改造地形', 'amber', -8);
        if (!playedPrimarySound) {
          playSpadeDig();
          playedPrimarySound = true;
        }
      }
    }

    // 2. Bridges built
    if ((s.bridges?.length || 0) > (old.bridges?.length || 0)) {
      const added = s.bridges[s.bridges.length - 1];
      if (added) {
        const key = added.a < added.b ? added.a + ':' + added.b : added.b + ':' + added.a;
        const bEl = document.querySelector('#board [data-bridge-site="' + key + '"]');
        pulseAttr(bEl, 'data-fx-bridge', 750);
        spawnFloatingBadge(bEl, '🌉 ' + factionName(s, added.owner) + ' 架桥', 'emerald', -8);
      }
      if (!playedPrimarySound) {
        playBridgeTimber();
        playedPrimarySound = true;
      }
    }

    // 3. Fleet / Ship movement & Trade markers
    if (s.fleet && old.fleet) {
      for (const id of s.order) {
        const newMarks = (s.fleet.markers?.[id] || []).filter(c => !(old.fleet.markers?.[id] || []).includes(c));
        if (newMarks.length) {
          const hexEl = triggerHexBurst(newMarks[0], 'monument');
          spawnFloatingBadge(hexEl, '⚓ ' + factionName(s, id) + ' 贸易', 'gold', -10);
          if (!playedPrimarySound) { playCoinClink(2); playedPrimarySound = true; }
        } else {
          const curShips = (s.fleet.ships?.[id] || []).join(',');
          const prevShips = (old.fleet.ships?.[id] || []).join(',');
          if (curShips !== prevShips) {
            const dest = (s.fleet.ships?.[id] || []).find((c, idx) => old.fleet.ships?.[id]?.[idx] !== c);
            if (dest) {
              const hexEl = triggerHexBurst(dest, 'water');
              spawnFloatingBadge(hexEl, '⛵ ' + factionName(s, id) + ' 航行', 'emerald', -8);
            }
            if (!playedPrimarySound) { playWaterShip(); playedPrimarySound = true; }
          }
        }
      }
    }

    // 4. Town founded!
    if ((s.towns?.length || 0) > (old.towns?.length || 0)) {
      const newest = s.towns[s.towns.length - 1];
      if (newest && Array.isArray(newest.cells)) {
        newest.cells.forEach(cid => triggerHexBurst(cid, 'town'));
        showMapBanner('🏰 ' + factionName(s, newest.owner) + ' 建立城镇！', 'town');
      }
      playTownFanfare();
      playedPrimarySound = true;
    }

    // 5. Cult track advances
    let maxCultStep = -1;
    let reachedSummit = false;
    for (const id of s.order) {
      const pc = s.players[id]?.cult, oc = old.players[id]?.cult;
      if (!pc || !oc) continue;
      for (const el of ['fire', 'water', 'earth', 'air']) {
        const delta = (pc[el] || 0) - (oc[el] || 0);
        if (delta > 0) {
          const step = pc[el];
          maxCultStep = Math.max(maxCultStep, step);
          if (step === 10) reachedSummit = true;
          const cell = document.querySelector('#cultBoard .cult-order[data-order="' + el + '"] .cult-level[data-step="' + step + '"]');
          pulseAttr(cell, 'data-fx-flash', 850);
          const colHead = document.querySelector('#cultBoard .cult-order[data-order="' + el + '"] .cult-order-head');
          spawnFloatingBadge(cell || colHead, CULT_NAMES[el] + '教 +' + delta + (step === 10 ? ' · 登顶!' : ''), 'cult', -4);
        }
      }
    }
    if (maxCultStep >= 0 && !playedPrimarySound) {
      playCultChime(maxCultStep, reachedSummit);
      playedPrimarySound = true;
    } else if (reachedSummit) {
      playCultChime(10, true);
    }

    // 6. Player VP, Coin, and Power Bowl deltas
    for (const id of s.order) {
      const p = s.players[id], op = old.players[id];
      if (!p || !op) continue;
      const card = document.querySelector('.faction-card[data-faction="' + id + '"]');
      const dVp = (p.vp || 0) - (op.vp || 0);
      const dCoins = (p.coins || 0) - (op.coins || 0);
      if (dVp !== 0) {
        pulseAttr(card, 'data-fx-vp', 780);
        const vpText = (dVp > 0 ? '⭐ +' : '') + dVp + ' 分';
        if (dVp > 0 && primaryHexEl) spawnFloatingBadge(primaryHexEl, vpText, 'gold', 18);
        else spawnFloatingBadge(card, factionName(s, id) + ' ' + vpText, dVp > 0 ? 'gold' : 'muted', -6);
      }
      if (Array.isArray(p.bowls) && Array.isArray(op.bowls)) {
        const totNow = p.bowls[0] + p.bowls[1] + p.bowls[2];
        const totOld = op.bowls[0] + op.bowls[1] + op.bowls[2];
        const dBowl3 = p.bowls[2] - op.bowls[2];
        if (totNow < totOld) {
          pulseAttr(card?.querySelector('.bowls'), 'data-fx-glow', 720);
          if (!playedPrimarySound) { playArcanePower(true); playedPrimarySound = true; }
        } else if (dBowl3 > 0) {
          pulseAttr(card?.querySelector('.bowls'), 'data-fx-glow', 720);
          spawnFloatingBadge(card, '⚡ +' + dBowl3 + ' 魔力', 'cult', 14);
          if (!playedPrimarySound) { playArcanePower(false); playedPrimarySound = true; }
        }
      }
      if (dCoins >= 2 && !playedPrimarySound) {
        playCoinClink(dCoins);
        spawnFloatingBadge(card, '🪙 +' + dCoins + ' 钱币', 'gold', 14);
        playedPrimarySound = true;
      }
    }

    // 7. Round transitions & Game End
    if (s.phase === 'done' && old.phase !== 'done') {
      showMapBanner('🏆 对局圆满结束 · 终局计分揭晓', 'town');
      playRoundHorn(true);
      playedPrimarySound = true;
    } else if (s.round > old.round) {
      showMapBanner('📜 第 ' + s.round + ' 轮开始', 'round');
      playRoundHorn(false);
      playedPrimarySound = true;
    }

    if (!playedPrimarySound) {
      playWoodTap(1.12, 0.7);
    }
  }

  function syncAudioButtons() {
    const sfxBtn = document.getElementById('sfxToggleBtn');
    const bgmBtn = document.getElementById('bgmToggleBtn');
    if (sfxBtn) {
      sfxBtn.setAttribute('aria-pressed', String(prefs.sfx));
      sfxBtn.title = prefs.sfx ? '游戏音效：已开启（点击静音）' : '游戏音效：已静音（点击开启）';
    }
    if (bgmBtn) {
      bgmBtn.setAttribute('aria-pressed', String(prefs.bgm));
      bgmBtn.title = prefs.bgm ? '背景音乐：开启（任意点击页面即自动播放，再次点击可关闭）' : '背景音乐：已关闭（点击开启）';
    }
  }

  function mount() {
    loadPrefs();
    syncAudioButtons();

    const unlock = () => {
      ensureAudio();
      if (prefs.bgm && !bgmTimer) startBgm();
    };
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
    window.addEventListener('pagehide', stopBgm);

    const sfxBtn = document.getElementById('sfxToggleBtn');
    if (sfxBtn) {
      sfxBtn.onclick = e => {
        e.stopPropagation();
        prefs.sfx = !prefs.sfx;
        savePrefs();
        syncAudioButtons();
        if (prefs.sfx) playCultChime(6, false);
      };
    }

    const bgmBtn = document.getElementById('bgmToggleBtn');
    if (bgmBtn) {
      bgmBtn.onclick = e => {
        e.stopPropagation();
        prefs.bgm = !prefs.bgm;
        savePrefs();
        syncAudioButtons();
        if (prefs.bgm) startBgm();
        else stopBgm();
      };
    }

    document.addEventListener('pointerover', e => {
      const hex = e.target.closest?.('#board .hex.legal');
      if (hex && !hex.contains(e.relatedTarget)) playHoverTick();
    }, { passive: true });

    document.addEventListener('click', e => {
      const foldBtn = e.target.closest?.('.panel-fold-btn, #toggleSheets');
      if (foldBtn) {
        playPaperSlide(foldBtn.getAttribute('aria-expanded') === 'true');
        return;
      }
      const btn = e.target.closest?.('button:not(:disabled)');
      if (btn && btn.id !== 'sfxToggleBtn' && btn.id !== 'bgmToggleBtn' && btn.id !== 'perform' && btn.id !== 'cultApply') {
        playWoodTap(1.32, 0.45);
      }
    }, true);
  }

  window.FrontierFX = Object.freeze({
    mount,
    notifyRender,
    notifySelect,
    playPaperSlide,
    playWoodTap,
    getPrefs: () => ({ ...prefs }),
  });
})();
