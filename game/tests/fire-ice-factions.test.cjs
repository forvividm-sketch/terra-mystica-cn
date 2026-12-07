const test=require('node:test');
const A=require('node:assert/strict');
const f=require('../slices/frontier-v2/fire-ice-factions.js');

const terrains={witches:'forest',desert:'desert'};
const setup=(id,terrain)=>f.start(id,terrain);
test('starts use the printed bowls, no initial cult charge and distinct board colors',()=>{
  A.equal(f.ids.length,6);
  A.deepEqual(setup('dragonlords','swamp').bowls,[4,4,0]);
  A.deepEqual(setup('acolytes','swamp').cult,{fire:3,water:3,earth:3,air:3});
  A.deepEqual(setup('acolytes','swamp').bowls,[6,6,0]);
  A.equal(setup('riverwalkers','plains').shipping,1);
  A.equal(f.priestLocks(setup('riverwalkers','plains')),6);
  A.equal(f.start('yetis','swamp','fire_and_ice').vp,25);
  A.throws(()=>f.start('yetis','ice'));
});
test('ice start terrain costs one; permanent tiles and river cannot be transformed',()=>{
  for(const [from,expected] of Object.entries({forest:1,lakes:1,swamp:2,plains:3,desert:3,wasteland:2,mountains:1})){
    A.equal(f.iceRoutes(from,'forest').find(r=>r.terrain==='ice').spades,expected);
  }
  for(const t of ['ice','volcano','river'])A.deepEqual(f.iceRoutes(t,'forest'),[]);
  A.ok(f.iceRoutes('swamp','forest').some(o=>o.terrain==='lakes'&&o.spades===1));
});
test('volcano uses opposing home, never starting terrain, and pays exactly using one track or any bowls',()=>{
  const p=setup('acolytes','swamp'),s={order:['acolytes','witches','shapeshifters','yetis','riverwalkers'],players:{
    acolytes:p,witches:{},shapeshifters:setup('shapeshifters','desert'),yetis:setup('yetis','plains'),riverwalkers:setup('riverwalkers','lakes')}};
  A.deepEqual(f.volcanoOptions(s,'acolytes','forest',terrains),[]);
  A.deepEqual(f.volcanoOptions(s,'acolytes','desert',terrains),[]);
  for(const t of ['lakes','plains','swamp'])A.equal(f.volcanoOptions(s,'acolytes',t,terrains).length,4);
  p.cult.air=7;
  const plan=f.volcanoOptions(s,'acolytes','forest',terrains)[0];
  A.deepEqual(plan,{element:'air',cost:4});
  A.equal(f.applyPayment(p,plan).cult.air,3);A.equal(p.cult.air,7);
  s.order[0]='dragonlords';s.players.dragonlords={bowls:[1,1,1]};
  const ways=f.volcanoOptions(s,'dragonlords','forest',terrains);
  A.deepEqual(ways.map(o=>o.remove).sort(),[[0,1,1],[1,0,1],[1,1,0]]);
  A.deepEqual(f.applyPayment(s.players.dragonlords,ways[0]).bowls,[1,0,0]);
  A.deepEqual(f.volcanoOptions(s,'dragonlords','ice',terrains),[]);
  A.throws(()=>f.applyPayment(p,{remove:[-1,1,1],cost:1}));
});
test('revised shapeshift offers 5 power or five tokens and preserves the piece color',()=>{
  const p=setup('shapeshifters','wasteland');
  const s={order:['witches','shapeshifters','riverwalkers'],players:{shapeshifters:p,witches:{},riverwalkers:setup('riverwalkers','plains')},
    board:[{owner:'shapeshifters',building:'stronghold'}]};
  p.bowls=[2,3,5];
  const o=f.shiftOptions(s,terrains);
  A.ok(o.some(x=>x.terrain==='plains'&&x.spend===5));A.ok(o.some(x=>x.terrain==='plains'&&x.remove?.join()==='2,3,0'));
  A.ok(!o.some(x=>x.terrain==='forest'||x.terrain==='wasteland'));
  A.deepEqual(f.applyPayment(p,o.find(x=>x.spend)).bowls,[7,3,0]);
  A.deepEqual(f.applyPayment(p,o.find(x=>x.remove?.join()==='2,3,0')).bowls,[0,0,5]);
  s.board=[];A.deepEqual(f.shiftOptions(s,terrains),[]);
  A.equal(f.leechReward(2,1),'buy-token');A.equal(f.leechReward(2,0),'charge');A.equal(f.leechReward(0,0),null);
});
test('riverwalkers unlock optionally from new priest, premium on current home; locked priests unavailable',()=>{
  const p=setup('riverwalkers','swamp');
  const s={order:['riverwalkers','shapeshifters','yetis','desert'],players:{riverwalkers:p,shapeshifters:{currentTerrain:'mountains'},yetis:{startingTerrain:'forest'},desert:{}}};
  p.coins=1;
  A.deepEqual(f.unlockOptions(s,terrains).map(o=>o.terrain).sort(),['forest','lakes','plains','wasteland']);
  p.coins=2;A.equal(f.unlockOptions(s,terrains).find(o=>o.terrain==='mountains').cost,2);
  A.ok(!f.unlockOptions(s,terrains).some(o=>o.terrain==='swamp'));
  p.unlocked.push('forest');A.equal(f.priestLocks(p),5);
});
test('riverwalkers must reach through water even on a directly adjacent shore',()=>{
  const board=[
    {id:'S',q:0,r:0,owner:'riverwalkers',building:'dwelling',terrain:'desert'},
    {id:'NEAR',q:-1,r:0,terrain:'lakes'},{id:'A',q:1,r:0,terrain:'river'},
    {id:'B',q:2,r:0,terrain:'river'},{id:'FAR',q:3,r:0,terrain:'plains'},
    {id:'ONE',q:1,r:-1,terrain:'swamp'},{id:'OTHER',q:-2,r:0,terrain:'river'}
  ];
  const r=f.riverReach(board,'riverwalkers',1);
  A.equal(r.get('ONE'),1);A.equal(r.has('NEAR'),false);A.equal(r.has('FAR'),false);
  A.equal(f.riverReach(board,'riverwalkers',2).get('FAR'),2);
});
test('printed economy, stronghold and sanctuary power, pass income, priest boost',()=>{
  A.equal(f.powerPrice('yetis',6),5);A.equal(f.powerPrice('ice-maidens',6),6);
  A.equal(f.structurePower('yetis','sanctuary'),4);A.equal(f.structurePower('witches','sanctuary'),3);
  A.equal(f.passVp('ice-maidens',{stronghold:1,temple:2,sanctuary:1}),6);
  A.equal(f.passVp('ice-maidens',{stronghold:0,temple:2}),0);
  A.equal(f.priestAdvance('acolytes',2,true),3);A.equal(f.priestAdvance('acolytes',1,false),1);
  A.deepEqual(f.catalog.riverwalkers.templePriests,[0,1,1,2]);A.deepEqual(f.catalog.riverwalkers.templePower,[0,0,5,5]);
  A.deepEqual(f.catalog['ice-maidens'].workerTrack,[1,2,3,4,5,6,7,8,9]);
  A.equal(f.catalog.shapeshifters.stronghold.workers,3);
});
