'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const maps=require('../slices/frontier-v2/fire-ice-map.js'),classic=require('../slices/frontier-v2/classic-map.js');
const {createHash}=require('node:crypto');
const dist=(a,b)=>Math.max(Math.abs(a.q-b.q),Math.abs(a.r-b.r),Math.abs(a.q+a.r-b.q-b.r));
test('each playable map face has physical coordinates, numbered rivers and a new empty board',()=>{
  assert.deepEqual(maps.keys,['original','revised','fire-ice']);
  assert.deepEqual(maps.board('original'),classic.board());
  for(const k of maps.keys){
    const b=maps.board(k),water=b.filter(h=>h.terrain==='river'),shortTop=k==='fire-ice';
    assert.equal(b.length,shortTop?112:113);
    assert.deepEqual(water.map(h=>h.onlineId),Array.from({length:shortTop?35:36},(_,i)=>'r'+i));
    assert.equal(new Set(b.map(h=>h.id)).size,b.length);assert.equal(new Set(b.map(h=>h.onlineId)).size,b.length);
    const land=b.filter(h=>h.terrain!=='river');
    for(const t of ['forest','mountains','swamp','lakes','plains','wasteland','desert'])assert.equal(land.filter(h=>h.terrain===t).length,11);
    const first=b[0],below=b.find(h=>h.id==='B1');
    assert.equal(dist(first,below),1);
    assert.equal(below.q+below.r/2,shortTop?-0.5:0.5);
    b[0].owner='witches';assert.equal(maps.board(k)[0].owner,null);
  }
  const original=classic.board();
  assert.equal(maps.board('revised').filter((h,i)=>h.terrain!==original[i].terrain).map(h=>h.id).join(' '),
    'A5 A10 A11 B4 B9 C9 C11 D11 E5 E7 E13 F5 F6 F12 G13 H12 I1 I13');
  // Independent /app/map/view/{id} references: Side 1 95a66999127893f5925a5f591d54f8bcb9a670e6,
  // Side 2 be8f6ebf549404d015547152d5f2a1906ae8dd90. Physical rows in BGA letter notation.
  const code={river:'I',swamp:'K',wasteland:'R',lakes:'B',mountains:'S',plains:'U',forest:'G',desert:'Y'};
  for(const [k,hash] of Object.entries({'fire-ice':'dc42b53945e3c59f0768787f85145de55d41467aaf1ba6ccf29788a87f9d1893',
    revised:'8914b349de5d4ff85d45b498d147a59acc9597a14fd208e65636f26897e00b37'})){
    const board=maps.board(k),rows=Array.from({length:9},(_,r)=>board.filter(c=>c.r===r).map(c=>code[c.terrain]).join(''));
    assert.equal(createHash('sha256').update(rows.join('/')).digest('hex'),hash);
  }
});
test('bridge piers agree with all the shared river edges, including the staggered fire-ice border',()=>{
  for(const k of maps.keys){
    const sites=maps.bridgeSites(k),b=maps.board(k),land=b.filter(h=>h.terrain!=='river'),water=b.filter(h=>h.terrain==='river');
    const pairs=[];
    for(let i=0;i<land.length;i++)for(let j=0;j<i;j++){
      if(dist(land[i],land[j])===2&&water.filter(w=>dist(w,land[i])===1&&dist(w,land[j])===1).length===2)
        pairs.push([land[i].id,land[j].id].sort().join(':'));
    }
    // F01 p. 2 shows two more pairs of piers over water at the outside edge,
    // where the second adjacent water hex is beyond the printed hex grid.
    if(k==='fire-ice')pairs.push('B13:D13','D1:F1');
    assert.equal(sites.length,k==='fire-ice'?33:29);
    assert.deepEqual(sites.map(({a,b})=>[a,b].sort().join(':')).sort(),pairs.sort());
    sites[0].a='bad';assert.notEqual(maps.bridgeSites(k)[0].a,'bad');
  }
});
test('publisher starting VP matches the map, not a fixed or auction starting pool',()=>{
  for(const [key,values] of Object.entries({fakirs:[30,25,25],engineers:[15,20,20],lakes:[20,20,25],
    wasteland:[20,20,15],desert:[20,15,20],alchemists:[25,30,25],'ice-maidens':[20,25,25],
    acolytes:[25,25,25],yetis:[20,25,25],dragonlords:[20,20,20],riverwalkers:[20,20,20],shapeshifters:[20,20,25]})){
    assert.deepEqual(maps.keys.map(map=>maps.startVP(map,key)),values);
  }
  assert.throws(()=>maps.startVP('revised','unknown'));assert.throws(()=>maps.board('lakes'));
  assert.throws(()=>maps.bridgeSites('constructor'));assert.throws(()=>maps.startVP('original','__proto__'));
});
