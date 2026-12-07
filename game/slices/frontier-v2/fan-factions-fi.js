(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.FrontierFanFi = factory();
  }
})(globalThis, function () {
  'use strict';

  const wheel = ['forest', 'lakes', 'swamp', 'plains', 'desert', 'wasteland', 'mountains'];
  const lands = {
    forest: '森林', lakes: '湖泊', swamp: '沼泽', plains: '平原',
    desert: '沙漠', wasteland: '荒原', mountains: '山地', ice: '冰原', volcano: '火山', river: '河流'
  };

  const standardTrack = Object.freeze({
    workerTrack: Object.freeze([1, 2, 3, 4, 5, 6, 7, 8, 8]),
    coinTrack: Object.freeze([0, 2, 4, 6, 8]),
    powerTrack: Object.freeze([0, 1, 2, 4, 6]),
    templePriests: Object.freeze([0, 1, 2, 3]),
    templePower: Object.freeze([0, 0, 0, 0]),
    templeCoinTrack: Object.freeze([0, 0, 0, 0]),
    templeVpTrack: Object.freeze([0, 0, 0, 0])
  });

  const standardCosts = Object.freeze({
    houseCoins: 2,
    houseWorkers: 1,
    tradeCoins: 3,
    tradeWorkers: 2,
    templeCoins: 5,
    templeWorkers: 2,
    templePriestsCost: 0,
    sanctuaryCoins: 6,
    sanctuaryWorkers: 4,
    sanctuaryPriestsCost: 0,
    sanctuaryPriests: 1
  });

  // Verified 1:1 against Feuerland EN V1-2 rulebook & 2025 retail printed Faction Boards.
  const rawCatalog = {
    selkies: {
      name: '海豹族',
      english: 'Selkies',
      color: 'white',
      terrain: 'ice',
      group: 'ice',
      vp: 20,
      coins: 15,
      workers: 3,
      priests: 0,
      bowls: [5, 7, 0],
      cult: { fire: 0, water: 2, earth: 0, air: 0 },
      economy: {
        ...standardCosts,
        ...standardTrack,
        workerTrack: Object.freeze([1, 2, 3, 4, 5, 6, 7, 8, 9])
      },
      stronghold: { coins: 6, workers: 4, priestsCost: 0, power: 4, specialAction: true },
      dig: { initial: 3, min: 1, coins: 5, workers: 1, priests: 1, vp: 6 },
      shipping: { initial: 0, max: 3, coins: 4, priests: 1, advanceVp: [2, 3, 4] },
      innate: '开局选一种未占用的起始地形并在其上摆放起始冰原住宅（该起始地形改冰仅需 1 铲）。若某空河格直接邻接至少 2 座本族建筑，且其中存在至少一对彼此不直接相邻的本族建筑，可花 2 工人、2 钱币在该河格建住宅并另得 2 分（不改地形、不可升级、不阻挡航运）。',
      strongholdText: '建成后每轮可用一次特殊行动：获得 1 把免费铲并临时 +1 航运执行一次「改造并建造」行动。'
    },
    'snow-shamans': {
      name: '雪萨满',
      english: 'Snow Shamans',
      color: 'white',
      terrain: 'ice',
      group: 'ice',
      vp: 20,
      coins: 15,
      workers: 3,
      priests: 0,
      bowls: [5, 7, 0],
      cult: { fire: 0, water: 1, earth: 1, air: 0 },
      economy: {
        ...standardCosts,
        ...standardTrack,
        workerTrack: Object.freeze([1, 2, 3, 4, 5, 6, 7, 8, 9]),
        templePriests: Object.freeze([0, 0, 1, 1]),
        templePower: Object.freeze([0, 4, 4, 8])
      },
      stronghold: { coins: 6, workers: 4, priestsCost: 0, power: 4, specialAction: false },
      dig: null,
      fixedDigWorkers: 3,
      shipping: { initial: 0, max: 3, coins: 4, priests: 1, advanceVp: [2, 3, 4], passOnly: true },
      innate: '不可付费升级航运或铲率；改为每轮让过时（结算奖励卷让过分之前），免费在航运轨或铲率轨推进 1 格（不获轨道推进分）。第 1、3 座神庙产出 4 魔力，第 2 座神庙产出 1 祭司。',
      strongholdText: '建成时立即在地图上每一片含至少 1 处空冰原格的冰原连片中，各免费放置 1 座住宅。'
    },
    firewalkers: {
      name: '踏火者',
      english: 'Firewalkers',
      color: 'orange',
      terrain: 'volcano',
      group: 'volcano',
      vp: 20,
      coins: 15,
      workers: 3,
      priests: 0,
      bowls: [5, 7, 0],
      cult: { fire: 1, water: 0, earth: 0, air: 1 },
      economy: {
        ...standardCosts,
        ...standardTrack,
        workerTrack: Object.freeze([0, 1, 2, 3, 3, 4, 5, 6, 6]),
        templePriests: Object.freeze([0, 1, 1, 2]),
        templeVpTrack: Object.freeze([0, 0, 2, 2])
      },
      stronghold: { coins: 8, workers: 4, priestsCost: 0, power: 2, specialAction: false },
      dig: null,
      shipping: { initial: 0, max: 3, coins: 4, priests: 1, advanceVp: [2, 3, 4] },
      innate: '火标开局置于胜利分后方 4 格（最低 0），胜利分永远不可低于火标。改火山须扣 4 分（对手家园地形扣 6 分）；被动吸魔至多扣至与火标同格。本族回合任意时刻可将火标前移 1 格充 1 魔力；每获 1 把普通铲将火标后退 4 格。第 2 座神庙每轮收入 +2 分。',
      strongholdText: '建成后每次让过时，地图上每一个直接相邻的本族建筑群落各得 1 分（单栋孤立建筑亦算 1 群）。'
    },
    'kingdom-of-ember': {
      name: '余烬王国',
      english: 'Kingdom of Ember',
      color: 'orange',
      terrain: 'volcano',
      group: 'volcano',
      vp: 20,
      coins: 15,
      workers: 3,
      priests: 0,
      bowls: [5, 7, 0],
      cult: { fire: 1, water: 0, earth: 1, air: 0 },
      economy: {
        ...standardCosts,
        ...standardTrack,
        sanctuaryCoins: 8,
        workerTrack: Object.freeze([0, 1, 2, 3, 3, 4, 5, 6, 6]),
        templePriests: Object.freeze([0, 1, 1, 2]),
        templePower: Object.freeze([0, 0, 5, 5])
      },
      stronghold: { coins: 5, workers: 3, priestsCost: 0, power: 1, workerIncome: 1, specialAction: false },
      dig: null,
      shipping: null,
      innate: '无航运与铲率。每获 1 把铲改为在 1 座本族住宅下叠放 1 枚火山片；每次升级建筑充 1 魔力并在 1 座本族住宅下叠放 1 枚火山片；叠有多枚火山片的住宅不可升级；建城时须将城镇板块置于该镇最高魔力值的建筑下。可花主要行动令叠有多枚火山片且无城镇板块的建筑发动「熔岩流」逐步移入相邻非火山空地（陆地留 1 片，河格与对手家园额外弃 1 片且不可弃光最后 1 片，不可停在河格；跨河停定后可在该河格免费架 1 座合法桥）。',
      strongholdText: '建成时立即在任意本族建筑（不限住宅）下共叠放 2 枚火山片；每轮收入 +1 魔力、+1 工人。'
    },
    geologists: {
      name: '地质学家',
      english: 'Geologists',
      color: 'variable',
      terrain: 'variable-geo',
      group: 'variable',
      vp: 20,
      coins: 15,
      workers: 3,
      priests: 0,
      bowls: [7, 5, 0],
      cult: { fire: 0, water: 0, earth: 0, air: 0 },
      economy: {
        ...standardCosts,
        ...standardTrack,
        workerTrack: Object.freeze([0, 1, 2, 3, 3, 4, 5, 6, 6])
      },
      stronghold: { coins: 6, workers: 4, priestsCost: 0, power: 4, specialAction: true },
      dig: null,
      shipping: { initial: 0, max: 3, coins: 6, priests: 2, advanceVp: [2, 3, 4] },
      innate: '选定未占用的起始地形套上圆环并盖 1 枚辉石（无家园地形；升航运须付 2 祭司、6 钱币）。不可改地；建住宅须建在未盖辉石且带圆环或邻接已盖辉石的地形上，建后在该地形盖辉石（7 色全满立即清空全部辉石）。每获 1 把铲改为合法加盖或移除 1 枚边缘辉石。',
      strongholdText: '建成后每轮可用一次特殊行动：像获得 1 把铲一样加盖或移除 1 枚辉石（不计铲分）。'
    },
    changelings: {
      name: '换形族',
      english: 'Changelings',
      color: 'variable',
      terrain: 'variable-change',
      group: 'variable',
      vp: 20,
      coins: 15,
      workers: 3,
      priests: 0,
      bowls: [7, 5, 0],
      cult: { fire: 1, water: 1, earth: 0, air: 1 },
      economy: {
        ...standardCosts,
        ...standardTrack,
        workerTrack: Object.freeze([1, 2, 3, 4, 5, 6, 6, 7, 7]),
        coinTrack: Object.freeze([0, 1, 3, 5, 8]),
        powerTrack: Object.freeze([0, 1, 3, 5, 7])
      },
      stronghold: { coins: 8, workers: 5, priestsCost: 0, power: 4, specialAction: false },
      dig: { initial: 3, min: 1, coins: 5, workers: 2, priests: 1, vp: 6 },
      shipping: { initial: 0, max: 3, coins: 6, priests: 1, advanceVp: [2, 3, 4] },
      innate: '先选家园色 A，全员及火山定色后再从未占用地形选副色 B 与 C（起始首座住宅放 A、次座放 B；升航运须付 1 祭司、6 钱币）。面板建筑按左起首枚取用、右起空格归还：建住宅须与当前所取住宅同色，升级时新旧两枚建筑亦须同色。',
      strongholdText: '建成后解锁要塞旁第 9 格住宅（初始为 C 色，建成后每轮额外 +2 工人收入）；此后升级住宅为贸易站时，可将拆下的住宅归还至底排右起空格或空的第 9 格。'
    }
  };

  const catalog = Object.freeze(
    Object.fromEntries(
      Object.entries(rawCatalog).map(([id, item]) => [
        id,
        Object.freeze({
          ...item,
          id,
          bowls: Object.freeze([...item.bowls]),
          cult: Object.freeze({ ...item.cult }),
          economy: Object.freeze({ ...item.economy }),
          stronghold: Object.freeze({ ...item.stronghold }),
          dig: item.dig ? Object.freeze({ ...item.dig }) : null,
          shipping: item.shipping ? Object.freeze({ ...item.shipping, advanceVp: Object.freeze([...item.shipping.advanceVp]) }) : null
        })
      ])
    )
  );

  const ids = Object.freeze(Object.keys(catalog));
  const specialFortIds = Object.freeze(ids.filter(id => catalog[id].stronghold.specialAction));

  function isFiFan(id) {
    return Object.hasOwn(catalog, id);
  }

  const wheelSteps = (a, b) => {
    const ia = wheel.indexOf(a), ib = wheel.indexOf(b);
    if (ia < 0 || ib < 0) return 99;
    const d = Math.abs(ia - ib);
    return Math.min(d, 7 - d);
  };

  function initialChangelingSupply() {
    return {
      dwellings: ['A', 'B', 'C', 'A', 'B', 'C', 'A', 'B'],
      slot9: 'C',
      tradingPosts: ['A', 'C', 'B', 'A'],
      temples: ['C', 'A', 'B'],
      sanctuary: 'A',
      stronghold: 'B'
    };
  }

  function cloneSupply(sup) {
    return {
      dwellings: [...sup.dwellings],
      slot9: sup.slot9,
      tradingPosts: [...sup.tradingPosts],
      temples: [...sup.temples],
      sanctuary: sup.sanctuary,
      stronghold: sup.stronghold
    };
  }

  function changelingDwellingChoices(p, hasFort) {
    const sup = p?.changelingSupply, ct = p?.changelingTerrains;
    if (!sup || !ct) return [];
    const out = [];
    const idx = sup.dwellings.findIndex(x => x !== null);
    if (idx >= 0 && ct[sup.dwellings[idx]]) {
      out.push({ letter: sup.dwellings[idx], terrain: ct[sup.dwellings[idx]], slot9: false });
    }
    if (hasFort && sup.slot9 !== null && ct[sup.slot9]) {
      out.push({ letter: sup.slot9, terrain: ct[sup.slot9], slot9: true });
    }
    return out;
  }

  function changelingTakeDwelling(sup, useSlot9 = false) {
    const next = cloneSupply(sup);
    if (useSlot9) {
      const letter = next.slot9;
      next.slot9 = null;
      return { supply: next, letter };
    }
    const idx = next.dwellings.findIndex(x => x !== null);
    const letter = idx >= 0 ? next.dwellings[idx] : null;
    if (idx >= 0) next.dwellings[idx] = null;
    return { supply: next, letter };
  }

  function changelingNextSlot(sup, kind) {
    if (!sup) return null;
    if (kind === 'upgrade') {
      const idx = sup.tradingPosts.findIndex(x => x !== null);
      return idx >= 0 ? sup.tradingPosts[idx] : null;
    }
    if (kind === 'temple') {
      const idx = sup.temples.findIndex(x => x !== null);
      return idx >= 0 ? sup.temples[idx] : null;
    }
    if (kind === 'stronghold') return sup.stronghold;
    if (kind === 'sanctuary') return sup.sanctuary;
    if (kind === 'shipyard') return 'A';
    return null;
  }

  function changelingApplyUpgrade(sup, kind, pieceSlot, toSlot9 = false) {
    const next = cloneSupply(sup);
    if (kind === 'upgrade') {
      const tpIdx = next.tradingPosts.findIndex(x => x !== null);
      if (tpIdx >= 0) next.tradingPosts[tpIdx] = null;
      const retIdx = next.dwellings.lastIndexOf(null);
      if (toSlot9 || retIdx < 0) next.slot9 = pieceSlot;
      else next.dwellings[retIdx] = pieceSlot;
    } else if (kind === 'temple') {
      const tIdx = next.temples.findIndex(x => x !== null);
      if (tIdx >= 0) next.temples[tIdx] = null;
      const retIdx = next.tradingPosts.lastIndexOf(null);
      if (retIdx >= 0) next.tradingPosts[retIdx] = pieceSlot;
    } else if (kind === 'stronghold') {
      next.stronghold = null;
      const retIdx = next.tradingPosts.lastIndexOf(null);
      if (retIdx >= 0) next.tradingPosts[retIdx] = pieceSlot;
    } else if (kind === 'sanctuary') {
      next.sanctuary = null;
      const retIdx = next.temples.lastIndexOf(null);
      if (retIdx >= 0) next.temples[retIdx] = pieceSlot;
    } else if (kind === 'shipyard') {
      const retIdx = next.tradingPosts.lastIndexOf(null);
      if (retIdx >= 0) next.tradingPosts[retIdx] = pieceSlot;
    }
    return next;
  }

  function changelingWorkerIncome(p, hasFort) {
    const sup = p?.changelingSupply;
    if (!sup) return 1;
    const bottomOut = sup.dwellings.filter(x => x === null).length;
    return catalog.changelings.economy.workerTrack[bottomOut] + (hasFort && sup.slot9 === null ? 2 : 0);
  }

  function start(id, startingTerrain) {
    const d = catalog[id];
    if (!d) throw Error('未知火冰粉丝派系：' + id);
    const hasLand = startingTerrain && wheel.includes(startingTerrain);
    return {
      coins: d.coins,
      workers: d.workers,
      priests: d.priests,
      vp: d.vp,
      bowls: [...d.bowls],
      cult: { ...d.cult },
      favors: [],
      shipping: d.shipping ? d.shipping.initial : null,
      digRate: d.dig ? d.dig.initial : d.fixedDigWorkers || null,
      ...(d.stronghold.specialAction ? { strongholdUsed: false } : {}),
      ...(hasLand ? { startingTerrain } : {}),
      ...(d.group === 'ice' || d.group === 'volcano' ? { setupTile: d.terrain } : {}),
      ...(id === 'firewalkers' ? { pyro: Math.max(0, d.vp - 4) } : {}),
      ...(id === 'geologists' ? { ringTerrain: hasLand ? startingTerrain : null, rocks: hasLand ? [startingTerrain] : [] } : {}),
      ...(id === 'changelings' ? {
        ...(hasLand ? { currentTerrain: startingTerrain } : {}),
        changelingTerrains: { A: hasLand ? startingTerrain : null, B: null, C: null },
        changelingSupply: initialChangelingSupply()
      } : {})
    };
  }

  function incomeVp(id, countsObj) {
    if (id === 'firewalkers') return catalog.firewalkers.economy.templeVpTrack[countsObj.temple] || 0;
    return 0;
  }

  // Selkies: River space adjacent to >= 2 Selkies structures where at least one pair is NOT directly adjacent.
  function selkiesRiverValid(s, riverId, baseGeometry) {
    const adj = baseGeometry(s.board, s.bridges);
    const own = (adj.get(riverId) || []).filter(h => h.owner === 'selkies' && h.building);
    if (own.length < 2) return false;
    for (let i = 0; i < own.length; i++) {
      const nbSet = new Set((adj.get(own[i].id) || []).map(x => x.id));
      for (let j = i + 1; j < own.length; j++) {
        if (!nbSet.has(own[j].id)) return true;
      }
    }
    return false;
  }

  // Snow Shamans: directly-connected masses of Ice hexes that have >= 1 unoccupied Ice hex.
  function snowIceMasses(s, baseGeometry) {
    const adj = baseGeometry(s.board);
    const iceHexes = s.board.filter(h => h.terrain === 'ice');
    const seen = new Set();
    const masses = [];
    for (const startHex of iceHexes) {
      if (seen.has(startHex.id)) continue;
      const comp = [startHex];
      seen.add(startHex.id);
      for (let i = 0; i < comp.length; i++) {
        for (const nb of adj.get(comp[i].id) || []) {
          if (nb.terrain === 'ice' && !seen.has(nb.id)) {
            seen.add(nb.id);
            comp.push(nb);
          }
        }
      }
      const open = comp.filter(h => !h.owner && !h.soloCube).map(h => h.id);
      if (open.length) masses.push(open);
    }
    return masses;
  }

  // Firewalkers Stronghold: count directly-connected groups of Firewalkers Structures on Pass.
  function firewalkersPassVp(s, baseGeometry) {
    const own = s.board.filter(h => h.owner === 'firewalkers' && h.building);
    if (!own.length) return 0;
    const adj = baseGeometry(s.board, s.bridges);
    const seen = new Set();
    let groups = 0;
    for (const startHex of own) {
      if (seen.has(startHex.id)) continue;
      groups++;
      const q = [startHex];
      seen.add(startHex.id);
      for (let i = 0; i < q.length; i++) {
        for (const nb of adj.get(q[i].id) || []) {
          if (nb.owner === 'firewalkers' && nb.building && !seen.has(nb.id)) {
            seen.add(nb.id);
            q.push(nb);
          }
        }
      }
    }
    return groups;
  }

  // Geologists Glowing Rock cycle helpers
  function geologistsBuildable(p) {
    if (!p?.ringTerrain) return [];
    const rocks = p.rocks || [];
    return wheel.filter(t => !rocks.includes(t) && (t === p.ringTerrain || rocks.some(r => wheelSteps(t, r) === 1)));
  }

  function geologistsRemovable(p) {
    const rocks = p?.rocks || [];
    return rocks.filter(t => wheel.some(u => !rocks.includes(u) && wheelSteps(t, u) === 1));
  }

  function geologistsCover(rocks, terrain) {
    const next = rocks.includes(terrain) ? [...rocks] : [...rocks, terrain];
    return next.length >= 7 ? [] : next;
  }

  function geologistsRockOptions(p, cmdType) {
    const out = [];
    for (const t of geologistsBuildable(p)) {
      const clears = (p.rocks?.length || 0) === 6;
      out.push({
        cmd: { type: cmdType, mode: 'add', terrain: t },
        label: '加盖辉石：' + lands[t] + (clears ? '（集满 7 枚清空）' : ''),
        detail: '在地形轮' + lands[t] + '上放置 1 枚辉石' + (clears ? '，7 色集满后立即清空全部辉石。' : '。')
      });
    }
    for (const t of geologistsRemovable(p)) {
      out.push({
        cmd: { type: cmdType, mode: 'remove', terrain: t },
        label: '移除辉石：' + lands[t],
        detail: '从地形轮' + lands[t] + '移除 1 枚辉石。'
      });
    }
    return out;
  }

  // Kingdom of Ember lava-flow reachability & step validation
  function emberStackAt(s, cellId) {
    const h = s.board.find(x => x.id === cellId);
    if (!h || h.terrain !== 'volcano') return 0;
    return s.emberStacks?.[cellId] ?? 1;
  }

  function canFinishLavaFrom(board, bridges, curId, stacks, oppHomes, baseGeometry, visitedRiver = new Set()) {
    const rawAdj = baseGeometry(board);
    const curHex = board.find(h => h.id === curId);
    const leaveCost = curHex.terrain === 'river' ? 0 : 1;
    const carried = stacks - leaveCost;
    if (carried < 1) return false;

    for (const nb of rawAdj.get(curId) || []) {
      if (nb.owner || nb.soloCube || nb.terrain === 'volcano') continue;
      const extraLoss = (nb.terrain === 'river' || oppHomes.has(nb.terrain)) ? 1 : 0;
      const rem = carried - extraLoss;
      if (rem < 1) continue;
      if (nb.terrain !== 'river') return true;
      if (!visitedRiver.has(nb.id)) {
        const nextVisited = new Set(visitedRiver);
        nextVisited.add(nb.id);
        if (canFinishLavaFrom(board, bridges, nb.id, rem, oppHomes, baseGeometry, nextVisited)) return true;
      }
    }
    return false;
  }

  function emberNextLavaTargets(board, bridges, curId, stacks, oppHomes, baseGeometry, visitedRiver = new Set()) {
    const rawAdj = baseGeometry(board);
    const curHex = board.find(h => h.id === curId);
    const leaveCost = curHex.terrain === 'river' ? 0 : 1;
    const carried = stacks - leaveCost;
    if (carried < 1) return [];
    const out = [];
    for (const nb of rawAdj.get(curId) || []) {
      if (nb.owner || nb.soloCube || nb.terrain === 'volcano') continue;
      if (nb.terrain === 'river' && visitedRiver.has(nb.id)) continue;
      const extraLoss = (nb.terrain === 'river' || oppHomes.has(nb.terrain)) ? 1 : 0;
      const rem = carried - extraLoss;
      if (rem < 1) continue;
      if (nb.terrain === 'river') {
        const nextVisited = new Set(visitedRiver);
        nextVisited.add(nb.id);
        if (!canFinishLavaFrom(board, bridges, nb.id, rem, oppHomes, baseGeometry, nextVisited)) continue;
      }
      out.push({ id: nb.id, terrain: nb.terrain, rem, extraLoss });
    }
    return out;
  }

  function emberReconcileTowns(s, baseGeometry) {
    if (!Array.isArray(s.towns) || !s.towns.some(t => t.owner === 'kingdom-of-ember' && t.anchorCell)) return s;
    const adj = baseGeometry(s.board, s.bridges);
    const towns = s.towns.map(t => {
      if (t.owner !== 'kingdom-of-ember' || !t.anchorCell) return t;
      const start = s.board.find(h => h.id === t.anchorCell && h.owner === 'kingdom-of-ember' && h.building);
      if (!start) return t;
      const comp = [start], seen = new Set([start.id]);
      for (let i = 0; i < comp.length; i++) {
        for (const nb of adj.get(comp[i].id) || []) {
          if (nb.owner === 'kingdom-of-ember' && nb.building && !seen.has(nb.id)) {
            seen.add(nb.id);
            comp.push(nb);
          }
        }
      }
      return { ...t, cells: comp.map(h => h.id).sort() };
    });
    return { ...s, towns };
  }

  function emberStartOptions(s, oppHomes, baseGeometry) {
    const anchored = new Set((s.towns || []).filter(t => t.owner === 'kingdom-of-ember' && t.anchorCell).map(t => t.anchorCell));
    const out = [];
    for (const h of s.board) {
      if (h.owner !== 'kingdom-of-ember' || !h.building || anchored.has(h.id)) continue;
      const stacks = emberStackAt(s, h.id);
      if (stacks < 2) continue;
      for (const step of emberNextLavaTargets(s.board, s.bridges, h.id, stacks, oppHomes, baseGeometry)) {
        out.push({
          cmd: { type: 'ember-lava-start', from: h.id, to: step.id },
          cell: h.id,
          rem: step.rem,
          label: '熔岩流：' + h.id + ' → ' + step.id + '（剩 ' + step.rem + ' 片）',
          detail: '将 ' + h.id + ' 的建筑携火山片移向 ' + step.id + '（' + lands[step.terrain] + '），原格留 1 片火山' + (step.extraLoss ? '，额外损耗 1 片' : '') + '。'
        });
      }
    }
    return out;
  }

  function emberCrossedRiverBridges(s, crossedRivers, baseGeometry) {
    if (!crossedRivers?.length || !s.bridgeSites?.length) return [];
    if ((s.bridges || []).filter(b => b.owner === 'kingdom-of-ember').length >= 3) return [];
    const rawAdj = baseGeometry(s.board);
    const crossed = new Set(crossedRivers);
    return s.bridgeSites.filter(site => {
      if ((s.bridges || []).some(b => (b.a === site.a && b.b === site.b) || (b.a === site.b && b.b === site.a))) return false;
      if (!s.board.some(h => (h.id === site.a || h.id === site.b) && h.owner === 'kingdom-of-ember' && h.building)) return false;
      const adjA = new Set((rawAdj.get(site.a) || []).map(x => x.id));
      return (rawAdj.get(site.b) || []).some(x => adjA.has(x.id) && crossed.has(x.id));
    });
  }

  return Object.freeze({
    ids,
    specialFortIds,
    catalog,
    isFiFan,
    initialChangelingSupply,
    cloneSupply,
    changelingDwellingChoices,
    changelingTakeDwelling,
    changelingNextSlot,
    changelingApplyUpgrade,
    changelingWorkerIncome,
    start,
    incomeVp,
    selkiesRiverValid,
    snowIceMasses,
    firewalkersPassVp,
    geologistsBuildable,
    geologistsRemovable,
    geologistsCover,
    geologistsRockOptions,
    emberStackAt,
    emberNextLavaTargets,
    emberReconcileTowns,
    emberStartOptions,
    emberCrossedRiverBridges
  });
});
