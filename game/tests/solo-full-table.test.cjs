'use strict';
const test=require('node:test'),a=require('node:assert/strict'),g=require('../slices/frontier-v2/model.js');
const make=(extra={})=>{
  const opts={seed:2027,level:'automa',mode:'base',human:'witches',opponent:'simpletons',terrain:'lakes',map:'original',final:'none',...extra};
  a.ok(g.soloRoundPlan(opts).complete);
  return g.initialSoloTable(opts);
};
function play(s,limit=1300){
  for(let i=0;s.phase!=='done';i++){
    a.ok(i<limit,'stuck '+s.phase+' '+s.active);
    const before=JSON.stringify(s),who=g.actor(s),cmd=g.computer(s,'standard');
    a.ok(cmd,s.phase);s=g.dispatch(s,cmd,who);
    a.notEqual(JSON.stringify(s),before);
  }
  return s;
}
test('full solo catalog separates physical factions from player colours and excludes forbidden combinations',()=>{
  a.equal(g.soloMenu({mode:'base'}).opponents.length,10);
  a.equal(g.soloMenu({mode:'fire-ice-merchants'}).humans.length,20);
  a.ok(!g.soloMenu({mode:'base',human:'giants'}).opponents.includes('blight'));
  a.equal(g.soloMenu({human:'giants'}).pairingRule,'giants');
  a.equal(g.soloMenu({human:'witches',secondHuman:'engineers'}).pairingRule,'third-seat');
  a.equal(g.soloMenu({mode:'fire-ice',human:'acolytes'}).pairingRule,'unverified-spades');
  a.equal(g.soloMenu({human:'witches'}).pairingRule,null);
  a.throws(()=>make({human:'giants',opponent:'blight'}));
  a.throws(()=>make({terrain:'forest'}));a.throws(()=>make({mode:'fire-ice-merchants',final:'trade-markers'}));
  a.ok(!g.scenarios.includes('solo-box'));
});
test('public-action reasons name the printed Automa faction rather than the pieces used',()=>{
  const s=make({opponent:'kuddlers'});s.phase='action';s.active='witches';
  s.usedPower={coins:s.solo.bot,spade:s.solo.bot};
  for(const row of [g.economy(s).find(x=>x.cmd.id==='coins'),g.spatial(s).find(x=>x.id==='spade')]){
    a.equal(row.legal,false);a.match(row.detail,/亲邻族占用/);
  }
});
test('solo tables have seeded rounds, a versioned action history and unaltered v22 entry',()=>{
  const s=make(),other=make({seed:2});
  a.notDeepEqual(s.roundTiles,other.roundTiles);a.equal(new Set(s.roundTiles).size,6);
  a.equal(JSON.parse(g.encode(s)).version,24);a.deepEqual(g.decode(g.encode(s)),s);
  a.equal(JSON.parse(g.encode(g.initialSolo('witches',2,'automa'))).version,22);
  a.throws(()=>g.decode(JSON.stringify({...JSON.parse(g.encode(s)),bogus:1})));
});
test('one player completes all four rulesets using only legal decisions, saves and replays',()=>{
  for(const args of [{},{mode:'merchants'},{mode:'fire-ice',human:'riverwalkers',humanTerrain:'forest',final:'outposts'},
    {mode:'fire-ice-merchants',human:'ice-maidens',humanTerrain:'mountains',final:'stronghold-sanctuary'}]){
    const start=make(args),s=play(start);a.equal(s.round,6);a.ok(s.finalScore);
    a.deepEqual(g.replayStart(s),start);a.deepEqual(g.decode(g.encode(s)),s);
    a.equal(s.finalScore.seats[s.solo.bot].resources,0);
    if(s.fleet){a.ok(!s.fleet.docks[s.solo.bot]);a.ok(!s.fleet.ships[s.solo.bot].some(Boolean));}
  }
});
test('two humans take both scrolls and their first dwellings before the Simpletons place; variant replays',()=>{
  let s=make({secondHuman:'engineers'});const bot=s.solo.bot;
  a.deepEqual(s.order,['witches','engineers',bot]);a.equal(s.starter,'witches');a.equal(s.bonus.pool.length,6);
  for(const who of ['engineers','witches','witches','engineers']){
    a.equal(s.active,who);a.equal(s.board.filter(h=>h.owner===bot).length,0);
    s=g.dispatch(s,g.options(s)[0].cmd,who);
  }
  a.equal(s.board.filter(h=>h.owner===bot).length,2);a.equal(s.active,'engineers');
  s=play(s);a.deepEqual(g.decode(g.encode(s)),s);a.equal(Object.keys(s.finalScore.seats).length,3);
  a.throws(()=>make({secondHuman:'engineers',opponent:'druids'}));a.throws(()=>make({secondHuman:'auren'}));
});
test('late Chaos dwelling, third Nomads dwelling, no duplicate map colour or trade-marker end bonus',()=>{
  for(const human of ['wasteland','desert']){
    let s=make({human}),bot=s.solo.bot;
    s=g.dispatch(s,g.options(s)[0].cmd);
    a.equal(s.board.filter(h=>h.owner===bot).length,human==='wasteland'?2:0);
    while(s.setup)s=g.dispatch(s,g.options(s)[0].cmd);
    a.equal(s.board.filter(h=>h.owner===human).length,human==='wasteland'?1:3);
  }
  a.throws(()=>make({mode:'fire-ice',human:'ice-maidens',secondHuman:'yetis'}));
  a.throws(()=>make({mode:'fire-ice',human:'riverwalkers',humanTerrain:'lakes',terrain:'lakes'}));
});
