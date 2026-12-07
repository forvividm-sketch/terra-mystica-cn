(function(root,factory){
  if(typeof module==='object'&&module.exports)module.exports=factory(require('./classic-rounds.js'),require('./classic-bonus.js'),
    require('./classic-final.js'),require('./favors.js'),require('./towns.js'),require('./fire-ice-options.js'));
  else root.FrontierMerchantsComponents=factory(root.FrontierRounds,root.FrontierBonus,root.FrontierFinal,
    root.FrontierFavors,root.FrontierTowns,root.FrontierFireIceOptions);
})(globalThis,function(rounds,bonus,final,favors,towns,fi){
  'use strict';
  const scoring=Object.keys(rounds.tiles).filter(id=>id.startsWith('ms-'));
  const newCards=['ms-b-trade','ms-b-ships','ms-b-move'];
  const oldCards=['bonus-cult','bonus-dwelling','bonus-labour','ms-b-large','bonus-passage','bonus-priest',
    'bonus-spade','bonus-trading','bonus-treasury','bonus-voyage'];
  const tracks={fire:'火教',earth:'地教',water:'水教',air:'风教'};
  const events={trade:'每次贸易',advance:'每次提升航运、铲工或范围',town:'建立城镇',monument:'建要塞、圣所、船厂或市场',
    dwelling:'建住宅',temple:'建神庙','trading-post':'建贸易站',spade:'每使用一铲'};
  const resources={coins:'钱币',power:'魔力',workers:'工人',priests:'祭司',spades:'铲',ships:'船或商队',shipping:'次航运或范围升级'};
  const labels={'trade-markers':'贸易标记'},effects={'trade-markers':'按已放置的贸易标记排名，前三名得 18、12、6 分；标记不要求连通。'};
  const roundNames=['城镇 · 炉金','进阶 · 泉金','港城 · 地工','住宅 · 风能','港城 · 火铲','商馆 · 泉工',
    '开垦 · 地能','商馆 · 风帆','贸易 · 火祭','住宅 · 水舟','神庙 · 航运','贸易 · 风铲'];
  for(const [i,id] of scoring.entries()){
    const t=rounds.tiles[id];labels[id]=roundNames[i];
    effects[id]=events[t.event]+'得 '+t.vp+' 分；轮末每 '+t.divisor+' 格'+tracks[t.track]+'获得 '+t.amount+' '+resources[t.resource]+'。';
  }
  Object.assign(effects,{'ms-b-trade':'每次贸易额外得 1 分；每轮可用一次特殊行动领船。',
    'ms-b-ships':'收入 1 工人、1 钱币；让过时每艘在场船或每支在场商队得 3 分。',
    'ms-b-move':'每轮收入获得 1 艘船或 1 支商队；每轮可用一次特殊行动移动船队或商队。',
    'ms-b-large':'收入 2 工人；让过时每座要塞、圣所、船厂或市场得 4 分。'});
  for(const id of [...newCards,'ms-b-large'])labels[id]=bonus.name(id);
  for(const id of ['ms-f-fire','ms-f-water','ms-f-earth','ms-f-air','ms-t-shipping','ms-t-ships']){
    const tile=favors.catalog[id]||towns.catalog[id];labels[id]=tile.name;effects[id]=tile.description;
  }
  Object.freeze(labels);Object.freeze(effects);
  function random(seed){
    if(!Number.isInteger(seed)||seed<0||seed>0xffffffff)throw Error('海商局号无效。');
    let x=seed;
    function next(){
      x=(x+0x9e3779b9)>>>0;let y=Math.imul(x^(x>>>16),0x21f0aaad);
      y=Math.imul(y^(y>>>15),0x735a2d97);return (y^(y>>>15))>>>0;
    }
    return function index(n){let v,limit=Math.floor(0x100000000/n)*n;do{v=next();}while(v>=limit);return v%n;};
  }
  function draw(order,seed,edition,preferNew=false){
    if(!Array.isArray(order)||order.length<2||order.length>5||new Set(order).size!==order.length||
      edition!==undefined&&!['v3','early'].includes(edition)||typeof preferNew!=='boolean')throw Error('海商抽牌设置无效。');
    const index=random(seed),deck=scoring.slice(),roundTiles=Array(6),cults={},bonusPool=[];
    for(let i=5;i>=0;i--){
      const eligible=deck.filter(id=>(i<4||rounds.tiles[id].event!=='spade')&&(i===5||(cults[rounds.tiles[id].track]||0)<2));
      const id=eligible[index(eligible.length)],track=rounds.tiles[id].track;
      roundTiles[i]=id;deck.splice(deck.indexOf(id),1);
      if(i!==5)cults[track]=(cults[track]||0)+1;
    }
    const old=oldCards.filter(id=>edition!=='early'||id!=='bonus-voyage'),fresh=newCards.slice();
    function pick(pool){bonusPool.push(pool.splice(index(pool.length),1)[0]);}
    if(preferNew){pick(fresh);pick(fresh);}
    const pool=preferNew?old:old.concat(fresh);
    const target=order.length+3+(order.includes('archivists')?1:0);
    while(bonusPool.length<target)pick(pool);
    return {roundTiles,bonusPool};
  }
  function drawFinal(seed,withFireIce){
    const index=random(seed);if(!withFireIce)return 'trade-markers';
    const tiles=[...Object.keys(fi.tiles),'trade-markers'];return tiles[index(tiles.length)];
  }
  function tradeFinal(s,markerCount){
    const values=Object.fromEntries(s.order.map(id=>[id,markerCount(id)]));
    return {tile:'trade-markers',values,awards:final.awards(values,[18,12,6])};
  }
  const owns=(s,id,favor)=>s.players[id]?.favors?.includes(favor);
  const held=(s,id)=>s.bonus?.held[id];
  const hasHeld=(s,id,card)=>s.bonus?.held[id]===card || s.bonus?.extraHeld?.[id]===card;
  function passVP(s,id,ships,markers){
    if(!s.merchants)return 0;
    return (hasHeld(s,id,'ms-b-ships')?3*ships:0)+(owns(s,id,'ms-f-air')&&markers>0?Math.min(5,2+Math.floor((markers-1)/3)):0);
  }
  function tradeVP(s,id,building){
    if(!s.merchants)return 0;
    return rounds.points(s,'trade',1,id)+Number(hasHeld(s,id,'ms-b-trade'))+(owns(s,id,'ms-f-earth')?
      (['stronghold','sanctuary','shipyard','market'].includes(building)?2:1):0);
  }
  function incomeShips(s,id){return s.merchants?Number(!!owns(s,id,'ms-f-water'))+Number(hasHeld(s,id,'ms-b-move')):0;}
  function bonusActions(s,id){
    if(!s.merchants||!s.bonus)return [];
    const out=[];
    const c1=s.bonus.held[id];
    if((c1==='ms-b-trade'||c1==='ms-b-move')&&!s.bonus.used?.[id])out.push({action:c1==='ms-b-trade'?'obtain':'move',card:c1});
    const c2=s.bonus.extraHeld?.[id];
    if((c2==='ms-b-trade'||c2==='ms-b-move')&&!s.bonus.extraUsed?.[id])out.push({action:c2==='ms-b-trade'?'obtain':'move',card:c2});
    return out;
  }
  function bonusAction(s,id){
    return bonusActions(s,id)[0]?.action||null;
  }
  return Object.freeze({labels,effects,draw,drawFinal,tradeFinal,passVP,tradeVP,incomeShips,bonusAction,bonusActions});
});
