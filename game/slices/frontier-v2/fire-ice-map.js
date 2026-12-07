(function(root,factory){
  if(typeof module==='object' && module.exports)module.exports=factory(require('./classic-map.js'));
  else root.FrontierFireIceMap=factory(root.FrontierClassicMap);
})(globalThis,function(classic){
  'use strict';
  const names=Object.freeze({original:'基础原图',revised:'修订基础图','fire-ice':'火冰地图'});
  const keys=Object.freeze(Object.keys(names));
  const types={U:'plains',S:'mountains',G:'forest',B:'lakes',Y:'desert',R:'wasteland',K:'swamp',I:'river'};
  // The map faces are distinct. See F01 p. 2, BGA Custom Board Layout, and
  // the independently transcribed Side 1/Side 2 maps on terra.snellman.net.
  const rows={
    'fire-ice':['UIUKYISGRBYB','RYIBSRIIIYUKS','GKIIIUGYIIII','YSGYKIBRUIGBG','IIUIIRKGSIUK',
      'GRIIGIIIUBISR','SIYSBRGIRSIK','KBIKUSBIYKIRB','SGIRYKYIBUIU'],
    revised:['USGBURUKRBGRK','YIIYKIIYGIIY','IIKISIGIKIRII','GBYIIRBIRISU','KURBYUGYIIGKR',
      'SGIIKSIIIUSY','IIISIRIGIYKBU','YBUIIIBKISUR','BKSBRGYUSIBGS']
  };
  // Physical cell IDs (river spaces count toward the column). Bridgeheads
  // are permanent map features, independent of changes to land terrain.
  const piers=('A3:B2 A7:B6 A7:C7 A8:C8 B10:C8 B11:D11 B12:D12 B13:D13 B4:C2 B4:D4 B5:D5 C6:D5 '+
    'D1:F1 D11:E9 D2:F2 D5:E6 D5:F5 E11:F10 E3:F2 E3:F5 E3:G3 E6:F5 E6:G6 E7:G7 F12:G10 F2:G3 '+
    'F9:G7 G10:H12 G3:H2 G7:H9 H12:I10 H4:I2 H9:I7').split(' ');
  // B03/B04 (September 2020 publisher table), NOT the earlier platform VP scheme.
  const vp={acolytes:[25,25,25],alchemists:[25,30,25],auren:[25,25,25],wasteland:[20,20,15],
    cultists:[15,20,15],darklings:[15,15,15],dragonlords:[20,20,20],dwarves:[20,20,30],
    engineers:[15,20,20],fakirs:[30,25,25],giants:[25,25,25],halflings:[20,20,25],
    'ice-maidens':[20,25,25],mermaids:[20,15,15],desert:[20,15,20],riverwalkers:[20,20,20],
    shapeshifters:[20,20,25],lakes:[20,20,25],witches:[20,20,20],yetis:[20,25,25]};
  function valid(key){if(!keys.includes(key))throw Error('扩展地图无效。');}
  function startVP(key,id){
    valid(key);
    if(!Object.hasOwn(vp,id))throw Error('地图起始分派系无效。');
    return vp[id][keys.indexOf(key)];
  }
  function board(key){
    valid(key);
    if(key==='original')return classic.board();
    let water=0;
    return rows[key].flatMap((line,r)=>{
      const letter=String.fromCharCode(65+r);
      let land=0;
      return Array.from(line,(ch,c)=>({id:letter+(c+1),onlineId:ch==='I'?'r'+water++:letter+(++land),
        q:c-(key==='fire-ice'?Math.ceil(r/2):Math.floor(r/2)),r,terrain:types[ch],owner:null,building:null}));
    });
  }
  function bridgeSites(key){
    valid(key);
    return key==='fire-ice'?piers.map(p=>{const [a,b]=p.split(':');return {a,b};}):classic.bridgeSites();
  }
  return Object.freeze({keys,names,startVP,board,bridgeSites});
});
