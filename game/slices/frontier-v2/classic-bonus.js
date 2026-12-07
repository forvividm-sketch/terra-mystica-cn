(function(root,factory){
  if(typeof module==='object' && module.exports)module.exports=factory();
  else root.FrontierBonus=factory();
})(globalThis,function(){
  'use strict';
  const catalog=Object.freeze({
    'bonus-treasury':{coins:6},'bonus-priest':{priests:1},'bonus-labour':{workers:1,power:3},
    'bonus-passage':{power:3},'bonus-spade':{coins:2},'bonus-cult':{coins:4},
    'bonus-dwelling':{coins:2},'bonus-trading':{workers:1},'bonus-monument':{workers:2},'bonus-voyage':{power:3},
    'ms-b-trade':{},'ms-b-ships':{workers:1,coins:1},'ms-b-move':{},'ms-b-large':{workers:2}
  });
  for(const card of Object.values(catalog))Object.freeze(card);
  const names=Object.freeze({'bonus-treasury':'铸币俸卷','bonus-priest':'圣职俸卷','bonus-labour':'匠作俸卷',
    'bonus-passage':'临航通卷','bonus-spade':'开垦令卷','bonus-cult':'朝礼令卷','bonus-dwelling':'民居赏卷',
    'bonus-trading':'商馆赏卷','bonus-monument':'双城赏卷','bonus-voyage':'航绩赏卷',
    'ms-b-trade':'贸易赏卷','ms-b-ships':'船队赏卷','ms-b-move':'领航令卷','ms-b-large':'港城赏卷'});
  const draft=['bonus-spade','bonus-cult','bonus-passage','bonus-dwelling','bonus-labour','bonus-treasury','bonus-monument','bonus-trading'];
  const fixed=order=>draft.slice(0,order.length+3+(order.includes('archivists')?1:0));
  const name=id=>names[id];
  const heldList=(s,id)=>[s.held[id],s.extraHeld?.[id]].filter(Boolean);
  function create(pool,order){
    const extra=order.includes('archivists')?1:0;
    if(order.length<2 || order.length>5 || new Set(order).size!==order.length ||
      pool.length!==order.length+3+extra || new Set(pool).size!==pool.length || pool.some(k=>!Object.hasOwn(catalog,k)))throw Error('奖励卡池无效。');
    return {pool:[...pool],held:Object.fromEntries(order.map(id=>[id,null])),
      coins:Object.fromEntries(pool.map(id=>[id,0])),used:Object.fromEntries(order.map(id=>[id,false])),
      ...(extra?{extraHeld:{archivists:null},extraUsed:{archivists:false}}:{})};
  }
  function available(s){
    const taken=new Set([...Object.values(s.held),...Object.values(s.extraHeld||{})].filter(Boolean));
    return s.pool.filter(k=>!taken.has(k));
  }
  function take(s,id,card){
    if(!Object.hasOwn(s.held,id) || !available(s).includes(card))throw Error('奖励卡不可选。');
    const clearExtra=s.extraHeld && Object.hasOwn(s.extraHeld,id);
    return {coins:s.coins[card],bonus:{...s,held:{...s.held,[id]:card},coins:{...s.coins,[card]:0},used:{...s.used,[id]:false},
      ...(clearExtra?{extraHeld:{...s.extraHeld,[id]:null},extraUsed:{...s.extraUsed,[id]:false}}:{})}};
  }
  function takePair(s,id,card1,card2){
    const open=available(s);
    if(!Object.hasOwn(s.held,id) || card1===card2 || !open.includes(card1) || !open.includes(card2))throw Error('双奖励卡选择无效。');
    return {coins:(s.coins[card1]||0)+(s.coins[card2]||0),bonus:{...s,held:{...s.held,[id]:card1},
      extraHeld:{...(s.extraHeld||{}),[id]:card2},coins:{...s.coins,[card1]:0,[card2]:0},
      used:{...s.used,[id]:false},extraUsed:{...(s.extraUsed||{}),[id]:false}}};
  }
  function returnCard(s,id){
    return {...s,held:{...s.held,[id]:null},...(s.extraHeld&&Object.hasOwn(s.extraHeld,id)?{extraHeld:{...s.extraHeld,[id]:null}}:{})};
  }
  function seedCoins(s){
    const coins={...s.coins};for(const card of available(s))coins[card]++;
    return {...s,coins};
  }
  function income(s,id){
    const sum={workers:0,power:0,priests:0,coins:0};
    for(const card of heldList(s,id)){
      const c=catalog[card]||{};
      sum.workers+=c.workers||0;sum.power+=c.power||0;sum.priests+=c.priests||0;sum.coins+=c.coins||0;
    }
    return sum;
  }
  function singleCardPoints(card,id,count,shipping){
    switch(card){
      case 'bonus-dwelling':return count('dwelling')+(id==='darklings'?count('landscape'):0);
      case 'bonus-trading':return 2*count('trading-post');
      case 'bonus-monument':return 4*(count('stronghold')+count('sanctuary'));
      case 'ms-b-large':return 4*(count('stronghold')+count('sanctuary')+count('shipyard')+count('market'));
      case 'bonus-voyage':return 3*shipping;
      default:return 0;
    }
  }
  function passPoints(s,id,board,shipping){
    const count=(b)=>board.filter(h=>h.owner===id && h.building===b).length;
    return heldList(s,id).reduce((n,card)=>n+singleCardPoints(card,id,count,shipping),0);
  }
  return Object.freeze({catalog,name,fixed,heldList,create,available,take,takePair,seedCoins,returnCard,income,passPoints});
});
