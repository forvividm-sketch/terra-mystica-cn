const test=require('node:test'),a=require('node:assert/strict');
const game=require('../slices/frontier-v2/model.js');
for(const [mode,map,ids,seed] of [
  ['merchants','lakes',['dwarves','witches','lakes','fakirs','darklings'],5183],
  ['fire-ice-merchants','fjords',['riverwalkers','yetis','acolytes','auren','halflings'],8126]
])test(mode+' five-seat six-round mixed-difficulty replay on '+map,{timeout:180000},()=>{
  let s=game.initial(ids,mode,seed,'v3',{map,final:'trade-markers',variableOrder:mode==='fire-ice-merchants',preferNew:true});
  let sawFleet=false,sawTrade=false,reloaded=false;
  for(let i=0;i<1100&&s.phase!=='done';i++){
    const id=game.actor(s),cmd=game.computer(s,ids.indexOf(id)%2?'standard':'easy');
    a.ok(cmd,'empty AI action: '+s.phase+' '+id);
    if(cmd.type==='sea-launch')sawFleet=true;
    if(cmd.type==='sea-trade'){sawTrade=true;if(!reloaded){a.deepEqual(game.decode(game.encode(s)),s);reloaded=true;}}
    s=game.dispatch(s,cmd,id);
  }
  a.equal(s.phase,'done','unfinished in '+s.phase);a.equal(s.round,6);a.ok(sawFleet);a.ok(sawTrade);
  a.equal(s.finalScore.fireIce.tile,'trade-markers');a.deepEqual(game.decode(game.encode(s)),s);
  for(const id of ids){a.ok(Number.isFinite(s.finalScore.seats[id].total));a.ok(s.fleet.markers[id].length<=15);a.ok(s.fleet.ships[id].length<=3);}
});
