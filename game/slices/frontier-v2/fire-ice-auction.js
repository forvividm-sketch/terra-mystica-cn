(function(root,factory){
  if(typeof module==='object' && module.exports)module.exports=factory();
  else root.FrontierFireIceAuction=factory();
})(globalThis,function(){
  'use strict';
  // F01 pp.2,8; the FAQ fixes the exposed face once a physical token is drawn.
  const tokens=Object.freeze([
    ['witches','auren'],['engineers','dwarves'],['desert','fakirs'],['wasteland','giants'],
    ['lakes','mermaids'],['cultists','halflings'],['alchemists','darklings'],
    ['ice-maidens','yetis'],['acolytes','dragonlords'],['shapeshifters','riverwalkers']
  ].map(Object.freeze));
  const fanTokens=Object.freeze([
    ['chash-dallah','enlightened'],['conspirators','dynion-geifr'],['archivists','djinn'],['architects','treasurers'],
    ['atlanteans','wisps'],['prospectors','time-travelers'],['children-of-the-wyrm','goblins'],
    ['selkies','snow-shamans'],['firewalkers','kingdom-of-ember'],['geologists','changelings']
  ].map(Object.freeze));
  const names={witches:'女巫',auren:'奥伦族',engineers:'工程师',dwarves:'矮人',desert:'游牧民',fakirs:'苦行僧',
    wasteland:'混沌法师',giants:'巨人',lakes:'群居族',mermaids:'美人鱼',cultists:'教徒',halflings:'半身人',
    alchemists:'炼金术士',darklings:'黑暗族','ice-maidens':'冰女',yetis:'雪人',acolytes:'侍僧',dragonlords:'龙领主',
    shapeshifters:'变形者',riverwalkers:'河流行者',
    architects:'建筑师',archivists:'档案员',atlanteans:'亚特兰蒂斯人','chash-dallah':'沙达拉',
    'children-of-the-wyrm':'古龙之裔',conspirators:'密谋者',djinn:'灯神','dynion-geifr':'山羊族',
    enlightened:'觉醒者',goblins:'哥布林',prospectors:'探矿者','time-travelers':'时间旅人',
    treasurers:'司库',wisps:'湖光精灵',
    selkies:'海豹族','snow-shamans':'雪萨满',firewalkers:'踏火者','kingdom-of-ember':'余烬王国',
    geologists:'地质学家',changelings:'换形族'};
  const colorGroup={witches:'green',auren:'green','chash-dallah':'green',enlightened:'green',
    engineers:'gray',dwarves:'gray',conspirators:'gray','dynion-geifr':'gray',
    desert:'yellow',fakirs:'yellow',archivists:'yellow',djinn:'yellow',
    wasteland:'red',giants:'red',architects:'red',treasurers:'red',
    lakes:'blue',mermaids:'blue',atlanteans:'blue',wisps:'blue',
    cultists:'brown',halflings:'brown',prospectors:'brown','time-travelers':'brown',
    alchemists:'black',darklings:'black','children-of-the-wyrm':'black',goblins:'black',
    'ice-maidens':'white',yetis:'white',selkies:'white','snow-shamans':'white',
    acolytes:'orange',dragonlords:'orange',firewalkers:'orange','kingdom-of-ember':'orange',
    shapeshifters:'variable',riverwalkers:'variable',geologists:'variable',changelings:'variable'};
  function create(seats,seed,withFan=false){
    if(!Array.isArray(seats)||seats.length<2||seats.length>5||new Set(seats).size!==seats.length||
        Array.from(seats).some(s=>typeof s!=='string'||!s.trim()||s.length>64||Object.hasOwn(Object.prototype,s))||
        !Number.isInteger(seed)||seed<0||seed>0xffffffff)throw Error('竞拍席位或局号无效。');
    let v=(seed^0x9c2b4f17)>>>0;
    function pick(n){
      // Separate stream: the existing deck and map draws must not change.
      let x;const limit=Math.floor(0x100000000/n)*n;
      do{
        v=(v+0x9e3779b9)>>>0;x=Math.imul(v^(v>>>16),0x21f0aaad);
        x=Math.imul(x^(x>>>15),0x735a2d97);x=(x^(x>>>15))>>>0;
      }while(x>=limit);
      return x%n;
    }
    const bag=withFan?[...tokens,...fanTokens]:[...tokens],pool=[];
    if(!withFan){
      for(let i=0;i<seats.length;i++)pool.push(bag.splice(pick(bag.length),1)[0][pick(2)]);
    }else{
      const usedGroups=new Set();
      while(pool.length<seats.length && bag.length){
        const pair=bag.splice(pick(bag.length),1)[0],face=pair[pick(2)],grp=colorGroup[face];
        if(usedGroups.has(grp))continue;
        usedGroups.add(grp);pool.push(face);
      }
    }
    return {seed,seats:[...seats],pool,actor:seats[pick(seats.length)],phase:'bid',highBid:null,highSeat:null,
      passed:[],lineup:{},prices:{},order:Array(seats.length).fill(null),actions:[]};
  }
  function options(a){
    const out=[];
    if(a.phase==='bid'){
      if(a.highSeat!==null)out.push({cmd:{type:'auction-pass'},label:'退出本轮竞价',detail:'保留下一轮竞价资格。'});
      for(let amount=(a.highBid??-1)+1;amount<=40;amount++)out.push({cmd:{type:'auction-bid',amount},
        label:'出价 '+amount+' 分',detail:'得标后起始分为 '+(40-amount)+' 分。'});
    }else if(a.phase==='choose'){
      for(const faction of a.pool)if(!Object.hasOwn(a.prices,faction))a.order.forEach((id,i)=>{
        if(id===null)out.push({cmd:{type:'auction-choose',faction,position:i+1},
          label:names[faction]+' · 第 '+(i+1)+' 位',detail:'起始 '+(40-a.highBid)+' 分；第 '+(i+1)+' 顺位。'});
      });
    }
    return out;
  }
  function clockwise(a,from,eligible){
    const i=a.seats.indexOf(from);
    for(let j=1;j<=a.seats.length;j++){const s=a.seats[(i+j)%a.seats.length];if(eligible(s))return s;}
    return null;
  }
  function apply(a,cmd,seat){
    if(a.phase==='done'||a.actor!==seat||!cmd||typeof cmd!=='object'||Array.isArray(cmd))throw Error('竞拍行动或席位无效。');
    const keys=Object.keys(cmd);
    const move=options(a).find(({cmd:o})=>Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k)&&o[k]===cmd[k]));
    if(!move)throw Error('当前竞价、派系或顺位无效。');
    const next={...a,actions:[...a.actions,{...move.cmd}]};
    if(cmd.type==='auction-choose'){
      next.lineup={...a.lineup,[seat]:cmd.faction};next.prices={...a.prices,[cmd.faction]:a.highBid};
      next.order=[...a.order];next.order[cmd.position-1]=cmd.faction;
      next.highSeat=null;next.highBid=null;next.passed=[];
      const left=a.seats.filter(s=>!Object.hasOwn(next.lineup,s));
      if(left.length===1){
        // No competing bidder remains: the final seat takes the last position for zero.
        const f=a.pool.find(id=>!Object.hasOwn(next.prices,id));
        next.lineup[left[0]]=f;next.prices[f]=0;next.order[next.order.indexOf(null)]=f;
        next.actor=null;next.phase='done';
      }else{
        next.actor=clockwise(a,seat,s=>left.includes(s));next.phase='bid';
      }
      return next;
    }
    if(cmd.type==='auction-bid'){next.highSeat=seat;next.highBid=cmd.amount;}
    else next.passed=[...a.passed,seat];
    const actor=clockwise(a,seat,s=>s!==next.highSeat&&!Object.hasOwn(next.lineup,s)&&!next.passed.includes(s));
    if(actor===null){next.phase='choose';next.actor=next.highSeat;}
    else next.actor=actor;
    return next;
  }
  // Small willingness-to-pay heuristic. These choices never affect starting VP
  // independently of the accepted bid or increase just because another seat paid more.
  const priority={darklings:8,engineers:8,cultists:7,witches:6,'ice-maidens':6,dragonlords:6,shapeshifters:6,
    mermaids:5,halflings:5,desert:5,dwarves:5,wasteland:5,lakes:5,riverwalkers:4,acolytes:4,yetis:4,
    auren:3,alchemists:3,giants:3,fakirs:2,
    wisps:7,'children-of-the-wyrm':7,'time-travelers':6,architects:6,treasurers:6,enlightened:6,
    geologists:6,changelings:6,'snow-shamans':5,selkies:5,firewalkers:5,'kingdom-of-ember':5,
    'chash-dallah':5,archivists:5,goblins:5,'dynion-geifr':5,conspirators:4,djinn:4,prospectors:4,atlanteans:4};
  function computer(a,difficulty){
    if(a.phase==='done')return null;
    const opts=options(a),easy=difficulty==='easy',available=a.pool.filter(id=>!Object.hasOwn(a.prices,id));
    if(a.phase==='choose'){
      const faction=easy?available[0]:[...available].sort((l,r)=>priority[r]-priority[l])[0];
      return opts.find(o=>o.cmd.faction===faction).cmd;
    }
    const values=available.map(id=>priority[id]),gap=Math.max(...values)-Math.min(...values);
    const limit=easy?1:Math.min(12,2+gap+(available.length-2)*2);
    const amount=(a.highBid??-1)+1;
    return opts.find(o=>amount>limit?o.cmd.type==='auction-pass':o.cmd.amount===amount).cmd;
  }
  function result(a){
    if(a.phase!=='done')throw Error('竞拍尚在进行。');
    return {order:[...a.order],lineup:{...a.lineup},prices:{...a.prices}};
  }
  function replay(seats,seed,actions,withFan=false){
    if(!Array.isArray(actions)||actions.length>230)throw Error('竞拍记录无效。');
    let a=create(seats,seed,withFan);
    for(const cmd of actions)a=apply(a,cmd,a.actor);
    return a;
  }
  return Object.freeze({tokens,fanTokens,create,options,apply,computer,result,replay});
});
