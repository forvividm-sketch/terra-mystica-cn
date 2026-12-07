(function(root,factory){
  if(typeof module==='object'&&module.exports)module.exports=factory(require('./classic-rounds.js'),require('./merchants-map.js'),require('./merchants-fleet.js'));
  else root.FrontierHardBot=factory(root.FrontierRounds,root.FrontierMerchantsMap,root.FrontierMerchantsFleet);
})(globalThis,function(rounds,seaMap,seaFleet){
  'use strict';
  const elements=['fire','water','earth','air'],wheel=['forest','lakes','swamp','plains','desert','wasteland','mountains'];
  const typeKey=c=>c.type==='spatial'||c.type==='power'?c.type+':'+c.id:c.type;
  const key=c=>Object.keys(c).sort().map(k=>k+'='+c[k]).join(';');
  const landDist=(a,b)=>{const i=wheel.indexOf(a),j=wheel.indexOf(b);return i>=0&&j>=0?Math.min(Math.abs(i-j),7-Math.abs(i-j)):3;};
  const distance=(a,b)=>Math.max(Math.abs(a.q-b.q),Math.abs(a.r-b.r),Math.abs(a.q+a.r-b.q-b.r));
  const sum=xs=>xs.reduce((a,b)=>a+b,0);
  const soft=(n,first,second)=>Math.min(first,n)+Math.max(0,Math.min(n-first,second))*.52+Math.max(0,n-first-second)*.15;
  const cap=p=>2*p.bowls[0]+p.bowls[1],boats=(s,id)=>s.fleet?.ships?.[id]?.filter(Boolean).length||0;
  const endSoon=(s,api)=>api.futureRounds(s)===0;
  function standings(values,places){
    const rs=Object.entries(values).sort((a,b)=>b[1]-a[1]),out={};
    for(let i=0;i<rs.length;){
      let j=i+1;while(j<rs.length&&rs[i][1]===rs[j][1])j++;
      const value=rs[i][1]>0?Math.floor(sum(places.slice(i,j))/(j-i)):0;
      for(let k=i;k<j;k++)out[rs[k][0]]=value;i=j;
    }
    return out;
  }
  const margin=(s,id,values)=>values[id]-.72*Math.max(0,...s.order.filter(x=>x!==id).map(x=>values[x]));
  const cultMargin=(s,id,el,to)=>margin(s,id,standings(Object.fromEntries(s.order.map(x=>[x,x===id?to:(s.players[x].cult?.[el]||0)])),[8,4,2]));
  const terrain=(s,id,api)=>s.players[id].currentTerrain||api.homeOf(s,id);
  function affordableHome(p,t,home,id){
    if(id==='geologists'){
      if(!wheel.includes(t)||p.rocks?.includes(t))return 0;
      const d=p.ringTerrain?landDist(t,p.ringTerrain):2;
      return d===0?1:d===1?.92:.25;
    }
    if(id==='changelings'){
      const ct=p.changelingTerrains||{},sup=p.changelingSupply||{};
      if((sup.dwellingA||0)>0&&t===ct.A)return 1;
      if((sup.dwellingA||0)===0&&(sup.dwellingB||0)>0&&t===ct.B)return 1;
      if((sup.dwellingA||0)===0&&(sup.dwellingB||0)===0&&(sup.dwellingC||0)>0&&t===ct.C)return 1;
      if(Object.values(ct).includes(t))return .45;
      if(!wheel.includes(t))return 0;
      const d=landDist(t,ct.A||home);return d===1?.48:d===2?.15:.06;
    }
    if(id==='firewalkers')return wheel.includes(t)?((p.vp-(p.pyro??0))>=4?.65:.15):0;
    if(id==='kingdom-of-ember')return wheel.includes(t)?.45:0;
    if(id==='selkies'||id==='snow-shamans'){
      if(t==='ice')return 1;
      if(!wheel.includes(t))return 0;
      const d=landDist(t,p.startingTerrain||'lakes');
      return d===0?.72:d===1?.52:d===2?.15:.06;
    }
    if(t===home||id==='riverwalkers'&&p.unlocked?.includes(t))return 1;
    if(id==='riverwalkers')return 0;
    if(id==='dragonlords'||id==='acolytes')return wheel.includes(t)?.52:0;
    if(!wheel.includes(t))return 0;
    const d=id==='giants'?2:landDist(t,p.startingTerrain||home);
    if(id==='prospectors')return d===0?1:d===1?.68:d===2?.35:.18;
    return d===0?.7:d===1?.52:d===2?.15:.06;
  }
  function opportunities(s,id,api){
    const p=s.players[id],home=terrain(s,id,api),reach=api.buildReach(s,id),adj=api.geometry(s.board);
    let score=0;
    for(const h of s.board){
      if(h.owner||h.terrain==='river'||!reach.has(h.id))continue;
      const afford=affordableHome(p,h.terrain,home,id),neighbors=adj.get(h.id);
      score+=afford*(1+.35*Number(neighbors.some(t=>t.owner&&t.owner!==id)));
    }
    return soft(score,3,5);
  }
  function resources(p,id,left){
    const [i,ii,iii]=p.bowls,workers=p.workers,coins=p.coins,priests=p.priests;
    const tc=p.treasury?.coins||0,tw=p.treasury?.workers||0,tp=p.treasury?.priests||0;
    const cash=id==='alchemists'?.50:.333;
    const banked=left?1.58*(cash*2*(tc+tw+tp)+tw*1.05+tc*.46+tp*1.85):0;
    // Every token has cash-out value; the first few workers/priests are worth more
    // because they unlock legal buildings and permanent cult slots.
    return banked+cash*(coins+workers+priests+iii+.5*ii)+
      soft(workers,3,4)*(left?.98:.55)+soft(coins,5,7)*(left?.50:.28)+
      soft(priests,2,3)*(left?1.65:1.4)+Math.min(iii,6)*(left?.78:.55)+Math.min(ii,8)*(left?.20:.08)+
      Math.min(9,i+ii+iii)*(left?.52:.08);
  }
  function position(s,id,api){
    const p=s.players[id],left=api.futureRounds(s),edge=api.geometry(s.board,s.bridges);
    const own=s.board.filter(h=>h.owner===id&&h.building),counts={},seen=new Set(),towns=(s.towns||[]).filter(t=>t.owner===id);
    for(const h of own)counts[h.building]=(counts[h.building]||0)+1;
    const inc=api.income(s,id),horizon=Math.min(3.1,left*.83),value={score:p.vp};
    value.stock=resources(p,id,left);
    value.production=horizon*(inc.workers*1.28+inc.coins*.65+inc.priests*2.16+inc.power*.48+(inc.ships||0)*(s.fleet?.docks[id]?1.85:.35));
    value.cults=0;
    for(const el of elements){
      const step=p.cult?.[el]||0;
      value.cults+=cultMargin(s,id,el,step)/(1+left*.52)+step*.24;
      // A step crossing next cleanup's threshold is useful even before a rank changes.
      for(let k=0;k<=Math.min(2,left-1);k++){
        const t=rounds.tiles[s.roundTiles?.[s.round-1+k]];
        if(t?.track===el)value.cults+=Math.floor(step/t.divisor)*t.amount*({workers:1.4,coins:.65,spades:1.7,ships:2,priests:2,shipping:3,power:.5}[t.resource]||0)/(1+k*.9);
      }
    }
    value.land=opportunities(s,id,api)*(left?.87:.42)+(own.length*(left?1.22:.85))+
      own.filter(h=>h.building==='dwelling'&&edge.get(h.id).some(t=>t.owner&&t.owner!==id)).length*(left?.62:.2);
    const linked=new Set(towns.flatMap(t=>t.cells)),extent={dwelling:1,'trading-post':2,temple:2,shipyard:3,stronghold:id==='yetis'?4:3,sanctuary:id==='yetis'?4:3,landscape:2};
    let potential=0;
    for(const start of own){
      if(seen.has(start.id)||linked.has(start.id))continue;
      const group=[start];seen.add(start.id);
      for(let n=0;n<group.length;n++)for(const h of edge.get(group[n].id)){
        if(h.owner===id&&!seen.has(h.id)&&!linked.has(h.id)){group.push(h);seen.add(h.id);}
      }
      const strength=sum(group.map(h=>extent[h.building]||0)),need=group.some(h=>h.building==='sanctuary')?3:4;
      potential+=Math.min(1,group.length/need)**2*Math.min(1,strength/(p.favors?.includes('favor-fire-2')?6:7))**2;
    }
    value.towns=potential*4.4+towns.length*6.7;
    value.favors=0;
    const f=p.favors||[];
    for(const face of f){
      if(face==='favor-earth-1')value.favors+=Math.min(5,left+.6)*2.35;
      if(face==='favor-water-1')value.favors+=Math.min(4,left+.5)*2;
      if(face==='favor-air-1')value.favors+=(left+1)*[0,2,3,3,4][Math.min(4,counts['trading-post']||0)];
      if(face==='favor-water-2')value.favors+=(left+.6)*1.05;
      if(face==='ms-f-air')value.favors+=(left+1)*Math.min(5,Math.ceil((s.fleet?.markers[id].length||0)/3)+1);
      if(face==='ms-f-earth')value.favors+=(left+.7)*(s.fleet?.docks[id]?1.6:.4);
    }
    const fort=counts.stronghold;
    if(fort){
      const uses=left+(p.strongholdUsed||p.flightUsed?0:1);
      value.fort=({witches:3.4,lakes:4.1,desert:3.4,giants:3.1,wasteland:.55,auren:1.5,
        dwarves:1.5,fakirs:1.1,yetis:2.65,shapeshifters:1.65,acolytes:1.8,alchemists:1.6,
        'ice-maidens':3*(counts.temple||0),enlightened:3.6,conspirators:2.4,prospectors:2.2,
        'time-travelers':2.8,selkies:3.2,geologists:2.2}[id]||0)*uses+
        ({archivists:2.6,treasurers:2.4,'kingdom-of-ember':3.4,firewalkers:1.6,changelings:1.5,
          prospectors:1.8,goblins:.8,djinn:.7,architects:.8,'dynion-geifr':.7,wisps:.8,'snow-shamans':.8}[id]||0)*(left+.35);
    }
    if(s.landscapes && counts.landscape){
      value.landscape=3.4+left*.55+
        (id==='auren'?sum(elements.map(e=>p.cult[e]>=8&&p.cult[e]<10?1.1:0)):
         id==='witches'?.8*left:id==='mermaids'?.7*left:id==='cultists'||id==='desert'?.85*left:
         id==='fakirs'?.9*left:id==='halflings'?.35*(counts.dwelling||0):0);
    }
    value.faction=Number.isInteger(p.shipping)?p.shipping*(left?.7:.15):0;
    if(Number.isInteger(p.digRate))value.faction+=(3-p.digRate)*Math.min(3,left+.3)*.8;
    if(id==='riverwalkers')value.faction+=(p.unlocked?.length||0)*(left?.55:0);
    if(id==='dragonlords')value.faction+=Math.min(5,sum(p.bowls))*(left?1.25:.5);
    if(id==='acolytes')value.faction+=sum(elements.map(e=>Math.min(2,Math.floor((p.cult[e]||0)/3))))*(left?.7:.25);
    if(id==='chash-dallah')value.faction+=(p.chashTrack||0)*(left?1.45:.6);
    if(id==='djinn')value.faction+=(p.lamps||0)*(left?1.6:.4);
    if(id==='goblins')value.faction+=(p.treasures||0)*(left?1.75:.8);
    if(id==='children-of-the-wyrm')value.faction+=(12-(p.wyrmTokens??12))*.35;
    if(id==='atlanteans')value.faction+=(p.atlanteansMilestones?.length||0)*1.4;
    if(id==='firewalkers')value.faction+=Math.min(8,Math.max(0,p.vp-(p.pyro??0)))*(left?.38:.08)+((counts.temple||0)>=2?left*1.8:0);
    if(id==='kingdom-of-ember')value.faction+=Math.min(8,sum(Object.values(s.emberStacks||{})))*(left?.65:.15);
    if(id==='geologists')value.faction+=(p.rocks?.length||0)*.42;
    if(id==='changelings'&&p.changelingSupply&&!p.changelingSupply.slot9)value.faction+=2.2;
    if(s.fleet){
      const markers=s.fleet.markers[id].length,n=boats(s,id);
      value.fleet=n*(left?1.1:.25)+Number(!!counts.shipyard)*(left?1.8:.4)+
        ((s.bonus.held[id]==='ms-b-ships'||s.bonus.extraHeld?.[id]==='ms-b-ships')?3*n:0);
      if(s.fireIce.final==='trade-markers')value.fleet+=margin(s,id,standings(Object.fromEntries(s.order.map(w=>[w,s.fleet.markers[w].length])),[18,12,6]))/(1+.65*left);
      value.fleet+=markers*(left?.22:.05);
    }
    return sum(Object.values(value));
  }
  function heldScore(s,id,card){
    const own=s.board.filter(h=>h.owner===id),n=k=>own.filter(h=>h.building===k).length;
    return {'bonus-trading':2*n('trading-post'),'bonus-dwelling':n('dwelling')+(id==='darklings'?n('landscape'):0),'bonus-monument':4*(n('stronghold')+n('sanctuary')),
      'ms-b-large':4*(n('stronghold')+n('sanctuary')+n('shipyard')),'bonus-voyage':3*(s.fleet?.ranges?.[id]||s.players[id].shipping||0),
      'ms-b-ships':3*boats(s,id)}[card]||0;
  }
  function scroll(s,id,c,api){
    const p=s.players[id],card=c.bonus||c.id,coin=p.coins<5?1:.72,work=p.workers<3?1.9:1.34;
    const v={'bonus-treasury':6*coin,'bonus-labour':work+2,'bonus-passage':2+(p.shipping===0?1.3:0),
      'bonus-spade':2*coin+2.8,'bonus-priest':2.75,'bonus-cult':4*coin+1.45,'bonus-dwelling':2*coin+1,
      'bonus-trading':work+.8,'bonus-monument':2*work+.8,'bonus-voyage':1.6,'ms-b-large':2*work+1,
      'ms-b-ships':coin+work+(s.fleet?.docks[id]?1:0),'ms-b-move':s.fleet?.docks[id]?5.6:.5,'ms-b-trade':s.fleet?.docks[id]?4.9:.7};
    const trackBonus=c.track==='shipping'?((s.bonus?.held[id]==='bonus-voyage'?3:0)+(card==='bonus-voyage'?3:.9)):c.track==='dig'?1.5:0;
    const baseVal=trackBonus+(card?(s.bonus?.coins[card]||0)*(coin+(id==='archivists'?.55:0))+(v[card]||0)+heldScore(s,id,card):0);
    if(c.bonus2){
      const c2=c.bonus2;
      return baseVal+(s.bonus?.coins[c2]||0)*(coin+(id==='archivists'?.55:0))+(v[c2]||0)+heldScore(s,id,c2);
    }
    return baseVal;
  }
  const sameCell=(s,id)=>s.board.find(h=>h.id===id),portCache=new WeakMap(),colorCache=new WeakMap();
  function colorSites(s,id,color,api){
    let cache=colorCache.get(s);if(!cache){cache=new Map();colorCache.set(s,cache);}
    const k=id+'|'+color;if(cache.has(k))return cache.get(k);
    const reach=api.buildReach(s,id),edge=api.geometry(s.board);
    const value=sum(s.board.filter(h=>!h.owner&&h.terrain===color&&reach.has(h.id)).map(h=>
      1+.5*Number(edge.get(h.id).some(x=>x.owner&&x.owner!==id))));
    cache.set(k,value);return value;
  }
  function portScore(s,id,at,api,allowBoost=true){
    const t=sameCell(s,at);if(!t)return 0;
    let cache=portCache.get(s);if(!cache){cache=new Map();portCache.set(s,cache);}
    const river=id==='riverwalkers'&&t.terrain==='river',base=id+'|'+at,k=river&&!allowBoost?base+'|free':base;
    if(cache.has(k))return cache.get(k);
    const land=id==='dwarves'||id==='fakirs',geo=api.geometry(s.board,land?s.bridges:undefined),near=geo.get(at),p=s.players[id],past=s.fleet.markers[id];
    let sites=0;
    for(const h of land?[t]:near)if(!h.owner&&h.terrain!=='river')sites+=affordableHome(p,h.terrain,terrain(s,id,api),id);
    if(river){
      // Ask the fleet rules about one future sailing from this water tile, preserving trade reservations and power.
      const f=s.fleet,probe={...s,fleet:{...f,ships:{...f.ships,[id]:[at,null,null]},movement:{id,source:'board',moved:[]}}};
      const all=[],free=[];
      for(const o of seaFleet.moveOptions(probe,id,seaMap.canals(s.fireIce.map))){
        if(!o.trade)continue;
        const h=sameCell(s,o.cell),value=['stronghold','sanctuary','shipyard'].includes(h.building)?1.7:1;
        const v=value*(o.cmd.pay?.55:1)/(1+.34*(o.steps-1));
        all.push(v);if(!o.cmd.pay)free.push(v);
      }
      const score=xs=>sum(xs.sort((a,b)=>b-a).slice(0,4))*1.07+Math.min(3,sites)*.75;
      cache.set(base,score(all));cache.set(base+'|free',score(free));return cache.get(k);
    }
    const range=(land?s.fleet.ranges[id]:p.shipping)+(s.bonus.held[id]==='bonus-passage'?1:0);
    const reach=Math.min(6,Math.max(2,range+2)),canals=land?[]:seaMap.canals(s.fireIce.map),queue=[[t,0]],seen=new Set([at]),customers=[];
    for(let i=0;i<queue.length;i++){
      const [h,dist]=queue[i];if(dist===reach)continue;
      const next=[...geo.get(h.id)];
      for(const link of canals){
        const opposite=link.a===h.id?link.b:link.b===h.id?link.a:null;
        if(opposite){const cell=sameCell(s,opposite);if(cell)next.push(cell);}
      }
      for(const dest of next){
        if(seen.has(dest.id))continue;seen.add(dest.id);
        if(dest.owner&&dest.owner!==id&&!past.includes(dest.id)){
          const value=['stronghold','sanctuary','shipyard'].includes(dest.building)?1.7:1;
          customers.push(value*(dist<Math.max(1,range)?1:.55)/(1+.34*dist));
        }
        if(land||dest.terrain==='river')queue.push([dest,dist+1]);
      }
    }
    customers.sort((a,b)=>b-a);const v=sum(customers.slice(0,4))*1.07+Math.min(3,sites)*.75;
    cache.set(k,v);return v;
  }
  function sailing(s,id,rows,api){
    const p=s.players[id],late=endSoon(s,api),shipRows=rows.filter(o=>o.cmd.type==='sea-sail');
    if(!shipRows.length)return {cmd:rows[0]?.cmd,value:0};
    const held=s.bonus.held[id],past=s.fleet.markers[id],left=api.futureRounds(s);
    const markerBonus=s.fireIce?.final==='trade-markers'?(1+Math.max(0,margin(s,id,standings(Object.fromEntries(s.order.map(w=>[w,s.fleet.markers[w].length+Number(w===id)])),[18,12,6]))-
      margin(s,id,standings(Object.fromEntries(s.order.map(w=>[w,s.fleet.markers[w].length])),[18,12,6])))/(1+left*.85)):0;
    const byShip=new Map();
    for(const row of shipRows){
      const c=row.cmd,h=sameCell(s,c.to),from=s.fleet.ships[id][c.ship];
      const trade=h.owner && h.owner!==id && !past.includes(h.id);
      let v,drained=0;
      if(trade){
        const worker=p.workers===0&&!late?2:late?.45:1.4,priest=p.priests===0?2.7:1.7;
        v=({dwelling:1+worker,'trading-post':1.7+Math.min(2,cap(p))*.62,temple:1+Math.max(1.4,Math.min(3,cap(p))*.65),
          sanctuary:2+Math.max(priest,2.25),stronghold:3.4+(id==='riverwalkers'?0:2.7),shipyard:4.7,market:4.7}[h.building]||1)+
          markerBonus+api.roundPoints(s,'trade')+Number(held==='ms-b-trade')+Number(p.favors?.includes('ms-f-earth'))*(h.building==='dwelling'?1:1.6);
        v-=held==='ms-b-ships'?(late?3.6:2.3):(late?.14:.65);
        if(h.owner==='yetis'&&h.building==='stronghold'&&cap(s.players[h.owner])>0)v-=.2;
      }else{
        const ready=p.bowls[2]>Number(c.pay===3),weight=late?.42:.77;
        const gain=portScore(s,id,c.to,api,ready)-portScore(s,id,from,api,ready);
        v=gain*weight-(c.to===from?.15:.05);
        if(id==='riverwalkers'&&ready&&p.bowls[2]<=boats(s,id))
          drained=(portScore(s,id,c.to,api,false)-portScore(s,id,from,api,false)-gain)*weight;
      }
      v-=c.pay?(c.pay===2?.40:.90):0;
      const options=byShip.get(c.ship)||[];options.push({c,v,drained,dst:trade?c.to:null,trade});byShip.set(c.ship,options);
    }
    // At most three ships. Assign distinct trade destinations jointly; a greedy
    // first landing can strand a second ship that had only that one customer.
    const groups=[...byShip.values()].map(a=>a.sort((x,y)=>y.v-x.v).slice(0,8));
    let best=null,bestValue=rows.some(o=>o.cmd.type==='sea-end-move')?0:-Infinity;
    function walk(i,total,chosen,taken,pay2,pay3){
      if(i===groups.length){
        if(pay3&&pay3===p.bowls[2]&&id==='riverwalkers')for(const r of chosen)total+=r.drained;
        if(chosen.length&&total>bestValue+1e-7){bestValue=total;best=chosen[0].c;}return;
      }
      walk(i+1,total,chosen,taken,pay2,pay3);
      for(const r of groups[i]){
        if(r.v<0&&chosen.length || r.dst&&(taken.has(r.dst)||past.length+s.fleet.trades.length+taken.size>=15))continue;
        const a=pay2+Number(r.c.pay===2),b=pay3+Number(r.c.pay===3);if(a>p.bowls[1]||b>p.bowls[2])continue;
        const reserved=new Set(taken);if(r.dst)reserved.add(r.dst);
        walk(i+1,total+r.v,[...chosen,r],reserved,a,b);
      }
    }
    walk(0,0,[],new Set(),0,0);
    return {cmd:best||rows.find(o=>o.cmd.type==='sea-end-move')?.cmd||shipRows[0].cmd,value:Math.max(0,bestValue)};
  }
  function prior(s,id,row,api){
    const c=row.cmd,t=c.type,p=s.players[id],left=api.futureRounds(s),b=row.bill||row;
    const grade=(b.vp||0)-.7*(b.workers??row.workerCost??0)-.34*(b.coins??row.coinCost??0)-1.35*(b.priests??row.priestCost??0);
    if(t==='pass')return .03*(s.bonus?scroll(s,id,c,api):0);
    if(t==='power')return ({workers:p.workers<=1?7:4,coins:p.coins<5?8:4,priest:4}[c.id]||2)-(c.burn||0);
    if(t==='send-priest')return (row.to-row.from)*.55+row.power*.45+(cultMargin(s,id,c.id,row.to)-cultMargin(s,id,c.id,row.from))/(1+left*.5);
    if(t==='stronghold'||t==='temple'||t==='sanctuary'||t==='shipyard')return grade+6+Math.min(2,left);
    if(t==='shipping'||t==='dig-rate')return row.vp-2.1;
    if(t==='sea-begin')return Math.max(-1,row.seaScore||0)*.48;
    if(t==='sea-obtain')return (boats(s,id)?1:5)-Number(c.source==='power')*1.5;
    if(t==='sea-favor')return 3.5;
    if(t==='convert'||t==='burn'||t==='enlightened-token'||t==='firewalkers-pyro')return -8;
    if(t==='chash-advance')return 4.2+left*.6;
    if(t==='enlightened-power'||t==='prospectors-coins'||t==='time-travelers-power')return 5.5;
    if(t==='goblin-treasure')return 4.5;
    if(t==='conspirators-swap'||t==='djinn-swap')return 3.2;
    if(t==='geologists-rock')return 3.5;
    if(t==='ember-lava-start')return 6.8;
    if(t==='spatial'){
      if(c.take===false)return -20;
      if(c.a)return 2;
      const digVp=api.roundPoints(s,'spade',row.spades||0)+(row.rangeVP||0)+(row.factionVP||0);
      return grade+digVp+(c.gain?2:c.build?5.2:.5)+Number(!!c.second)*.8-(c.burn||0);
    }
    if(t==='fi-shift')return 1.5*soft(colorSites(s,id,c.terrain,api),3,4)+(c.spend?1:0)-2.5;
    if(row.cell){
      const owner=sameCell(s,row.cell),adj=owner&&api.geometry(s.board).get(owner.id);
      const joins=adj?.filter(h=>h.owner===id).length||0;
      const obj=Number(t==='build'||t==='selkies-river'||t==='ember-lava-start'||c.build||c.landscape||t==='landscape-place'||t==='witch-flight')+Number(t==='upgrade'||t==='swarm-trade');
      const trackCost=t==='fi-volcano'&&c.element?cultMargin(s,id,c.element,p.cult[c.element]-(row.payment?.cost||3))-cultMargin(s,id,c.element,p.cult[c.element]):0;
      return grade+trackCost/(1+left*.52)+obj*(3+Math.min(2,joins)*.68)+Number(t==='upgrade'&&!!left)*1.2+
        Number(c.ship!==undefined)*-.22+(c.remove?(-sum(c.remove.split(',').map((n,i)=>Number(n)*(.32+i*.47)))):0);
    }
    return 0;
  }
  function projections(s,id,rows,standard,api){
    const anchor=key(standard),buckets=new Map(),all=[];
    for(const row of rows){
      const c=row.cmd,k=key(c);if((c.type==='convert'||c.type==='burn'||c.type==='enlightened-token'||c.type==='firewalkers-pyro')&&k!==anchor)continue;
      if(c.take===false||c.type==='pass'||c.type==='double-turn'||(c.type==='transform'&&!c.build&&!c.landscape&&!api.roundPoints(s,'spade')&&id!=='halflings'&&id!=='darklings'&&id!=='prospectors'))continue;
      const f=typeKey(c),record={row,rank:prior(s,id,row,api)+(k===anchor?.77:0),key:k,f};
      const b=buckets.get(f)||[];b.push(record);buckets.set(f,b);all.push(record);
    }
    const ordered=(a,b)=>b.rank-a.rank;
    for(const b of buckets.values())b.sort(ordered);
    const pick=[],seen=new Set();
    function put(r){if(r&&!seen.has(r.key)){pick.push(r.row);seen.add(r.key);}}
    put(all.find(r=>r.key===anchor)||(!['pass','double-turn'].includes(standard.type)?{key:anchor,row:{cmd:standard}}:null));
    [...buckets.values()].map(x=>x[0]).sort(ordered).slice(0,15).forEach(put);
    all.sort(ordered).some(r=>{put(r);return pick.length>=23;});
    return pick;
  }
  function action(s,id,standard,api){
    if(standard.type==='double-turn'||standard.type==='river-town')return standard;
    const rows=[...api.moves(s),...api.cultOptions(s),...api.economicMoves(s).filter(o=>o.legal)];
    for(const slot of api.spatial(s))if(slot.legal)rows.push(...api.plans(s,slot.id));
    const candidates=projections(s,id,rows,standard,api);
    const passes=rows.filter(o=>o.cmd.type==='pass'),left=api.futureRounds(s),anchor=key(standard);
    let answer=passes.length?((s.bonus&&left)||passes.length>1?passes.reduce((a,b)=>scroll(s,id,b.cmd,api)>scroll(s,id,a.cmd,api)?b:a):passes[0]).cmd:standard;
    let best=passes.length?-.06:-Infinity;
    const old=position(s,id,api),oldF=s.players[id].favors||[],oldTown=(s.towns||[]).filter(t=>t.owner===id).length;
    let startBoard;
    const scored=new Map(),p=s.players[id];
    for(const r of candidates){
      const c=r.cmd,k=key(c),n=api.dispatch(s,c,id);
      let v=position(n,id,api)-old+(k===anchor?.52:0);
      const gainTown=(n.towns||[]).filter(t=>t.owner===id).length-oldTown;
      if(gainTown>0)v+=3.5*gainTown;
      if(n.pendingFavor?.remaining && !s.pendingFavor){
        const tile=oldF.includes('favor-earth-1')?'favor-water-1':'favor-earth-1';
        v+=Math.min(13,3.8+left*1.22)*n.pendingFavor.remaining*(oldF.includes(tile)?.68:1);
      }
      if(c.type==='sea-begin')v+=sailing(n,id,api.moves(n),api).value;
      if(c.type==='sea-obtain' && n.seaJobs?.length)v+=(s.bonus.held[id]==='ms-b-ships'?3:0)+(boats(s,id)?1.25:3.6);
      if(c.type==='shipyard' && n.seaJobs?.length)v+=1.75;
      if(c.type==='stronghold'&&id==='halflings')v+=4;
      if(c.type==='stronghold'&&id==='riverwalkers')v+=1.8;
      if(c.type==='send-priest'&&c.slot!=='return')v-=.23;
      if(c.type==='upgrade'||c.type==='swarm-trade')v+=left?1.15:.65;
      if(c.type==='shipping')v+=left?.65:0;
      if(c.type==='transform'&&!c.build)v-=.7;
      if(s.bonus&&s.bonus.held[id]!=='ms-b-ships')v+=heldScore(n,id,s.bonus.held[id])-heldScore(s,id,s.bonus.held[id]);
      if(s.bonus?.extraHeld?.[id]&&s.bonus.extraHeld[id]!=='ms-b-ships')v+=heldScore(n,id,s.bonus.extraHeld[id])-heldScore(s,id,s.bonus.extraHeld[id]);
      if(c.type==='convert'||c.type==='burn'||c.type==='enlightened-token'||c.type==='firewalkers-pyro'){
        // Conversion alone cannot be a plan. Count only a distinct major action
        // newly unlocked by this payment; leave arbitrage cycles to nobody.
        const oldTypes=new Set(rows.filter(o=>o.cmd.cell||o.cell||['shipping','dig-rate'].includes(o.cmd.type)).map(o=>key(o.cmd)));
        const unlocked=api.moves(n).filter(o=>!oldTypes.has(key(o.cmd))&&(o.cell||['shipping','dig-rate'].includes(o.cmd.type)));
        v=unlocked.length?Math.max(...unlocked.map(o=>prior(n,id,o,api)))*.75-.5:-5;
      }
      if(api.scoreBoard && left<=1 && (s.board!==n.board||s.bridges!==n.bridges||p.shipping!==n.players[id].shipping||c.type==='shipping')){
        // Only shortlisted legal continuations receive the exact end-network comparison.
        startBoard??=api.scoreBoard(s,id);
        const signature=[c.type,c.cell||c.id,c.a,c.b,c.build,c.terrain].join('|');
        if(!scored.has(signature))scored.set(signature,api.scoreBoard(n,id));
        const z=scored.get(signature);
        v+=((z.area-startBoard.area)+(s.fireIce?.final==='trade-markers'?0:z.extra-startBoard.extra))*(left?.45:.84)+
          Math.min(3,z.size-startBoard.size)*.48+(z.extraValue-startBoard.extraValue)*.12;
      }
      if(v>best+1e-7){best=v;answer=c;}
    }
    return answer;
  }
  function choose(s,standard,api){
    if(!standard)return null;
    const id=api.actor(s),phase=s.phase,p=s.players[id];if(!p)return standard;
    if(phase==='action')return action(s,id,standard,api);
    if(phase==='after'||phase==='done')return standard;
    const rows=api.moves(s);
    if(rows.length<2)return rows[0]?.cmd||standard;
    if(phase==='sea-move')return sailing(s,id,rows,api).cmd;
    const left=api.futureRounds(s),anchor=key(standard);
    if(phase==='offer'){
      const o=s.offer,a=Math.min(o.amount,p.bowls[0]),b=o.amount-a;
      const use=left?(.62*a+1.05*b):(.32*a+.70*b);
      const needed=p.bowls[2]<4&&p.bowls[2]+b>=4&&(!p.passed||left);
      const netPower=use+(needed?.9:0)-o.cost;
      if(o.campCoin){
        const coinVal=left?.58:.33;
        if(o.amount>0 && netPower>=coinVal)return {type:'leech',accept:true};
        return {type:'leech',accept:'coin'};
      }
      return {type:'leech',accept:o.cost===0||netPower>0};
    }
    if(phase==='fi-benefit'&&s.fiToken){
      return rows.find(r=>r.cmd.take===(left>0 || sum(p.bowls)<5&&p.bowls[2]===3))?.cmd||standard;
    }
    if(phase==='setup-bonus')return rows.reduce((a,b)=>scroll(s,id,b.cmd,api)>scroll(s,id,a.cmd,api)?b:a).cmd;
    if(phase==='setup-dwelling'){
      const coastal=s.fleet&&!s.board.some(h=>h.owner===id&&api.geometry(s.board).get(h.id).some(t=>t.terrain==='river'));
      const value=o=>{const h=sameCell(s,o.cell),edge=api.geometry(s.board).get(h.id),own=s.board.filter(t=>t.owner===id);
        return sum(edge.filter(t=>!t.owner&&t.terrain!=='river').map(t=>affordableHome(p,t.terrain,terrain(s,id,api),id)))+
          Number(edge.some(t=>t.owner&&t.owner!==id))*2.3+Number(edge.some(t=>t.terrain==='river'))*(coastal?5:1.2)+
          (own.length?1.5/(1+Math.abs(2-Math.min(...own.map(t=>distance(t,h))))):.4/(1+Math.abs(4-h.r)))+Number(key(o.cmd)===anchor)*.22;};
      return rows.reduce((a,b)=>value(b)>value(a)?b:a).cmd;
    }
    if(phase==='fi-terrain'||phase==='fi-changeling-b'||phase==='fi-changeling-c'){
      const geo=api.geometry(s.board);
      const value=o=>sum(s.board.filter(h=>h.terrain===o.cmd.id).map(h=>Math.max(0,...geo.get(h.id).map(a=>Number(a.terrain==='river')))+
        .30*geo.get(h.id).filter(t=>t.terrain!=='river'&&landDist(t.terrain,h.terrain)<=1).length));
      return rows.reduce((a,b)=>value(b)>value(a)?b:a).cmd;
    }
    if(phase==='sea-dock'||phase==='sea-choice'&&rows.some(o=>o.cmd.type==='sea-launch')){
      const value=o=>o.cell?portScore(s,id,o.cell,api)+(o.cmd.type==='sea-dock'?.3:0): -1;
      return rows.reduce((a,b)=>value(b)>value(a)?b:a).cmd;
    }
    if(phase==='cult-spade'||phase==='halfling-works'||phase==='darklings-convert'||(phase==='fan-choice'&&s.fanJobs?.[0]?.kind==='treasurers-deposit'))return standard;
    // Pending choices branch very little. Evaluate real owner rewards, not the
    // next seat's income or the fact that a cleanup / endgame was reached.
    let samples=rows;
    if(rows.length>24){
      const quick=o=>{
        const c=o.cmd;
        if(c.type==='sea-dig')return 3*Number(c.build)+2*Number(c.terrain===terrain(s,id,api))-.5*(o.workers||0)-.23*(o.coins||0);
        if(c.type==='sea-trade')return 2*Number(c.reward==='relaunch')+Number(c.reward==='cult');
        return 0;
      };
      samples=[...rows].sort((a,b)=>quick(b)-quick(a)).slice(0,23);
      const fallback=rows.find(o=>key(o.cmd)===anchor);if(fallback&&!samples.includes(fallback))samples.push(fallback);
    }
    const before=position(s,id,api);
    let best=-Infinity,result=standard;
    for(const o of samples){
      const c=o.cmd;
      if(c.type==='fi-exchange'||c.type==='river-town')continue;
      const n=api.dispatch(s,c,id);
      let v;
      v=position(n,id,api)-before;
      if(n.finalScore)v-=n.finalScore.seats[id].total-n.finalScore.seats[id].base;
      if(c.type==='fi-unlock')v+=opportunities(n,id,api)-opportunities(s,id,api);
      if(c.type==='favor'||c.type==='fi-favor')v+=.22*api.favorValue(s,id,c.id);
      if(c.type==='sea-dig'&&c.build)v+=1.55;
      if(c.type==='sea-trade'){
        if(c.reward==='relaunch')v+=.75*portScore(n,id,c.at,api);
        if(c.reward==='reset'&&s.fleet.usedMove[id]&&n.round===s.round)v+=restoredMove(n,id,api);
      }
      if(c.type==='fi-bridge'&&v<2){
        const a=sameCell(s,c.a),b=sameCell(s,c.b);v+=.85*Number(a?.owner===id&&b?.owner===id);
      }
      if(key(c)===anchor)v+=.11;
      if(v>best+1e-7){best=v;result=c;}
    }
    return result;
  }
  function restoredMove(s,id,api){
    if(s.phase==='done'||s.players[id].passed||s.fleet.usedMove[id])return 0;
    const pending=s.fleet.trades.filter(t=>t.id===id);
    if(!s.fleet.ships[id].some((cell,i)=>cell&&!pending.some(t=>t.ship===i)))return 0;
    // Settle reserved stops before valuing another move. Count certain payouts
    // (including charged power), not optional relaunches, cult gains or leech.
    let n=s;
    for(const t of pending){
      const one={...n,fleet:{...n.fleet,trades:[t]}},rows=seaFleet.tradeOptions(one,id);
      const row=rows.find(o=>o.cmd.reward==='reset')||rows.find(o=>o.cmd.reward==='cult')||rows[0];
      n=seaFleet.tradeApply(one,id,row.cmd).state;
    }
    const idle={...n,active:id,phase:'sea-move',fleet:{...n.fleet,trades:[]}};
    const next={...idle,fleet:seaFleet.moveStart(idle,id,'board')};
    const plan=sailing(next,id,api.moves(next),api);
    // A later main action still costs tempo; intervening seats need not leave
    // every opportunity open. Use net value, never a bonus for the combo.
    return .72*Math.max(0,plan.value-1);
  }
  return Object.freeze({choose});
});
