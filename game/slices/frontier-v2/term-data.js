(function(root,factory){
  if(typeof module==='object'&&module.exports)module.exports=factory(require('../../src/art'),require('./classic-bonus'),
    require('./classic-rounds'),require('./favors'),require('./towns'),require('./merchants-components'),require('./fire-ice-options'),require('./faction-help'),require('./cult-help'),require('./special-landscapes'));
  else root.FrontierTermData=factory(root.TerraArt,root.FrontierBonus,root.FrontierRounds,root.FrontierFavors,
    root.FrontierTowns,root.FrontierMerchantsComponents,root.FrontierFireIceOptions,root.FrontierFactionHelp,root.FrontierCultHelp,root.FrontierLandscapes);
})(globalThis,function(art,bonus,rounds,favors,towns,sea,final,factions,cults,landscapes){
  'use strict';
  const rows=new Map(),names=new Map();
  const index=(name,id)=>names.set(name,names.has(name)&&names.get(name)!==id?null:id);
  function add(id,kind,name,effect,aliases=[]){
    rows.set(id,{id,kind,name,effect});
    for(const label of [name,...aliases])index(label,id);
  }
  function addTerm(id,name,effect,aliases){add('term-'+id,'术语',name,effect,aliases);}
  for(const id of Object.keys(bonus.catalog)){
    const base=sea.effects[id]||art.get(id).effect.replaceAll('圣殿','圣所');
    const special={
      'bonus-passage':'收入：充 3 魔力。本轮行动阶段临时航运 +1；矮人和苦行僧改为临时提升一级范围（至多 4 级）。不计终局连片。',
      'bonus-voyage':'收入：充 3 魔力。让过时每级永久航运得 3 分；矮人和苦行僧按永久范围等级计分。临时加成不计分。'
    };
    add(id,'奖励卷',bonus.name(id),special[id]?c=>c.merchants?special[id]:base:base);
  }
  const tracks={fire:'火教',water:'水教',earth:'地教',air:'风教'};
  const resources={coins:'钱币',workers:'工人',priests:'祭司',power:'魔力',ships:'船或商队',spades:'铲',shipping:'次航运或范围升级'};
  const events={town:'每建一座城镇',dwelling:'每建一座住宅',temple:'每建一座神庙','trading-post':'每建一座贸易站',
    spade:'每使用一铲',advance:'每提升一级永久航运、铲工或范围',trade:'每完成一次贸易'};
  for(const t of Object.values(rounds.tiles)){
    const name=sea.labels[t.id]||art.get(t.id).name;
    add(t.id,'轮计分',name,context=>{
      const event=t.event==='monument'?(context.merchants||t.id.startsWith('ms-')?'每建一座要塞、圣所、船厂或市场':'每建一座要塞或圣所'):events[t.event];
      const action='本轮'+event+'得 '+t.vp+' 分。';
      if(context.round===6)return {action,effect:action+'第六轮不发轮末奖。'};
      const condition=t.track==='permanentPriests'?'每位本族常驻祭司':tracks[t.track]+'每满 '+t.divisor+' 格';
      const reward='轮末：'+condition+(t.resource==='power'?'充 ':'得 ')+t.amount+' '+resources[t.resource]+'。';
      return {action,effect:action+reward+(context.round>=1&&context.round<=5?'':'第六轮不发轮末奖。')};
    });
  }
  // The four sea favors are deliberately non-enumerable in the legacy catalog.
  for(const id of Object.getOwnPropertyNames(favors.catalog)){
    const tile=favors.catalog[id];add(id,'恩惠板块',tile.name,id==='favor-fire-2'?
      c=>c.hasTowns===false?'立刻在火轨前进 '+tile.steps+' 格。本旧版棋局不结算城镇。':tile.description:tile.description);
  }
  for(const tile of Object.values(towns.catalog)){
    add(tile.id,'城镇板块',tile.name,tile.description+(tile.id==='town-two-keys'?'':'建城时获得 1 把城钥。'));
  }
  const features={outposts:'统计位于地图边缘的本族建筑数。',distance:'比较相距最远的两座本族建筑之间的直线格距。',
    settlements:'统计由直接相邻关系划分的聚落数量。','stronghold-sanctuary':'比较本族要塞与圣所之间的直线格距；两者须在同一连通区域。'};
  for(const [id,name] of Object.entries(final.tiles)){
    add(id,'额外终局计分',name,'在本族的一个连通区域中取最佳成绩：'+features[id]+'按名次分配 18、12、6 分。');
  }
  add('trade-markers','额外终局计分',sea.labels['trade-markers'],sea.effects['trade-markers']);
  const practice='两轮练习使用固定计分：首轮建贸易站得 3 分，次轮建住宅得 2 分。没有轮末宗教奖励。';
  for(const [i,action] of ['本轮每建一座贸易站得 3 分。','本轮每建一座住宅得 2 分。'].entries()){
    add('practice-round-'+(i+1),'练习轮计分','练习第 '+(i+1)+' 轮',()=>({action,effect:action+'本练习不发轮末宗教奖励。'}));
  }
  addTerm('bonus','奖励卷','每席持一卷。让过时先结算旧卷，再取供应中的一卷及其积币；第六轮归还旧卷，不再取卷。',['奖励卡','奖励卷供应','起始奖励卷']);
  addTerm('round','轮计分',c=>c.practice?practice:'六轮各有一张牌。左侧条件在本轮行动中计分；轮末按右侧条件领取奖励，第六轮不发轮末奖。',['回合牌','轮牌','轮计分牌','本局回合牌','本局轮牌']);
  addTerm('favor','恩惠','建成神庙或圣所时可领取恩惠板块，立即推进对应宗教；部分板块另有收入、计分或可用行动。',['恩惠板块']);
  addTerm('town','城镇',c=>c.hasTowns===false?'本旧版棋局不结算城镇。':'通常须至少 4 座直接相连的本族建筑，建筑魔力合计至少 7；含圣所时至少 3 座。火 2 恩惠将魔力门槛降为 6。桥可连接两岸建筑，航运不能连城。',['城镇板块']);
  addTerm('key','城钥','建成城镇取得钥匙。宗教轨从第 9 格升到尚未被占据的第 10 格时，须有一把未用的城钥。',['可用城钥']);
  addTerm('leech','吸魔','邻居建造或升级时，按相邻本族建筑的魔力值合计获得充魔机会。可放弃；接受时支付实际充魔数减 1 的胜利分，最低 0 分。',['邻居吸魔','接受魔力']);
  addTerm('shipping','航运','航运等级决定从本族建筑出发，最多可跨多少连续河格到达沿岸地块。隔河可达不等于直接相邻，单靠航运不会触发吸魔、贸易站折扣或建城。',['永久航运','临时航运']);
  addTerm('power','公共魔力行动','在主要行动中支付魔力并占用公共格。一般每格每轮只可使用一次；雪人的费用与已建要塞后的复用能力按派系规则处理。',['公共行动']);
  addTerm('bowls','魔力','充魔先将筹码从第一碗移到第二碗，第一碗空后再从第二碗移到第三碗。支付魔力通常把筹码从第三碗移回第一碗。',['充魔','魔力碗']);
  addTerm('burn','燃烧魔力','从第二碗取两枚筹码：一枚永久移除，另一枚移入第三碗。',['燃烧','牺牲魔力']);
  addTerm('cult','宗教轨',c=>'火、水、地、风分别记录进度。跨过第 3、5、7、10 格时分别充 1、2、2、3 魔力。'+(c.practice?'两轮练习不结算宗教排名。':'轮牌可按进度发奖，终局还按名次计分。'),['宗教']);
  addTerm('order','宗教团','派祭司到宗教团可推进对应宗教。常驻格按格面推进，祭司留在格内；也可推进一格并把祭司退回个人供应。',['派祭司']);
  addTerm('bridge','桥','在合法桥位连接两端陆地，使两岸直接相邻。邻居吸魔、贸易站价格和城镇连通都会检查这种关系。');
  addTerm('dwelling','住宅','通常在可达的空家园地形上建造，可升级为贸易站。每座住宅的建筑魔力值为 1。',['民居']);
  addTerm('trading-post','贸易站','由住宅升级。直接邻接对手建筑时通常可享钱币折扣；其后可升为神庙或要塞。每座贸易站的建筑魔力值为 2。',['商馆']);
  addTerm('temple','神庙','由贸易站升级，建成时可领取恩惠板块，还可继续升为圣所。每座神庙的建筑魔力值为 2。');
  addTerm('stronghold','要塞','由贸易站升级，每族限建一座。建成时解锁本族要塞能力。建筑魔力值通常为 3，雪人要塞为 4。');
  addTerm('sanctuary','圣所','由神庙升级，建成时可领取恩惠。含圣所的连通建筑群达到魔力门槛时，只需 3 座建筑即可建城。',['圣殿']);
  addTerm('shipyard','船厂','海商建筑，由沿河贸易站升级；可建船。与对手船厂贸易得 2 分，并可选择重新下水或恢复派系板移船行动。');
  addTerm('market','市场','矮人和苦行僧使用市场和商人代替船厂和船。市场由贸易站升级，可与对手贸易。');
  addTerm('canal','运河','海商地图标出的水路捷径，只供船航行。运河不改变建筑的航运可达性，也不把两岸建筑连成城镇。');
  addTerm('trade','贸易','船或商人抵达可交易的对手建筑，按建筑类型结算奖励并放置本族贸易标记。同一派系不能重复标记同一建筑格。',['船厂贸易']);
  addTerm('marker','贸易标记','记录本族已交易的对方建筑格；本族不能在同一格重复放置贸易标记。');
  addTerm('reset','恢复移船','在对手船厂或市场贸易时可恢复派系板移动行动。执行贸易的船或商人回收；留场棋子可在同轮后续行动再次移动。',['恢复派系板移动行动','恢复移船行动']);
  addTerm('dock','码头','海商开局选定的本族起始港口。水上派系可在码头或船厂旁的合法河格放船；运河不会增加下水位置。');
  addTerm('pass','让过','结束本轮行动，结算让过计分。普通六轮局在前五轮换奖励卷；本轮最先让过的席位下轮先行动。',['让过顺位']);
  addTerm('automa','Automa','单人盒对手按决策牌与派系卡行动，按牌面获得让过分。两名真人变体固定由简朴族担任第三席。');
  addTerm('landscape','特殊地形','迷你扩展模块。各基础与火冰派系整局至多铺设一块专属地形，视为建筑魔力值 1 的特殊建筑：参与建城、区域与终局计分，相邻建造可触发吸魔，不能升级，轮末宗教铲不可铺设。',['专属地形']);
  addTerm('fan-factions','出版粉丝派系','官方《Fan Factions》扩展收录的社区竞赛优胜派系（含 14 个基础版派系与 6 个火与冰派系）。与海洋商人同局时使用同色船与船厂面，不附带专属特殊地形。',['粉丝派系']);
  for(const [id,entry] of Object.entries(landscapes?.catalog||{})){
    const fName=factions.lookup('faction-'+id)?.name||id;
    add('landscape-'+id,'特殊地形',entry.name,fName+'专属（'+entry.prereqText+'）。'+entry.effect);
  }
  for(const [id,name,cost,desc] of [
    ['priest','获得 1 祭司',3,'从个人供应领取 1 名祭司。'],['workers','获得 2 工人',4,'领取 2 名工人。'],
    ['coins','获得 7 钱币',4,'领取 7 钱币。'],['bridge','架桥',3,'在合法桥位架一座桥。'],
    ['spade','一铲',4,'获得 1 把铲，用于本次改地；建住宅仍须支付费用。'],
    ['double-spade','两铲',6,'获得 2 把铲，可分配给不同地块，本行动至多建一座住宅。'],
    ['sea-begin','公共移船',4,'另行移动船队或商队，不占派系板移船格。'],
    ['sea-obtain','公共获船',4,'获得 1 艘船或 1 名商人，按可用供应与合法位置放置。'],
    ['sea-favor','公共恩惠',5,'另付 1 祭司，从供应中选一块可领的恩惠。']
  ]){
    add('public-'+id,'公共魔力行动',name,'通常支付 '+cost+' 魔力，占用对应公共格。'+desc+'雪人少付 1 魔力。');
  }
  const providers=new Map();
  for(const source of [factions,cults]){
    for(const id of source.ids)providers.set(id,source);
    for(const label of source.labels)index(label,source.keyForName(label));
  }
  function lookup(id,context={}){
    if(providers.has(id))return providers.get(id).lookup(id,context);
    const row=rows.get(id);
    if(!row)return null;
    const text=typeof row.effect==='function'?row.effect(context??{}):row.effect;
    return Object.freeze({id:row.id,kind:row.kind,name:row.name,...(typeof text==='string'?{effect:text}:text)});
  }
  const labels=Object.freeze([...names.keys()].filter(n=>names.get(n)).sort((a,b)=>b.length-a.length));
  return Object.freeze({ids:Object.freeze([...rows.keys(),...providers.keys()]),labels,lookup,keyForName:name=>names.get(name)??null});
});
