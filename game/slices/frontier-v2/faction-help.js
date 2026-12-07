(function(root,factory){
  if(typeof module==='object'&&module.exports)module.exports=factory(require('./model'),require('./solo-automa'),require('./special-landscapes'),require('./fan-factions-base'),require('./fan-factions-fi'));
  else root.FrontierFactionHelp=factory(root.Frontier,root.FrontierSolo,root.FrontierLandscapes,root.FrontierFanBase,root.FrontierFanFi);
})(globalThis,function(game,solo,landscapes,fanBase,fanFi){
  'use strict';
  // Player aids for B01 (faction boards), F01 pp. 5-7 and the revised F02 boards.
  // Keep the Automa card catalog separate: the color owner is not the decision faction.
  const abilities={
    witches:['每次建城额外得 5 分。','每轮一次，在任一空森林免费建一座住宅，无需相邻；这次行动不能先改地。'],
    engineers:['可用 2 工人单独架桥，不占公共魔力行动格；建筑造价和收入按工程师板结算。','让过时，每座自建且两端都有本族建筑的桥得 3 分。'],
    desert:['标准开局放置 3 座住宅。前两轮摆屋结束后再放第三座，早于混沌法师。','每轮一次发动沙暴，将与本族建筑陆地直接相邻的普通空地改成沙漠，可照价建宅。沙暴不算铲，不能隔河或跨桥。'],
    wasteland:['标准开局最后放置唯一一座住宅。建成神庙或圣所时，可领取两块不同的恩惠。','每轮一次连续执行两个主要行动。先结清第一手的邻居回应与板块奖励，再开始第二手。'],
    lakes:['每次建城额外获得 3 工人。','每轮一次，免费把一座本族住宅升级为贸易站。'],
    auren:['建成要塞前无额外派系能力。','建成时立即领取一块恩惠；此后每轮一次，在同一条宗教轨前进至多 2 格。'],
    cultists:['建造或升级后，若至少一名邻居接受吸魔，可在一条宗教轨前进 1 格。可吸魔的邻居全部放弃则充 1 魔力；无人可吸时不触发。','建成时立即得 7 分。'],
    dwarves:['没有航运。改造或建宅需要挖隧道时，额外付 2 工人越过一格并得 4 分；这种间接相连不触发吸魔。','每次使用隧道的额外费用减为 1 工人。'],
    fakirs:['没有航运。改造或建宅需要使用飞毯时，额外付 1 祭司越过一格并得 4 分。','飞毯最远可越过两格；此后每轮收入增加 1 祭司。'],
    giants:['改造任一非家园普通地形都要 2 铲，直接改为荒原。单独 1 铲不能改地。','每轮一次免费获得 2 铲，把一处可达的普通空地改为荒原，可另付建宅费用。'],
    halflings:['每实际使用一铲得 1 分，免费获得的铲也计入。','建成时立即获得 3 铲，可分配给多个地块，至多再付费建一座住宅。'],
    darklings:['付费改地用祭司代替工人，每步付 1 祭司并得 2 分；免费铲没有这项得分。','建成时可将至多 3 工人按一比一换为祭司。'],
    alchemists:['自由兑换：1 分可换 1 钱币，2 钱币可换 1 分；终局剩余钱币按 2 币得 1 分。','建成时立即充 12 魔力；此后每实际使用一铲充 2 魔力，每轮收入增加 6 钱币。'],
    mermaids:['航运从 1 级起步，最高 5 级。建城时可跳过一个河格连接岸边建筑；这个河格不算建筑，也不增加建筑魔力。','建成时若航运未满，立即免费升一级并领取该级分数；此后每轮收入增加 4 魔力。'],
    'ice-maidens':['开局领取一块恩惠，立即推进相应宗教；在选定的起始地形上，花一铲即可改成冰原。','每次让过时，地图上每座本族神庙得 3 分。'],
    yetis:['公共魔力行动少付 1 魔力；本族要塞与圣所各值 4 点建筑魔力。','可以使用已经被占用的公共魔力行动；仍须支付折扣后的费用。'],
    acolytes:['改为火山时在同一宗教轨后退 3 格，若目标是对手的家园地形则退 4 格。得到铲时，每铲改为在一条宗教轨前进 1 格。','派祭司到宗教团时，比格面多前进 1 格。'],
    dragonlords:['改为火山时从任意碗永久移除 1 枚筹码，若目标是对手的家园地形则移除 2 枚。得到铲时，每铲改为向第一碗加入一枚新筹码。','建成时向第一碗加入新筹码，枚数等于在场席数。'],
    shapeshifters:['建造或升级后，只要有邻居接受吸魔，可付 1 分向第三碗加入一枚新筹码，每次建造至多一枚。可吸魔的邻居全部放弃则充 1 魔力。','可支付 5 魔力或从任意碗永久移除 5 枚筹码，将家园改为一种未被对手占用的普通家园地形。'],
    riverwalkers:['不可用铲改地。住宅须经河格到达，并建在已解锁的地形上。获得祭司时可改为解锁地形：对手家园付 2 币，其他地形付 1 币。','建成时立即免费架至多两座桥，仍须满足桥位和库存条件。']
  };
  for(const id of fanBase?.ids||[]){
    const d=fanBase.catalog[id];
    abilities[id]=[d.innate,d.strongholdText];
  }
  for(const id of fanFi?.ids||[]){
    const d=fanFi.catalog[id];
    abilities[id]=[d.innate,d.strongholdText];
  }
  const seaNotes={
    riverwalkers:'海商：每艘船可付 1 魔力延长航程 3 格。',
    lakes:'海商：延长单艘船的航程也可从第二碗付 1 魔力。',
    dwarves:'海商：改用商人和市场，隧道距离取决于范围轨。',
    fakirs:'海商：改用商人和市场，飞毯距离取决于范围轨。',
    archivists:'海商：使用黄色船与船厂面（不使用商人面），忽略船厂特殊能力。',
    djinn:'海商：使用黄色船与船厂面（不使用商人面），忽略船厂特殊能力。',
    conspirators:'海商：使用灰色船与船厂面（不使用商人面），忽略船厂特殊能力。',
    'dynion-geifr':'海商：使用灰色船与船厂面（不使用商人面），忽略船厂特殊能力。'
  };
  const names=new Map(),players=new Map(),bots=new Map();
  for(const [id,f] of Object.entries(game.factions)){
    const key='faction-'+id;players.set(key,id);names.set(f.name,key);
  }
  for(const [id,f] of Object.entries(solo.factions)){
    const key='automa-'+id;bots.set(key,f);names.set(f.name,key);
  }
  function lookup(key,context){
    const id=players.get(key);
    if(!id){
      const card=bots.get(key);
      return card?Object.freeze({id:key,kind:'单人盒派系',name:card.name,innate:card.summary,stronghold:null,
        effect:'单人盒派系能力：'+card.summary}):null;
    }
    let [innate,stronghold]=abilities[id];
    if(context?.merchants){
      if(seaNotes[id])innate+=' '+seaNotes[id];
      else if(fanBase?.isBaseFan(id)||fanFi?.isFiFan(id))innate+=' 海商：借用同色船与船厂面板（黄／灰色取船面），忽略船厂特殊能力。';
      if(id==='fakirs')stronghold='建成时永久范围免费提升一档（最高 4 档）；此后每轮收入增加 1 祭司。';
    }
    if(context?.hasTowns===false && ['witches','lakes','mermaids'].includes(id))innate+=' 本局未启用城镇。';
    if(context?.strongholdAvailable===false)stronghold+=' 本局未启用本族要塞。';
    const land=landscapes?.catalog?.[id]||null;
    const landNote=context?.landscapes && land?'\n特殊地形（'+land.name+'）：'+land.effect:'';
    return Object.freeze({id:key,kind:'可选派系',name:game.factions[id].name,innate,stronghold,...(land?{landscape:land}:{}),
      effect:'固有能力：'+innate+'\n要塞能力：'+stronghold+landNote});
  }
  return Object.freeze({ids:Object.freeze([...players.keys(),...bots.keys()]),labels:Object.freeze([...names.keys()]),
    keyForName:name=>names.get(name)??null,lookup});
});
