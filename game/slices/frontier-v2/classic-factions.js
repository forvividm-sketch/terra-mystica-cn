(function(root,factory){
  if(typeof module==='object' && module.exports) module.exports=factory();
  else root.FrontierClassicFactions=factory();
})(globalThis,function(){
  'use strict';
  // Reference data only (nine original boards outside the five playable factions).
  // Costs/income: printed faction boards. Setup VP: B03/B04, original-map column.
  const normalShip={initial:0,max:3,advanceCost:{coins:4,priests:1},advanceVp:[2,3,4]};
  const normalDig={resource:'workers',rates:[3,2,1],paidSpadeVp:0,advanceCost:{workers:2,coins:5,priests:1},advanceVp:6};
  const common={
    startingDwellings:2,workers:3,priests:0,firstBowl:5,
    shipping:normalShip,dig:normalDig,strongholdCoins:6,sanctuaryCoins:6,
    postCoins:[0,2,4,6,8],postPower:[0,1,2,4,6],strongholdIncome:{power:2},sanctuaryPriests:1
  };
  const sides={
    alchemists:{terrain:'swamp',baseVp:25,cult:{fire:1,water:1},strongholdIncome:{coins:6},
      postCoins:[0,2,4,7,11],postPower:[0,1,2,3,4]},
    auren:{terrain:'forest',baseVp:25,cult:{water:1,air:1},sanctuaryCoins:8},
    cultists:{terrain:'plains',baseVp:15,cult:{fire:1,earth:1},strongholdCoins:8,sanctuaryCoins:8},
    darklings:{terrain:'swamp',baseVp:15,cult:{water:1,earth:1},workers:1,priests:1,
      dig:{resource:'priests',rates:[1],paidSpadeVp:2,advanceCost:null,advanceVp:0},sanctuaryCoins:10,sanctuaryPriests:2},
    dwarves:{terrain:'mountains',baseVp:20,cult:{earth:2},shipping:null,postCoins:[0,3,5,7,10]},
    fakirs:{terrain:'desert',baseVp:30,cult:{fire:1,air:1},firstBowl:7,shipping:null,
      dig:{...normalDig,rates:[3,2]},strongholdCoins:10,strongholdIncome:{priests:1}},
    giants:{terrain:'wasteland',baseVp:25,cult:{fire:1,air:1},strongholdIncome:{power:4}},
    halflings:{terrain:'plains',baseVp:20,cult:{earth:1,air:1},firstBowl:3,strongholdCoins:8,
      dig:{...normalDig,advanceCost:{workers:2,coins:1,priests:1}}},
    mermaids:{terrain:'lakes',baseVp:20,cult:{water:2},firstBowl:3,sanctuaryCoins:8,strongholdIncome:{power:4},
      shipping:{...normalShip,initial:1,max:5,advanceVp:[2,3,4,5]}}
  };
  function freeze(x){
    if(x && typeof x==='object' && !Object.isFrozen(x)){
      for(const v of Object.values(x))freeze(v);
      Object.freeze(x);
    }
    return x;
  }
  const catalog=freeze(Object.fromEntries(Object.entries(sides).map(([id,d])=>[id,{...common,...d}])));
  function data(id){
    if(!Object.hasOwn(catalog,id))throw Error('Unknown reference faction: '+id);
    return catalog[id];
  }
  function start(id){
    const d=data(id);
    return {vp:d.baseVp,coins:15,workers:d.workers,priests:d.priests,bowls:[d.firstBowl,12-d.firstBowl,0],
      cult:{fire:0,water:0,earth:0,air:0,...d.cult},shipping:d.shipping?.initial??null,
      digRate:d.dig.resource==='workers'?d.dig.rates[0]:null};
  }
  function cost(id,building,neighbor=false){
    const d=data(id);
    switch(building){
      case 'dwelling':return {workers:1,coins:2};
      case 'trading-post':return {workers:2,coins:neighbor?3:6};
      case 'temple':return {workers:2,coins:5};
      case 'stronghold':return {workers:4,coins:d.strongholdCoins};
      case 'sanctuary':return {workers:4,coins:d.sanctuaryCoins};
      default:throw Error('Unknown building: '+building);
    }
  }
  function income(id,counts){
    const d=data(id);
    function n(building,max){
      const v=counts[building]??0;
      if(!Number.isInteger(v)||v<0||v>max)throw Error('Invalid building count: '+building);
      return v;
    }
    const tp=n('trading-post',4),sh=n('stronghold',1);
    return {workers:Math.min(8,n('dwelling',8)+1),coins:d.postCoins[tp]+sh*(d.strongholdIncome.coins||0),
      power:d.postPower[tp]+sh*(d.strongholdIncome.power||0),
      priests:n('temple',3)+d.sanctuaryPriests*n('sanctuary',1)+sh*(d.strongholdIncome.priests||0)};
  }
  // Distance counts edges, not skipped hexes. Both abilities give only indirect
  // adjacency; their +4 VP is for a paid action, never for tracing the final network.
  function specialReach(id,hasStronghold){
    data(id);
    if(id!=='fakirs' && id!=='dwarves')return null;
    const flying=id==='fakirs';
    return {kind:flying?'carpet':'tunnel',maxHexDistance:flying&&hasStronghold?3:2,
      actionCost:flying?{priests:1}:{workers:hasStronghold?1:2},actionVp:4,
      endgameCostsResources:false,directAdjacency:false,roundEndSpades:false};
  }
  return Object.freeze({catalog,start,cost,income,specialReach});
});
