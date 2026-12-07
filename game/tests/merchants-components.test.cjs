const {test}=require('node:test');
const assert=require('node:assert/strict');
const dir='../slices/frontier-v2/';
const cards=require(dir+'merchants-components.js'),round=require(dir+'classic-rounds.js'),bonus=require(dir+'classic-bonus.js'),
  favors=require(dir+'favors.js'),towns=require(dir+'towns.js');
const order=['witches','engineers','desert','lakes','giants'];
function state(){return {order,round:1,merchants:{},players:Object.fromEntries(order.map(id=>[id,{cult:{fire:4,water:8,earth:10,air:4},favors:[]}])),
  roundTiles:['ms-r01'],bonus:{held:{}},board:[],towns:[]};}
test('publisher scoring faces: events, cult thresholds and income, with no final reward',()=>{
  const s=state(),p=s.players.witches;
  const rows=[
    ['town',5,'fire',1,'coins',1],['shipping',2,'water',2,'coins',2],['shipyard',5,'earth',2,'workers',1],
    ['dwelling',2,'air',1,'power',1],['sanctuary',5,'fire',4,'spades',1],['trading-post',3,'water',2,'workers',1],
    ['spade',2,'earth',3,'power',3],['trading-post',3,'air',4,'ships',1],['trade',2,'fire',4,'priests',1],
    ['dwelling',2,'water',4,'ships',1],['temple',4,'earth',5,'shipping',1],['trade',2,'air',4,'spades',1]];
  for(const [i,[event,vp,track,divisor,resource,amount]] of rows.entries()){
    const id='ms-r'+String(i+1).padStart(2,'0');s.roundTiles=Array(6).fill(id);
    assert.equal(round.points(s,event,2),vp*2,id);s.round=1;
    assert.deepEqual(round.reward(s,'witches'),{resource,count:Math.floor(p.cult[track]/divisor)*amount},id);
    s.round=6;assert.equal(round.reward(s,'witches'),null);
    assert.ok(cards.labels[id]&&cards.effects[id]);
  }
  s.round=1;s.roundTiles=['ms-r02'];assert.equal(round.points(s,'dig-rate'),2);assert.equal(round.points(s,'range'),2);
  delete s.merchants;assert.equal(round.points(s,'shipping'),0);assert.equal(round.reward(s,'witches'),null);
});
test('seeded six-round sea deck and scroll pools satisfy both redraw rules',()=>{
  const seen=new Set(),extra=new Set(),finals=new Set();
  for(let seed=0;seed<400;seed++){
    for(const n of [2,5]){
      const o=order.slice(0,n),d=cards.draw(o,seed,'early',true);assert.deepEqual(d,cards.draw(o,seed,'early',true));
      assert.equal(new Set(d.roundTiles).size,6);assert.ok(!d.roundTiles.slice(4).includes('ms-r07'));
      const counts={};for(const id of d.roundTiles.slice(0,5)){const t=round.tiles[id].track;counts[t]=(counts[t]||0)+1;}
      assert.ok(Object.values(counts).every(c=>c<=2));
      for(const id of d.roundTiles)seen.add(id);
      assert.equal(new Set(d.bonusPool).size,n+3);assert.ok(!d.bonusPool.includes('bonus-monument'));
      assert.ok(!d.bonusPool.includes('bonus-voyage'));assert.equal(d.bonusPool.filter(id=>['ms-b-trade','ms-b-ships','ms-b-move'].includes(id)).length,2);
      assert.doesNotThrow(()=>bonus.create(d.bonusPool,o));
      for(const id of cards.draw(o,seed,'v3').bonusPool)extra.add(id);
    }
    finals.add(cards.drawFinal(seed,true));assert.equal(cards.drawFinal(seed,false),'trade-markers');
  }
  assert.equal(seen.size,12);assert.equal(extra.size,13);assert.equal(finals.size,5);
  assert.throws(()=>cards.draw(order,2**32));assert.throws(()=>cards.draw(order,0,'future'));
});
test('new scroll / favor interactions, physical supplies and cult exclusion are versioned',()=>{
  const s=state(),id='witches',p=s.players[id],held=s.bonus.held;
  assert.equal(favors.available(s,id).length,16);
  p.favors=['ms-f-air','ms-f-earth','ms-f-water'];assert.ok(!favors.available(s,id).includes('favor-air-1'));
  assert.throws(()=>favors.gain(p,'favor-earth-1',()=>[]));
  held[id]='ms-b-ships';assert.equal(cards.incomeShips(s,id),1);assert.equal(cards.passVP(s,id,2,0),6);
  for(const [n,score] of [[1,2],[3,2],[4,3],[6,3],[7,4],[9,4],[10,5],[15,5]])assert.equal(cards.passVP(s,id,0,n),score);
  assert.equal(bonus.income(s.bonus,id).coins,1);assert.equal(bonus.income(s.bonus,id).workers,1);
  held[id]='ms-b-move';assert.equal(cards.incomeShips(s,id),2);assert.equal(cards.bonusAction(s,id),'move');
  s.roundTiles=['ms-r09'];held[id]='ms-b-trade';assert.equal(cards.bonusAction(s,id),'obtain');
  assert.equal(cards.tradeVP(s,id,'dwelling'),4);assert.equal(cards.tradeVP(s,id,'shipyard'),5);
  held[id]='ms-b-large';assert.equal(bonus.passPoints(s.bonus,id,['stronghold','sanctuary','shipyard','temple'].map(building=>({owner:id,building})),0),12);
  assert.equal(cards.bonusAction(s,id),null);
  for(const who of order.slice(1,4))s.players[who].favors=['ms-f-fire'];
  assert.ok(!favors.available(s,id).includes('ms-f-fire'));
  const noSea={...s,merchants:undefined};assert.ok(favors.available(noSea,order[4]).every(k=>!k.startsWith('ms-')));
});
test('sea town replaces promo shipping, add two ships tiles; trade rank ignores connectivity',()=>{
  const s=state(),counts={witches:7,engineers:7,lakes:3,giants:3,desert:0};
  assert.deepEqual(cards.tradeFinal(s,id=>counts[id]),{tile:'trade-markers',values:counts,
    awards:{witches:15,engineers:15,lakes:3,giants:3,desert:0}});
  assert.equal(towns.buildingPower('shipyard','yetis'),3);assert.equal(towns.buildingPower('market','dwarves'),3);
  assert.equal(towns.stock(s).reduce((n,t)=>n+t.left,0),14);s.edition='v3';
  assert.equal(towns.stock(s).reduce((n,t)=>n+t.left,0),16);
  assert.ok(!towns.available(s,'fakirs').includes('town-carpet'));
  assert.ok(!towns.available(s).includes('town-voyage'));
  s.towns=[{tile:'ms-t-shipping'},{tile:'ms-t-shipping'}];assert.ok(!towns.available(s).includes('ms-t-shipping'));
});
