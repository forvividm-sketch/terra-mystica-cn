(function(root,factory){
  if(typeof module==='object' && module.exports)module.exports=factory(require('./classic-range.js'));
  else root.FrontierFinal=factory(root.FrontierRange);
})(globalThis,function(range){
  'use strict';
  const tracks=['fire','water','earth','air'];
  function awards(values,places){
    const ranked=Object.entries(values).sort((a,b)=>b[1]-a[1]), result={};
    for(let i=0;i<ranked.length;){
      let end=i+1;
      while(end<ranked.length && ranked[end][1]===ranked[i][1])end++;
      const sum=places.slice(i,end).reduce((a,b)=>a+b,0);
      for(let j=i;j<end;j++)result[ranked[j][0]]=ranked[j][1]>0?Math.floor(sum/(end-i)):0;
      i=end;
    }
    return result;
  }
  function largest(s,id,reach){
    const unvisited=new Set(s.board.filter(h=>h.owner===id && h.building));
    const jumps=id==='dwarves'||id==='fakirs',fort=jumps&&s.board.some(h=>h.owner===id&&h.building==='stronghold');
    let best=0;
    while(unvisited.size){
      const first=unvisited.values().next().value, queue=[first];
      unvisited.delete(first);
      for(let i=0;i<queue.length;i++){
        const near=reach(s,id,s.players[id].shipping??0,[queue[i]]);
        const remote=jumps&&range.reach(s,id,[queue[i]],fort);
        for(const h of unvisited)if(near.has(h.id)||(remote&&remote.has(h.id))){unvisited.delete(h);queue.push(h);}
      }
      best=Math.max(best,queue.length);
    }
    return best;
  }
  function score(s,reach){
    const bySeat=fn=>Object.fromEntries(s.order.map(id=>[id,fn(id)]));
    const size=bySeat(id=>largest(s,id,reach)), area=awards(size,[18,12,6]);
    const cultPalace=!!s.landscapes && s.board.some(h=>h.owner==='cultists' && h.building==='landscape');
    const cults=Object.fromEntries(tracks.map(t=>[t,awards(bySeat(id=>{
      const v=s.players[id].cult[t];
      return id==='cultists' && cultPalace && v>0 ? v+0.5 : v;
    }),[8,4,2])]));
    const seats=bySeat(id=>{
      const p=s.players[id], points=Object.fromEntries(tracks.map(t=>[t,cults[t][id]]));
      const coinValue=p.coins+p.workers+p.priests+p.bowls[2]+Math.floor(p.bowls[1]/2);
      const resources=Math.floor(coinValue/(id==='alchemists'?2:3));
      const total=p.vp+area[id]+resources+Object.values(points).reduce((a,b)=>a+b,0);
      return {base:p.vp,cults:points,size:size[id],area:area[id],coinValue,resources,total};
    });
    const high=Math.max(...s.order.map(id=>seats[id].total));
    return {seats,winners:s.order.filter(id=>seats[id].total===high)};
  }
  return Object.freeze({score,largest,awards});
});
