(function(root,factory){
  if(typeof module==='object' && module.exports)module.exports=factory(require('./classic-factions.js'));
  else root.FrontierRange=factory(root.FrontierClassicFactions);
})(globalThis,function(roster){
  'use strict';
  const supported=id=>id==='dwarves'||id==='fakirs';
  const fort=(s,id)=>s.board.some(h=>h.owner===id && h.building==='stronghold');
  function info(s,id,hasStronghold){
    if(!supported(id))return null;
    const ability=roster.specialReach(id,hasStronghold??fort(s,id));
    if(s.fleet){const fleet=typeof module==='object'&&module.exports?require('./merchants-fleet.js'):globalThis.FrontierMerchantsFleet;
      return {...ability,maxHexDistance:fleet.range(s,id,['action','sea-choice','sea-trade','sea-move','offer','after','town','favor','halfling-works'].includes(s.phase) && !s.players[id].passed && s.bonus?.held[id]==='bonus-passage')};}
    return id==='fakirs' && s.edition==='v3'?{...ability,maxHexDistance:ability.maxHexDistance+(s.players[id].carpetRangeBonus||0)}:ability;
  }
  function reach(s,id,origins=s.board,hasStronghold){
    const reached=new Map();
    if(!supported(id))return reached;
    const max=info(s,id,hasStronghold).maxHexDistance;
    const selected=origins===s.board?null:new Set(origins.map(h=>h.id));
    const sources=s.board.filter(h=>h.owner===id && h.building && (!selected||selected.has(h.id)));
    if(!sources.length)return reached;
    // B01 pp. 11/16/20 and BGG FAQ 3.1: measure from an actual structure, not a bridgehead.
    // Action callers additionally exclude built-bridge access and occupied destinations;
    // area scoring supplies one origin and must retain occupied destinations.
    for(const h of s.board){
      if(h.terrain==='river')continue;
      let nearest=Infinity, ok=false;
      for(const a of sources){
        const dq=h.q-a.q,dr=h.r-a.r;
        const d=Math.max(Math.abs(dq),Math.abs(dr),Math.abs(dq+dr));
        if(d<2){nearest=d;ok=false;break;}
        const limit=id==='dwarves' && a.building==='landscape'?Math.max(max,3):max;
        if(d<=limit){nearest=Math.min(nearest,d);ok=true;}
      }
      if(ok && nearest>=2)reached.set(h.id,nearest);
    }
    return reached;
  }
  function payment(s,id,hasStronghold){
    if(!supported(id))return null;
    const ability=roster.specialReach(id,hasStronghold??fort(s,id));
    const {workers=0,priests=0}=ability.actionCost,p=s.players[id];
    return {workers,priests,vp:ability.actionVp,affordable:p.workers>=workers && p.priests>=priests};
  }
  return Object.freeze({reach,payment,info});
});
