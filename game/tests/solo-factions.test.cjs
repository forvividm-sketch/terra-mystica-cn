'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const solo=require('../slices/frontier-v2/solo-automa.js');
const tracks=(a=1)=>({fire:a,water:a,earth:a,air:a});
const player=()=>({cult:tracks(),vp:20,bowls:[4,4,4],favors:[]});
const hex=(id,q,r,terrain,owner=null,building=owner?'dwelling':null)=>({id,q,r,terrain,owner,building});
const config=(faction,more={})=>({faction,terrain:'lakes',humanTerrain:'forest',bot:'lakes',map:'original',merchants:false,...more});
function setup(faction,more={}){
  const a=solo.start(31,'automa',config(faction,more));
  return {board:[hex('home',0,0,'lakes','lakes'),hex('far',5,0,'lakes','lakes'),hex('a',1,0,'lakes'),
    hex('b',0,1,'forest'),hex('h',0,2,'forest','witches')],order:['witches','lakes'],round:1,usedPower:{},
    players:{lakes:player(),witches:player()},cultOrders:Object.fromEntries(Object.keys(tracks()).map(el=>[el,[null,null,null,null]])),
    bridges:[],solo:{...a,marked:['home']}};
}
function run(s,card=5,sup=1,help={}){
  s={...s,solo:{...s.solo,deck:[sup,card,3,1,12],cursor:0}};
  return solo.turn(s,help);
}
test('all ten printed factions have setup tracks and deterministic, independent asymmetric state',()=>{
  assert.equal(Object.keys(solo.factions).length,10);
  const expected={simpletons:'1111',kuddlers:'1100',druids:'2000',racelings:'1100',wanderers:'1010',mimics:'0110',powermongers:'0000',symbionts:'1010',blight:'0110',gognomes:'1001'};
  for(const [id,steps] of Object.entries(expected)){
    assert.equal(Object.values(solo.factions[id].cult).join(''),steps);
    const st=setup(id).solo;assert.equal(st.name,solo.factions[id].name);assert.deepEqual(st,setup(id).solo);
  }
  assert.equal(new Set(setup('gognomes').solo.goals).size,3);
  assert.throws(()=>solo.start(3,'automa',config('blight',{human:'giants'})));
});
test('opening letters draw from all fourteen maritime decisions without adding the trade card to round one',()=>{
  const draws=merchants=>Array.from({length:200},(_,seed)=>solo.start(seed,'automa',config('simpletons',{merchants})));
  const sea=draws(true),base=draws(false);
  assert.equal(new Set(base.map(s=>s.setupCard)).size,13);
  assert.equal(new Set(sea.map(s=>s.setupCard)).size,14);
  assert.ok(sea.every(s=>!s.deck.includes(14)&&!s.reserve.includes(14)));
  const special=sea.find(s=>s.setupCard===14);
  assert.deepEqual(special.marked,base.find(s=>s.setupCard===3).marked);
});
test('faction cards apply to cards 5 and 7 only; ordinary card 13 keeps its own printed VP',()=>{
  for(const [id,vp] of Object.entries({simpletons:2,kuddlers:2,druids:0,racelings:0,wanderers:1,mimics:2,powermongers:2,symbionts:0,blight:1,gognomes:0})){
    const s=setup(id);
    for(const card of [5,7]){
      const events=run(s,card).events;assert.equal(events[0].type,'build');assert.equal(events.filter(x=>x.type==='vp').reduce((n,e)=>n+e.vp,0),vp);
    }
    assert.equal(run(s,13).events.at(-1).vp,2);
  }
  const e=run(setup('druids')).events[1];assert.equal(e.steps,2);assert.equal(e.slot,'return');
});
test('Kuddlers and Mimics use human ATP in opposite order to distance; Powermongers seek a charge',()=>{
  const s=setup('mimics');s.board=[hex('home',0,0,'lakes','lakes'),hex('far',4,0,'lakes','lakes'),hex('near',1,0,'swamp'),hex('green',0,1,'forest'),hex('h',2,0,'forest','witches')];
  assert.equal(run(s).events[0].cell,'green');
  for(const id of ['kuddlers','powermongers']){s.solo={...s.solo,faction:id};assert.equal(run(s).events[0].cell,'near');}
  s.players.witches.bowls=[0,0,12];s.solo={...s.solo,faction:'powermongers'};assert.equal(run(s).events[0].cell,'near');
});
test('Wanderers ignore range on their faction card only; Racelings double only a first pass',()=>{
  const s=setup('wanderers');s.board=s.board.filter(h=>!['a','b'].includes(h.id));s.board.push(hex('remote',7,7,'lakes'));
  assert.equal(run(s).events[0].cell,'remote');assert.equal(run(s,4).events[0].type,'upgrade');assert.equal(solo.endPoints(s),2);
  const r=setup('racelings');assert.equal(solo.passPoints(r,6),12);r.firstPass='witches';assert.equal(solo.passPoints(r,6),6);assert.equal(solo.passPoints(s,6),6);
});
test('Symbiont cubes block empty land; Blight changes up to two distinct remaining fallow spaces',()=>{
  const s=setup('symbionts');const e=run(s);assert.equal(e.events[1].type,'cube');assert.deepEqual(e.solo.cubes,[e.events[1].cell]);
  s.solo={...s.solo,cubes:['a']};assert.notEqual(run(s).events[0].cell,'a');
  const b=setup('blight');for(let i=0;i<3;i++)b.board.push(hex('wild'+i,1+i,3,b.solo.fallow));
  const t=run(b).events.filter(e=>e.type==='terrain');assert.equal(t.length,2);assert.notEqual(t[0].cell,t[1].cell);assert.ok(t.every(e=>e.terrain===b.solo.blighted));
});
test('Gognomes follow six exact conditions only on selected goals, sequential VP without repeat',()=>{
  let s=setup('gognomes');s.solo={...s.solo,goals:[1,3,4]};
  const obs=(o)=>{const r=solo.observe(s,o);s={...s,solo:r.solo};return r.vp;};
  assert.equal(obs({offer:3}),5);assert.equal(obs({offer:3}),0);assert.equal(obs({passFirst:true,bonusCoins:4}),0);
  assert.equal(obs({passFirst:true,bonusCoins:3}),10);assert.equal(obs({passFirst:true}),15);
  assert.deepEqual(s.solo.achieved,[1,4,3]);
  const b=setup('gognomes');b.solo={...b.solo,goals:[2,5,6],lastPasses:2};b.players.lakes={...player(),cult:{fire:3,water:2,earth:2,air:1},vp:29};
  const mid=solo.observe(b,{endRound:true,passFirst:false});assert.deepEqual(mid.solo.achieved,[2,6,5]);assert.equal(mid.vp,30);
});
test('Powermongers gain a priestless catch-up step only when human actually gains at least two power',()=>{
  const s=setup('powermongers');s.solo.support=1;s.players.lakes.cult={fire:0,water:0,earth:2,air:3};
  assert.equal(solo.observe(s,{powerGained:1}).cult,null);
  assert.deepEqual(solo.observe(s,{powerGained:2}).cult,{type:'cult',element:'water',slot:'return',steps:1});
});
test('Cultists draw from the real reserve and spent pile, fixed VP only; round growth uses next reserve card',()=>{
  const s=setup('druids');let st={...s.solo,reserve:[5,4,13,2],reserveDiscard:[]};
  for(const [id,vp] of [[5,0],[4,1],[13,2],[2,0]]){
    const a=solo.cultistDraw(st,1);assert.equal(a.card,id);assert.equal(a.vp,vp);st=a.solo;
  }
  const again=solo.cultistDraw(st,1);assert.ok([5,4,13,2].includes(again.card));
  const last={...s,solo:{...st,deck:[1,3,6],cursor:3}};const r=solo.turn(last);
  assert.ok(r.pass);assert.equal(r.solo.deck.length,4);
});
test('MotS card 2 alone adds the merchant block; normal power cards 6 and 12 block only base actions',()=>{
  const s=setup('druids',{merchants:true});s.fleet={markers:{lakes:[]}};s.usedPower={priest:'witches','sea-obtain':'witches'};
  s.round=5;const e=run(s,2).events;assert.equal(e[0].type,'block');assert.equal(e[1].type,'block-sea');assert.equal(e[1].id,'sea-favor');
  assert.equal(e.some(x=>x.type==='vp'),false);
  for(const card of [6,12]){
    const events=run(s,card).events.map(x=>x.type);
    assert.equal(events.filter(t=>t==='block').length,1);
    assert.ok(!events.includes('block-sea'));
  }
  assert.ok(!run(setup('druids'),2).events.some(x=>x.type==='block-sea'));
  const p=solo.turn({...s,round:2,solo:{...s.solo,deck:[1,2,3,4,5],cursor:5}});assert.ok(p.solo.deck.includes(14));assert.equal(p.solo.deck.length,7);
});
test('MotS limits Automa to two posts; only a riverside post may become the preferred shipyard',()=>{
  const s=setup('simpletons',{merchants:true});
  s.board=[hex('home',0,0,'lakes','lakes'),hex('coast',1,0,'lakes','lakes','trading-post'),hex('stream',1,1,'river'),
    hex('inland',4,0,'lakes','lakes','trading-post'),hex('other',0,1,'forest','witches')];
  const near=run(s,1,1).events[0];
  assert.deepEqual([near.cell,near.building],['inland','stronghold']);
  s.board.find(h=>h.id==='inland').building='stronghold';s.board=s.board.filter(h=>h.id!=='home');
  assert.deepEqual([run(s,1).events[0].cell,run(s,1).events[0].building],['coast','shipyard']);
});
test('fire-ice distance objectives prefer distant friendly structures; settlements keep closest human tiebreak',()=>{
  const s=setup('simpletons');
  s.board=[hex('home',0,0,'lakes','lakes'),hex('a',1,0,'lakes'),hex('stream',0,1,'river'),hex('b',0,2,'lakes'),
    hex('other',2,0,'forest','witches')];
  s.round=3;s.fireIce={final:'settlements'};assert.equal(run(s).events[0].cell,'a');
  for(const id of ['distance','stronghold-sanctuary']){s.fireIce.final=id;assert.equal(run(s).events[0].cell,'b');}
});
test('official third-seat variant uses both humans for caught-up tracks, occupied summits and power totals',()=>{
  const s=setup('simpletons');s.order=['witches','engineers','lakes'];s.players.engineers=player();
  s.players.lakes.cult={fire:1,water:2,earth:2,air:1};
  s.players.witches.cult={fire:1,water:1,earth:5,air:6};
  s.players.engineers.cult={fire:10,water:2,earth:1,air:2};
  const e=run(s,3,2).events[0];assert.equal(e.element,'water');
  s.board=[hex('origin',0,0,'lakes','lakes'),hex('two',1,-1,'forest','witches','trading-post'),
    hex('far',4,0,'lakes','lakes'),hex('strong',4,1,'mountains','engineers','stronghold')];
  assert.equal(run(s,1).events[0].cell,'origin');
});
