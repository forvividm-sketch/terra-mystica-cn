'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const solo=require('../slices/frontier-v2/solo-automa.js'),map=require('../slices/frontier-v2/classic-map.js');
const cult=()=>({fire:1,water:1,earth:1,air:1});
const player=()=>({cult:cult(),favors:[],vp:20,bowls:[4,4,4]});
const cell=(id,q,r,owner=null,building=owner?'dwelling':null,terrain=owner==='lakes'?'lakes':'forest')=>({id,q,r,owner,building,terrain});
const state=(cells)=>({board:cells,bridges:[],order:['witches','lakes'],players:{witches:player(),lakes:player()},
  cultOrders:Object.fromEntries(Object.keys(cult()).map(t=>[t,[null,null,null,null]])),round:1,usedPower:{},solo:solo.start(51,'automa')});
function pair(s,action,support,opts={}){
  const n=structuredClone(s);
  n.solo.deck=[support,action,13,12,10];
  n.solo.reserve=n.solo.reserve.filter(i=>!n.solo.deck.includes(i));n.solo.cursor=0;
  return solo.turn(n,opts);
}
test('five printed difficulty bands and independently reproducible deck growth and bottom-card pass',()=>{
  for(const [index,level] of solo.levels.entries()){
    let a=solo.start(76541,level),b=solo.start(76541,level);
    assert.deepEqual(a,b);assert.equal(a.deck.length,[4,5,6,6,7][index]);
    assert.equal(new Set([...a.deck,...a.reserve]).size,13);
    if(index===0)assert.equal(a.reserve[0],3);
    const s=state([cell('a',0,0,'lakes'),cell('b',1,0,'witches')]);
    for(let round=1;round<=6;round++){
      const before=a.deck.length;let steps=0,decision;
      do {
        const original=structuredClone(a);decision=solo.turn({...s,round,solo:a});assert.deepEqual(a,original);
        assert.deepEqual(decision,solo.turn({...s,round,solo:b}));b=decision.solo;a=decision.solo;steps++;
        assert.ok(steps<=before);
      }while(!decision.pass);
      assert.ok(steps>=before-2);assert.equal(a.deck.length,before+Number(round<6));assert.ok(decision.bonusIndex>=0&&decision.bonusIndex<=2);
    }
  }
  const a=solo.start(1,'automachtig');assert.deepEqual([1,2,3,4,5,6].map(r=>solo.shipping(a,r)),[0,0,1,1,2,2]);
  assert.throws(()=>solo.start(-1,'automa'));assert.throws(()=>solo.start(2,'anything'));
});
test('blue setup letters on the original map are home terrain, with exactly one marked settlement',()=>{
  const seen=new Set(),s={board:map.board()};
  for(let seed=0;seed<300;seed++){
    const a=solo.start(seed,'automa'),p=solo.placements(s,a);seen.add(p.map(x=>x.cell).join(','));
    assert.deepEqual(p.map(x=>x.marked),[true,false]);assert.notEqual(p[0].cell,p[1].cell);assert.ok(p.every(x=>s.board.find(h=>h.id===x.cell).terrain==='lakes'));
    assert.deepEqual(a.marked,[p[0].cell]);
  }
  assert.deepEqual([...seen].sort(),['D7,D2','D7,G12','H7,E4','H7,G12'].sort());
});
test('Simpletons faction action builds for free then scores 2 VP; priority row and cluster mark are observed',()=>{
  const s=state([cell('origin',0,0,'lakes'),cell('opposite',4,0,'lakes'),cell('dark',0,1,null,null,'swamp'),cell('green',1,0),cell('other',2,0,'witches')]);s.solo.marked=['origin'];
  const a=pair(s,5,1),b=pair(s,5,2);
  assert.deepEqual(a.events,[{type:'build',cell:'dark',building:'dwelling',marked:true},{type:'vp',vp:2}]);assert.equal(b.events[0].cell,'green');
  assert.deepEqual(a.solo.marked,['origin','dark']);assert.deepEqual(s.solo.marked,['origin']);
});
test('full six-dwelling supply forces an upgrade; cheap leech then directional order breaks candidate ties',()=>{
  const s=state([cell('a',0,0,'lakes'),cell('b',3,0,'lakes'),cell('c',7,0,'lakes'),cell('d',8,0,'lakes'),cell('e',9,0,'lakes'),cell('f',10,0,'lakes'),
    cell('w',0,1,'witches','stronghold'),cell('x',3,1,'witches')]);s.solo.marked=['a'];
  assert.deepEqual(pair(s,5,1).events[0],{type:'upgrade',cell:'b',building:'trading-post',marked:false});
});
test('cult and favor use printed order, occupied summits and actual vacancies; no keys or resources required',()=>{
  const s=state([cell('x',0,0,'lakes')]);s.players.witches.cult.fire=10;
  s.players.lakes.cult.water=0;s.cultOrders.water=['witches',null,null,null];
  let n=pair(s,3,1,{scoringCult:'fire'});
  assert.deepEqual(n.events,[{type:'cult',element:'water',steps:2,slot:1}]);
  s.round=5;s.players.lakes.cult.water=9;
  n=pair(s,1,1,{scoringCult:'water',favorIds:['favor-water-3']});
  assert.ok(n.events.some(e=>e.type==='favor'&&e.id==='favor-water-3'));
  s.round=4;assert.ok(!pair(s,1,1,{scoringCult:'water'}).events.some(e=>e.type==='favor'));
});
test('blocking selects the printed public action without receiving its resources',()=>{
  const s=state([]);s.usedPower={bridge:'witches',workers:'witches',coins:'witches'};
  const n=pair(s,2,8);assert.deepEqual(n.events,[{type:'block',id:'priest'}]);assert.deepEqual(s.players.lakes,player());
});
test('reaching reduces distance first, before terrain priority; equal marked and unmarked distances leave the new house unmarked',()=>{
  const s=state([cell('marked',0,0,'lakes'),cell('west',-1,0,null,null,'lakes'),cell('east',1,0),cell('river',2,0,null,null,'river'),cell('unmarked',3,0,'lakes')]);
  s.solo.marked=['marked'];
  assert.equal(pair(s,5,1).events[0].cell,'west');
  assert.equal(pair(s,5,5).events[0].cell,'east');
  const tie=state([cell('marked',0,0,'lakes'),cell('equal',1,0),cell('unmarked',2,0,'lakes')]);
  tie.solo.marked=['marked'];assert.equal(pair(tie,5,1).events[0].marked,false);
});
test('shipping access from marked sources and actual bridge adjacency remain distinct',()=>{
  const s=state([cell('group',0,0,'lakes'),cell('r',1,0,null,null,'river'),cell('bank',2,0,null,null,'lakes'),cell('remote',3,0,'lakes')]);
  s.solo.marked=['group'];
  assert.equal(pair(s,4,1).events[0].type,'upgrade');
  s.round=3;assert.equal(pair(s,4,1).events[0].cell,'bank');
  s.round=1;s.bridges=[{a:'group',b:'bank'}];assert.equal(pair(s,4,1).events[0].cell,'bank');
});
test('later actions can score if a board action fails; no favor or priest on a fully occupied summit',()=>{
  const s=state([]);s.round=5;for(const el of Object.keys(cult()))s.players.witches.cult[el]=10;
  assert.deepEqual(pair(s,1,8).events,[{type:'vp',vp:1}]);
  s.players.witches.cult.air=4;s.players.lakes.cult.air=9;
  for(const row of Object.values(s.cultOrders))row.fill('lakes');
  assert.deepEqual(pair(s,3,8).events,[{type:'cult',element:'air',steps:1,slot:'return'}]);
});
test('an early pass uses the previous action as support and returns skipped cards to next round',()=>{
  const s=state([]);s.solo.deck=[3,2,12,7,5];s.solo.cursor=2;s.solo.reserve=[6,1,4,8,9,10,11,13];
  const a=solo.turn(s);
  assert.equal(a.action,12);assert.equal(a.pass,false);assert.equal(a.support,2);
  const b=solo.turn({...s,solo:a.solo});assert.equal(b.action,7);assert.equal(b.pass,true);assert.equal(b.support,12);
  assert.deepEqual(b.solo.deck.slice().sort((x,y)=>x-y),[2,3,5,6,7,12]);assert.equal(b.bonusIndex,2);
});
