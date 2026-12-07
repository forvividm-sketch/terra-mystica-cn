(function(root,factory){
  if(typeof module==='object' && module.exports)module.exports=factory();
  else root.FrontierFactionPowers=factory();
})(globalThis,function(){
  'use strict';
  function cultMoves(s,id,steps,cap){
    const options=[],cult=s.players[id].cult;
    for(const element of ['fire','water','earth','air']){
      const to=Math.min(cult[element]+steps,cap(s,id,element));
      if(to>cult[element])options.push({element,to});
    }
    return options;
  }
  // Count only neighbors who were actually able to charge. B01 p.20; 2014 Cultists board.
  function leechReward(offeredCount,acceptedAny){
    return offeredCount>0?(acceptedAny?'cult':'power'):null;
  }
  return Object.freeze({cultMoves,leechReward});
});
