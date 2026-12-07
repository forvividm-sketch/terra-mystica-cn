(function(root,factory){
  if(typeof module==='object' && module.exports)module.exports=factory(require('./towns.js'));
  else root.FrontierRiverTown=factory(root.FrontierTowns);
})(globalThis,function(towns){
  'use strict';
  const who='mermaids';
  const windows=['action','after','favor','town'];

  // Only a town-discovery graph may contain these extra edges. A marked river
  // is not a structure, a shipping origin, a neighbor for prices, or a fourth building.
  function linkBanks(adj,banks){
    const graph=new Map(adj);
    for(const a of banks){
      const neighbors=adj.get(a.id);
      graph.set(a.id,neighbors.concat(banks.filter(b=>b!==a && !neighbors.includes(b))));
    }
    return graph;
  }
  const shores=(adj,river)=>(adj.get(river)||[]).filter(h=>h.owner===who && h.building);
  function townGraph(s,id,geometry){
    let adj=geometry(s.board,s.bridges);
    if(id===who)for(const t of s.towns||[]){
      if(t.owner===who && t.river)adj=linkBanks(adj,shores(adj,t.river));
    }
    return adj;
  }
  function previews(s,id,geometry,only){
    if(id!==who || s.active!==who || s.players[who]?.passed!==false || !windows.includes(s.phase) || !Array.isArray(s.towns))return [];
    const adj=townGraph(s,id,geometry);
    const base=towns.reconcile(s,id,adj);
    // Automatic land towns take priority; never relabel one as a river town.
    const blocked=new Set(base.towns.filter(t=>t.owner===who).flatMap(t=>t.river?[...t.cells,t.river]:t.cells));
    const result=[];
    for(const h of s.board){
      if(h.terrain!=='river' || (only!==undefined && h.id!==only) || blocked.has(h.id))continue;
      const neighbors=adj.get(h.id);
      if(neighbors.some(n=>blocked.has(n.id)))continue;
      const banks=shores(adj,h.id);
      if(banks.length<2)continue;
      const next=towns.reconcile(base,id,linkBanks(adj,banks));
      if(next.towns.length===base.towns.length+1){
        const town={...next.towns[next.towns.length-1],river:h.id};
        result.push({river:h.id,cells:town.cells,next:{...next,towns:[...next.towns.slice(0,-1),town]}});
      }
    }
    return result;
  }
  function riverOptions(s,id,geometry){return previews(s,id,geometry).map(({river,cells})=>({river,cells}));}
  function declare(s,id,river,geometry){
    if(typeof river!=='string')throw Error('河镇河格无效。');
    const choice=previews(s,id,geometry,river)[0];
    if(!choice)throw Error('此河格不能用于建立新城镇。');
    return choice.next;
  }
  return Object.freeze({townGraph,riverOptions,declare});
});
