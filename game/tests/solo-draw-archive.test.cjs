'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),{createHash}=require('node:crypto');
const game=require('../slices/frontier-v2/model.js');
const digest=s=>createHash('sha256').update(JSON.stringify(s)).digest('hex');
const settings={mode:'base',map:'original',final:'none',human:'engineers',opponent:'simpletons',level:'automa',seed:0,
  terrain:'lakes',humanTerrain:'mountains',draw:'verified'};
const homes=[{type:'setup-dwelling',id:'E7'},{type:'setup-dwelling',id:'H12'}];

// Captured from the v23 game directory before changing its round-face catalog.
const fixtures=[
  {settings,actions:[{type:'setup-bonus',id:'bonus-monument'},...homes,{type:'upgrade',id:'H12'},{type:'solo-turn'},{type:'upgrade',id:'E7'},{type:'solo-turn'}],
    hash:'f73c5cde579a4b63a36159a04886c6a3333c7a912a7b3b1bb473f8e91af7338d',
    next:'8a7722159c3ee0d6a4c7e852c994b3d2fed4c5f8fc74fd28d88916f894cfb8c6'},
  {settings:{...settings,mode:'merchants',draw:'all',faces:{6:{vp:7,cult:'fire'}}},
    actions:[{type:'setup-bonus',id:'ms-b-trade'},...homes,{type:'sea-dock',id:'E7'},{type:'sea-obtain',source:'bonus'},{type:'sea-launch',cell:'F7'},{type:'solo-turn'}],
    hash:'d5a48611322b176c22e9c3139ff163285c71e1ff0b1b5f2ad5eae867c22654e6',
    next:'80016e35cdc32693e968e854ef9c8a878a42ebd5c76e4da7c9f8e5769cf2972c'}
];
for(const fixture of fixtures)test('v23 '+fixture.settings.draw+' draw: load, continue, undo and re-encode without rerolling',()=>{
  const {settings,actions,hash,next}=fixture,save=JSON.stringify({version:23,scenario:'solo-box',settings,actions});
  const s=game.decode(save);
  assert.equal(digest(s),hash);assert.equal(game.encode(s),save);
  const continued=game.dispatch(s,game.computer(s,'standard'),game.actor(s));
  assert.equal(digest(continued),next);assert.deepEqual(game.decode(game.encode(continued)),continued);
  const undid=continued.actions.slice(0,-1).reduce((r,c)=>game.dispatch(r,c),game.replayStart(continued));
  assert.deepEqual(undid,s);
});
test('new v24 games use today\'s printed pool without rewriting the historic v23 redraw or input',()=>{
  const old=game.decode(JSON.stringify({version:23,scenario:'solo-box',settings,actions:[]}));
  const fresh=game.initialSoloTable(settings);
  assert.equal(JSON.parse(game.encode(fresh)).version,24);
  const printed=game.soloRoundPlan({...settings,draw:'all'}).rounds;
  assert.ok(printed.every(r=>r.vp!==null));
  assert.deepEqual(fresh.roundTiles,printed.map(r=>r.id));
  assert.notDeepEqual(old.roundTiles,fresh.roundTiles);
  const sea=fixtures[1].settings;
  const {faces,...now}=sea;
  const printedSea=game.soloRoundPlan(now).rounds;
  assert.throws(()=>game.initialSoloTable(sea));
  const newSea=game.initialSoloTable(now);
  assert.deepEqual(newSea.solo.roundFaces[5],{vp:printedSea[5].vp,cult:printedSea[5].cult});
  assert.deepEqual(game.decode(game.encode(newSea)),newSea);
  assert.deepEqual(game.replayStart(newSea),newSea);
});
