(function(root,factory){
  if(typeof module==='object'&&module.exports)module.exports=factory(require('./classic-draw.js'),require('./merchants-components.js'));
  else root.FrontierSoloComponents=factory(root.FrontierDraw,root.FrontierMerchantsComponents);
})(globalThis,function(classic,sea){
  'use strict';
  const terrains=Object.freeze(['plains','swamp','desert','mountains','forest','lakes','wasteland']);
  // Positions A-F, in physical column numbering (river cells count).
  const maps={
    'original':['E6 F10 H3 B4 E2 H3','B9 E5 G11 H8 B5 E12','F5 G10 B8 D3 B8 E8','C5 G4 C11 E7 F11 H10','G8 F2 C9 E11 C7 F6','D7 D2 G12 H7 E4 G12','G6 D11 D9 D6 E3 D11'],
    'revised':['E2 E6 H3 E6 F10 H11','F5 C9 G11 C9 C3 H8','E8 B4 D3 E5 B8 G10','F6 F1 F11 D11 H10 F6','C7 F2 E11 E7 F2 B9','D7 D2 G12 E4 D7 H7','D6 E3 C11 G6 E3 D9'],
    'fire-ice':['D9 E3 H5 C6 F9 E11','E7 C2 B12 D5 H4 H10','C8 D4 H9 H9 G3 B10','E9 H6 B5 G4 D2 G10','D3 C7 E8 D11 F5 G7','D7 D12 H7 G5 B4 F10','E6 F2 H12 G6 B6 H12'],
    'lakes':['F3 B7 G7 F10 D6 B7','G8 B6 D12 E4 C8 G8','D5 D10 G9 F6 E2 D10','C6 H6 E10 F8 D3 F4','G6 B3 B9 D7 E11 H11','E5 H2 C9 C9 H7 F12','C10 C5 G5 E8 D2 C5'],
    'fjords':['C6 H5 E11 E8 F2 H3','G10 G4 C8 G6 F1 C8','E3 E9 H6 C11 F5 H6','G5 C9 E10 F8 E2 D4','G12 F6 D7 D10 B5 F6','E5 D9 F9 G7 G2 B4','D8 C3 H4 D11 E6 H7']
  };
  const atp={
    plains:['UYKRGBS','UKYBSRG'],mountains:['SGRBUYK','SRGYKBU'],
    desert:['YRUSBKG','YURKGSB'],
    wasteland:['RSYGKUB','RYSUBGK'],lakes:['BKGURSY','BGKSYUR'],
    swamp:['KUBYSGR','KBUGRYS'],forest:['GBSKYRU','GSBRUKY']
  };
  const names={U:'plains',K:'swamp',Y:'desert',S:'mountains',G:'forest',B:'lakes',R:'wasteland'};
  function startSites(map,terrain,letters){
    if(!Object.hasOwn(maps,map)||!terrains.includes(terrain)||!['AB','AC','DE','DF'].includes(letters))throw Error('单人初始住宅牌无效。');
    const sites=maps[map][terrains.indexOf(terrain)].split(' ');
    return Array.from(letters,(l,i)=>({cell:sites[l.charCodeAt(0)-65],marked:i===0}));
  }
  function priority(terrain,row){
    if(!Object.hasOwn(atp,terrain)||!['A','B'].includes(row))throw Error('单人地形优先牌无效。');
    return Array.from(atp[terrain][Number(row==='B')].replace(/ /g,''),c=>names[c]);
  }
  function fireFinalValue(final,distance,settlements){
    if(final==='distance')return distance;
    if(final==='settlements')return settlements;
    if(final==='stronghold-sanctuary')return Math.ceil(distance/2);
    if(final==='outposts')return settlements-2;
    if(final==='none')return 0;
    throw Error('单人局额外终局牌无效。');
  }
  const strength=h=>h.building==='dwelling'?1:['temple','trading-post'].includes(h.building)?2:
    h.owner==='yetis'&&['stronghold','sanctuary'].includes(h.building)?4:3;
  function trade(s,direction,powerFn=strength){
    if(!Number.isInteger(direction)||!direction||!s.fleet)return null;
    const id=s.solo.bot,past=s.fleet.markers[id],rivers=s.board.filter(h=>h.terrain==='river');
    if(past.length>=15)return null;
    const eligible=s.board.filter(h=>h.owner&&h.owner!==id&&h.building&&!past.includes(h.id)&&rivers.some(r=>
      Math.max(Math.abs(r.q-h.q),Math.abs(r.r-h.r),Math.abs(r.q+r.r-h.q-h.r))===1));
    if(!eligible.length)return null;
    const vp=Math.max(...eligible.map(h=>powerFn(h))),top=eligible.filter(h=>powerFn(h)===vp).sort((a,b)=>a.r-b.r||a.q-b.q);
    if(direction<0)top.reverse();
    const h=top[(Math.abs(direction)-1)%top.length];
    return {type:'trade',target:h.id,owner:h.owner,vp};
  }
  // The color of the Automa symbol, not necessarily the human cult condition.
  // Early/late pass VP. The second punchboard's reverse is visible at MGj5zOSHNE0 6:08.
  const rounds={
    'round-dwelling-fire':['fire',4,6],'round-dwelling-water':['water',4,6],
    'round-trading-air':['air',3,6],'round-trading-water':['water',3,6],
    'round-monument-air':['air',0,5],'round-monument-fire':['fire',0,5],
    'round-town-earth':['earth',0,5],'round-temple':['water',4,8],'round-spade-earth':['earth',4,6],
    'ms-r01':['fire',0,5],'ms-r02':['water',2,4],'ms-r03':['earth',0,5],
    'ms-r04':['air',4,6],'ms-r05':['fire',0,5],'ms-r06':['water',3,6],
    'ms-r07':['earth',4,6],'ms-r08':['air',3,6],'ms-r09':['fire',0,2],
    'ms-r10':['water',4,6],'ms-r11':['earth',4,8],'ms-r12':['air',0,2]
  };
  // V23 replays must reproduce the original pool, including user-entered backs.
  const unknownInV23=new Set(['round-dwelling-fire','ms-r01','ms-r02','ms-r03']);
  function roundFace(id,slot,legacy=false){
    if(!Object.hasOwn(rounds,id)||!Number.isInteger(slot)||slot<1||slot>6)throw Error('单人计分牌或轮次无效。');
    const [cult,early,late]=rounds[id],vp=slot<=3?early:legacy&&unknownInV23.has(id)?null:late;
    return {vp,cult:vp===null?null:cult};
  }
  function roundPool(merchants,edition,slot,legacy=false){
    return Object.keys(rounds).filter(id=>id.startsWith('ms-')===merchants&&!(edition==='early'&&id==='round-temple')&&
      !(slot>=5&&['ms-r07','round-spade-earth'].includes(id))&&roundFace(id,slot,legacy).vp!==null);
  }
  function drawRounds(seed,merchants,edition='v3'){
    return (merchants?sea:classic).draw(['witches','engineers'],seed,edition).roundTiles;
  }
  function drawVerified(seed,merchants,edition='v3',legacy=false){
    const official=drawRounds(seed,merchants,edition);
    if(official.every((id,i)=>roundFace(id,i+1,legacy).vp!==null))return official;
    let state=seed;const chosen=Array(6),used=new Set(),tracks={};
    function shuffle(list){
      for(let i=list.length-1;i>0;i--){
        state=(Math.imul(state,1664525)+1013904223)>>>0;
        const j=Math.floor(state/0x100000000*(i+1));[list[i],list[j]]=[list[j],list[i]];
      }
      return list;
    }
    function deal(slot){
      if(!slot)return true;
      for(const tile of shuffle(roundPool(merchants,edition,slot,legacy).filter(t=>!used.has(t)))){
        const track=rounds[tile][0],bounded=merchants&&slot!==6;
        if(bounded&&tracks[track]===2)continue;
        if(bounded)tracks[track]=(tracks[track]||0)+1;
        used.add(tile);chosen[slot-1]=tile;
        if(deal(slot-1))return true;
        used.delete(tile);if(bounded)tracks[track]--;
      }
      return false;
    }
    return deal(6)?chosen:null;
  }
  return Object.freeze({terrains,startSites,priority,trade,fireFinalValue,roundFace,roundPool,drawRounds,drawVerified});
});
