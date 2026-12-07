const test=require('node:test');
const A=require('node:assert/strict');
const a=require('../slices/frontier-v2/fire-ice-auction.js');
const seats=['witches','engineers','desert','wasteland','lakes'];
const move=(s,cmd)=>a.apply(s,cmd,s.actor);
const bid=(s,amount)=>move(s,{type:'auction-bid',amount});
const pass=s=>move(s,{type:'auction-pass'});
const choose=(s,faction,position)=>move(s,{type:'auction-choose',faction,position});
test('physical token draw fixes one face, seed determines both sides and first bidder',()=>{
  const seen=new Set(),starters=new Set();
  for(let seed=0;seed<130;seed++){
    const s=a.create(seats,seed);
    A.equal(s.pool.length,5);A.equal(new Set(s.pool).size,5);
    for(const pair of a.tokens)A.ok(pair.filter(f=>s.pool.includes(f)).length<=1);
    s.pool.forEach(f=>seen.add(f));starters.add(s.actor);
  }
  A.equal(seen.size,20);A.equal(starters.size,5);
  A.deepEqual(a.create(seats,0),a.create(seats,0));A.notDeepEqual(a.create(seats,0),a.create(seats,1));
});
test('first bidder must bid, highest cannot bid against themselves; pass is for that round only',()=>{
  let s=a.create(seats.slice(0,4),21);
  const clockwise=[...s.seats.slice(s.seats.indexOf(s.actor)),...s.seats.slice(0,s.seats.indexOf(s.actor))];
  const [one,two,three,four]=clockwise;
  A.throws(()=>pass(s));s=bid(s,0);A.equal(s.actor,two);s=pass(s);
  s=bid(s,7);A.equal(s.actor,four);s=pass(s);A.equal(s.actor,one);
  s=pass(s);A.equal(s.actor,three);A.equal(s.phase,'choose');
  const winner=s.pool[2];s=choose(s,winner,4);
  A.equal(s.prices[winner],7);A.equal(s.lineup[three],winner);
  A.equal(s.actor,four);A.equal(s.phase,'bid');A.equal(s.highBid,null);
  s=bid(s,1);A.equal(s.actor,one);s=pass(s);A.equal(s.actor,two);
});
test('max bid, occupied position, invisible face, bad keys and stale authentication are rejected atomically',()=>{
  let s=a.create(seats.slice(0,3),0),old=s;
  for(const v of [-1,'3',2.5,41])A.throws(()=>bid(s,v));
  A.throws(()=>a.apply(s,{type:'auction-bid',amount:0},seats.find(x=>x!==s.actor)));
  A.throws(()=>move(s,{type:'auction-bid',amount:0,position:1}));
  s=bid(s,40);A.equal(old.highBid,null);A.deepEqual(old.actions,[]);
  A.deepEqual(a.options(s).map(o=>o.cmd),[{type:'auction-pass'}]);
  s=pass(pass(s));
  A.throws(()=>choose(s,s.pool[0],0));A.throws(()=>choose(s,'missing',1));
  const selected=s.pool[1];s=choose(s,selected,1);
  A.equal(s.prices[selected],40);s=pass(bid(s,0));A.equal(s.phase,'choose');
  A.throws(()=>choose(s,s.pool[0],1));A.throws(()=>choose(s,selected,2));
  s=choose(s,s.pool[0],2);const r=a.result(s);
  A.equal(s.phase,'done');A.equal(s.actor,null);A.deepEqual(r.order,[selected,s.pool[0],s.pool[2]]);
  A.equal(40-r.prices[selected],0);A.equal(40-r.prices[s.pool[2]],40);
  A.deepEqual(a.replay(s.seats,0,s.actions),s);
  A.throws(()=>move(s,{type:'auction-pass'}));A.deepEqual(a.options(s),[]);
});
test('invalid seed, seat identities, histories and unfinished results have explicit boundaries',()=>{
  for(const bad of [null,[],['only'],[1,2],['a','a'],['x','__proto__'],['x','toString'],[...seats,'six']])A.throws(()=>a.create(bad,0));
  for(const seed of [null,-1,0x100000000,'2'])A.throws(()=>a.create(seats,seed));
  const s=a.create(seats.slice(0,2),0);A.throws(()=>a.result(s));
  for(const h of [{},new Array(300),[null],[{type:'auction-pass'}]])A.throws(()=>a.replay(s.seats,0,h));
});
test('mixed difficulties finish auctions at every table size; partial histories reproduce actor and open choices',()=>{
  for(let n=2;n<=5;n++)for(let seed=0;seed<12;seed++){
    let s=a.create(seats.slice(0,n),seed),i=0;
    while(s.phase!=='done'){
      const d=seats.indexOf(s.actor)%2?'easy':'standard',cmd=a.computer(s,d);
      A.ok(a.options(s).some(o=>JSON.stringify(o.cmd)===JSON.stringify(cmd)));s=move(s,cmd);A.ok(++i<250);
      if(i===3)A.deepEqual(a.replay(s.seats,s.seed,s.actions),s);
    }
    const result=a.result(s);A.equal(new Set(result.order).size,n);
    A.deepEqual(Object.keys(result.lineup).sort(),s.seats.slice().sort());
    A.ok(Object.values(result.prices).every(v=>Number.isInteger(v)&&v>=0&&v<=40));
  }
});
