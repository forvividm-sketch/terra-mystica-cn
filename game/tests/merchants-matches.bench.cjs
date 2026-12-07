'use strict';
const assert=require('node:assert/strict'),g=require('../slices/frontier-v2/model.js');
const rows=[
 ['original','merchants',['witches','engineers','darklings','desert','wasteland']],
 ['revised','merchants',['auren','dwarves','alchemists','fakirs','lakes']],
 ['fire-ice','fire-ice-merchants',['ice-maidens','cultists','giants','riverwalkers','mermaids']],
 ['lakes','fire-ice-merchants',['yetis','shapeshifters','acolytes','halflings','witches']],
 ['fjords','fire-ice-merchants',['dragonlords','fakirs','mermaids','engineers','auren']]
];
const cycles=Number(process.argv[2]||1);assert.ok(Number.isInteger(cycles)&&cycles>=1&&cycles<=30);
for(let c=0;c<cycles;c++)for(const [i,[map,mode,group]] of rows.entries()){
  const at=c%group.length,ids=group.slice(at).concat(group.slice(0,at));
  const seed=9210+i+5*c,final=i===2?'distance':i===4?'none':'trade-markers';
  let s=g.initial(ids,mode,seed,'v3',{map,final,preferNew:i%2===0,variableOrder:mode==='fire-ice-merchants'&&!!(i%2)}),ports=0,trades=0;
  while(s.phase!=='done'){
    assert.ok(s.actions.length<1300,'action bound');
    const who=g.actor(s),cmd=g.computer(s,ids.indexOf(who)%3?'standard':'easy');assert.ok(cmd);
    if(cmd.type==='sea-trade')trades++;if(cmd.type==='shipyard')ports++;
    s=g.dispatch(s,cmd,who);
    for(const id of ids){const p=s.players[id];for(const x of [...p.bowls,p.coins,p.workers,p.priests,p.vp])assert.ok(Number.isInteger(x)&&x>=0,id+' '+cmd.type+' '+x);}
  }
  assert.deepEqual(g.decode(g.encode(s)),s);assert.equal(s.round,6);console.log(JSON.stringify({map,mode,seed,actions:s.actions.length,trades,shipyards:ports,winners:s.finalScore.winners}));
}
