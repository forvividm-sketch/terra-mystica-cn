(function(root,factory){
  if (typeof module==='object' && module.exports) module.exports=factory();
  else root.FrontierFavors=factory();
})(globalThis,function(){
  'use strict';
  const elements=Object.freeze(['fire','water','earth','air']);
  const tracks={fire:'火',water:'水',earth:'地',air:'风'};
  // Base rules, appendix II. The original tile art shares these stable IDs;
  // payments, advances and income never depend on the printed artwork.
  const rows=[
    ['fire',3,'焰心崇礼',''],['fire',2,'炉城盟誓','建城所需建筑魔力降为 6。'],
    ['fire',1,'祭炉奉金','收入时多得 3 钱币。'],
    ['water',3,'澄泉崇礼',''],['water',2,'泉誓巡礼','每轮一次，可用一个主要行动在任一宗教轨前进 1 格。'],
    ['water',1,'岸市奉礼','此后每建成一座贸易站，得 3 分。'],
    ['earth',3,'厚土崇礼',''],['earth',2,'沃土馈赠','收入时多得 1 工人、充 1 魔力。'],
    ['earth',1,'田垄乡誓','此后每建成一座住宅，得 2 分。'],
    ['air',3,'长风崇礼',''],['air',2,'长风蓄能','收入时多充 4 魔力。'],
    ['air',1,'行商风契','让过时按场上的 1、2、3、4 座贸易站，分别得 2、3、3、4 分。']
  ];
  const catalog=Object.fromEntries(rows.map(([element,steps,name,effect])=>{
    const id='favor-'+element+'-'+steps;
    return [id,Object.freeze({id,name,element,steps,copies:steps===3?1:3,
      description:'立刻在'+tracks[element]+'轨前进 '+steps+' 格。'+effect})];
  }));
  const baseIds=Object.keys(catalog),seaIds=[];
  for(const [element,name,effect] of [
    ['fire','远航祭礼','免费提升一级航运并得 1 工人，或从个人供应向任一宗教团派祭司并得 4 钱币。'],
    ['water','碧水舟礼','每轮收入时获得 1 艘船。'],
    ['earth','通商之誓','每次贸易额外得 1 分，与要塞、圣所、船厂或市场贸易改得 2 分。'],
    ['air','远商风契','让过时按已放置的贸易标记计分：1–3 枚得 2 分，4–6 枚得 3 分，7–9 枚得 4 分，10 枚起得 5 分。']
  ]){
    const id='ms-f-'+element;seaIds.push(id);
    // Legacy clients enumerate the twelve original faces. New clients select via available().
    Object.defineProperty(catalog,id,{value:Object.freeze({id,element,steps:1,name,copies:3,description:'立刻在'+tracks[element]+'轨前进 1 格。'+effect})});
  }
  Object.freeze(catalog);
  const start={witches:[0,0,0,2],engineers:[0,0,0,0],desert:[1,0,1,0],wasteland:[2,0,0,0],lakes:[1,1,1,1]};
  function initialCult(id) {return Object.fromEntries(elements.map((key,i)=>[key,start[id][i]]));}
  const owns=(p,id)=>!!p?.favors?.includes(id);
  function available(s,who) {
    if (!Array.isArray(s.players[who]?.favors)) return [];
    const players=Object.values(s.players);
    const conflicting=(id,p)=>catalog[id].steps===1 && p.favors.some(k=>catalog[k]?.element===catalog[id].element&&catalog[k]?.steps===1);
    return (s.merchants?baseIds.concat(seaIds):baseIds).filter(id=>!owns(s.players[who],id) && !conflicting(id,s.players[who]) &&
      players.reduce((n,p)=>n+Number(owns(p,id)),0)<catalog[id].copies);
  }
  function advanceCult(p,element,steps,charge,cap=9) {
    if (!elements.includes(element) || !Number.isInteger(steps) || steps<1) throw Error('宗教推进无效。');
    const before=p.cult[element], after=Math.max(before,Math.min(cap,before+steps));
    const thresholds=[[3,1],[5,2],[7,2],[10,3]];
    const power=thresholds.reduce((n,[at,amount])=>n+(before<at && after>=at ? amount:0),0);
    return {...p,cult:{...p.cult,[element]:after},bowls:power?charge(p,power):p.bowls};
  }
  function gain(p,id,charge,cap=9) {
    if (!Object.hasOwn(catalog,id) || owns(p,id) || catalog[id].steps===1 && p.favors.some(k=>catalog[k]?.element===catalog[id].element&&catalog[k]?.steps===1)) throw Error('恩惠板块无效或同教同阶板块已持有。');
    const tile=catalog[id], advanced=advanceCult(p,tile.element,tile.steps,charge,cap);
    return {...advanced,favors:[...p.favors,id]};
  }
  function extraIncome(p) {
    const earth=Number(owns(p,'favor-earth-2'));
    return {coins:3*Number(owns(p,'favor-fire-1')),workers:earth,power:earth+4*Number(owns(p,'favor-air-2'))};
  }
  function buildPoints(p,building) {
    return building==='dwelling' && owns(p,'favor-earth-1')?2:
      building==='trading-post' && owns(p,'favor-water-1')?3:0;
  }
  function passPoints(p,nTrades) {return owns(p,'favor-air-1')?[0,2,3,3,4][nTrades]:0;}
  return Object.freeze({catalog,elements,initialCult,available,advanceCult,gain,extraIncome,buildPoints,passPoints});
});
