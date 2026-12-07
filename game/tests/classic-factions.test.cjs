const test = require('node:test');
const assert = require('node:assert/strict');
const F = require('../slices/frontier-v2/classic-factions.js');

// Board icons, in fire / water / earth / air order; VP from B03's original-map column.
const starts = {
  alchemists:['swamp',25,5,'1100'],auren:['forest',25,5,'0101'],cultists:['plains',15,5,'1010'],
  darklings:['swamp',15,5,'0110'],dwarves:['mountains',20,5,'0020'],fakirs:['desert',30,7,'1001'],
  giants:['wasteland',25,5,'1001'],halflings:['plains',20,3,'0011'],mermaids:['lakes',20,3,'0200']
};
test('nine additional printed boards return pre-income starting inventories', () => {
  assert.deepEqual(Object.keys(F.catalog).sort(),Object.keys(starts).sort());
  for(const [id,[terrain,vp,i,cult]] of Object.entries(starts)){
    const p=F.start(id);
    assert.equal(F.catalog[id].terrain,terrain);
    assert.equal(F.catalog[id].startingDwellings,2);
    assert.equal(p.vp,vp);
    assert.equal(p.coins,15);
    assert.equal(p.workers,id==='darklings'?1:3);
    assert.equal(p.priests,id==='darklings'?1:0);
    assert.deepEqual(p.bowls,[i,12-i,0]);
    assert.deepEqual(['fire','water','earth','air'].map(k=>p.cult[k]),Array.from(cult,Number));
  }
});

test('cost of each upgrade follows its printed row, including neighbor-only trading price', () => {
  const high = {alchemists:[6,6],auren:[6,8],cultists:[8,8],darklings:[6,10],dwarves:[6,6],
    fakirs:[10,6],giants:[6,6],halflings:[8,6],mermaids:[6,8]};
  for(const [id,[sh,sa]] of Object.entries(high)){
    assert.deepEqual(F.cost(id,'dwelling'),{workers:1,coins:2});
    assert.deepEqual(F.cost(id,'trading-post',false),{workers:2,coins:6});
    assert.deepEqual(F.cost(id,'trading-post',true),{workers:2,coins:3});
    assert.deepEqual(F.cost(id,'temple'),{workers:2,coins:5});
    assert.deepEqual(F.cost(id,'stronghold'),{workers:4,coins:sh});
    assert.deepEqual(F.cost(id,'sanctuary'),{workers:4,coins:sa});
  }
});

test('printed exposed income stacks across structures, never with their replaced pieces', () => {
  for(const id of Object.keys(starts)){
    const inc=counts=>F.income(id,counts);
    assert.deepEqual(inc({}),{workers:1,coins:0,power:0,priests:0});
    for(let d=0;d<=8;d++) assert.equal(inc({dwelling:d}).workers,Math.min(d+1,8));
    for(let tp=0;tp<=4;tp++){
      const x=inc({'trading-post':tp});
      assert.equal(x.coins,(id==='alchemists'?[0,2,4,7,11]:id==='dwarves'?[0,3,5,7,10]:[0,2,4,6,8])[tp]);
      assert.equal(x.power,(id==='alchemists'?[0,1,2,3,4]:[0,1,2,4,6])[tp]);
    }
    for(let t=0;t<=3;t++)assert.equal(inc({temple:t,sanctuary:1}).priests,t+(id==='darklings'?2:1));
    const s=inc({stronghold:1});
    assert.equal(s.coins,id==='alchemists'?6:0);
    assert.equal(s.priests,id==='fakirs'?1:0);
    assert.equal(s.power,['giants','mermaids'].includes(id)?4:['fakirs','alchemists'].includes(id)?0:2);
  }
});

test('shipping, digging and alternate reach have separate tracks and costs', () => {
  for(const id of Object.keys(starts)){
    const d=F.catalog[id],special=['fakirs','dwarves'].includes(id);
    assert.equal(F.start(id).shipping,special?null:id==='mermaids'?1:0);
    if(special) assert.equal(d.shipping,null);
    else{
      assert.deepEqual(d.shipping.advanceCost,{coins:4,priests:1});
      assert.deepEqual(d.shipping.advanceVp,id==='mermaids'?[2,3,4,5]:[2,3,4]);
    }
    if(id==='darklings'){
      assert.equal(F.start(id).digRate,null);
      assert.deepEqual(d.dig,{resource:'priests',rates:[1],paidSpadeVp:2,advanceCost:null,advanceVp:0});
    }else{
      assert.equal(F.start(id).digRate,3);
      assert.deepEqual(d.dig.rates,id==='fakirs'?[3,2]:[3,2,1]);
      assert.deepEqual(d.dig.advanceCost,{workers:2,coins:id==='halflings'?1:5,priests:1});
      assert.equal(d.dig.advanceVp,6);
    }
    if(!special)assert.equal(F.specialReach(id,true),null);
  }
  for(const [id,sh,distance,cost] of [
    ['dwarves',false,2,{workers:2}],['dwarves',true,2,{workers:1}],
    ['fakirs',false,2,{priests:1}],['fakirs',true,3,{priests:1}]
  ]){
    const link=F.specialReach(id,sh);
    assert.equal(link.maxHexDistance,distance);
    assert.deepEqual(link.actionCost,cost);
    assert.equal(link.actionVp,4);
    assert.equal(link.endgameCostsResources,false);
    assert.equal(link.directAdjacency,false);
    assert.equal(link.roundEndSpades,false);
  }
});

test('read-only catalog, independent starts, and invalid internal inputs',()=>{
  const p=F.start('fakirs');p.bowls[0]=0;p.cult.air=9;
  assert.deepEqual(F.start('fakirs').bowls,[7,5,0]);
  assert.equal(F.start('fakirs').cult.air,1);
  assert.ok(Object.isFrozen(F.catalog.dwarves.dig.rates));
  assert.throws(()=>F.start('toString'));
  assert.throws(()=>F.cost('fakirs','castle'));
  assert.throws(()=>F.income('fakirs',{'trading-post':5}));
});
