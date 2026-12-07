(function(root,factory){
  if (typeof module==='object' && module.exports) module.exports=factory();
  else root.FrontierPowerBot=factory();
})(globalThis,function(){
  'use strict';
  const wheel=['forest','lakes','swamp','plains','desert','wasteland','mountains'];
  const distance=(a,b)=>Math.max(Math.abs(a.q-b.q),Math.abs(a.r-b.r),Math.abs(a.q+a.r-b.q-b.r));
  function locationValue(board,cell,who) {
    const houses=board.filter(h=>h.owner===who);
    let land=0,contact=false,water=false;
    for(const h of board) {
      if(distance(cell,h)!==1)continue;
      if(h.owner){if(h.owner!==who)contact=true;continue;}
      if(h.terrain==='river'){water=true;continue;}
      const d=Math.abs(wheel.indexOf(cell.terrain)-wheel.indexOf(h.terrain));
      const steps=Math.min(d,7-d);
      land+=[2.8,1.5,.65,.3][steps]*(houses.some(own=>distance(own,h)===1)?.35:1);
    }
    const closest=houses.length?Math.min(...houses.map(h=>distance(h,cell))):0;
    return land+(contact?2:0)+(water?.5:0)+(closest===2?1.0:0);
  }
  function scrollValue(s,who,id) {
    const p=s.players[who],count=b=>s.board.filter(h=>h.owner===who && h.building===b).length;
    const w=p.workers<3?2.2:1.5, c=p.coins<4?.98:.65;
    const values={'bonus-treasury':6*c,'bonus-spade':2*c+2.4,'bonus-passage':p.shipping?2.7:3.2,
      'bonus-priest':2.8,'bonus-cult':4*c+1.8,'bonus-labour':w+1.8,'bonus-dwelling':2*c+count('dwelling'),
      'bonus-trading':w+2*count('trading-post'),'bonus-monument':2*w+4*(count('stronghold')+count('sanctuary')),
      'bonus-voyage':1.8+3*(p.shipping||0),
      'ms-b-large':2*w+4*(count('stronghold')+count('sanctuary')+count('shipyard')),
      'ms-b-trade':s.fleet?(s.fleet.ships[who].some(Boolean)?3:5)+Math.min(2,count('shipyard')):0,
      'ms-b-move':s.fleet?4+Number(!!s.fleet.docks[who]):0,
      'ms-b-ships':s.fleet?w+c+3*s.fleet.ships[who].filter(Boolean).length:0};
    return (values[id]??0)+(s.bonus.coins[id]||0)*c;
  }
  function classicChoice(s,difficulty,options,who) {
    if (!options.length)return null;
    if (difficulty==='easy' || options.length===1)return options[0].cmd;
    const value=({cmd})=>cmd.type==='setup-dwelling'?
      locationValue(s.board,s.board.find(h=>h.id===cmd.id),who):
      (cmd.bonus?scrollValue(s,who,cmd.bonus)+(cmd.bonus2?scrollValue(s,who,cmd.bonus2):0):cmd.id?scrollValue(s,who,cmd.id):0)+
      (cmd.track==='shipping'?(cmd.bonus==='bonus-voyage'||s.bonus?.held[who]==='bonus-voyage'?3.2:1.1):cmd.track==='dig'?1.5:0)+
      (who==='archivists'&&cmd.bonus?((s.bonus.coins[cmd.bonus]||0)+(cmd.bonus2?s.bonus.coins[cmd.bonus2]||0:0))*.6:0);
    return options.reduce((best,o)=>value(o)>value(best)?o:best).cmd;
  }
  function mapValue(cmd,s,api) {
    if (cmd?.type==='shipping') return api.shippingValue(s,cmd);
    if (cmd?.type==='dig-rate') return api.digValue(s);
    if (cmd?.type==='temple' || cmd?.type==='sanctuary' || cmd?.type==='stronghold' || cmd?.type==='favor-action' || cmd?.type==='auren-cult') return api.specialValue(s,cmd);
    const town=api.townValue?.(s,s.active,cmd)||0;
    const jump=(cmd?.type==='build'||cmd?.type==='transform') && api.rangePayment?.(s,s.active,cmd.id);
    const rangeValue=jump?.vp?3*jump.vp-.55*(jump.workers||0)-1.6*(jump.priests||0):0;
    const dig=cmd?.type==='transform'?api.transformSteps(s,cmd):0;
    const extra=dig?api.spadeBonus?.(s,s.active,dig,dig):null, bowls=s.players[s.active]?.bowls;
    const trait=extra?3*extra.vp+.65*Math.min(extra.power,2*bowls[0]+bowls[1]):0;
    if (cmd?.type==='upgrade' || cmd?.type==='swarm-trade') return (api.roundPoints(s,'trading-post') ? 12 : 1)+3*api.favorPoints(s,'trading-post')+town;
    if (cmd?.type==='build' || cmd?.type==='selkies-river' || cmd?.type==='witch-flight' || ['transform','sandstorm','fi-volcano'].includes(cmd?.type) && cmd.build) {
      return (api.roundPoints(s,'dwelling') ? 11 : 4)+3*api.roundPoints(s,'spade',dig)+3*api.favorPoints(s,'dwelling')+town + api.bridgeBuildValue(s,s.active,cmd.id)
        + (cmd.type==='witch-flight' ? 0.8 : cmd.type==='transform' ? -0.65 : 0)+rangeValue+trait;
    }
    if(cmd?.type==='transform')return 3*api.roundPoints(s,'spade',dig)+rangeValue+trait;
    return 0;
  }

  function choose(s,difficulty,legacy,api) {
    if (!legacy || s.phase==='after') return legacy;
    const who=api.actor(s), p=s.players[who], third=p.bowls[2];
    if (s.phase==='offer') {
      if (difficulty!=='standard' || !s.offer.cost || s.offer.cost>1 || p.passed && !api.futureRounds(s)) return legacy;
      const start=Math.min(p.bowls[0],s.offer.amount), ready=third+s.offer.amount-start;
      const usefulFour=(!s.usedPower?.coins && p.coins<3) || (!s.usedPower?.workers && p.workers<2);
      return usefulFour && third<4 && ready>=4 ? {type:'leech',accept:true} : legacy;
    }
    if (s.phase!=='action') return legacy;
    const base=mapValue(legacy,s,api);
    const later=api.futureRounds(s);
    const strong=base>=(later ? 12 : 11);
    const canAddTown=Array.isArray(s.towns) && s.board.filter(h=>h.owner===who).length>=3;
    if (strong && (!canAddTown || difficulty==='easy')) return legacy;
    // End scoring already cashes out the Alchemists at 2:1. Never undo an earlier
    // purchase of coins by immediately buying VP back. Only sell VP to unlock a move.
    const choices=api.economy(s).filter(x=>x.legal && x.kind!=='burn' && x.cmd.type!=='enlightened-token' && x.cmd.type!=='firewalkers-pyro' && x.cmd.id!=='coins-vp' &&
      (x.cmd.id!=='vp-coin' || p.coins<5 && p.vp>1));
    const priests=p.priests && s.cultOrders ? api.cultOptions(s).filter(o=>o.power>0 || api.cultRankingGain(s,who,o.cmd.id,o.to)>0) : [];
    if (difficulty==='easy') {
      if (legacy.type!=='pass') return legacy;
      const wanted=p.workers===0 && p.coins>=2 ? 'workers' : p.coins<2 && p.workers>0 ? 'coins' : null;
      return choices.find(x=>x.kind==='power' && x.cmd.id===wanted && !x.burn)?.cmd || priests[0]?.cmd || legacy;
    }

    let best=legacy, threshold=base;
    const mapOptions=api.mapOptions || api.options;
    const project=(paid)=>({...paid,phase:'action',active:who,afterRequested:false,offer:null,queue:[]});
    const bestMap=position=>mapOptions(position).reduce((hi,o)=>o.cell || o.cmd.type==='shipping' || o.cmd.type==='dig-rate' ? Math.max(hi,mapValue(o.cmd,position,api)) : hi,0);
    for (const x of choices) {
      if(strong)break;
      const cmd=x.cmd, publicAction=x.kind==='power';
      // The model prices the payment. A public action buys resources for a later turn;
      // the projection values possible builds, never promises the site will stay free.
      const paid=api.dispatch(s,publicAction ? {...cmd,after:true} : cmd,who);
      const nextScore=bestMap(publicAction ? project(paid) : paid);
      const loss=(publicAction ? 1 : 0.2) + (cmd.id==='vp-coin'?2.8:0) + x.burn*(later ? 1.6 : 1) +
        (cmd.id?.startsWith('power-') ? 0.3 : 0);
      const score=nextScore-loss;
      if (score>threshold) {threshold=score;best=cmd;}
    }
    // Short games reward usable power only; six-round tables also rank the cult tracks.
    if (priests.length) {
      const supply=api.priestSupply(s,who);
      const needsFour=(p.workers<2 && !s.usedPower.workers) || (p.coins<3 && !s.usedPower.coins);
      for (const o of priests) {
        const ready=Math.max(0,o.power-p.bowls[0]);
        const unlock=needsFour && third<4 && third+ready>=4;
        const permanent=o.cmd.slot!=='return';
        const lockCost=!permanent?0:later && supply===0?1.5:0.25;
        const score=0.55*o.power+0.8*ready+(unlock?2:0)-0.45-lockCost+2*api.cultRankingGain(s,who,o.cmd.id,o.to);
        if (score>threshold) {threshold=score;best=o.cmd;}
      }
    }
    if (api.spatial) for (const slot of api.spatial(s)) {
      if (!slot.legal) continue;
      const isBridge=slot.id==='bridge' || slot.id==='engineer-bridge' || slot.id==='architects-bridge' || slot.id==='atlanteans-bridge';
      for (const plan of api.plans(s,slot.id)) {
        const cmd=plan.cmd;
        if (cmd.take===false) continue;
        let score;
        if (isBridge) {
          // A bridge can join an entire town immediately, or open a build on the next turn.
          const paid=api.dispatch(s,{...cmd,after:true},who);
          score=bestMap(project(paid))-1.5-(slot.kind==='engineer'?0.7:0.4);
          if(who==='engineers')score+=3*(later+1)*(api.bridgePassPoints(paid,who)-api.bridgePassPoints(s,who));
        } else {
          const spadeVP=api.roundPoints(s,'spade',plan.spades||0);
          if(cmd.gain){
            const tracks=[cmd.element,cmd.secondElement].filter(Boolean),v=tracks.length?tracks.reduce((sum,el)=>sum+api.cultRankingGain(s,who,el,Math.min(9,p.cult[el]+1)),0):Math.min(2,plan.spades)*1.4;
            score=v+3*spadeVP-.3*slot.price-(cmd.burn||0);if(score>threshold){threshold=score;best=cmd;}continue;
          }
          if (!cmd.build && !spadeVP && !plan.rangeVP && !plan.factionVP && !plan.factionPower) continue;
          const workers=plan.workerCost ?? 1;
          score=(cmd.build?(api.roundPoints(s,'dwelling')?11:4)+3*api.favorPoints(s,'dwelling')+api.bridgeBuildValue(s,who,cmd.cell):0) +
            3*(spadeVP+(plan.rangeVP||0)+(plan.factionVP||0))+.65*Math.min(plan.factionPower||0,2*p.bowls[0]+p.bowls[1])-
            0.08*slot.price-0.2*(workers-1)-1.6*(plan.priestCost||0);
          if (cmd.second) {
            const prior=s.board.find(h=>h.id===cmd.second).terrain;
            const progress=api.terrainSteps(prior,api.homeTerrain)-api.terrainSteps(cmd.secondTerrain,api.homeTerrain);
            score+=0.12*progress;
          }
        }
        score+=(api.townValue?.(s,who,cmd)||0)-(cmd.burn||0)*(later?1.4:0.8);
        if(score>threshold) {threshold=score;best=cmd;}
      }
    }
    return best;
  }
  return Object.freeze({choose,classicChoice});
});
