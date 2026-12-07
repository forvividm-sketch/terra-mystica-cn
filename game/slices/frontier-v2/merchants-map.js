(function(root,factory){
  if(typeof module==='object' && module.exports)module.exports=factory(require('./fire-ice-map.js'));
  else root.FrontierMerchantsMap=factory(root.FrontierFireIceMap);
})(globalThis,function(fi){
  'use strict';
  const names=Object.freeze({...fi.names,lakes:'湖区地图',fjords:'峡湾地图'}),keys=Object.freeze(Object.keys(names));
  const types={U:'plains',S:'mountains',G:'forest',B:'lakes',Y:'desert',R:'wasteland',K:'swamp',I:'river'};
  // M1 pp. 2, 4: rows transcribed from both printed faces; I is a river space.
  const rows={
    lakes:['SBRUYBYRIIGB','YKGIIKUIGSIUK','UIIGRSIKBRIY','BRSIYUGIIYIKR','GYIKBIIRISGU',
      'SIUSIYISIUKBR','RIIIRGUKYIIS','YBKIBSBIISGIB','KUIGIIIGRUYK'],
    fjords:['GKIUYSKSYRKBY','BUIBGRIIIIIU','SGRIIUIKSUYIS','IIISIIGRBGRI','RSYIBRIUYSUIK',
      'KUIGYGISBGIS','YBIKSKBIUKIGR','GIURUYRIIIRB','KIIGBSBIGYKUY']
  };
  const cuts={original:'D4:F4',revised:'D4:F4','fire-ice':'B7:C5',fjords:'D5:E4',
    lakes:'A9:B8 D11:E9 E6:F5 E3:G3 F9:G10 G10:H9 H4:I5'};
  // Publisher's B03/B04 2020-09 table: Lakes, Fjords. Older three maps delegate to v20.
  const vp={acolytes:[20,25],alchemists:[20,25],auren:[20,25],wasteland:[20,20],cultists:[15,15],
    darklings:[15,15],dragonlords:[20,20],dwarves:[30,20],engineers:[15,20],fakirs:[25,25],
    giants:[25,25],halflings:[20,25],'ice-maidens':[20,20],mermaids:[20,20],desert:[15,15],
    riverwalkers:[15,25],shapeshifters:[20,25],lakes:[25,20],witches:[20,15],yetis:[25,20]};
  function valid(key){if(!keys.includes(key))throw Error('海商地图无效。');}
  function startVP(key,id){
    valid(key);if(fi.keys.includes(key))return fi.startVP(key,id);
    if(!Object.hasOwn(vp,id))throw Error('地图起始分派系无效。');
    return vp[id][Number(key==='fjords')];
  }
  function board(key){
    valid(key);if(fi.keys.includes(key))return fi.board(key);let water=0;
    return rows[key].flatMap((line,r)=>{
      const letter=String.fromCharCode(65+r);let land=0;
      return Array.from(line,(ch,c)=>({id:letter+(c+1),onlineId:ch==='I'?'r'+water++:letter+(++land),
        q:c-(key==='lakes'?Math.ceil(r/2):Math.floor(r/2)),r,terrain:types[ch],owner:null,building:null}));
    });
  }
  function canals(key){valid(key);return cuts[key].split(' ').map(pair=>{const [a,b]=pair.split(':');return {a,b};});}
  function bridgeSites(key){
    valid(key);if(fi.keys.includes(key))return fi.bridgeSites(key);
    const cells=board(key),at=new Map(cells.map(h=>[h.q+','+h.r,h])),sites=[];
    const dirs=[[0,1],[1,0],[1,-1],[0,-1],[-1,0],[-1,1]];
    // Printed bridgeheads face each other across the shared edge of two river spaces.
    // At a board edge the second river space can lie outside the map.
    for(const h of cells.filter(x=>x.terrain!=='river'))for(let i=0;i<3;i++){
      const [x,y]=dirs[i],[x2,y2]=dirs[i+1],end=at.get((h.q+x+x2)+','+(h.r+y+y2));
      if(!end||end.terrain==='river')continue;
      const banks=[at.get((h.q+x)+','+(h.r+y)),at.get((h.q+x2)+','+(h.r+y2))];
      if(banks.some(b=>b?.terrain==='river')&&banks.every(b=>!b||b.terrain==='river'))sites.push({a:h.id,b:end.id});
    }
    return sites;
  }
  return Object.freeze({keys,names,startVP,board,canals,bridgeSites});
});
