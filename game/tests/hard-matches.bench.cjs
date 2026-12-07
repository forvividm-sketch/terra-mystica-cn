'use strict';
const a=require('node:assert/strict'),g=require('../slices/frontier-v2/model.js');
const cases=[
 ['fire-ice','revised',['ice-maidens','acolytes']],
 ['fire-ice','fire-ice',['yetis','riverwalkers']],
 ['fire-ice','original',['dragonlords','shapeshifters']],
 ['merchants','fjords',['fakirs','lakes']],
 ['merchants','lakes',['engineers','witches']],
 ['fire-ice-merchants','revised',['ice-maidens','riverwalkers']],
 ['fire-ice-merchants','fjords',['yetis','acolytes']],
 ['fire-ice-merchants','lakes',['shapeshifters','dragonlords']]
];
const byMode={},times=[];let margin=0,W=0,L=0,T=0,count=0;
for(const seed of [901152,703269,428504])for(const [mode,map,ids] of cases){
  let pair=0,played=0;
  for(const hardId of ids){
    let s=g.initial(ids,mode,seed,'v3',{map,final:'random',variableOrder:mode.startsWith('fire-ice')});
    while(s.phase!=='done'){
      a.ok(s.actions.length<850,'unbounded turn');const id=g.actor(s),t=performance.now();
      const cmd=g.computer(s,id===hardId?'hard':'standard');if(id===hardId)times.push(performance.now()-t);
      s=g.dispatch(s,cmd,id);
    }
    a.deepEqual(g.decode(g.encode(s)),s);
    const [p,q]=[hardId,ids.find(id=>id!==hardId)].map(id=>s.finalScore.seats[id].total);
    a.ok(Number.isFinite(p-q));pair+=p-q;count++;played+=s.actions.length;
    if(p===q)T++;else if(p>q)W++;else L++;
    const r=byMode[mode]||={games:0,wins:0,ties:0,diff:0};r.games++;r.wins+=Number(p>q);r.ties+=Number(p===q);r.diff+=p-q;
  }
  margin+=pair;console.log(JSON.stringify({seed,mode,map,ids,pairedMargin:pair,actions:played}));
}
times.sort((a,b)=>a-b);
console.log(JSON.stringify({count,W,T,L,meanMargin:margin/count,byMode,hardDecisions:times.length,p95ms:Math.round(times[Math.floor(times.length*.95)]),maxms:Math.round(times.at(-1))}));
