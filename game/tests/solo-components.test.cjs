'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const parts=require('../slices/frontier-v2/solo-components.js'),map=require('../slices/frontier-v2/merchants-map.js');
test('five printed Automa map cards map A-F to the correct color and never double-place a dwelling',()=>{
  for(const m of map.keys){
    const board=new Map(map.board(m).map(h=>[h.id,h.terrain]));
    for(const color of parts.terrains)for(const pair of ['AB','AC','DE','DF']){
      const [a,b]=parts.startSites(m,color,pair);assert.equal(a.marked,true);assert.equal(b.marked,false);
      assert.notEqual(a.cell,b.cell,m+color+pair);assert.equal(board.get(a.cell),color);assert.equal(board.get(b.cell),color);
    }
  }
  assert.deepEqual(parts.startSites('original','lakes','DF').map(h=>h.cell),['H7','G12']);
  assert.deepEqual(parts.startSites('revised','lakes','DF').map(h=>h.cell),['E4','H7']);
  assert.deepEqual(parts.startSites('lakes','desert','DF').map(h=>h.cell),['F6','D10']);
  assert.throws(()=>parts.startSites('uncertain','swamp','DE'));assert.throws(()=>parts.startSites('lakes','swamp','ZZ'));
});
test('all seven printed ATP rows start at home, contain each color once and preserve distinct tiebreak order',()=>{
  for(const terrain of parts.terrains){
    const a=parts.priority(terrain,'A'),b=parts.priority(terrain,'B');assert.equal(a[0],terrain);assert.equal(b[0],terrain);
    assert.deepEqual(new Set(a),new Set(parts.terrains));assert.deepEqual(new Set(b),new Set(a));assert.notDeepEqual(a,b);
  }
  assert.deepEqual(parts.priority('desert','A'),['desert','wasteland','plains','mountains','lakes','swamp','forest']);
  assert.throws(()=>parts.priority('volcano','B'));
});
test('Automa chooses a coastal customer with highest printed power, with directional tiebreak and finite supply',()=>{
  const h=(q,r,owner,building)=>({id:[q,r].join(','),q,r,owner,building,terrain:owner?'desert':'river'});
  const s={solo:{bot:'bot'},fleet:{markers:{bot:[]}},board:[h(0,0,null),h(1,0,'yetis','stronghold'),h(5,5,'r','sanctuary'),
    h(-1,0,'blue','temple'),h(0,-1,'green','trading-post'),h(0,1,'bot','stronghold'),h(1,-1,'green','dwelling')]};
  assert.deepEqual(parts.trade(s,1),{type:'trade',target:'1,0',owner:'yetis',vp:4});
  s.fleet.markers.bot.push('1,0');
  assert.equal(parts.trade(s,3).owner,'green');assert.equal(parts.trade(s,-3).owner,'blue');
  assert.equal(parts.trade({...s,fleet:undefined},1),null);
  s.fleet.markers.bot=Array(15).fill('x');assert.equal(parts.trade(s,1),null);
});
test('solo final tiebreak values use the rulebook proxies rather than actual strongholds or edge structures',()=>{
  for(const [tile,n] of [['distance',7],['settlements',6],['outposts',4],['stronghold-sanctuary',4],['none',0]])
    assert.equal(parts.fireFinalValue(tile,7,6),n);
  assert.equal(parts.fireFinalValue('outposts',1,1),-1);assert.throws(()=>parts.fireFinalValue('trade-markers',6,7));
});
test('printed solo tile pairs separate action VP from pass VP and printed track from human cult bonus',()=>{
  for(const [id,cult,early,late] of [['round-temple','water',4,8],['round-town-earth','earth',0,5],['round-spade-earth','earth',4,6],
    ['ms-r09','fire',0,2],['ms-r07','earth',4,6],['ms-r11','earth',4,8],['ms-r04','air',4,6]]){
    assert.deepEqual(parts.roundFace(id,3),{vp:early,cult});assert.deepEqual(parts.roundFace(id,4),{vp:late,cult});
  }
  assert.throws(()=>parts.roundFace('bogus',2));assert.throws(()=>parts.roundFace('ms-r02',0));
});
test('the reverse of the second printed punchboard completes both unfiltered round pools',()=>{
  for(const [id,cult,early,late] of [['round-dwelling-fire','fire',4,6],['ms-r01','fire',0,5],
    ['ms-r02','water',2,4],['ms-r03','earth',0,5]]){
    assert.deepEqual(parts.roundFace(id,3),{vp:early,cult});
    for(const round of [4,5,6]){
      assert.deepEqual(parts.roundFace(id,round),{vp:late,cult});
      assert.deepEqual(parts.roundFace(id,round,true),{vp:null,cult:null});
    }
  }
  for(const maritime of [false,true])for(let seed=0;seed<200;seed++){
    assert.deepEqual(parts.drawVerified(seed,maritime),parts.drawRounds(seed,maritime));
  }
});
test('both draws are deterministic, unique and obey slot limits; complete draw never silently filters tiles',()=>{
  for(const sea of [false,true]){
    const seen=new Set(),deals=new Set();
    for(let seed=0;seed<140;seed++){
      const full=parts.drawRounds(seed,sea);assert.deepEqual(full,parts.drawRounds(seed,sea));
      for(const t of full)seen.add(t);
      const deal=parts.drawVerified(seed,sea);assert.deepEqual(deal,parts.drawVerified(seed,sea));
      deals.add(deal.join('/'));assert.equal(new Set(deal).size,6);
      for(const [i,id] of deal.entries())assert.ok(parts.roundPool(sea,'v3',i+1).includes(id));
      if(sea){const cults={};for(const [i,id] of deal.slice(0,5).entries()){
        const c=parts.roundFace(id,i+1).cult;cults[c]=(cults[c]||0)+1;assert.ok(cults[c]<=2);
      }}
    }
    assert.equal(seen.size,sea?12:9);assert.ok(deals.size>30);
  }
  assert.equal(parts.roundPool(false,'early',2).includes('round-temple'),false);
});

