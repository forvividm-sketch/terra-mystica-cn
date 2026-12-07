(function(root,factory){
  if(typeof module==='object'&&module.exports)module.exports=factory();
  else root.FrontierMerchantsFleet=factory();
})(globalThis,function(){
  'use strict';
  const err=()=>{throw Error('航船或商队指令与局面不符。');};
  const landTrader=id=>id==='dwarves'||id==='fakirs';
  const unit=id=>landTrader(id)?'商人':'船';
  const dict=(ids,fn)=>Object.fromEntries(ids.map(id=>[id,fn(id)]));
  const create=order=>({docks:dict(order,()=>null),ships:dict(order,()=>[null,null,null]),markers:dict(order,()=>[]),
    usedMove:{},usedBuild:{},ranges:dict(order.filter(landTrader),()=>1),movement:null,trades:[]});
  const valid=(s,id)=>!!s.fleet?.ships?.[id];
  const setFleet=(s,fields)=>({...s,fleet:{...s.fleet,...fields}});
  const setPlayer=(s,id,p)=>({...s,players:{...s.players,[id]:p}});
  const seatField=(s,field,id,value)=>setFleet(s,{[field]:{...s.fleet[field],[id]:value}});
  function piece(s,id,i,value){
    if(!valid(s,id)||!Number.isInteger(i)||i<0||i>2)err();
    const ships=[...s.fleet.ships[id]];ships[i]=value;
    return seatField(s,'ships',id,ships);
  }
  const delta=[[0,-1],[1,-1],[1,0],[0,1],[-1,1],[-1,0]],boardCache=new WeakMap();
  function map(board){
    if(boardCache.has(board))return boardCache.get(board);
    const coords=new Map(board.map(h=>[h.q+','+h.r,h])),byId=new Map(board.map(h=>[h.id,h]));
    const adj=new Map(board.map(h=>[h.id,delta.map(([q,r])=>coords.get((h.q+q)+','+(h.r+r))?.id).filter(Boolean)]));
    const result={byId,adj};boardCache.set(board,result);return result;
  }
  const river=h=>h?.terrain==='river';
  const shore=(s,cell)=>map(s.board).adj.get(cell)?.some(k=>river(map(s.board).byId.get(k)));
  function dockSites(s,id){
    if(!valid(s,id)||s.fleet.docks[id]!==null)return [];
    return s.board.filter(h=>h.owner===id&&(h.building==='dwelling'||(id==='atlanteans'&&h.building==='stronghold'))&&(landTrader(id)||shore(s,h.id))).map(h=>h.id);
  }
  function dock(s,id,cell){
    if(!dockSites(s,id).includes(cell))err();
    return seatField(s,'docks',id,cell);
  }
  function autoDock(s,id){
    const list=dockSites(s,id);return list.length===1?dock(s,id,list[0]):s;
  }
  const isYard=h=>h.building==='shipyard'||h.building==='market';
  function yardSites(s,id){
    if(!valid(s,id)||s.board.some(h=>h.owner===id&&isYard(h)))return [];
    if(id==='changelings'&&s.players.changelings?.changelingSupply){
      return s.board.filter(h=>h.owner===id&&h.building==='trading-post'&&h.pieceSlot==='A'&&shore(s,h.id)).map(h=>h.id);
    }
    return s.board.filter(h=>h.owner===id&&h.building==='trading-post'&&(landTrader(id)||shore(s,h.id))).map(h=>h.id);
  }
  // Printed boards (BGG photos 5037851/5037858) and German rules p.7:
  // the purchase, one-off award, and recurring ship income are separate icons.
  const yardCost=(_s,id)=>({coins:id==='lakes'?8:6,workers:id==='lakes'?5:id==='engineers'?3:4});
  const shipCost=(_s,id)=>({coins:id==='engineers'?1:2,workers:id==='lakes'?2:1});
  function yardReward(_s,id){
    return {ship:['cultists','darklings','yetis'].includes(id)?0:1,
      ...(landTrader(id)?{range:1}:['engineers','riverwalkers'].includes(id)?{}:{shipping:1}),
      ...(id==='auren'?{cult:2}:id==='shapeshifters'?{shift:true}:id==='dragonlords'?{tokens:1}:{})};
  }
  function ports(s,id,yardOnly=false){
    if(!valid(s,id))return [];
    const home=s.board.filter(h=>h.owner===id&&(isYard(h)||(!yardOnly&&h.id===s.fleet.docks[id])));
    const {adj,byId}=map(s.board);
    return landTrader(id)?home.map(h=>h.id):[...new Set(home.flatMap(h=>adj.get(h.id).filter(k=>river(byId.get(k)))))];
  }
  const launchSites=(s,id,yardOnly=false)=>s.fleet?.ships[id]?.includes(null)?ports(s,id,yardOnly):[];
  function launch(s,id,cell,yardOnly=false){
    if(!launchSites(s,id,yardOnly).includes(cell))err();
    return piece(s,id,s.fleet.ships[id].indexOf(null),cell);
  }
  function consume(s,id,i){
    if(!valid(s,id)||s.fleet.ships[id][i]==null)err();
    let next=piece(s,id,i,null);
    if(id==='halflings')next=setPlayer(next,id,{...next.players[id],workers:next.players[id].workers+1});
    return next;
  }
  function shipReach(s,id){
    const result=new Map();if(!valid(s,id))return result;
    const {byId,adj}=map(s.board);
    s.fleet.ships[id].forEach((from,i)=>{
      if(!from)return;
      const sites=landTrader(id)?[from]:river(byId.get(from))?adj.get(from):[];
      for(const k of sites){const h=byId.get(k);if(!h||river(h)||h.owner||h.building)continue;
        if(!result.has(k))result.set(k,[]);result.get(k).push(i);}
    });
    return result;
  }
  const temp=(s,id,on)=>Number(on&&(s.bonus?.held?.[id]==='bonus-passage'||s.bonus?.extraHeld?.[id]==='bonus-passage')&&!s.players[id].passed)||0;
  const mobility=(s,id,on=false)=>landTrader(id)?Math.min(4,(s.fleet?.ranges[id]||1)+temp(s,id,on)):(s.players[id].shipping||0)+temp(s,id,on);
  const range=(s,id,on=false)=>landTrader(id)?(id==='fakirs'?[2,3,4,4]:[2,2,3,3])[mobility(s,id,on)-1]:0;
  const advanceRange=(fleet,id)=>landTrader(id)&&fleet.ranges[id]<4?
    {...fleet,ranges:{...fleet.ranges,[id]:fleet.ranges[id]+1}}:fleet;
  function moveStart(s,id,source='board'){
    if(!valid(s,id)||!['board','power','bonus'].includes(source)||s.fleet.movement||s.fleet.trades.length||
      (source==='board'&&s.fleet.usedMove[id])||!s.fleet.ships[id].some(Boolean))err();
    return {...s.fleet,...(source==='board'?{usedMove:{...s.fleet.usedMove,[id]:true}}:{}),movement:{id,source,moved:[]}};
  }
  function canTrade(s,id,k){
    const f=s.fleet,marks=f.markers[id],reserved=f.trades.filter(t=>t.id===id);
    return !marks.includes(k)&&!reserved.some(t=>t.cell===k)&&marks.length+reserved.length<15;
  }
  const same=(a,b)=>a&&typeof a==='object'&&!Array.isArray(a)&&Object.keys(a).length===Object.keys(b).length&&
    Object.keys(b).every(k=>Object.hasOwn(a,k)&&a[k]===b[k]);
  const tradeable=h=>!!h?.building&&(h.building!=='landscape'||h.owner==='darklings');
  const tradeKind=h=>h?.building==='landscape'?'dwelling':h?.building;
  function travel(s,id,from,max,canals){
    const land=landTrader(id),{byId,adj}=map(s.board),dist=new Map(),seen=new Set([from]);
    let frontier=[from];
    for(let step=1;step<=max&&frontier.length;step++){
      const next=[];
      for(const key of frontier){
        const other=edges=>edges.flatMap(e=>e.a===key?[e.b]:e.b===key?[e.a]:[]);
        const links=[...adj.get(key),...other(land?(s.bridges||[]):canals)];
        for(const to of links){
          const h=byId.get(to);if(!h)continue;
          const water=river(h),enemy=h.owner&&h.owner!==id&&tradeable(h);
          const newTrade=enemy&&!s.fleet.markers[id].includes(to);
          if(land?!water&&(!newTrade||canTrade(s,id,to)):water||(enemy&&canTrade(s,id,to))){
            if(!dist.has(to))dist.set(to,step);
          }
          if((land||water)&&!seen.has(to)){seen.add(to);next.push(to);}
        }
      }
      frontier=next;
    }
    return dist;
  }
  const cults={fire:'火',water:'水',earth:'地',air:'风'};
  const names={dwelling:'住宅','trading-post':'贸易站',temple:'神庙',sanctuary:'圣所',stronghold:'要塞',shipyard:'船厂',market:'市场',landscape:'营帐'};
  function moveOptions(s,id,canals=[]){
    const m=s.fleet?.movement;if(m?.id!==id)return [];
    const max=mobility(s,id,true),boost=id==='riverwalkers'?3:1,boats=s.fleet.ships[id],opts=[],p=s.players[id];
    const payments=[...(p.bowls[2]>0?[3]:[]),...(id==='lakes'&&p.bowls[1]>0?[2]:[])];
    const unitName=unit(id),{byId}=map(s.board);
    boats.forEach((from,ship)=>{
      if(!from||m.moved.includes(ship))return;
      for(const [to,steps] of travel(s,id,from,max+(payments.length?boost:0),canals)){
        for(const pay of steps<=max?[0]:payments){
          const h=byId.get(to),trade=h.owner&&h.owner!==id&&tradeable(h)&&canTrade(s,id,to);
          opts.push({cmd:{type:'sea-sail',ship,to,pay},cell:to,steps,trade:!!trade,label:unitName+(ship+1)+'：'+from+' → '+to,
            detail:(trade?'与'+names[h.building]+'贸易；':'')+(pay?'从第 '+pay+' 碗支付 1 魔力':'免费移动')+'，行进 '+steps+' 格。'});
        }
      }
    });
    if(m.moved.length)opts.push({cmd:{type:'sea-end-move'},label:'结束移动',detail:'结算到达对方建筑的贸易。'});
    return opts;
  }
  function moveApply(s,id,cmd,canals=[]){
    const opt=moveOptions(s,id,canals).find(o=>same(cmd,o.cmd));if(!opt)err();
    const m=s.fleet.movement;
    if(cmd.type==='sea-end-move')return setFleet(s,{movement:null});
    const {to,pay,ship}=cmd;let next=piece(s,id,ship,to);
    if(pay){
      const p=s.players[id],bowls=[...p.bowls];bowls[pay-1]--;bowls[0]++;next=setPlayer(next,id,{...p,bowls});
    }
    return setFleet(next,{movement:{...m,moved:[...m.moved,ship]},
      trades:opt.trade?[...s.fleet.trades,{id,ship,cell:to}]:s.fleet.trades});
  }
  function townTrade(s,builder,cell){
    if(!s.fleet)return s;
    const h=map(s.board).byId.get(cell);if(!h||h.owner!==builder||tradeKind(h)!=='dwelling')return s;
    let next=s;const order=s.turnOrder||s.order,anchor=Math.max(0,order.indexOf(builder));
    for(let i=1;i<order.length;i++){const id=order[(anchor+i)%order.length];
      if(!landTrader(id)||!canTrade(next,id,cell))continue;
      const ship=next.fleet.ships[id].indexOf(cell);
      if(ship>=0)next=setFleet(next,{trades:[...next.fleet.trades,{id,ship,cell}]});
    }return next;
  }
  function tradeOptions(s,id){
    if(!valid(s,id)||s.fleet.movement||s.fleet.trades[0]?.id!==id)return [];
    const opts=[],{byId}=map(s.board);
    for(const {id:who,ship,cell} of s.fleet.trades){
      if(who!==id)continue;
      const h=byId.get(cell);if(!tradeable(h)||!h.owner||h.owner===id)continue;
      const add=(reward,txt,params={})=>opts.push({cmd:{type:'sea-trade',ship,cell,reward,...params},cell,
        label:'贸易：'+cell+' '+(isYard(h)&&landTrader(h.owner)?'市场':names[h.building]),detail:txt});
      const cult=(steps)=>Object.entries(cults).forEach(([element,name])=>add('cult',name+'教 +'+steps,{element}));
      switch(tradeKind(h)){
        case 'dwelling':add('worker','得 1 分、1 工人');break;
        case 'trading-post':add('goods','得 1 分、1 钱币，充 2 魔力');break;
        case 'temple':add('power','得 1 分，充 3 魔力');cult(1);break;
        case 'sanctuary':if(id!=='acolytes')add('priest','得 2 分、1 祭司');cult(2);break;
        case 'stronghold':
          if(id==='acolytes')cult(2);
          else if(id==='dragonlords')add('token','得 2 分、2 钱币，向第一碗添加 1 枚筹码');
          else add('spades','得 2 分、2 钱币'+(id==='riverwalkers'?'':'，获得免费铲'));
          break;
        case 'shipyard':case 'market':
          for(const at of ports(s,id))add('relaunch','得 2 分，'+unit(id)+(ship+1)+' 在 '+at+' 重新出发',{at});
          add('reset','得 2 分，恢复派系板移动行动');break;
      }
    }return opts;
  }
  function charge(bowls,n){
    const b=[...bowls];for(let i=0;i<2&&n;i++){
      const v=Math.min(b[i],n);b[i]-=v;b[i+1]+=v;n-=v;
    }return b;
  }
  function tradeApply(s,id,cmd){
    const opt=tradeOptions(s,id).find(o=>same(cmd,o.cmd));if(!opt)err();
    const {ship,cell,reward}=cmd,h=map(s.board).byId.get(cell),kind=tradeKind(h),other=s.players[h.owner];
    const baseVP=['dwelling','trading-post','temple'].includes(kind)?1:2;
    let state=piece(s,id,ship,reward==='relaunch'?cmd.at:null),p={...s.players[id],vp:s.players[id].vp+baseVP};
    const effects={};
    if(reward==='worker')p.workers++;
    if(reward==='goods'){p.coins++;p.bowls=charge(p.bowls,2);}
    if(reward==='power')p.bowls=charge(p.bowls,3);
    if(reward==='cult')effects.cult={element:cmd.element,steps:kind==='temple'?1:2};
    if(reward==='priest')effects.priests=1;
    if(kind==='stronghold')p.coins+=2;
    if(reward==='token')p.bowls=[p.bowls[0]+1,p.bowls[1],p.bowls[2]];
    if(reward==='spades'&&id!=='riverwalkers'){
      effects.spades=id==='giants'?2:1;if(h.owner==='giants')effects.avoidTerrain='wasteland';
    }
    state=setPlayer(state,id,p);
    state=setFleet(state,{markers:{...state.fleet.markers,[id]:[...state.fleet.markers[id],cell]},
      trades:state.fleet.trades.filter(t=>t.id!==id||t.ship!==ship||t.cell!==cell),
      ...(reward==='reset'?{usedMove:{...state.fleet.usedMove,[id]:false}}:{})});
    const value=kind==='dwelling'?1:['temple','trading-post'].includes(kind)?2:
      h.owner==='yetis'&&['stronghold','sanctuary'].includes(kind)?4:3;
    const amount=Math.min(value,other.bowls[0]*2+other.bowls[1],other.vp+1);
    return {state,offer:amount>0?{to:h.owner,from:id,cell,amount,cost:amount-1}:null,effects};
  }
  const resetRound=s=>s.fleet?setFleet(s,{usedMove:{},usedBuild:{}}):s;
  return Object.freeze({create,landTrader,dockSites,dock,autoDock,yardSites,yardCost,shipCost,yardReward,launchSites,launch,consume,
    shipReach,mobility,range,advanceRange,moveStart,moveOptions,moveApply,tradeOptions,tradeApply,townTrade,resetRound});
});
