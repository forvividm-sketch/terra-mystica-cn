(function(root,factory){
  if(typeof module==='object'&&module.exports)module.exports=factory();else root.FrontierSolo=factory();
})(globalThis,function(){
  'use strict';
  // A1 v1.0 pp. 3-11. Printed card facts: Simpletons, original map, blue ATP.
  // Each decision has two distinct uses: action sequence and previous-card support.
  const levels=Object.freeze(['automalein','automa','automachtig','ultoma','alptrauma']);
  const elements=['fire','water','earth','air'],wheel=['forest','lakes','swamp','plains','desert','wasteland','mountains'];
  const factions=Object.freeze(Object.fromEntries([
    ['simpletons','简朴族','1111','派系行动建造后得 2 分。'],
    ['kuddlers','亲邻族','1100','优先贴近真人建筑，再按真人地形优先卡建造，得 2 分。'],
    ['druids','德鲁伊','2000','派系建造后按追赶规则推进 2 格宗教，无需祭司。'],
    ['racelings','竞速族','1100','先于真人让过，轮牌固定分翻倍。'],
    ['wanderers','远行者','1010','派系建造不限距离，得 1 分；终局每座建筑得 1 分。'],
    ['mimics','拟态族','0110','按真人地形优先卡建造，再选最靠近真人的地块，得 2 分。'],
    ['powermongers','御能者','0000','派系建造优先提供较多魔力并得 2 分。真人从建筑获得至少 2 魔力时，追赶推进宗教 1 格。'],
    ['symbionts','共生族','1010','派系建造后，在真人建筑旁按幼体地形优先卡放置一枚封锁地块的方块。'],
    ['blight','荒芜族','0110','派系建造后，将至多两块休耕地改为荒芜地，得 1 分。'],
    ['gognomes','功勋侏儒','1001','开局抽取三个目标，依完成次序分别得 5、10、15 分。']
  ].map(([id,name,icons,summary])=>[id,Object.freeze({name,summary,cult:Object.freeze(Object.fromEntries(elements.map((k,i)=>[k,+icons[i]])))})])));
  const goalNames=Object.freeze({1:'建造或升级提供至少 3 魔力',2:'在至少三条宗教轨领先',3:'先于真人让过三次',4:'从奖励卷累计取 7 钱币',5:'轮末领先至少 10 分',6:'晚于真人让过三次'});
  const components=()=>typeof module==='object'&&module.exports?require('./solo-components.js'):globalThis.FrontierSoloComponents;
  function landDistance(x,y){const d=Math.abs(wheel.indexOf(x)-wheel.indexOf(y));return Math.min(d,7-d);}
  const bands=[
    [[0,0],[1,0],[1,0]],[[0,0],[1,1],[2,1]],[[0,1],[1,2],[2,2]],
    [[1,2],[2,2],[2,3]],[[1,2],[2,3],[3,4]]
  ];
  const deckFaces=[
    // Actions, marked group, reaching, ATP row, reading direction/count, cult choice, scroll, start letters, early pass.
    ['UFX',1,0,'A', 2,'tile',0,'AB',0],
    ['PX', 1,0,'B',-1,'catch',1,'AB',0],
    ['C',  0,1,'B', 3,'tile',2,'DE',0],
    ['B1', 0,0,'B',-3,'catch',0,'DF',1],
    ['B2', 1,1,'A',-2,'tile',2,'AC',0],
    ['PX', 1,1,'B', 3,'catch',1,'AC',1],
    ['B2', 0,1,'B', 4,'catch',0,'DF',1],
    ['C2', 1,1,'A', 1,'catch',2,'DE',1],
    ['C2', 1,1,'A',-2,'catch',0,'AB',1],
    ['U1', 0,1,'B',-4,'catch',0,'AC',1],
    ['UX', 0,1,'A',-2,'catch',1,'DE',1],
    ['PX', 0,1,'A',-3,'catch',2,'DF',1],
    ['B2', 1,1,'B', 1,'catch',2,'AC',1]
  ].map(([actions,marked,reaching,atp,direction,cult,bonus,initial,earlyPass],i)=>Object.freeze({
    id:i+1,actions,marked:!!marked,reaching:!!reaching,atp,direction,cult,bonus,initial,earlyPass:!!earlyPass
  }));
  const merchantTrade=Object.freeze({id:14,actions:'T',marked:false,reaching:false,atp:'B',direction:4,cult:'catch',bonus:2,initial:'DE',earlyPass:true});
  const face=id=>{const f=id===14?merchantTrade:deckFaces[id-1];if(!f||id!==f.id)throw Error('单人盒决策牌编号无效。');return f;};
  const blueMap={A:'D7',B:'D2',C:'G12',D:'H7',E:'E4',F:'G12'};
  const priority={A:['lakes','swamp','forest','plains','wasteland','mountains','desert'],
    B:['lakes','forest','swamp','mountains','desert','plains','wasteland']};
  const colors=['fire','water','earth','air'],power=['bridge','priest','workers','coins','spade','double-spade'];
  const strength={dwelling:1,'trading-post':2,temple:2,sanctuary:3,stronghold:3};
  const caps={dwelling:6,'trading-post':4,temple:3,sanctuary:1,stronghold:1};
  function band(level,round){
    if(!levels.includes(level)||!Number.isInteger(round)||round<1||round>6)throw Error('单人盒难度或轮次无效。');
    return bands[levels.indexOf(level)][Math.floor((round-1)/2)];
  }
  const shipping=(solo,round)=>band(solo.level,round)[0];
  // State-local RNG: a save/replay must not depend on subsequent computer difficulty edits or real time.
  function rand(st,n){
    st.rng=(st.rng+0x9e3779b9)>>>0;let v=st.rng;
    v=Math.imul(v^(v>>>16),0x85ebca6b);v=Math.imul(v^(v>>>13),0xc2b2ae35);
    return Math.floor(((v^(v>>>16))>>>0)/0x100000000*n);
  }
  function shuffle(st,original){
    const a=original.slice();
    for(let n=a.length-1;n>0;n--){const j=rand(st,n+1);[a[n],a[j]]=[a[j],a[n]];}
    return a;
  }
  function start(seed,level='automa',settings){
    if(!Number.isInteger(seed)||seed<0||seed>0xffffffff||!levels.includes(level))throw Error('单人盒局号或难度无效。');
    const a={bot:'lakes',level,seed,rng:(seed^0x534f4c4f)>>>0,cursor:0,action:null,support:null};
    // The MotS trade card joins the letter draw, not the starting deck (BGG 2854800).
    a.setupCard=rand(a,settings?.merchants?14:13)+1;
    a.marked=[blueMap[face(a.setupCard).initial[0]]];
    const hand=[1,2,3,4,5];a.reserve=shuffle(a,[6,7,8,9,10,11,12,13]);
    const extra=[-1,0,1,1,2][levels.indexOf(level)];
    if(extra<0)a.reserve.unshift(hand.splice(2,1)[0]);else hand.push(...a.reserve.splice(0,extra));
    a.deck=shuffle(a,hand);
    if(settings){
      const {faction,terrain,humanTerrain,bot,map,merchants=false,human}=settings;
      if(!Object.hasOwn(factions,faction)||!wheel.includes(terrain)||!wheel.includes(humanTerrain)||terrain===humanTerrain||
        !bot||faction==='blight'&&human==='giants')throw Error('该自动派系、对手或地形搭配无效。');
      Object.assign(a,{faction,terrain,humanTerrain,bot,map,merchants,name:factions[faction].name,cubes:[],reserveDiscard:[]});
      a.marked=[components().startSites(map,terrain,face(a.setupCard).initial)[0].cell];
      if(faction==='gognomes')Object.assign(a,{goals:shuffle(a,[1,2,3,4,5,6]).slice(0,3),achieved:[],firstPasses:0,lastPasses:0,bonusCoins:0});
      if(faction==='symbionts'){
        const youth=wheel.filter(t=>t!==terrain&&t!==humanTerrain&&(human==='giants'||landDistance(t,humanTerrain)===2));
        a.youth=youth[rand(a,youth.length)];
      }
      if(faction==='blight'){
        const farOf=(own,them)=>wheel.filter(t=>landDistance(t,own)===1).sort((x,y)=>landDistance(y,them)-landDistance(x,them))[0];
        a.blighted=farOf(terrain,humanTerrain);a.fallow=farOf(humanTerrain,terrain);
      }
    }
    return a;
  }
  function placements(s,solo=s.solo){
    if(solo.faction){
      const sites=components().startSites(solo.map,solo.terrain,face(solo.setupCard).initial);
      if(sites.some(p=>s.board.find(h=>h.id===p.cell)?.terrain!==solo.terrain))throw Error('开局牌与地图地形不符。');
      return sites;
    }
    const homes=face(solo.setupCard).initial.split('').map((l,i)=>({cell:blueMap[l],marked:i===0}));
    if(homes.some(p=>s.board.find(h=>h.id===p.cell)?.terrain!=='lakes'))throw Error('单人盒蓝色开局牌仅适配基础原图。');
    return homes;
  }
  const deltas=[[1,0],[1,-1],[0,-1],[-1,0],[-1,1],[0,1]];
  function boardData(s){
    const byId=new Map(s.board.map(h=>[h.id,h])),byQR=new Map(s.board.map(h=>[h.q+','+h.r,h]));
    const near=new Map(s.board.map(h=>[h.id,deltas.map(([x,y])=>byQR.get((h.q+x)+','+(h.r+y))).filter(Boolean)]));
    const direct=new Map([...near].map(([id,adj])=>[id,[...adj]]));
    for(const b of s.bridges||[])if(byId.has(b.a)&&byId.has(b.b)){
      direct.get(b.a).push(byId.get(b.b));direct.get(b.b).push(byId.get(b.a));
    }
    return {near,direct};
  }
  function accessible(data,origins,level){
    const found=new Set(),distance=new Map(),water=[];
    for(const h of origins){
      for(const k of data.direct.get(h.id))if(k.terrain!=='river')found.add(k.id);
      if(level>0)for(const k of data.near.get(h.id))if(k.terrain==='river'&&!distance.has(k.id)){distance.set(k.id,1);water.push(k);}
    }
    for(let i=0;i<water.length;i++){
      const h=water[i],d=distance.get(h.id);
      for(const k of data.near.get(h.id)){
        if(k.terrain!=='river')found.add(k.id);
        else if(d<level&&!distance.has(k.id)){distance.set(k.id,d+1);water.push(k);}
      }
    }
    return found;
  }
  // Printed shortest-distance paths may pass water and Automa structures but never an intervening human structure.
  function distances(data,starts,bot){
    const queue=starts.slice(),out=new Map(queue.map(h=>[h.id,0]));
    for(let i=0;i<queue.length;i++){
      const h=queue[i],n=out.get(h.id)+1;
      for(const k of data.near.get(h.id))if(!out.has(k.id)){
        out.set(k.id,n);
        if(!k.owner||k.owner===bot)queue.push(k);
      }
    }
    return k=>out.get(k.id)??Infinity;
  }
  function best(rows,value){
    if(!rows.length)return [];
    const v=rows.map(value),min=Math.min(...v);return rows.filter((_,i)=>v[i]===min);
  }
  function scan(rows,support){
    const count=rows.length;if(!count)return null;
    const dir=support.direction,n=(Math.abs(dir)-1)%count;return rows[dir>0?n:count-1-n];
  }
  const reading=(a,b)=>a.r-b.r||a.q-b.q;
  function giving(s,neighbors){
    return s.order.filter(id=>id!==s.solo.bot).reduce((total,id)=>{
      const p=s.players[id],power=neighbors.filter(h=>h.owner===id&&h.building).reduce((n,h)=>{
        const big=h.building==='stronghold'||h.building==='sanctuary';
        return n+(id==='yetis'&&big?4:h.building==='shipyard'?3:strength[h.building]||0);
      },0);
      return total+Math.min(p.vp+1,p.bowls[0]*2+p.bowls[1],power);
    },0);
  }
  function structures(s,support,build,factionAction=false,levelOverride){
    const full=!!s.solo.faction,ability=factionAction?s.solo.faction:null;
    const bot=s.solo.bot,own=s.board.filter(h=>h.owner===bot&&h.building),other=s.board.filter(h=>s.order.includes(h.owner)&&h.owner!==bot&&h.building);
    const data=boardData(s),count=Object.fromEntries(Object.keys(caps).map(k=>[k,own.filter(h=>h.building===k).length]));
    const markedSet=new Set(s.solo.marked),marked=own.filter(h=>markedSet.has(h.id)),unmarked=own.filter(h=>!markedSet.has(h.id));
    if(build&&count.dwelling<caps.dwelling){
      const [group,opposite]=support.marked?[marked,unmarked]:[unmarked,marked];
      const level=levelOverride??shipping(s.solo,s.round),range=accessible(data,group,level);
      let candidates=s.board.filter(h=>!h.owner&&!h.building&&!s.solo.cubes?.includes(h.id)&&wheel.includes(h.terrain)&&(ability==='wanderers'||range.has(h.id)));
      if(ability!=='wanderers'&&support.reaching&&group.length&&opposite.length&&!opposite.some(h=>range.has(h.id))){
        const dist=distances(data,opposite,bot),old=Math.min(...group.map(dist)),reaching=candidates.filter(h=>dist(h)<old);
        if(reaching.length)candidates=reaching;
      }
      const humanDist=distances(data,other,bot);
      const atp=(color)=>{const row=full?components().priority(color,support.atp):priority[support.atp];return h=>row.indexOf(h.terrain);};
      if(ability==='kuddlers'||ability==='mimics'){
        const current=s.players[s.order.find(id=>id!==bot)]?.currentTerrain;
        const playerATP=atp(wheel.includes(current)?current:s.solo.humanTerrain);
        if(ability==='kuddlers'){candidates=best(candidates,humanDist);candidates=best(candidates,playerATP);}
        else{candidates=best(candidates,playerATP);candidates=best(candidates,humanDist);}
      }else if(ability==='powermongers')candidates=best(candidates,h=>-giving(s,data.direct.get(h.id)));
      candidates=best(candidates,atp(s.solo.terrain));
      if(full&&['distance','stronghold-sanctuary'].includes(s.fireIce?.final)){
        const selfDist=distances(data,own,bot);candidates=best(candidates,h=>-selfDist(h));
      }else candidates=best(candidates,humanDist);
      const h=scan(candidates.sort(reading),support);
      if(h){
        const dist=distances(data,[h],bot),mark=Math.min(...marked.map(dist))<Math.min(...unmarked.map(dist));
        return {type:'build',building:'dwelling',cell:h.id,marked:mark};
      }
    }
    const sea=full&&s.solo.merchants;
    const next=h=>h.building==='dwelling'&&count['trading-post']<(sea?2:4)?'trading-post':
      h.building==='trading-post'?(sea&&!own.some(x=>x.building==='shipyard')&&data.near.get(h.id).some(x=>x.terrain==='river')?'shipyard':count.stronghold<1?'stronghold':count.temple<3?'temple':null):
      h.building==='temple'&&count.sanctuary<1?'sanctuary':null;
    const human=s.order.find(id=>id!==bot),p=s.players[human];
    const neighbors=h=>data.direct.get(h.id).filter(n=>s.order.includes(n.owner)&&n.owner!==bot&&n.building);
    let candidates=own.filter(next);
    const neighborPosts=candidates.filter(h=>h.building==='dwelling'&&neighbors(h).length);
    if(neighborPosts.length)candidates=neighborPosts;
    candidates=best(candidates,h=>full?giving(s,neighbors(h)):Math.min(p.vp+1,p.bowls[0]*2+p.bowls[1],neighbors(h).reduce((n,x)=>n+strength[x.building],0)));
    const h=scan(candidates.sort(reading),support);
    return h&&{type:'upgrade',building:next(h),cell:h.id,marked:markedSet.has(h.id)};
  }
  function cultAction(s,support,helpers,favor){
    const id=s.solo.bot,b=s.players[id],humans=s.order.filter(x=>x!==id).map(x=>s.players[x]);
    const ids=helpers.favorIds||colors.map(el=>'favor-'+el+'-3').filter(id=>!Object.values(s.players).some(v=>v.favors?.includes(id)));
    let tracks=colors.filter(el=>humans.every(p=>p.cult[el]!==10)&&b.cult[el]!==10&&(!favor||ids.includes('favor-'+el+'-3')));
    const target=support.cult==='tile'&&tracks.includes(helpers.scoringCult)?helpers.scoringCult:null;
    if(!target){
      if(tracks.some(el=>b.cult[el]===0))tracks=tracks.filter(el=>b.cult[el]===0);
      tracks=best(tracks,el=>Math.abs(b.cult[el]-Math.max(...humans.map(p=>p.cult[el]))));
    }
    const el=target||scan(tracks,support);
    if(!el)return null;
    if(favor)return {type:'favor',id:'favor-'+el+'-3',element:el,steps:3};
    const stationed=Object.values(s.cultOrders).flat().filter(v=>v===id).length;
    const index=s.cultOrders[el].indexOf(null),slot=stationed<7&&index>=0?index:'return';
    return {type:'cult',element:el,steps:slot==='return'?1:slot===0?3:2,slot};
  }
  function factionExtras(s,support,helpers){
    const id=s.solo.faction,bot=s.solo.bot,data=boardData(s);
    const empty=h=>!h.owner&&!h.building&&!s.solo.cubes.includes(h.id)&&wheel.includes(h.terrain);
    const humans=s.board.filter(h=>s.order.includes(h.owner)&&h.owner!==bot&&h.building);
    if(id==='druids'){
      const step=cultAction(s,{...support,cult:'catch'},helpers,false);
      return step?[{...step,slot:'return',steps:2}]:[];
    }
    if(id==='symbionts'){
      const spaces=new Set(humans.flatMap(h=>data.direct.get(h.id)).map(h=>h.id)),atp=components().priority(s.solo.youth,support.atp);
      const targets=best(s.board.filter(h=>spaces.has(h.id)&&empty(h)),h=>atp.indexOf(h.terrain));
      const x=scan(targets.sort(reading),support);return x?[{type:'cube',cell:x.id}]:[];
    }
    if(id==='blight'){
      let targets=s.board.filter(h=>empty(h)&&h.terrain===s.solo.fallow);
      const dist=distances(data,humans,bot),events=[];
      while(targets.length&&events.length<2){
        const h=scan(best(targets,dist).sort(reading),support);events.push({type:'terrain',cell:h.id,terrain:s.solo.blighted});targets=targets.filter(t=>t!==h);
      }
      return events;
    }
    return [];
  }
  function fullPlan(s,action,support,helpers){
    const id=s.solo.faction,bot=s.solo.bot,sea=s.solo.merchants;
    const factionVP={simpletons:2,kuddlers:2,mimics:2,powermongers:2,wanderers:1,blight:1};
    const actions=action.id===5||action.id===7?'G':sea&&action.id===2?'PT':action.actions;
    let position=s;const events=[];
    function add(e){
      if(!e)return;
      events.push(e);
      if(e.type==='build'||e.type==='upgrade')position={...position,board:position.board.map(h=>h.id===e.cell?{...h,owner:bot,building:e.building,terrain:s.solo.terrain}:h)};
    }
    for(const code of actions){
      if(code==='G'){
        add(structures(position,support,true,true));
        factionExtras(position,support,helpers).forEach(add);
        if(factionVP[id])add({type:'vp',vp:factionVP[id]});
      }else if(code==='B'||code==='U')add(structures(position,support,code==='B',false,sea&&action.id===4?2:undefined));
      else if(code==='C'||code==='F'&&s.round>=5)add(cultAction(position,support,helpers,code==='F'));
      else if(code==='P'){
        const slot=scan((helpers.powerIds||power).filter(x=>!s.usedPower[x]),support);
        if(slot)add({type:'block',id:slot});
        // Studley's clarification (BGG 3052511): the extra block is printed only on MotS *2.
        if(sea&&action.id===2){
          const merchant=scan(['sea-begin','sea-obtain','sea-favor'].filter(x=>!s.usedPower[x]),support);
          if(merchant)add({type:'block-sea',id:merchant});
        }
      }else if(code==='T'&&s.round>=(action.id===2?5:3)){
        add(components().trade(position,support.direction));
      }else if(code==='X'||code==='1'||code==='2'){
        const vp=code==='X'?band(s.solo.level,s.round)[1]:Number(code);if(vp)add({type:'vp',vp});
      }
    }
    return events;
  }
  function passPoints(s,printedVP){
    return printedVP*(s.solo.faction==='racelings'&&!s.firstPass&&s.order.filter(id=>id!==s.solo.bot).every(id=>!s.players[id].passed)?2:1);
  }
  function endPoints(s){
    return s.solo.faction==='wanderers'?s.board.filter(h=>h.owner===s.solo.bot&&h.building).length:0;
  }
  function observe(s,event={}){
    const st=s.solo,bot=st.bot;let vp=0,cult=null;
    if(st.faction==='powermongers'&&event.powerGained>=2){
      const e=cultAction(s,{...face(st.support||st.setupCard),cult:'catch'},{},false);
      if(e)cult={...e,slot:'return',steps:1};
    }
    if(st.faction!=='gognomes')return {solo:st,vp,cult};
    const a={...st,achieved:st.achieved.slice()},human=s.players[s.order.find(x=>x!==bot)];
    a.firstPasses+=Number(event.passFirst===true);a.lastPasses+=Number(event.passFirst===false);a.bonusCoins+=event.bonusCoins||0;
    function award(k,check){
      if(check&&a.goals.includes(k)&&!a.achieved.includes(k)){a.achieved.push(k);vp+=5*a.achieved.length;}
    }
    award(1,event.offer>=3);award(2,colors.filter(el=>s.players[bot].cult[el]>human.cult[el]).length>=3);
    award(3,a.firstPasses>=3);award(4,a.bonusCoins>=7);award(6,a.lastPasses>=3);
    award(5,event.endRound&&s.players[bot].vp+vp>=human.vp+10);
    return {solo:a,vp,cult};
  }
  function reserveDraw(st){
    if(!st.reserve.length&&st.reserveDiscard.length){st.reserve=shuffle(st,st.reserveDiscard);st.reserveDiscard=[];}
    const card=st.reserve[0];
    if(card===undefined)throw Error('备用牌已用尽。');
    st.reserve=st.reserve.slice(1);return card;
  }
  function cultistDraw(solo){
    const st={...solo},card=reserveDraw(st),icons=face(card).actions;
    // A faction symbol (5,7) has no printed fixed VP, even if its effect grants points.
    const fixed=card!==5&&card!==7&&!(st.merchants&&card===2)&&icons.match(/[12]/);
    st.reserveDiscard=st.reserveDiscard.concat(card);return {solo:st,card,vp:fixed?Number(fixed[0]):0};
  }
  function plan(s,action,support,helpers){
    const events=[];
    for(const code of action.actions){
      let e;
      if(code==='B'||code==='U')e=structures(s,support,code==='B');
      else if(code==='C'||code==='F'&&s.round>=5)e=cultAction(s,support,helpers,code==='F');
      else if(code==='P'){
        const id=scan((helpers.powerIds||power).filter(id=>!s.usedPower[id]),support);
        if(id)e={type:'block',id};
      }else if(code==='X'||code==='1'||code==='2'){
        const vp=code==='X'?band(s.solo.level,s.round)[1]:Number(code);if(vp)e={type:'vp',vp};
      }
      if(e)events.push(e);
    }
    return events;
  }
  function turn(s,helpers={}){
    const before=s.solo,st={...before},deck=st.deck,round=s.round;
    band(st.level,round);
    let cursor=st.cursor,support=null,action=null;
    if(!cursor)support=deck[cursor++];else support=deck[cursor-1];
    if(cursor<deck.length)action=deck[cursor++];
    st.cursor=cursor;st.action=action;st.support=support;
    const su=face(support),ac=action&&face(action),pass=!ac||(cursor>deck.length-2&&ac.earlyPass);
    if(pass&&round<6){
      if(st.faction){
        const extra=[reserveDraw(st)];if(st.merchants&&round===2)extra.push(14);
        st.deck=shuffle(st,deck.concat(extra));
      }else{st.reserve=st.reserve.slice(1);st.deck=shuffle(st,deck.concat(before.reserve.slice(0,1)));}
      st.cursor=0;
    }
    const events=pass?[]:st.faction?fullPlan(s,ac,su,helpers):plan(s,ac,su,helpers);
    for(const e of events)if(e.type==='cube')st.cubes=st.cubes.concat(e.cell);
    for(const e of events)if(e.type==='build'&&e.marked)st.marked=st.marked.concat(e.cell);
    return {solo:st,pass,bonusIndex:su.bonus,events,action,support};
  }
  return Object.freeze({factions,goalNames,levels,start,placements,turn,shipping,face,passPoints,endPoints,observe,cultistDraw});
});
