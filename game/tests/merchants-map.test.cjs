const {test}=require('node:test');
const assert=require('node:assert/strict');
const map=require('../slices/frontier-v2/merchants-map.js');
const fi=require('../slices/frontier-v2/fire-ice-map.js');
const distance=(a,b)=>Math.max(Math.abs(a.q-b.q),Math.abs(a.r-b.r),Math.abs(a.q+a.r-b.q-b.r));
test('publisher maps keep printed terrain, physical / online identifiers and map-specific scores',()=>{
  assert.deepEqual(map.keys,['original','revised','fire-ice','lakes','fjords']);
  for(const key of fi.keys){
    assert.deepEqual(map.board(key),fi.board(key));assert.deepEqual(map.bridgeSites(key),fi.bridgeSites(key));
  }
  for(const [key,n,start,first,last] of [['lakes',112,30,'mountains','swamp'],['fjords',113,20,'forest','desert']]){
    const b=map.board(key);assert.equal(b.length,n);assert.equal(b[0].terrain,first);
    assert.equal(b.at(-1).terrain,last);assert.equal(map.startVP(key,'dwarves'),start);
    assert.equal(new Set(b.map(h=>h.id)).size,n);assert.equal(new Set(b.map(h=>h.onlineId)).size,n);
    assert.equal(new Set(b.map(h=>h.q+','+h.r)).size,n);
    const printed=key==='lakes'?[11,11,11,11,11,11,11,35]:[12,11,12,12,11,11,11,33];
    assert.deepEqual(['forest','desert','mountains','plains','lakes','swamp','wasteland','river'].map(t=>b.filter(h=>h.terrain===t).length),printed);
    const sites=map.bridgeSites(key);assert.equal(sites.length,key==='lakes'?22:33);
    assert.equal(new Set(sites.map(({a,b})=>[a,b].sort().join(':'))).size,sites.length);
    for(const {a,b:other} of sites){
      const x=b.find(h=>h.id===a),y=b.find(h=>h.id===other);assert.equal(distance(x,y),2);
      assert.notEqual(x.terrain,'river');assert.notEqual(y.terrain,'river');
      assert.ok(b.filter(h=>distance(h,x)===1&&distance(h,y)===1).every(h=>h.terrain==='river'));
    }
  }
  assert.throws(()=>map.board('bogus'));assert.throws(()=>map.startVP('lakes','bogus'));
});
test('all twenty factions have publisher-adjusted VP on both merchant faces',()=>{
  // B03/B04 September 2020: same faction order as the publisher table.
  const ids=['acolytes','alchemists','auren','wasteland','cultists','darklings','dragonlords','dwarves','engineers','fakirs',
    'giants','halflings','ice-maidens','mermaids','desert','riverwalkers','shapeshifters','lakes','witches','yetis'];
  assert.deepEqual(ids.map(id=>map.startVP('lakes',id)),[20,20,20,20,15,15,20,30,15,25,25,20,20,20,15,15,20,25,20,25]);
  assert.deepEqual(ids.map(id=>map.startVP('fjords',id)),[25,25,25,20,15,15,20,20,20,25,25,25,20,20,15,25,25,20,15,20]);
});
test('printed canals connect two nonadjacent river cells; endpoints are not extra bridgeheads',()=>{
  for(const key of map.keys){
    const b=map.board(key),canals=map.canals(key);assert.equal(canals.length,key==='lakes'?7:1);
    for(const {a,b:end} of canals){
      const x=b.find(h=>h.id===a),y=b.find(h=>h.id===end);assert.equal(distance(x,y),2);
      assert.equal(x.terrain,'river');assert.equal(y.terrain,'river');
      const banks=b.filter(h=>distance(x,h)===1&&distance(y,h)===1);
      assert.equal(banks.length,2);assert.ok(banks.every(h=>h.terrain!=='river'));
    }
  }
  assert.deepEqual(map.canals('original'),[{a:'D4',b:'F4'}]);
  assert.deepEqual(map.canals('fire-ice'),[{a:'B7',b:'C5'}]);
});
