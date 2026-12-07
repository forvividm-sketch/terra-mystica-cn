(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.FrontierFanBase = factory();
  }
})(globalThis, function () {
  'use strict';

  const elements = ['fire', 'water', 'earth', 'air'];
  const cultNames = { fire: '火', water: '水', earth: '地', air: '风' };
  const standardTrack = Object.freeze({
    workerTrack: Object.freeze([1, 2, 3, 4, 5, 6, 7, 8, 8]),
    coinTrack: Object.freeze([0, 2, 4, 6, 8]),
    powerTrack: Object.freeze([0, 1, 2, 4, 6]),
    templePriests: Object.freeze([0, 1, 2, 3]),
    templePower: Object.freeze([0, 0, 0, 0]),
    templeCoinTrack: Object.freeze([0, 0, 0, 0])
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
    architects: {
      name: '建筑师',
      english: 'Architects',
      color: 'red',
      terrain: 'wasteland',
      vp: 20,
      coins: 15,
      workers: 3,
      priests: 0,
      bowls: [3, 9, 0],
      cult: { fire: 1, water: 0, earth: 0, air: 1 },
      economy: { ...standardCosts, ...standardTrack },
      stronghold: { coins: 6, workers: 4, priestsCost: 0, power: 4, specialAction: true },
      dig: { initial: 3, min: 1, coins: 5, workers: 2, priests: 1, vp: 6 },
      shipping: { initial: 0, max: 3, coins: 4, priests: 1, advanceVp: [2, 3, 4] },
      innate: '每座本族桥梁为所连建筑群提供 1 点建城魔力，但不计入建城最少建筑数，也不触发吸魔。可花一主要行动支付 1 祭司架桥。执行「改造并建住宅」时，每有一座连接本族建筑与目标格的本族桥，本次改造少需 1 铲（可减至 0 铲）；仅改地不建宅不可减免。',
      strongholdText: '建成后每轮可用一次特殊行动：将地图上 1 座本族桥移至另一处合法桥位并得 3 分；移桥后每个既有本族城镇仍须满足建城所需的建筑数与魔力值。'
    },
    archivists: {
      name: '档案员',
      english: 'Archivists',
      color: 'yellow',
      terrain: 'desert',
      vp: 20,
      coins: 15,
      workers: 3,
      priests: 0,
      bowls: [5, 7, 0],
      cult: { fire: 0, water: 0, earth: 0, air: 0 },
      economy: {
        ...standardCosts,
        ...standardTrack,
        workerTrack: Object.freeze([2, 3, 4, 5, 5, 6, 7, 8, 8])
      },
      stronghold: { coins: 6, workers: 4, priestsCost: 0, power: 2, specialAction: false },
      dig: { initial: 3, min: 1, coins: 5, workers: 2, priests: 1, vp: 6 },
      shipping: { initial: 0, max: 3, coins: 4, priests: 1, advanceVp: [2, 3, 4] },
      innate: '参局时本局奖励卷池额外多抽 1 张（共人数加 4 张）。任何轮次均不领取第三阶段宗教奖励。每次让过并选新奖励卷时，所选卷上每有 1 枚积币另充 2 魔力。',
      strongholdText: '建成后，在第 1–5 轮让过归还所持奖励卷时，改为从可用卷中选取 2 张新奖励卷（刚归还的卷仍不可取回）。'
    },
    atlanteans: {
      name: '亚特兰蒂斯人',
      english: 'Atlanteans',
      color: 'blue',
      terrain: 'lakes',
      vp: 20,
      coins: 15,
      workers: 3,
      priests: 0,
      bowls: [11, 1, 0],
      cult: { fire: 1, water: 1, earth: 0, air: 0 },
      economy: { ...standardCosts, ...standardTrack, sanctuaryCoins: 8 },
      stronghold: { coins: 0, workers: 0, priestsCost: 0, power: 6, specialAction: false, startBuilt: true },
      dig: { initial: 3, min: 1, coins: 4, workers: 1, priests: 1, vp: 4 },
      shipping: { initial: 0, max: 3, coins: 4, priests: 1, advanceVp: [2, 3, 4] },
      innate: '开局不放 2 座住宅，改为在常规住宅摆完后放置要塞（与混沌法师同桌时按顺位先后放置），要塞直接成为初始城镇并在起始建筑放完后立即选 1 枚城镇板块领奖，该镇不再得第 2 枚城镇板块。可花一主要行动支付 2 工人架桥；升级铲率仅需 1 工人、4 钱币、1 祭司并得 4 分。',
      strongholdText: '包含要塞的连通建筑群总建筑魔力首次达到或超过 7／10／16 时，立即依次获得：免费升 1 级航运并得轨道分／四条宗教轨各进 2 格／得 20 分。'
    },
    'chash-dallah': {
      name: '沙达拉',
      english: 'Chash Dallah',
      color: 'green',
      terrain: 'forest',
      vp: 20,
      coins: 15,
      workers: 3,
      priests: 0,
      bowls: [5, 7, 0],
      cult: { fire: 0, water: 0, earth: 1, air: 1 },
      economy: {
        ...standardCosts,
        ...standardTrack,
        coinTrack: Object.freeze([0, 2, 4, 7, 11]),
        powerTrack: Object.freeze([0, 1, 2, 3, 4])
      },
      stronghold: { coins: 6, workers: 4, priestsCost: 0, power: 0, coinIncome: 4, specialAction: false },
      dig: null,
      fixedDigWorkers: 3,
      shipping: { initial: 0, max: 3, coins: 4, priests: 1, advanceVp: [2, 3, 4] },
      innate: '不可升级铲率（固定 3 工人 1 铲），改为拥有专属收入轨（初态每轮 +2 钱币）：可花一主要行动付 2 工人、2 钱币推进 1 格，依次得 1／2／3／4 分并累加 +1 工人、+2 钱币、+1 工人、+2 钱币收入。',
      strongholdText: '每轮收入增加 4 钱币；执行版图公共魔力行动时，每应从第三碗移回第一碗的 1 魔力可改付 1 钱币（可部分替代）。'
    },
    'children-of-the-wyrm': {
      name: '古龙之裔',
      english: 'Children of the Wyrm',
      color: 'black',
      terrain: 'swamp',
      vp: 20,
      coins: 12,
      workers: 3,
      priests: 0,
      bowls: [5, 7, 0],
      cult: { fire: 0, water: 1, earth: 1, air: 0 },
      economy: {
        ...standardCosts,
        ...standardTrack,
        houseCoins: 2,
        houseNeighborCoins: 1,
        tradeCoins: 3,
        templeCoins: 8,
        templeNeighborCoins: 4,
        sanctuaryCoins: 10,
        sanctuaryNeighborCoins: 5
      },
      stronghold: { coins: 10, neighborCoins: 5, workers: 4, priestsCost: 0, power: 4, specialAction: true },
      dig: { initial: 3, min: 1, coins: 5, workers: 2, priests: 1, vp: 6 },
      shipping: { initial: 0, max: 3, coins: 4, priests: 1, advanceVp: [2, 3, 4] },
      innate: '被动吸魔少扣 1 分（吸 1–2 魔力扣 0 分）。从第二碗永久牺牲 1 枚筹码时，可将至多 2 枚筹码从第二碗移入第三碗。全部建筑均有邻接优惠价（住宅 1／2 币、贸易站 3／6 币、神庙 4／8 币、要塞与圣所 5／10 币）。',
      strongholdText: '建成时立即把此前移出游戏的筹码补回第一碗至总计 12 枚。此后每轮可用一次特殊行动，从任意碗取至多 2 枚筹码依次放入邻接本族建筑或已有水上筹码的河格；连续筹码链毗邻的地块与建筑仅对本族视为直接相邻。'
    },
    conspirators: {
      name: '密谋者',
      english: 'Conspirators',
      color: 'gray',
      terrain: 'mountains',
      vp: 20,
      coins: 15,
      workers: 3,
      priests: 0,
      bowls: [5, 7, 0],
      cult: { fire: 0, water: 0, earth: 0, air: 0 },
      economy: {
        ...standardCosts,
        ...standardTrack,
        coinTrack: Object.freeze([0, 3, 5, 7, 10])
      },
      stronghold: { coins: 6, workers: 4, priestsCost: 0, power: 0, specialAction: true },
      dig: { initial: 3, min: 1, coins: 5, workers: 2, priests: 1, vp: 6 },
      shipping: { initial: 0, max: 3, coins: 4, priests: 1, advanceVp: [2, 3, 4] },
      innate: '每领取 1 枚恩惠板块，额外获得 2 钱币。',
      strongholdText: '建成时立即领取 1 枚恩惠板块（并得 2 钱币）。此后每轮可用一次特殊行动，退回 1 枚所持恩惠并按该片格数在对应宗教轨后退（不增减魔力、不退还既往收益），再改拿另一款恩惠并照常结算推进、充魔与 2 钱币。'
    },
    djinn: {
      name: '灯神',
      english: 'Djinn',
      color: 'yellow',
      terrain: 'desert',
      vp: 20,
      coins: 15,
      workers: 3,
      priests: 0,
      bowls: [5, 7, 0],
      cult: { fire: 0, water: 0, earth: 0, air: 0 },
      setupCultSteps: 2,
      economy: { ...standardCosts, ...standardTrack },
      stronghold: { coins: 6, workers: 3, priestsCost: 0, power: 4, specialAction: false },
      dig: { initial: 3, min: 1, coins: 5, workers: 2, priests: 1, vp: 6 },
      shipping: { initial: 0, max: 3, coins: 4, priests: 1, advanceVp: [2, 3, 4] },
      innate: '开局任选一条宗教轨从 2 格起步，并持有 3 盏神灯。可花一主要行动弃 1 盏神灯，对调本族两条宗教轨的当前格数（不增减魔力；若目标轨第 10 格已被对手占据则不可换入）。',
      strongholdText: '建成后每次让过时，宗教团棋盘常驻席上每有 1 名本族祭司得 1 分。'
    },
    'dynion-geifr': {
      name: '山羊族',
      english: 'Dynion Geifr',
      color: 'gray',
      terrain: 'mountains',
      vp: 20,
      coins: 15,
      workers: 2,
      priests: 0,
      bowls: [5, 7, 0],
      cult: { fire: 2, water: 0, earth: 1, air: 1 },
      startFavors: Object.freeze(['favor-fire-2']),
      economy: {
        ...standardCosts,
        ...standardTrack,
        houseWorkers: 2,
        workerTrack: Object.freeze([2, 3, 4, 5, 6, 7, 8, 9, 9]),
        templePriests: Object.freeze([0, 1, 1, 2]),
        templePower: Object.freeze([0, 0, 5, 5])
      },
      stronghold: { coins: 6, workers: 4, priestsCost: 0, power: 4, specialAction: false },
      dig: { initial: 3, min: 1, coins: 5, workers: 2, priests: 1, vp: 6 },
      shipping: { initial: 0, max: 3, coins: 4, priests: 1, advanceVp: [2, 3, 4] },
      innate: '开局自带火 2 恩惠（火教 2 格起步）。免费兑换 1 名祭司可得 2 工人与 2 钱币。所有本族建筑的魔力值均为 2（住宅须付 2 工人、2 钱币）。',
      strongholdText: '建成时立即获得 2 名祭司；包含本族要塞的连通建筑群仅需 3 座建筑即可建城（仍须满足所需魔力值）。'
    },
    enlightened: {
      name: '觉醒者',
      english: 'The Enlightened',
      color: 'green',
      terrain: 'forest',
      vp: 20,
      coins: 15,
      workers: 3,
      priests: 0,
      bowls: [5, 7, 0],
      cult: { fire: 0, water: 0, earth: 0, air: 2 },
      economy: {
        ...standardCosts,
        ...standardTrack,
        templeWorkers: 0,
        templePriestsCost: 1,
        sanctuaryWorkers: 0,
        sanctuaryPriestsCost: 2,
        workerTrack: Object.freeze([0, 0, 0, 0, 0, 0, 0, 0, 0]),
        dwellingPowerTrack: Object.freeze([3, 5, 8, 10, 13, 15, 18, 20, 23]),
        coinTrack: Object.freeze([0, 2, 4, 7, 11]),
        powerTrack: Object.freeze([0, 1, 2, 3, 4])
      },
      stronghold: { coins: 4, workers: 0, priestsCost: 1, power: 0, specialAction: true },
      dig: { initial: 3, min: 1, coins: 5, workers: 2, priests: 1, vp: 6, usesPower: true },
      shipping: { initial: 0, max: 3, coins: 4, priests: 1, advanceVp: [2, 3, 4] },
      innate: '住宅轨道产出魔力而非工人；神庙、要塞、圣所改付祭司与钱币。改造地形每铲改付 3／2／1 点魔力而非工人。本族回合任意时刻可伴随主行动付 1 钱币向第一碗加入 1 枚新魔力筹码。',
      strongholdText: '建成后用魔力免费兑换祭司、工人或钱币时均获得双份（2 祭司／2 工人／2 钱币）；每轮还可用一次特殊行动充 4 魔力。'
    },
    goblins: {
      name: '哥布林',
      english: 'Goblins',
      color: 'black',
      terrain: 'swamp',
      vp: 20,
      coins: 15,
      workers: 3,
      priests: 0,
      bowls: [5, 7, 0],
      cult: { fire: 0, water: 0, earth: 1, air: 1 },
      economy: { ...standardCosts, ...standardTrack, templeCoins: 6 },
      stronghold: { coins: 6, workers: 4, priestsCost: 0, power: 4, specialAction: false },
      dig: { initial: 3, min: 1, coins: 5, workers: 2, priests: 1, vp: 6 },
      shipping: { initial: 0, max: 3, coins: 4, priests: 1, advanceVp: [2, 3, 4] },
      innate: '开局持有 1 枚宝藏；每次建成神庙或圣所除恩惠外另得 1 枚宝藏。可花一主要行动弃 1 枚宝藏并选一类本族在场建筑领奖：每座住宅充 1 魔力／每座贸易站得 2 钱币／每座神庙得 1 工人／大型建筑中要塞进 1 格宗教、圣所进 2 格宗教。',
      strongholdText: '建成后，每次建立城镇除城镇板块外另得 1 枚宝藏。'
    },
    prospectors: {
      name: '探矿者',
      english: 'Prospectors',
      color: 'brown',
      terrain: 'plains',
      vp: 20,
      coins: 15,
      workers: 2,
      priests: 0,
      bowls: [8, 4, 0],
      cult: { fire: 0, water: 0, earth: 3, air: 0 },
      economy: {
        ...standardCosts,
        ...standardTrack,
        sanctuaryCoins: 8,
        workerTrack: Object.freeze([1, 2, 3, 4, 4, 5, 5, 6, 6]),
        coinTrack: Object.freeze([0, 4, 7, 9, 10]),
        templePriests: Object.freeze([0, 0, 1, 1]),
        templeCoinTrack: Object.freeze([0, 3, 3, 7])
      },
      stronghold: { coins: 11, workers: 4, priestsCost: 0, power: 3, specialAction: true },
      dig: null,
      usesGoldenSpades: true,
      shipping: { initial: 0, max: 3, coins: 4, priests: 1, advanceVp: [2, 3, 4] },
      innate: '不可用普通铲改地，每获 1 把普通铲改为获得 1 名祭司。执行「改造并建造」时改为购买金铲：每步付 4 钱币，每买 1 把金铲另得 1 分并充 1 魔力。',
      strongholdText: '建成后每把金铲降至 3 钱币；此后每轮可用一次特殊行动，按地图上其他玩家的贸易站总数每座获得 1 钱币。'
    },
    'time-travelers': {
      name: '时间旅人',
      english: 'Time Travelers',
      color: 'brown',
      terrain: 'plains',
      vp: 20,
      coins: 15,
      workers: 3,
      priests: 0,
      bowls: [5, 7, 0],
      cult: { fire: 2, water: 0, earth: 0, air: 0 },
      economy: { ...standardCosts, ...standardTrack, sanctuaryCoins: 8 },
      stronghold: { coins: 8, workers: 4, priestsCost: 0, power: 2, specialAction: true },
      dig: null,
      fixedDigWorkers: 3,
      shipping: { initial: 0, max: 3, coins: 4, priests: 1, advanceVp: [2, 3, 4] },
      innate: '固定 3 工人 1 铲。行动得分不看本轮计分牌，改为同时结算上一轮与下一轮两张计分牌（第 1 轮与第 6 轮首尾相接，事件相同则叠加得分）；第三阶段宗教奖励仍按本轮计分牌结算。',
      strongholdText: '建成后每轮可用一次特殊行动：将第一碗至多 4 枚魔力筹码直接移入第三碗。'
    },
    treasurers: {
      name: '司库',
      english: 'Treasurers',
      color: 'red',
      terrain: 'wasteland',
      vp: 20,
      coins: 15,
      workers: 4,
      priests: 0,
      bowls: [4, 8, 0],
      cult: { fire: 2, water: 0, earth: 0, air: 0 },
      economy: {
        ...standardCosts,
        ...standardTrack,
        workerTrack: Object.freeze([0, 1, 2, 2, 3, 4, 5, 6, 6]),
        coinTrack: Object.freeze([0, 2, 2, 4, 6]),
        powerTrack: Object.freeze([0, 1, 1, 3, 5]),
        templePriests: Object.freeze([0, 1, 1, 2]),
        templePower: Object.freeze([0, 0, 4, 4])
      },
      stronghold: { coins: 6, workers: 4, priestsCost: 0, power: 4, specialAction: false },
      dig: { initial: 3, min: 1, coins: 5, workers: 2, priests: 1, vp: 6 },
      shipping: { initial: 0, max: 3, coins: 4, priests: 1, advanceVp: [2, 3, 4] },
      innate: '收入阶段可将新获的钱币、工人、祭司任意数量存入金库（库内资源暂不可用）；下一轮开始领取新收入前，金库内所有资源翻倍取出至个人面板。',
      strongholdText: '建成后，在行动或奖励结算中每当获得钱币、工人或祭司的当下，亦可将其中任意数量存入金库（取出翻倍资源不重复触发，不可存入既有旧资源）。'
    },
    wisps: {
      name: '湖光精灵',
      english: 'Wisps',
      color: 'blue',
      terrain: 'lakes',
      vp: 20,
      coins: 15,
      workers: 3,
      priests: 0,
      bowls: [7, 5, 0],
      cult: { fire: 0, water: 1, earth: 0, air: 1 },
      economy: { ...standardCosts, ...standardTrack },
      stronghold: { coins: 4, workers: 4, priestsCost: 0, power: 3, specialAction: false },
      dig: { initial: 3, min: 1, coins: 5, workers: 2, priests: 1, vp: 6 },
      shipping: { initial: 0, max: 3, coins: 4, priests: 1, advanceVp: [2, 3, 4] },
      innate: '每建成 1 座贸易站，可立即用恰好 1 把免费铲改造其直接相邻的 1 处普通空地（不可补付工人多改，也不可当手立即建宅）。',
      strongholdText: '建成时立即获得 7 分，并在地图上任一空湖泊格免费放置 1 座住宅（无视可达性限制，但该格在行动前须已是湖泊）。'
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
          shipping: Object.freeze({ ...item.shipping, advanceVp: Object.freeze([...item.shipping.advanceVp]) })
        })
      ])
    )
  );

  const ids = Object.freeze(Object.keys(catalog));
  const specialFortIds = Object.freeze(ids.filter(id => catalog[id].stronghold.specialAction));

  function isBaseFan(id) {
    return Object.hasOwn(catalog, id);
  }

  function start(id) {
    const d = catalog[id];
    if (!d) throw Error('未知粉丝派系：' + id);
    return {
      coins: d.coins,
      workers: d.workers,
      priests: d.priests,
      vp: d.vp,
      bowls: [...d.bowls],
      cult: { ...d.cult },
      favors: d.startFavors ? [...d.startFavors] : [],
      shipping: d.shipping.initial,
      digRate: d.dig ? d.dig.initial : d.fixedDigWorkers || null,
      ...(d.stronghold.specialAction ? { strongholdUsed: false } : {}),
      ...(id === 'atlanteans' ? { atlanteansMilestones: { m7: false, m10: false, m16: false } } : {}),
      ...(id === 'chash-dallah' ? { chashTrack: 0 } : {}),
      ...(id === 'djinn' ? { lamps: 3 } : {}),
      ...(id === 'goblins' ? { treasures: 1 } : {}),
      ...(id === 'treasurers' ? { treasury: { coins: 0, workers: 0, priests: 0 } } : {})
    };
  }

  function chashIncome(level = 0) {
    return {
      coins: [2, 2, 4, 4, 6][level] || 2,
      workers: [0, 1, 1, 2, 2][level] || 0
    };
  }

  function chashAdvanceVp(nextLevel) {
    return [0, 1, 2, 3, 4][nextLevel] || 0;
  }

  // Exact Bowl III payment + Bowl II sacrifice accounting for Children of the Wyrm's 1:2 burn rate.
  function powerPayment(id, bowls, price) {
    if (price <= 0) return { legal: true, burn: 0, bowls: [...bowls] };
    const [i, ii, iii] = bowls;
    const deficit = Math.max(0, price - iii);
    if (deficit === 0) return { legal: true, burn: 0, bowls: [i + price, ii, iii - price] };
    if (id === 'children-of-the-wyrm') {
      const burn = Math.ceil(deficit / 2);
      if (ii < burn + deficit) return { legal: false, burn, bowls };
      const moved = Math.min(2 * burn, ii - burn);
      return { legal: true, burn, bowls: [i + price, ii - burn - moved, iii + moved - price] };
    }
    const burn = deficit;
    if (2 * burn > ii) return { legal: false, burn, bowls };
    return { legal: true, burn, bowls: [i + price, ii - 2 * burn, iii + burn - price] };
  }

  function structureCoins(id, building, near) {
    const d = catalog[id];
    if (!d) return null;
    const ec = d.economy;
    if (building === 'dwelling') return near && ec.houseNeighborCoins !== undefined ? ec.houseNeighborCoins : ec.houseCoins;
    if (building === 'trading-post') return ec.tradeCoins * (near ? 1 : 2);
    if (building === 'temple') return near && ec.templeNeighborCoins !== undefined ? ec.templeNeighborCoins : ec.templeCoins;
    if (building === 'sanctuary') return near && ec.sanctuaryNeighborCoins !== undefined ? ec.sanctuaryNeighborCoins : ec.sanctuaryCoins;
    if (building === 'stronghold') return near && d.stronghold.neighborCoins !== undefined ? d.stronghold.neighborCoins : d.stronghold.coins;
    return null;
  }

  function wyrmAdjacency(board, bridges, wyrmTokens, baseGeometry) {
    const base = baseGeometry(board, bridges);
    if (!wyrmTokens?.length) return base;
    const rawEdges = baseGeometry(board);
    const tokenSet = new Set(wyrmTokens);
    const visited = new Set();
    const out = new Map();
    for (const [k, list] of base.entries()) out.set(k, [...list]);
    const byId = new Map(board.map(h => [h.id, h]));

    for (const rId of tokenSet) {
      if (visited.has(rId) || !byId.has(rId)) continue;
      const chain = [rId];
      visited.add(rId);
      for (let i = 0; i < chain.length; i++) {
        for (const nb of rawEdges.get(chain[i]) || []) {
          if (tokenSet.has(nb.id) && !visited.has(nb.id)) {
            visited.add(nb.id);
            chain.push(nb.id);
          }
        }
      }
      const shores = [];
      const seenShore = new Set();
      for (const cId of chain) {
        for (const nb of rawEdges.get(cId) || []) {
          if (nb.terrain !== 'river' && !seenShore.has(nb.id)) {
            seenShore.add(nb.id);
            shores.push(nb);
          }
        }
      }
      for (const u of shores) {
        const cur = out.get(u.id);
        const curIds = new Set(cur.map(x => x.id));
        for (const v of shores) {
          if (u.id !== v.id && !curIds.has(v.id)) {
            curIds.add(v.id);
            cur.push(v);
          }
        }
      }
    }
    return out;
  }

  function wyrmRiverTargets(s, baseGeometry) {
    const rawEdges = baseGeometry(s.board);
    const tokenSet = new Set(s.wyrmTokens || []);
    const out = [];
    for (const h of s.board) {
      if (h.terrain !== 'river' || tokenSet.has(h.id)) continue;
      const around = rawEdges.get(h.id) || [];
      if (around.some(x => (x.owner === 'children-of-the-wyrm' && x.building) || tokenSet.has(x.id))) {
        out.push(h.id);
      }
    }
    return out;
  }

  function architectsBridgeDiscount(s, cellId) {
    if (!s.bridges?.length) return 0;
    const byId = new Map(s.board.map(h => [h.id, h]));
    let discount = 0;
    for (const b of s.bridges) {
      if (b.owner !== 'architects') continue;
      const otherId = b.a === cellId ? b.b : b.b === cellId ? b.a : null;
      if (!otherId) continue;
      const other = byId.get(otherId);
      if (other && other.owner === 'architects' && other.building) discount++;
    }
    return discount;
  }

  function architectsMoveOptions(s, baseGeometry, buildingPower) {
    const ownBridges = (s.bridges || []).filter(b => b.owner === 'architects');
    if (!ownBridges.length || !s.bridgeSites?.length) return [];
    const reqPower = s.players.architects.favors.includes('favor-fire-2') ? 6 : 7;
    const archTowns = (s.towns || []).filter(t => t.owner === 'architects' && !t.extra);
    const out = [];

    for (const oldB of ownBridges) {
      const remainingBridges = s.bridges.filter(b => !(b.a === oldB.a && b.b === oldB.b && b.owner === 'architects'));
      const candidates = s.bridgeSites.filter(site => {
        if ((site.a === oldB.a && site.b === oldB.b) || (site.a === oldB.b && site.b === oldB.a)) return false;
        if (remainingBridges.some(b => (b.a === site.a && b.b === site.b) || (b.a === site.b && b.b === site.a))) return false;
        return s.board.some(c => (c.id === site.a || c.id === site.b) && c.owner === 'architects' && c.building);
      });

      for (const site of candidates) {
        const nextBridges = [...remainingBridges, { a: site.a, b: site.b, owner: 'architects' }];
        const adj = baseGeometry(s.board, nextBridges);
        let valid = true;
        for (const town of archTowns) {
          const seedId = town.cells.find(cid => {
            const h = s.board.find(x => x.id === cid);
            return h && h.owner === 'architects' && h.building;
          });
          if (!seedId) { valid = false; break; }
          const comp = [s.board.find(x => x.id === seedId)];
          const seen = new Set([seedId]);
          for (let i = 0; i < comp.length; i++) {
            for (const nb of adj.get(comp[i].id) || []) {
              if (nb.owner === 'architects' && nb.building && !seen.has(nb.id)) {
                seen.add(nb.id);
                comp.push(nb);
              }
            }
          }
          const reqCount = comp.some(h => h.building === 'sanctuary') ? 3 : 4;
          const bPower = nextBridges.filter(b => b.owner === 'architects' && (seen.has(b.a) || seen.has(b.b))).length;
          const totalPower = comp.reduce((sum, h) => sum + buildingPower(h.building, 'architects'), 0) + bPower;
          if (comp.length < reqCount || totalPower < reqPower) {
            valid = false;
            break;
          }
        }
        if (valid) {
          out.push({
            cmd: { type: 'architects-move-bridge', fromA: oldB.a, fromB: oldB.b, a: site.a, b: site.b },
            cell: site.a,
            label: '移桥 ' + oldB.a + '↔' + oldB.b + ' → ' + site.a + '↔' + site.b + '（+3 分）',
            detail: '要塞特殊行动：将 ' + oldB.a + '↔' + oldB.b + ' 的桥移至 ' + site.a + '↔' + site.b + '，获得 3 分。'
          });
        }
      }
    }
    return out;
  }

  return Object.freeze({
    ids,
    specialFortIds,
    catalog,
    elements,
    cultNames,
    isBaseFan,
    start,
    chashIncome,
    chashAdvanceVp,
    powerPayment,
    structureCoins,
    wyrmAdjacency,
    wyrmRiverTargets,
    architectsBridgeDiscount,
    architectsMoveOptions
  });
});
