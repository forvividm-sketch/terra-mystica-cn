(function(root,factory){
  if(typeof module==='object' && module.exports)module.exports=factory();
  else root.FrontierFireIceFactions=factory();
})(globalThis,function(){
  'use strict';
  const wheel=['forest','lakes','swamp','plains','desert','wasteland','mountains'];
  const ordinaryLand=t=>wheel.includes(t);
  const names={forest:'森林',lakes:'湖泊',swamp:'沼泽',plains:'平原',desert:'沙漠',wasteland:'荒原',mountains:'山地',ice:'冰原',volcano:'火山'};
  const elements=['fire','water','earth','air'];
  function freeze(obj){
    if(obj && typeof obj==='object' && !Object.isFrozen(obj)){
      Object.values(obj).forEach(freeze);Object.freeze(obj);
    }
    return obj;
  }
  const common={workerTrack:[1,2,3,4,5,6,7,8,8],coinTrack:[0,2,4,6,8],powerTrack:[0,1,2,4,6],
    templePriests:[0,1,2,3],templePower:[0,0,0,0],stronghold:{workers:4,coins:6,power:2},sanctuaryCoins:6,digWorkers:null};
  const ice={terrain:'ice',color:'white',workerTrack:[1,2,3,4,5,6,7,8,9],digWorkers:1,stronghold:{workers:4,coins:6,power:4}};
  const fire={terrain:'volcano',color:'orange',workerTrack:[0,1,2,3,3,4,5,6,6],stronghold:{workers:4,coins:8,power:2},sanctuaryCoins:8};
  // F01 pp.5-7; the two variable boards are F02 (2015). VP table: B03/B04.
  const boards={
    'ice-maidens':{...ice,name:'冰女',bowls:[6,6,0],cult:[0,1,0,1],vps:[20,25,25,20,20]},
    yetis:{...ice,name:'雪人',bowls:[0,12,0],cult:[0,0,1,1],powerTrack:[0,2,4,6,8],vps:[20,25,25,25,20]},
    acolytes:{...fire,name:'侍僧',bowls:[6,6,0],cult:[3,3,3,3],vps:[25,25,25,20,25]},
    dragonlords:{...fire,name:'龙领主',bowls:[4,4,0],cult:[2,0,0,0],vps:[20,20,20,20,20]},
    shapeshifters:{name:'变形者',terrain:'variable',color:'variable',bowls:[4,4,0],cult:[1,1,0,0],
      stronghold:{workers:3,coins:6,power:4},vps:[20,20,25,20,25]},
    riverwalkers:{name:'河流行者',terrain:'variable',color:'variable',bowls:[10,2,0],cult:[1,0,0,1],
      workerTrack:[1,2,3,3,4,5,5,6,7],templePriests:[0,1,1,2],templePower:[0,0,5,5],vps:[20,20,20,15,25]}
  };
  const catalog=freeze(Object.fromEntries(Object.entries(boards).map(([id,d])=>[id,{...common,...d}])));
  const ids=Object.freeze(Object.keys(catalog));
  const mapNames=['base','revised_base','fire_and_ice','lakes','fjords'];
  function start(id,startingTerrain,map='base'){
    if(!ids.includes(id)||!ordinaryLand(startingTerrain)||!mapNames.includes(map))throw Error('无效的火冰开局参数。');
    const d=catalog[id];
    return {coins:15,workers:3,priests:0,vp:d.vps[mapNames.indexOf(map)],bowls:[...d.bowls],
      cult:Object.fromEntries(elements.map((e,i)=>[e,d.cult[i]])),startingTerrain,
      shipping:id==='riverwalkers'?1:0,digRate:d.terrain==='ice'||id==='shapeshifters'?3:null,
      ...(id==='riverwalkers'?{unlocked:[startingTerrain]}:{}),...(id==='shapeshifters'?{currentTerrain:startingTerrain}:{})};
  }
  function homeTerrains(s,except,baseTerrains){
    return new Set(s.order.filter(id=>id!==except).map(id=>{
      if(id==='shapeshifters')return s.players[id].currentTerrain;
      if(id==='changelings')return s.players[id].changelingTerrains?.A||s.players[id].startingTerrain;
      if(ids.includes(id)||['selkies','snow-shamans','firewalkers','kingdom-of-ember','geologists'].includes(id))return null;
      return typeof baseTerrains[id]==='string'?baseTerrains[id]:baseTerrains[id]?.terrain;
    }).filter(ordinaryLand));
  }
  function iceRoutes(from,startTerrain){
    if(!ordinaryLand(from)||!ordinaryLand(startTerrain))return [];
    const i=wheel.indexOf(from),routes=[];
    if(from===startTerrain)routes.push({terrain:'ice',spades:1,path:names[from]+' → 冰原'});
    for(const dir of [-1,1]){
      const way=[names[from]];
      for(let n=1;n<7;n++){
        const land=wheel[(i+dir*n+7)%7],terrain=land===startTerrain?'ice':land;
        way.push(names[terrain]);routes.push({terrain,spades:n,path:way.join(' → ')});
        if(terrain==='ice')break;
      }
    }
    const seen=new Set();
    return routes.sort((a,b)=>a.spades-b.spades).map(r=>{
      const alternate=seen.has(r.terrain);seen.add(r.terrain);return {...r,alternate};
    });
  }
  function waysToRemove(bowls,cost){
    const result=[];
    for(let i=0;i<=Math.min(bowls[0],cost);i++)for(let j=0;j<=Math.min(bowls[1],cost-i);j++){
      const k=cost-i-j;if(k<=bowls[2])result.push([i,j,k]);
    }
    return result;
  }
  function volcanoOptions(s,id,from,baseTerrains){
    if(!['acolytes','dragonlords','firewalkers'].includes(id)||!ordinaryLand(from))return [];
    const premium=Number(homeTerrains(s,id,baseTerrains).has(from)),p=s.players[id];
    if(id==='firewalkers'){
      const cost=4+2*premium;
      return p.vp-cost>=(p.pyro??0)?[{vpCost:cost,cost}]:[];
    }
    if(id==='acolytes'){
      const cost=3+premium;
      return elements.filter(e=>p.cult[e]>=cost).map(element=>({element,cost}));
    }
    const cost=1+premium;return waysToRemove(p.bowls,cost).map(remove=>({remove,cost}));
  }
  function applyPayment(p,plan){
    const invalid=()=>{throw Error('火冰派系支付不合法。');};
    if(plan.vpCost!==undefined){
      if(![4,6].includes(plan.vpCost)||p.vp-plan.vpCost<(p.pyro??0))invalid();
      return {...p,vp:p.vp-plan.vpCost};
    }
    if(plan.element!==undefined){
      if(!elements.includes(plan.element)||![3,4].includes(plan.cost)||p.cult[plan.element]<plan.cost)invalid();
      return {...p,cult:{...p.cult,[plan.element]:p.cult[plan.element]-plan.cost}};
    }
    if(plan.spend!==undefined){
      if(plan.spend!==5||p.bowls[2]<5)invalid();
      return {...p,bowls:[p.bowls[0]+5,p.bowls[1],p.bowls[2]-5]};
    }
    const r=plan.remove,cost=plan.cost??5;
    if(![1,2,5].includes(cost)||!Array.isArray(r)||r.length!==3||
        r.some((n,i)=>!Number.isInteger(n)||n<0||n>p.bowls[i])||r.reduce((a,b)=>a+b,0)!==cost)invalid();
    return {...p,bowls:p.bowls.map((n,i)=>n-r[i])};
  }
  function shiftOptions(s,baseTerrains){
    const id='shapeshifters',p=s.players[id];
    if(!p||!s.board.some(c=>c.owner===id && c.building==='stronghold'))return [];
    const taken=homeTerrains(s,id,baseTerrains),remove=waysToRemove(p.bowls,5),out=[];
    for(const terrain of wheel)if(terrain!==p.currentTerrain&&!taken.has(terrain)){
      if(p.bowls[2]>=5)out.push({terrain,spend:5});
      for(const split of remove)out.push({terrain,remove:[...split]});
    }
    return out;
  }
  function unlockOptions(s,baseTerrains){
    const id='riverwalkers',p=s.players[id];if(!p)return [];
    const homes=homeTerrains(s,id,baseTerrains);
    return wheel.filter(t=>!p.unlocked.includes(t)).map(terrain=>({terrain,cost:homes.has(terrain)?2:1})).filter(o=>o.cost<=p.coins);
  }
  // Water-only reach is a second graph: do not use it for town/leech/final direct edges.
  const offsets=[[1,0],[-1,0],[0,1],[0,-1],[1,-1],[-1,1]];
  const adjacency=new WeakMap();
  function riverReach(board,id,level,origins=board){
    const land=new Map(),water=new Map(),queue=[];
    if(!Number.isInteger(level)||level<1)return land;
    let edge=adjacency.get(board);
    if(!edge){
      const points=new Map(board.map(c=>[c.q+','+c.r,c]));
      edge=new Map(board.map(c=>[c.id,offsets.map(([dq,dr])=>points.get((c.q+dq)+','+(c.r+dr))).filter(Boolean)]));
      adjacency.set(board,edge);
    }
    for(const origin of origins)if(origin.owner===id&&origin.building){
      if(origin.terrain==='river')for(const n of edge.get(origin.id)){
        if(n.terrain!=='river'&&!land.has(n.id))land.set(n.id,0);
        else if(n.terrain==='river'&&n.owner===id&&n.building&&!land.has(n.id))land.set(n.id,0);
      }
      for(const n of edge.get(origin.id))
        if(n.terrain==='river'&&!water.has(n.id)){water.set(n.id,1);queue.push(n);}
    }
    for(let i=0;i<queue.length;i++){
      const cell=queue[i],n=water.get(cell.id);
      if(cell.owner===id&&cell.building&&!land.has(cell.id))land.set(cell.id,n);
      for(const target of edge.get(cell.id)){
        if(target.terrain!=='river'){if(!land.has(target.id))land.set(target.id,n);}
        else if(n<level&&!water.has(target.id)){water.set(target.id,n+1);queue.push(target);}
      }
    }
    return land;
  }
  function structurePower(id,building){
    return ({dwelling:1,'trading-post':2,temple:2,stronghold:id==='yetis'?4:3,sanctuary:id==='yetis'?4:3,landscape:1})[building]||0;
  }
  const passVp=(id,counts)=>id==='ice-maidens'&&counts.stronghold?3*counts.temple:0;
  const priestLocks=p=>Array.isArray(p?.unlocked)?7-p.unlocked.length:0;
  const powerPrice=(id,price)=>id==='yetis'?price-1:price;
  const priestAdvance=(id,n,fort)=>n+Number(id==='acolytes'&&!!fort);
  const leechReward=(offered,accepted)=>accepted?'buy-token':offered?'charge':null;
  return Object.freeze({ids,catalog,start,ordinaryLand,homeTerrains,iceRoutes,volcanoOptions,applyPayment,shiftOptions,
    unlockOptions,riverReach,structurePower,passVp,priestLocks,powerPrice,priestAdvance,leechReward});
});
