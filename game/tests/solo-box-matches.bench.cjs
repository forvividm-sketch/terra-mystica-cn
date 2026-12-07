'use strict';
const assert=require('node:assert/strict'),g=require('../slices/frontier-v2/model.js');
const modes=['base','fire-ice','merchants','fire-ice-merchants'],records=[];
const everyPair=process.argv.includes('--all-pairs');
for(const mode of everyPair?['fire-ice-merchants']:modes){
  const top=g.soloMenu({mode});
  const pairs=everyPair?top.humans.flatMap(human=>g.soloMenu({mode,human}).opponents.map(opponent=>({human,opponent}))):null;
  if(pairs)assert.equal(pairs.length,20*10-1-6);
  for(let i=0;i<(pairs?.length||30);i++){
    const human=pairs?.[i].human||top.humans[i%top.humans.length],two=!pairs&&i>=24;
    const menu1=g.soloMenu({mode,human}),humanTerrain=menu1.humanTerrains[i%menu1.humanTerrains.length];
    const start={mode,human,humanTerrain},m=g.soloMenu(start);
    if(two){start.secondHuman=m.secondHumans[i%m.secondHumans.length];const x=g.soloMenu(start).secondTerrains;start.secondTerrain=x[i%x.length];}
    const menu=g.soloMenu(start),opts={...start,opponent:pairs?.[i].opponent||menu.opponents[i%menu.opponents.length],map:menu.maps[i%menu.maps.length],
      final:menu.finals[i%menu.finals.length],seed:(everyPair?20000:500)+i,level:g.soloLevels[i%5],terrain:menu.terrains[i%menu.terrains.length]};
    const missing=g.soloRoundPlan(opts).rounds.filter(r=>r.vp===null);
    assert.equal(missing.length,0,'A new table must never require physical scoring data.');
    let s=g.initialSoloTable(opts),n=0;
    while(s.phase!=='done'){
      assert.ok(n++<1200,JSON.stringify(opts)+' '+s.phase);const who=g.actor(s);
      const c=g.computer(s,(n+1)%5===0?'easy':'standard');
      try{s=g.dispatch(s,c,who);}catch(e){console.error(JSON.stringify({opts,who,phase:s.phase,c}));throw e;}
      if(n===16)assert.deepEqual(g.decode(g.encode(s)),s);
    }
    assert.equal(s.round,6);assert.deepEqual(s,g.decode(g.encode(s)));assert.deepEqual(g.replayStart(s),g.initialSoloTable(opts));
    assert.equal(s.finalScore.seats[s.solo.bot].resources,0);assert.ok(!s.towns.some(t=>t.owner===s.solo.bot));
    const row={mode,opponent:opts.opponent,human,humans:two?2:1,map:opts.map,actions:n,transcribed:missing.length,trades:s.fleet?.markers[s.solo.bot].length||0};
    records.push(row);console.log(JSON.stringify(row));
  }
}
console.log(JSON.stringify({matches:records.length,decisions:records.reduce((n,r)=>n+r.actions,0),trades:records.reduce((n,r)=>n+r.trades,0),
  automated:records.filter(r=>!r.transcribed).length,threeSeat:records.filter(r=>r.humans===2).length}));
