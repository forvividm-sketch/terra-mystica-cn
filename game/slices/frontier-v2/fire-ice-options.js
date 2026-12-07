(function(root,factory){
  if(typeof module==='object' && module.exports)module.exports=factory(require('./classic-final.js'),require('./classic-range.js'),require('./classic-river-town.js'));
  else root.FrontierFireIceOptions=factory(root.FrontierFinal,root.FrontierRange,root.FrontierRiverTown);
})(globalThis,function(final,range,river){
  'use strict';
  const tiles=Object.freeze({outposts:'边境据点',distance:'最远距离','stronghold-sanctuary':'要塞与圣所',settlements:'聚落'});
  const keys=Object.keys(tiles);
  function drawTile(seed){
    if(!Number.isInteger(seed)||seed<0||seed>0xffffffff)throw Error('局号无效。');
    // The map-scoring draw has its own stable stream; changing it cannot reorder the base deck.
    let x=(seed^0x46495245)>>>0;
    x=Math.imul(x^(x>>>16),0x85ebca6b);x=Math.imul(x^(x>>>13),0xc2b2ae35);
    return keys[(x^(x>>>16))&3];
  }
  function nextOrder(fixed,passed,variable){
    if(!Array.isArray(fixed)||!Array.isArray(passed)||!fixed.length||fixed.length!==passed.length||
      new Set(fixed).size!==fixed.length||new Set(passed).size!==fixed.length||passed.some(id=>!fixed.includes(id)))throw Error('让过顺位无效。');
    const start=fixed.indexOf(passed[0]);
    return variable?passed.slice():fixed.slice(start).concat(fixed.slice(0,start));
  }
  function components(cells,neighbors){
    const left=new Map(cells.map(h=>[h.id,h])),groups=[];
    while(left.size){
      const first=left.values().next().value;left.delete(first.id);
      const group=[first];
      for(let i=0;i<group.length;i++)for(const id of neighbors(group[i])){
        if(left.has(id)){group.push(left.get(id));left.delete(id);}
      }
      groups.push(group);
    }
    return groups;
  }
  const hexDistance=(a,b)=>Math.max(Math.abs(a.q-b.q),Math.abs(a.r-b.r),Math.abs(a.q+a.r-b.q-b.r));
  function measure(group,tile,adj,edge){
    if(tile==='outposts')return group.filter(h=>edge.get(h.id).length<6).length;
    if(tile==='settlements')return components(group,h=>adj.get(h.id).map(n=>n.id)).length;
    if(tile==='stronghold-sanctuary'){
      const a=group.find(h=>h.building==='stronghold'),b=group.find(h=>h.building==='sanctuary');
      return a&&b?hexDistance(a,b):0;
    }
    let longest=0;
    for(let i=1;i<group.length;i++)for(let j=0;j<i;j++)longest=Math.max(longest,hexDistance(group[i],group[j]));
    return longest;
  }
  function score(s,tile,shippingReach,geometry){
    if(!Object.hasOwn(tiles,tile))throw Error('额外终局计分牌无效。');
    const edge=geometry(s.board),values={};
    for(const id of s.order){
      const cells=s.board.filter(h=>h.owner===id&&h.building),stronghold=cells.some(h=>h.building==='stronghold');
      const adj=river.townGraph(s,id,geometry);
      // F01 pp. 3-4: optimize the scoring feature within any one network,
      // not necessarily the largest area network. Exclude temporary shipping.
      const groups=components(cells,h=>[
        ...adj.get(h.id).map(n=>n.id),
        ...shippingReach(s,id,s.players[id].shipping??0,[h]).keys(),
        ...range.reach(s,id,[h],stronghold).keys()
      ]);
      values[id]=groups.reduce((best,g)=>Math.max(best,measure(g,tile,adj,edge)),0);
    }
    return {tile,values,awards:final.awards(values,[18,12,6])};
  }
  return Object.freeze({tiles,drawTile,nextOrder,score});
});
