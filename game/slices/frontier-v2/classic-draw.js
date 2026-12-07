(function(root,factory){
  if(typeof module==='object' && module.exports)module.exports=factory();
  else root.FrontierDraw=factory();
})(globalThis,function(){
  'use strict';
  // The deck order and generator are part of the v14 save format.
  const scoring=Object.freeze(['round-dwelling-fire','round-dwelling-water','round-monument-air','round-monument-fire',
    'round-spade-earth','round-temple','round-town-earth','round-trading-air','round-trading-water']);
  const scrolls=Object.freeze(['bonus-cult','bonus-dwelling','bonus-labour','bonus-monument','bonus-passage',
    'bonus-priest','bonus-spade','bonus-trading','bonus-treasury','bonus-voyage']);
  function validSeed(n){return Number.isInteger(n) && n>=0 && n<=0xffffffff;}
  function newSeed(){return globalThis.crypto.getRandomValues(new Uint32Array(1))[0];}
  function draw(order,seed,edition){
    if(!validSeed(seed) || !Array.isArray(order) || order.length<2 || order.length>5)throw Error('抽牌局号或席数无效。');
    if(edition!==undefined && edition!=='early' && edition!=='v3')throw Error('基础牌池版次无效。');
    let state=seed;
    function next(){
      state=(state+0x6D2B79F5)>>>0;let t=Math.imul(state^(state>>>15),state|1);
      t^=t+Math.imul(t^(t>>>7),t|61);
      return (t^(t>>>14))>>>0;
    }
    function take(list){
      const n=list.length,limit=Math.floor(0x100000000/n)*n;let v;
      do{v=next();}while(v>=limit);
      return list.splice(v%n,1)[0];
    }
    const deck=scoring.filter(id=>edition!=='early'||id!=='round-temple'),roundTiles=Array(6),
      cards=scrolls.filter(id=>edition!=='early'||id!=='bonus-voyage'),bonusPool=[];
    for(let i=5;i>=0;i--){
      // Deal backwards. The spade scorer is ineligible for slots 5 and 6 only.
      const eligible=i<4?deck:deck.filter(id=>id!=='round-spade-earth');
      const id=take(eligible);
      if(eligible!==deck)deck.splice(deck.indexOf(id),1);
      roundTiles[i]=id;
    }
    const target=order.length+3+(order.includes('archivists')?1:0);
    for(let i=0;i<target;i++)bonusPool.push(take(cards));
    return {roundTiles,bonusPool};
  }
  return Object.freeze({draw,newSeed,validSeed});
});
