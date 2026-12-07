(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BuildCase = factory();
})(globalThis, function () {
  'use strict';

  const scenario = 'witches-engineers-build-v1';
  const names = { witches: '女巫', engineers: '工程师' };
  const factions = {
    witches: { terrain: 'forest', coinCost: 2, other: 'engineers' },
    engineers: { terrain: 'mountains', coinCost: 1, other: 'witches' }
  };
  const terrain = [
    ['plains','swamp','lakes','river','forest'],
    ['desert','forest','forest','river','mountains','plains'],
    ['lakes','forest','forest','forest','river'],
    ['plains','mountains','mountains','mountains','river','desert'],
    ['wasteland','swamp','desert','mountains','river']
  ];
  const pieces = {
    B2: ['witches','dwelling'], C3: ['witches','temple'],
    D3: ['engineers','temple'], D4: ['engineers','dwelling']
  };

  function initial() {
    const board = terrain.flatMap((row,r) => row.map((tile,c) => {
      const id = String.fromCharCode(65+r) + (c+1);
      const [owner,building] = pieces[id] || [null,null];
      return { id, q:c-Math.floor(r/2), r, terrain:tile, owner, building };
    }));
    return { board, players: {
      witches: { coins:7, workers:3, vp:20, bowls:[2,5,5] },
      engineers: { coins:6, workers:3, vp:15, bowls:[1,6,5] }
    }, phase:'build', active:'witches', offer:null,
    log:['固定局面开始：女巫先建造。'], actions:[] };
  }

  function adjacent(a,b) {
    const q = a.q-b.q, r = a.r-b.r;
    return Math.max(Math.abs(q),Math.abs(r),Math.abs(q+r)) === 1;
  }

  function preview(s,id) {
    const { terrain:home, coinCost:coins, other } = factions[s.active];
    const invalid = reason => ({ok:false,reason,coins,workers:1,amount:0,cost:0});
    if (s.phase !== 'build') return invalid(s.phase === 'offer' ? '先回应邻居魔力。' : '练习已结束。');
    const h = s.board.find(tile => tile.id === id);
    if (!h) return invalid('没有这块地块。');
    if (h.owner) return invalid('此地块已被占用。');
    if (h.terrain === 'river') return invalid('河流上不能建住宅。');
    if (h.terrain !== home) return invalid('此地形不是本族家园。');
    const near = s.board.filter(tile => adjacent(h,tile));
    if (!near.some(tile => tile.owner === s.active)) return invalid('需要与本族建筑直接相邻。');
    const player = s.players[s.active];
    if (player.coins < coins || player.workers < 1) return invalid('建造所需的钱币或工人不足。');
    const power = near.reduce((sum,tile) => sum + (tile.owner === other ? (tile.building === 'temple' ? 2 : 1) : 0),0);
    const { bowls, vp } = s.players[other];
    const amount = Math.min(power,2*bowls[0]+bowls[1],vp+1);
    return {ok:true,reason:'',coins,workers:1,amount,cost:Math.max(0,amount-1)};
  }

  function continueAfterBuild(next) {
    next.phase = next.active === 'witches' ? 'build' : 'done';
    next.active = 'engineers';
    next.offer = null;
    return next;
  }

  function exactKeys(obj,keys) {
    return obj !== null && typeof obj === 'object' && !Array.isArray(obj) &&
      Object.keys(obj).length === keys.length && keys.every(k => Object.hasOwn(obj,k));
  }

  function validCommand(cmd) {
    return (exactKeys(cmd,['type','id']) && cmd.type === 'build' && typeof cmd.id === 'string') ||
      (exactKeys(cmd,['type','accept']) && cmd.type === 'leech' && typeof cmd.accept === 'boolean');
  }

  function dispatch(s,cmd,actor) {
    if (!validCommand(cmd)) throw Error('行动格式错误。');
    if (s.phase === 'done') throw Error('练习已结束。');
    const expected = s.phase === 'offer' ? s.offer.to : s.active;
    if (actor !== undefined && actor !== expected) throw Error('当前应由' + names[expected] + '行动。');
    const next = { ...s, players:{...s.players}, log:[...s.log], actions:[...s.actions,{...cmd}] };
    if (cmd.type === 'build') {
      const bill = preview(s,cmd.id);
      if (!bill.ok) throw Error(bill.reason);
      const p = s.players[s.active], other = factions[s.active].other;
      next.players[s.active] = { ...p, coins:p.coins-bill.coins, workers:p.workers-bill.workers };
      next.board = s.board.map(h => h.id === cmd.id ? {...h,owner:s.active,building:'dwelling'} : h);
      const detail = bill.amount ? '；' + names[other] + '可吸收 ' + bill.amount + ' 魔力' : '';
      next.log.push(names[s.active] + '在 ' + cmd.id + ' 建造住宅，支付 ' + bill.coins + ' 钱币、1 工人' + detail + '。');
      if (!bill.amount) return continueAfterBuild(next);
      next.phase = 'offer';
      next.offer = { to:other, amount:bill.amount, cost:bill.cost };
      return next;
    }
    if (s.phase !== 'offer') throw Error('没有等待回应的邻居魔力。');
    const {to,amount,cost} = s.offer;
    if (cmd.accept) {
      const p = s.players[to], [i,ii,iii] = p.bowls;
      const fromI = Math.min(i,amount), fromII = amount-fromI;
      next.players[to] = { ...p, vp:p.vp-cost, bowls:[i-fromI,ii+fromI-fromII,iii+fromII] };
      next.log.push(names[to] + '接受 ' + amount + ' 魔力，支付 ' + cost + ' 分。');
    } else next.log.push(names[to] + '放弃 ' + amount + ' 魔力。');
    return continueAfterBuild(next);
  }

  function computer(s) {
    if (s.phase === 'offer' && s.offer.to === 'engineers') return {type:'leech',accept:true};
    if (s.phase !== 'build' || s.active !== 'engineers') return null;
    // D2 demonstrates a response by the human even after a remote opening.
    const id = preview(s,'D2').ok ? 'D2' : s.board.find(h => preview(s,h.id).ok)?.id;
    return id ? {type:'build',id} : null;
  }

  function encode(s) {
    return JSON.stringify({version:1,scenario,actions:s.actions});
  }

  function decode(input) {
    if (typeof input !== 'string' || input.length > 8192) throw Error('存档格式或长度错误。');
    let data;
    try { data = JSON.parse(input); } catch { throw Error('存档无法解析。'); }
    if (!exactKeys(data,['version','scenario','actions']) || data.version !== 1 || data.scenario !== scenario ||
      !Array.isArray(data.actions) || data.actions.length > 4) throw Error('存档版本、练习或行动清单不符。');
    let s = initial();
    for (const cmd of data.actions) {
      if (!validCommand(cmd)) throw Error('存档行动格式错误。');
      const cpu = computer(s);
      if (cpu && (cmd.type !== cpu.type || cmd.id !== cpu.id || cmd.accept !== cpu.accept))
        throw Error('存档与固定电脑决策不符。');
      s = dispatch(s,cmd);
    }
    return s;
  }

  return { initial, preview, dispatch, computer, encode, decode };
});
