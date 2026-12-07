(function(root,factory){
  if(typeof module==='object' && module.exports) module.exports=factory(()=>require('./classic-factions.js'));
  else root.FrontierTowns=factory(()=>root.FrontierClassicFactions);
})(globalThis,function(roster){
  'use strict';
  const elements=['fire','water','earth','air'], names={fire:'火',water:'水',earth:'地',air:'风'};
  // Original base set: two physical copies of each reward. Promo tiles are a separate set.
  const catalog=Object.freeze(Object.fromEntries([
    ['town-coins','铸币之城',5,'获得 6 钱币。'],['town-power','蓄能之城',6,'充 8 魔力。'],
    ['town-workers','工坊之城',7,'获得 2 工人。'],['town-cults','四教之城',8,'四条宗教轨各前进 1 格。'],
    ['town-priest','圣职之城',9,'从个人供应取 1 名祭司。'],['town-glory','荣誉之城',11,'没有额外收益。',1],
    ['town-two-keys','双钥之城',2,'本镇共获两把钥匙，四条宗教轨各前进 2 格。',1],
    ['town-voyage','帆渡之城',4,'可免费提升一级永久航运，并得新等级分。'],['town-carpet','飞毯之城',4,'苦行僧的飞毯可多跨一格。'],
    ['ms-t-shipping','远航之城',4,'免费提升一级航运，矮人或苦行僧改为提升范围标记。'],
    ['ms-t-ships','千帆之城',3,'可获得最多 2 艘船或 2 支商队。']
  ].map(([id,name,vp,text,copies=2])=>[id,Object.freeze({id,name,vp,copies,description:'得 '+vp+' 分；'+text})])));
  const strength={dwelling:1,'trading-post':2,temple:2,stronghold:3,sanctuary:3,shipyard:3,market:3,landscape:1};
  const buildingPower=(building,who)=>who==='dynion-geifr'&&strength[building]&&building!=='landscape'?2:who==='yetis'&&(building==='stronghold'||building==='sanctuary')?4:strength[building]||0;
  const base=['town-coins','town-power','town-workers','town-cults','town-priest'];
  const totalTiles=s=>s.merchants?(s.edition==='v3'?16:14):s.edition==='v3'?14:10;
  const travel=id=>id==='town-voyage'||id==='town-carpet';
  function shipVP(id,level){
    if(id==='riverwalkers'||id==='kingdom-of-ember')return undefined;
    const boards=roster().catalog,track=(boards[id]||boards.auren).shipping;
    return track?.advanceVp[level-track.initial-1];
  }
  function stock(s,who=s.active){
    const ids=s.merchants?[...base,...(s.edition==='v3'?['town-glory','town-two-keys']:[]),'ms-t-shipping','ms-t-ships']:
      s.edition==='v3'?[...base,'town-glory','town-two-keys',who==='fakirs'?'town-carpet':'town-voyage']:base;
    return ids.map(id=>({id,left:catalog[id].copies-(s.towns||[]).filter(t=>travel(id)?travel(t.tile):t.tile===id).length}));
  }
  function available(s,who=s.active){return stock(s,who).filter(t=>t.left>0).map(t=>t.id);}
  function keysLeft(s,who) {
    const p=s.players[who];return Math.max(0,(p.keys||0)-elements.filter(e=>p.cult[e]===10).length);
  }
  function cultCap(s,who,el) {
    if(s.players[who].cult[el]===10)return 10;
    return keysLeft(s,who)>0 && !s.order.some(id=>id!==who && s.players[id].cult[el]===10)?10:9;
  }
  function reconcile(s,who,adj) {
    if(!Array.isArray(s.towns))return s;
    const mine=s.board.filter(h=>h.owner===who), remaining=new Set(mine.map(h=>h.id)), owners=new Map();
    const groups=s.towns.slice();
    groups.forEach((t,i)=>{if(t.owner===who && !t.extra)for(const id of t.cells)owners.set(id,i);});
    let founded=0, extraKeys=0, changed=false;
    for(const start of mine){
      if(!remaining.delete(start.id))continue;
      const component=[start];
      for(let i=0;i<component.length;i++)for(const h of adj.get(component[i].id)){
        if(h.owner===who && remaining.delete(h.id))component.push(h);
      }
      const seeds=component.filter(h=>owners.has(h.id));
      if(seeds.length){
        // Keep each original town and spread its boundary only into unclaimed buildings.
        if(seeds.length!==component.length){
          const additions=new Map();
          for(let i=0;i<seeds.length;i++){
            const home=owners.get(seeds[i].id);
            for(const h of adj.get(seeds[i].id)){
              if(h.owner!==who || owners.has(h.id))continue;
              owners.set(h.id,home);seeds.push(h);
              if(!additions.has(home))additions.set(home,[]);
              additions.get(home).push(h.id);
            }
          }
          for(const [i,more] of additions)groups[i]={...groups[i],cells:groups[i].cells.concat(more).sort()};
          changed=true;
        }
      }else{
        const count=(component.some(h=>h.building==='sanctuary')||(who==='dynion-geifr'&&component.some(h=>h.building==='stronghold')))?3:4;
        const required=s.players[who].favors.includes('favor-fire-2')?6:7;
        const bridgeBonus=who==='architects'?(s.bridges||[]).filter(b=>b.owner==='architects'&&component.some(h=>h.id===b.a||h.id===b.b)).length:0;
        if(groups.length>=totalTiles(s) || component.length<count || component.reduce((n,h)=>n+buildingPower(h.building,who),0)+bridgeBonus<required)continue;
        const homeIdx=groups.length;
        const cells=component.map(h=>h.id).sort();
        let emberFields={};
        if(who==='kingdom-of-ember'){
          const maxP=Math.max(...component.map(h=>buildingPower(h.building,who)));
          const cands=component.filter(h=>buildingPower(h.building,who)===maxP).map(h=>h.id).sort();
          emberFields=cands.length===1?{anchorCell:cands[0]}:{anchorCell:null,anchorCandidates:cands};
        }
        groups.push({owner:who,cells,tile:null,...emberFields});
        for(const id of cells)owners.set(id,homeIdx);
        founded++;changed=true;
      }
      if(who==='lakes' && s.landscapes && mine.some(h=>h.building==='landscape')){
        const primary=[...new Set(component.map(h=>owners.get(h.id)).filter(i=>i!==undefined))];
        if(primary.length){
          const totalPower=component.reduce((n,h)=>n+buildingPower(h.building,who),0);
          const thresholds=s.players[who].favors.includes('favor-fire-2')?[12,18,24]:[14,21,28];
          const earned=thresholds.filter(th=>totalPower>=th).length;
          let claimed=(primary.length-1)+groups.filter(t=>t.owner===who && t.extra && primary.includes(t.origin)).length;
          const cells=component.map(h=>h.id).sort();
          while(claimed<earned && groups.length<totalTiles(s)){
            claimed++;extraKeys++;changed=true;
            groups.push({owner:who,cells,tile:null,extra:claimed+1,origin:primary[0]});
          }
        }
      }
    }
    if(!changed)return s;
    if(!founded && !extraKeys)return {...s,towns:groups};
    const p=s.players[who];
    const deferWitches=who==='witches' && s.landscapes && mine.some(h=>h.building==='landscape');
    const goblinFort=who==='goblins' && founded>0 && mine.some(h=>h.building==='stronghold');
    return {...s,towns:groups,players:{...s.players,[who]:{...p,keys:(p.keys||0)+founded+extraKeys,
      vp:p.vp+(who==='witches' && !deferWitches?5*founded:0),workers:p.workers+(who==='lakes'?3*founded:0),
      ...(goblinFort?{treasures:Math.min(12,(p.treasures||0)+founded)}:{})}}};
  }
  function summits(s,who,steps=1,extraKeys=0) {
    const open=elements.filter(e=>s.players[who].cult[e]>=10-steps && s.players[who].cult[e]<10 &&
      !s.order.some(id=>id!==who && s.players[id].cult[e]===10));
    const count=Math.min(open.length,keysLeft(s,who)+extraKeys);
    if(count===open.length || !count)return [open.slice(0,count)];
    const choices=[];
    for(let mask=1;mask<(1<<open.length);mask++){
      const set=open.filter((_,i)=>mask&(1<<i));if(set.length===count)choices.push(set);
    }
    return choices;
  }
  function rewardOptions(s,who) {
    const pendingTown=s.towns?.find(t=>t.owner===who && t.tile===null);
    if(!pendingTown)return [];
    const anchors=who==='kingdom-of-ember' && !pendingTown.anchorCell && pendingTown.anchorCandidates?.length>1 ? pendingTown.anchorCandidates : [null];
    return available(s,who).flatMap(id=>{
      const tile=catalog[id], p=s.players[who],level=p.shipping+1;
      if(id==='town-voyage'){
        const vp=Number.isInteger(p.shipping) && shipVP(who,level);
        const baseOpts=!vp?[{cmd:{type:'town',id},label:tile.name,detail:'得 4 分；永久航运无可提升等级。'}]:
          [{cmd:{type:'town',id},label:tile.name+' · 升至 '+level+' 级',detail:'得 4 分，免费提升航运并另得 '+vp+' 分。'},
           {cmd:{type:'town',id,advance:false},label:tile.name+' · 保持航运',detail:'得 4 分，不提升航运。'}];
        return anchors.flatMap(anc=>baseOpts.map(o=>anc?{cmd:{...o.cmd,anchor:anc},label:o.label+' · 置于 '+anc,detail:o.detail+'城镇板块置于 '+anc+' 下。'}:o));
      }
      const combos=id==='town-cults'?summits(s,who):id==='town-two-keys'?summits(s,who,2,1):[[]];
      return anchors.flatMap(anc=>combos.map(top=>{
        const cmd={type:'town',id};
        const choice=combos.length>1, desc=top.length?'登顶：'+top.map(e=>names[e]+'教').join('、')+'。':'';
        if(choice)cmd.summit=top.join(',');
        if(anc)cmd.anchor=anc;
        return {cmd,label:tile.name+(choice?' · '+top.map(e=>names[e]).join('、')+'登顶':'')+(anc?' · 置于 '+anc:''),detail:tile.description+desc+(anc?'城镇板块置于 '+anc+' 下。':'')};
      }));
    });
  }
  function reward(s,who,cmd,api){
    const option=rewardOptions(s,who).find(o=>Object.keys(cmd).length===Object.keys(o.cmd).length &&
      Object.keys(o.cmd).every(k=>Object.hasOwn(cmd,k)&&cmd[k]===o.cmd[k]));
    if(!option)throw Error('这块城镇板块或登顶选择已不可用。');
    const idx=s.towns.findIndex(t=>t.owner===who && t.tile===null), id=cmd.id;
    let p={...s.players[who],vp:s.players[who].vp+catalog[id].vp};
    if(id==='town-workers')p.workers+=2;
    if(id==='town-coins')p.coins+=6;
    if(id==='town-priest')p.priests+=Math.min(1,api.priestSupply(s,who));
    if(id==='town-power')p.bowls=api.charge(p,8);
    if(id==='town-carpet')p.carpetRangeBonus=(p.carpetRangeBonus||0)+1;
    if(id==='town-voyage' && cmd.advance!==false && Number.isInteger(p.shipping)){
      const bonus=shipVP(who,p.shipping+1);if(bonus){p.shipping++;p.vp+=bonus;}
    }
    if(id==='town-cults' || id==='town-two-keys'){
      const two=id==='town-two-keys',steps=two?2:1;
      const top=cmd.summit?cmd.summit.split(','):summits(s,who,steps,two?1:0)[0];
      if(two)p.keys++;
      for(const el of elements)p=api.advanceCult(p,el,steps,api.charge,top.includes(el)||p.cult[el]===10?10:9);
    }
    return {...s,players:{...s.players,[who]:p},towns:s.towns.map((t,i)=>{
      if(i!==idx)return t;
      const up={...t,tile:id,...(cmd.anchor?{anchorCell:cmd.anchor}:{})};
      delete up.anchorCandidates;
      return up;
    })};
  }
  // Several paid, free-spade and split-spade plans build on the same hex.
  // Their town outcome is identical; price the outcome once per immutable position.
  const projections=new WeakMap();
  function townValue(s,who,cmd,adj){
    if(!Array.isArray(s.towns) || s.towns.length>=totalTiles(s))return 0;
    const bridge=cmd.type==='spatial' && !!cmd.a && !!cmd.b;
    const favor=cmd.type==='favor' && cmd.id==='favor-fire-2';
    const building=cmd.landscape||cmd.type==='landscape-place'||cmd.type==='landscape-chaos'?'landscape':cmd.type==='sanctuary'||cmd.type==='stronghold'?cmd.type:cmd.type==='upgrade'||cmd.type==='swarm-trade'?'trading-post':
      cmd.type==='build' || cmd.type==='selkies-river' || cmd.type==='witch-flight' || cmd.build?'dwelling':null;
    if(!bridge && !favor && !building)return 0;
    const cell=cmd.type==='spatial'?cmd.cell:cmd.id;
    const key=who+':'+(bridge?cmd.a+':'+cmd.b:favor?'fire-2':cell+':'+building);
    let cache=projections.get(s);
    if(!cache){cache=new Map();projections.set(s,cache);}
    if(cache.has(key))return cache.get(key);
    let projection=s, graph=adj;
    if(favor){
      const p=s.players[who];
      projection={...s,players:{...s.players,[who]:{...p,favors:p.favors.concat('favor-fire-2')}}};
    }else if(bridge){
      const a=s.board.find(h=>h.id===cmd.a), b=s.board.find(h=>h.id===cmd.b);
      if(who==='architects'?(a.owner!==who && b.owner!==who):(a.owner!==who || b.owner!==who)){cache.set(key,0);return 0;}
      projection={...s,bridges:[...(s.bridges||[]),{a:cmd.a,b:cmd.b,owner:who}]};
      graph=new Map(adj);
      graph.set(a.id,adj.get(a.id).concat(b));graph.set(b.id,adj.get(b.id).concat(a));
    }else{
      const orig=s.board.find(h=>h.id===cell), placed={...orig,owner:who,building};
      projection={...s,board:s.board.map(h=>h===orig?placed:h)};
      graph=new Map(adj);
      for(const n of adj.get(cell))graph.set(n.id,adj.get(n.id).map(h=>h.id===cell?placed:h));
    }
    const n=reconcile(projection,who,graph).towns.length-s.towns.length;
    const score=n*(who==='witches'?31:23);cache.set(key,score);return score;
  }
  function rankReward(s,who,cmd,api){
    const next=reward(s,who,cmd,api).players[who], p=s.players[who];
    const workers=next.workers-p.workers, coins=next.coins-p.coins, priests=next.priests-p.priests;
    const ready=next.bowls[2]-p.bowls[2], prep=p.bowls[0]-next.bowls[0];
    const extra=s.edition==='v3'?(next.shipping-p.shipping||0)+((next.carpetRangeBonus||0)-(p.carpetRangeBonus||0))*2+
      Math.max(0,(next.keys||0)-(p.keys||0))*.5+elements.reduce((n,e)=>n+next.cult[e]-p.cult[e],0)*.3:0;
    return (next.vp-p.vp)+workers*(p.workers<2?2.4:1.1)+coins*(p.coins<3?1.1:.45)+
      priests*(p.workers<2?1.5:.8)+ready*.7+prep*.25+extra;
  }
  return Object.freeze({catalog,stock,available,shipVP,keysLeft,cultCap,buildingPower,reconcile,summits,rewardOptions,reward,townValue,rankReward});
});
