'use strict';
const test=require('node:test'),a=require('node:assert/strict');
const game=require('../slices/frontier-v2/model.js');
test('three advertised difficulties; hard completes the short table without mutating inputs and every decision replays',()=>{
  a.deepEqual(game.difficulties,['easy','standard','hard']);
  let s=game.initial();let hardTurns=0;
  for(let k=0;k<230&&s.phase!=='done';k++){
    const who=game.actor(s),d=who==='witches'?'hard':'easy',before=JSON.stringify(s),cmd=game.computer(s,d);
    if(d==='hard'){hardTurns++;a.deepEqual(game.computer(s,d),cmd);a.equal(JSON.stringify(s),before);}
    a.ok(cmd);s=game.dispatch(s,cmd,who);
  }
  a.ok(hardTurns>2);a.equal(s.phase,'done');a.equal(game.computer(s,'hard'),null);
  a.deepEqual(game.decode(game.encode(s)),s);
});
test('switching old practice tables to hard never adds unsupported commands to history',()=>{
  for(let version=2;version<=11;version++){
    let s=game.decode(JSON.stringify({version,scenario:'frontier-two-rounds',order:['witches','engineers'],actions:[]}));
    for(let i=0;i<160&&s.phase!=='done';i++)s=game.dispatch(s,game.computer(s,'hard'));
    a.equal(s.phase,'done','v'+version);
    a.deepEqual(game.decode(game.encode(s)),s,'v'+version);
  }
});
