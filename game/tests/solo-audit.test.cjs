'use strict';
const {test}=require('node:test'),a=require('node:assert/strict');
const g=require('../slices/frontier-v2/model.js'),rules=require('../slices/frontier-v2/solo-automa.js');

function position(final='none'){
  const s=g.initialSoloTable({mode:'fire-ice',human:'witches',secondHuman:'engineers',terrain:'lakes',map:'original',opponent:'simpletons',seed:3120,level:'automa',final});
  s.setup=null;s.phase='action';s.active=s.solo.bot;
  return s;
}
const row=(q,terrain,owner=null,building=null)=>({id:'A'+(q+1),q,r:0,terrain,owner,building});

function merchantsAtHome(human='dwarves',secondHuman){
  let s=g.initialSoloTable({mode:'merchants',human,terrain:'lakes',seed:3120,level:'automa',...(secondHuman?{secondHuman}:{})});
  while(s.setup||s.phase!=='action')s=g.dispatch(s,g.options(s)[0].cmd,g.actor(s));
  s.active=s.solo.bot;s.solo={...s.solo,deck:[1,4,5,2,3],cursor:0};
  return s;
}

test('Automa builds on a waiting Dwarf merchant; a single trade precedes the rest of the decision card',()=>{
  let s=merchantsAtHome(),id=s.solo.bot;
  const build=rules.turn(s,{scoringCult:'fire'}).events.find(e=>e.type==='build');
  a.equal(build.cell,'H8');
  s.fleet.ships.dwarves=[build.cell,build.cell,null];
  const vp=s.players[id].vp,w=s.players.dwarves.workers;
  s=g.dispatch(s,{type:'solo-turn'},id);
  a.equal(s.board.find(h=>h.id==='H8').owner,id);a.equal(s.phase,'sea-trade');a.equal(g.actor(s),'dwarves');
  a.equal(s.players[id].vp,vp);a.equal(s.fleet.docks[id],null);
  s=g.dispatch(s,g.options(s)[0].cmd,'dwarves');
  a.equal(s.players.dwarves.workers,w+1);a.deepEqual(s.fleet.markers.dwarves,['H8']);
  a.deepEqual(s.fleet.ships.dwarves,[null,'H8',null]);a.deepEqual(s.players[id].bowls,[0,0,0]);
  a.equal(s.players[id].vp,vp+1);a.equal(s.phase,'action');a.equal(s.active,'dwarves');
});
test('Automa dwelling resolves leech, both merchant owners, then card points in order',()=>{
  let s=merchantsAtHome('dwarves','fakirs'),id=s.solo.bot;s.solo.marked=['A1'];
  s.board=[row(0,'lakes',id,'dwelling'),row(1,'lakes'),row(2,'mountains','dwarves','temple')];
  for(const human of ['dwarves','fakirs'])s.fleet.ships[human]=['A2',null,null];
  const v=s.players[id].vp;
  s=g.dispatch(s,{type:'solo-turn'},id);a.equal(s.phase,'offer');a.equal(s.offer.to,'dwarves');
  s=g.dispatch(s,{type:'leech',accept:false},'dwarves');
  for(const human of ['dwarves','fakirs']){
    a.equal(g.actor(s),human);a.equal(s.phase,'sea-trade');a.equal(s.players[id].vp,v);
    const cmd=g.options(s)[0].cmd;a.throws(()=>g.dispatch(s,cmd,id));s=g.dispatch(s,cmd,human);
    a.deepEqual(s.fleet.markers[human],['A2']);
  }
  a.equal(s.phase,'action');a.equal(s.active,'dwarves');a.equal(s.players[id].vp,v+1);
});

test('third-seat upgrade: both real neighbours decide separately before the rest of the card resolves',()=>{
  let s=position(),bot=s.solo.bot;
  s.board=[row(0,'forest','witches','temple'),row(1,'lakes',bot,'dwelling'),row(2,'mountains','engineers','dwelling')];
  s.solo={...s.solo,deck:[1,10,4,5,2,3],cursor:0};
  const vp=s.players[bot].vp,p0=structuredClone(s.players);
  s=g.dispatch(s,{type:'solo-turn'},bot);
  a.equal(s.board[1].building,'trading-post');a.equal(g.actor(s),'witches');a.equal(s.offer.amount,2);
  a.equal(s.players[bot].vp,vp);
  a.throws(()=>g.dispatch(s,{type:'leech',accept:true},'engineers'));
  s=g.dispatch(s,{type:'leech',accept:true},'witches');
  a.equal(s.players.witches.vp,p0.witches.vp-1);
  a.equal(g.actor(s),'engineers');a.equal(s.offer.amount,1);
  s=g.dispatch(s,{type:'leech',accept:false},'engineers');
  a.equal(s.players[bot].vp,vp+1);a.deepEqual(s.players.engineers,p0.engineers);
  a.equal(s.active,'witches');a.equal(s.phase,'action');
});
for(const [tile,value] of [['distance',4],['settlements',3],['stronghold-sanctuary',2],['outposts',1]]){
  test('final scoring on three shores, including Automa-specific '+tile,()=>{
    let s=position(tile);const bot=s.solo.bot;
    s.board=[row(0,'lakes',bot,'dwelling'),row(1,'river'),row(2,'lakes',bot,'trading-post'),row(3,'river'),row(4,'lakes',bot,'dwelling')];
    s.round=6;s.solo.cursor=s.solo.deck.length;s.firstPass='engineers';s.passOrder=['engineers','witches'];
    s.players[bot].shipping=rules.shipping(s.solo,6);
    for(const id of ['witches','engineers'])s.players[id].passed=true;
    s=g.dispatch(s,{type:'solo-turn'},bot);
    a.equal(s.phase,'done');a.equal(s.finalScore.seats[bot].size,3);
    a.equal(s.finalScore.seats[bot].resources,0);
    a.equal(s.finalScore.fireIce.values[bot],value);a.equal(s.finalScore.seats[bot].fireIce,18);
    a.deepEqual(s.finalScore.winners,[bot]);
  });
}
