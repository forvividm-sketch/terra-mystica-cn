(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('../build-leech-v1/model.js'),require('./power-bot.js'),require('./favors.js'),require('./towns.js'),require('./classic-rounds.js'),require('./classic-final.js'),require('./classic-map.js'),require('./classic-setup.js'),require('./classic-bonus.js'),require('./classic-draw.js'),require('./classic-cleanup.js'),require('./classic-factions.js'),require('./classic-faction-powers.js'),require('./classic-range.js'),require('./classic-halfling.js'),require('./classic-river-town.js'),require('./fire-ice-factions.js'),require('./fire-ice-options.js'),require('./fire-ice-map.js'),require('./merchants-map.js'),require('./merchants-components.js'),require('./merchants-fleet.js'),require('./special-landscapes.js'),require('./fan-factions-base.js'),require('./fan-factions-fi.js'));
  } else root.Frontier = factory(root.BuildCase,root.FrontierPowerBot,root.FrontierFavors,root.FrontierTowns,root.FrontierRounds,root.FrontierFinal,root.FrontierClassicMap,root.FrontierSetup,root.FrontierBonus,root.FrontierDraw,root.FrontierCleanup,root.FrontierClassicFactions,root.FrontierFactionPowers,root.FrontierRange,root.FrontierHalfling,root.FrontierRiverTown,root.FrontierFireIceFactions,root.FrontierFireIceOptions,root.FrontierFireIceMap,root.FrontierMerchantsMap,root.FrontierMerchantsComponents,root.FrontierMerchantsFleet,root.FrontierLandscapes,root.FrontierFanBase,root.FrontierFanFi);
})(globalThis, function (base,powerBot,favorRules,townRules,roundRules,finalRules,classicMap,setupRules,bonusRules,drawRules,cleanupRules,roster,factionPowers,rangeRules,halfRules,riverRules,fi,fiOptions,fiMap,seaMap,seaCards,fleet,landscapeRules,fanBase,fanFi) {
  'use strict';

  const scenario = 'frontier-two-rounds';
  const editions=Object.freeze(['early','v3']);
  const auctionRules=()=>typeof module==='object'&&module.exports?require('./fire-ice-auction.js'):globalThis.FrontierFireIceAuction;
  const six='frontier-six-rounds',classic='classic-base-five',drawn='classic-base-draw',fireIce='fire-ice',sea='merchants',both='fire-ice-merchants',scenarios=Object.freeze([scenario,six,classic,drawn,fireIce,sea,both]);
  const atSea=mode=>mode===sea||mode===both;
  const isDraw=mode=>mode===drawn||mode===fireIce||atSea(mode)||mode==='solo-simpletons'||mode==='solo-box';
  const onOriginal=mode=>mode===classic||isDraw(mode);
  const sixRounds=s=>s.scenario===six || onOriginal(s.scenario);
  const futureRounds=s=>(sixRounds(s)?6:2)-s.round;
  const roundPoints=(s,event,count=1,who=s.active)=>sixRounds(s)?roundRules.points(s,event,count,who):
    ((event==='trading-post' && s.round===1?3:event==='dwelling' && s.round===2?2:0)*count);
  const seats = Object.freeze(['witches','engineers','desert','wasteland','lakes']);
  const rangeSeats=['dwarves','fakirs'],earthSeats=['giants','halflings','darklings','alchemists'];
  const newSeats=['auren','cultists',...rangeSeats,...earthSeats,'mermaids'],classicSeats=Object.freeze([...seats,...newSeats]);
  const fanBaseSeats = fanBase.ids;
  const fanFiSeats = fanFi.ids;
  const fanSeats = Object.freeze([...fanBaseSeats, ...fanFiSeats]);
  const fanCatalog = Object.freeze({ ...fanBase.catalog, ...fanFi.catalog });
  const isFan = id => fanBase.isBaseFan(id) || fanFi.isFiFan(id);
  const factions = Object.freeze(Object.fromEntries([
    ['witches','女巫','green','forest','witches'],['engineers','工程师','gray','mountains','engineers'],
    ['desert','游牧民','yellow','desert','nomads'],['wasteland','混沌法师','red','wasteland','chaos-magicians'],
    ['lakes','群居族','blue','lakes','swarmlings'],['auren','奥伦族','green','forest','auren'],['cultists','教徒','brown','plains','cultists'],
    ['dwarves','矮人','gray','mountains','dwarves'],['fakirs','苦行僧','yellow','desert','fakirs'],
    ['alchemists','炼金术士','black','swamp','alchemists'],['darklings','黑暗族','black','swamp','darklings'],
    ['halflings','半身人','brown','plains','halflings'],['giants','巨人','red','wasteland','giants'],['mermaids','美人鱼','blue','lakes','mermaids']
    ,['ice-maidens','冰女','white','ice','ice-maidens'],['yetis','雪人','white','ice','yetis'],
    ['acolytes','侍僧','orange','volcano','acolytes'],['dragonlords','龙领主','orange','volcano','dragonlords'],
    ['shapeshifters','变形者','variable','variable-shape','shapeshifters'],['riverwalkers','河流行者','variable','variable-river','riverwalkers'],
    ...fanBaseSeats.map(id => [id, fanBase.catalog[id].name, fanBase.catalog[id].color, fanBase.catalog[id].terrain, id]),
    ...fanFiSeats.map(id => [id, fanFi.catalog[id].name, fanFi.catalog[id].color, fanFi.catalog[id].terrain, id])
  ].map(([id,name,color,terrain,bust]) => [id,Object.freeze({name,color,terrain,portrait:'faction-bust-'+bust})])));
  const fireIceSeats=Object.freeze([...classicSeats,...fi.ids]),fireIceMaps=Object.freeze([...new Set(['original',...fiMap.keys])]),allMaps=seaMap.keys;
  const printedTerrains=Object.fromEntries([...classicSeats,...fanBaseSeats].map(id=>[id,factions[id].terrain]));
  const icy=id=>id==='ice-maidens'||id==='yetis'||id==='selkies'||id==='snow-shamans';
  const volcanic=id=>id==='acolytes'||id==='dragonlords'||id==='firewalkers'||id==='kingdom-of-ember';
  const homeOf=(s,id)=>s.players[id]?.currentTerrain||factions[id]?.terrain;
  const turnOrder=s=>s.turnOrder||s.order;
  function fireIceAvailable(ids=[],reserved={},withFan=false){
    const claimed=new Set(ids.map(id=>printedTerrains[id]||reserved[id]).filter(Boolean));
    const variable=id=>id==='riverwalkers'||id==='shapeshifters'||id==='geologists'||id==='changelings';
    const pool=withFan?[...fireIceSeats,...fanSeats]:fireIceSeats;
    return pool.filter(id=>!ids.includes(id)&&(!icy(id)||!ids.some(icy))&&(!volcanic(id)||!ids.some(volcanic))&&(!variable(id)||!ids.some(variable))&&
      !claimed.has(printedTerrains[id]));
  }
  // Tracks give cumulative visible income, indexed by the number of structures on the map.
  const ordinary = {houseCoins:2,houseWorkers:1,tradeCoins:3,tradeWorkers:2,templeCoins:5,templeWorkers:2,
    sanctuaryCoins:6,sanctuaryWorkers:4,sanctuaryPriests:1,
    workerTrack:[1,2,3,4,5,6,7,8,8],coinTrack:[0,2,4,6,8],powerTrack:[0,1,2,4,6]};
  const buildingEconomy = {
    witches:ordinary,wasteland:{...ordinary,sanctuaryCoins:8},
    engineers:{...ordinary,houseCoins:1,tradeCoins:2,tradeWorkers:1,templeCoins:4,templeWorkers:1,sanctuaryWorkers:3,workerTrack:[0,1,2,2,3,4,4,5,6]},
    desert:{...ordinary,coinTrack:[0,2,4,7,11],powerTrack:[0,1,2,3,4]},
    lakes:{houseCoins:3,houseWorkers:2,tradeCoins:4,tradeWorkers:3,templeCoins:6,templeWorkers:3,
      sanctuaryCoins:8,sanctuaryWorkers:5,sanctuaryPriests:2,
      workerTrack:[2,3,4,5,6,7,8,9,9],coinTrack:[0,2,4,6,9],powerTrack:[0,2,4,6,8]}
  };
  const wheel = ['forest','lakes','swamp','plains','desert','wasteland','mountains'];
  const lands = {forest:'森林',lakes:'湖泊',swamp:'沼泽',plains:'平原',desert:'沙漠',wasteland:'荒原',mountains:'山地',ice:'冰原',volcano:'火山'};
  const steps = (a,b) => {
    const d = Math.abs(wheel.indexOf(a)-wheel.indexOf(b));
    return Math.min(d,7-d);
  };
  // Pay for each step in one direction. Reaching home ends the route; starting at home does not.
  const paidRoutes=Object.fromEntries(wheel.map(home=>[home,Object.fromEntries(wheel.map((from,i)=>{
    const paths=[];
    for(const dir of [-1,1]){
      const route=[from];
      for(let n=1;n<wheel.length;n++){
        const terrain=wheel[(i+dir*n+wheel.length)%wheel.length];
        route.push(terrain);paths.push({terrain,spades:n,path:route.map(t=>lands[t]).join(' → ')});
        if(terrain===home)break;
      }
    }
    paths.sort((a,b)=>a.spades-b.spades);
    const seen=new Set();
    for(const p of paths){p.alternate=seen.has(p.terrain);seen.add(p.terrain);}
    return [from,paths];
  }))]));
  function routesFor(s,id,from,cellId){
    if(!wheel.includes(from))return [];
    if(icy(id))return fi.iceRoutes(from,s.players[id].startingTerrain);
    if(id==='giants')return [{terrain:'wasteland',spades:2}];
    const baseRoutes=paidRoutes[homeOf(s,id)]?.[from]||[];
    if(id==='halflings' && cellId && landscapeRules.adjacentToDriller(s,cellId,geometry)){
      return baseRoutes.map(r=>({...r,spades:Math.max(1,r.spades-1)}));
    }
    return baseRoutes;
  }
  function transformSteps(s,cmd){
    if(s.active==='giants')return 2;
    const start=s.board.find(h=>h.id===cmd.id).terrain;
    return isDraw(s.scenario)?(cmd.steps??routesFor(s,s.active,start,cmd.id).find(p=>p.terrain===cmd.terrain)?.spades??0):steps(start,cmd.terrain);
  }
  const directions = [[1,0],[0,1],[-1,1],[-1,0],[0,-1],[1,-1]];
  const mapCache = new WeakMap();
  function geometry(board,bridges) {
    let adj = mapCache.get(board);
    if (!adj) {
      const coordinates = new Map(board.map(h => [h.q+','+h.r,h]));
      adj = new Map(board.map(h => [h.id,directions.map(([dq,dr]) =>
        coordinates.get((h.q+dq)+','+(h.r+dr))).filter(Boolean)]));
      mapCache.set(board,adj);
    }
    if (!bridges?.length) return adj;
    const connected=new Map(adj), cells=new Map(board.map(c=>[c.id,c]));
    for (const {a,b} of bridges) {
      connected.set(a,[...connected.get(a),cells.get(b)]);
      connected.set(b,[...connected.get(b),cells.get(a)]);
    }
    return connected;
  }

  const holdsBonus=(s,id,card)=>!!s.bonus && (s.bonus.held[id]===card || s.bonus.extraHeld?.[id]===card);
  const isBonusCardUsed=(s,id,card)=>s.bonus.held[id]===card?!!s.bonus.used[id]:s.bonus.extraHeld?.[id]===card?!!s.bonus.extraUsed?.[id]:true;
  const markBonusCardUsed=(bonus,id,card)=>bonus.held[id]===card?{...bonus,used:{...bonus.used,[id]:true}}:
    bonus.extraHeld?.[id]===card?{...bonus,extraUsed:{...(bonus.extraUsed||{}),[id]:true}}:bonus;
  const adjFor=(s,id)=>id==='children-of-the-wyrm'&&s.wyrmTokens?.length?fanBase.wyrmAdjacency(s.board,s.bridges,s.wyrmTokens,geometry):geometry(s.board,s.bridges);

  // Values are zero for direct adjacency and positive for the shortest water route.
  const temporaryShipping=(s,id)=>Number(s.phase==='action' && !s.players[id].passed && !rangeSeats.includes(id) && holdsBonus(s,id,'bonus-passage'));
  function shippingReach(s,id,level=(s.players[id].shipping ?? 0)+temporaryShipping(s,id),origins=s.board) {
    const land=new Map(), water=new Map(), queue=[];
    const edges=geometry(s.board), direct=adjFor(s,id);
    for(const cell of origins) if(cell.owner===id && cell.building) {
      for(const neighbor of direct.get(cell.id)) if(neighbor.terrain!=='river' || (neighbor.owner===id && neighbor.building)) land.set(neighbor.id,0);
      if(level>0) for(const neighbor of edges.get(cell.id)) {
        if(neighbor.terrain==='river' && !water.has(neighbor.id)) {
          water.set(neighbor.id,1);queue.push(neighbor);
        }
      }
    }
    for(let i=0;i<queue.length;i++) {
      const river=queue[i], distance=water.get(river.id);
      if(river.owner===id && river.building && !land.has(river.id)) land.set(river.id,distance);
      for(const neighbor of edges.get(river.id)) {
        if(neighbor.terrain!=='river') {
          if(!land.has(neighbor.id)) land.set(neighbor.id,distance);
        } else if(distance<level && !water.has(neighbor.id)) {
          water.set(neighbor.id,distance+1);queue.push(neighbor);
        }
      }
    }
    return land;
  }
  const rangeCache=new WeakMap(),noJump=Object.freeze({workers:0,priests:0,vp:0,affordable:true});
  function buildReach(s,id,level){
    if(s.fleet && rangeSeats.includes(id))level=0;
    const reach=id==='riverwalkers'?fi.riverReach(s.board,id,level??(s.players[id].shipping+temporaryShipping(s,id))):shippingReach(s,id,level);
    if(s.fleet)for(const cell of fleet.shipReach(s,id).keys())if(!reach.has(cell))reach.set(cell,0);
    return reach;
  }
  function rangeInfo(s,id){
    return rangeRules.info(s,id);
  }
  function jumps(s,id){
    if(!rangeSeats.includes(id))return null;
    let cached=rangeCache.get(s);
    if(!cached){cached=new Map();rangeCache.set(s,cached);}
    if(!cached.has(id)){
      const sh=s.board.some(h=>h.owner===id && h.building==='stronghold'),direct=shippingReach(s,id,0);
      const remote=new Map(rangeRules.reach(s,id,s.board,sh));
      for(const cell of direct.keys())remote.delete(cell);
      if(s.fleet)for(const cell of fleet.shipReach(s,id).keys())remote.delete(cell);
      cached.set(id,{sh,remote});
    }
    return cached.get(id);
  }
  function rangePayment(s,id,cell){
    const jump=jumps(s,id);
    return jump?.remote.has(cell)?rangeRules.payment(s,id,jump.sh):noJump;
  }
  const jumpText=(id,pay)=>pay.vp?(id==='dwarves'?'隧道付 '+pay.workers+' 工人':'飞毯付 '+pay.priests+' 祭司')+'，得 '+pay.vp+' 分；':'';

  const shipVP=townRules.shipVP;
  function shippingOption(s,id=s.active) {
    const p=s.players[id];
    if(!Number.isInteger(p?.shipping) || id==='riverwalkers' || id==='snow-shamans') return null;
    const sCoins=fanFi.catalog[id]?.shipping?.coins??4, sPriests=fanFi.catalog[id]?.shipping?.priests??1;
    const level=p.shipping+1, printed=shipVP(id,level),vp=printed?printed+(s.fleet?roundPoints(s,'advance'):0):printed;
    const legal=s.phase==='action' && s.active===id && !!vp && p.coins>=sCoins && p.priests>=sPriests;
    return {cmd:{type:'shipping'},label:'提升航运',level,vp,coins:sCoins,priests:sPriests,legal,detail:vp ?
      '支付 '+sPriests+' 祭司、'+sCoins+' 钱币，航运升至 '+level+' 级，得 '+vp+' 分。' : '航运已达最高等级。'};
  }

  function digOption(s,id=s.active) {
    const p=s.players[id];
    if (!Number.isInteger(p?.digRate) || (fanBase.isBaseFan(id) && !fanBase.catalog[id].dig) || (fanFi.isFiFan(id) && !fanFi.catalog[id].dig)) return null;
    const fanDig=fanBase.catalog[id]?.dig || fanFi.catalog[id]?.dig;
    const coins=fanDig?fanDig.coins:id==='halflings'?roster.catalog.halflings.dig.advanceCost.coins:5;
    const workers=fanDig?fanDig.workers:fi.catalog[id]?.digWorkers??2;
    const priests=fanDig?fanDig.priests:1;
    const baseVp=fanDig?fanDig.vp:6, vp=baseVp+(s.fleet?roundPoints(s,'advance',1,id):0);
    const minRate=id==='shapeshifters'?3:id==='fakirs'?roster.catalog.fakirs.dig.rates.at(-1):(fanDig?fanDig.min:1);
    const nextRate=p.digRate>minRate ? p.digRate-1 : null;
    const unitWord=id==='enlightened'?'魔力':'工人';
    const legal=nextRate!==null && s.phase==='action' && s.active===id && p.coins>=coins && p.workers>=workers && p.priests>=priests;
    return {cmd:{type:'dig-rate'},label:'升级铲率',nextRate,coins,workers,priests,vp,legal,
      detail:nextRate ? '支付 '+coins+' 钱币、'+workers+' 工人、'+priests+' 祭司，每铲降至 '+nextRate+' '+unitWord+'，得 '+vp+' 分。' : '已达最高档：每铲 '+minRate+' '+unitWord+'。'};
  }

  const paidSpades=(p,count)=>(p.digRate ?? 3)*count;
  function spadeCost(s,id,count){
    if(id==='darklings')return {workers:0,priests:count,coins:0,power:0};
    if(id==='enlightened')return {workers:0,priests:0,coins:0,power:paidSpades(s.players[id],count)};
    if(id==='prospectors')return {workers:0,priests:0,coins:(fortBuilt(s,'prospectors')?3:4)*count,power:0};
    return {workers:paidSpades(s.players[id],count),priests:0,coins:0,power:0};
  }
  function spadeBonus(s,id,used,paid){
    if(id==='prospectors')return {vp:paid,power:paid};
    return {vp:id==='halflings'?used:id==='darklings'?2*paid:0,
      power:id==='alchemists' && s.board.some(h=>h.owner===id && h.building==='stronghold')?2*used:0};
  }
  function addSpadeBonus(s,id,used,paid){
    const p=s.players[id],b=spadeBonus(s,id,used,paid);
    if(b.vp || b.power)s.players[id]={...p,vp:p.vp+b.vp,bowls:b.power?charge(p,b.power):p.bowls};
  }

  const strongholds={witches:{coins:6,workers:4,power:2},engineers:{coins:6,workers:3,power:2},
    desert:{coins:8,workers:4,power:2},lakes:{coins:8,workers:5,power:4},wasteland:{coins:4,workers:4,workerIncome:2}};
  const expandedForts=['desert','lakes','wasteland','auren','giants',...fanBase.specialFortIds,...fanFi.specialFortIds];
  for(const id of newSeats){
    const d=roster.catalog[id],sh=roster.cost(id,'stronghold'),san=roster.cost(id,'sanctuary');
    strongholds[id]={...sh,power:d.strongholdIncome.power||0,priestIncome:d.strongholdIncome.priests||0,coinIncome:d.strongholdIncome.coins||0};
    buildingEconomy[id]={...ordinary,sanctuaryWorkers:san.workers,sanctuaryCoins:san.coins,
      sanctuaryPriests:d.sanctuaryPriests,coinTrack:d.postCoins,powerTrack:d.postPower};
  }
  for(const id of fi.ids){
    const d=fi.catalog[id];
    buildingEconomy[id]={...ordinary,...d};
    strongholds[id]=d.stronghold;
  }
  for(const id of fanBaseSeats){
    const d=fanBase.catalog[id];
    buildingEconomy[id]={...ordinary,...d.economy};
    strongholds[id]=d.stronghold;
  }
  for(const id of fanFiSeats){
    const d=fanFi.catalog[id];
    buildingEconomy[id]={...ordinary,...d.economy};
    strongholds[id]=d.stronghold;
  }
  function bridgePassPoints(s,id) {
    if(!s.strongholdsEnabled || id!=='engineers' || !s.board.some(h=>h.owner===id && h.building==='stronghold')) return 0;
    const occupied=new Set(s.board.filter(h=>h.owner===id && h.building).map(h=>h.id));
    return 3*s.bridges.filter(b=>b.owner===id && occupied.has(b.a) && occupied.has(b.b)).length;
  }
  // Completing an existing bridge with a dwelling can score at every remaining pass.
  function bridgeBuildValue(s,id,cell) {
    if(!s.strongholdsEnabled || id!=='engineers' || !s.board.some(h=>h.owner===id && h.building==='stronghold')) return 0;
    const near=s.bridges.filter(b=>b.owner===id && (b.a===cell || b.b===cell));
    const completed=near.filter(b=>s.board.some(h=>h.id===(b.a===cell?b.b:b.a) && h.owner===id && h.building));
    return 9*completed.length*(futureRounds(s)+1);
  }

  function boardFor(order) {
    const compact = base.initial().board;
    if (order.length === 2 && order.includes('witches') && order.includes('engineers')) return compact;
    const map = [
      'p s l r f p d','d f f r m p d w','l f f f r l m','p m m m r d d f',
      'w s d m r s w','m l r p f d s m','s w r l p m d'
    ];
    const seeds = {
      witches:['B2','C3'],engineers:['D4','D3'],desert:['B4','B5'],
      wasteland:['C5','D5'],lakes:['A2','A3']
    };
    const chars = {p:'plains',s:'swamp',l:'lakes',r:'river',f:'forest',m:'mountains',d:'desert',w:'wasteland'};
    return map.flatMap((line,r) => line.split(' ').map((ch,c) => {
      const id = String.fromCharCode(65+r)+(c+1), seat = seats.find(k => seeds[k].includes(id));
      const owner = order.includes(seat) ? seat : null;
      return {id,q:c-Math.floor(r/2),r,terrain:seat ? factions[seat].terrain : chars[ch],owner,
        building:owner ? seeds[owner][0]===id ? 'dwelling':'temple' : null};
    }));
  }

  function expansionSettings(input,order,seed,mode){
    const maritime=atSea(mode),maps=allMaps,finals=['none','random',...(mode===sea?[]:Object.keys(fiOptions.tiles)),...(maritime?['trade-markers']:[])];
    const opts=input===undefined?{}:input;
    if(!opts||typeof opts!=='object'||Array.isArray(opts)||Object.keys(opts).some(k=>!['map','final','variableOrder','startTerrains','changelingTerrains','auction','iceFavor','djinnCult','landscapes','fanFactions',...(maritime?['preferNew']:[])].includes(k)))throw Error('火冰设置无效。');
    if((Object.hasOwn(opts,'preferNew') && typeof opts.preferNew!=='boolean')||(Object.hasOwn(opts,'landscapes') && typeof opts.landscapes!=='boolean')||(Object.hasOwn(opts,'fanFactions') && typeof opts.fanFactions!=='boolean')||(mode===sea && (opts.auction!==undefined || opts.variableOrder===true)))throw Error('海商设置无效。');
    if(Object.hasOwn(opts,'iceFavor')&&(!order.includes('ice-maidens')||typeof opts.iceFavor!=='string'||!Object.hasOwn(favorRules.catalog,opts.iceFavor)||(!maritime&&opts.iceFavor.startsWith('ms-'))))throw Error('冰女起始恩惠无效。');
    if(Object.hasOwn(opts,'djinnCult')&&(!order.includes('djinn')||!favorRules.elements.includes(opts.djinnCult)))throw Error('灯神起始宗教无效。');
    const {map='original',final='random',variableOrder=false,startTerrains={}}=opts;
    if(!maps.includes(map)||!finals.includes(final)||typeof variableOrder!=='boolean'||
       !startTerrains||typeof startTerrains!=='object'||Array.isArray(startTerrains))throw Error('火冰地图、计分、顺位或起始色无效。');
    const reserved=new Set(order.map(id=>printedTerrains[id]).filter(Boolean));
    for(const [id,land] of Object.entries(startTerrains)){
      if(!order.includes(id)||(!fi.ids.includes(id)&&!fanFi.isFiFan(id))||!wheel.includes(land)||reserved.has(land))throw Error('派系起始色冲突。');
      reserved.add(land);
    }
    if(Object.hasOwn(opts,'changelingTerrains')){
      const ct=opts.changelingTerrains;
      if(!order.includes('changelings')||!ct||typeof ct!=='object'||Array.isArray(ct)||Object.keys(ct).length!==2||
         !wheel.includes(ct.B)||!wheel.includes(ct.C)||ct.B===ct.C||reserved.has(ct.B)||reserved.has(ct.C))throw Error('换形族副色设置无效。');
      reserved.add(ct.B);reserved.add(ct.C);
    }
    const hasFan=!!opts.fanFactions||order.some(isFan);
    let auction;
    if(Object.hasOwn(opts,'auction')){
      const a=opts.auction;
      if(!a||typeof a!=='object'||!Array.isArray(a.actions)||!Array.isArray(a.seats)||a.seats.length!==order.length||
         a.actions.length>256||Object.keys(a).length!==2)throw Error('竞拍记录无效。');
      const end=auctionRules().replay(a.seats,seed,a.actions,hasFan),out=auctionRules().result(end);
      if(!out||out.order.some((id,i)=>id!==order[i]))throw Error('竞拍结果与入席派系不符。');
      auction={seats:[...end.seats],actions:end.actions.map(c=>({...c}))};
    }
    return {map,final:final==='random'?(maritime?seaCards.drawFinal(seed,mode===both):fiOptions.drawTile(seed)):final,...(opts.preferNew?{preferNew:true}:{}),...(opts.landscapes?{landscapes:true}:{}),...(hasFan?{fanFactions:true}:{}),variableOrder,startTerrains:{...startTerrains},...(opts.changelingTerrains?{changelingTerrains:{B:opts.changelingTerrains.B,C:opts.changelingTerrains.C}}:{}),...(opts.iceFavor?{iceFavor:opts.iceFavor}:{}),...(opts.djinnCult?{djinnCult:opts.djinnCult}:{}),...(auction?{auction}:{})};
  }
  function baseDrawSettings(input,order){
    const impliedFan=order.some(isFan);
    if(input===undefined)return impliedFan?{fanFactions:true}:null;
    if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).some(k=>!['map','landscapes','fanFactions','djinnCult'].includes(k))||
       (Object.hasOwn(input,'map')&&!allMaps.includes(input.map))||
       (Object.hasOwn(input,'landscapes')&&typeof input.landscapes!=='boolean')||
       (Object.hasOwn(input,'fanFactions')&&typeof input.fanFactions!=='boolean')||
       (Object.hasOwn(input,'djinnCult')&&(!order.includes('djinn')||!favorRules.elements.includes(input.djinnCult))))throw Error('基础版附加设置无效。');
    const customMap=input.map&&input.map!=='original'?input.map:null;
    const out={...(customMap?{map:customMap}:{}),...(input.landscapes?{landscapes:true}:{}),...((input.fanFactions||impliedFan)?{fanFactions:true}:{}),...(input.djinnCult?{djinnCult:input.djinnCult}:{})};
    return Object.keys(out).length?out:null;
  }
  function initial(ids = seats.slice(0,2),mode=scenario,seed,edition,settings) {
    if(!scenarios.includes(mode))throw Error('练习模式无效。');
    if(edition!==undefined && (!isDraw(mode) || !editions.includes(edition)))throw Error('仅抽牌局可选择有效版次。');
    if(settings!==undefined && mode!==drawn && mode!==fireIce && !atSea(mode))throw Error('基础版不使用扩展配置。');
    if (!Array.isArray(ids) || ids.length<2 || ids.length>5 || new Set(ids).size!==ids.length)
      throw Error('每局须有 2 至 5 个有效席位，同色派系不可同桌。');
    const drawExtra=mode===drawn?baseDrawSettings(settings,ids):null;
    const allowedPool=mode===fireIce||mode===both?[...fireIceSeats,...fanSeats]:mode===drawn||mode===sea?[...classicSeats,...fanBaseSeats]:seats;
    if (ids.some(k => !allowedPool.includes(k)) || new Set(ids.map(id=>factions[id].color)).size!==ids.length)
      throw Error('每局须有 2 至 5 个有效席位，同色派系不可同桌。');
    const order = [...ids], players = {};
    for (const id of order) {
      if (fanBase.isBaseFan(id)) {
        players[id] = { ...fanBase.start(id), passed: false, favorActionUsed: false, keys: 0 };
      } else if (fanFi.isFiFan(id)) {
        players[id] = { ...fanFi.start(id), passed: false, favorActionUsed: false, keys: 0 };
      } else {
        players[id] = {coins:13,workers:7,priests:0,vp:20,
          bowls:id==='engineers' ? [1,6,5] : [2,5,5],passed:false,
          cult:fi.ids.includes(id)?{}:newSeats.includes(id)?roster.start(id).cult:favorRules.initialCult(id),favors:[],favorActionUsed:false,keys:0,shipping:0,digRate:3};
      }
    }
    for(const id of rangeSeats)if(players[id])players[id].shipping=null;
    if(players.darklings)players.darklings.digRate=null;
    if(players.mermaids)players.mermaids.shipping=roster.catalog.mermaids.shipping.initial;
    if(players.witches)players.witches.flightUsed=false;
    for(const id of expandedForts)if(players[id])players[id].strongholdUsed=false;
    if(isDraw(mode) && seed===undefined)seed=drawRules.newSeed();
    const maritime=atSea(mode);
    const config=mode===fireIce||maritime?expansionSettings(settings,order,seed,mode):null;
    const activeMap=config?.map||drawExtra?.map||'original';
    const deck=maritime?seaCards.draw(order,seed,edition,config.preferNew):isDraw(mode)?drawRules.draw(order,seed,edition):null;
    const board=(config||drawExtra?.map)&&activeMap!=='original'?seaMap.board(activeMap):onOriginal(mode)?classicMap.board():boardFor(order);
    // Only the marked river crossings on these practice maps may hold a bridge.
    const bridgeSites=(board.length===27 ? [['A5','B3'],['B5','C4']] : [['F2','G4']]).map(([a,b])=>({a,b}));
    const cultOrders=Object.fromEntries(favorRules.elements.map(element=>[element,[null,null,null,null]]));
    const s={...(mode!==scenario?{scenario:mode,roundTiles:deck?.roundTiles||[...roundRules.fixed]}:{}),...(deck?{seed}:{}),...(edition?{edition}:{}),board,bridges:[],bridgeSites,cultOrders,towns:[],sanctuariesEnabled:true,strongholdsEnabled:true,fullStrongholds:true,doubleRemaining:0,players,order,starter:order[0],active:order[0],firstPass:null,
      round:1,phase:'action',offer:null,queue:[],pendingFavor:null,usedPower:{},afterRequested:false,actions:[],
      log:['边境开拓：练习第 1 轮开始，'+factions[order[0]].name+'先行。'+(mode===six?'住宅每座得 2 分。':'贸易站每座得 3 分。')]};
    if(!onOriginal(mode))return s;
    const starts={};
    for(const id of order.filter(fanBase.isBaseFan)){
      starts[id]={...fanBase.start(id),factionName:factions[id].name,startingTerrain:factions[id].terrain};
    }
    if(config){
      for(const id of order.filter(fanFi.isFiFan)){
        const land=config.startTerrains[id]||null;
        starts[id]={...fanFi.start(id,land),factionName:factions[id].name};
        if(id==='changelings'&&config.changelingTerrains){
          starts[id].changelingTerrains={...starts[id].changelingTerrains,B:config.changelingTerrains.B,C:config.changelingTerrains.C};
        }
      }
      for(const id of order.filter(id=>fi.ids.includes(id))){
        const land=config.startTerrains[id]||wheel[0];
        starts[id]={...fi.start(id,land),factionName:factions[id].name,...(icy(id)||volcanic(id)?{setupTile:factions[id].terrain}:{})};
        if(!config.startTerrains[id]){delete starts[id].startingTerrain;delete starts[id].currentTerrain;if(id==='riverwalkers')starts[id].unlocked=[];}
      }
    }
    const n=setupRules.begin(s,board,bonusRules.create(deck?.bonusPool||bonusRules.fixed(order),order),
      (config||drawExtra?.map)&&activeMap!=='original'?seaMap.bridgeSites(activeMap):classicMap.bridgeSites(),starts);
    if(drawExtra?.map)n.customMap=drawExtra.map;
    if(drawExtra?.landscapes || config?.landscapes)n.landscapes=true;
    if(drawExtra?.fanFactions || config?.fanFactions)n.fanFactions=true;
    if(drawExtra?.djinnCult)n.djinnCult=drawExtra.djinnCult;
    if(config){
      n.fireIce=config;n.turnOrder=[...order];n.passOrder=[];
      const prices=config.auction&&auctionRules().result(auctionRules().replay(config.auction.seats,seed,config.auction.actions,!!config.fanFactions)).prices;
      for(const id of order)n.players[id].vp=prices?40-prices[id]:(isFan(id)?20:seaMap.startVP(config.map,id));
      if(n.players.firewalkers)n.players.firewalkers.pyro=Math.max(0,n.players.firewalkers.vp-4);
      const dynamic=order.filter(id=>fi.ids.includes(id)||fanFi.isFiFan(id));
      n.fiSetup=[];n.log=[(maritime?(mode===both?'火与冰＋海洋商人':'海洋商人'):'火与冰')+'：开始布置棋局。'];
      if(maritime){n.merchants=true;n.fleet=fleet.create(order);if(n.players.auren)n.players.auren.keys++;}
      for(const id of [...dynamic.filter(id=>!volcanic(id)),...dynamic.filter(volcanic)]){
        if(!config.startTerrains[id])n.fiSetup.push({id,type:'fi-terrain'});
        if(id==='ice-maidens'){
          if(!config.iceFavor)n.fiSetup.push({id,type:'fi-favor'});
          else{
            const f=config.iceFavor;n.players[id]=favorRules.gain(n.players[id],f,charge,cap(n,id,favorRules.catalog[f].element));
            if(f==='ms-f-fire')queueSea(n,id,'fire');
            n.log.push('冰女领取'+favorRules.catalog[f].name+'作为起始恩惠。');
          }
        }
      }
      if(order.includes('changelings') && !config.changelingTerrains){
        n.fiSetup.push({id:'changelings',type:'fi-changeling-b'});
        n.fiSetup.push({id:'changelings',type:'fi-changeling-c'});
      }
      if(order.includes('djinn')){
        if(config.djinnCult){
          n.players.djinn={...n.players.djinn,cult:{...n.players.djinn.cult,[config.djinnCult]:2}};
          n.log.push('灯神起始选择'+cultNames[config.djinnCult]+'教前进 2 格。');
        }else n.fiSetup.push({id:'djinn',type:'fi-djinn-cult'});
      }
      nextSetup(n);if(maritime)return seaIncomeWindow(n);
    }else{
      if(drawExtra?.map){
        for(const id of order)n.players[id].vp=isFan(id)?20:seaMap.startVP(drawExtra.map,id);
      }
      if(order.includes('djinn')){
        if(drawExtra?.djinnCult){
          n.players.djinn={...n.players.djinn,cult:{...n.players.djinn.cult,[drawExtra.djinnCult]:2}};
          n.log.push('灯神起始选择'+cultNames[drawExtra.djinnCult]+'教前进 2 格。');
        }else{
          n.fiSetup=[{id:'djinn',type:'fi-djinn-cult'}];
          nextSetup(n);
        }
      }
    }
    return n;
  }
  // The introductory solo table uses one legal, photographed six-tile draw.
  // These are the values on the Automa halves, not the human round rewards.
  const soloRounds=['round-monument-air','round-monument-fire','round-town-earth','round-spade-earth','round-trading-water','round-trading-air'];
  const soloPassVP=[0,0,0,6,6,6],soloHumans=Object.freeze(['witches','engineers']);
  const soloLevels=Object.freeze(['automalein','automa','automachtig','ultoma','alptrauma']);
  const soloRules=()=>typeof module==='object'&&module.exports?require('./solo-automa.js'):globalThis.FrontierSolo;
  const soloPieces=()=>typeof module==='object'&&module.exports?require('./solo-components.js'):globalThis.FrontierSoloComponents;
  const colorSeats={forest:'witches',lakes:'lakes',swamp:'darklings',plains:'halflings',desert:'desert',wasteland:'wasteland',mountains:'engineers'};
  function soloMenu(opts={}){
    const {mode='base',human='witches'}=opts,fire=mode===fireIce||mode===both,maritime=atSea(mode);
    const humans=fire?fireIceSeats:classicSeats,variable=fi.ids.includes(human);
    const home=variable?(opts.humanTerrain||wheel[0]):printedTerrains[human];
    const opponentNames=Object.fromEntries(Object.entries(soloRules().factions).map(([key,f])=>[key,f.name]));
    const secondHumans=fireIceAvailable([human],{[human]:home}).filter(id=>humans.includes(id)),second=opts.secondHuman;
    const secondTerrains=!second?wheel.filter(t=>t!==home):fi.ids.includes(second)?wheel.filter(t=>t!==home):[printedTerrains[second]];
    const otherHome=second?(opts.secondTerrain||secondTerrains[0]):null;
    const noWheel=['riverwalkers','dragonlords','acolytes'].includes(human);
    const pairingRule=second?'third-seat':noWheel?'unverified-spades':human==='giants'?'giants':null;
    const blocked=pairingRule==='unverified-spades'?['blight','symbionts']:pairingRule==='giants'?['blight']:[];
    const opponents=second?['simpletons']:Object.keys(opponentNames).filter(id=>!blocked.includes(id));
    return {humans:[...humans],secondHumans,secondTerrains,opponents,opponentNames,pairingRule,
      maps:maritime?[...seaMap.keys]:fire?[...fireIceMaps]:['original'],finals:fire?['random','none',...Object.keys(fiOptions.tiles)]:['none'],
      terrains:wheel.filter(t=>t!==home&&t!==otherHome),humanTerrains:variable?[...wheel]:home?[home]:[]};
  }
  function soloRoundPlan(opts={},legacy=false){
    const {mode='base',seed=0,draw='verified'}=opts,parts=soloPieces(),seaMode=atSea(mode);
    if(!['base',fireIce,sea,both].includes(mode)||!['all','verified'].includes(draw)||!drawRules.validSeed(seed))throw Error('单人盒轮牌设置无效。');
    const face=(id,slot)=>parts.roundFace(id,slot,legacy);
    const all=parts.drawRounds(seed,seaMode,'v3'),known=all.every((id,i)=>face(id,i+1).vp!==null)?all:parts.drawVerified(seed,seaMode,'v3',legacy);
    const ids=draw==='verified'&&known?known:all;
    const complete=Object.keys(roundRules.tiles).filter(id=>id.startsWith('ms-')===seaMode).every(id=>[1,4].every(r=>face(id,r).vp!==null));
    return {verifiedAvailable:!!known,complete,rounds:ids.map((id,i)=>{
      const t=roundRules.tiles[id],event={dwelling:'住宅',monument:'要塞／圣所',temple:'神庙','trading-post':'贸易站',spade:'铲',town:'城镇'}[t.event];
      return {id,round:i+1,name:seaCards.labels?.[id]||(event+' · '+(cultNames[t.track]||'常驻祭司')),...face(id,i+1)};
    })};
  }
  function initialSoloTable(opts={},version=24){
    if(version!==23&&version!==24)throw Error('单人盒棋谱版本无效。');
    if(!opts||typeof opts!=='object'||Array.isArray(opts)||Object.keys(opts).some(k=>!['mode','map','final','human','secondHuman','secondTerrain','opponent','level','terrain','humanTerrain','seed','draw','faces'].includes(k)))throw Error('单人盒设置无效。');
    const {mode='base',human='witches',opponent='simpletons',map='original',level='automa',seed=drawRules.newSeed()}=opts;
    const menu=soloMenu(opts),{final=menu.finals[0]}=opts;
    const humanTerrain=opts.humanTerrain??menu.humanTerrains[0],terrain=opts.terrain??(menu.terrains.includes('lakes')?'lakes':menu.terrains[0]);
    if(!['base',fireIce,sea,both].includes(mode)||!menu.humans.includes(human)||!menu.opponents.includes(opponent)||!menu.maps.includes(map)||!menu.finals.includes(final)||
        !menu.humanTerrains.includes(humanTerrain)||!menu.terrains.includes(terrain)||terrain===humanTerrain||!soloLevels.includes(level)||!drawRules.validSeed(seed))throw Error('单人盒派系、颜色或地图组合无效。');
    const second=opts.secondHuman,secondTerrain=opts.secondTerrain??menu.secondTerrains[0];
    if(Object.hasOwn(opts,'secondHuman')&&(!menu.secondHumans.includes(second)||!menu.secondTerrains.includes(secondTerrain)||secondTerrain===humanTerrain||secondTerrain===terrain)||
      !second&&Object.hasOwn(opts,'secondTerrain'))throw Error('第二位真人派系或颜色无效。');
    const humans=second?[human,second]:[human],bot=colorSeats[terrain],maritime=atSea(mode),settings={mode,map,final,human,opponent,level,seed,terrain,humanTerrain,...(second?{secondHuman:second,secondTerrain}:{})};
    const config={map,final:final==='random'?fiOptions.drawTile(seed):final,variableOrder:false,startTerrains:fi.ids.includes(human)?{[human]:humanTerrain}:{}};
    if(fi.ids.includes(second))config.startTerrains[second]=secondTerrain;
    const s=initial([...humans,bot],mode==='base'?drawn:mode,seed,'v3',mode==='base'?undefined:config);
    const solo=soloRules().start(seed,level,{faction:opponent,terrain,humanTerrain,human,map,bot,merchants:maritime});
    s.scenario='solo-box';s.solo={...solo,settings,full:true,opponent,label:menu.opponentNames[opponent]};
    // A missing table version is the original v23 snapshot, including its restricted draw and manual faces.
    if(version===24)s.solo.version=version;
    settings.draw=opts.draw??'verified';
    const plan=soloRoundPlan(settings,version===23),faces=Object.hasOwn(opts,'faces')?opts.faces:{},missing=plan.rounds.filter(r=>r.vp===null);
    if(!faces||typeof faces!=='object'||Array.isArray(faces)||Object.keys(faces).length!==missing.length)throw Error('请按实体轮牌核对未录入的 Automa 分数与宗教。');
    for(const {round} of missing){
      const f=faces[round];if(!f||Object.keys(f).length!==2||!Number.isInteger(f.vp)||f.vp<0||f.vp>30||!favorRules.elements.includes(f.cult))throw Error('轮牌校录无效。');
      settings.faces??={};settings.faces[round]={vp:f.vp,cult:f.cult};
    }
    s.roundTiles=plan.rounds.map(r=>r.id);s.solo.roundFaces=plan.rounds.map(r=>r.vp===null?{...settings.faces[r.round]}:{vp:r.vp,cult:r.cult});
    s.players[bot]={...s.players[bot],coins:0,workers:0,priests:0,bowls:[0,0,0],keys:0,vp:20,
      cult:{fire:0,water:0,earth:0,air:0,...soloRules().factions[opponent].cult},shipping:soloRules().shipping(solo,1)};
    s.bonus=bonusRules.take(s.bonus,bot,s.bonus.pool[0]).bonus;
    const normal=humans.filter(id=>id!=='wasteland');
    s.setup={queue:[...normal,...[...normal].reverse(),...humans.filter(id=>id==='desert'),...humans.filter(id=>id==='wasteland')],
      beforePair:normal.length,bonuses:[...humans].reverse()};
    s.active=s.fiSetup?.[0]?.id||s.setup.bonuses[0];
    s.phase=s.fiSetup?.length?s.fiSetup[0].type:'setup-bonus';
    if(!s.fiSetup?.length)delete s.fiSetup;
    s.log=['单人盒：'+s.solo.label+'取得首张奖励卷。'];return s;
  }
  function placeSoloPair(s){
    const homes=soloRules().placements(s);
    s.board=s.board.map(h=>homes.some(site=>site.cell===h.id)?{...h,owner:s.solo.bot,building:'dwelling'}:h);
    s.log.push(s.solo.label+'布置 '+homes.map(site=>site.cell+(site.marked?'（标记）':'')).join('、')+'。');
  }
  function openSoloRound(s){
    s.setup=null;s.phase='action';s.active=s.starter;s.bonus=bonusRules.seedCoins(s.bonus);grantIncome(s);
    s.log.push('单人局第 1 轮开始。');return s;
  }
  function fullSoloSetup(s,cmd,who){
    const choice=setupChoices(s).find(o=>matches(cmd,o.cmd));if(!choice)throw Error('单人盒开局选择无效。');
    let n={...s,players:{...s.players},log:[...s.log],actions:[...s.actions,{...cmd}]};
    if(cmd.type==='sea-dock'){
      n=fleet.dock(n,who,cmd.id);n.dockQueue=s.dockQueue.slice(1);
      if(n.dockQueue.length){n.active=n.dockQueue[0];return n;}delete n.dockQueue;return openSoloRound(n);
    }
    if(cmd.type==='fi-favor'){
      n.players[who]=favorRules.gain(s.players[who],cmd.id,charge,cap(s,who,favorRules.catalog[cmd.id].element));
      delete n.fiSetup;n.phase='setup-bonus';n.active=s.setup.bonuses[0];if(cmd.id==='ms-f-fire')queueSea(n,who,'fire');
      n.log.push('冰女获得起始恩惠：'+favorRules.catalog[cmd.id].name+'。');return n;
    }
    if(cmd.type==='setup-bonus'){
      n.bonus=bonusRules.take(s.bonus,who,cmd.id).bonus;n.phase='setup-dwelling';
      n.log.push(factions[who].name+'领取'+scrollName(cmd.id)+'。');
      n.setup={...s.setup,bonuses:s.setup.bonuses.slice(1)};
      if(n.setup.bonuses.length){n.active=n.setup.bonuses[0];n.phase='setup-bonus';}
      else{n.active=n.setup.queue[0];if(!n.setup.beforePair)placeSoloPair(n);}
      return n;
    }
    const tile=s.players[who].setupTile;
    n.board=s.board.map(h=>h.id===cmd.id?{...h,owner:who,building:'dwelling',...(tile?{terrain:tile}:{})}:h);
    n.log.push(factions[who].name+'在 '+cmd.id+' 放置起始住宅。');
    n.setup={...s.setup,queue:s.setup.queue.slice(1),beforePair:Math.max(0,s.setup.beforePair-1)};
    if(s.setup.beforePair===1)placeSoloPair(n);
    if(n.setup.queue.length){n.active=n.setup.queue[0];return n;}
    if(n.fleet){
      const q=n.order.filter(id=>id!==n.solo.bot&&fleet.dockSites(n,id).length);
      if(q.length){n.dockQueue=q;n.active=q[0];n.phase='sea-dock';return n;}
    }
    return openSoloRound(n);
  }
  function initialSolo(human,seed,level='automalein'){
    if(!soloHumans.includes(human)||!soloLevels.includes(level))throw Error('单人盒入门派系或牌组难度无效。');
    if(seed===undefined)seed=drawRules.newSeed();
    const solo=soloRules().start(seed,level),bot=solo.bot,s=initial([human,bot],drawn,seed,'early');
    s.scenario='solo-simpletons';s.solo=solo;s.roundTiles=soloRounds.slice();
    s.players[bot]={...s.players[bot],coins:0,workers:0,priests:0,bowls:[0,0,0],keys:0,vp:20,cult:{fire:1,water:1,earth:1,air:1},shipping:soloRules().shipping(solo,1)};
    s.bonus=bonusRules.take(s.bonus,bot,s.bonus.pool[0]).bonus;
    s.setup={queue:[human]};s.phase='setup-bonus';s.log=['单人盒：简朴族取得第一张奖励卷。'];return s;
  }
  function soloSetup(s,cmd,who){
    const choice=setupChoices(s).find(o=>matches(cmd,o.cmd));if(!choice)throw Error('单人开局选择无效。');
    const n={...s,players:{...s.players},actions:[...s.actions,{...cmd}],log:[...s.log]};
    if(cmd.type==='setup-bonus'){
      n.bonus=bonusRules.take(s.bonus,who,cmd.id).bonus;n.phase='setup-dwelling';
      n.log.push(factions[who].name+'领取'+scrollName(cmd.id)+'。');return n;
    }
    n.board=s.board.map(h=>h.id===cmd.id?{...h,owner:who,building:'dwelling'}:h);
    n.log.push(factions[who].name+'在 '+cmd.id+' 放置起始住宅。');
    if(!s.board.some(h=>h.owner===who)){
      const sites=soloRules().placements(n);
      n.board=n.board.map(h=>sites.some(p=>p.cell===h.id)?{...h,owner:n.solo.bot,building:'dwelling'}:h);
      n.log.push('简朴族布置 '+sites.map(p=>p.cell+(p.marked?'（标记）':'')).join('、')+'。');
    }else{
      n.setup=null;n.phase='action';n.bonus=bonusRules.seedCoins(n.bonus);grantIncome(n);
      n.log.push('单人局第 1 轮开始。');
    }
    return n;
  }
  // In solo play the three public scroll positions are physical positions.
  function swapSoloScroll(bonus,old,id){
    return {...bonus,pool:bonus.pool.map(k=>k===id?old:k===old?id:k)};
  }
  function soloCult(n,e){
    const id=n.solo.bot,p=n.players[id],el=e.element;
    if(e.type==='cult' && e.slot!=='return')n.cultOrders={...n.cultOrders,[el]:n.cultOrders[el].map((v,i)=>i===e.slot?id:v)};
    n.players={...n.players,[id]:{...p,...(e.type==='favor'?{favors:[...p.favors,e.id]}:{}),cult:{...p.cult,[el]:Math.min(10,p.cult[el]+e.steps)}}};
    n.log.push(n.solo.label+(e.type==='favor'?'领取'+favorRules.catalog[e.id].name+'，':'：')+cultNames[el]+'教升至 '+n.players[id].cult[el]+'。');
  }
  function observeSolo(n,event={}){
    if(!n.solo?.full||!['powermongers','gognomes'].includes(n.solo.opponent))return;
    const id=n.solo.bot,r=soloRules().observe(n,event);n.solo=r.solo;
    if(r.vp){
      n.players={...n.players,[id]:{...n.players[id],vp:n.players[id].vp+r.vp}};
      n.log.push(n.solo.label+'达成目标，获得 '+r.vp+' 分。');
    }
    if(r.cult)soloCult(n,r.cult);
  }
  function resolveSoloEffects(n){
    const id=n.solo.bot,label=n.solo.label;
    for(;;){
      // A merchant already on the site trades after leech, before the card continues.
      const trade=n.fleet?.trades[0];
      if(trade){n.active=trade.id;n.phase='sea-trade';return n;}
      n.active=id;
      if(!n.soloEffects?.length)break;
      const [e,...rest]=n.soloEffects;n.soloEffects=rest;
      if(e.type==='build'||e.type==='upgrade'){
        n.board=n.board.map(h=>h.id===e.cell?{...h,owner:id,building:e.building,terrain:n.solo.terrain}:h);
        if(e.type==='build'&&n.fleet)n=fleet.townTrade(n,id,e.cell);
        const offersHere=offers(n,id,e.cell);
        n.log.push(label+'在 '+e.cell+(e.type==='build'?' 建造住宅。':' 升级建筑。'));
        observeSolo(n,{offer:Math.max(0,...offersHere.map(o=>o.amount))});
        if(offersHere.length)return offerAll(n,id,offersHere);
      }else if(e.type==='cube'||e.type==='terrain'){
        n.board=n.board.map(h=>h.id!==e.cell?h:e.type==='cube'?{...h,soloCube:true}:{...h,terrain:e.terrain});
        n.log.push(label+'：'+e.cell+(e.type==='cube'?' 放置工人方块。':' 改为'+lands[e.terrain]+'。'));
      }else if(e.type==='block'||e.type==='block-sea'){
        n.usedPower={...n.usedPower,[e.id]:id};
        n.log.push(label+'占用公共行动：'+({bridge:'架桥',priest:'祭司',workers:'工人',coins:'钱币',spade:'一铲','double-spade':'两铲','sea-begin':'移船','sea-obtain':'获船','sea-favor':'恩惠'}[e.id])+'。');
      }else if(e.type==='vp'){
        n.players[id]={...n.players[id],vp:n.players[id].vp+e.vp};n.log.push(label+'按决策牌得 '+e.vp+' 分。');
      }else if(e.type==='cult'||e.type==='favor'){soloCult(n,e);observeSolo(n);}
      else if(e.type==='trade'){
        n.fleet={...n.fleet,markers:{...n.fleet.markers,[id]:[...n.fleet.markers[id],e.target]}};
        n.players[id]={...n.players[id],vp:n.players[id].vp+e.vp};
        n.log.push(label+'向 '+e.target+' 出口，获得 '+e.vp+' 分。');
        const p=n.players[e.owner],amount=Math.min(e.vp,p.vp+1,capacity(p));
        if(amount)return offerAll(n,id,[{from:id,to:e.owner,amount,cost:amount-1,cell:e.target,trade:true}]);
      }
    }
    delete n.soloEffects;return advance(n);
  }
  function fullSoloTurn(s,cmd){
    if(!matches(cmd,{type:'solo-turn'}))throw Error('Automa 仅按决策牌行动。');
    const id=s.solo.bot,face=s.solo.roundFaces[s.round-1],out=soloRules().turn(s,{scoringCult:face.cult});
    const n={...s,solo:out.solo,queue:[],players:{...s.players,[id]:{...s.players[id]}},actions:[...s.actions,{...cmd}],
      log:[...s.log,s.solo.label+'：行动牌 '+(out.action||'牌堆已空')+'，支援牌 '+out.support+'。']};
    if(!out.pass){n.soloEffects=out.events;return resolveSoloEffects(n);}
    const p=n.players[id],vp=soloRules().passPoints(s,face.vp);p.vp+=vp;p.passed=true;n.firstPass=s.firstPass||id;
    if(s.fireIce)n.passOrder=[...s.passOrder,id];
    let coins=0;
    if(s.round<6){
      const old=s.bonus.held[id],pick=bonusRules.available(s.bonus)[out.bonusIndex];coins=s.bonus.coins[pick]||0;
      n.bonus=swapSoloScroll(bonusRules.take(s.bonus,id,pick).bonus,old,pick);
    }else n.bonus=bonusRules.returnCard(s.bonus,id);
    n.log.push(s.solo.label+'让过，轮牌得 '+vp+' 分。');
    observeSolo(n,{passFirst:!s.firstPass,bonusCoins:coins});return advance(n);
  }
  function soloTurn(s,cmd){
    if(!matches(cmd,{type:'solo-turn'}))throw Error('简朴族仅按单人盒决策牌行动。');
    const bot=s.solo.bot,output=soloRules().turn(s,{scoringCult:roundRules.tileAt(s).track});
    let n={...s,solo:output.solo,players:{...s.players,[bot]:{...s.players[bot]}},actions:[...s.actions,{...cmd}],queue:[],
      log:[...s.log,'简朴族：行动牌 '+(output.action||'牌堆已空')+'，支援牌 '+output.support+'。']};
    const p=n.players[bot];let neighbors=[];
    if(output.pass){
      const vp=soloPassVP[s.round-1];p.vp+=vp;p.passed=true;n.firstPass=s.firstPass||bot;
      if(s.round<6){
        const old=s.bonus.held[bot],id=bonusRules.available(s.bonus)[output.bonusIndex];
        n.bonus=swapSoloScroll(bonusRules.take(s.bonus,bot,id).bonus,old,id);
        n.log.push('简朴族让过，取得'+scrollName(id)+'，轮牌得 '+vp+' 分。');
      }else{n.bonus=bonusRules.returnCard(s.bonus,bot);n.log.push('简朴族让过，轮牌得 '+vp+' 分。');}
    }else for(const e of output.events){
      if(e.type==='build'||e.type==='upgrade'){
        n.board=n.board.map(h=>h.id===e.cell?{...h,owner:bot,building:e.building,terrain:'lakes'}:h);
        neighbors=offers(n,bot,e.cell);n.log.push('简朴族在 '+e.cell+(e.type==='build'?' 建造住宅。':' 升级建筑。'));
      }else if(e.type==='block'){n.usedPower={...n.usedPower,[e.id]:bot};n.log.push('简朴族占用公共行动：'+({bridge:'架桥',priest:'祭司',workers:'工人',coins:'钱币',spade:'一铲','double-spade':'两铲'}[e.id])+'。');}
      else if(e.type==='vp'){p.vp+=e.vp;n.log.push('简朴族按决策牌得 '+e.vp+' 分。');}
      else if(e.type==='cult'||e.type==='favor'){
        if(e.type==='favor'){p.favors=[...p.favors,e.id];n.log.push('简朴族领取'+favorRules.catalog[e.id].name+'。');}
        else if(e.slot!=='return')n.cultOrders={...n.cultOrders,[e.element]:n.cultOrders[e.element].map((v,i)=>i===e.slot?bot:v)};
        p.cult={...p.cult,[e.element]:Math.min(10,p.cult[e.element]+e.steps)};
        n.log.push('简朴族'+cultNames[e.element]+'教升至 '+p.cult[e.element]+'。');
      }
    }
    return neighbors.length?offerAll(n,bot,neighbors):advance(n);
  }
  function nextSetup(s){
    if(s.fiSetup.length){s.active=s.fiSetup[0].id;s.phase=s.fiSetup[0].type;}
    else{delete s.fiSetup;s.active=s.setup.queue[0];s.phase='setup-dwelling';}
  }
  function setupChoices(s){
    if(s.phase==='sea-dock')return fleet.dockSites(s,s.active).map(id=>({cmd:{type:'sea-dock',id},cell:id,label:id+' 放置'+(rangeSeats.includes(s.active)?'仓库':'码头'),detail:s.active==='atlanteans'?'选择起始要塞。':'选择起始住宅。'}));
    if(s.phase==='setup-town')return townRules.rewardOptions(s,'atlanteans');
    if(!s.fiSetup)return setupRules.options(s);
    if(s.phase==='fi-djinn-cult')return favorRules.elements.map(id=>({cmd:{type:'fi-djinn-cult',id},label:cultNames[id]+'教起步 +2',detail:'灯神开局选择'+cultNames[id]+'教从第 2 格起步。'}));
    if(s.phase==='fi-favor')return favorRules.available(s,s.active).map(id=>({cmd:{type:'fi-favor',id},label:favorRules.catalog[id].name,detail:favorRules.catalog[id].description}));
    const ct=s.players.changelings?.changelingTerrains;
    const blocked=new Set([...Object.values(s.fireIce?.startTerrains||{}),...s.order.map(id=>printedTerrains[id]||s.players[id].startingTerrain),ct?.A,ct?.B,ct?.C].filter(Boolean));
    if(s.phase==='fi-changeling-b')return wheel.filter(id=>!blocked.has(id)).map(id=>({cmd:{type:'fi-changeling-b',id},label:'副色 B：'+lands[id],detail:'指定'+lands[id]+'为换形族副色 B（第 2 座起始住宅与要塞所在色）。'}));
    if(s.phase==='fi-changeling-c')return wheel.filter(id=>!blocked.has(id)).map(id=>({cmd:{type:'fi-changeling-c',id},label:'副色 C：'+lands[id],detail:'指定'+lands[id]+'为换形族副色 C（首座神庙与第 9 格住宅所在色）。'}));
    return wheel.filter(id=>!blocked.has(id)).map(id=>({cmd:{type:'fi-terrain',id},label:lands[id],detail:'选择'+lands[id]+'作为起始地形。'}));
  }
  const actor = s => s.phase==='done' ? null : s.phase==='offer' ? s.offer.to : s.active;
  const rotated = (order,id) => {
    const i = order.indexOf(id);
    return order.slice(i+1).concat(order.slice(0,i+1));
  };
  const counts = (s,id) => s.board.reduce((n,h) => {
    if (h.owner===id) n[h.building]++;
    return n;
  },{dwelling:0,'trading-post':0,temple:0,sanctuary:0,stronghold:0,landscape:0,...(s.fleet?{shipyard:0}:{})});
  const capacity = p => p.bowls[0]*2+p.bowls[1];
  function charge(p,n) {
    const [i,ii,iii] = p.bowls, amount = Math.min(capacity(p),n), a = Math.min(i,amount), b=amount-a;
    return [i-a,ii+a-b,iii+b];
  }
  const fortBuilt=(s,id)=>s.board.some(h=>h.owner===id && h.building==='stronghold');
  const repeatPower=(s,id)=>id==='yetis' && fortBuilt(s,id);
  function priestSupply(s,id) {
    let left=7-s.players[id].priests-(s.players[id].treasury?.priests||0)-(id==='riverwalkers'?fi.priestLocks(s.players[id]):0);
    if (s.cultOrders) for (const row of Object.values(s.cultOrders)) for (const owner of row) {
      if (owner===id) left--;
    }
    return left;
  }

  const resourceNames = {power:'魔力',priests:'祭司',workers:'工人',coins:'钱币',vp:'分'};
  // Each row represents one printed exchange. Power spending cycles III to I;
  // only an explicitly declared sacrifice can remove tokens from the game.
  const trades = [
    ['power','priest','power',3,'priests',1],
    ['power','workers','power',4,'workers',2],
    ['power','coins','power',4,'coins',7],
    ['convert','power-priest','power',5,'priests',1],
    ['convert','power-worker','power',3,'workers',1],
    ['convert','power-coin','power',1,'coins',1],
    ['convert','priest-worker','priests',1,'workers',1],
    ['convert','worker-coin','workers',1,'coins',1]
  ];

  const occupiedBy=(s,id)=>'本轮已由'+(s.solo?.full&&s.solo.bot===id?s.solo.label:factions[id].name)+'占用。';
  function economicMoves(s,guardDouble=true) {
    const who=actor(s), p=s.players[who], action=s.phase==='action', after=s.phase==='after';
    const noPriest=p && priestSupply(s,who)===0 && !(who==='riverwalkers'&&fi.priestLocks(p)>0);
    const market=who==='alchemists'?[...trades,['convert','vp-coin','vp',1,'coins',1],['convert','coins-vp','coins',2,'vp',1]]:trades;
    const enlightenedFort=who==='enlightened' && fortBuilt(s,'enlightened');
    const chashFort=who==='chash-dallah' && fortBuilt(s,'chash-dallah');
    const board=[];
    for(const [kind,id,from,printedPrice,to,baseGain] of market){
      const price=kind==='power'?fi.powerPrice(who,printedPrice):printedPrice;
      const usedBy=kind==='power' ? s.usedPower?.[id] || null : null;
      const isGoatPriest=who==='dynion-geifr' && id==='priest-worker';
      const rawGain=isGoatPriest?2:(enlightenedFort && kind==='convert' && from==='power')?2:baseGain;
      const extraCoins=isGoatPriest?2:0;
      const full=to==='priests' && noPriest;
      const gain=full?0:(to==='priests' && who!=='riverwalkers' && p ? Math.min(rawGain,priestSupply(s,who)) : rawGain);
      const costText=price+' '+resourceNames[from], gainText=rawGain+' '+resourceNames[to]+(extraCoins?' + '+extraCoins+' 钱币':'');
      const label=kind==='power' ? '获得 '+gainText : costText+' → '+gainText;
      const spendPower=from==='power';
      const payCheck=spendPower && p ? fanBase.powerPayment(who,p.bowls,price) : {legal:p?p[from]>=price:false,burn:0,bowls:p?.bowls};
      const burn=payCheck.burn, canBurn=payCheck.legal;
      const cmd=burn?{type:kind,id,burn}:{type:kind,id};
      let reason='';
      if (!action && !(after && kind==='convert')) reason=s.phase==='after'?'主行动已执行。':'当前不能兑换或执行公共行动。';
      else if (usedBy && !repeatPower(s,who)) reason=occupiedBy(s,usedBy);
      else if (full && kind==='convert') reason='个人供应中没有祭司。';
      else if (spendPower ? !canBurn : p[from]<price) reason='资源不足。';
      const detail='支付 '+costText+'，'+(full && kind==='power' ? '个人供应已空，获得 0 祭司，仍可占位。':'获得 '+gainText+'。')+
        (!reason && burn ? '需从第二碗永久牺牲 '+burn+' 枚筹码补足。' : '')+reason;
      board.push({cmd,label,detail,kind,legal:!reason,burn,usedBy,costText,from,price,to,gain,extraCoins});
      if(chashFort && kind==='power' && action && (!usedBy || repeatPower(s,who)) && p){
        for(let coinPay=1;coinPay<=Math.min(price,p.coins);coinPay++){
          const remPower=price-coinPay;
          const subPay=fanBase.powerPayment(who,p.bowls,remPower);
          if(!subPay.legal)continue;
          const subCostText=(remPower?remPower+' 魔力 + ':'')+coinPay+' 钱币';
          board.push({
            cmd:{type:'power',id,coinPay,...(subPay.burn?{burn:subPay.burn}:{})},
            label:'获得 '+gainText+'（代付 '+coinPay+' 币）',
            detail:'沙达拉要塞：支付 '+subCostText+'，'+(full?'个人供应已空，获得 0 祭司，仍可占位。':'获得 '+gainText+'。')+(subPay.burn?'需从第二碗牺牲 '+subPay.burn+' 枚筹码。':''),
            kind:'power',legal:true,burn:subPay.burn,usedBy,costText:subCostText,from:'power',price:remPower,coinPay,to,gain,extraCoins:0
          });
        }
      }
    }
    if(who==='enlightened'){
      const canBuy=!!p && p.coins>=1 && (action || after);
      board.push({
        kind:'convert',cmd:{type:'enlightened-token'},label:'1 钱币 → 第一碗 +1 筹码',burn:0,usedBy:null,
        costText:'1 钱币',from:'coins',price:1,to:'token',gain:1,extraCoins:0,
        legal:canBuy,detail:canBuy?'支付 1 钱币，从公库向第一碗加入 1 枚新魔力筹码。':(!action && !after?'仅限本席行动前后。':'钱币不足。')
      });
    }
    if(who==='firewalkers'){
      const curPyro=p?.pyro??0,canPyro=!!p && curPyro<p.vp && capacity(p)>0 && (action || after);
      board.push({
        kind:'convert',cmd:{type:'firewalkers-pyro'},label:'火标前移 1 格 → 充 1 魔力',burn:0,usedBy:null,
        costText:'火标 +1',from:'pyro',price:1,to:'power',gain:1,extraCoins:0,
        legal:canPyro,detail:canPyro?'将火标前移 1 格（至 '+(curPyro+1)+'），充 1 点魔力。':(!action && !after?'仅限本席行动前后。':curPyro>=p?.vp?'火标已追平当前胜利分。':'魔力碗已满，无需充能。')
      });
    }
    const wyrmBurn=who==='children-of-the-wyrm';
    const enough=p && p.bowls[1]>=2;
    const wyrmMove=wyrmBurn && p ? Math.min(2,Math.max(0,p.bowls[1]-1)) : 1;
    board.push({kind:'burn',cmd:{type:'burn'},label:'燃烧 1 枚',burn:1,usedBy:null,costText:'第二碗 '+(wyrmBurn && p?.bowls[1]>=3?3:2)+' 枚',
      legal:!!enough && (action || after),detail:'第二碗永久弃掉 1 枚，另将 '+wyrmMove+' 枚移至第三碗。'+
        (!action && !after?'仅限本席行动前后。':!enough?'第二碗不足 2 枚。':'')});
    // Conversions are free but may not strand a committed double turn with no first action.
    if(guardDouble && action && s.doubleRemaining===2)for(const o of board){
      if(!o.legal || o.kind==='power')continue;
      const next={...p,bowls:p.bowls.slice()};
      if(o.kind==='burn'){
        const mv=who==='children-of-the-wyrm'?Math.min(2,next.bowls[1]-1):1;
        next.bowls[1]-=(1+mv);next.bowls[2]+=mv;
      }else if(o.cmd.type==='enlightened-token'){
        next.coins-=1;next.bowls[0]+=1;
      }else if(o.cmd.type==='firewalkers-pyro'){
        next.pyro=(next.pyro??0)+1;next.bowls=charge(next,1);
      }else{
        next[o.to]+=o.gain;
        if(o.extraCoins)next.coins+=o.extraCoins;
        if(o.from==='power')next.bowls=fanBase.powerPayment(who,next.bowls,o.price).bowls;
        else next[o.from]-=o.price;
      }
      const projection={...s,players:{...s.players,[who]:next}};
      if(!moves(projection,false).length && !otherMajor(projection)){
        o.legal=false;o.detail+=' 双行动的首项仍需可执行。';
      }
    }
    return board;
  }
  function economy(s) {
    return economicMoves(s).map(({cmd,label,detail,kind,legal,burn,usedBy,costText}) =>
      ({cmd,label,detail,kind,legal,burn,usedBy,costText}));
  }

  function income(s,id) {
    if(s.solo?.bot===id)return {coins:0,workers:0,priests:0,power:0};
    const n = counts(s,id), t=n['trading-post'], board=buildingEconomy[id], p=s.players[id];
    const powerTemple = id==='engineers' && n.temple>=2 ? 1 : 0;
    const extra=favorRules.extraIncome(p), scroll=s.bonus?bonusRules.income(s.bonus,id):{coins:0,workers:0,priests:0,power:0};
    const chash=id==='chash-dallah'?fanBase.chashIncome(p.chashTrack||0):{coins:0,workers:0};
    const dwellingPower=board.dwellingPowerTrack?board.dwellingPowerTrack[n.dwelling]:0;
    const templeCoins=board.templeCoinTrack?board.templeCoinTrack[n.temple]:0;
    const baseWorkers=id==='changelings'?fanFi.changelingWorkerIncome(p,n.stronghold===1):board.workerTrack[n.dwelling];
    return {...(s.fleet?{ships:seaCards.incomeShips(s,id)+n.shipyard}:{}),
      workers:baseWorkers+(id==='changelings'?0:n.stronghold*(strongholds[id]?.workerIncome||0))+extra.workers+scroll.workers+chash.workers,
      coins:board.coinTrack[t]+templeCoins+extra.coins+scroll.coins+n.stronghold*(strongholds[id]?.coinIncome||0)+chash.coins,
      priests:Math.min(id==='riverwalkers'?7:priestSupply(s,id),(board.templePriests?.[n.temple]??(n.temple-powerTemple))+n.sanctuary*board.sanctuaryPriests+n.stronghold*(strongholds[id]?.priestIncome||0)+scroll.priests),
      power:dwellingPower+board.powerTrack[t]+(board.templePower?.[n.temple]??5*powerTemple)+n.stronghold*(strongholds[id]?.power||0)+extra.power+scroll.power};
  }
  function buildPoints(s,id,building) {
    return roundPoints(s,building,1,id)+favorRules.buildPoints(s.players[id],building);
  }
  const cultNames={fire:'火',water:'水',earth:'地',air:'风'};
  const cap=(s,who,element)=>Array.isArray(s.towns)?townRules.cultCap(s,who,element):9;
  function advanceCultFor(s,who,p,element,steps,capVal=cap(s,who,element)){
    const before=p.cult[element];
    const next=favorRules.advanceCult(p,element,steps,charge,capVal);
    if(who==='auren' && before<10 && next.cult[element]===10 && landscapeRules.has(s,'auren')){
      return {...next,vp:next.vp+4};
    }
    return next;
  }
  const townAPIFor=(s,who)=>({charge,priestSupply,advanceCult:(p,el,st,_ch,cp)=>advanceCultFor(s,who,p,el,st,cp)});
  const landscapeAPI=Object.freeze({
    buildPoints,shipVP,roundPoints,cap,buildReach,temporaryShipping,routesFor,
    homeTerrains:(s,who)=>fi.homeTerrains(s,who,printedTerrains)
  });
  function enqueueFan(s,job){
    s.fanJobs=[...(s.fanJobs||[]),job];
  }
  function discover(s,who){
    if(!Array.isArray(s.towns))return s;
    const graph=who==='mermaids'?riverRules.townGraph(s,who,geometry):adjFor(s,who);
    const next=townRules.reconcile(s,who,graph);
    const raven=who==='witches' && landscapeRules.has(next,'witches');
    const goblinFort=who==='goblins' && fortBuilt(next,'goblins');
    for(const t of next.towns.slice(s.towns.length)){
      if(t.extra){
        next.log.push(factions[who].name+'繁殖场将 '+t.cells.join('、')+' 升为第 '+t.extra+' 阶大城，额外获得 1 把钥匙与 1 枚城镇板块。');
        continue;
      }
      const vp=roundPoints(s,'town',1,who);next.players[who].vp+=vp;
      if(raven)landscapeRules.enqueue(next,{id:'witches',kind:'witches-town'});
      next.log.push(factions[who].name+'在 '+t.cells.join('、')+' 建立城镇，获得 1 把钥匙'+
        (who==='witches'?(raven?'，渡鸦之巢可选 5 分或宗教推进 3 格':'及 5 分'):who==='lakes'?'及 3 工人':goblinFort?'及 1 枚宝藏':'')+(vp?'，本轮另得 '+vp+' 分':'')+'。');
    }
    if(who==='atlanteans' && next.players.atlanteans?.atlanteansMilestones){
      const sh=next.board.find(h=>h.owner==='atlanteans' && h.building==='stronghold');
      if(sh){
        const adj=geometry(next.board,next.bridges),comp=[sh],seen=new Set([sh.id]);
        for(let i=0;i<comp.length;i++)for(const nb of adj.get(comp[i].id)||[]){
          if(nb.owner==='atlanteans' && nb.building && !seen.has(nb.id)){seen.add(nb.id);comp.push(nb);}
        }
        const totalPower=comp.reduce((sum,h)=>sum+townRules.buildingPower(h.building,'atlanteans'),0);
        const m={...next.players.atlanteans.atlanteansMilestones};
        let changed=false;
        if(totalPower>=7 && !m.m7){
          m.m7=true;changed=true;
          freeShipping(next,'atlanteans',true);
          next.log.push('亚特兰蒂斯人要塞城镇达 7 点建筑魔力，免费升 1 级航运。');
        }
        if(totalPower>=10 && !m.m10){
          m.m10=true;changed=true;
          enqueueFan(next,{id:'atlanteans',kind:'atlanteans-10'});
        }
        if(totalPower>=16 && !m.m16){
          m.m16=true;changed=true;
          next.players.atlanteans={...next.players.atlanteans,vp:next.players.atlanteans.vp+20};
          next.log.push('亚特兰蒂斯人要塞城镇达 16 点建筑魔力，获得 20 分。');
        }
        if(changed)next.players.atlanteans={...next.players.atlanteans,atlanteansMilestones:m};
      }
    }
    return next;
  }
  const riverCache=new WeakMap();
  function riverMoves(s){
    if(s.active!=='mermaids' || s.players.mermaids.passed || s.board.filter(h=>h.owner==='mermaids' && h.building).length<3)return [];
    let rows=riverCache.get(s);
    if(!rows){
      rows=riverRules.riverOptions(s,'mermaids',geometry).map(({river,cells})=>({
        cmd:{type:'river-town',id:river},cell:river,label:river+' 宣告河镇',detail:'通过 '+river+' 将 '+cells.join('、')+' 合为新城镇。本次宣告不消耗主要行动。'
      }));
      riverCache.set(s,rows);
    }
    return rows;
  }
  const priestSteps=slot=>slot==='return'?1:slot===0?3:2;
  function cultOptions(s) {
    const p=s.players[s.active];
    if (s.phase!=='action' || !s.cultOrders || !p.cult || p.priests<1) return [];
    const result=[];
    for (const id of favorRules.elements) {
      const row=s.cultOrders[id], from=p.cult[id];
      for (const slot of [0,1,2,3,'return']) {
        // An order may be claimed even with no track movement. In this exercise
        // the non-stationing alternative is offered only if its one step is usable.
        if (slot==='return' ? from>=cap(s,s.active,id) : row[slot]!==null) continue;
        const n=priestSteps(slot)+Number(s.active==='acolytes'&&fortBuilt(s,s.active)), target=favorRules.advanceCult(p,id,n,charge,cap(s,s.active,id)), to=target.cult[id];
        const power=capacity(p)-capacity(target);
        const label=cultNames[id]+'教 · '+(slot==='return'?'送回供应':'常驻第 '+(slot+1)+' 席');
        const detail=(slot==='return'?'将 1 祭司送回个人供应':'将 1 祭司留在该席至终局')+
          '；'+cultNames[id]+'教 '+from+' → '+to+'，充 '+power+' 魔力。';
        result.push({cmd:{type:'send-priest',id,slot},label,detail,from,to,power});
      }
    }
    return result;
  }
  function offers(s,id,cell) {
    const baseNeighbors = geometry(s.board,s.bridges).get(cell), result=[];
    for (const to of rotated(turnOrder(s),id)) {
      if (to===id) continue;
      const neighbors = to==='children-of-the-wyrm' && s.wyrmTokens?.length ? adjFor(s,'children-of-the-wyrm').get(cell) : baseNeighbors;
      const value = neighbors.reduce((sum,h) => sum+(h.owner===to ? townRules.buildingPower(h.building,to) : 0),0);
      const vpAllowance = to==='children-of-the-wyrm' ? s.players[to].vp+2 : to==='firewalkers' ? Math.max(0,s.players.firewalkers.vp-(s.players.firewalkers.pyro??0))+1 : s.players[to].vp+1;
      const amount = Math.min(value,vpAllowance,capacity(s.players[to]));
      const cost = to==='children-of-the-wyrm' ? Math.max(0,amount-2) : Math.max(0,amount-1);
      const campCoin = to==='desert' && !!s.landscapes && neighbors.some(h => h.owner==='desert' && h.building==='landscape');
      if (amount || campCoin) result.push({to,amount,cost,from:id,cell,...(campCoin?{campCoin:true}:{})});
      else if(s.solo?.full && to===s.solo.bot && value && ['cultists','shapeshifters'].includes(id))result.push({to,amount:0,cost:0,from:id,cell,soloContact:true});
    }
    return result;
  }
  function offerAll(s,who,neighbors){
    if(neighbors.some(o=>o.soloContact)){
      if(who==='cultists'){
        const draw=soloRules().cultistDraw(s.solo,s.round);s.solo=draw.solo;
        if(draw.vp)s.players[who]={...s.players[who],vp:s.players[who].vp+draw.vp};else s.pendingCultist=true;
        s.log.push('教徒抽备用牌 '+draw.card+'，'+(draw.vp?'得 '+draw.vp+' 分。':'选择一条宗教轨推进。'));
      }else{s.players[who]={...s.players[who],bowls:charge(s.players[who],1)};s.log.push('变形者邻接 Automa，充 1 魔力。');}
      neighbors=neighbors.filter(o=>!o.soloContact);
      if(!neighbors.length)return advance(s);
    }
    s.phase='offer';[s.offer,...s.queue]=neighbors;
    if(who==='cultists'||who==='shapeshifters')s.cultistsLeech={offered:neighbors.length,accepted:false};
    return s;
  }
  function cultPowerOptions(s,id,steps,type){
    return factionPowers.cultMoves(s,id,steps,cap).map(({element,to})=>({cmd:{type,element},
      label:cultNames[element]+'教 '+s.players[id].cult[element]+' → '+to,detail:(type==='auren-cult'?'发动奥伦族要塞行动。':'邻家接受魔力，教徒获得一次宗教推进。')}));
  }
  const coinWorkerCost = (coins,workers) => coins+' 钱币、'+workers+' 工人';
  const spaceActions=[
    ['bridge','架桥','power',3],['spade','一铲','power',4],['double-spade','两铲','power',6],
    ['engineer-bridge','工程师架桥','engineer',2],
    ['architects-bridge','建筑师架桥','architects',1],
    ['atlanteans-bridge','亚特兰蒂斯架桥','atlanteans',2]
  ];
  const paymentFields=plan=>plan.vpCost?{vpCost:plan.vpCost}:plan.remove?{remove:plan.remove.join(',')}:plan.element?{element:plan.element}:{spend:plan.spend};
  const paymentText=plan=>plan.vpCost?'支付 '+plan.vpCost+' 分':plan.remove?'从三碗分别移除 '+plan.remove.join('/')+' 枚筹码':plan.element?'退 '+plan.cost+' 格'+cultNames[plan.element]+'教':'支付 '+plan.spend+' 魔力';
  function applyFireSpades(s,id,n,cmd,score){
    let p={...s.players[id]};
    if(id==='dragonlords')p.bowls=[p.bowls[0]+n,...p.bowls.slice(1)];
    else if(id==='prospectors')p.priests+=Math.min(n,priestSupply(s,'prospectors'));
    else if(id==='firewalkers')p.pyro=Math.max(0,(p.pyro??0)-4*n);
    else if(id==='kingdom-of-ember'){
      if(cmd.cell){
        s.emberStacks={...(s.emberStacks||{}),[cmd.cell]:fanFi.emberStackAt(s,cmd.cell)+n};
      }else{
        for(let k=0;k<n;k++)if(s.board.some(h=>h.owner==='kingdom-of-ember'&&h.building==='dwelling'))enqueueFan(s,{id:'kingdom-of-ember',kind:'ember-stack',target:'dwelling'});
      }
    }else if(id==='geologists'){
      if(cmd.mode){
        p.rocks=cmd.mode==='add'?fanFi.geologistsCover(p.rocks||[],cmd.terrain):(p.rocks||[]).filter(t=>t!==cmd.terrain);
      }else{
        for(let k=0;k<n;k++)enqueueFan(s,{id:'geologists',kind:'geologists-rock'});
      }
    }else for(const el of [cmd.element,cmd.secondElement].filter(Boolean)){
      s.players[id]=p;p=advanceCultFor(s,id,p,el,1);
    }
    if(score)p.vp+=roundPoints(s,'spade',n,id);
    s.players[id]=p;
  }
  const spadeScroll=['bonus-spade','开垦令卷','bonus',0];
  const giantSlot=['giants-spades','巨人要塞双铲','faction',0];
  const selkiesSlot=['selkies-spade','海豹要塞航铲','faction',0];
  const scrollName=id=>bonusRules.name?.(id)||id;
  function openSites(s) {
    if (!s.bridgeSites || s.bridges.filter(b=>b.owner===s.active).length>=3) return [];
    const sites=s.active==='engineers' && landscapeRules.has(s,'engineers')?[...s.bridgeSites,...landscapeRules.landBridgeSites(s)]:s.bridgeSites;
    return sites.filter(site=>!s.bridges.some(b=>(b.a===site.a && b.b===site.b)||(b.a===site.b && b.b===site.a)) &&
      s.board.some(c=>(c.id===site.a || c.id===site.b) && c.owner===s.active));
  }
  function spatial(s) {
    const slots=[...spaceActions.filter(([id, ,kind])=>(kind!=='architects'&&kind!=='atlanteans')||s.active===kind)];
    if(holdsBonus(s,s.active,'bonus-spade'))slots.push(spadeScroll);
    if(s.active==='giants' && s.board.some(h=>h.owner==='giants' && h.building==='stronghold'))slots.push(giantSlot);
    if(s.active==='selkies' && fortBuilt(s,'selkies'))slots.push(selkiesSlot);
    return slots.map(([id,label,kind,printedPrice])=>{
      const price=kind==='power'?fi.powerPrice(s.active,printedPrice):printedPrice;
      const workerBridge=kind==='engineer'||kind==='atlanteans', priestBridge=kind==='architects', p=s.players[s.active];
      const chashFort=s.active==='chash-dallah' && fortBuilt(s,'chash-dallah') && kind==='power';
      const minPowerNeeded=chashFort?Math.max(0,price-(p?.coins||0)):price;
      const payCheck=kind==='power' && p ? fanBase.powerPayment(s.active,p.bowls,minPowerNeeded) : {legal:true,burn:0};
      const stdPayCheck=kind==='power' && p ? fanBase.powerPayment(s.active,p.bowls,price) : {legal:true,burn:0};
      const burn=stdPayCheck.legal?stdPayCheck.burn:payCheck.burn;
      const usedBy=kind==='power'?s.usedPower?.[id]||null:((kind==='bonus'&&isBonusCardUsed(s,s.active,'bonus-spade'))||(kind==='faction'&&p.strongholdUsed))?s.active:null;
      let reason='';
      if (!s.bridgeSites) reason='本房间尚未启用河岸行动。';
      else if (s.phase!=='action') reason='仅限本席主要行动。';
      else if (kind==='engineer' && s.active!=='engineers') reason='仅工程师可用。';
      else if (usedBy && !(kind==='power'&&repeatPower(s,s.active))) reason=occupiedBy(s,usedBy);
      else if(['bonus-spade','spade','double-spade'].includes(id) && s.active==='riverwalkers') reason='河流行者不可使用铲行动。';
      else if (workerBridge ? p.workers<price : priestBridge ? p.priests<price : !payCheck.legal) reason='资源不足。';
      else if ((workerBridge || priestBridge) && !openSites(s).length) reason='没有可用桥桩或桥已用尽。';
      const detail=reason || (kind==='faction'?(id==='selkies-spade'?'使用本轮要塞行动：获 1 把免费铲并临时 +1 航运执行改造／建宅。':'使用本轮要塞行动获得两铲。'):kind==='bonus'?'使用本轮奖励卡获得一铲。':'支付 '+price+(workerBridge?' 工人。':priestBridge?' 祭司。':' 魔力。')+
        (burn?'其中需永久弃掉第二碗 '+burn+' 枚。':''));
      return {id,label,kind,price,burn,usedBy,legal:!reason,detail};
    });
  }
  function plans(s,id) {
    const slot=spatial(s).find(x=>x.id===id);
    if (!slot?.legal) return [];
    const owner=s.active, home=homeOf(s,owner), cost=buildingEconomy[owner], p=s.players[owner];
    const chashFort=owner==='chash-dallah' && fortBuilt(s,'chash-dallah') && slot.kind==='power';
    const paymentVariants=[];
    if(slot.kind==='power'){
      const std=fanBase.powerPayment(owner,p.bowls,slot.price);
      if(std.legal)paymentVariants.push({coinPay:0,burn:std.burn,bowlsAfter:std.bowls});
      if(chashFort){
        for(let c=1;c<=Math.min(slot.price,p.coins);c++){
          const sub=fanBase.powerPayment(owner,p.bowls,slot.price-c);
          if(sub.legal)paymentVariants.push({coinPay:c,burn:sub.burn,bowlsAfter:sub.bowls});
        }
      }
    }else paymentVariants.push({coinPay:0,burn:0,bowlsAfter:p.bowls});

    const result=[], extra={cell:null,second:null,terrain:null,secondTerrain:null,build:false,workerCost:0,coinCost:0};
    function addForVariant(v,label,detail,fields,props) {
      const cmd={type:'spatial',id,...(v.burn?{burn:v.burn}:{}),...(v.coinPay?{coinPay:v.coinPay}:{}),...fields};
      const tag=v.coinPay?'（代付 '+v.coinPay+' 币）':'';
      result.push({...extra,...props,coinCost:(props.coinCost||0)+v.coinPay,cmd,label:label+tag,detail:(v.coinPay?'沙达拉代付 '+v.coinPay+' 钱币；':slot.detail)+detail});
    }
    function add(label,detail,fields,props) {
      for(const v of paymentVariants){
        if((props.coinCost||0)+v.coinPay>p.coins)continue;
        if(props.extraPowerCost){
          const afterExtra=fanBase.powerPayment(owner,v.bowlsAfter,props.extraPowerCost);
          if(!afterExtra.legal)continue;
        }
        addForVariant(v,label,detail,fields,props);
      }
    }
    if (id==='bridge' || id==='engineer-bridge' || id==='architects-bridge' || id==='atlanteans-bridge') {
      const wCost=(slot.kind==='engineer'||slot.kind==='atlanteans')?slot.price:0;
      const pCost=slot.kind==='architects'?slot.price:0;
      for (const {a,b} of openSites(s)) add(a+' ↔ '+b,'连接 '+a+' 与 '+b+'；本次不建住宅，不触发吸魔。',
        {a,b},{cell:a,second:b,workerCost:wCost,...(pCost?{priestCost:pCost}:{})});
    } else {
      const free=id==='double-spade'||id==='giants-spades'?2:1;
      const extraShip=id==='selkies-spade'?1:0;
      const reach=extraShip?buildReach(s,owner,(p.shipping??0)+temporaryShipping(s,owner)+extraShip):buildReach(s,owner);
      const jump=jumps(s,owner);
      const chChoices=owner==='changelings'?fanFi.changelingDwellingChoices(p,fortBuilt(s,'changelings')):[{terrain:home,slot9:false}];
      const house=owner==='changelings'?chChoices.length>0:counts(s,owner).dwelling<8;
      const primaryTarget=chChoices[0]?.terrain||home;
      const adjGraph=adjFor(s,owner);
      const adjacent=s.board.filter(h=>!h.owner && !h.soloCube && (wheel.includes(h.terrain)||h.terrain===home||chChoices.some(c=>c.terrain===h.terrain)) && (reach.has(h.id)||jump?.remote.has(h.id)));
      if(volcanic(owner) || owner==='prospectors' || owner==='geologists'){
        const gainLabel=owner==='dragonlords'?'获得 '+free+' 枚魔力筹码':owner==='prospectors'?'获得 '+free+' 名祭司':owner==='firewalkers'?'火标后退 '+(4*free)+' 格':owner==='kingdom-of-ember'?'住宅下叠放 '+free+' 枚火山片':owner==='geologists'?'调整 '+free+' 次辉石':null;
        const addGain=(element,secondElement)=>add(gainLabel||('宗教推进：'+[element,secondElement].filter(Boolean).map(e=>cultNames[e]).join('、')),
          '把 '+free+' 把铲换为派系收益，按轮牌计铲分。',{gain:true,...(element?{element}:{}),...(secondElement?{secondElement}:{})},{spades:free});
        if(gainLabel)addGain();
        else for(const el of favorRules.elements){if(free===1)addGain(el);else for(const el2 of favorRules.elements)addGain(el,el2);}
        if(slot.kind==='power')add('仅占位','放弃收益。',{take:false},{});
        return result;
      }
      if(owner==='riverwalkers')return [];
      const digDistance=(h,t,forBuild=false)=>{
        if(h.terrain===t)return 0;
        if(icy(owner))return Math.min(...routesFor(s,owner,h.terrain,h.id).filter(r=>r.terrain===t).map(r=>r.spades));
        if(owner==='giants')return 2;
        const base=owner==='halflings'&&landscapeRules.adjacentToDriller(s,h.id,geometry)?Math.max(1,steps(h.terrain,t)-1):steps(h.terrain,t);
        if(owner==='architects' && forBuild && t===home)return Math.max(0,base-fanBase.architectsBridgeDiscount(s,h.id));
        return base;
      };
      function stops(h,allowance,allowWorkers,forBuild=false,targetHome=primaryTarget) {
        if(!wheel.includes(h.terrain))return [];
        if(icy(owner)){
          const paths=routesFor(s,owner,h.terrain,h.id),homeCost=paths.find(r=>r.terrain==='ice').spades;
          return [...new Set(paths.filter(r=>r.spades<=allowance||allowWorkers&&(r.terrain==='ice'||
            r.spades+routesFor(s,owner,r.terrain).find(x=>x.terrain==='ice').spades===homeCost)).map(r=>r.terrain))];
        }
        if(owner==='giants')return h.terrain!==home && (allowance>=2||allowWorkers)?[home]:[];
        const start=wheel.indexOf(h.terrain), targets=new Set();
        const discount=owner==='halflings'&&landscapeRules.adjacentToDriller(s,h.id,geometry)?1:0;
        const archDisc=owner==='architects'&&forBuild?fanBase.architectsBridgeDiscount(s,h.id):0;
        for (const direction of [-1,1]) {
          for (let n=1;n<=allowance+discount+(forBuild?archDisc:0) && n<wheel.length;n++) {
            const t=wheel[(start+direction*n+wheel.length)%wheel.length];
            const eff=t===targetHome&&forBuild?Math.max(0,n-archDisc):Math.max(1,n-discount);
            if(eff<=allowance)targets.add(t);
            if (t===targetHome) break;
          }
        }
        // Supplements apply only along the direct route toward targetHome, on the first hex.
        if (allowWorkers) for (const t of wheel) {
          const traveled=steps(h.terrain,t);
          const eff=t===targetHome&&forBuild?Math.max(0,traveled-archDisc):Math.max(1,traveled-discount);
          if (eff>allowance && traveled+steps(t,targetHome)===steps(h.terrain,targetHome)) targets.add(t);
        }
        return targets;
      }
      const adjacentShips=s.fleet?fleet.shipReach(s,owner):null;
      const canPlaceLand=landscapeRules.canPlaceByTransform(s,owner,counts(s,owner));
      const landTitle=landscapeRules.catalog[owner]?.name;
      function dig(h,t,build,other,last,ship,landscape=false,slot9=false) {
        if(build && ship===undefined && adjacentShips)for(const i of adjacentShips.get(h.id)||[])dig(h,t,build,other,last,i,false,slot9);
        const distance=h.terrain==='river'?1:digDistance(h,t,build), missing=Math.max(0,distance-free);
        const remote=[h,other].filter(site=>site && jump?.remote.has(site.id));
        if(remote.length>1)return;
        const leap=remote.length?rangeRules.payment(s,owner,jump.sh):noJump;
        const bill=spadeCost(s,owner,missing),priestCost=bill.priests+leap.priests;
        const near=adjGraph.get(h.id).some(x=>x.owner&&x.owner!==owner);
        const houseC=fanBase.structureCoins(owner,'dwelling',near)??cost.houseCoins;
        const paidHouse=build && ship===undefined,workerCost=bill.workers+(paidHouse?cost.houseWorkers:0)+leap.workers, coinCost=bill.coins+(paidHouse?houseC:0);
        if (workerCost>p.workers || coinCost>p.coins || priestCost>p.priests) return;
        const fields={cell:h.id,terrain:t,build,...(slot9?{slot9:true}:{}),...(landscape?{landscape:true}:{}),...(ship===undefined?{}:{ship})};
        if (other) Object.assign(fields,{second:other.id,secondTerrain:last});
        const slotTag=slot9?'（第 9 格）':'';
        const summary=h.id+(landscape?' 放置'+landTitle:' 改为'+lands[t]+(build?'并建住宅'+slotTag:''))+(other?'；'+other.id+' 改为'+lands[last]:'');
        const spades=distance+(other?digDistance(other,last,false):0), faction=spadeBonus(s,owner,spades,missing);
        const digVP=roundPoints(s,'spade',spades,owner)+faction.vp;
        const vp=build?buildPoints(s,owner,'dwelling'):landscape&&owner==='darklings'?buildPoints(s,owner,'dwelling'):0;
        const reward=(vp?'；'+(landscape?'营帐':'住宅')+'得 '+vp+' 分':'')+(digVP?'；用铲得 '+digVP+' 分':'');
        const shipping=[h,other].filter(site=>site && reach.get(site.id)>0)
          .map(site=>site.id+' 经 '+reach.get(site.id)+' 格河流可达；').join('');
        add((distance===0 && h.terrain===t?h.id+' 建住宅'+slotTag+'（弃铲）':summary)+(ship===undefined?'':' · 退船'),shipping+(remote.length?remote[0].id+' '+jumpText(owner,leap):'')+(distance===0 && h.terrain===t ? h.id+' 已是目标地形，建住宅并放弃全部免费铲' : summary)+
          '；'+(missing?'补 '+missing+' 铲，':'')+(leap.vp?'总计支付 ':'另付 ')+coinWorkerCost(coinCost,workerCost)+
          (bill.power?'、'+bill.power+' 魔力':'')+(priestCost?'、'+priestCost+' 祭司':'')+reward+(faction.power?'；可充 '+faction.power+' 魔力':'')+'。',
          fields,{cell:h.id,second:other?.id||null,terrain:t,secondTerrain:last||null,build,landscape,workerCost,coinCost,spades,...(bill.power?{extraPowerCost:bill.power}:{}),...(leap.vp?{rangeVP:leap.vp}:{}),
            ...(leap.vp||priestCost?{priestCost}:{}),...(earthSeats.includes(owner)?{paidSpades:missing,factionVP:faction.vp,factionPower:faction.power}:{})});
      }
      // A dwelling on existing target terrain is allowed, but no spade can then move to a second site.
      if (house && (slot.kind==='power'||id==='selkies-spade'||!isDraw(s.scenario))) for (const ch of chChoices) for (const h of adjacent) if (h.terrain===ch.terrain) dig(h,ch.terrain,true,undefined,undefined,undefined,false,ch.slot9);
      if (owner==='mermaids' && landscapeRules.canPlace(s,'mermaids',counts(s,'mermaids'))) {
        const direct=geometry(s.board,s.bridges);
        for (const rHex of s.board) if (rHex.terrain==='river' && !rHex.owner && direct.get(rHex.id).some(x=>x.owner==='mermaids'&&x.building)) {
          dig(rHex,'river',false,undefined,undefined,undefined,true);
          if (free===2) for (const other of adjacent) for (const last of stops(other,1,false)) {
            dig(rHex,'river',false,other,last,undefined,true);
          }
        }
      }
      for (const h of adjacent) {
        const nonBuildStops=stops(h,free,true,false);
        for (const t of nonBuildStops) {
          const distance=digDistance(h,t,false);
          dig(h,t,false);
          if (owner!=='giants' && distance===1 && free===2 && t===primaryTarget) {
            for (const other of adjacent) if (other!==h) for (const last of stops(other,1,false,false)) {
              dig(h,t,false,other,last);
            }
          }
          if (canPlaceLand && t===home && distance>0) {
            dig(h,t,false,undefined,undefined,undefined,true);
            if (owner!=='giants' && distance===1 && free===2) {
              for (const other of adjacent) if (other!==h) for (const last of stops(other,1,false,false)) {
                dig(h,t,false,other,last,undefined,true);
              }
            }
          }
        }
        if (house) {
          for (const ch of chChoices) {
            const buildStops=stops(h,free,true,true,ch.terrain);
            if (buildStops.has?.(ch.terrain) || buildStops.includes?.(ch.terrain)) {
              const dBuild=digDistance(h,ch.terrain,true);
              dig(h,ch.terrain,true,undefined,undefined,undefined,false,ch.slot9);
              if (owner!=='giants' && dBuild<=1 && free===2) {
                const remAllowance=free-dBuild;
                for (const other of adjacent) if (other!==h) for (const last of stops(other,Math.min(1,remAllowance),false,false)) {
                  dig(h,ch.terrain,true,other,last,undefined,false,ch.slot9);
                }
              }
            }
          }
        }
      }
    }
    if (slot.kind==='power') add('仅占位','放弃此公共行动的全部收益。',{take:false},{});
    return result;
  }
  function applySpatial(s,cmd,who) {
    const after=cmd.after===true;
    const plain={...cmd};if(after) delete plain.after;
    const plan=plans(s,cmd.id).find(row=>matches(plain,row.cmd));
    if (!plan) throw Error('公共行动或架桥方案在当前局面不合法。');
    const slot=cmd.id===spadeScroll[0]?spadeScroll:cmd.id===giantSlot[0]?giantSlot:cmd.id===selkiesSlot[0]?selkiesSlot:spaceActions.find(row=>row[0]===cmd.id), p=s.players[who], power=slot[2]==='power';
    const flightCoins=plan.rangeVP && who==='fakirs' && landscapeRules.has(s,'fakirs')?2:0;
    const player={...p,coins:p.coins-plan.coinCost+flightCoins,workers:p.workers-plan.workerCost};
    let next={...s,players:{...s.players,[who]:player},queue:[],actions:[...s.actions,{...plan.cmd,...(after?{after:true}:{})}],
      log:[...s.log],afterRequested:after};
    if (power) {
      const price=fi.powerPrice(who,slot[3])-(cmd.coinPay||0);
      player.bowls=fanBase.powerPayment(who,p.bowls,price).bowls;
      next.usedPower={...s.usedPower,[cmd.id]:s.usedPower[cmd.id]||who};
    }else if(slot[2]==='bonus')next.bonus=markBonusCardUsed(s.bonus,who,'bonus-spade');
    else if(slot[2]==='faction')player.strongholdUsed=true;
    if(plan.extraPowerCost)player.bowls=fanBase.powerPayment(who,player.bowls,plan.extraPowerCost).bowls;
    next.log.push(factions[who].name+'执行'+slot[1]+'：'+plan.detail+(flightCoins?'飞行学院另得 2 钱币。':''));
    if (cmd.take===false) return advance(next);
    if(cmd.gain){applyFireSpades(next,who,plan.spades,cmd,true);return advance(next);}
    if (cmd.a) {
      if(plan.priestCost)player.priests-=plan.priestCost;
      next.bridges=[...s.bridges,{a:cmd.a,b:cmd.b,owner:who}];
      return advance(discover(next,who));
    }
    const placedStructure=cmd.landscape?'landscape':cmd.build?'dwelling':null;
    let pieceSlot=null;
    if(cmd.build && who==='changelings'){
      const taken=fanFi.changelingTakeDwelling(player.changelingSupply,!!cmd.slot9);
      player.changelingSupply=taken.supply;
      pieceSlot=taken.letter;
    }
    next.board=s.board.map(h=>h.id===cmd.cell ? {...h,terrain:cmd.terrain,owner:placedStructure?who:null,
      building:placedStructure,...(pieceSlot?{pieceSlot}:{})} : h.id===cmd.second ? {...h,terrain:cmd.secondTerrain} : h);
    player.vp+=roundPoints(s,'spade',plan.spades||0,who)+(plan.rangeVP||0)+(plan.factionVP||0);
    if(plan.factionPower)player.bowls=charge(player,plan.factionPower);
    if(plan.priestCost)player.priests-=plan.priestCost;
    if (cmd.landscape) {
      if (who==='darklings') player.vp+=buildPoints(s,who,'dwelling');
      landscapeRules.onPlaced(next,who,landscapeAPI);
      if(s.fleet && who==='darklings')next=fleet.townTrade(next,who,cmd.cell);
      next=discover(next,who);
      const neighbors=offers(next,who,cmd.cell);
      if (neighbors.length)return offerAll(next,who,neighbors);
    } else if (cmd.build) {
      player.vp+=buildPoints(s,who,'dwelling');
      if(s.fleet)next=seaDwelling(next,who,cmd.cell,cmd.ship);
      next=discover(next,who);
      const neighbors=offers(s,who,cmd.cell);
      if (neighbors.length)return offerAll(next,who,neighbors);
    }
    return advance(next);
  }
  function djinnPassVp(s,id){
    if(id!=='djinn'||!fortBuilt(s,'djinn')||!s.cultOrders)return 0;
    return Object.values(s.cultOrders).flat().filter(owner=>owner==='djinn').length;
  }
  function fanJobOptions(s){
    const job=s.fanJobs?.[0];if(!job)return [];
    if(job.kind==='atlanteans-10'){
      const combos=townRules.summits(s,'atlanteans',2,0);
      return combos.map(top=>({
        cmd:{type:'fan-atlanteans-10',...(combos.length>1?{summit:top.join(',')}:{})},
        label:'四教各进 2 格'+(combos.length>1?' · '+top.map(e=>cultNames[e]).join('、')+'登顶':''),
        detail:'亚特兰蒂斯要塞里程碑（10 魔力）：四条宗教轨各前进 2 格。'
      }));
    }
    if(job.kind==='wisps-spade'){
      const adj=geometry(s.board,s.bridges).get(job.cell)||[],out=[];
      for(const h of adj)if(!h.owner && !h.soloCube && wheel.includes(h.terrain)){
        const idx=wheel.indexOf(h.terrain);
        for(const dir of [-1,1]){
          const t=wheel[(idx+dir+7)%7];
          out.push({cmd:{type:'fan-wisps-spade',id:h.id,terrain:t},cell:h.id,label:h.id+' 免费改为'+lands[t],detail:'湖光精灵贸易站能力：用 1 把免费铲将邻格 '+h.id+' 改为'+lands[t]+'。'});
        }
      }
      out.push({cmd:{type:'fan-skip'},label:'放弃免费改地',detail:'不使用本次贸易站附赠的 1 把免费铲。'});
      return out;
    }
    if(job.kind==='wisps-dwelling'){
      const out=s.board.filter(h=>h.terrain==='lakes' && !h.owner && !h.soloCube).map(h=>({
        cmd:{type:'fan-wisps-dwelling',id:h.id},cell:h.id,label:h.id+' 免费建住宅',detail:'湖光精灵要塞奖励：在空湖泊格 '+h.id+' 免费放置 1 座住宅。'
      }));
      return out.length?out:[{cmd:{type:'fan-skip'},label:'无空湖泊可放住宅',detail:'结束本次要塞放置。'}];
    }
    if(job.kind==='wyrm-second'){
      const p=s.players['children-of-the-wyrm'],targets=fanBase.wyrmRiverTargets(s,geometry),out=[];
      for(const rId of targets)for(const bowl of [0,1,2])if(p.bowls[bowl]>0){
        out.push({cmd:{type:'fan-wyrm-second',id:rId,bowl},cell:rId,label:rId+' 放第 2 枚水上魔力（第'+['一','二','三'][bowl]+'碗）',detail:'从第'+['一','二','三'][bowl]+'碗再取 1 枚筹码放入河格 '+rId+'。'});
      }
      out.push({cmd:{type:'fan-skip'},label:'不再放第 2 枚筹码',detail:'结束本次要塞行动。'});
      return out;
    }
    if(job.kind==='treasurers-deposit'){
      const p=s.players.treasurers;
      const maxC=Math.min(job.coins||0,p.coins),maxW=Math.min(job.workers||0,p.workers),maxP=Math.min(job.priests||0,p.priests);
      if(maxC+maxW+maxP===0)return [{cmd:{type:'fan-treasury',coins:0,workers:0,priests:0},label:'不存入金库',detail:'本次资源全部留在个人面板。'}];
      let limC=maxC,limW=maxW,limP=maxP;
      if((limC+1)*(limW+1)*(limP+1)>36){
        if(limC>0 && (limW>0||limP>0)){limW=0;limP=0;}
        else if(limW>0 && limP>0){limP=0;}
      }
      const out=[];
      for(let c=0;c<=limC;c++)for(let w=0;w<=limW;w++)for(let pr=0;pr<=limP;pr++){
        const parts=[c?c+' 钱币':'',w?w+' 工人':'',pr?pr+' 祭司':''].filter(Boolean);
        out.push({
          cmd:{type:'fan-treasury',coins:c,workers:w,priests:pr},
          label:parts.length?'存入金库：'+parts.join('、'):'不存入金库',
          detail:parts.length?'将新获得的 '+parts.join('、')+' 存入金库，下轮开始前翻倍取出。':'本次新获资源全部留在个人面板。'
        });
      }
      return out;
    }
    if(job.kind==='ember-stack'){
      const targets=s.board.filter(h=>h.owner==='kingdom-of-ember'&&h.building&&(job.target==='any'||h.building==='dwelling'));
      if(!targets.length)return [{cmd:{type:'fan-skip'},label:'无可用建筑可叠火山片',detail:'跳过本次火山片叠放。'}];
      return targets.map(h=>{
        const cur=fanFi.emberStackAt(s,h.id);
        return {cmd:{type:'fan-ember-stack',id:h.id},cell:h.id,label:h.id+' 下叠放火山片（'+cur+' → '+(cur+1)+' 片）',detail:'在 '+h.id+' 建筑下新增 1 枚火山地形片。'};
      });
    }
    if(job.kind==='ember-lava'){
      const oppHomes=fi.homeTerrains(s,'kingdom-of-ember',printedTerrains),curHex=s.board.find(h=>h.id===job.cur);
      const stepsOut=fanFi.emberNextLavaTargets(s.board,s.bridges,job.cur,job.stacks,oppHomes,geometry,new Set(job.crossedRivers||[])).map(t=>({
        cmd:{type:'ember-lava-step',to:t.id},cell:t.id,rem:t.rem,label:'继续流向 '+t.id+'（剩 '+t.rem+' 片）',
        detail:'继续将熔岩流推向 '+t.id+'（'+lands[t.terrain]+'）'+(t.extraLoss?'，额外损耗 1 片':'')+'。'
      }));
      if(curHex?.terrain!=='river')stepsOut.push({cmd:{type:'fan-ember-stop'},cell:job.cur,label:'在此停定（'+job.cur+'）',detail:'在 '+job.cur+' 结束熔岩流，保留建筑下 '+job.stacks+' 枚火山片。'});
      return stepsOut;
    }
    if(job.kind==='ember-bridge'){
      const sites=fanFi.emberCrossedRiverBridges(s,job.crossedRivers,geometry);
      return [...sites.map(({a,b})=>({cmd:{type:'fan-ember-bridge',a,b},cell:a,label:'免费架桥：'+a+' ↔ '+b,detail:'熔岩流跨河奖励：在所跨河格上架设 1 座免费桥梁。'})),
        {cmd:{type:'fan-skip'},label:'不架免费桥',detail:'放弃本次跨河架桥。'}];
    }
    if(job.kind==='geologists-rock'){
      return [...fanFi.geologistsRockOptions(s.players.geologists,'fan-geologists-rock'),{cmd:{type:'fan-skip'},label:'不调整辉石',detail:'放弃本次辉石调整。'}];
    }
    if(job.kind==='snow-shamans-dwelling'){
      const leftSupply=8-counts(s,'snow-shamans').dwelling,used=new Set(job.usedMasses||[]);
      const masses=leftSupply>0?fanFi.snowIceMasses(s,geometry).filter(m=>!m.some(id=>used.has(id))):[];
      if(!masses.length)return [{cmd:{type:'fan-skip'},label:'无空冰原可放住宅',detail:'结束雪萨满要塞放置。'}];
      const pool=leftSupply<masses.length?masses.flat():masses[0];
      return pool.map(id=>({cmd:{type:'fan-snow-dwelling',id},cell:id,label:id+' 免费建冰原住宅',detail:'雪萨满要塞奖励：在该片冰原连片的空格 '+id+' 免费放置 1 座住宅。'}));
    }
    return [{cmd:{type:'fan-skip'},label:'继续',detail:'结束当前结算。'}];
  }
  function moves(s,includeDouble=true) {
    const rows=unfilteredMoves(s,includeDouble);
    if(!s.solo?.cubes?.length)return rows;
    const cubes=s.solo.cubes;
    return rows.filter(({cmd})=>!['build','selkies-river','ember-lava-start','ember-lava-step','transform','fi-volcano','witch-flight','sandstorm','cult-spade','halfling-build','halfling-dig','sea-dig','landscape-place','landscape-chaos','landscape-ice-spade','fan-wisps-spade','fan-wisps-dwelling','fan-snow-dwelling'].includes(cmd.type) ||
      !cubes.includes(cmd.to||cmd.id||cmd.cell));
  }
  function unfilteredMoves(s,includeDouble=true) {
    if (s.phase==='done') return [];
    if(s.solo?.bot===s.active && s.phase==='action')return [{cmd:{type:'solo-turn'},label:'翻决策牌',detail:'按行动牌和支援牌结算。'}];
    if(s.phase==='landscape-choice')return landscapeRules.jobOptions(s,landscapeAPI);
    if(s.phase==='fan-choice')return fanJobOptions(s);
    if(s.phase==='sea-choice')return seaChoices(s);
    if(s.phase==='sea-move')return fleet.moveOptions(s,s.active,seaMap.canals(s.fireIce.map));
    if(s.phase==='sea-trade')return fleet.tradeOptions(s,s.active);
    if (s.setup) return setupChoices(s);
    if(s.phase==='fi-choice')return priestChoices(s);
    if(s.phase==='fi-benefit'){
      if(s.fiToken)return [true,false].filter(t=>!t||s.players[s.active].vp>0).map(t=>({cmd:{type:'fi-token',take:t},label:t?'支付 1 分获得筹码':'放弃筹码',detail:t?'第三碗增加一枚新筹码。':'本次不领取。'}));
      return [...openSites(s).map(({a,b})=>({cmd:{type:'fi-bridge',a,b},cell:a,label:a+' ↔ '+b,detail:'免费架桥。'})),{cmd:{type:'fi-bridge-pass'},label:'结束架桥',detail:'放弃剩余免费桥。'}];
    }
    if (s.phase==='cult-spade'){
      const reach=buildReach(s,s.active,s.players[s.active].shipping);
      if(s.active==='dwarves' && landscapeRules.has(s,'dwarves')){
        for(const cell of rangeRules.reach(s,'dwarves',s.board).keys())if(!reach.has(cell))reach.set(cell,0);
      }
      const skip={cmd:{type:'cult-spade-forfeit'},label:'放弃余铲',detail:'结束本席轮末奖励。'};
      if(s.active==='riverwalkers')return [skip];
      if(s.active==='prospectors')return [{cmd:{type:'fi-cult-spade'},label:'获得祭司',detail:'一把奖励铲换为 1 名祭司。'},skip];
      if(s.active==='geologists')return [...fanFi.geologistsRockOptions(s.players.geologists,'fi-cult-spade'),skip];
      if(s.active==='firewalkers')return [{cmd:{type:'fi-cult-spade'},label:'火标后退 4 格',detail:'一把奖励铲使火标后退 4 格（最低至 0）。'},skip];
      if(s.active==='kingdom-of-ember'){
        const dw=s.board.filter(h=>h.owner==='kingdom-of-ember'&&h.building==='dwelling');
        return [...dw.map(h=>({cmd:{type:'fi-cult-spade',cell:h.id},cell:h.id,label:h.id+' 住宅下叠 1 枚火山片',detail:'一把奖励铲改为在住宅 '+h.id+' 下叠放 1 枚火山片。'})),skip];
      }
      if(volcanic(s.active))return [...(s.active==='dragonlords'?[{cmd:{type:'fi-cult-spade'},label:'获得魔力筹码',detail:'第一碗增加一枚新筹码。'}]:
        favorRules.elements.map(element=>({cmd:{type:'fi-cult-spade',element},label:cultNames[element]+'教 +1',detail:'一把奖励铲换作一次宗教推进。'}))),skip];
      if(icy(s.active))return [...s.board.filter(h=>!h.owner&&reach.has(h.id)&&!s.cleanup.used.includes(h.id)).flatMap(h=>
        routesFor(s,s.active,h.terrain,h.id).filter(r=>r.spades<=s.cleanup.remaining).map(r=>({cmd:{type:'cult-spade',id:h.id,terrain:r.terrain,count:r.spades},cell:h.id,label:h.id+' 改为'+lands[r.terrain],detail:'使用 '+r.spades+' 把轮末奖励铲。'}))),skip];
      if(s.active==='giants'){
        const used=new Set(s.cleanup.used),options=s.cleanup.remaining<2?[]:s.board.filter(h=>reach.has(h.id)&&!h.owner&&wheel.includes(h.terrain)&&h.terrain!=='wasteland'&&!used.has(h.id))
          .map(h=>({cmd:{type:'cult-spade',id:h.id,terrain:'wasteland',count:2},cell:h.id,label:h.id+' 改为荒原',detail:'巨人使用 2 把轮末铲改为荒原。'}));
        return [...options,{cmd:{type:'cult-spade-forfeit'},label:'放弃余铲',detail:'结束本席轮末改造。'}];
      }
      const cleanHome=s.active==='changelings'?(fanFi.changelingDwellingChoices(s.players.changelings,fortBuilt(s,'changelings'))[0]?.terrain||homeOf(s,s.active)):homeOf(s,s.active);
      const baseClean=cleanupRules.options(s,s.active,s.cleanup.remaining,reach,cleanHome);
      if(s.active==='halflings' && landscapeRules.has(s,'halflings')){
        const driller=landscapeRules.cellOf(s,'halflings'),adjIds=new Set(geometry(s.board,s.bridges).get(driller.id).map(x=>x.id));
        const extra=[];
        for(const h of s.board){
          if(h.owner||!reach.has(h.id)||!adjIds.has(h.id)||s.cleanup.used.includes(h.id)||!wheel.includes(h.terrain)||h.terrain==='plains')continue;
          for(const r of routesFor(s,'halflings',h.terrain,h.id)){
            if(r.spades<=s.cleanup.remaining && !baseClean.some(o=>o.cmd.id===h.id&&o.cmd.terrain===r.terrain&&o.cmd.count===r.spades)){
              extra.push({cmd:{type:'cult-spade',id:h.id,terrain:r.terrain,count:r.spades},cell:h.id,label:h.id+' 改为'+lands[r.terrain],detail:'半穴屋减费，使用 '+r.spades+' 把轮末奖励铲。'});
            }
          }
        }
        if(extra.length)return [...baseClean.slice(0,-1),...extra,baseClean.at(-1)];
      }
      return baseClean;
    }
    if (s.phase==='after') return [{cmd:{type:'finish'},label:'结束本回合',detail:'结束免费兑换，继续顺位。'},...riverMoves(s)];
    if (['favor','town','cultists-reward','halfling-works','darklings-convert'].includes(s.phase)){
      const options=[...townRules.rewardOptions(s,s.active),...riverMoves(s)];
      if(s.fiBridges||s.fiToken)options.push(...moves({...s,phase:'fi-benefit'}));
      if(s.pendingCultist)options.push(...cultPowerOptions(s,s.active,1,'cultists-cult'));
      if(s.halflingWorks){
        const id=s.active,p=s.players[id],level=p.shipping+Number(holdsBonus(s,id,'bonus-passage'));
        const hand=p.coins>=2&&p.workers>=1,ships=s.fleet?fleet.shipReach(s,id):null;
        const driller=landscapeRules.cellOf(s,'halflings');
        const drillerAdj=driller?new Set(geometry(s.board,s.bridges).get(driller.id).map(x=>x.id)):null;
        const canDriller=landscapeRules.canPlace(s,'halflings',counts(s,'halflings'));
        const origins=s.halflingWorks.placedLandscape?s.board.filter(h=>!(h.building==='landscape'&&s.halflingWorks.used.includes(h.id))):s.board;
        const halfReach=shippingReach(s,id,level,origins);
        if(s.fleet)for(const cell of fleet.shipReach(s,id).keys())if(!halfReach.has(cell))halfReach.set(cell,0);
        for(const o of halfRules.options(s,halfReach,(hand||!!ships?.size)&&counts(s,id).dwelling<8,drillerAdj,canDriller)){
          if(o.cmd.type!=='halfling-build'||hand)options.push(o);
          if(o.cmd.type==='halfling-build')for(const ship of ships?.get(o.cell)||[])options.push({...o,cmd:{...o.cmd,ship},label:o.label+' · 退船',detail:'退船代付住宅费用并获 1 工人。'});
        }
      }
      if(s.darklingsConvert){
        const p=s.players.darklings,n=Math.min(3,p.workers,priestSupply(s,'darklings'));
        for(let count=0;count<=n;count++)options.push({cmd:{type:'darklings-convert',count},label:count?'换取 '+count+' 祭司':'结束转换',
          detail:count?'要塞奖励：以 '+count+' 工人换 '+count+' 祭司。':'不再使用本次要塞转换。'});
      }
      if (!s.pendingFavor?.remaining)return options;
      return options.concat(favorRules.available(s,s.active).map(id=>({
        cmd:{type:'favor',id},label:favorRules.catalog[id].name,detail:favorRules.catalog[id].description
      })));
    }
    if (s.phase==='offer') {
      const {amount,cost,campCoin} = s.offer;
      const out=[];
      if(amount>0)out.push({cmd:{type:'leech',accept:true},label:'接受 '+amount+' 魔力',detail:'支付 '+cost+' 分，按顺序移动魔力筹码。'});
      if(campCoin)out.push({cmd:{type:'leech',accept:'coin'},label:'流动市集 · 拿 1 钱币',detail:'从公库获得 1 钱币，不失去胜利分。'});
      out.push({cmd:{type:'leech',accept:false},label:amount>0?'放弃魔力':'不领取奖励',detail:'不移动筹码，不扣分。'});
      return out;
    }
    const result=[...riverMoves(s)], id=s.active, player=s.players[id], home=homeOf(s,id);
    const n = counts(s,id), adj = adjFor(s,id), costs=buildingEconomy[id];
    const reach=buildReach(s,id),jump=jumps(s,id);
    const special=s.fullStrongholds===true && n.stronghold===1 && player.strongholdUsed===false;
    if(special && id==='auren')result.push(...cultPowerOptions(s,id,2,'auren-cult'));
    if(s.fleet)result.push(...seaMain(s));
    const contact=special && id==='desert' && geometry(s.board);
    const sailing=shippingOption(s,id);
    if(sailing?.legal) result.push(sailing);
    const digging=digOption(s,id);
    if(digging?.legal) result.push(digging);
    const vessels=s.fleet?fleet.shipReach(s,id):new Map();
    const yards=s.fleet?new Set(fleet.yardSites(s,id)):null;
    const canPlaceLand=landscapeRules.canPlaceByTransform(s,id,n),landTitle=landscapeRules.catalog[id]?.name;
    function add(cmd,label,cell,coins,workers,spades,vp,builds,near,path='') {
      const hCost=fanBase.structureCoins(id,'dwelling',near)??costs.houseCoins;
      if(builds && !cmd.landscape && cmd.type!=='landscape-place' && cmd.ship===undefined && ['build','fi-volcano','transform','sandstorm','witch-flight'].includes(cmd.type))for(const ship of vessels.get(cell)||[]){
        add({...cmd,ship},label+' · 退船',cell,Math.max(0,coins-hCost),Math.max(0,workers-costs.houseWorkers),spades,vp,true,near,'退回船或商人，免住宅费用');
      }
      if(cmd.type==='sandstorm' && cmd.ship===undefined && !contact.get(cell).some(h=>h.owner===id))return;
      const leap=(cmd.type==='transform'||cmd.type==='build') && jump?.remote.has(cell)?rangeRules.payment(s,id,jump.sh):noJump;
      workers+=leap.workers;vp+=leap.vp;
      const bldgPriests=cmd.type==='temple'?(costs.templePriestsCost||0):cmd.type==='sanctuary'?(costs.sanctuaryPriestsCost||0):cmd.type==='stronghold'?(strongholds[id].priestsCost||0):0;
      const priests=leap.priests+bldgPriests+((cmd.type==='transform'&&id==='darklings')?spades:cmd.type==='landscape-place'&&id==='riverwalkers'?1:0),faction=spadeBonus(s,id,spades,spades);
      const powerCost=cmd.type==='transform'?(spadeCost(s,id,spades).power||0):0;
      const pPay=powerCost?fanBase.powerPayment(id,player.bowls,powerCost):null;
      if (coins>player.coins || workers>player.workers || priests>player.priests || (pPay && !pPay.legal)) return;
      if(cmd.type==='transform'||(cmd.type==='landscape-place'&&id==='mermaids'))vp+=(id==='prospectors'?0:roundPoints(s,'spade',spades,id))+faction.vp;
      if(cmd.landscape && id==='darklings')vp+=buildPoints(s,'darklings','dwelling');
      const flightCoins=leap.vp && id==='fakirs' && landscapeRules.has(s,'fakirs')?2:0;
      const neighbors = builds ? offers(s,id,cell) : [];
      const bill = coinWorkerCost(coins,workers);
      const bonus = vp ? (leap.vp?'；合计得 ':'；本轮得 ')+vp+' 分' : '';
      const gift = neighbors.length ? '；'+neighbors.map(o => factions[o.to].name+(o.amount?'可吸 '+o.amount+' 魔力':'可领 1 币')).join('、') : '';
      const sailing=reach.get(cell)>0 && (cmd.type==='build' || cmd.type==='transform' || cmd.type==='landscape-place') ? '航运跨 '+reach.get(cell)+' 格河流；' : '';
      result.push({cmd,label,cell,detail:sailing+jumpText(id,leap)+(flightCoins?'飞行学院 +2 钱币；':'')+(path?path+'；':'')+(leap.vp?'总计支付 ':'')+bill+(priests?'、'+priests+' 祭司':'')+(powerCost?'、'+powerCost+' 魔力'+(pPay.burn?'（牺牲 '+pPay.burn+' 枚）':''):'')+(spades?'（'+spades+(id==='prospectors'?' 金铲':' 铲')+'）':'')+bonus+
        (faction.power?'；可充 '+faction.power+' 魔力':'')+gift+'。',
        bill:{coins,workers,spades,vp,neighbors,near,...(flightCoins?{flightCoins}:{}),...(leap.vp?{rangeVP:leap.vp}:{}),...(priests||leap.vp?{priests}:{}),...(powerCost?{powerCost,burn:pPay.burn}:{}),...(faction.power?{power:faction.power}:{})}});
    }
    const chSup=id==='changelings'?player.changelingSupply:null;
    const chBuildChoices=id==='changelings'?fanFi.changelingDwellingChoices(player,n.stronghold===1):null;
    for (const h of s.board) {
      const around = adj.get(h.id), near = around.some(x => x.owner && x.owner!==id);
      const hCoins=fanBase.structureCoins(id,'dwelling',near)??costs.houseCoins;
      if (h.terrain==='river' && !h.owner && around.some(x => x.owner===id && x.building)) {
        if (id==='mermaids' && landscapeRules.canPlace(s,'mermaids',n)) {
          add({type:'landscape-place',id:h.id},'放置珊瑚礁 · 1 铲',h.id,0,spadeCost(s,'mermaids',1).workers,1,0,true,near,'河格铺设珊瑚礁');
        }
        if (id==='riverwalkers' && landscapeRules.canPlace(s,'riverwalkers',n)) {
          add({type:'landscape-place',id:h.id},'放置水上宫殿 · 1 祭司',h.id,0,0,0,0,true,near,'河格铺设水上宫殿');
        }
        if (id==='selkies' && n.dwelling<8 && !h.soloCube && fanFi.selkiesRiverValid(s,h.id,geometry)) {
          add({type:'selkies-river',id:h.id},'河道建宅（+2 分）',h.id,2,2,0,2+buildPoints(s,'selkies','dwelling'),true,near,'河格直接邻接一对不相邻本族建筑');
        }
      }
      if (h.owner===id && h.building==='dwelling' && h.terrain!=='river' &&
          (id!=='kingdom-of-ember' || fanFi.emberStackAt(s,h.id)===1) &&
          (id!=='changelings' || h.pieceSlot===fanFi.changelingNextSlot(chSup,'upgrade')) && n['trading-post']<4) {
        const coins=fanBase.structureCoins(id,'trading-post',near)??(costs.tradeCoins*(near?1:2));
        add({type:'upgrade',id:h.id},'升级贸易站'+(near?' · 邻居价':''),h.id,coins,costs.tradeWorkers,0,buildPoints(s,id,'trading-post'),true,near);
        if(id==='changelings' && n.stronghold===1 && chSup.slot9===null && chSup.dwellings.includes(null)){
          add({type:'upgrade',id:h.id,toSlot9:true},'升级贸易站（住宅归第 9 格）'+(near?' · 邻居价':''),h.id,coins,costs.tradeWorkers,0,buildPoints(s,id,'trading-post'),true,near);
        }
      }
      if(yards?.has(h.id)){
        const c=fleet.yardCost(s,id);add({type:'shipyard',id:h.id},rangeSeats.includes(id)?'升级市场':'升级船厂',h.id,c.coins,c.workers,0,buildPoints(s,id,'shipyard'),true,near);
      }
      if (Array.isArray(player.favors) && h.owner===id && h.building==='trading-post' &&
          (id!=='changelings' || h.pieceSlot===fanFi.changelingNextSlot(chSup,'temple')) && n.temple<3) {
        const tCoins=fanBase.structureCoins(id,'temple',near)??costs.templeCoins;
        add({type:'temple',id:h.id},'升级神庙'+(near&&id==='children-of-the-wyrm'?' · 邻居价':''),h.id,tCoins,costs.templeWorkers,0,buildPoints(s,id,'temple'),true,near);
      }
      if (s.sanctuariesEnabled===true && h.owner===id && h.building==='temple' &&
          (id!=='changelings' || h.pieceSlot===fanFi.changelingNextSlot(chSup,'sanctuary')) && n.sanctuary===0) {
        const sCoins=fanBase.structureCoins(id,'sanctuary',near)??costs.sanctuaryCoins;
        add({type:'sanctuary',id:h.id},'升级圣所'+(near&&id==='children-of-the-wyrm'?' · 邻居价':''),h.id,sCoins,costs.sanctuaryWorkers,0,buildPoints(s,id,'sanctuary'),true,near);
      }
      if(s.strongholdsEnabled===true && (!expandedForts.includes(id)||s.fullStrongholds===true) && h.owner===id && h.building==='trading-post' &&
         (id!=='changelings' || h.pieceSlot===fanFi.changelingNextSlot(chSup,'stronghold')) && n.stronghold===0) {
        const ship=id==='mermaids'?shipVP(id,player.shipping+1)||0:0;
        const shCoins=fanBase.structureCoins(id,'stronghold',near)??strongholds[id].coins;
        add({type:'stronghold',id:h.id},'升级要塞'+(near&&id==='children-of-the-wyrm'?' · 邻居价':''),h.id,shCoins,strongholds[id].workers,0,buildPoints(s,id,'stronghold')+(id==='cultists'||id==='wisps'?7:ship),true,near,
          ship?'免费航运至 '+(player.shipping+1)+' 级，航运得 '+ship+' 分':'');
      }
      if(s.strongholdsEnabled===true && id==='witches' && n.stronghold===1 && player.flightUsed===false &&
        n.dwelling<8 && h.terrain==='forest' && !h.owner) {
        add({type:'witch-flight',id:h.id},'飞行建宅',h.id,0,0,0,buildPoints(s,id,'dwelling'),true,near);
      }
      if(special && id==='lakes' && h.owner===id && h.building==='dwelling' && n['trading-post']<4)
        add({type:'swarm-trade',id:h.id},'免费升级贸易站',h.id,0,0,0,buildPoints(s,id,'trading-post'),true,near);
      if(contact && !h.owner && wheel.includes(h.terrain) && h.terrain!==home && (contact.get(h.id).some(x=>x.owner===id)||vessels.has(h.id))){
        add({type:'sandstorm',id:h.id,build:false},'沙暴改造',h.id,0,0,0,0,false,near);
        if(n.dwelling<8)add({type:'sandstorm',id:h.id,build:true},'沙暴并建住宅',h.id,hCoins,costs.houseWorkers,0,buildPoints(s,id,'dwelling'),true,near);
        if(canPlaceLand)add({type:'sandstorm',id:h.id,build:false,landscape:true},'沙暴放置'+landTitle,h.id,0,0,0,0,true,near);
      }
      if (h.owner || (!reach.has(h.id) && !jump?.remote.has(h.id))) continue;
      if (id==='acolytes' && landscapeRules.canPlace(s,'acolytes',n) && wheel.includes(h.terrain)) {
        for (const el of favorRules.elements) if (player.cult[el]>=3) {
          const plan={element:el,cost:3};
          const old=result.length;
          add({type:'landscape-place',id:h.id,element:el},'放置献祭坛 · '+cultNames[el]+'教 −3',h.id,0,0,0,0,true,near,paymentText(plan));
          for(let i=old;i<result.length;i++)result[i].payment=plan;
        }
      }
      const house = id==='changelings'?chBuildChoices.length>0:n.dwelling<8, score=buildPoints(s,id,'dwelling');
      if(id==='geologists'){
        if(house && fanFi.geologistsBuildable(player).includes(h.terrain)){
          add({type:'build',id:h.id},'地质建宅（盖辉石）',h.id,hCoins,costs.houseWorkers,0,score,true,near);
        }
        continue;
      }
      if(id==='changelings'){
        for(const ch of chBuildChoices)if(h.terrain===ch.terrain){
          add({type:'build',id:h.id,...(ch.slot9?{slot9:true}:{})},'建造 '+ch.letter+' 色住宅'+(ch.slot9?'（第 9 格）':''),h.id,hCoins,costs.houseWorkers,0,score,true,near);
        }
        if(!wheel.includes(h.terrain))continue;
        for(const {terrain,spades,alternate,path} of routesFor(s,id,h.terrain,h.id)){
          const cmd={type:'transform',id:h.id,terrain,...(alternate?{steps:spades}:{})},spBill=spadeCost(s,id,spades);
          add({...cmd,build:false},'改为'+lands[terrain]+' · '+spades+' 铲',h.id,spBill.coins,spBill.workers,spades,0,false,near,path);
        }
        for(const ch of chBuildChoices)if(h.terrain!==ch.terrain){
          for(const {terrain,spades,alternate,path} of (paidRoutes[ch.terrain]?.[h.terrain]||[]).filter(r=>r.terrain===ch.terrain)){
            const cmd={type:'transform',id:h.id,terrain,...(alternate?{steps:spades}:{}),build:true,...(ch.slot9?{slot9:true}:{})},spBill=spadeCost(s,id,spades);
            add(cmd,'改造并建 '+ch.letter+' 色住宅'+(ch.slot9?'（第 9 格）':'')+' · '+spades+' 铲',h.id,hCoins+spBill.coins,spBill.workers+costs.houseWorkers,spades,score,true,near,path);
          }
        }
        continue;
      }
      if (h.terrain===home || (id==='riverwalkers'&&player.unlocked.includes(h.terrain))) {
        if (house) add({type:'build',id:h.id},'建造住宅'+(near&&id==='children-of-the-wyrm'?' · 邻居价':''),h.id,hCoins,costs.houseWorkers,0,score,true,near);
        if(!isDraw(s.scenario) || id==='giants')continue;
      }
      if(!wheel.includes(h.terrain)||id==='riverwalkers')continue;
      if(volcanic(id)){
        for(const plan of fi.volcanoOptions(s,id,h.terrain,printedTerrains)){
          for(const build of house?[false,true]:[false]){
            const cmd={type:'fi-volcano',id:h.id,terrain:'volcano',build,...paymentFields(plan)};
            const old=result.length;add(cmd,'改为火山'+(build?'并建住宅':''),h.id,build?hCoins:0,build?costs.houseWorkers:0,0,build?score:0,build,near,paymentText(plan));
            for(let i=old;i<result.length;i++)result[i].payment=plan;
          }
          if(canPlaceLand){
            const cmd={type:'fi-volcano',id:h.id,terrain:'volcano',build:false,landscape:true,...paymentFields(plan)};
            const old=result.length;add(cmd,'放置'+landTitle,h.id,0,0,0,0,true,near,paymentText(plan));
            for(let i=old;i<result.length;i++)result[i].payment=plan;
          }
        }
        continue;
      }
      if(isDraw(s.scenario)){
        const routes=routesFor(s,id,h.terrain,h.id);
        for(const {terrain,spades,alternate,path} of routes){
          const cmd={type:'transform',id:h.id,terrain,...(alternate?{steps:spades}:{})},spBill=spadeCost(s,id,spades);
          add({...cmd,build:false},'改为'+lands[terrain]+' · '+spades+(id==='prospectors'?' 金铲':' 铲'),h.id,spBill.coins,spBill.workers,spades,0,false,near,path);
          if(terrain===home && house){
            const archDisc=id==='architects'?fanBase.architectsBridgeDiscount(s,h.id):0;
            const effSpades=Math.max(0,spades-archDisc);
            const buildSpBill=spadeCost(s,id,effSpades);
            add({...cmd,build:true},'改造并建住宅 · '+effSpades+(id==='prospectors'?' 金铲':' 铲')+(archDisc?'（桥减 '+Math.min(spades,archDisc)+' 铲）':''),h.id,hCoins+buildSpBill.coins,
              buildSpBill.workers+costs.houseWorkers,effSpades,score,true,near,path);
          }
          if(terrain===home && canPlaceLand && h.terrain!==home)add({...cmd,build:false,landscape:true},'放置'+landTitle+' · '+spades+' 铲',h.id,spBill.coins,spBill.workers,spades,0,true,near,path);
        }
        continue;
      }
      // Preserve the historic exercise's shortest-route commands for older saves.
      const distance=steps(h.terrain,home);
      for (const terrain of wheel) {
        const spades=steps(h.terrain,terrain);
        if (!spades || spades+steps(terrain,home)!==distance) continue;
        const workers=paidSpades(player,spades);
        add({type:'transform',id:h.id,terrain,build:false},'改为'+lands[terrain],h.id,0,workers,spades,0,false,near);
        if (terrain===home && house) add({type:'transform',id:h.id,terrain,build:true},
          '改造并建住宅',h.id,hCoins,workers+costs.houseWorkers,spades,score,true,near);
      }
    }
    if(id==='shapeshifters'&&n.stronghold)for(const plan of fi.shiftOptions(s,printedTerrains)){
      result.push({cmd:{type:'fi-shift',terrain:plan.terrain,...paymentFields(plan)},payment:plan,label:'变色：'+lands[plan.terrain],detail:paymentText(plan)+'，家园改为'+lands[plan.terrain]+'。'});
    }
    if(special && id==='architects')result.push(...fanBase.architectsMoveOptions(s,geometry,townRules.buildingPower));
    if(id==='chash-dallah' && (player.chashTrack||0)<4 && player.workers>=2 && player.coins>=2){
      const nextLvl=(player.chashTrack||0)+1,vp=fanBase.chashAdvanceVp(nextLvl)+roundPoints(s,'chash-track',1,id);
      const nextInc=fanBase.chashIncome(nextLvl);
      result.push({cmd:{type:'chash-track'},label:'推进收入轨至第 '+nextLvl+' 格（+'+vp+' 分）',detail:'支付 2 工人、2 钱币，收入轨升至第 '+nextLvl+' 格（累计每轮 +'+nextInc.coins+' 钱币、+'+nextInc.workers+' 工人），得 '+vp+' 分。',vp});
    }
    if(special && id==='children-of-the-wyrm'){
      for(const rId of fanBase.wyrmRiverTargets(s,geometry))for(const bowl of [0,1,2])if(player.bowls[bowl]>0){
        result.push({cmd:{type:'wyrm-river',id:rId,bowl},cell:rId,label:rId+' 放水上魔力（第'+['一','二','三'][bowl]+'碗）',detail:'要塞特殊行动：从第'+['一','二','三'][bowl]+'碗取 1 枚筹码放入河格 '+rId+'，随后可再放第 2 枚。'});
      }
    }
    if(special && id==='conspirators' && player.favors?.length){
      const availFavors=favorRules.available(s,'conspirators');
      for(const give of player.favors)for(const take of availFavors){
        const gTile=favorRules.catalog[give],tTile=favorRules.catalog[take];
        result.push({cmd:{type:'conspirators-swap',give,take},label:'换恩惠：退'+gTile.name+' → 领'+tTile.name,detail:'要塞特殊行动：退回'+gTile.name+'（'+cultNames[gTile.element]+'教退 '+gTile.steps+' 格），改领'+tTile.name+'并得 2 钱币。'});
      }
    }
    if(id==='djinn' && (player.lamps||0)>0){
      const els=favorRules.elements;
      for(let i=0;i<els.length;i++)for(let j=i+1;j<els.length;j++){
        const a=els[i],b=els[j],va=player.cult[a],vb=player.cult[b];
        if((va===10 && s.order.some(o=>o!=='djinn' && s.players[o].cult[b]===10)) ||
           (vb===10 && s.order.some(o=>o!=='djinn' && s.players[o].cult[a]===10)))continue;
        result.push({cmd:{type:'djinn-swap',a,b},label:'神灯对调：'+cultNames[a]+'教('+va+') ↔ '+cultNames[b]+'教('+vb+')',detail:'消耗 1 盏神灯（剩余 '+((player.lamps||0)-1)+'），将'+cultNames[a]+'教与'+cultNames[b]+'教当前格数互换。'});
      }
    }
    if(special && id==='enlightened'){
      result.push({cmd:{type:'enlightened-power'},label:'要塞充能 · 充 4 魔力',detail:'要塞特殊行动：立即充 '+Math.min(4,capacity(player))+' 点魔力。'});
    }
    if(id==='goblins' && (player.treasures||0)>0){
      result.push({cmd:{type:'goblin-treasure',kind:'dwellings'},label:'弃宝藏：住宅充能（+'+n.dwelling+' 魔力）',detail:'消耗 1 枚宝藏，按在场住宅数充 '+Math.min(n.dwelling,capacity(player))+' 魔力。'});
      result.push({cmd:{type:'goblin-treasure',kind:'trading-posts'},label:'弃宝藏：贸易站生财（+'+(2*n['trading-post'])+' 钱币）',detail:'消耗 1 枚宝藏，按在场贸易站数获得 '+(2*n['trading-post'])+' 钱币。'});
      result.push({cmd:{type:'goblin-treasure',kind:'temples'},label:'弃宝藏：神庙征募（+'+n.temple+' 工人）',detail:'消耗 1 枚宝藏，按在场神庙数获得 '+n.temple+' 工人。'});
      if(n.stronghold || n.sanctuary){
        if(n.stronghold && n.sanctuary){
          for(const shCult of favorRules.elements)for(const sancCult of favorRules.elements){
            result.push({cmd:{type:'goblin-treasure',kind:'big',shCult,sancCult},label:'弃宝藏：要塞'+cultNames[shCult]+'+1／圣所'+cultNames[sancCult]+'+2',detail:'消耗 1 枚宝藏，大型建筑奖励：'+cultNames[shCult]+'教 +1、'+cultNames[sancCult]+'教 +2。'});
          }
        }else if(n.stronghold){
          for(const shCult of favorRules.elements)result.push({cmd:{type:'goblin-treasure',kind:'big',shCult},label:'弃宝藏：要塞'+cultNames[shCult]+'教 +1',detail:'消耗 1 枚宝藏，要塞奖励：'+cultNames[shCult]+'教前进 1 格。'});
        }else{
          for(const sancCult of favorRules.elements)result.push({cmd:{type:'goblin-treasure',kind:'big',sancCult},label:'弃宝藏：圣所'+cultNames[sancCult]+'教 +2',detail:'消耗 1 枚宝藏，圣所奖励：'+cultNames[sancCult]+'教前进 2 格。'});
        }
      }
    }
    if(special && id==='prospectors'){
      const oppPosts=s.board.filter(h=>h.owner && h.owner!=='prospectors' && h.building==='trading-post').length;
      result.push({cmd:{type:'prospectors-coins'},label:'要塞征税 · 得 '+oppPosts+' 钱币',detail:'要塞特殊行动：按其他玩家在场贸易站总数获得 '+oppPosts+' 钱币。',gainCoins:oppPosts});
    }
    if(special && id==='time-travelers'){
      const maxMove=Math.min(4,player.bowls[0]);
      if(maxMove===0)result.push({cmd:{type:'time-travelers-power',count:0},label:'时空跃迁 · 移 0 魔力',detail:'要塞特殊行动：第一碗当前无筹码可移。'});
      else for(let count=maxMove;count>=1;count--)result.push({cmd:{type:'time-travelers-power',count},label:'时空跃迁 · 移 '+count+' 魔力至三碗',detail:'要塞特殊行动：将第一碗 '+count+' 枚筹码直接移入第三碗。'});
    }
    if(special && id==='geologists'){
      result.push(...fanFi.geologistsRockOptions(player,'geologists-rock'));
    }
    if(id==='kingdom-of-ember'){
      result.push(...fanFi.emberStartOptions(s,fi.homeTerrains(s,'kingdom-of-ember',printedTerrains),geometry));
    }
    if (player.favors?.includes('favor-water-2') && !player.favorActionUsed) for (const [element,name] of Object.entries(cultNames)) {
      if (player.cult[element]<cap(s,id,element)) result.push({cmd:{type:'favor-action',id:element},label:name+'教 +1',
        detail:'使用水之恩惠：本轮一次，推进 1 格'+name+'教。'});
    }
    if(holdsBonus(s,id,'bonus-cult') && !isBonusCardUsed(s,id,'bonus-cult'))for(const [element,name] of Object.entries(cultNames)){
      if(player.cult[element]<cap(s,id,element))result.push({cmd:{type:'bonus-cult',element},label:name+'教 +1',detail:'使用朝礼令卷：推进 1 格'+name+'教。'});
    }
    const passVP=favorRules.passPoints(player,n['trading-post']);
    const djinnVP=djinnPassVp(s,id),fwVP=id==='firewalkers'&&n.stronghold?fanFi.firewalkersPassVp(s,geometry):0;
    if(includeDouble && special && id==='wasteland' && !s.doubleRemaining && (result.length || otherMajor(s)))
      result.push({cmd:{type:'double-turn'},label:'双行动',detail:'连续执行两项主要行动；第二项可以让过。'});
    const snowTracks=id==='snow-shamans'?[...(player.shipping<3?['shipping']:[]),...(player.digRate>1?['dig']:[])]:[];
    if(!snowTracks.length)snowTracks.push(null);
    if(s.doubleRemaining!==2)for(const track of snowTracks){
      const sForScroll=track==='shipping'?{...s,players:{...s.players,[id]:{...player,shipping:player.shipping+1}}}:s;
      const scrollVP=scrollPass(sForScroll,id);
      const trackTag=track?'（免费升'+(track==='shipping'?'航运':'铲率')+'）':'';
      const passDetail=(futureRounds(s)>0?
        '本轮不再主动行动；首位让过者将先手，所有席位让过后结算下轮收入。':
        sixRounds(s)?'本轮不再主动行动；全员让过后结算宗教、区域和剩余资源分。':'本轮不再主动行动；所有席位让过后结束练习。')+
        (track?'雪萨满免费提升 1 级'+(track==='shipping'?'航运':'铲率')+'（不获推进分）。':'')+
        (passVP?'让过时因贸易站得 '+passVP+' 分。':'')+(bridgePassPoints(s,id)?'要塞桥梁得 '+bridgePassPoints(s,id)+' 分。':'')+
        (djinnVP?'要塞常驻祭司得 '+djinnVP+' 分。':'')+(fwVP?'要塞建筑群落得 '+fwVP+' 分。':'')+(scrollVP?'归还奖励卡得 '+scrollVP+' 分。':'');
      if(s.bonus && futureRounds(s)>0){
        const avail=bonusRules.available(s.bonus);
        if(id==='archivists' && n.stronghold===1 && avail.length>=2){
          for(let i=0;i<avail.length;i++)for(let j=i+1;j<avail.length;j++){
            const b1=avail[i],b2=avail[j],cash=(s.bonus.coins[b1]||0)+(s.bonus.coins[b2]||0);
            result.push({cmd:{type:'pass',bonus:b1,bonus2:b2},label:'让过并领'+scrollName(b1)+'＋'+scrollName(b2),
              detail:passDetail+'领取'+scrollName(b1)+'与'+scrollName(b2)+(cash?'及 '+cash+' 钱币（另充 '+(2*cash)+' 魔力）':'')+'。'});
          }
        }else for(const bonus of avail){
          const cash=s.bonus.coins[bonus];
          result.push({cmd:{type:'pass',bonus,...(track?{track}:{})},label:'让过'+trackTag+'并领'+scrollName(bonus),detail:passDetail+'领取'+scrollName(bonus)+(cash?'及 '+cash+' 钱币'+(id==='archivists'?'（另充 '+(2*cash)+' 魔力）':''):'')+'。'});
        }
      }else result.push({cmd:{type:'pass',...(track?{track}:{})},label:'让过本轮'+trackTag,detail:passDetail});
    }
    return result;
  }
  function otherMajor(s){
    return economicMoves(s,false).some(o=>o.kind==='power' && o.legal) ||
      spatial(s).some(o=>o.legal && (o.kind!=='bonus' || plans(s,o.id).length)) || cultOptions(s).length>0;
  }

  // Monetary payment and marker use belong to the main action; placement and trades
  // are separate, replayable decisions, including when a different seat must reply.
  const boatCount=(s,id)=>s.fleet.ships[id].filter(x=>x!==null).length;
  const markerCount=(s,id)=>s.fleet.markers[id].length;
  function scrollPass(s,id){
    if(!s.bonus)return 0;
    const travel=s.fleet && rangeSeats.includes(id)?s.fleet.ranges[id]:s.players[id].shipping;
    return bonusRules.passPoints(s.bonus,id,s.board,travel)+(s.fleet?seaCards.passVP(s,id,boatCount(s,id),markerCount(s,id)):0);
  }
  function freeShipping(s,id,score){
    const p=s.players[id],per=score?roundPoints(s,'advance',1,id):0;
    if(rangeSeats.includes(id)){
      const changed=fleet.advanceRange(s.fleet,id);
      if(changed.ranges[id]===s.fleet.ranges[id])return;
      s.fleet=changed;s.players[id]={...p,vp:p.vp+per};
    }else{
      const vp=shipVP(id,p.shipping+1);if(!vp)return;
      s.players[id]={...p,shipping:p.shipping+1,vp:p.vp+vp+per};
    }
    s.log.push(factions[id].name+'免费推进航运／范围轨。');
  }
  function queueSea(s,id,kind,count=1,more={}){
    if(count>0)s.seaJobs=[...(s.seaJobs||[]),...Array.from({length:count},()=>({id,kind,...more}))];
  }
  function seaDwelling(s,id,cell,ship){
    if(ship!==undefined){
      s=fleet.consume(s,id,ship);
      s.log.push(factions[id].name+'退回船或商人，代付住宅费用。');
    }
    return fleet.townTrade(fleet.autoDock(s,id),id,cell);
  }
  function applyYard(s,id){
    const gain=fleet.yardReward(s,id);
    if(gain.ship)queueSea(s,id,'yard');
    if(gain.tokens){const p=s.players[id];s.players[id]={...p,bowls:[p.bowls[0]+gain.tokens,...p.bowls.slice(1)]};}
    if(gain.shipping||gain.range)freeShipping(s,id,true);
    if(gain.cult)queueSea(s,id,'cult',1,{steps:gain.cult});
    if(gain.shift)queueSea(s,id,'shift');
    if(gain.favor)s.pendingFavor={cell:null,remaining:gain.favor};
  }
  const seaActionCache=new WeakMap();
  function seaMain(s){
    if(seaActionCache.has(s))return seaActionCache.get(s);
    const id=s.active,p=s.players[id],rows=[],n=boatCount(s,id),yard=counts(s,id).shipyard,sites=fleet.launchSites(s,id);
    const chashFort=id==='chash-dallah' && fortBuilt(s,'chash-dallah');
    const row=(type,source,label,detail,burn=0,coinPay=0)=>{
      if(type==='sea-begin'){
        if(!n)return;
        const cost=source==='power'?fi.powerPrice(id,4)-coinPay:0;
        const t=cost?{...s,players:{...s.players,[id]:{...p,coins:p.coins-coinPay,bowls:fanBase.powerPayment(id,p.bowls,cost).bowls}}}:
          coinPay?{...s,players:{...s.players,[id]:{...p,coins:p.coins-coinPay}}}:s;
        const m={...t,fleet:fleet.moveStart(t,id,source)};
        const sail=fleet.moveOptions(m,id,seaMap.canals(s.fireIce.map));if(!sail.some(o=>o.cmd.type==='sea-sail'))return;
        rows.push({cmd:{type,source,...(burn?{burn}:{}),...(coinPay?{coinPay}:{})},label,detail,seaScore:Math.max(...sail.map(o=>seaPosition(m,o)))-(source==='power'?2:0)});return;
      }
      rows.push({cmd:{type,source,...(burn?{burn}:{}),...(coinPay?{coinPay}:{})},label,detail});
    };
    if(n && !s.fleet.usedMove[id])row('sea-begin','board','移动船队','本轮一次，逐艘移动或保留原位。');
    if(yard && !s.fleet.usedBuild[id] && n<3 && sites.length){
      const c=fleet.shipCost(s,id);
      if(p.coins>=c.coins && p.workers>=c.workers)row('sea-obtain','yard','建造船或商人','支付 '+c.workers+' 工人、'+c.coins+' 钱币。');
    }
    for(const {action:bonus} of seaCards.bonusActions(s,id)){
      if((bonus==='obtain' && sites.length && n<3)||(bonus==='move'&&n))
        row(bonus==='move'?'sea-begin':'sea-obtain','bonus',bonus==='move'?'令卷移船':'令卷获船','使用本轮奖励卷行动。');
    }
    for(const [type,price,label] of [['sea-begin',4,'公共移船'],['sea-obtain',4,'公共获船'],['sea-favor',5,'公共恩惠']]){
      if(s.usedPower[type] && !(yard && repeatPower(s,id)))continue;
      if(type==='sea-favor' && p.priests<1)continue;
      const cost=fi.powerPrice(id,price),stdPay=fanBase.powerPayment(id,p.bowls,cost);
      if(stdPay.legal)row(type,'power',label,'支付 '+cost+' 魔力'+(type==='sea-favor'?'及 1 祭司':'')+(stdPay.burn?'，其中燃烧 '+stdPay.burn+' 枚筹码':'')+'。',stdPay.burn,0);
      if(chashFort){
        for(let cPay=1;cPay<=Math.min(cost,p.coins);cPay++){
          const subPay=fanBase.powerPayment(id,p.bowls,cost-cPay);
          if(subPay.legal)row(type,'power',label+'（代付 '+cPay+' 币）','沙达拉代付 '+cPay+' 钱币'+(cost-cPay?'，另付 '+(cost-cPay)+' 魔力':'')+(type==='sea-favor'?'及 1 祭司':'')+'。',subPay.burn,cPay);
        }
      }
    }
    seaActionCache.set(s,rows);return rows;
  }
  function seaAdvance(s){
    // Finish each owner's pending choices before giving the original turn back.
    const trade=s.fleet.trades?.[0];
    if(!trade && s.seaDigBank?.length){
      const bank=s.seaDigBank;delete s.seaDigBank;
      for(const id of [...new Set(bank.map(b=>b.id))]){
        const batch=bank.filter(b=>b.id===id),positions=buildReach(s,id,s.players[id].shipping+Number(holdsBonus(s,id,'bonus-passage')));
        for(const [h] of jumps(s,id)?.remote||[])positions.set(h,0);
        queueSea(s,id,'dig',1,{steps:batch.reduce((a,b)=>a+b.count,0),restricted:batch.reduce((a,b)=>a+(b.avoid?b.count:0),0),allowed:[...positions.keys()]});
      }
    }
    while(s.seaJobs?.length){const {id,kind}=s.seaJobs[0];
      if(!['launch','yard'].includes(kind)||(boatCount(s,id)<3&&fleet.launchSites(s,id,kind==='yard').length))break;
      s.log.push(factions[id].name+'没有可放置的新船或商人。');s.seaJobs=s.seaJobs.slice(1);if(!s.seaJobs.length)delete s.seaJobs;
    }
    const job=s.seaJobs?.[0];
    if(job||trade){
      if(!s.seaReturn)s.seaReturn={active:s.active,phase:'advance'};
      s.active=(job||trade).id;s.phase=job?'sea-choice':'sea-trade';return s;
    }
    if(s.seaReturn){
      const resume=s.seaReturn;delete s.seaReturn;s.active=resume.active;
      if(resume.phase==='sea-payout'){if(s.fiPriests?.length)s.fiIncomeDue=true;else startNextRound(s);return s;}
      if(resume.phase!=='advance'){s.phase=resume.phase;return s;}
    }
    return null;
  }
  function seaIncomeWindow(s){
    if(s.fleet && s.seaJobs?.length && !s.seaReturn && (s.phase==='action'||s.setup)){
      s.seaReturn={phase:s.phase,active:s.active};return seaAdvance(s)||s;
    }
    return s;
  }
  function seaChoices(s){
    const j=s.seaJobs[0],id=j.id,p=s.players[id],rows=[];
    const add=(type,label,props={},cell)=>rows.push({cmd:{type,...props},label,detail:label,...(cell?{cell}:{})});
    if(j.kind==='launch'||j.kind==='yard'){
      if(boatCount(s,id)<3)for(const cell of fleet.launchSites(s,id,j.kind==='yard'))add('sea-launch',cell+' 放置'+(rangeSeats.includes(id)?'商人':'船'),{cell},cell);
    }else if(j.kind==='shift'){
      const taken=fi.homeTerrains(s,id,printedTerrains);
      for(const terrain of wheel)if(terrain!==p.currentTerrain && !taken.has(terrain))add('sea-shift','家园改为'+lands[terrain],{terrain});
    }else if(j.kind==='cult'||j.kind==='fire'){
      if(j.kind==='fire')add('sea-advance','航运推进并获 1 工人');
      for(const element of favorRules.elements){
        if(j.kind==='fire'){
          add('sea-order','收 4 币，'+cultNames[element]+'教推进 1 格',{element,slot:'return'});
          if(priestSupply(s,id)>0)for(const [slot,v] of s.cultOrders[element].entries())if(v===null)
            add('sea-order','收 4 币，祭司入'+cultNames[element]+'教第 '+(slot+1)+' 席',{element,slot});
        }else add('sea-cult',cultNames[element]+'教推进 '+j.steps+' 格',{element});
      }
    }else if(j.kind==='dig')rows.push(...seaDigs(s,j));
    if(j.kind!=='fire')add('sea-skip',rows.length?'放弃本次奖励':'结束本次结算');
    return rows;
  }
  function seaDigs(s,j){
    const id=j.id,p=s.players[id],home=homeOf(s,id),out=[],cost=buildingEconomy[id],ships=fleet.shipReach(s,id);
    if(id==='riverwalkers'||id==='geologists')return out;
    const chChoices=id==='changelings'?fanFi.changelingDwellingChoices(p,fortBuilt(s,'changelings')):[{terrain:home,slot9:false}];
    const reach=buildReach(s,id,p.shipping+Number(holdsBonus(s,id,'bonus-passage'))),jump=jumps(s,id),adjGraph=adjFor(s,id);
    const canPlaceLand=landscapeRules.canPlaceByTransform(s,id,counts(s,id)),landTitle=landscapeRules.catalog[id]?.name;
    for(const h of s.board){
      const leap=jump?.remote.has(h.id)?rangeRules.payment(s,id,jump.sh):noJump;
      if(h.owner||!j.allowed.includes(h.id)||(!reach.has(h.id)&&!leap.vp)||j.used?.includes(h.id)||(!wheel.includes(h.terrain)&&h.terrain!==home&&!chChoices.some(c=>c.terrain===h.terrain)))continue;
      const free=j.steps-(h.terrain==='wasteland'?j.restricted:0);if(!free)continue;
      const near=adjGraph.get(h.id).some(x=>x.owner&&x.owner!==id),hCoins=fanBase.structureCoins(id,'dwelling',near)??cost.houseCoins;
      const buildTargets=id==='changelings'?chChoices:(counts(s,id).dwelling<8?[{terrain:home,slot9:false}]:[]);
      const routeList=id==='changelings'?[
        ...routesFor(s,id,h.terrain,h.id).map(r=>({...r,forSlot9:false})),
        ...buildTargets.flatMap(ch=>h.terrain===ch.terrain?[{spades:0,terrain:ch.terrain,forBuildOnly:true,forSlot9:ch.slot9}]:
          (paidRoutes[ch.terrain]?.[h.terrain]||[]).filter(r=>!r.alternate&&r.terrain===ch.terrain).map(r=>({...r,forBuildOnly:true,forSlot9:ch.slot9})))
      ]:[...routesFor(s,id,h.terrain,h.id),...(h.terrain===home?[{spades:0,terrain:home}]:[])];
      for(const r of routeList){
        const isBuildTerrain=id==='changelings'?!!r.forBuildOnly:r.terrain===home;
        if(r.alternate || (r.spades>0 && r.terrain===h.terrain) || (r.spades>free && (!isBuildTerrain || j.built)) || (leap.vp && j.leapt))continue;
        const opts=[...(r.forBuildOnly?[]:[false]),...(isBuildTerrain && !j.built && (id==='changelings'||counts(s,id).dwelling<8)?[true,...(ships.get(h.id)||[])]:[]),...(r.terrain===home && !r.forBuildOnly && r.spades>0 && !j.built && canPlaceLand?['landscape']:[])];
        for(const option of opts){
          const landscape=option==='landscape',build=!landscape && option!==false,ship=typeof option==='number'?option:undefined;
          const archDisc=build && id==='architects'?fanBase.architectsBridgeDiscount(s,h.id):0;
          const effSpades=Math.max(0,r.spades-archDisc);
          if(!r.spades&&!build)continue;
          const paid=Math.max(0,effSpades-free),bill=spadeCost(s,id,paid);
          const pPay=bill.power?fanBase.powerPayment(id,p.bowls,bill.power):{legal:true};
          if(!pPay.legal)continue;
          const coins=bill.coins+(build && ship===undefined?hCoins:0), workers=bill.workers+leap.workers+(build&&ship===undefined?cost.houseWorkers:0),priests=bill.priests+leap.priests;
          if(p.coins<coins||p.workers<workers||p.priests<priests)continue;
          const cmd={type:'sea-dig',cell:h.id,terrain:r.terrain,build,...(build&&r.forSlot9?{slot9:true}:{}),...(landscape?{landscape:true}:{}),...(ship!==undefined?{ship}:{})};
          out.push({cmd,cell:h.id,paid,steps:effSpades,coins,workers,priests,powerCost:bill.power||0,leap:leap.vp,label:h.id+(landscape?' 放置'+landTitle:' 改为'+lands[r.terrain]+(build?(ship!==undefined?' · 退船建宅':'并建住宅'+(r.forSlot9?'（第 9 格）':'')):'')),
            detail:'用 '+effSpades+' 铲，支付 '+coins+' 币、'+workers+' 工人、'+priests+' 祭司'+(bill.power?'、'+bill.power+' 魔力':'')+'。'});
        }
      }
    }
    return out;
  }
  function applySea(s,cmd,who){
    const main=s.phase==='action',after=main && cmd?.after===true,plain={...cmd};if(after)delete plain.after;
    const row=(main?seaMain(s):moves(s)).find(o=>matches(plain,o.cmd));
    if(!row)throw Error('海商行动在当前局面不合法。');
    let n={...s,log:[...s.log,factions[who].name+'：'+row.label+'。'],actions:[...s.actions,{...cmd}],players:{...s.players}};
    let p=n.players[who]={...s.players[who]};
    if(after)n.afterRequested=true;
    if(s.phase==='sea-dock'){
      n=fleet.dock(n,who,cmd.id);n.dockQueue=s.dockQueue.slice(1);
      n.active=n.dockQueue[0]||s.setup.queue[0];
      if(!n.dockQueue.length){delete n.dockQueue;n.phase='setup-bonus';}return n;
    }
    if(s.phase==='sea-move'){
      n=fleet.moveApply(n,who,cmd,seaMap.canals(s.fireIce.map));return n.fleet.movement?n:advance(n);
    }
    if(s.phase==='sea-trade'){
      const cell=row.cell||s.fleet.trades.find(t=>t.id===who&&t.ship===cmd.ship)?.cell,h=s.board.find(x=>x.id===cell);
      const result=fleet.tradeApply(n,who,cmd),e=result.effects||{};n=result.state;
      n.players={...n.players,[who]:{...n.players[who],vp:n.players[who].vp+seaCards.tradeVP(s,who,h.building)}};
      if(e.cult)n.players[who]=advanceCultFor(n,who,n.players[who],e.cult.element,e.cult.steps);
      if(e.priests){if(who==='riverwalkers')queuePriests(n,e.priests,'action');else n.players[who].priests+=Math.min(e.priests,priestSupply(n,who));}
      if(e.spades){
        if(who==='prospectors')n.players[who].priests+=Math.min(e.spades,priestSupply(n,who));
        else if(who==='dragonlords')n.players[who]={...n.players[who],bowls:[n.players[who].bowls[0]+e.spades,...n.players[who].bowls.slice(1)]};
        else if(who==='firewalkers')n.players[who]={...n.players[who],pyro:Math.max(0,(n.players[who].pyro??0)-4*e.spades)};
        else if(who==='kingdom-of-ember'){
          for(let k=0;k<e.spades;k++)if(n.board.some(h=>h.owner==='kingdom-of-ember'&&h.building==='dwelling'))enqueueFan(n,{id:'kingdom-of-ember',kind:'ember-stack',target:'dwelling'});
        }else if(who==='geologists'){
          for(let k=0;k<e.spades;k++)enqueueFan(n,{id:'geologists',kind:'geologists-rock'});
        }else n.seaDigBank=[...(s.seaDigBank||[]),{id:who,count:e.spades,avoid:!!e.avoidTerrain}];
      }
      if(who==='treasurers' && fortBuilt(s,'treasurers') && s.round<6){
        const dc=Math.max(0,n.players[who].coins-s.players[who].coins),dw=Math.max(0,n.players[who].workers-s.players[who].workers),dp=Math.max(0,n.players[who].priests-s.players[who].priests);
        if(dc+dw+dp>0)enqueueFan(n,{id:'treasurers',kind:'treasurers-deposit',coins:dc,workers:dw,priests:dp});
      }
      if(result.offer){n.offer=result.offer;n.queue=[];n.phase='offer';return n;}
      return advance(n);
    }
    if(s.phase==='sea-choice'){
      const j=s.seaJobs[0];n.seaJobs=s.seaJobs.slice(1);if(!n.seaJobs.length)delete n.seaJobs;
      if(cmd.type==='sea-launch')n=fleet.launch(n,who,cmd.cell,j.kind==='yard');
      if(cmd.type==='sea-shift')p.currentTerrain=cmd.terrain;
      if(cmd.type==='sea-advance'){
        p.workers++;freeShipping(n,who,!s.setup);
        if(who==='treasurers' && fortBuilt(s,'treasurers') && !s.setup && s.round<6)enqueueFan(n,{id:'treasurers',kind:'treasurers-deposit',coins:0,workers:1,priests:0});
      }
      if(cmd.type==='sea-order'||cmd.type==='sea-cult'){
        const el=cmd.element,steps=j.kind==='fire'?priestSteps(cmd.slot)+Number(cmd.slot!=='return'&&who==='acolytes'&&fortBuilt(s,who)):j.steps;
        if(j.kind==='fire'){
          p.coins+=4;if(cmd.slot!=='return')n.cultOrders={...s.cultOrders,[el]:s.cultOrders[el].map((x,i)=>i===cmd.slot?who:x)};
          if(who==='treasurers' && fortBuilt(s,'treasurers') && !s.setup && s.round<6)enqueueFan(n,{id:'treasurers',kind:'treasurers-deposit',coins:4,workers:0,priests:0});
        }
        n.players[who]=advanceCultFor(n,who,p,el,steps);
      }
      if(cmd.type==='sea-dig'){
        const flightCoins=row.leap && who==='fakirs' && landscapeRules.has(s,'fakirs')?2:0;
        const campBuild=cmd.build||(cmd.landscape && who==='darklings');
        p.coins=p.coins-row.coins+flightCoins;p.workers-=row.workers;p.priests-=row.priests;
        if(row.powerCost)p.bowls=fanBase.powerPayment(who,p.bowls,row.powerCost).bowls;
        p.vp+=row.leap+(who==='prospectors'?0:roundPoints(s,'spade',row.steps,who))+(campBuild?buildPoints(s,who,'dwelling'):0);
        addSpadeBonus(n,who,row.steps,row.paid);
        const left=j.steps-row.steps,originalTerrain=s.board.find(h=>h.id===cmd.cell).terrain;
        if(row.steps && left>0 && cmd.terrain===homeOf(s,who))n.seaJobs=[{...j,steps:left,used:[...(j.used||[]),cmd.cell],built:j.built||cmd.build||!!cmd.landscape,leapt:j.leapt||!!row.leap,
          restricted:originalTerrain==='wasteland'?j.restricted:Math.max(0,j.restricted-row.steps)},...(n.seaJobs||[])];
        const placedStructure=cmd.landscape?'landscape':cmd.build?'dwelling':null;
        let seaPieceSlot=null;
        if(cmd.build && who==='changelings'){
          const taken=fanFi.changelingTakeDwelling(p.changelingSupply,!!cmd.slot9);
          p.changelingSupply=taken.supply;
          seaPieceSlot=taken.letter;
        }
        n.board=s.board.map(h=>h.id===cmd.cell?{...h,terrain:cmd.terrain,owner:placedStructure?who:null,building:placedStructure,...(seaPieceSlot?{pieceSlot:seaPieceSlot}:{})}:h);
        if(cmd.landscape){
          landscapeRules.onPlaced(n,who,landscapeAPI);
          if(who==='darklings')n=fleet.townTrade(n,who,cmd.cell);
          n=discover(n,who);
          const neighbors=offers(n,who,cmd.cell);if(neighbors.length)return offerAll(n,who,neighbors);
        }else if(cmd.build){
          n=discover(seaDwelling(n,who,cmd.cell,cmd.ship),who);
          const neighbors=offers(s,who,cmd.cell);if(neighbors.length)return offerAll(n,who,neighbors);
        }
      }
      return advance(n);
    }
    if(!main)throw Error('海商主要行动时点无效。');
    if(cmd.source==='power'){
      const cPay=cmd.coinPay||0,cost=fi.powerPrice(who,cmd.type==='sea-favor'?5:4)-cPay;
      if(cPay)p.coins-=cPay;
      p.bowls=fanBase.powerPayment(who,p.bowls,cost).bowls;n.usedPower={...s.usedPower,[cmd.type]:s.usedPower[cmd.type]||who};
    }else if(cmd.source==='bonus'){
      const bCard=cmd.type==='sea-begin'?'ms-b-move':'ms-b-trade';
      n.bonus=s.bonus.extraHeld?markBonusCardUsed(s.bonus,who,bCard):{...s.bonus,used:{...s.bonus.used,[who]:true}};
    }else if(cmd.source==='yard'){
      const cost=fleet.shipCost(s,who);p.coins-=cost.coins;p.workers-=cost.workers;
      n.fleet={...s.fleet,usedBuild:{...s.fleet.usedBuild,[who]:true}};
    }
    if(cmd.type==='sea-begin' && boatCount(s,who)){
      n.fleet=fleet.moveStart(n,who,cmd.source);n.phase='sea-move';return n;
    }
    if(cmd.type==='sea-obtain')queueSea(n,who,'launch');
    if(cmd.type==='sea-favor'){p.priests--;n.pendingFavor={cell:null,remaining:1};}
    return advance(n);
  }
  function seaValue(s,m){
    const cmd=m.cmd,id=s.active,type=cmd.type,n=boatCount(s,id);
    if(type==='shipyard')return 7+Math.min(3,futureRounds(s))*1.7+3*(m.bill?.vp||0);
    if(type==='sea-favor')return favorRules.available(s,id).length?3.5:0;
    if(type==='sea-obtain')return n>=3||!fleet.launchSites(s,id).length?-3:(n?2:7)+(cmd.source==='bonus'?2:0)-(cmd.burn||0);
    if(type==='sea-begin')return m.seaScore??-2;
    return 0;
  }
  function seaPosition(s,o){
    const dest=o.cmd.to||o.cell||o.cmd.cell||o.cmd.id,h=s.board.find(x=>x.id===dest);
    if(!h)return 0;
    const id=s.active,target=h.owner && h.owner!==id && !s.fleet.markers[id].includes(h.id);
    const adjacent=geometry(s.board).get(h.id);
    return (target?9+(h.building==='dwelling'?1:2):0)+adjacent.filter(x=>x.owner && x.owner!==id && !s.fleet.markers[id].includes(x.id)).length*1.7+
      adjacent.filter(x=>!x.owner&&x.terrain===homeOf(s,id)).length*.8-(o.cmd.pay?1:0);
  }
  function seaComputer(s,difficulty){
    const rows=moves(s);
    const id=s.active,p=s.players[id],score=o=>{
      const c=o.cmd;
      if(c.type==='sea-skip'||c.type==='sea-end-move')return -1;
      if(c.type==='sea-dig')return 2+Number(c.build)*(4+buildPoints(s,id,'dwelling'))+(c.terrain===homeOf(s,id)?2:0)-.8*o.workers-.3*o.coins;
      if(c.type==='sea-advance')return 2+(shipVP(id,p.shipping+1)||Number(rangeSeats.includes(id)))*2;
      if(c.type==='sea-order'||c.type==='sea-cult'||c.reward==='cult'){
        const b=s.board.find(h=>h.id===c.cell)?.building;
        const steps=c.type==='sea-order'?priestSteps(c.slot)+Number(c.slot!=='return'&&id==='acolytes'&&fortBuilt(s,id)):c.type==='sea-cult'?s.seaJobs[0].steps:b==='temple'?1:2;
        const up=favorRules.advanceCult(p,c.element,steps,charge,cap(s,id,c.element));
        return (capacity(p)-capacity(up))*.7+cultRankingGain(s,id,c.element,up.cult[c.element])+(c.type==='sea-order'?2:0);
      }
      if(c.reward==='power')return Math.min(3,capacity(p))*.8;
      if(c.reward==='priest')return priestSupply(s,id)>0?(p.priests===0?3:1.8):0;
      if(c.reward==='relaunch')return 2+seaPosition(s,{cmd:{to:c.at}});
      if(c.reward==='reset')return s.fleet.usedMove[id]&&boatCount(s,id)>1?5:0;
      if(c.type==='sea-shift')return s.board.filter(h=>h.terrain===c.terrain && !h.owner && buildReach(s,id).has(h.id)).length;
      return seaPosition(s,o);
    };
    if(difficulty==='easy')return (rows.find(o=>o.cmd.type==='sea-sail'&&s.board.some(h=>h.id===o.cmd.to&&h.owner&&h.owner!==s.active))||rows[0]).cmd;
    return rows.reduce((a,b)=>score(b)>score(a)?b:a).cmd;
  }
  function options(s) {
    if(s.solo && actor(s)===s.solo.bot)return moves(s);
    return moves(s).concat(economicMoves(s).filter(m=>m.legal),cultOptions(s))
      .map(({cmd,label,detail,cell}) => cell ? {cmd,label,detail,cell} : {cmd,label,detail});
  }
  function matches(actual,expected) {
    return actual!==null && typeof actual==='object' && !Array.isArray(actual) &&
      Object.keys(actual).length===Object.keys(expected).length &&
      Object.keys(expected).every(k => Object.hasOwn(actual,k) && actual[k]===expected[k]);
  }
  function advance(s,finishWindow=false) {
    s.offer=null;
    if(s.soloEffects)return resolveSoloEffects(s);
    if(s.cultistsLeech){
      const event=factionPowers.leechReward(s.cultistsLeech.offered,s.cultistsLeech.accepted);delete s.cultistsLeech;
      if(event==='cult'){if(s.active==='shapeshifters')s.fiToken=true;else s.pendingCultist=true;}
      if(event==='power'){
        const p=s.players[s.active];s.players[s.active]={...p,bowls:charge(p,1)};
        s.log.push(s.active==='cultists'?(capacity(p)?'所有能吸魔的邻家均放弃，教徒充 1 魔力。':'所有能吸魔的邻家均放弃，教徒魔力碗已满。'):'邻家均放弃吸魔，变形者充 '+Math.min(1,capacity(p))+' 魔力。');
      }
    }
    // Building benefits are decisions of the active seat, only after every neighbor has replied.
    const waitingTown=s.towns?.some(t=>t.owner===s.active && t.tile===null);
    if(s.solo?.full)observeSolo(s);
    if (s.pendingFavor) {
      if (s.pendingFavor.remaining>0 && favorRules.available(s,s.active).length) {s.phase=waitingTown?'town':'favor';return s;}
      if (s.pendingFavor.remaining>0) s.log.push('没有可领取的恩惠板块。');
      s.pendingFavor=null;
    }
    if(waitingTown){s.phase='town';return s;}
    if(s.landscapeJobs?.length){
      s.active=s.landscapeJobs[0].id;
      s.phase='landscape-choice';
      return s;
    }
    if(s.fanJobs?.length){
      s.active=s.fanJobs[0].id;
      s.phase='fan-choice';
      return s;
    }
    if(s.fiToken||s.fiBridges){s.phase='fi-benefit';return s;}
    if(s.halflingWorks){s.phase='halfling-works';return s;}
    if(s.darklingsConvert){s.phase='darklings-convert';return s;}
    if(s.pendingCultist){
      if(cultPowerOptions(s,'cultists',1,'cultists-cult').length){s.phase='cultists-reward';return s;}
      delete s.pendingCultist;s.log.push('教徒各轨均无法再前进。');
    }
    if(s.fleet){const waiting=seaAdvance(s);if(waiting)return waiting;}
    if(s.riverReturn){s.phase=s.riverReturn;delete s.riverReturn;return s;}
    if(!s.afterRequested && s.doubleRemaining>0){
      s.doubleRemaining--;
      if(s.doubleRemaining){s.phase='action';s.log.push('混沌法师继续执行第二项行动。');return s;}
    }
    if (s.afterRequested) {
      s.phase='after'; s.afterRequested=false;
    } else if(!finishWindow && s.active==='mermaids' && riverMoves({...s,phase:'after'}).length){
      s.phase='after';s.log.push('美人鱼可宣告河镇，或结束本回合。');
    } else if (s.order.some(id => !s.players[id].passed)) {
      s.phase='action';
      s.active=rotated(turnOrder(s),s.active).find(id => !s.players[id].passed);
    } else if (!futureRounds(s)) {
      if(s.solo?.full){
        observeSolo(s,{endRound:true});
        const bot=s.solo.bot,extra=soloRules().endPoints(s);if(extra){
          s.players[bot]={...s.players[bot],vp:s.players[bot].vp+extra};s.log.push(s.solo.label+'按地图建筑得 '+extra+' 分。');
        }
      }
      s.phase='done';
      if(sixRounds(s)){
        s.finalScore=finalRules.score(s,shippingReach);
        if(s.fireIce && s.fireIce.final!=='none'){
          const extra=s.fireIce.final==='trade-markers'?seaCards.tradeFinal(s,id=>s.fleet.markers[id].length):fiOptions.score(s,s.fireIce.final,shippingReach,geometry);
          if(s.solo?.full){
            const bot=s.solo.bot;
            const measure=tile=>tile===extra.tile?extra.values[bot]:fiOptions.score(s,tile,shippingReach,geometry).values[bot];
            extra.values[bot]=soloPieces().fireFinalValue(extra.tile,measure('distance'),measure('settlements'));
            extra.awards=finalRules.awards(extra.values,[18,12,6]);
          }
          s.finalScore.fireIce=extra;
          for(const id of s.order){const row=s.finalScore.seats[id];row.fireIce=extra.awards[id];row.total+=row.fireIce;}
          const max=Math.max(...s.order.map(id=>s.finalScore.seats[id].total));
          s.finalScore.winners=s.order.filter(id=>s.finalScore.seats[id].total===max);
        }
        for(const id of s.order)s.players[id]={...s.players[id],vp:s.finalScore.seats[id].total};
        s.log.push((onOriginal(s.scenario)?'经典棋局':'六轮练习')+'结束，结算宗教、区域及资源分。');
      }else s.log.push('练习结束，按当前练习分比较；不结算第三轮收入或完整游戏终局分。');
    } else {
      if(s.solo?.full)observeSolo(s,{endRound:true});
      const order=s.fireIce?fiOptions.nextOrder(s.order,s.passOrder,s.fireIce.variableOrder):s.scenario===drawn||s.solo?.full?[s.firstPass,...rotated(s.order,s.firstPass).filter(id=>id!==s.firstPass)]:s.order;
      if(s.fireIce){s.turnOrder=order;s.passOrder=[];}
      if(isDraw(s.scenario) && roundRules.tileAt(s).resource==='spades'){
        const queue=order.filter(id=>id!==s.solo?.bot&&roundRules.reward(s,id));
        if(queue.length)return nextSpadeSeat(s,queue);
      }else if(sixRounds(s))for(const id of order)grantRoundReward(s,id);
      if(s.fanJobs?.length){s.active=s.fanJobs[0].id;s.phase='fan-choice';return s;}
      if(s.fleet && s.seaJobs?.length){s.seaReturn={active:s.active,phase:'sea-payout'};return seaAdvance(s);}
      if(s.fiPriests?.length)s.fiIncomeDue=true;else startNextRound(s);
    }
    return s;
  }
  function startNextRound(s){
    if(s.fleet)s.fleet=fleet.resetRound(s).fleet;
    if(s.bonus)s.bonus=bonusRules.seedCoins(s.bonus);
    s.round++;s.starter=s.firstPass;s.active=s.starter;s.firstPass=null;s.phase='action';s.usedPower={};
    s.log.push((onOriginal(s.scenario)?'':'练习')+'第 '+s.round+' 轮开始，'+(s.starter===s.solo?.bot?(s.solo.label||'简朴族'):factions[s.starter].name)+'先行。'+(sixRounds(s)?'':'住宅每座得 2 分。'));
    grantIncome(s);
  }
  function nextSpadeSeat(s,queue){
    if(queue[0]==='giants' && roundRules.reward(s,'giants').count<2){
      s.log.push('巨人只获一把轮末奖励铲，未能改造。');queue=queue.slice(1);
    }
    if(queue.length){
      s.active=queue[0];s.phase='cult-spade';
      s.cleanup={queue,remaining:roundRules.reward(s,s.active).count,used:[]};
      s.log.push(factions[s.active].name+'获得 '+s.cleanup.remaining+' 把轮末奖励铲。');
    }else{delete s.cleanup;startNextRound(s);}
    return s;
  }
  function useCleanupSpade(s,cmd,who){
    const move=moves(s).find(o=>matches(cmd,o.cmd));
    if(!move)throw Error('这项轮末奖励铲选择不合法。');
    const n={...s,actions:[...s.actions,{...move.cmd}],log:[...s.log,factions[who].name+'：'+move.detail]};
    if(cmd.type==='fi-cult-spade'){
      n.players={...s.players};applyFireSpades(n,who,1,cmd,false);
      if(s.cleanup.remaining>1){n.cleanup={...s.cleanup,remaining:s.cleanup.remaining-1};return n;}
    }
    if(cmd.type==='cult-spade'){
      n.board=s.board.map(h=>h.id===cmd.id?{...h,terrain:cmd.terrain}:h);
      n.players={...s.players};addSpadeBonus(n,who,cmd.count,0);
      const remaining=s.cleanup.remaining-cmd.count;
      if(remaining && (who!=='giants'||remaining>=2)){n.cleanup={...s.cleanup,remaining,used:[...s.cleanup.used,cmd.id]};return n;}
    }
    return nextSpadeSeat(n,s.cleanup.queue.slice(1));
  }
  function grantIncome(s){
    s.players={...s.players};
    let treasurersInc=null;
    for(const id of s.order){
      if(s.solo?.bot===id){s.players[id]={...s.players[id],passed:false,shipping:soloRules().shipping(s.solo,s.round)};continue;}
      let p=s.players[id];
      if(id==='treasurers' && p.treasury){
        const {coins:tc=0,workers:tw=0,priests:tp=0}=p.treasury;
        if(tc+tw+tp>0){
          const addPriests=tp+Math.min(priestSupply(s,'treasurers'),tp);
          p={...p,coins:p.coins+2*tc,workers:p.workers+2*tw,priests:p.priests+addPriests,treasury:{coins:0,workers:0,priests:0}};
          s.players[id]=p;
          s.log.push('司库金库翻倍取出：+'+(2*tc)+' 钱币、+'+(2*tw)+' 工人、+'+addPriests+' 祭司。');
        }
      }
      const inc=income(s,id),power=Math.min(capacity(p),inc.power);
      if(id==='treasurers')treasurersInc=inc;
      if(s.fleet)queueSea(s,id,'launch',inc.ships);
      if(id==='riverwalkers')queuePriests(s,inc.priests,'income');
      const chargedBowls=charge(p,inc.power);
      const lavaToken=s.round>=2 && id==='dragonlords' && landscapeRules.has(s,'dragonlords')?1:0;
      const incVp=fanFi.incomeVp(id,counts(s,id));
      s.players[id]={...p,vp:p.vp+incVp,workers:p.workers+inc.workers,coins:p.coins+inc.coins,priests:p.priests+(id==='riverwalkers'?0:inc.priests),
        bowls:lavaToken?[chargedBowls[0],chargedBowls[1],chargedBowls[2]+lavaToken]:chargedBowls,passed:false,favorActionUsed:false};
      if(s.strongholdsEnabled && id==='witches')s.players[id].flightUsed=false;
      if(s.fullStrongholds && expandedForts.includes(id))s.players[id].strongholdUsed=false;
      s.log.push(factions[id].name+'收入：'+inc.coins+' 钱币、'+inc.workers+' 工人、'+inc.priests+' 祭司，充 '+power+' 魔力'+(incVp?'，另得 '+incVp+' 分':'')+(lavaToken?'；岩浆池向第三碗加入 1 枚筹码':'')+'。');
    }
    if(treasurersInc && s.round<6 && sixRounds(s) && (treasurersInc.coins+treasurersInc.workers+treasurersInc.priests>0)){
      enqueueFan(s,{id:'treasurers',kind:'treasurers-deposit',coins:treasurersInc.coins,workers:treasurersInc.workers,priests:treasurersInc.priests,returnPhase:s.phase,returnActive:s.active});
      s.phase='fan-choice';s.active='treasurers';
    }
  }
  function grantRoundReward(s,id){
    if(s.solo?.bot===id)return;
    const r=roundRules.reward(s,id);if(!r)return;
    if(s.fleet && r.resource==='ships'){queueSea(s,id,'launch',r.count);return;}
    if(s.fleet && r.resource==='shipping'){for(let i=0;i<r.count;i++)freeShipping(s,id,false);return;}
    if(id==='riverwalkers' && r.resource==='priests'){queuePriests(s,r.count,'reward');return;}
    const p=s.players[id], amount=r.resource==='priests'?Math.min(priestSupply(s,id),r.count):
      r.resource==='power'?Math.min(capacity(p),r.count):r.count;
    s.players[id]=r.resource==='power'?{...p,bowls:charge(p,amount)}:{...p,[r.resource]:p[r.resource]+amount};
    s.log.push(factions[id].name+'轮末宗教奖励：'+amount+' '+resourceNames[r.resource]+'。');
    if(id==='treasurers' && fortBuilt(s,'treasurers') && s.round<6 && ['coins','workers','priests'].includes(r.resource) && amount>0){
      enqueueFan(s,{id:'treasurers',kind:'treasurers-deposit',[r.resource]:amount,resumeNextRound:true});
    }
  }
  function queuePriests(s,count,source){
    if(count)s.fiPriests=[...(s.fiPriests||[]),...Array(count).fill(source)];
  }
  function priestWindow(s){
    if(!s.fiPriests?.length||s.phase==='fi-choice')return s;
    s.fiResume={phase:s.phase,active:s.active};s.phase='fi-choice';s.active='riverwalkers';return s;
  }
  function priestChoices(s){
    const p=s.players.riverwalkers,can=priestSupply(s,'riverwalkers')>0;
    const choices=[{cmd:{type:'fi-priest'},label:can?'领取祭司':'不解锁地形',detail:can?'从供应领取一名祭司。':'供应已空，本次不领取祭司。'},
      ...fi.unlockOptions(s,printedTerrains).map(({terrain,cost})=>({cmd:{type:'fi-unlock',terrain},label:'解锁'+lands[terrain]+' · '+cost+' 币',detail:'归还地形轮上的祭司，本次不领取。',cost}))];
    if(s.fiPriests[0]==='action' && p.coins<2){
      for(const id of ['power-coin','worker-coin','priest-worker']){
        const opt=economicMoves({...s,phase:'after'}).find(o=>o.legal&&o.cmd.id===id);
        if(opt)choices.push({...opt,cmd:{type:'fi-exchange',id}});
      }
    }
    return choices;
  }
  function finishEmberLava(next,crossedRivers){
    if(next.fleet)next=fleet.autoDock(next,'kingdom-of-ember');
    next=fanFi.emberReconcileTowns(next,geometry);
    next=discover(next,'kingdom-of-ember');
    const bridges=fanFi.emberCrossedRiverBridges(next,crossedRivers,geometry);
    if(bridges.length)next.fanJobs=[{id:'kingdom-of-ember',kind:'ember-bridge',crossedRivers},...(next.fanJobs||[])];
    return advance(next);
  }
  function stepEmberLava(next,curId,toId,building,curStacks,crossedRivers){
    const oppHomes=fi.homeTerrains(next,'kingdom-of-ember',printedTerrains);
    const curHex=next.board.find(h=>h.id===curId),toHex=next.board.find(h=>h.id===toId);
    const leaveCost=curHex.terrain==='river'?0:1;
    const extraLoss=(toHex.terrain==='river'||oppHomes.has(toHex.terrain))?1:0;
    const rem=curStacks-leaveCost-extraLoss;
    const stacksMap={...(next.emberStacks||{})};
    delete stacksMap[curId];
    if(curHex.terrain!=='river'){
      next.board=next.board.map(h=>h.id===curId?{...h,terrain:'volcano',owner:null,building:null}:h);
    }
    const nextRivers=toHex.terrain==='river'?[...crossedRivers,toId]:crossedRivers;
    if(toHex.terrain==='river'){
      next.emberStacks=stacksMap;
      next.fanJobs=[{id:'kingdom-of-ember',kind:'ember-lava',cur:toId,building,stacks:rem,crossedRivers:nextRivers},...(next.fanJobs||[])];
      return advance(next);
    }
    next.board=next.board.map(h=>h.id===toId?{...h,terrain:'volcano',owner:'kingdom-of-ember',building}:h);
    if(rem>1)stacksMap[toId]=rem;else delete stacksMap[toId];
    next.emberStacks=stacksMap;
    const further=rem>=2?fanFi.emberNextLavaTargets(next.board,next.bridges,toId,rem,oppHomes,geometry,new Set(nextRivers)):[];
    if(further.length){
      next.fanJobs=[{id:'kingdom-of-ember',kind:'ember-lava',cur:toId,building,stacks:rem,crossedRivers:nextRivers},...(next.fanJobs||[])];
      return advance(next);
    }
    return finishEmberLava(next,nextRivers);
  }
  function dispatch(s,cmd,who=actor(s)){
    return priestWindow(seaIncomeWindow(dispatchCore(s,cmd,who)));
  }
  function dispatchCore(s,cmd,who=actor(s)) {
    if (who!==actor(s) || !who) throw Error('当前并非该席位的行动或回应时点。');
    if(s.solo?.full && s.setup && ['sea-dock','setup-bonus','setup-dwelling','fi-favor'].includes(s.phase))return fullSoloSetup(s,cmd,who);
    if(s.solo && !s.solo.full && s.setup)return soloSetup(s,cmd,who);
    if(s.solo?.full && s.solo.bot===who && s.phase==='action')return fullSoloTurn(s,cmd);
    if(s.solo?.bot===who && s.phase==='action')return soloTurn(s,cmd);
    if(s.fleet && (s.phase.startsWith('sea-') || ['sea-obtain','sea-begin','sea-favor'].includes(cmd?.type)))return applySea(s,cmd,who);
    if(s.phase==='fi-choice'){
      const opt=priestChoices(s).find(o=>matches(cmd,o.cmd));if(!opt)throw Error('本次祭司选择无效。');
      const p=s.players[who],n={...s,players:{...s.players},actions:[...s.actions,{...cmd}],log:[...s.log,'河流行者：'+opt.label+'。']};
      if(cmd.type==='fi-exchange'){
        const q={...p,[opt.to]:p[opt.to]+opt.gain};
        if(opt.from==='power')q.bowls=[p.bowls[0]+opt.price,p.bowls[1]-2*opt.burn,p.bowls[2]+opt.burn-opt.price];
        else q[opt.from]-=opt.price;n.players[who]=q;return n;
      }
      n.players[who]=cmd.type==='fi-unlock'?{...p,coins:p.coins-opt.cost,unlocked:[...p.unlocked,cmd.terrain]}:{...p,priests:p.priests+Number(priestSupply(s,who)>0)};
      n.fiPriests=s.fiPriests.slice(1);
      if(!n.fiPriests.length){
        delete n.fiPriests;Object.assign(n,s.fiResume);delete n.fiResume;
        if(n.fiIncomeDue){delete n.fiIncomeDue;startNextRound(n);}
      }
      return n;
    }
    if(s.setup){
      if(s.fiSetup){
        const choice=setupChoices(s).find(o=>matches(cmd,o.cmd));if(!choice)throw Error('火冰开局选择无效。');
        const p=s.players[who],updated=cmd.type==='fi-djinn-cult'?{...p,cult:{...p.cult,[cmd.id]:(p.cult[cmd.id]||0)+2}}:
          cmd.type==='fi-favor'?favorRules.gain(p,cmd.id,charge,cap(s,who,favorRules.catalog[cmd.id].element)):
          cmd.type==='fi-changeling-b'?{...p,changelingTerrains:{...p.changelingTerrains,B:cmd.id}}:
          cmd.type==='fi-changeling-c'?{...p,changelingTerrains:{...p.changelingTerrains,C:cmd.id}}:
          {...p,startingTerrain:cmd.id,...(who==='riverwalkers'?{unlocked:[cmd.id]}:{}),...(who==='shapeshifters'?{currentTerrain:cmd.id}:{}),
            ...(who==='geologists'?{ringTerrain:cmd.id,rocks:[cmd.id]}:{}),
            ...(who==='changelings'?{currentTerrain:cmd.id,changelingTerrains:{...p.changelingTerrains,A:cmd.id}}:{})};
        const n={...s,players:{...s.players,[who]:updated},fiSetup:s.fiSetup.slice(1),actions:[...s.actions,{...cmd}],log:[...s.log,factions[who].name+'选择'+choice.label+'。']};
        nextSetup(n);if(cmd.type==='fi-favor'&&cmd.id==='ms-f-fire')queueSea(n,who,'fire');return n;
      }
      if(s.phase==='setup-town'){
        const choice=setupChoices(s).find(o=>matches(cmd,o.cmd));if(!choice)throw Error('亚特兰蒂斯起始城镇板块无效。');
        let next={...s,players:{...s.players},actions:[...s.actions,{...choice.cmd}],log:[...s.log,'亚特兰蒂斯人起始城镇领取'+choice.label+'。']};
        next=townRules.reward(next,'atlanteans',choice.cmd,townAPIFor(next,'atlanteans'));
        if(s.fleet && cmd.id==='ms-t-shipping')freeShipping(next,'atlanteans',false);
        if(s.fleet && cmd.id==='ms-t-ships')queueSea(next,'atlanteans','launch',2);
        if(s.fleet){
          const dockQueue=s.order.filter(id=>fleet.dockSites(next,id).length);
          if(dockQueue.length){next.dockQueue=dockQueue;next.phase='sea-dock';next.active=dockQueue[0];return next;}
        }
        next.phase='setup-bonus';next.active=next.setup.queue[0];return next;
      }
      const {state,startIncome}=setupRules.apply(s,cmd,who);
      if(s.phase==='setup-dwelling' && state.phase==='setup-bonus' && s.order.includes('atlanteans')){
        const shHex=state.board.find(h=>h.owner==='atlanteans' && h.building==='stronghold');
        state.towns=[...state.towns,{owner:'atlanteans',cells:[shHex.id],tile:null}];
        state.players={...state.players,atlanteans:{...state.players.atlanteans,keys:(state.players.atlanteans.keys||0)+1}};
        state.phase='setup-town';state.active='atlanteans';
        return state;
      }
      if(s.fleet && s.phase==='setup-dwelling' && state.phase==='setup-bonus'){
        const dockQueue=s.order.filter(id=>fleet.dockSites(state,id).length);
        if(dockQueue.length){state.dockQueue=dockQueue;state.phase='sea-dock';state.active=dockQueue[0];}
      }
      if(startIncome){state.log.push('第 1 轮开始，'+factions[state.active].name+'先行。');grantIncome(state);}
      return state;
    }
    if(s.phase==='cult-spade')return useCleanupSpade(s,cmd,who);
    if(s.phase==='fan-choice'){
      const opt=fanJobOptions(s).find(o=>matches(cmd,o.cmd));
      if(!opt)throw Error('本次粉丝派系选择无效。');
      const job=s.fanJobs[0],rest=s.fanJobs.slice(1);
      let next={...s,players:{...s.players},actions:[...s.actions,{...opt.cmd}],log:[...s.log,factions[who].name+'：'+opt.label+'。']};
      if(rest.length)next.fanJobs=rest;else delete next.fanJobs;
      const p=s.players[who];
      if(cmd.type==='fan-atlanteans-10'){
        const top=cmd.summit?cmd.summit.split(','):townRules.summits(s,'atlanteans',2,0)[0];
        let up=p;
        for(const el of favorRules.elements){next.players[who]=up;up=advanceCultFor(next,'atlanteans',up,el,2,top.includes(el)||up.cult[el]===10?10:9);}
        next.players[who]=up;
      }else if(cmd.type==='fan-wisps-spade'){
        next.board=s.board.map(h=>h.id===cmd.id?{...h,terrain:cmd.terrain}:h);
        next.players[who]={...p,vp:p.vp+roundPoints(s,'spade',1,'wisps')};
      }else if(cmd.type==='fan-wisps-dwelling'){
        const vp=buildPoints(s,'wisps','dwelling');
        next.board=s.board.map(h=>h.id===cmd.id?{...h,owner:'wisps',building:'dwelling'}:h);
        next.players[who]={...p,vp:p.vp+vp};
        if(s.fleet)next=seaDwelling(next,'wisps',cmd.id);
        next=discover(next,'wisps');
        const neighbors=offers(next,'wisps',cmd.id);
        if(neighbors.length)return offerAll(next,'wisps',neighbors);
      }else if(cmd.type==='fan-wyrm-second'){
        const nb=p.bowls.slice();nb[cmd.bowl]--;
        next.players[who]={...p,bowls:nb};
        next.wyrmTokens=[...(s.wyrmTokens||[]),cmd.id];
        next=discover(next,'children-of-the-wyrm');
      }else if(cmd.type==='fan-ember-stack'){
        next.emberStacks={...(s.emberStacks||{}),[cmd.id]:fanFi.emberStackAt(s,cmd.id)+1};
      }else if(cmd.type==='ember-lava-step'){
        return stepEmberLava(next,job.cur,cmd.to,job.building,job.stacks,job.crossedRivers||[]);
      }else if(cmd.type==='fan-ember-stop'){
        return finishEmberLava(next,job.crossedRivers||[]);
      }else if(cmd.type==='fan-ember-bridge'){
        next.bridges=[...s.bridges,{a:cmd.a,b:cmd.b,owner:'kingdom-of-ember'}];
        next=fanFi.emberReconcileTowns(next,geometry);
        next=discover(next,'kingdom-of-ember');
      }else if(cmd.type==='fan-geologists-rock'){
        next.players[who]={...p,rocks:cmd.mode==='add'?fanFi.geologistsCover(p.rocks||[],cmd.terrain):(p.rocks||[]).filter(t=>t!==cmd.terrain)};
      }else if(cmd.type==='fan-snow-dwelling'){
        const allMasses=fanFi.snowIceMasses(s,geometry);
        const chosenMass=allMasses.find(ms=>ms.includes(cmd.id))||[cmd.id];
        const nextUsed=[...(job.usedMasses||[]),...chosenMass];
        const vp=buildPoints(s,'snow-shamans','dwelling');
        next.board=s.board.map(h=>h.id===cmd.id?{...h,owner:'snow-shamans',building:'dwelling'}:h);
        next.players[who]={...p,vp:p.vp+vp};
        const leftAfter=8-counts(next,'snow-shamans').dwelling;
        const usedSet=new Set(nextUsed);
        const remMasses=leftAfter>0?fanFi.snowIceMasses(next,geometry).filter(ms=>!ms.some(id=>usedSet.has(id))):[];
        if(remMasses.length)next.fanJobs=[{id:'snow-shamans',kind:'snow-shamans-dwelling',usedMasses:nextUsed},...(next.fanJobs||[])];
        if(s.fleet)next=seaDwelling(next,'snow-shamans',cmd.id);
        next=discover(next,'snow-shamans');
        const neighbors=offers(next,'snow-shamans',cmd.id);
        if(neighbors.length)return offerAll(next,'snow-shamans',neighbors);
      }else if(cmd.type==='fan-treasury'){
        const c=cmd.coins||0,w=cmd.workers||0,pr=cmd.priests||0;
        const t=p.treasury||{coins:0,workers:0,priests:0};
        next.players[who]={...p,coins:p.coins-c,workers:p.workers-w,priests:p.priests-pr,
          treasury:{coins:t.coins+c,workers:t.workers+w,priests:t.priests+pr}};
        const remC=(job.coins||0)>0 && w===0 && pr===0 && ((job.workers||0)>0 || (job.priests||0)>0) &&
          (Math.min(job.coins||0,p.coins)+1)*(Math.min(job.workers||0,p.workers)+1)*(Math.min(job.priests||0,p.priests)+1)>36;
        const remW=!remC && (job.coins||0)===0 && (job.workers||0)>0 && pr===0 && (job.priests||0)>0 &&
          (Math.min(job.workers||0,p.workers)+1)*(Math.min(job.priests||0,p.priests)+1)>36;
        if(remC){next.fanJobs=[{...job,coins:0},...(next.fanJobs||[])];return next;}
        if(remW){next.fanJobs=[{...job,workers:0},...(next.fanJobs||[])];return next;}
        if(job.resumeNextRound){
          if(next.fanJobs?.length){next.active=next.fanJobs[0].id;next.phase='fan-choice';return next;}
          if(s.fleet && next.seaJobs?.length){next.seaReturn={active:next.active,phase:'sea-payout'};return seaAdvance(next);}
          if(next.fiPriests?.length)next.fiIncomeDue=true;else startNextRound(next);
          return next;
        }
        if(job.returnPhase){
          if(next.fanJobs?.length){next.active=next.fanJobs[0].id;next.phase='fan-choice';return next;}
          next.phase=job.returnPhase;next.active=job.returnActive;
          return next;
        }
      }
      return advance(next);
    }
    if(s.phase==='landscape-choice'){
      const opt=landscapeRules.jobOptions(s,landscapeAPI).find(o=>matches(cmd,o.cmd));
      if(!opt)throw Error('本次特殊地形选择无效。');
      const job=s.landscapeJobs[0],rest=s.landscapeJobs.slice(1);
      let next={...s,players:{...s.players},actions:[...s.actions,{...opt.cmd}],log:[...s.log,factions[who].name+'：'+opt.label+'。']};
      if(rest.length)next.landscapeJobs=rest;else delete next.landscapeJobs;
      const p=s.players[who];
      if(cmd.type==='landscape-witches'){
        if(cmd.reward==='vp')next.players[who]={...p,vp:p.vp+5};
        else next.players[who]=advanceCultFor(next,who,p,cmd.element,3);
      }else if(cmd.type==='landscape-alchemists'){
        const advBonus=s.fleet?roundPoints(s,'advance',1,who):0;
        let coins=p.coins,workers=p.workers,vp=p.vp,shipping=p.shipping,digRate=p.digRate;
        if(cmd.ship){coins-=4;shipping++;vp+=shipVP('alchemists',shipping)+advBonus;}
        if(cmd.dig){coins-=5;workers-=2;digRate--;vp+=6+advBonus;}
        next.players[who]={...p,coins,workers,vp,shipping,digRate};
      }else if(cmd.type==='landscape-giants'){
        if(cmd.take){
          const vp=6+(s.fleet?roundPoints(s,'advance',1,who):0);
          next.players[who]={...p,digRate:p.digRate-1,vp:p.vp+vp};
        }
      }else if(cmd.type==='landscape-yetis'){
        if(cmd.count)next.players[who]={...p,bowls:[p.bowls[0],p.bowls[1],p.bowls[2]+cmd.count]};
      }else if(cmd.type==='landscape-polestar'){
        next.players[who]={...p,currentTerrain:cmd.terrain};
      }else if(cmd.type==='landscape-chaos'){
        next.board=s.board.map(h=>h.id===cmd.id?{...h,owner:who,building:'landscape'}:h);
        next=discover(next,who);
        const neighbors=offers(next,who,cmd.id);
        if(neighbors.length)return offerAll(next,who,neighbors);
      }else if(cmd.type==='landscape-ice-spade'){
        next.board=s.board.map(h=>h.id===cmd.id?{...h,terrain:cmd.terrain}:h);
        next.players[who]={...p,vp:p.vp+roundPoints(s,'spade',1,who)};
      }
      return advance(next);
    }
    if (cmd?.type==='spatial') return applySpatial(s,cmd,who);
    const after=cmd?.after===true && ['build','selkies-river','ember-lava-start','geologists-rock','transform','fi-volcano','fi-shift','upgrade','shipyard','power','temple','sanctuary','stronghold','witch-flight','sandstorm','swarm-trade','favor-action','bonus-cult','auren-cult','send-priest','shipping','dig-rate','landscape-place','architects-move-bridge','chash-track','wyrm-river','conspirators-swap','djinn-swap','enlightened-power','goblin-treasure','prospectors-coins','time-travelers-power'].includes(cmd.type);
    const decline=cmd?.take===false && cmd.type==='power';
    let plain=cmd;
    if (after || decline) {
      plain={...cmd}; if (after) delete plain.after; if (decline) delete plain.take;
    }
    const trade=['power','convert','burn','enlightened-token','firewalkers-pyro'].includes(cmd?.type);
    const candidates=trade ? economicMoves(s).filter(m=>m.legal) : cmd?.type==='send-priest' ? cultOptions(s) : moves(s);
    const m = candidates.find(o => matches(plain,o.cmd));
    if (!m) throw Error('这项行动在当前局面不合法。');
    const recorded={...m.cmd};
    if(after) recorded.after=true;
    if(decline) recorded.take=false;
    let next={...s,players:{...s.players},actions:[...s.actions,recorded],log:[...s.log],queue:[...s.queue]};
    if (after) next.afterRequested=true;
    const p=s.players[who], name=factions[who].name, id=m.cell;
    if(cmd.type==='architects-move-bridge'){
      next.bridges=[...s.bridges.filter(b=>!(b.owner==='architects'&&b.a===cmd.fromA&&b.b===cmd.fromB)),{a:cmd.a,b:cmd.b,owner:'architects'}];
      next.players[who]={...p,strongholdUsed:true,vp:p.vp+3};
      next.log.push(name+'发动要塞行动：将桥 '+cmd.fromA+'↔'+cmd.fromB+' 移至 '+cmd.a+'↔'+cmd.b+'，获得 3 分。');
      return advance(discover(next,who));
    }
    if(cmd.type==='chash-track'){
      const nextLvl=(p.chashTrack||0)+1;
      next.players[who]={...p,chashTrack:nextLvl,workers:p.workers-2,coins:p.coins-2,vp:p.vp+m.vp};
      next.log.push(name+'：'+m.detail);
      return advance(next);
    }
    if(cmd.type==='wyrm-river'){
      const nb=p.bowls.slice();nb[cmd.bowl]--;
      next.players[who]={...p,strongholdUsed:true,bowls:nb};
      next.wyrmTokens=[...(s.wyrmTokens||[]),cmd.id];
      next.log.push(name+'发动要塞行动：在河格 '+cmd.id+' 放置第 1 枚水上魔力筹码。');
      next=discover(next,who);
      const upBowls=next.players[who].bowls;
      if((upBowls[0]+upBowls[1]+upBowls[2])>0 && fanBase.wyrmRiverTargets(next,geometry).length>0){
        enqueueFan(next,{id:'children-of-the-wyrm',kind:'wyrm-second'});
      }
      return advance(next);
    }
    if(cmd.type==='conspirators-swap'){
      const gTile=favorRules.catalog[cmd.give],tTile=favorRules.catalog[cmd.take];
      const midFavors=p.favors.filter(f=>f!==cmd.give);
      const midCult={...p.cult,[gTile.element]:Math.max(0,p.cult[gTile.element]-gTile.steps)};
      let updated={...p,strongholdUsed:true,coins:p.coins+2,favors:[...midFavors,cmd.take],cult:midCult};
      next.players[who]=updated;
      if(cmd.take==='favor-fire-2' && Array.isArray(s.towns))next=discover(next,who);
      updated=advanceCultFor(next,who,next.players[who],tTile.element,tTile.steps);
      next.players[who]=updated;
      if(cmd.take==='ms-f-fire')queueSea(next,who,'fire');
      next.log.push(name+'发动要塞行动：退回'+gTile.name+'，改领'+tTile.name+'并得 2 钱币。');
      return advance(next);
    }
    if(cmd.type==='djinn-swap'){
      const {a,b}=cmd,va=p.cult[a],vb=p.cult[b];
      next.players[who]={...p,lamps:p.lamps-1,cult:{...p.cult,[a]:vb,[b]:va}};
      next.log.push(name+'使用神灯对调：'+cultNames[a]+'教('+vb+') ↔ '+cultNames[b]+'教('+va+')。');
      return advance(next);
    }
    if(cmd.type==='enlightened-power'){
      const gained=Math.min(4,capacity(p));
      next.players[who]={...p,strongholdUsed:true,bowls:charge(p,4)};
      next.log.push(name+'发动要塞行动：充 '+gained+' 魔力。');
      return advance(next);
    }
    if(cmd.type==='goblin-treasure'){
      const cnt=counts(s,'goblins');
      let updated={...p,treasures:p.treasures-1};
      if(cmd.kind==='dwellings')updated.bowls=charge(updated,cnt.dwelling);
      else if(cmd.kind==='trading-posts')updated.coins+=2*cnt['trading-post'];
      else if(cmd.kind==='temples')updated.workers+=cnt.temple;
      else if(cmd.kind==='big'){
        if(cmd.shCult){next.players[who]=updated;updated=advanceCultFor(next,who,updated,cmd.shCult,1);}
        if(cmd.sancCult){next.players[who]=updated;updated=advanceCultFor(next,who,updated,cmd.sancCult,2);}
      }
      next.players[who]=updated;
      next.log.push(name+'使用宝藏：'+m.label+'。');
      return advance(next);
    }
    if(cmd.type==='prospectors-coins'){
      next.players[who]={...p,strongholdUsed:true,coins:p.coins+m.gainCoins};
      next.log.push(name+'发动要塞行动：按对手贸易站获得 '+m.gainCoins+' 钱币。');
      return advance(next);
    }
    if(cmd.type==='time-travelers-power'){
      const c=cmd.count;
      next.players[who]={...p,strongholdUsed:true,bowls:[p.bowls[0]-c,p.bowls[1],p.bowls[2]+c]};
      next.log.push(name+'发动要塞行动：将第一碗 '+c+' 枚魔力筹码直接移入第三碗。');
      return advance(next);
    }
    if(cmd.type==='geologists-rock'){
      next.players[who]={...p,strongholdUsed:true,rocks:cmd.mode==='add'?fanFi.geologistsCover(p.rocks||[],cmd.terrain):(p.rocks||[]).filter(t=>t!==cmd.terrain)};
      next.log.push(name+'发动要塞行动：'+m.label+'。');
      return advance(next);
    }
    if(cmd.type==='ember-lava-start'){
      const fromHex=s.board.find(h=>h.id===cmd.from);
      const startStacks=fanFi.emberStackAt(s,cmd.from);
      next.log.push(name+'发动熔岩流：'+m.label+'。');
      return stepEmberLava(next,cmd.from,cmd.to,fromHex.building,startStacks,[]);
    }
    if(cmd.type==='fi-shift'){
      next.players[who]={...fi.applyPayment(p,m.payment),currentTerrain:cmd.terrain};
      next.log.push(name+'：'+m.detail);return advance(next);
    }
    if(cmd.type==='fi-token'){
      if(cmd.take)next.players[who]={...p,vp:p.vp-1,bowls:[p.bowls[0],p.bowls[1],p.bowls[2]+1]};
      delete next.fiToken;next.log.push(name+'：'+m.label+'。');return advance(next);
    }
    if(cmd.type==='fi-bridge'||cmd.type==='fi-bridge-pass'){
      if(cmd.a){next.bridges=[...s.bridges,{owner:who,a:cmd.a,b:cmd.b}];next=discover(next,who);}
      if(!cmd.a||next.fiBridges===1)delete next.fiBridges;else next.fiBridges--;
      next.log.push(name+'：'+m.label+'。');return advance(next);
    }
    if(cmd.type==='river-town'){
      next=riverRules.declare(next,who,cmd.id,geometry);
      const vp=roundPoints(s,'town',1,who);if(vp)next.players[who]={...next.players[who],vp:next.players[who].vp+vp};
      next.log.push(name+'在 '+cmd.id+' 宣告河镇，获得 1 把钥匙'+(vp?'，本轮另得 '+vp+' 分':'')+'。');
      if(s.phase==='action'||s.phase==='after')next.riverReturn=s.phase;
      return advance(next);
    }
    if(cmd.type==='darklings-convert'){
      const n=cmd.count;next.players[who]={...p,workers:p.workers-n,priests:p.priests+n};delete next.darklingsConvert;
      next.log.push(name+'结束要塞转换，使用 '+n+' 工人换取 '+n+' 祭司。');return advance(next);
    }
    if(cmd.type==='halfling-dig'){
      Object.assign(next,halfRules.dig(s,cmd));const vp=roundPoints(s,'spade',cmd.count,who)+cmd.count;
      next.players[who]={...p,vp:p.vp+vp};next.log.push(name+'在 '+id+' 使用 '+cmd.count+' 把要塞奖励铲'+(cmd.landscape?'放置半穴屋':'')+'，得 '+vp+' 分。');
      if(cmd.landscape){
        next=discover(next,who);
        const neighbors=offers(next,who,id);
        if(neighbors.length)return offerAll(next,who,neighbors);
      }
      return advance(next);
    }
    if(cmd.type==='halfling-finish' || cmd.type==='halfling-build'){
      delete next.halflingWorks;next.log.push(name+'结束要塞奖励。');
      if(cmd.type==='halfling-build'){
        const vp=buildPoints(s,who,'dwelling');
        next.board=s.board.map(h=>h.id===id?{...h,owner:who,building:'dwelling'}:h);
        next.players[who]={...p,workers:p.workers-Number(cmd.ship===undefined),coins:p.coins-2*Number(cmd.ship===undefined),vp:p.vp+vp};
        next.log.push(name+'在 '+id+' 建住宅，'+(cmd.ship===undefined?'支付 2 钱币、1 工人':'退船代付')+(vp?'，得 '+vp+' 分':'')+'。');
        if(s.fleet)next=seaDwelling(next,who,id,cmd.ship);
        next=discover(next,who);const neighbors=offers(s,who,id);if(neighbors.length)return offerAll(next,who,neighbors);
      }
      return advance(next);
    }
    if(cmd.type==='double-turn'){
      next.players[who]={...p,strongholdUsed:true};next.doubleRemaining=2;
      next.log.push(name+'发动要塞双行动。');return next;
    }
    if (cmd.type==='dig-rate') {
      next.players[who]={...p,digRate:m.nextRate,coins:p.coins-m.coins,workers:p.workers-m.workers,priests:p.priests-m.priests,vp:p.vp+m.vp};
      next.log.push(name+'升级铲率：'+m.detail);
      return advance(next);
    }
    if (cmd.type==='shipping') {
      next.players[who]={...p,shipping:m.level,coins:p.coins-m.coins,priests:p.priests-m.priests,vp:p.vp+m.vp};
      next.log.push(name+'支付 '+m.priests+' 祭司、'+m.coins+' 钱币，航运升至 '+m.level+' 级，得 '+m.vp+' 分。');
      return advance(next);
    }
    if (cmd.type==='town'){
      next=townRules.reward(next,who,cmd,townAPIFor(next,who));
      if(who==='riverwalkers'&&cmd.id==='town-priest'){next.players[who].priests=p.priests;queuePriests(next,1,'action');}
      if(s.fleet && cmd.id==='ms-t-shipping')freeShipping(next,who,true);
      if(s.fleet && cmd.id==='ms-t-ships')queueSea(next,who,'launch',2);
      const updated=next.players[who], changes=[];
      for(const [k,label] of [['vp','分'],['coins','钱币'],['workers','工人'],['priests','祭司']]){
        if(updated[k]>p[k])changes.push('+'+(updated[k]-p[k])+' '+label);
      }
      for(const [el,label] of Object.entries(cultNames))if(updated.cult[el]>p.cult[el])changes.push(label+'教 '+p.cult[el]+' → '+updated.cult[el]);
      const charged=capacity(p)-capacity(updated);if(charged)changes.push('充 '+charged+' 魔力');
      if(updated.shipping>p.shipping)changes.push('永久航运 '+p.shipping+' → '+updated.shipping);
      if(updated.carpetRangeBonus>(p.carpetRangeBonus||0))changes.push('飞毯可多跨 1 格');
      if(updated.keys>p.keys)changes.push('另得 1 把钥匙');
      next.log.push(name+'领取'+townRules.catalog[cmd.id].name+'：'+changes.join('、')+'。');
      if(who==='treasurers' && fortBuilt(s,'treasurers') && s.round<6){
        const dc=Math.max(0,updated.coins-p.coins),dw=Math.max(0,updated.workers-p.workers),dp=Math.max(0,updated.priests-p.priests);
        if(dc+dw+dp>0)enqueueFan(next,{id:'treasurers',kind:'treasurers-deposit',coins:dc,workers:dw,priests:dp});
      }
      return advance(next);
    }
    if (cmd.type==='send-priest') {
      const {id:element,slot}=cmd, row=s.cultOrders[element];
      if (slot!=='return') next.cultOrders={...s.cultOrders,[element]:row.map((owner,i)=>i===slot?who:owner)};
      const updated=advanceCultFor(s,who,p,element,priestSteps(slot)+Number(who==='acolytes'&&fortBuilt(s,who)));
      next.players[who]={...updated,priests:p.priests-1};
      next.log.push(name+'派祭司至'+m.label+'：'+m.detail);
      return advance(next);
    }
    if(cmd.type==='bonus-cult'){
      const el=cmd.element,updated=advanceCultFor(s,who,p,el,1);
      next.players[who]=updated;next.bonus=markBonusCardUsed(s.bonus,who,'bonus-cult');
      next.log.push(name+'使用朝礼令卷：'+cultNames[el]+'教 '+p.cult[el]+' → '+updated.cult[el]+'，充 '+(capacity(p)-capacity(updated))+' 魔力。');
      return advance(next);
    }
    if(cmd.type==='auren-cult'||cmd.type==='cultists-cult'){
      const el=cmd.element,auren=cmd.type==='auren-cult',updated=advanceCultFor(s,who,p,el,auren?2:1);
      next.players[who]=auren?{...updated,strongholdUsed:true}:updated;
      if(!auren)delete next.pendingCultist;
      next.log.push(name+(auren?'使用要塞行动':'因邻家吸魔')+'：'+cultNames[el]+'教 '+p.cult[el]+' → '+updated.cult[el]+'。');
      return advance(next);
    }
    if (cmd.type==='favor' || cmd.type==='favor-action') {
      const take=cmd.type==='favor', tile=take?favorRules.catalog[cmd.id]:null;
      const element=take?tile.element:cmd.id;
      let updated;
      if (take) {
        if (cmd.id==='favor-fire-2' && Array.isArray(s.towns)){
          // Its six-power threshold is active before resolving the tile's own fire steps.
          next.players[who]={...p,favors:[...p.favors,cmd.id]};
          next=discover(next,who);
          updated=advanceCultFor(next,who,next.players[who],element,tile.steps);
        }else{
          const withFavor={...p,favors:[...p.favors,cmd.id]};
          updated=advanceCultFor(next,who,withFavor,element,tile.steps);
        }
        if(who==='conspirators')updated={...updated,coins:updated.coins+2};
        next.pendingFavor={...s.pendingFavor,remaining:s.pendingFavor.remaining-1};
        if(cmd.id==='ms-f-fire')queueSea(next,who,'fire');
      } else updated={...advanceCultFor(s,who,p,element,1),favorActionUsed:true};
      next.players[who]=updated;
      const gained=capacity(p)-capacity(updated);
      next.log.push(name+(take?'领取'+tile.name+(who==='conspirators'?'（另得 2 钱币）':''):'使用水之恩惠')+'：'+cultNames[element]+'教 '+p.cult[element]+' → '+
        updated.cult[element]+(gained?'，充 '+gained+' 魔力':'')+'。');
      return advance(next);
    }
    if (cmd.type==='finish') {
      next.log.push(name+'结束行动后的兑换。');
      return advance(next,true);
    }
    if (cmd.type==='enlightened-token') {
      next.players[who]={...p,coins:p.coins-1,bowls:[p.bowls[0]+1,p.bowls[1],p.bowls[2]]};
      next.log.push(name+'支付 1 钱币，向第一碗加入 1 枚新魔力筹码。');
      return next;
    }
    if (cmd.type==='firewalkers-pyro') {
      next.players[who]={...p,pyro:(p.pyro??0)+1,bowls:charge(p,1)};
      next.log.push(name+'将火标前移至 '+((p.pyro??0)+1)+'，充 1 魔力。');
      return next;
    }
    if (cmd.type==='burn') {
      const [i,ii,iii]=p.bowls;
      const mv=who==='children-of-the-wyrm'?Math.min(2,ii-1):1;
      next.players[who]={...p,bowls:[i,ii-1-mv,iii+mv]};
      next.log.push(name+'从第二碗永久牺牲 1 枚筹码，另将 '+mv+' 枚移至第三碗。');
      return next;
    }
    if (trade) {
      const updated={...p,[m.to]:p[m.to]+(decline?0:m.gain)};
      if(!decline && m.extraCoins)updated.coins+=m.extraCoins;
      if(m.coinPay)updated.coins-=m.coinPay;
      if (m.from==='power') {
        updated.bowls=fanBase.powerPayment(who,p.bowls,m.price).bowls;
      } else updated[m.from]=p[m.from]-m.price;
      if(who==='riverwalkers'&&m.to==='priests'&&!decline){updated.priests=p.priests;queuePriests(next,1,'action');}
      next.players[who]=updated;
      const sacrifice=m.burn ? '（从第二碗永久牺牲 '+m.burn+' 枚筹码）' : '';
      next.log.push(name+(cmd.type==='power'?'执行公共魔力行动':'免费兑换')+'：支付 '+m.costText+sacrifice+
        (decline?'，主动放弃收益。':'，获得 '+m.gain+' '+resourceNames[m.to]+(m.extraCoins?' + '+m.extraCoins+' 钱币':'')+'。'));
      if(who==='treasurers' && fortBuilt(s,'treasurers') && s.round<6 && !decline && ['coins','workers','priests'].includes(m.to) && m.gain>0){
        if (cmd.type==='convert') {
          enqueueFan(next,{id:'treasurers',kind:'treasurers-deposit',[m.to]:m.gain,returnPhase:s.phase,returnActive:s.active});
          next.phase='fan-choice';next.active='treasurers';
          return next;
        }
        enqueueFan(next,{id:'treasurers',kind:'treasurers-deposit',[m.to]:m.gain});
      }
      if (cmd.type==='convert') return next;
      next.usedPower={...s.usedPower,[cmd.id]:s.usedPower[cmd.id]||who};
      return advance(next);
    }
    if (cmd.type==='pass') {
      next.firstPass=next.firstPass || who;
      if(s.fireIce)next.passOrder=[...s.passOrder,who];
      let pPass=p;
      if(who==='snow-shamans' && cmd.track==='shipping')pPass={...p,shipping:p.shipping+1};
      else if(who==='snow-shamans' && cmd.track==='dig')pPass={...p,digRate:p.digRate-1};
      const sForScroll=pPass===p?s:{...s,players:{...s.players,[who]:pPass}};
      const vp=favorRules.passPoints(pPass,counts(s,who)['trading-post']);
      const bridges=bridgePassPoints(s,who),iceVP=fi.passVp(who,counts(s,who)),djinnVP=djinnPassVp(s,who);
      const fwVP=who==='firewalkers'&&counts(s,who).stronghold?fanFi.firewalkersPassVp(s,geometry):0;
      let scroll=0,coins=0;
      if(s.bonus){
        scroll=scrollPass(sForScroll,who);
        if(cmd.bonus && cmd.bonus2){const take=bonusRules.takePair(s.bonus,who,cmd.bonus,cmd.bonus2);next.bonus=take.bonus;coins=take.coins;}
        else if(cmd.bonus){const take=bonusRules.take(s.bonus,who,cmd.bonus);next.bonus=s.solo?swapSoloScroll(take.bonus,s.bonus.held[who],cmd.bonus):take.bonus;coins=take.coins;}
        else next.bonus=bonusRules.returnCard(s.bonus,who);
      }
      const nextBowls=who==='archivists'&&coins>0?charge(pPass,2*coins):pPass.bowls;
      next.players[who]={...pPass,bowls:nextBowls,coins:pPass.coins+coins,passed:true,vp:pPass.vp+vp+bridges+scroll+iceVP+djinnVP+fwVP};
      if(cmd.track)next.log.push(name+'让过免费提升'+(cmd.track==='shipping'?'航运至 '+pPass.shipping+' 级':'铲率至每铲 '+pPass.digRate+' 工人')+'。');
      if(iceVP)next.log.push(name+'要塞按场上神庙得 '+iceVP+' 分。');
      if(djinnVP)next.log.push(name+'要塞按宗教团常驻祭司得 '+djinnVP+' 分。');
      if(fwVP)next.log.push(name+'要塞按 '+fwVP+' 处建筑群落得 '+fwVP+' 分。');
      next.log.push(name+'让过本轮'+(vp?'，因贸易站得 '+vp+' 分':'')+(bridges?'，因要塞桥梁得 '+bridges+' 分':'')+
        (scroll?'，归还奖励卡得 '+scroll+' 分':'')+(cmd.bonus?'，领取'+scrollName(cmd.bonus)+(cmd.bonus2?'与'+scrollName(cmd.bonus2):'')+(coins?'及 '+coins+' 钱币'+(who==='archivists'?'（另充 '+Math.min(2*coins,capacity(p))+' 魔力）':''):''):'')+'。');
      if(who==='treasurers' && fortBuilt(s,'treasurers') && s.round<6 && coins>0){
        enqueueFan(next,{id:'treasurers',kind:'treasurers-deposit',coins,workers:0,priests:0});
      }
      return advance(next);
    }
    if (cmd.type==='leech') {
      const {amount,cost}=s.offer;
      if (cmd.accept==='coin') next.players[who]={...p,coins:p.coins+1};
      else if (cmd.accept) next.players[who]={...p,vp:p.vp-cost,bowls:charge(p,amount)};
      if(cmd.accept===true && s.solo?.full && s.offer.from===s.solo.bot)observeSolo(next,{powerGained:amount});
      if(cmd.accept===true && s.cultistsLeech)next.cultistsLeech={...s.cultistsLeech,accepted:true};
      next.log.push(name+(cmd.accept==='coin'?'通过流动市集获得 1 钱币。':cmd.accept?'接受 '+amount+' 魔力，支付 '+cost+' 分。':'放弃 '+amount+' 魔力。'));
      next.offer=next.queue.shift() || null;
      return next.offer ? next : advance(next);
    }
    const {coins,workers,spades,vp,neighbors} = m.bill;
    next.players[who]={...p,coins:p.coins-coins+(m.bill.flightCoins||0),workers:p.workers-workers,priests:p.priests-(m.bill.priests||0),vp:p.vp+vp};
    if(m.bill.powerCost)next.players[who].bowls=fanBase.powerPayment(who,next.players[who].bowls,m.bill.powerCost).bowls;
    if(m.payment){
      const wasAltarActive=who==='acolytes' && cmd.type!=='landscape-place' && landscapeRules.has(s,'acolytes');
      const downFrom=wasAltarActive && m.payment.element?next.players[who].cult[m.payment.element]:null;
      next.players[who]=fi.applyPayment(next.players[who],m.payment);
      if(downFrom!==null){
        const downGain=landscapeRules.downwardCharge(downFrom,next.players[who].cult[m.payment.element]);
        if(downGain)next.players[who]={...next.players[who],bowls:charge(next.players[who],downGain)};
      }
    }
    if(m.bill.power)next.players[who].bowls=charge(next.players[who],m.bill.power);
    const favorBuilding = cmd.type==='temple'||cmd.type==='sanctuary';
    if(cmd.type==='witch-flight')next.players[who].flightUsed=true;
    if(cmd.type==='sandstorm' || cmd.type==='swarm-trade')next.players[who].strongholdUsed=true;
    const isLandscape = !!cmd.landscape || cmd.type==='landscape-place';
    const isUpgrade = ['upgrade','temple','stronghold','sanctuary','shipyard','swarm-trade'].includes(cmd.type);
    const building = isLandscape?'landscape':favorBuilding || cmd.type==='shipyard' || cmd.type==='stronghold'?cmd.type:cmd.type==='upgrade'||cmd.type==='swarm-trade'?'trading-post':
      cmd.type==='build'||cmd.type==='selkies-river'||cmd.type==='witch-flight'||cmd.build?'dwelling':null;
    const targetTerrain = cmd.type==='sandstorm'?'desert':cmd.type==='landscape-place'&&who==='acolytes'?'volcano':cmd.terrain;
    let builtPieceSlot=null;
    if(who==='changelings'){
      if(building==='dwelling'){
        const taken=fanFi.changelingTakeDwelling(next.players.changelings.changelingSupply,!!cmd.slot9);
        next.players.changelings={...next.players.changelings,changelingSupply:taken.supply};
        builtPieceSlot=taken.letter;
      }else if(isUpgrade){
        const curSlot=s.board.find(x=>x.id===id).pieceSlot;
        next.players.changelings={...next.players.changelings,changelingSupply:fanFi.changelingApplyUpgrade(next.players.changelings.changelingSupply,cmd.type,curSlot,!!cmd.toSlot9)};
      }
    }
    if(who==='geologists' && building==='dwelling'){
      const origLand=s.board.find(x=>x.id===id).terrain;
      next.players.geologists={...next.players.geologists,rocks:fanFi.geologistsCover(next.players.geologists.rocks||[],origLand)};
    }
    next.board=s.board.map(h => h.id!==id ? h : {...h,terrain:targetTerrain||h.terrain,building,owner:building?who:null,...(builtPieceSlot?{pieceSlot:builtPieceSlot}:{})});
    const landLabel = landscapeRules.catalog[who]?.name || '特殊地形';
    const action = isLandscape?'放置'+landLabel:cmd.type==='selkies-river'?'河道建宅':cmd.type==='fi-volcano'?paymentText(m.payment)+'改为火山'+(building?'并建住宅':''):cmd.type==='transform' ? '用 '+spades+(who==='prospectors'?' 金铲改为':' 铲改为')+lands[cmd.terrain]+(building?'并建住宅':'') :
      cmd.type==='sandstorm'?(cmd.build?'沙暴改造并建住宅':'沙暴改为沙漠'):cmd.type==='swarm-trade'?'免费升级贸易站':
      cmd.type==='shipyard'?'升级船厂／市场':cmd.type==='stronghold'?'升级要塞':cmd.type==='witch-flight'?'飞行建宅':
      cmd.type==='sanctuary'?'升级圣所':cmd.type==='temple'?'升级神庙':cmd.type==='upgrade' ? '升级贸易站':'建造住宅';
    next.log.push(name+'在 '+id+' '+action+(m.bill.rangeVP?(who==='dwarves'?'（隧道）':'（飞毯）'):'')+'，支付 '+coinWorkerCost(coins,workers)+
      (m.bill.priests?'、'+m.bill.priests+' 祭司':'')+(m.bill.powerCost?'、'+m.bill.powerCost+' 魔力':'')+(m.bill.flightCoins?'，飞行学院得 2 钱币':'')+(vp?'，得 '+vp+' 分':'')+(m.bill.power?'，充 '+Math.min(m.bill.power,capacity(next.players[who]))+' 魔力':'')+'。');
    if(isLandscape){
      landscapeRules.onPlaced(next,who,landscapeAPI);
    }
    if(isUpgrade && who==='kingdom-of-ember'){
      next.players[who]={...next.players[who],bowls:charge(next.players[who],1)};
      if(next.board.some(h=>h.owner==='kingdom-of-ember' && h.building==='dwelling')){
        enqueueFan(next,{id:'kingdom-of-ember',kind:'ember-stack',target:'dwelling'});
      }
      next.log.push('余烬王国升级建筑，充 1 魔力'+(next.board.some(h=>h.owner==='kingdom-of-ember'&&h.building==='dwelling')?'并在住宅下叠放 1 枚火山片':'')+'。');
    }
    if(favorBuilding && who==='goblins'){
      next.players[who]={...next.players[who],treasures:Math.min(12,(next.players[who].treasures||0)+1)};
      next.log.push('哥布林建成'+(cmd.type==='temple'?'神庙':'圣所')+'，获得 1 枚宝藏。');
    }
    if(building==='trading-post' && who==='wisps'){
      const adj=geometry(next.board,next.bridges).get(id)||[];
      if(adj.some(h=>!h.owner && !h.soloCube && wheel.includes(h.terrain))){
        enqueueFan(next,{id:'wisps',kind:'wisps-spade',cell:id});
      }
    }
    if(cmd.type==='temple' && who==='ice-maidens' && landscapeRules.has(s,'ice-maidens')){
      const reach=buildReach(next,'ice-maidens',next.players['ice-maidens'].shipping+temporaryShipping(next,'ice-maidens'));
      if(next.board.some(h=>!h.owner && !h.soloCube && wheel.includes(h.terrain) && reach.has(h.id))){
        landscapeRules.enqueue(next,{id:'ice-maidens',kind:'ice-maidens-spade'});
      }
    }
    if(cmd.type==='stronghold'){
      if(who==='wasteland' && landscapeRules.canPlace(next,'wasteland',counts(next,'wasteland')) &&
         next.board.some(h=>h.terrain==='wasteland' && !h.owner && !h.soloCube)){
        landscapeRules.enqueue(next,{id:'wasteland',kind:'chaos-portal'});
      }
      if(who==='mermaids' && p.shipping<roster.catalog.mermaids.shipping.max){
        next.players[who].shipping=p.shipping+1;next.log.push('美人鱼要塞将航运免费升至 '+(p.shipping+1)+' 级，航运分已计入本次奖励。');
      }
      if(who==='alchemists'){
        next.players[who].bowls=charge(p,12);next.log.push('炼金术士要塞充 '+Math.min(12,capacity(p))+' 魔力。');
      }
      if(who==='dragonlords'){next.players[who].bowls=[p.bowls[0]+s.order.length,...p.bowls.slice(1)];next.log.push('龙领主要塞向第一碗加入 '+s.order.length+' 枚筹码。');}
      if(who==='children-of-the-wyrm'){
        const cur=next.players[who].bowls,total=cur[0]+cur[1]+cur[2]+(next.wyrmTokens?.length||0),restore=Math.max(0,12-total);
        if(restore>0){
          next.players[who]={...next.players[who],bowls:[cur[0]+restore,cur[1],cur[2]]};
          next.log.push('古龙之裔要塞将此前牺牲的 '+restore+' 枚筹码补回第一碗。');
        }
      }
      if(who==='dynion-geifr'){
        const addP=Math.min(2,priestSupply(next,'dynion-geifr'));
        if(addP>0){
          next.players[who]={...next.players[who],priests:next.players[who].priests+addP};
          next.log.push('山羊族要塞立即获得 '+addP+' 名祭司。');
        }
      }
      if(who==='wisps' && counts(next,'wisps').dwelling<8 && next.board.some(h=>h.terrain==='lakes' && !h.owner && !h.soloCube)){
        enqueueFan(next,{id:'wisps',kind:'wisps-dwelling'});
      }
      if(who==='kingdom-of-ember'){
        enqueueFan(next,{id:'kingdom-of-ember',kind:'ember-stack',target:'any'});
        enqueueFan(next,{id:'kingdom-of-ember',kind:'ember-stack',target:'any'});
      }
      if(who==='snow-shamans' && counts(next,'snow-shamans').dwelling<8 && fanFi.snowIceMasses(next,geometry).length>0){
        enqueueFan(next,{id:'snow-shamans',kind:'snow-shamans-dwelling',usedMasses:[]});
      }
      if(who==='riverwalkers')next.fiBridges=2;
      if(who==='darklings')next.darklingsConvert=true;
      if(who==='halflings')next.halflingWorks={remaining:3,used:[],homes:[],digging:true};
    }
    if (favorBuilding || (cmd.type==='stronghold' && (who==='auren'||who==='conspirators')))next.pendingFavor={cell:id,remaining:who==='wasteland'?2:1};
    if(s.fleet){
      if(cmd.type==='shipyard')applyYard(next,who);
      if(cmd.type==='stronghold' && who==='fakirs')freeShipping(next,who,true);
      if(cmd.type==='stronghold' && who==='mermaids' && p.shipping<next.players[who].shipping)next.players[who].vp+=roundPoints(s,'advance');
      if(building==='dwelling')next=seaDwelling(next,who,id,cmd.ship);
      else if(building==='landscape' && who==='darklings')next=fleet.townTrade(next,who,id);
    }
    if (building) next=discover(next,who);
    if (!neighbors.length) return advance(next);
    return offerAll(next,who,neighbors);
  }

  // Value the tile against this exercise's remaining builds and income, not full-game cult ranks.
  function favorValue(s,id,tileId,upgrading=false) {
    const p=s.players[id], costs=buildingEconomy[id], t=favorRules.catalog[tileId], n=counts(s,id);
    const incomeLeft=Math.min(2,futureRounds(s)), inc=income(s,id);
    const trades=n['trading-post']-Number(upgrading), workers=p.workers-(upgrading?costs.templeWorkers:0)+inc.workers*incomeLeft;
    const coins=p.coins-(upgrading?costs.templeCoins:0)+Math.max(0,inc.coins-(upgrading?2:0))*incomeLeft;
    const affordable=(c,w)=>Math.max(0,Math.min(c?coins/c:99,w?workers/w:99));
    const near=adjFor(s,id), home=homeOf(s,id);
    const open=s.board.filter(h=>!h.owner && h.terrain!=='river' && steps(h.terrain,home)<=1 && near.get(h.id).some(a=>a.owner===id)).length;
    const huts=Math.min(open,8-n.dwelling,affordable(costs.houseCoins,costs.houseWorkers),incomeLeft?3:2);
    const posts=Math.min(n.dwelling+.4*huts,4-trades,affordable(costs.tradeCoins,costs.tradeWorkers),incomeLeft?2:1);
    const projected=favorRules.advanceCult(p,t.element,t.steps,charge,cap(s,id,t.element));
    let value=(capacity(p)-capacity(projected))*.55+cultRankingGain(s,id,t.element,projected.cult[t.element])+(id==='conspirators'?1.2:0);
    if(tileId==='favor-fire-2')value+=townRules.townValue(s,id,{type:'favor',id:tileId},near);
    if (tileId==='favor-earth-1') value+=huts*3.2;
    if (tileId==='favor-water-1') value+=posts*3.6;
    if (tileId==='favor-air-1') value+=([0,2,3,3,4][trades]*(1+incomeLeft)+Math.min(1,posts))*2.3;
    if (tileId==='favor-earth-2') value+=incomeLeft*2.2;
    if (tileId==='favor-fire-1') value+=incomeLeft*2;
    if (tileId==='favor-air-2') value+=incomeLeft*Math.min(4,capacity(p))*.55;
    if (tileId==='favor-water-2') value+=incomeLeft*.9;
    if(s.fleet){
      if(tileId==='ms-f-earth')value+=(futureRounds(s)+1)*Math.min(3,boatCount(s,id)+Number(!!s.fleet.docks[id]));
      if(tileId==='ms-f-water')value+=incomeLeft*(s.fleet.docks[id]?3:1);
      if(tileId==='ms-f-air')value+=Math.min(5,2+Math.floor(markerCount(s,id)/3))*(markerCount(s,id)?1+incomeLeft:incomeLeft*.5);
      if(tileId==='ms-f-fire')value+=2+(shipVP(id,s.players[id].shipping+1)||0);
    }
    return value;
  }
  function specialValue(s,cmd) {
    const id=s.active,p=s.players[id];
    if(cmd.type==='stronghold'){
      const next=dispatch(s,cmd,id), cost=strongholds[id], remaining=futureRounds(s)+1;
      const before=income(s,id), after=income(next,id);
      const econ=Math.min(2,futureRounds(s))*((after.coins-before.coins)*.45+(after.power-before.power)*.45+(after.workers-before.workers)*1.0);
      const open=s.board.filter(h=>h.terrain==='forest' && !h.owner).length;
      const benefit=id==='desert'?Math.min(remaining,s.board.filter(h=>!h.owner && h.terrain!=='river' && h.terrain!=='desert' && geometry(s.board).get(h.id).some(n=>n.owner===id)).length)*3.8:
        id==='lakes'?Math.min(remaining,counts(s,id).dwelling,5-counts(s,id)['trading-post'])*(4+roundPoints(s,'trading-post',1,id)):
        id==='wasteland'?remaining:id==='engineers'?3*remaining*bridgePassPoints(next,id):id==='cultists'?21:
        id==='auren'?Math.max(0,...favorRules.available(next,id).map(t=>favorValue(next,id,t)))+remaining*1.5:
        id==='dwarves'?remaining*1.2:id==='fakirs'?remaining*2.4:id==='halflings'?11+3*roundPoints(s,'spade',1,id):
        id==='darklings'?4:id==='giants'?remaining*3:id==='alchemists'?6+remaining*2:id==='mermaids'?(shipVP(id,p.shipping+1)||0)*3+remaining:
        id==='ice-maidens'?remaining*(1+3*counts(s,id).temple):id==='dragonlords'?3*s.order.length:id==='yetis'?2.8*remaining:
        id==='acolytes'?remaining*(1+p.priests):id==='shapeshifters'?remaining*1.5:id==='riverwalkers'?Math.min(2,openSites(s).length)*3:
        id==='architects'?remaining*3.5:id==='archivists'?remaining*4.5:id==='chash-dallah'?remaining*2.5:
        id==='children-of-the-wyrm'?remaining*3.5+(12-(p.bowls[0]+p.bowls[1]+p.bowls[2]))*1.2:
        id==='conspirators'?Math.max(0,...favorRules.available(next,id).map(t=>favorValue(next,id,t)))+2+remaining*1.5:
        id==='djinn'?remaining*Object.values(s.cultOrders).flat().filter(x=>x==='djinn').length*2.5:
        id==='dynion-geifr'?4.5+remaining*2:id==='enlightened'?remaining*4.5:id==='goblins'?remaining*3:
        id==='prospectors'?remaining*2.5:id==='time-travelers'?remaining*3.5:id==='treasurers'?remaining*5:id==='wisps'?27:
        id==='selkies'?remaining*3.8:id==='snow-shamans'?Math.min(8-counts(s,id).dwelling,fanFi.snowIceMasses(s,geometry).length)*(5+2*roundPoints(s,'dwelling',1,id)):
        id==='firewalkers'?remaining*Math.max(2,fanFi.firewalkersPassVp(s,geometry)):id==='kingdom-of-ember'?7+remaining*2.5:
        id==='geologists'?remaining*2:id==='changelings'?remaining*2:
        Math.min(open,8-counts(s,id).dwelling,remaining)*(4.8+2*favorRules.buildPoints(p,'dwelling'));
      return 3*roundPoints(s,'stronghold',1,id)+econ+benefit+townRules.townValue(s,id,cmd,adjFor(s,id))-cost.coins*.26-cost.workers*.65-(cost.priestsCost||0)*1.6;
    }
    if (cmd.type==='favor-action' || cmd.type==='auren-cult' || cmd.type==='cultists-cult') {
      const el=cmd.element||cmd.id,next=favorRules.advanceCult(p,el,cmd.type==='auren-cult'?2:1,charge,cap(s,id,el));
      return (capacity(p)-capacity(next))*.75+(futureRounds(s)?.12:.03)+cultRankingGain(s,id,el,next.cult[el]);
    }
    if (cmd.type==='sanctuary') {
      // Council choices depend on the paid board: the old temple is back in supply
      // and a three-building town may already exist before its favor is chosen.
      const next=dispatch(s,cmd,id), cost=buildingEconomy[id];
      const ranks=favorRules.available(next,id).map(t=>favorValue(next,id,t)).sort((a,b)=>b-a);
      const before=income(s,id), after=income(next,id);
      const economy=Math.min(2,futureRounds(s))*((after.priests-before.priests)*1.6+(after.power-before.power)*.45);
      return 3*roundPoints(s,'sanctuary',1,id)+(ranks[0]||0)+(id==='wasteland'?(ranks[1]||0)*.65:0)+(id==='goblins'?2.5:0)+economy+
        townRules.townValue(s,id,cmd,adjFor(s,id))-cost.sanctuaryCoins*.26-cost.sanctuaryWorkers*.65-(cost.sanctuaryPriestsCost||0)*1.6;
    }
    if (cmd.type==='temple') {
      const ranks=favorRules.available(s,id).map(t=>favorValue(s,id,t,true)).sort((a,b)=>b-a);
      const cost=buildingEconomy[id];
      const passLoss=favorRules.passPoints(p,counts(s,id)['trading-post'])-favorRules.passPoints(p,counts(s,id)['trading-post']-1);
      return 3*roundPoints(s,'temple',1,id)+(ranks[0]||0)+(id==='wasteland'?(ranks[1]||0)*.65:0)+(id==='goblins'?2.5:0)+
        (futureRounds(s) && id==='engineers' && counts(s,id).temple===1 ? .8:0)-cost.templeCoins*.26-cost.templeWorkers*.65-(cost.templePriestsCost||0)*1.6-passLoss*3;
    }
    return 0;
  }
  function shippingValue(s) {
    const id=s.active,p=s.players[id], option=shippingOption(s,id);
    if(!option?.legal) return 0;
    const before=shippingReach(s,id), after=shippingReach(s,id,option.level+temporaryShipping(s,id)), home=homeOf(s,id);
    let homes=0, easyLand=0;
    for(const h of s.board) if(!h.owner && after.has(h.id) && !before.has(h.id)) {
      if(h.terrain===home) homes++;
      else if(steps(h.terrain,home)===1) easyLand++;
    }
    const canBuild=p.coins-option.coins>=buildingEconomy[id].houseCoins && p.workers>=buildingEconomy[id].houseWorkers;
    return 3*option.vp+Math.min(homes,2)*(canBuild?2:0.5)+Math.min(easyLand,2)*0.5-(canBuild?0:1);
  }
  function digValue(s) {
    const id=s.active,p=s.players[id], option=digOption(s,id);
    if(!option?.legal) return 0;
    const cost=buildingEconomy[id], reach=shippingReach(s,id), home=homeOf(s,id);
    const inc=futureRounds(s)?income(s,id):{workers:0,coins:0};
    const workers=p.workers-option.workers+inc.workers-cost.houseWorkers;
    let savings=0;
    if(p.coins-option.coins+inc.coins>=cost.houseCoins && counts(s,id).dwelling<8) {
      for(const h of s.board) if(!h.owner && reach.has(h.id)) {
        const n=steps(h.terrain,home);
        if(workers>=n*option.nextRate) savings=Math.max(savings,n);
      }
    }
    return 2*option.vp+savings*0.9-(futureRounds(s) && p.coins-option.coins<cost.houseCoins?1.5:0);
  }
  function legacyComputer(s,difficulty='standard') {
    if (s.phase==='done') return null;
    if (s.phase==='after') return {type:'finish'};
    const list=moves(s), id=actor(s);
    if (s.phase==='offer') {
      if(s.offer.campCoin && (!s.offer.amount || s.offer.cost>=2))return list.find(o=>o.cmd.accept==='coin').cmd;
      return (difficulty==='easy' || !s.offer.cost ? list[0] : list.at(-1)).cmd;
    }
    if(s.phase==='fan-choice'){
      if(difficulty==='easy')return list[0].cmd;
      const job=s.fanJobs?.[0],p=s.players[id];
      if(job?.kind==='treasurers-deposit'){
        const full=p.passed||job.resumeNextRound;
        const keepC=full?0:(s.round===1?6:8),keepW=full?0:(s.round===1?3:4),keepP=full?0:1;
        const wantC=Math.max(0,p.coins-keepC),wantW=Math.max(0,p.workers-keepW),wantP=Math.max(0,p.priests-keepP);
        const rankT=o=>{
          const {coins:c=0,workers:w=0,priests:pr=0}=o.cmd;
          return -Math.abs(c-Math.min(job.coins||0,wantC))*1.2-Math.abs(w-Math.min(job.workers||0,wantW))*2.0-Math.abs(pr-Math.min(job.priests||0,wantP))*2.5;
        };
        return list.reduce((a,b)=>rankT(b)>rankT(a)?b:a).cmd;
      }
      const rankFan=o=>{
        const c=o.cmd;
        if(c.type==='fan-skip')return 0;
        if(c.type==='fan-wisps-spade')return c.terrain==='lakes'?6:steps(c.terrain,'lakes')<steps(s.board.find(h=>h.id===c.id).terrain,'lakes')?2.5:-1;
        if(c.type==='fan-wisps-dwelling'){
          const adj=geometry(s.board,s.bridges).get(c.id);
          return 4+adj.filter(x=>x.owner&&x.owner!==id).length*2+adj.filter(x=>x.owner===id).length*1.5;
        }
        if(c.type==='fan-wyrm-second'){
          const raw=geometry(s.board).get(c.id);
          return (c.bowl===0?2.5:c.bowl===1?1.5:-0.5)+raw.filter(x=>x.owner&&x.owner!==id).length*1.2+raw.filter(x=>x.owner===id).length*1.5;
        }
        if(c.type==='fan-atlanteans-10'){
          const top=c.summit?c.summit.split(','):[];
          return top.reduce((sum,el)=>sum+cultRankingGain(s,id,el,10),1);
        }
        if(c.type==='fan-snow-dwelling'){
          const adj=geometry(s.board,s.bridges).get(c.id);
          return 4+adj.filter(x=>x.owner&&x.owner!==id).length*2+adj.filter(x=>x.owner===id).length*1.5;
        }
        if(c.type==='fan-ember-stack'){
          const h=s.board.find(x=>x.id===c.id);
          const openAdj=geometry(s.board).get(c.id).filter(x=>!x.owner&&x.terrain!=='volcano').length;
          return openAdj*2+(h.building==='dwelling'?1.5:2.2)-fanFi.emberStackAt(s,c.id)*.4;
        }
        if(c.type==='ember-lava-step'){
          const adj=geometry(s.board).get(c.to);
          return 3+adj.filter(x=>x.owner===id).length*1.8+adj.filter(x=>x.owner&&x.owner!==id).length;
        }
        if(c.type==='fan-ember-stop')return 2.5;
        if(c.type==='fan-ember-bridge')return 5;
        if(c.type==='fan-geologists-rock'){
          const up={...p,rocks:c.mode==='add'?fanFi.geologistsCover(p.rocks||[],c.terrain):(p.rocks||[]).filter(t=>t!==c.terrain)};
          const reach=shippingReach(s,'geologists');
          const buildable=new Set(fanFi.geologistsBuildable(up));
          return 1+s.board.filter(h=>!h.owner&&buildable.has(h.terrain)&&reach.has(h.id)).length*2;
        }
        return 1;
      };
      return list.reduce((a,b)=>rankFan(b)>rankFan(a)?b:a).cmd;
    }
    if(s.phase==='landscape-choice'){
      if(difficulty==='easy')return list[0].cmd;
      const rankChoice=o=>{
        const c=o.cmd,p=s.players[id];
        if(c.type==='landscape-witches')return c.reward==='vp'?5:
          (capacity(p)-capacity(advanceCultFor(s,id,p,c.element,3)))*.7+2*cultRankingGain(s,id,c.element,Math.min(cap(s,id,c.element),p.cult[c.element]+3));
        if(c.type==='landscape-alchemists')return (c.ship?4:0)+(c.dig?5:0);
        if(c.type==='landscape-giants')return c.take?8:0;
        if(c.type==='landscape-yetis')return c.count*3;
        if(c.type==='landscape-polestar'){
          const reach=shippingReach(s,id);
          return s.board.filter(h=>!h.owner&&h.terrain===c.terrain&&reach.has(h.id)).length*2;
        }
        if(c.type==='landscape-chaos'){
          const adj=geometry(s.board,s.bridges).get(c.id);
          return 3+adj.filter(x=>x.owner===id).length*3+adj.filter(x=>x.owner&&x.owner!==id).length;
        }
        if(c.type==='landscape-ice-spade')return c.terrain==='ice'?5:2;
        return 1;
      };
      return list.reduce((a,b)=>rankChoice(b)>rankChoice(a)?b:a).cmd;
    }
    if(s.phase==='fi-benefit')return list[0].cmd;
    if(s.phase==='fi-choice'){
      const p=s.players.riverwalkers;
      if(difficulty==='easy')return (p.unlocked.length<3&&list.find(o=>o.cmd.type==='fi-unlock')||list[0]).cmd;
      const reach=fi.riverReach(s.board,id,p.shipping+temporaryShipping(s,id));
      const score=o=>o.cmd.type==='fi-priest'?(p.priests?1:2):o.cmd.type==='fi-unlock'?
        s.board.filter(h=>!h.owner&&h.terrain===o.cmd.terrain&&reach.has(h.id)).length*2.5+Math.max(0,3-p.unlocked.length)-o.cost*.5:-1;
      return list.reduce((a,b)=>score(b)>score(a)?b:a).cmd;
    }
    if(s.phase==='darklings-convert')return list.at(-1).cmd;
    if(s.phase==='halfling-works'){
      const value=o=>o.cmd.type==='halfling-build'?7:o.cmd.type==='halfling-finish'?0:
        o.cmd.count*(1+roundPoints(s,'spade',1,id))+(o.cmd.terrain==='plains'?5:0);
      return list.reduce((a,b)=>value(b)>value(a)?b:a).cmd;
    }
    if(s.phase==='cultists-reward')return difficulty==='easy'?list[0].cmd:
      list.reduce((a,b)=>specialValue(s,b.cmd)>specialValue(s,a.cmd)?b:a).cmd;
    if (s.phase==='town') {
      const tiles=list.filter(o=>o.cmd.type==='town'),api=townAPIFor(s,id);
      if(difficulty==='easy')return tiles.find(o=>o.cmd.id==='town-priest')?.cmd || tiles[0].cmd;
      return tiles.reduce((a,b)=>townRules.rankReward(s,id,b.cmd,api)>townRules.rankReward(s,id,a.cmd,api)?b:a).cmd;
    }
    if (s.phase==='favor') {
      if (difficulty==='easy') return list.find(o=>o.cmd.id==='favor-earth-1')?.cmd || list[0].cmd;
      return list.filter(o=>o.cmd.type==='favor').reduce((a,b)=>favorValue(s,id,b.cmd.id)>favorValue(s,id,a.cmd.id)?b:a).cmd;
    }
    if(!list.length)return economicMoves(s,false).find(o=>o.kind==='power' && o.legal)?.cmd ||
      cultOptions(s)[0]?.cmd || spatial(s).filter(o=>o.legal).flatMap(o=>plans(s,o.id))[0]?.cmd;
    if (difficulty==='easy') {
      const rank=m => m.cmd.type.startsWith('sea-')||m.cmd.type==='shipyard'?Math.min(6.1,seaValue(s,m)):m.cmd.type==='swarm-trade'?7:m.cmd.type==='sandstorm' && m.cmd.build?6.2:m.cmd.type==='witch-flight'?7:m.cmd.type==='build'?6:m.cmd.type==='upgrade'?5:m.cmd.build?4:m.cmd.type==='stronghold'?3.6:m.cmd.type==='temple'?3.5:
        m.cmd.type==='sanctuary'?3.4:m.cmd.type==='favor-action'||m.cmd.type==='bonus-cult'||m.cmd.type==='auren-cult'?3:m.cmd.type==='dig-rate'?2.7:m.cmd.type==='shipping'?2.5:m.cmd.type==='pass'?2:1;
      return list.reduce((a,b) => rank(b)>rank(a)?b:a).cmd;
    }
    // Value the first-round income change and discounted future upgrades, not just the current tile.
    const geo=adjFor(s,id), home=homeOf(s,id);
    const edge=s.fireIce&&geometry(s.board),own=s.fireIce?s.board.filter(h=>h.owner===id):[];
    const shapeValue=site=>{
      const t=s.fireIce?.final;if(!site||!t)return 0;
      if(t==='outposts')return edge.get(site.id).length<6?2.2:0;
      if(t==='settlements')return geo.get(site.id).some(h=>h.owner===id)?0:2;
      if(t==='distance')return Math.min(2.4,.25*Math.max(0,...own.map(h=>Math.max(Math.abs(site.q-h.q),Math.abs(site.r-h.r),Math.abs(site.q+site.r-h.q-h.r)))));
      return 0;
    };
    const score = m => {
      if(m.cmd.type==='river-town')return 10;
      if(m.cmd.type.startsWith('sea-')||m.cmd.type==='shipyard')return seaValue(s,m);
      if(m.cmd.type==='double-turn')return -1;
      if(m.cmd.type==='architects-move-bridge')return 9;
      if(m.cmd.type==='chash-track')return 2.5*m.vp+futureRounds(s)*2.4-2;
      if(m.cmd.type==='wyrm-river')return m.cmd.bowl===0?6.5:m.cmd.bowl===1?4.5:1.5;
      if(m.cmd.type==='conspirators-swap')return favorValue(s,id,m.cmd.take)-favorValue(s,id,m.cmd.give)+0.5;
      if(m.cmd.type==='djinn-swap'){
        const p=s.players[id],va=p.cult[m.cmd.a],vb=p.cult[m.cmd.b];
        if(va===vb)return -5;
        return 1.5*(cultRankingGain(s,id,m.cmd.a,vb)+cultRankingGain(s,id,m.cmd.b,va))-2.5;
      }
      if(m.cmd.type==='enlightened-power')return Math.min(4,capacity(s.players[id]))*1.4;
      if(m.cmd.type==='goblin-treasure'){
        const cnt=counts(s,'goblins'),p=s.players[id];
        if(m.cmd.kind==='dwellings')return Math.min(cnt.dwelling,capacity(p))*.9-1.5;
        if(m.cmd.kind==='trading-posts')return cnt['trading-post']*1.3-1.5;
        if(m.cmd.kind==='temples')return cnt.temple*2.1-1.5;
        return (cnt.stronghold+2*cnt.sanctuary)*1.2-1.5;
      }
      if(m.cmd.type==='prospectors-coins')return m.gainCoins*0.95;
      if(m.cmd.type==='time-travelers-power')return m.cmd.count*1.6;
      if(m.cmd.type==='geologists-rock'){
        const p=s.players[id],up={...p,rocks:m.cmd.mode==='add'?fanFi.geologistsCover(p.rocks||[],m.cmd.terrain):(p.rocks||[]).filter(t=>t!==m.cmd.terrain)};
        const reach=shippingReach(s,'geologists'),oldSet=new Set(fanFi.geologistsBuildable(p)),newSet=new Set(fanFi.geologistsBuildable(up));
        const delta=s.board.filter(h=>!h.owner&&newSet.has(h.terrain)&&reach.has(h.id)).length-s.board.filter(h=>!h.owner&&oldSet.has(h.terrain)&&reach.has(h.id)).length;
        return delta*2.5-0.5;
      }
      if(m.cmd.type==='ember-lava-start'){
        const toHex=s.board.find(h=>h.id===m.cmd.to),adj=geometry(s.board).get(m.cmd.to);
        return 5.5+adj.filter(x=>x.owner===id).length*1.5+(toHex?.terrain==='river'?1.5:0);
      }
      if(m.cmd.type==='fi-shift'){
        const reach=shippingReach(s,id);
        const sites=t=>s.board.filter(h=>!h.owner&&h.terrain===t&&reach.has(h.id)).length;
        return sites(m.cmd.terrain)>sites(homeOf(s,id))?2-(m.payment.remove?1:0):-2;
      }
      if (m.cmd.type==='pass') return 0;
      if (m.cmd.type==='shipping') return shippingValue(s);
      if (m.cmd.type==='dig-rate') return digValue(s);
      if (m.cmd.type==='bonus-cult') {
        const el=m.cmd.element,next=favorRules.advanceCult(s.players[id],el,1,charge,cap(s,id,el));
        return .5+capacity(s.players[id])-capacity(next)+2*cultRankingGain(s,id,el,next.cult[el]);
      }
      if (m.cmd.type==='temple' || m.cmd.type==='sanctuary' || m.cmd.type==='stronghold' || m.cmd.type==='favor-action' || m.cmd.type==='auren-cult') return specialValue(s,m.cmd);
      if (!m.bill) return 0;
      const {coins,workers,vp,neighbors,near}=m.bill;
      const isLand=!!m.cmd.landscape||m.cmd.type==='landscape-place';
      const hut=m.cmd.type==='build'||m.cmd.type==='selkies-river'||m.cmd.type==='witch-flight'||m.cmd.build||isLand, trade=m.cmd.type==='upgrade'||m.cmd.type==='swarm-trade';
      const surrounds=geo.get(m.cell);
      const frontier=hut ? surrounds.filter(h => !h.owner && h.terrain===home &&
        !geo.get(h.id).some(x => x.owner===id)).length : 0;
      const benefit=trade?(futureRounds(s)?2.1:0):isLand?5.2+(id==='giants'&&s.players[id].digRate>1?6:id==='yetis'?3.5:0):hut?(futureRounds(s)?4.2:1):0;
      const paymentCost=m.payment?.vpCost?m.payment.vpCost*1.05:m.payment?.remove?m.payment.remove.reduce((sum,x,i)=>sum+x*(.35+i*.6),0):m.payment?.element?m.payment.cost*.35:(m.bill.powerCost||0)*.55+(m.bill.burn||0)*1.2;
      const threat=neighbors.reduce((n,o) => n+(o.cost===0?.35:.1),0);
      return 4*vp+benefit+frontier*.6+(hut && near?1.1:0)+(hut && s.fireIce?shapeValue(s.board.find(h=>h.id===m.cell)):0)-coins*.17-workers*.47-(m.bill.priests||0)*1.4-threat-paymentCost+
        townRules.townValue(s,id,m.cmd,geo)+(hut?bridgeBuildValue(s,id,m.cell):0);
    };
    return list.reduce((best,m) => score(m)>score(best)?m:best).cmd;
  }
  function cultRankingGain(s,id,element,to){
    if(!sixRounds(s))return 0;
    const values=Object.fromEntries(s.order.map(who=>[who,s.players[who].cult[element]]));
    const old=finalRules.awards(values,[8,4,2])[id];
    values[id]=to;
    return (finalRules.awards(values,[8,4,2])[id]-old)/(1+.25*futureRounds(s));
  }
  function pendingPassPoints(s, id) {
    const p = s?.players?.[id];
    if (!p || p.passed || s.phase === 'done' || s.setup || s.fiSetup) return 0;
    if (s.solo?.bot === id) {
      if (!s.solo.full) return 0;
      const tileId = s.roundTiles?.[s.round - 1];
      const f = s.solo.roundFaces?.[s.round - 1] || s.solo.settings?.faces?.[s.round] || soloPieces().roundFace(tileId, s.round);
      return Number.isInteger(f?.vp) ? soloRules().passPoints(s, f.vp) : 0;
    }
    const n = counts(s, id);
    const passVP = Array.isArray(p.favors) ? favorRules.passPoints(p, n['trading-post']) : 0;
    const bridges = s.strongholdsEnabled ? bridgePassPoints(s, id) : 0;
    const iceVP = s.fireIce ? fi.passVp(id, n) : 0;
    const djinnVP = djinnPassVp(s, id);
    const fwVP = id === 'firewalkers' && n.stronghold ? fanFi.firewalkersPassVp(s, geometry) : 0;
    const scrollVP = s.bonus ? scrollPass(s, id) : 0;
    return passVP + bridges + iceVP + djinnVP + fwVP + scrollVP;
  }

  function projectFinalScore(s) {
    if (!s || !Array.isArray(s.order) || !s.players) return null;
    if (s.finalScore) {
      const seats = Object.fromEntries(s.order.map(id => {
        const f = s.finalScore.seats[id];
        const cultTotal = Object.values(f.cults || {}).reduce((a, b) => a + b, 0);
        return [id, { ...f, cultTotal, fireIce: f.fireIce || 0, soloEnd: 0, pendingPass: 0 }];
      }));
      return {
        isFinal: true,
        sixRounds: true,
        extraTile: s.finalScore.fireIce?.tile || null,
        extraValues: s.finalScore.fireIce?.values || null,
        seats,
        ranked: s.order.slice().sort((a, b) => seats[b].total - seats[a].total),
        leaders: s.finalScore.winners.slice(),
      };
    }
    if (!sixRounds(s)) {
      const snap = { ...s, phase: 'done' };
      const seats = Object.fromEntries(s.order.map(id => {
        const p = s.players[id];
        const size = finalRules.largest(snap, id, shippingReach);
        const pendingPass = pendingPassPoints(s, id);
        return [id, { base: p.vp, size, area: 0, cults: { fire: 0, water: 0, earth: 0, air: 0 }, cultTotal: 0, coinValue: 0, resources: 0, fireIce: 0, soloEnd: 0, pendingPass, total: p.vp }];
      }));
      const high = Math.max(...s.order.map(id => seats[id].total));
      return {
        isFinal: false,
        sixRounds: false,
        extraTile: null,
        extraValues: null,
        seats,
        ranked: s.order.slice().sort((a, b) => seats[b].total - seats[a].total),
        leaders: s.order.filter(id => seats[id].total === high),
      };
    }
    const snap = s.phase === 'done' ? s : { ...s, phase: 'done' };
    const baseLedger = finalRules.score(snap, shippingReach);
    const soloBot = s.solo?.bot || null;
    const soloExtra = (s.solo?.full && soloBot) ? (soloRules().endPoints(s) || 0) : 0;

    let extra = null;
    if (s.fireIce && s.fireIce.final && s.fireIce.final !== 'none' && s.fireIce.final !== 'random') {
      extra = s.fireIce.final === 'trade-markers'
        ? seaCards.tradeFinal(s, id => markerCount(s, id))
        : fiOptions.score(snap, s.fireIce.final, shippingReach, geometry);
      if (s.solo?.full && soloBot && extra) {
        const measure = tile => tile === extra.tile ? extra.values[soloBot] : fiOptions.score(snap, tile, shippingReach, geometry).values[soloBot];
        const values = { ...extra.values, [soloBot]: soloPieces().fireFinalValue(extra.tile, measure('distance'), measure('settlements')) };
        extra = { ...extra, values, awards: finalRules.awards(values, [18, 12, 6]) };
      }
    }

    const seats = Object.fromEntries(s.order.map(id => {
      const row = baseLedger.seats[id];
      const isAutoma = soloBot === id;
      const resources = isAutoma ? 0 : row.resources;
      const soloEnd = isAutoma ? soloExtra : 0;
      const fireIceVp = extra ? (extra.awards[id] || 0) : 0;
      const cultTotal = Object.values(row.cults).reduce((a, b) => a + b, 0);
      const total = row.base + row.area + cultTotal + resources + fireIceVp + soloEnd;
      const pendingPass = pendingPassPoints(s, id);
      return [id, {
        base: row.base,
        size: row.size,
        area: row.area,
        cults: row.cults,
        cultTotal,
        coinValue: isAutoma ? 0 : row.coinValue,
        resources,
        fireIce: fireIceVp,
        soloEnd,
        pendingPass,
        total,
      }];
    }));
    const high = Math.max(...s.order.map(id => seats[id].total));
    return {
      isFinal: false,
      sixRounds: true,
      extraTile: extra?.tile || null,
      extraValues: extra?.values || null,
      seats,
      ranked: s.order.slice().sort((a, b) => seats[b].total - seats[a].total),
      leaders: s.order.filter(id => seats[id].total === high),
    };
  }

  const difficulties=Object.freeze(['easy','standard','hard']);
  const hardRanks=new WeakMap();
  function scoreBoard(s,id){
    if(!sixRounds(s))return {area:0,size:0,extra:0,extraValue:0};
    if(!hardRanks.has(s)){
      const finalPosition=s.phase==='done'?s:{...s,phase:'done'};
      const ledger=s.finalScore||finalRules.score(finalPosition,shippingReach);
      const tile=s.fireIce?.final;
      const extra=ledger.fireIce||(!tile||tile==='none'?null:tile==='trade-markers'?
        seaCards.tradeFinal(s,who=>markerCount(s,who)):fiOptions.score(finalPosition,tile,shippingReach,geometry));
      hardRanks.set(s,Object.fromEntries(s.order.map(who=>[who,{area:ledger.seats[who].area,size:ledger.seats[who].size,
        extra:extra?.awards[who]||0,extraValue:extra?.values[who]||0}])));
    }
    return hardRanks.get(s)[id];
  }
  const hardAPI=Object.freeze({actor,moves,economicMoves,cultOptions,spatial,plans,dispatch,income,futureRounds,roundPoints,homeOf,buildReach,geometry,favorValue,scoreBoard});
  function computer(s,difficulty='standard') {
    if(s.solo){if(s.phase==='done')return null;if(actor(s)===s.solo.bot)return {type:'solo-turn'};}
    if(difficulty==='hard'){
      if(s.phase==='done')return null;
      const hard=typeof module==='object'&&module.exports?require('./hard-bot.js'):globalThis.FrontierHardBot;
      return hard.choose(s,computer(s,'standard'),hardAPI);
    }
    if(s.phase.startsWith('sea-'))return seaComputer(s,difficulty);
    if(s.fiSetup){
      const opts=setupChoices(s);
      const value=o=>s.phase==='fi-favor'?(o.cmd.id==='favor-earth-1'?5:1):
        s.phase==='fi-djinn-cult'?(o.cmd.id==='earth'?4:o.cmd.id==='water'?3:2):
        s.board.filter(h=>h.terrain===o.cmd.id&&geometry(s.board).get(h.id).some(x=>x.terrain==='river')).length;
      return (difficulty==='easy'?opts[0]:opts.reduce((a,b)=>value(b)>value(a)?b:a)).cmd;
    }
    if(s.setup && s.phase==='setup-town')return legacyComputer({...s,setup:null,phase:'town'},difficulty);
    if(s.setup && s.fleet && s.phase==='setup-dwelling' && !s.board.some(h=>h.owner===s.active && geometry(s.board).get(h.id).some(r=>r.terrain==='river'))){
      const coastal=setupChoices(s).filter(o=>geometry(s.board).get(o.cell).some(r=>r.terrain==='river'));
      if(coastal.length)return powerBot.classicChoice(s,difficulty,coastal,s.active);
    }
    if(s.setup)return powerBot.classicChoice(s,difficulty,setupChoices(s),s.active);
    if(s.phase==='fi-choice'||s.phase==='fi-benefit'||s.phase==='landscape-choice'||s.phase==='fan-choice')return legacyComputer(s,difficulty);
    const rivers=riverMoves(s);if(rivers.length)return rivers[0].cmd;
    if(s.phase==='cult-spade'){
      const available=moves(s),home=homeOf(s,s.active);
      if(volcanic(s.active)||s.active==='riverwalkers'||s.active==='prospectors'||s.active==='geologists')return available[0].cmd;
      if(difficulty==='easy')return available[0].cmd;
      // A free transformation should move toward a buildable home, not spend a spade for its own sake.
      const gain=o=>o.cell?steps(s.board.find(h=>h.id===o.cell).terrain,home)-steps(o.cmd.terrain,home)+(o.cmd.terrain===home?.25:0):0;
      return available.reduce((a,b)=>gain(b)>gain(a)?b:a,available.at(-1)).cmd;
    }
    const legacy=legacyComputer(s,difficulty);
    const chosen=s.fleet && (legacy?.type.startsWith('sea-')||legacy?.type==='shipyard')?legacy:powerBot ? powerBot.choose(s,difficulty,legacy,{economy,actor,options,dispatch,spatial,plans,mapOptions,cultOptions,priestSupply,shippingValue,digValue,bridgePassPoints,bridgeBuildValue,roundPoints,futureRounds,cultRankingGain,
      townValue:(position,who,cmd)=>townRules.townValue(position,who,cmd,adjFor(position,who)),
      homeTerrain:homeOf(s,actor(s)),terrainSteps:steps,transformSteps,rangePayment,spadeBonus,specialValue,
      favorPoints:(position,building)=>favorRules.buildPoints(position.players[position.active],building)}) : legacy;
    if(s.phase==='action' && s.fullStrongholds && s.active==='wasteland' && !s.players.wasteland.strongholdUsed &&
      !['pass','convert','burn','enlightened-token','firewalkers-pyro'].includes(chosen.type) && moves(s).some(m=>m.cmd.type==='double-turn'))return {type:'double-turn'};
    if(chosen?.type==='pass' && (futureRounds(s)>0 && s.bonus || s.active==='snow-shamans'))return powerBot.classicChoice(s,difficulty,moves(s).filter(o=>o.cmd.type==='pass'),s.active);
    return chosen;
  }
  function mapOptions(s) {return moves(s).map(({cmd,label,cell,detail})=>({cmd,label,cell,detail}));}
  const usesV25=s=>!!(s.landscapes||s.fanFactions||s.order.some(isFan)||s.customMap||(s.scenario===fireIce&&['lakes','fjords'].includes(s.fireIce?.map)));
  const baseV25Settings=s=>({...(s.customMap?{map:s.customMap}:{}),...(s.landscapes?{landscapes:true}:{}),...((s.fanFactions||s.order.some(isFan))?{fanFactions:true}:{}),...(s.djinnCult?{djinnCult:s.djinnCult}:{})});
  function rulesVersion(s) {
    const first=s.players[s.order[0]];
    if(s.scenario==='solo-box')return s.solo.version===24?24:23;
    if(s.scenario==='solo-simpletons')return 22;
    if(usesV25(s))return 25;
    if(atSea(s.scenario))return 21;
    if(s.scenario===fireIce)return 20;
    if(s.edition!==undefined){
      if(s.scenario!==drawn || !editions.includes(s.edition))throw Error('局面版次无效。');
      return 19;
    }
    return s.scenario===drawn?drawVersion(s.order):s.scenario===classic?13:s.fullStrongholds===true?12:s.strongholdsEnabled===true?11:s.sanctuariesEnabled===true?10:Number.isInteger(first.digRate)?9:Number.isInteger(first.shipping)?8:Array.isArray(s.towns)?7:6;
  }
  function drawVersion(order){return order.includes('mermaids')?18:order.some(id=>earthSeats.includes(id))?17:order.some(id=>rangeSeats.includes(id))?16:order.some(id=>newSeats.includes(id))?15:14;}
  function startAtVersion(order,version,mode=scenario,seed,edition,settings) {
    const start=initial(order,mode,seed,edition,settings);
    if(version<12){
      delete start.fullStrongholds;delete start.doubleRemaining;
      for(const p of Object.values(start.players))delete p.strongholdUsed;
    }
    if(version<11){
      delete start.strongholdsEnabled;
      if(start.players.witches)delete start.players.witches.flightUsed;
    }
    if(version<10)delete start.sanctuariesEnabled;
    if(version<7)start.towns=null;
    for(const p of Object.values(start.players)) {
      if(version<8)delete p.shipping;
      if(version<9)delete p.digRate;
    }
    return start;
  }
  function replayStart(s) {
    if(s.solo?.full)return initialSoloTable(s.solo.settings,rulesVersion(s));
    if(s.solo)return initialSolo(s.order[0],s.seed,s.solo.level);
    if(isDraw(s.scenario) && !drawRules.validSeed(s.seed))throw Error('抽牌局缺少有效局号。');
    const ver=rulesVersion(s);
    const savedSettings=ver===25?(s.fireIce||baseV25Settings(s)):s.fireIce;
    return startAtVersion(s.order,ver,s.scenario||scenario,s.seed,s.edition,savedSettings);
  }
  function encode(s) {
    const version=rulesVersion(s);
    if(version===23||version===24)return JSON.stringify({version,scenario:s.scenario,settings:s.solo.settings,actions:s.actions});
    if(version===22)return JSON.stringify({version,scenario:s.scenario,seed:s.seed,human:s.order[0],level:s.solo.level,actions:s.actions});
    if(version>=14 && !drawRules.validSeed(s.seed))throw Error('抽牌局缺少有效局号。');
    const settingsOut=version===25?(s.fireIce||baseV25Settings(s)):s.fireIce;
    return JSON.stringify({version,scenario:s.scenario||scenario,...(version>=14?{seed:s.seed}:{}),...(version>=19 && s.edition?{edition:s.edition}:{}),...(version>=20?{settings:settingsOut}:{}),order:s.order,actions:s.actions});
  }
  function decode(text) {
    if (typeof text!=='string' || text.length>160000) throw Error('存档长度无效。');
    let data;
    try { data=JSON.parse(text); } catch { throw Error('存档不是有效 JSON。'); }
    if(data?.version===23||data?.version===24){
      if(data.scenario!=='solo-box'||Object.keys(data).length!==4||!data.settings||!drawRules.validSeed(data.settings.seed)||!Array.isArray(data.actions)||data.actions.length>2048)throw Error('单人盒棋谱无效。');
      const first=initialSoloTable(data.settings,data.version);
      const flat={...data.settings},again={...first.solo.settings};delete flat.faces;delete again.faces;
      if(!matches(flat,again)||Object.hasOwn(data.settings,'faces')!==Object.hasOwn(first.solo.settings,'faces'))throw Error('单人盒配置不完整。');
      return data.actions.reduce((s,c)=>dispatch(s,c),first);
    }
    if(data?.version===22){
      if(data.scenario!=='solo-simpletons'||Object.keys(data).length!==6||!soloHumans.includes(data.human)||!soloLevels.includes(data.level)||!drawRules.validSeed(data.seed)||!Array.isArray(data.actions)||data.actions.length>2048)throw Error('单人棋谱格式无效。');
      return data.actions.reduce((s,c)=>dispatch(s,c),initialSolo(data.human,data.seed,data.level));
    }
    if(data?.version===25){
      const expectedKeys=6+Number(Object.hasOwn(data,'edition'));
      const validV25Trigger=data?.settings&&(data.settings.landscapes===true||data.settings.fanFactions===true||
        (data.scenario===drawn&&typeof data.settings.map==='string'&&data.settings.map!=='original'&&allMaps.includes(data.settings.map))||
        (data.scenario===fireIce&&['lakes','fjords'].includes(data.settings.map)));
      if(!data||typeof data!=='object'||Object.keys(data).length!==expectedKeys||![drawn,fireIce,sea,both].includes(data.scenario)||
         !drawRules.validSeed(data.seed)||(Object.hasOwn(data,'edition')&&!editions.includes(data.edition))||
         !data.settings||typeof data.settings!=='object'||Array.isArray(data.settings)||!validV25Trigger||
         !Array.isArray(data.order)||!Array.isArray(data.actions)||data.actions.length>2048)throw Error('v25 存档格式无效。');
      const start=startAtVersion(data.order,25,data.scenario,data.seed,data.edition,data.settings);
      return data.actions.reduce((s,cmd)=>dispatch(s,cmd,actor(s)),start);
    }
    if (!data || typeof data!=='object' || Object.keys(data).length!==(data.version>=20?6+Number(Object.hasOwn(data,'edition')):data.version===19?6:data.version>=14?5:4) ||
        ![2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21].includes(data.version) || !scenarios.includes(data.scenario) ||
        (data.version===20)!==(data.scenario===fireIce) || (data.version===21)!==atSea(data.scenario) || (data.version>=20)!==Object.hasOwn(data,'settings') ||
        (data.version===19?!editions.includes(data.edition):data.version<19&&Object.hasOwn(data,'edition')) ||
        isDraw(data.scenario)!==(data.version>=14) || (data.version>=14 && !drawRules.validSeed(data.seed)) ||
        (data.scenario===classic)!==(data.version===13) || (data.scenario===six && data.version<12) || !Array.isArray(data.order) ||
        !Array.isArray(data.actions) || data.actions.length>(data.version===2?384:2048)) throw Error('存档版本、席位或行动清单无效。');
    if(data.scenario===drawn && data.version!==19 && data.version!==drawVersion(data.order))throw Error('存档版本与派系不匹配。');
    if (data.version===2 && data.actions.some(cmd=>!cmd || !['build','transform','upgrade','leech','pass'].includes(cmd.type) ||
        Object.hasOwn(cmd,'after'))) throw Error('旧版存档含新版行动。');
    if (data.version<4 && data.actions.some(cmd=>cmd?.type==='spatial')) throw Error('旧版存档含新版河岸行动。');
    if (data.version<5 && data.actions.some(cmd=>['temple','favor','favor-action'].includes(cmd?.type))) throw Error('旧版存档含新版神庙行动。');
    if (data.version<6 && data.actions.some(cmd=>cmd?.type==='send-priest')) throw Error('旧版存档含新版宗教团行动。');
    if (data.version<7 && data.actions.some(cmd=>cmd?.type==='town')) throw Error('旧版存档含新版城镇行动。');
    if (data.version<8 && data.actions.some(cmd=>cmd?.type==='shipping')) throw Error('旧版存档含新版航运行动。');
    if (data.version<9 && data.actions.some(cmd=>cmd?.type==='dig-rate')) throw Error('旧版存档含新版铲率行动。');
    if (data.version<10 && data.actions.some(cmd=>cmd?.type==='sanctuary')) throw Error('旧版存档含新版圣所行动。');
    if (data.version<11 && data.actions.some(cmd=>['stronghold','witch-flight'].includes(cmd?.type))) throw Error('旧版存档含新版要塞行动。');
    if (data.version<12 && data.actions.some(cmd=>['double-turn','sandstorm','swarm-trade'].includes(cmd?.type)))throw Error('旧版存档含新版派系行动。');
    const start=startAtVersion(data.order,data.version,data.scenario,data.seed,data.edition,data.settings);
    return data.actions.reduce((s,cmd) => dispatch(s,cmd,actor(s)),start);
  }
  return Object.freeze({difficulties,soloLevels,soloHumans,initialSolo,initialSoloTable,soloMenu,soloRoundPlan,seats,classicSeats,fireIceSeats,fanBaseSeats,fanFiSeats,fanSeats,fanCatalog,fireIceMaps,allMaps,fireIceAvailable,factions,landscapes:landscapeRules.catalog,scenarios,editions,favors:favorRules.catalog,townTiles:townRules.catalog,townStock:townRules.stock,keysLeft:townRules.keysLeft,
    initial,replayStart,options,mapOptions,spatial,plans,economy,cultOptions,priestSupply,shippingReach,shippingOption,rangeInfo,digOption,bridgePassPoints,projectFinalScore,actor,dispatch,computer,income,encode,decode});
});
