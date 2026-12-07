const test=require('node:test'),assert=require('node:assert/strict');
const lib='../slices/frontier-v2/';
const help=require(lib+'cult-help'),game=require(lib+'model'),rounds=require(lib+'classic-rounds');
const id='witches',ctx=(s,add={})=>({cultPlayer:id,cultState:s,...add});
const at=(el,s,add)=>help.lookup('cult-track-'+el,ctx(s,add)).effect;
function table(){return game.initial([id,'engineers'],'classic-base-draw',9,'v3');}

test('printed power milestones equal the actual charge for each single-step advance',()=>{
  const {advanceCult}=require(lib+'favors');
  assert.equal(help.chargeAt(0),0);
  for(let step=1;step<=10;step++){
    let actual=0;
    const p={cult:{fire:step-1},bowls:[12,0,0]};
    advanceCult(p,'fire',1,(_,gain)=>{actual=gain;return p.bowls;},10);
    assert.equal(help.chargeAt(step),actual,'step '+step);
  }
});

test('four distinct public track names; no invented fixed elemental bonuses without a deal',()=>{
  assert.equal(help.ids.length,4);
  for(const key of help.ids){
    const row=help.lookup(key,null);assert.equal(help.keyForName(row.name),key);assert.ok(help.labels.includes(row.name));
    assert.ok(Object.isFrozen(row));assert.match(row.effect,/3、5、7、10/);assert.match(row.effect,/1、2、2、3/);
    assert.match(row.effect,/城钥/);assert.match(row.effect,/8、4、2/);assert.match(row.effect,/0 格/);assert.match(row.effect,/向下取整/);
    assert.doesNotMatch(row.effect,/本轮.*每满/);
  }
  assert.equal(help.lookup('cult-track-ice'),null);assert.equal(help.keyForName('宗教团'),null);
});
test('public deal, source, round six and practice do not promise another track or forfeited income',()=>{
  const s=table();s.roundTiles=['round-dwelling-fire','round-monument-air','round-temple','ms-r10','ms-r11','round-dwelling-water'];s.merchants=true;
  const snapshot=JSON.stringify(s);
  assert.match(at('fire',s),/本轮.*火教每满 4 格充 4 魔力/);
  assert.match(at('air',s),/本轮.*不按风教/);assert.match(at('air',s),/第 2 轮.*风教每满 2 格/);
  assert.equal(JSON.stringify(s),snapshot);
  s.round=3;assert.match(at('water',s),/常驻祭司.*2 钱币/);
  s.round=4;assert.match(at('water',s),/水教每满 4 格.*船/);
  s.round=5;assert.match(at('earth',s),/地教每满 5 格.*航运/);
  s.round=6;assert.match(at('water',s),/第六轮不发轮末奖/);assert.doesNotMatch(at('water',s),/祭司.*收入|每满/);
  const drill=game.initial();assert.match(at('earth',drill),/两轮练习/);assert.doesNotMatch(at('earth',drill),/8、4、2/);
});
test('next charge respects bowls, actual position and towns/key/occupied cap',()=>{
  const s=table(),p=s.players[id];p.cult.fire=4;p.bowls=[0,1,7];
  let text=at('fire',s);assert.match(text,/女巫.*第 4 格/);assert.match(text,/第 5 格.*2 魔力.*1 魔力/);
  p.cult.fire=9;p.keys=0;assert.match(at('fire',s),/无可用城钥/);
  p.keys=1;s.players.engineers.cult.fire=10;assert.match(at('fire',s),/工程师.*占据|工程师.*登顶/);
  s.players.engineers.cult.fire=4;p.cult.fire=10;assert.match(at('fire',s),/已登顶/);
  delete s.towns;p.cult.fire=9;assert.match(at('fire',s),/最高.*9 格/);
});
test('stationing differs from returning, including Acolytes and the sea fire favor',()=>{
  const s=game.initial(['acolytes','engineers'],'fire-ice-merchants',1);
  const c={cultPlayer:'acolytes'};s.board=s.board.map((h,i)=>i? h:{...h,owner:'acolytes',building:'stronghold'});
  assert.match(at('fire',s,{...c,cultSlot:3}),/常驻.*4 格/);
  assert.match(at('fire',s,{...c,cultSlot:1}),/归还.*2 格/);
  assert.match(at('fire',s,{...c,cultSlot:2,cultSlotOwner:'engineers'}),/工程师.*常驻/);
  s.phase='sea-choice';s.seaJobs=[{id:'acolytes',kind:'fire'}];
  assert.match(at('fire',s,{...c,cultSlot:1}),/不派祭司.*1 格/);
  assert.match(at('fire',s,{...c,cultSlot:2}),/常驻.*3 格/);
});
test('Automa is not the borrowed faction, does not charge power or collect cult income, and uses no town key',()=>{
  const s=game.initialSolo('witches',3),bot=s.solo.bot;
  const text=at('water',s,{cultPlayer:bot,cultSlot:2,cultSlotOwner:bot});
  assert.match(text,/简朴族/);assert.match(text,/不充魔/);assert.match(text,/不领轮末/);assert.match(text,/不需城钥/);
  assert.doesNotMatch(text,/群居族|无可用城钥|余量/);
});
test('every playable round tile provides a named, defined gain for its actual scoring source',()=>{
  const s=table();s.merchants=true;
  for(const tile of Object.values(rounds.tiles)){
    s.roundTiles=[tile.id];s.round=1;
    const text=at(tile.track==='permanentPriests'?'air':tile.track,s);
    assert.ok(!text.includes('undefined'));assert.match(text,/本轮/);
    assert.match(text,new RegExp(String(tile.amount)));
  }
});
