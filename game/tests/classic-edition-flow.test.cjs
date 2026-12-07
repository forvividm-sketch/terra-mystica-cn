'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),g=require('../slices/frontier-v2/model.js');
const mode='classic-base-draw',extras=['town-two-keys','town-voyage','town-carpet','town-glory'];
function pending(id,edition='v3'){
 let s=g.initial([id,'witches'],mode,6,edition);while(s.setup)s=g.dispatch(s,g.options(s)[0].cmd);
 s={...s,phase:'town',towns:[{owner:id,cells:[],tile:null}],players:{...s.players,[id]:{...s.players[id],keys:1}}};return s;
}
test('explicit editions own the six-field v19 file; unlabelled project mode and historical versions remain outside',()=>{
 const ids=['mermaids','witches'];
 for(const edition of ['early','v3']){
  const s=g.initial(ids,mode,0,edition),raw=JSON.parse(g.encode(s));assert.equal(raw.version,19);assert.equal(raw.edition,edition);
  assert.deepEqual(g.replayStart(s),s);assert.deepEqual(g.decode(g.encode(s)),s);assert.deepEqual(g.editions,['early','v3']);
  for(const bad of [undefined,'fixed','modern',null])assert.throws(()=>g.decode(JSON.stringify({...raw,edition:bad})));
  assert.throws(()=>g.decode(JSON.stringify({...raw,version:18})));
  assert.throws(()=>g.initial(ids,'frontier-six-rounds',0,edition));
  const stock=g.townStock(s,'mermaids');assert.equal(stock.length,edition==='early'?5:8);assert.equal(stock.reduce((n,t)=>n+t.left,0),edition==='early'?10:14);
 }
 assert.throws(()=>g.initial(ids,mode,0,'unknown'));const s=g.initial(ids,mode,0);
 assert.equal(JSON.parse(g.encode(s)).version,18);assert.ok(!('edition' in s));assert.ok(g.townStock(s).every(t=>!extras.includes(t.id)));
});
test('double keys gives one extra key on top of the founding key; each selected summit is paid, all four tracks move two where possible',()=>{
 let s=pending('halflings'),id=s.active;s.players[id].cult={fire:8,water:9,earth:8,air:2};
 const opts=g.options(s).filter(o=>o.cmd.id==='town-two-keys');assert.equal(opts.length,3);
 const opt=opts.find(o=>o.cmd.summit==='fire,earth');assert.ok(opt);
 const n=g.dispatch(s,opt.cmd);assert.equal(n.players[id].keys,2);assert.equal(g.keysLeft(n,id),0);
 assert.deepEqual(n.players[id].cult,{fire:10,water:9,earth:10,air:4});assert.equal(n.players[id].vp,s.players[id].vp+2);
 assert.equal(g.townStock(n,id).find(t=>t.id==='town-two-keys').left,0);
});
test('travel physical stock shares two pieces, shipping is optional and free; carpet stacks, Dwarves only gain the tile VP',()=>{
 let s=pending('mermaids');
 let n=g.dispatch(s,{type:'town',id:'town-voyage'});assert.equal(n.players.mermaids.shipping,2);assert.equal(n.players.mermaids.vp,s.players.mermaids.vp+6);
 assert.equal(n.players.mermaids.coins,s.players.mermaids.coins);assert.equal(n.players.mermaids.priests,s.players.mermaids.priests);
 n=g.dispatch(s,{type:'town',id:'town-voyage',advance:false});assert.equal(n.players.mermaids.shipping,1);assert.equal(n.players.mermaids.vp,s.players.mermaids.vp+4);
 s=pending('dwarves');n=g.dispatch(s,{type:'town',id:'town-voyage'});assert.equal(n.players.dwarves.shipping,null);assert.equal(n.players.dwarves.vp,s.players.dwarves.vp+4);
 s=pending('fakirs');assert.ok(!g.options(s).some(o=>o.cmd.id==='town-voyage'));n=g.dispatch(s,{type:'town',id:'town-carpet'});
 assert.equal(g.rangeInfo(n,'fakirs').maxHexDistance,3);n={...n,phase:'town',active:'fakirs',towns:[...n.towns,{owner:'fakirs',cells:[],tile:null}]};
 n=g.dispatch(n,{type:'town',id:'town-carpet'});assert.equal(g.rangeInfo(n,'fakirs').maxHexDistance,4);
 assert.equal(g.townStock(n,'witches').find(t=>t.id==='town-voyage').left,0);
});
test('remaining v3 reward pieces permit the eleventh town, including a river town; early and default cap at ten',()=>{
 for(const ed of ['early','v3']){
  let s=pending('mermaids',ed);s.phase='action';s.towns=Array.from({length:10},(_,i)=>({owner:'witches',cells:[],tile:['town-coins','town-workers','town-power','town-cults','town-priest'][i%5]}));
  const pieces={A3:'temple',A4:'dwelling',B1:'temple',C3:'trading-post'};
  s.board=s.board.map(h=>({...h,terrain:pieces[h.id]?'lakes':h.terrain,owner:pieces[h.id]?'mermaids':null,building:pieces[h.id]||null}));
  const opt=g.options(s).find(o=>o.cmd.type==='river-town'&&o.cmd.id==='B2');
  assert.equal(!!opt,ed==='v3');
  if(opt){s=g.dispatch(s,opt.cmd);assert.equal(s.towns.length,11);s=g.dispatch(s,{type:'town',id:'town-glory'});
   assert.equal(s.towns.at(-1).tile,'town-glory');assert.equal(g.townStock(s).find(t=>t.id==='town-glory').left,0);}
 }
});
test('extended flight from two carpet towns and the stronghold is legal in action and free for final area',()=>{
 let s=pending('fakirs');for(let i=0;i<2;i++){s=g.dispatch(s,{type:'town',id:'town-carpet'});
  if(i===0)s={...s,active:'fakirs',phase:'town',towns:[...s.towns,{owner:'fakirs',cells:[],tile:null}]};}
 const cell=(q,owner,b)=>({id:'x'+q,q,r:0,terrain:'desert',owner:owner||null,building:b||null});
 s={...s,active:'fakirs',phase:'action',board:[cell(0,'fakirs','stronghold'),cell(5),cell(6)],players:{...s.players,fakirs:{...s.players.fakirs,priests:1,workers:1,coins:2}}};
 assert.equal(g.rangeInfo(s,'fakirs').maxHexDistance,5);assert.throws(()=>g.dispatch(s,{type:'build',id:'x6'}));
 s=g.dispatch(s,{type:'build',id:'x5'});assert.equal(s.players.fakirs.priests,0);
 assert.equal(require('../slices/frontier-v2/classic-final.js').largest(s,'fakirs',g.shippingReach),2);
});
test('real five-seat v3 table replays the new glory reward without enabling it in early setup',()=>{
 let s=g.initial(['mermaids','alchemists','halflings','giants','fakirs'],mode,6,'v3'),claimed=false;
 while(s.phase!=='done'&&s.actions.length<400){
  const cmd=g.computer(s,'standard');if(cmd.type==='town'&&extras.includes(cmd.id))claimed=true;
  s=g.dispatch(s,cmd);
 }
 assert.ok(claimed);assert.equal(s.phase,'done');assert.deepEqual(g.decode(g.encode(s)),s);
});
