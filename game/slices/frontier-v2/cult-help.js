(function(root,factory){
  if(typeof module==='object'&&module.exports)module.exports=factory(require('./model'),require('./classic-rounds'));
  else root.FrontierCultHelp=factory(root.Frontier,root.FrontierRounds);
})(globalThis,function(game,rounds){
  'use strict';
  const elements={fire:'火教',water:'水教',earth:'地教',air:'风教'};
  const ids=new Map(),names=new Map();
  for(const [el,name] of Object.entries(elements)){
    const id='cult-track-'+el;ids.set(id,el);
    for(const alias of [name,name+'轨',name[0]+'轨'])names.set(alias,id);
  }
  const power=[[3,1],[5,2],[7,2],[10,3]];
  const chargeAt=step=>power.find(([at])=>at===step)?.[1]??0;
  const gains={coins:'钱币',workers:'工人',priests:'祭司',power:'魔力',ships:'船或商人',spades:'铲',shipping:'次航运或范围升级'};
  function condition(t){
    const term=t.track==='permanentPriests'?'每名本族常驻祭司':elements[t.track]+'每满 '+t.divisor+' 格';
    return term+(t.resource==='power'?'充 ':'得 ')+t.amount+' '+gains[t.resource];
  }
  const seat=(s,id)=>s.solo?.bot===id?(s.solo.label||s.solo.name||'简朴族'):game.factions[id]?.name;
  function roundNote(s,el,bot){
    if(!s)return '轮末奖励依当轮回合牌；四条轨没有各自固定的收入。第六轮不发轮末奖。';
    if(!Array.isArray(s.roundTiles))return '两轮练习没有轮末宗教奖励，也不结算终局宗教排名。';
    if(s.round===6)return '第六轮不发轮末奖，仍结算四教排名。';
    if(bot)return 'Automa 不领轮末宗教奖励，按单人盒牌面结算让过分。';
    const tile=rounds.tileAt(s);
    if(!tile)return '本轮无可识别的轮末宗教奖励。';
    if(tile.track===el)return '本轮轮末：'+condition(tile)+'。';
    let text='本轮不按'+elements[el]+'格数发奖，'+(tile.track==='permanentPriests'?condition(tile):'条件在'+elements[tile.track])+'。';
    for(let i=s.round;i<Math.min(5,s.roundTiles.length);i++){
      const next=rounds.tileAt({...s,round:i+1});
      if(next?.track===el){text+='第 '+(i+1)+' 轮：'+condition(next)+'。';break;}
    }
    return text;
  }
  function slotNote(s,player,n,owner){
    if(![1,2,3].includes(n))return '';
    if(owner&&s)return (seat(s,owner)||'其他席位')+'已在此常驻，占位至终局。';
    const fort=player==='acolytes'&&s?.board?.some(h=>h.owner===player&&h.building==='stronghold');
    const favor=s?.phase==='sea-choice'&&s.active===player&&s.seaJobs?.[0]?.kind==='fire';
    if(n===1&&favor)return '海商火恩惠：不派祭司，前进 1 格；不额外应用侍僧要塞加成。';
    const verb=n===1?'归还个人供应，不占常驻席':favor?'从个人供应派祭司常驻':'祭司常驻至终局';
    return verb+'，'+(fort?'侍僧要塞使本次可前进 '+(n+1):'可前进 '+n)+' 格（受轨顶限制）。';
  }
  function lookup(id,context){
    const el=ids.get(id);if(!el)return null;
    const {cultState:s,cultPlayer:player,cultStep:step,cultSlot:slot,cultSlotOwner:owner}=context||{};
    const p=s?.players?.[player],bot=!!p&&s.solo?.bot===player;
    const actual=p?.cult?.[el],name=elements[el],lines=[];
    if(Number.isInteger(actual)){
      let text=(seat(s,player)||'本席')+'在第 '+actual+' 格';
      if(actual===10)text+='，已登顶';
      else if(!bot){
        const [at,n]=power.find(([at])=>at>actual)||[];
        if(at){
          text+='；下个节点第 '+at+' 格，充 '+n+' 魔力';
          const capacity=2*p.bowls[0]+p.bowls[1];if(capacity<n)text+='，按当前碗余量最多充 '+capacity+' 魔力';
        }
      }
      lines.push(text+'。');
    }
    const priest=slotNote(s,player,slot,owner);if(priest)lines.push(priest);
    lines.push(roundNote(s,el,bot));
    if(bot)lines.push('Automa 按决策牌推进，不充魔；第 10 格须空出，但不需城钥。');
    else{
      lines.push('上升到达或越过第 3、5、7、10 格分别充 1、2、2、3 魔力；跨过多处可累加，以魔力碗余量为限。');
      let limit='每轨第 10 格仅容一席，登顶占用一把可用城钥。';
      if(s&&!Array.isArray(s.towns))limit='本旧局未启用城钥，最高到第 9 格。';
      else if(p&&actual!==10){
        const taken=s.order.find(who=>who!==player&&s.players[who].cult?.[el]===10);
        if(taken)limit+=seat(s,taken)+'已占据轨顶。';
        else if(!game.keysLeft(s,player))limit+='当前无可用城钥。';
      }
      lines.push(limit);
    }
    if(Number.isInteger(step)&&step>=0&&step<=10&&step!==actual&&!bot){
      const reward=chargeAt(step);
      lines.push('第 '+step+' 格：'+(reward?'跨入时可充 '+reward+' 魔力。':'没有单独的充魔奖励。'));
    }
    if(!s||Array.isArray(s.roundTiles))lines.push('终局各轨独立排名：前三名 8、4、2 分；0 格不得分，并列平分所占名次分数，向下取整。');
    return Object.freeze({id,kind:'宗教团轨道',name,effect:lines.join('\n')});
  }
  return Object.freeze({ids:Object.freeze([...ids.keys()]),labels:Object.freeze([...names.keys()]),
    keyForName:name=>names.get(name)??null,lookup,chargeAt});
});
