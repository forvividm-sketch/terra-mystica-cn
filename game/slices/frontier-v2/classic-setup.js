(function(root,factory){
  if(typeof module==='object' && module.exports)module.exports=factory(require('./classic-bonus.js'),require('./classic-factions.js'));
  else root.FrontierSetup=factory(root.FrontierBonus,root.FrontierClassicFactions);
})(globalThis,function(bonusRules,roster){
  'use strict';
  // Printed faction boards; VP use the publisher's adjustment for the original map (B03/B04).
  const seats={
    witches:['女巫','forest',15,3,5,20],engineers:['工程师','mountains',10,2,3,15],
    desert:['游牧民','desert',15,2,5,20],wasteland:['混沌法师','wasteland',15,4,5,20],
    lakes:['群居族','lakes',20,8,3,20]
  };
  for(const [id,name] of [['auren','奥伦族'],['cultists','教徒'],['dwarves','矮人'],['fakirs','苦行僧'],
    ['alchemists','炼金术士'],['darklings','黑暗族'],['halflings','半身人'],['giants','巨人'],['mermaids','美人鱼']]){
    const p=roster.start(id);seats[id]=[name,roster.catalog[id].terrain,p.coins,p.workers,p.bowls[0],p.vp,p.priests];
  }
  function begin(s,board,bonus,bridgeSites=[],expansionStarts={}){
    const order=s.order, standard=order.filter(id=>id!=='wasteland'&&id!=='atlanteans');
    const queue=[...standard,...[...standard].reverse(),...order.filter(id=>id==='desert'),...order.filter(id=>id==='wasteland'||id==='atlanteans')];
    const expectedBonus=order.length+3+(order.includes('archivists')?1:0);
    if(s.actions.length || s.round!==1 || board.some(h=>h.building||h.owner) || new Set(board.map(h=>h.id)).size!==board.length ||
        bonusRules.available(bonus).length!==expectedBonus || order.some(id=>bonus.held[id]!==null) ||
        bonus.pool.some(id=>bonus.coins[id]!==0))throw Error('自由开局需要空白地图、全新奖励卡池与席位。');
    const players={};
    for(const id of order){
      if(expansionStarts[id]){players[id]={...s.players[id],...expansionStarts[id]};continue;}
      const [,home,coins,workers,i,vp,priests=0]=seats[id];
      if(board.filter(h=>h.terrain===home).length<queue.filter(who=>who===id).length)throw Error('地图缺少足够的起始地形。');
      players[id]={...s.players[id],coins,workers,priests,vp,bowls:[i,12-i,0]};
    }
    return {...s,players,board:board.map(h=>({...h})),bridges:[],bridgeSites:bridgeSites.map(edge=>({...edge})),
      bonus,setup:{queue},phase:'setup-dwelling',active:queue[0],log:['经典原图：开始放置起始住宅。']};
  }
  function options(s){
    if(s.phase==='setup-dwelling'){
      const isAtl=s.active==='atlanteans',p=s.players[s.active];
      const isSecondChg=s.active==='changelings' && s.board.some(h=>h.owner==='changelings');
      const reqTerrain=s.active==='changelings'?(isSecondChg?p.changelingTerrains?.B:p.changelingTerrains?.A):(p.startingTerrain||seats[s.active]?.[1]);
      return s.board.filter(h=>!h.owner&&!h.building&&h.terrain===reqTerrain&&
        (s.active!=='riverwalkers'||s.board.some(r=>r.terrain==='river'&&Math.max(Math.abs(h.q-r.q),Math.abs(h.r-r.r),Math.abs(h.q+h.r-r.q-r.r))===1)))
        .map(h=>({cmd:{type:'setup-dwelling',id:h.id},cell:h.id,label:isAtl?'放置起始要塞':'放置起始住宅',detail:'在 '+h.id+' 免费放置起始'+(isAtl?'要塞':'住宅')+'。'}));
    }
    if(s.phase==='setup-bonus')return bonusRules.available(s.bonus).map(id=>({cmd:{type:'setup-bonus',id},
      label:bonusRules.name?.(id)||id,detail:'领取首轮奖励卡。'}));
    return [];
  }
  function apply(s,cmd,who=s.active){
    if(who!==s.active || !cmd || typeof cmd!=='object' || Array.isArray(cmd) || Object.keys(cmd).length!==2 ||
        !Object.hasOwn(cmd,'id') || !Object.hasOwn(cmd,'type') || !options(s).some(o=>o.cmd.type===cmd.type&&o.cmd.id===cmd.id))
      throw Error('这项开局行动在当前席位或位置不合法。');
    let queue=s.setup.queue.slice(1),startIncome=false;
    const next={...s,actions:[...s.actions,{type:cmd.type,id:cmd.id}],log:[...s.log]};
    if(cmd.type==='setup-dwelling'){
      const special=s.players[who].setupTile,isAtl=who==='atlanteans';
      const chgSlot=who==='changelings'?(s.board.some(h=>h.owner==='changelings')?'B':'A'):null;
      next.board=s.board.map(h=>h.id!==cmd.id?h:{...h,...(special?{terrain:special}:{}),...(chgSlot?{pieceSlot:chgSlot}:{}),owner:who,building:isAtl?'stronghold':'dwelling'});
      if(chgSlot && s.players.changelings?.changelingSupply){
        const sup=s.players.changelings.changelingSupply,dw=[...sup.dwellings];
        const idx=dw.indexOf(chgSlot);if(idx>=0)dw[idx]=null;
        next.players={...s.players,changelings:{...s.players.changelings,changelingSupply:{...sup,dwellings:dw}}};
      }
      next.log.push((seats[who]?.[0]||s.players[who].factionName)+'在 '+cmd.id+' 放置起始'+(isAtl?'要塞':'住宅')+'。');
      if(!queue.length){next.phase='setup-bonus';queue=[...s.order].reverse();}
    }else{
      next.bonus=bonusRules.take(s.bonus,who,cmd.id).bonus;
      next.log.push((seats[who]?.[0]||s.players[who].factionName)+'领取'+(bonusRules.name?.(cmd.id)||cmd.id)+'作为首轮奖励卡。');
      if(!queue.length){
        next.bonus=bonusRules.seedCoins(next.bonus);next.phase='action';startIncome=true;
      }
    }
    next.active=queue[0]||s.starter;
    next.setup=queue.length?{queue}:null;
    return {state:next,startIncome};
  }
  return Object.freeze({begin,options,apply});
});
