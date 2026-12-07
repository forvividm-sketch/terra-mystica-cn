(function(root,factory){
  if(typeof module==='object' && module.exports)module.exports=factory();
  else root.FrontierRounds=factory();
})(globalThis,function(){
  'use strict';
  const tiles=Object.freeze(Object.fromEntries([
    ['round-spade-earth','spade',2,'earth',1,'coins',1],
    ['round-town-earth','town',5,'earth',4,'spades',1],
    ['round-dwelling-water','dwelling',2,'water',4,'priests',1],
    ['round-dwelling-fire','dwelling',2,'fire',4,'power',4],
    ['round-trading-air','trading-post',3,'air',4,'spades',1],
    ['round-trading-water','trading-post',3,'water',4,'spades',1],
    ['round-monument-air','monument',5,'air',2,'workers',1],
    ['round-monument-fire','monument',5,'fire',2,'workers',1],
    ['round-temple','temple',4,'permanentPriests',1,'coins',2],
    // M1 p. 2: left-to-right order in the 3 by 4 component illustration.
    ['ms-r01','town',5,'fire',1,'coins',1],['ms-r02','advance',2,'water',2,'coins',2],
    ['ms-r03','monument',5,'earth',2,'workers',1],['ms-r04','dwelling',2,'air',1,'power',1],
    ['ms-r05','monument',5,'fire',4,'spades',1],['ms-r06','trading-post',3,'water',2,'workers',1],
    ['ms-r07','spade',2,'earth',3,'power',3],['ms-r08','trading-post',3,'air',4,'ships',1],
    ['ms-r09','trade',2,'fire',4,'priests',1],['ms-r10','dwelling',2,'water',4,'ships',1],
    ['ms-r11','temple',4,'earth',5,'shipping',1],['ms-r12','trade',2,'air',4,'spades',1]
  ].map(([id,event,vp,track,divisor,resource,amount])=>[id,Object.freeze({id,event,vp,track,divisor,resource,amount})])));
  // A reproducible training draw: the prohibited late spade scoring tile is in round 3.
  const fixed=Object.freeze(['round-dwelling-fire','round-monument-air','round-spade-earth',
    'round-dwelling-water','round-monument-fire','round-trading-air']);
  function tileAt(s){
    const id=s.roundTiles?.[s.round-1];return !s.merchants&&id?.startsWith('ms-')?undefined:tiles[id];
  }
  function points(s,event,count=1,who=s.active){
    const kind=['stronghold','sanctuary'].includes(event)||s.merchants&&['shipyard','market'].includes(event)?'monument':
      s.merchants&&['range','shipping','dig-rate','chash-track'].includes(event)?'advance':event;
    if(who==='time-travelers' && Array.isArray(s.roundTiles) && s.roundTiles.length===6){
      const prevId=s.roundTiles[(s.round+4)%6],nextId=s.roundTiles[s.round%6];
      const prev=!s.merchants&&prevId?.startsWith('ms-')?undefined:tiles[prevId];
      const next=!s.merchants&&nextId?.startsWith('ms-')?undefined:tiles[nextId];
      return ((prev?.event===kind?prev.vp:0)+(next?.event===kind?next.vp:0))*count;
    }
    const tile=tileAt(s);
    return tile?.event===kind?tile.vp*count:0;
  }
  function reward(s,id){
    if(id==='archivists')return null;
    const tile=tileAt(s);
    if(!tile || s.round===6)return null;
    const progress=tile.track==='permanentPriests'?Object.values(s.cultOrders).flat().filter(owner=>owner===id).length:
      s.players[id].cult[tile.track];
    const count=Math.floor(progress/tile.divisor)*tile.amount;
    return count?{resource:tile.resource,count}:null;
  }
  return Object.freeze({tiles,fixed,tileAt,points,reward});
});
