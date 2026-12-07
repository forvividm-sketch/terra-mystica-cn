(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.FrontierLandscapes = factory();
})(globalThis, function () {
  'use strict';

  const wheel = ['forest', 'lakes', 'swamp', 'plains', 'desert', 'wasteland', 'mountains'];
  const lands = {
    forest: '森林', lakes: '湖泊', swamp: '沼泽', plains: '平原',
    desert: '沙漠', wasteland: '荒原', mountains: '山地', ice: '冰原', volcano: '火山', river: '河流'
  };
  const cultNames = { fire: '火', water: '水', earth: '地', air: '风' };
  const elements = ['fire', 'water', 'earth', 'air'];

  // Official Mini-Expansion / Special Landscapes (EN pp.1-5, ZH-Hant pp.1-4, BGA v101 pp.1-4).
  const catalog = Object.freeze({
    auren: Object.freeze({
      id: 'auren', name: '宁静之树', prereq: 'none', art: 'auren',
      prereqText: '无建筑前提',
      effect: '铺好后，每当奥伦族在一条宗教轨升至第 10 格，获得 4 分。'
    }),
    witches: Object.freeze({
      id: 'witches', name: '渡鸦之巢', prereq: '2-temples', art: 'witches',
      prereqText: '至少 2 座神庙',
      effect: '需 2 座神庙。铺好后，每次新建城镇时须在常规 5 分与任选一条宗教轨推进 3 格之间二选一。'
    }),
    alchemists: Object.freeze({
      id: 'alchemists', name: '幽暗工坊', prereq: 'stronghold', art: 'alchemists',
      prereqText: '已建要塞',
      effect: '需要塞。铺下当时可一次性升一级航运和/或升一级铲率，免付祭司（仍付钱币与工人），照常得分。'
    }),
    darklings: Object.freeze({
      id: 'darklings', name: '营帐', prereq: 'stronghold', art: 'darklings',
      prereqText: '已建要塞',
      effect: '需要塞。营帐视为住宅（享受轮牌、恩惠与奖励卷的住宅计分），但不能升级。'
    }),
    halflings: Object.freeze({
      id: 'halflings', name: '半穴屋', prereq: 'stronghold', art: 'halflings',
      prereqText: '已建要塞',
      effect: '需要塞。每次改造与半穴屋直接相邻的地块时，总铲数少付 1 把（最少仍为 1 把）。'
    }),
    cultists: Object.freeze({
      id: 'cultists', name: '异教神殿', prereq: 'none', art: 'cultists',
      prereqText: '无建筑前提',
      effect: '终局宗教排名计分时打破平手：在每条大于 0 的宗教轨上视为多半格。'
    }),
    engineers: Object.freeze({
      id: 'engineers', name: '桥塔', prereq: 'none', art: 'engineers',
      prereqText: '无建筑前提',
      effect: '可从桥塔六个角点沿相邻两格公共边架设陆桥（消耗桥棋，不切断两侧邻接，计入要塞桥分）。'
    }),
    dwarves: Object.freeze({
      id: 'dwarves', name: '大隧道', prereq: 'none', art: 'dwarves',
      prereqText: '无建筑前提',
      effect: '从大隧道出发挖隧道可越过 2 格（距离 3）；获得轮末宗教奖励铲时可免费挖隧道用铲。'
    }),
    mermaids: Object.freeze({
      id: 'mermaids', name: '珊瑚礁', prereq: 'none', special: 'river-spade', art: 'mermaids',
      prereqText: '无建筑前提（花 1 铲铺在相邻河格）',
      effect: '花 1 铲放在与本族建筑直接相邻的空河格；不阻碍他派通行，可视同本族建筑起算航运与连片。'
    }),
    lakes: Object.freeze({
      id: 'lakes', name: '繁殖场', prereq: 'sanctuary', art: 'swarmlings',
      prereqText: '已建圣所',
      effect: '需圣所。本族城镇总建筑魔力达 14、21、28（有火 2 恩惠为 12、18、24）时，依次额外获得第 2、3、4 枚城镇板块。'
    }),
    wasteland: Object.freeze({
      id: 'wasteland', name: '混沌传送门', prereq: 'stronghold', special: 'stronghold-free', art: 'chaos-magicians',
      prereqText: '建成要塞当下免费放置',
      effect: '建成要塞时，可立即免费放置在地图上任意一格空荒原上。'
    }),
    giants: Object.freeze({
      id: 'giants', name: '智慧洞窟', prereq: 'temple', art: 'giants',
      prereqText: '至少 1 座神庙',
      effect: '需神庙。铺下当时可免费升一级铲率轨，并获得常规 6 分。'
    }),
    fakirs: Object.freeze({
      id: 'fakirs', name: '飞行学院', prereq: 'none', art: 'fakirs',
      prereqText: '无建筑前提',
      effect: '铺好后，每次使用飞毯行动额外获得 2 钱币。'
    }),
    desert: Object.freeze({
      id: 'desert', name: '流动市集', prereq: 'trading-post', special: 'transform-or-sandstorm', art: 'nomads',
      prereqText: '至少 1 座贸易站',
      effect: '需贸易站，可经改造或沙暴放置。他派在流动市集旁建造时，可选正常吸魔，或免费拿 1 钱币（不扣分）。'
    }),
    'ice-maidens': Object.freeze({
      id: 'ice-maidens', name: '临冬城', prereq: 'none', art: null,
      prereqText: '无建筑前提',
      effect: '铺好后，每次建造神庙获得 1 把免费铲，且须立即使用。'
    }),
    yetis: Object.freeze({
      id: 'yetis', name: '永冻峰', prereq: 'none', art: null,
      prereqText: '无建筑前提',
      effect: '铺下当时，可立即从公库向第三碗加入至多 2 枚新魔力筹码。'
    }),
    dragonlords: Object.freeze({
      id: 'dragonlords', name: '岩浆池', prereq: 'sanctuary', art: null,
      prereqText: '已建圣所',
      effect: '需圣所。铺好后，每轮收入阶段开始时从公库向第三碗加入 1 枚新魔力筹码。'
    }),
    acolytes: Object.freeze({
      id: 'acolytes', name: '献祭坛', prereq: 'none', special: 'cult-3', art: null,
      prereqText: '无建筑前提（任一宗教退 3 格改造非冰原地块）',
      effect: '选一条宗教轨退 3 格，将任一可达非冰原空地改为献祭坛；此后宗教倒退跨过充魔节点也获得充魔。'
    }),
    shapeshifters: Object.freeze({
      id: 'shapeshifters', name: '百幻星宫', prereq: 'none', art: null,
      prereqText: '无建筑前提',
      effect: '铺下当时，可免费将原生地形更换为任一未被对手占用的普通地形。'
    }),
    riverwalkers: Object.freeze({
      id: 'riverwalkers', name: '水上宫殿', prereq: 'none', special: 'river-priest', art: null,
      prereqText: '无建筑前提（花 1 祭司铺在相邻河格）',
      effect: '花 1 祭司放在与本族建筑直接相邻的空河格；不阻碍他派通行，可视同本族建筑起算航运与连片。'
    })
  });

  function cellOf(s, id) {
    if (!s?.landscapes) return null;
    return s.board.find(h => h.owner === id && h.building === 'landscape') || null;
  }

  function has(s, id) {
    return !!cellOf(s, id);
  }

  function prereqMet(id, n) {
    const entry = catalog[id];
    if (!entry) return false;
    switch (entry.prereq) {
      case 'none': return true;
      case '2-temples': return (n.temple || 0) >= 2;
      case 'temple': return (n.temple || 0) >= 1;
      case 'trading-post': return (n['trading-post'] || 0) >= 1;
      case 'sanctuary': return (n.sanctuary || 0) >= 1;
      case 'stronghold': return (n.stronghold || 0) >= 1;
      default: return false;
    }
  }

  function canPlace(s, id, n) {
    return !!s?.landscapes && !!catalog[id] && !has(s, id) && prereqMet(id, n);
  }

  function canPlaceByTransform(s, id, n) {
    if (!canPlace(s, id, n)) return false;
    const sp = catalog[id].special;
    return !sp || sp === 'transform-or-sandstorm';
  }

  function adjacentToDriller(s, cellId, geometry) {
    const driller = cellOf(s, 'halflings');
    if (!driller) return false;
    return geometry(s.board, s.bridges).get(driller.id).some(h => h.id === cellId);
  }

  // Consecutive axial neighbor pairs around hex (q,r); a Land Bridge runs along their shared edge to d1 + d2.
  const cornerPairs = [
    [[1, 0], [0, 1]],
    [[0, 1], [-1, 1]],
    [[-1, 1], [-1, 0]],
    [[-1, 0], [0, -1]],
    [[0, -1], [1, -1]],
    [[1, -1], [1, 0]]
  ];

  function landBridgeSites(s) {
    const tower = cellOf(s, 'engineers');
    if (!tower) return [];
    const byCoord = new Map(s.board.map(h => [h.q + ',' + h.r, h]));
    const existing = new Set((s.bridgeSites || []).map(({ a, b }) => (a < b ? a + ':' + b : b + ':' + a)));
    const out = [];
    for (const [d1, d2] of cornerPairs) {
      const f1 = byCoord.get((tower.q + d1[0]) + ',' + (tower.r + d1[1]));
      const f2 = byCoord.get((tower.q + d2[0]) + ',' + (tower.r + d2[1]));
      if (!f1 || !f2) continue;
      const target = byCoord.get((tower.q + d1[0] + d2[0]) + ',' + (tower.r + d1[1] + d2[1]));
      if (!target || target.terrain === 'river') continue;
      const a = tower.id < target.id ? tower.id : target.id;
      const b = tower.id < target.id ? target.id : tower.id;
      const key = a + ':' + b;
      if (!existing.has(key)) {
        existing.add(key);
        out.push({ a, b, landBridge: true });
      }
    }
    return out;
  }

  function downwardCharge(from, to) {
    let gain = 0;
    for (const [th, power] of [[10, 3], [7, 2], [5, 2], [3, 1]]) {
      if (from >= th && to < th) gain += power;
    }
    return gain;
  }

  function enqueue(s, job) {
    s.landscapeJobs = [...(s.landscapeJobs || []), job];
  }

  function onPlaced(s, who, api) {
    if (who === 'alchemists') {
      const p = s.players.alchemists;
      const canShip = p.coins >= 4 && !!api.shipVP('alchemists', p.shipping + 1);
      const canDig = p.digRate > 1 && p.coins >= 5 && p.workers >= 2;
      if (canShip || canDig) enqueue(s, { id: who, kind: 'alchemists-workshop' });
    } else if (who === 'giants') {
      if (s.players.giants.digRate > 1) enqueue(s, { id: who, kind: 'giants-cave' });
    } else if (who === 'yetis') {
      enqueue(s, { id: who, kind: 'yetis-peak' });
    } else if (who === 'shapeshifters') {
      enqueue(s, { id: who, kind: 'shapeshifters-polestar' });
    }
  }

  function jobOptions(s, api) {
    const job = s.landscapeJobs?.[0];
    if (!job) return [];
    const who = job.id, p = s.players[who], out = [];
    if (job.kind === 'witches-town') {
      out.push({ cmd: { type: 'landscape-witches', reward: 'vp' }, label: '渡鸦之巢 · 获得 5 分', detail: '新建城镇：选择常规派系奖励 5 分。' });
      for (const el of elements) {
        const to = Math.min(api.cap(s, who, el), p.cult[el] + 3);
        out.push({
          cmd: { type: 'landscape-witches', reward: 'cult', element: el },
          label: '渡鸦之巢 · ' + cultNames[el] + '教 ' + p.cult[el] + ' → ' + to,
          detail: '新建城镇：改为在' + cultNames[el] + '教推进至多 3 格。'
        });
      }
      return out;
    }
    if (job.kind === 'alchemists-workshop') {
      const sVp = api.shipVP('alchemists', p.shipping + 1);
      const advBonus = s.fleet ? api.roundPoints(s, 'advance') : 0;
      const canShip = !!sVp && p.coins >= 4;
      const canDig = p.digRate > 1 && p.coins >= 5 && p.workers >= 2;
      if (canShip && canDig && p.coins >= 9) {
        const vp = sVp + 6 + 2 * advBonus;
        out.push({
          cmd: { type: 'landscape-alchemists', ship: true, dig: true },
          label: '幽暗工坊 · 升航运并降铲费',
          detail: '免祭司支付 9 钱币、2 工人，航运升至 ' + (p.shipping + 1) + ' 级且每铲降至 ' + (p.digRate - 1) + ' 工人，得 ' + vp + ' 分。'
        });
      }
      if (canShip) {
        const vp = sVp + advBonus;
        out.push({
          cmd: { type: 'landscape-alchemists', ship: true, dig: false },
          label: '幽暗工坊 · 升航运',
          detail: '免祭司支付 4 钱币，航运升至 ' + (p.shipping + 1) + ' 级，得 ' + vp + ' 分。'
        });
      }
      if (canDig) {
        const vp = 6 + advBonus;
        out.push({
          cmd: { type: 'landscape-alchemists', ship: false, dig: true },
          label: '幽暗工坊 · 降铲费',
          detail: '免祭司支付 5 钱币、2 工人，每铲降至 ' + (p.digRate - 1) + ' 工人，得 ' + vp + ' 分。'
        });
      }
      out.push({ cmd: { type: 'landscape-alchemists', ship: false, dig: false }, label: '不升级', detail: '结束幽暗工坊一次性升级窗口。' });
      return out;
    }
    if (job.kind === 'giants-cave') {
      const vp = 6 + (s.fleet ? api.roundPoints(s, 'advance') : 0);
      if (p.digRate > 1) {
        out.push({
          cmd: { type: 'landscape-giants', take: true },
          label: '智慧洞窟 · 免费降铲费（+' + vp + ' 分）',
          detail: '免费将每铲降至 ' + (p.digRate - 1) + ' 工人，得 ' + vp + ' 分。'
        });
      }
      out.push({ cmd: { type: 'landscape-giants', take: false }, label: '放弃升级', detail: '不使用智慧洞窟的免费升级。' });
      return out;
    }
    if (job.kind === 'yetis-peak') {
      for (const count of [2, 1, 0]) {
        out.push({
          cmd: { type: 'landscape-yetis', count },
          label: count ? '永冻峰 · 第三碗 +' + count + ' 枚筹码' : '不领取筹码',
          detail: count ? '从公库向第三碗直接放入 ' + count + ' 枚新魔力筹码。' : '放弃永冻峰筹码。'
        });
      }
      return out;
    }
    if (job.kind === 'shapeshifters-polestar') {
      const taken = api.homeTerrains(s, who);
      for (const t of wheel) {
        if (t !== p.currentTerrain && !taken.has(t)) {
          out.push({
            cmd: { type: 'landscape-polestar', terrain: t },
            label: '百幻星宫 · 家园改为' + lands[t],
            detail: '免费将原生地形更换为' + lands[t] + '。'
          });
        }
      }
      out.push({ cmd: { type: 'landscape-skip' }, label: '保持当前原生地形', detail: '不更换原生地形。' });
      return out;
    }
    if (job.kind === 'chaos-portal') {
      for (const h of s.board) {
        if (h.terrain === 'wasteland' && !h.owner && !h.soloCube) {
          out.push({
            cmd: { type: 'landscape-chaos', id: h.id },
            cell: h.id,
            label: h.id + ' 放置混沌传送门',
            detail: '要塞建成效果：在空荒原 ' + h.id + ' 免费放置混沌传送门。'
          });
        }
      }
      out.push({ cmd: { type: 'landscape-skip' }, label: '不放置混沌传送门', detail: '放弃本次要塞免费放置机会。' });
      return out;
    }
    if (job.kind === 'ice-maidens-spade') {
      const reach = api.buildReach(s, who, p.shipping + api.temporaryShipping(s, who));
      for (const h of s.board) {
        if (h.owner || h.soloCube || !reach.has(h.id) || !wheel.includes(h.terrain)) continue;
        for (const r of api.routesFor(s, who, h.terrain)) {
          if (r.spades !== 1) continue;
          out.push({
            cmd: { type: 'landscape-ice-spade', id: h.id, terrain: r.terrain },
            cell: h.id,
            label: h.id + ' 改为' + lands[r.terrain],
            detail: '临冬城奖励 1 铲：将 ' + h.id + ' 改为' + lands[r.terrain] + '。'
          });
        }
      }
      out.push({ cmd: { type: 'landscape-skip' }, label: '放弃临冬城奖励铲', detail: '不使用本次神庙附赠的 1 把铲。' });
      return out;
    }
    return out;
  }

  const ids = Object.freeze(Object.keys(catalog));

  return Object.freeze({
    ids,
    catalog,
    cellOf,
    has,
    prereqMet,
    canPlace,
    canPlaceByTransform,
    adjacentToDriller,
    landBridgeSites,
    downwardCharge,
    enqueue,
    onPlaced,
    jobOptions
  });
});
