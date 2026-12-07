'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),g=require('../slices/frontier-v2/model.js');
const who='mermaids',mode='classic-base-draw',ids=[who,'witches'];
function ready(){
 let s=g.initial(ids,mode,3);while(s.setup)s=g.dispatch(s,g.options(s)[0].cmd);return s;
}
function board(pieces){
 const s=ready();s.board=s.board.map(h=>({...h,building:pieces[h.id]||null,owner:pieces[h.id]?who:null,terrain:pieces[h.id]?'lakes':h.terrain}));
 return s;
}
test('v18 Mermaids are the final classic seat, use blue exclusively, and use original shipping costs and printed awards',()=>{
 assert.equal(g.classicSeats.length,14);const start=g.initial(ids,mode,0);assert.equal(start.players[who].shipping,1);assert.equal(start.players[who].vp,20);
 assert.equal(JSON.parse(g.encode(start)).version,18);assert.deepEqual(g.decode(g.encode(start)),start);
 assert.throws(()=>g.initial([who,'lakes'],mode,0));assert.throws(()=>g.initial(ids,'classic-base-five'));
 for(const ship of [1,2,3,4,5]){
  let s=board({A4:'trading-post'});const vp=s.players[who].vp;s.players[who]={...s.players[who],priests:2,coins:20,workers:8,shipping:ship};
  const opt=g.shippingOption(s);assert.equal(opt.legal,ship<5);
  if(ship<5){assert.equal(opt.vp,ship+1);const n=g.dispatch(s,opt.cmd);assert.equal(n.players[who].vp,vp+ship+1);assert.equal(n.players[who].coins,16);}
  const fort=g.dispatch(s,{type:'stronghold',id:'A4'});assert.equal(fort.players[who].shipping,Math.min(5,ship+1));
  assert.equal(fort.players[who].priests,2);assert.equal(fort.players[who].vp,vp+(ship<5?ship+1:0));assert.equal(fort.players[who].coins,14);
 }
});
test('voluntary river-town awards key and current tile, then returns to the original action/after window; river is never a structure',()=>{
 for(const phase of ['action','after']){
  let s=board({A3:'temple',A4:'dwelling',B1:'temple',C3:'trading-post'});
  s={...s,phase,roundTiles:['round-town-earth',...s.roundTiles.slice(1)]};
  const before=s.players[who].vp,cmd={type:'river-town',id:'B2'};
  assert.ok(g.options(s).some(o=>o.cell==='B2'&&o.cmd.type==='river-town'));s=g.dispatch(s,cmd);
  assert.equal(s.phase,'town');assert.equal(s.players[who].keys,1);assert.equal(s.players[who].vp,before+5);
  assert.equal(s.towns[0].river,'B2');assert.equal(s.board.find(h=>h.id==='B2').owner,null);
  assert.throws(()=>g.dispatch(s,cmd));s=g.dispatch(s,{type:'town',id:'town-coins'});
  assert.equal(s.phase,phase);assert.equal(s.active,who);assert.ok(!g.options(s).some(o=>o.cmd.type==='river-town'));
  if(phase==='after'){s=g.dispatch(s,{type:'finish'});assert.equal(s.active,'witches');}
 }
});
test('building action opens a post-action declaration only when needed; alternative skip changes seat and ordinary turns stay intact',()=>{
 const old=board({A3:'temple',A4:'dwelling',B1:'temple',C3:'dwelling'});
 let s=g.dispatch(old,{type:'upgrade',id:'C3'});assert.equal(s.phase,'after');assert.equal(s.active,who);
 assert.ok(g.options(s).some(o=>o.cmd.type==='river-town'&&o.cell==='B2'));
 assert.equal(g.dispatch(s,{type:'finish'}).active,'witches');s=g.dispatch(s,{type:'river-town',id:'B2'});
 s=g.dispatch(s,g.options(s).find(o=>o.cmd.type==='town').cmd);assert.equal(s.phase,'after');
});
test('a live three-seat table declares a river town, restores simultaneous rewards and replays the whole game',()=>{
 let s=g.initial([who,'alchemists','halflings'],mode,6),river=null;
 while(s.phase!=='done'&&s.actions.length<350){
  const cmd=g.computer(s,'standard');
  if(cmd.type==='river-town'){river=cmd.id;assert.deepEqual(g.decode(g.encode(s)),s);}
  s=g.dispatch(s,cmd);
  if(cmd.type==='river-town'){assert.equal(s.phase,'town');assert.deepEqual(g.decode(g.encode(s)),s);}
 }
 assert.equal(s.phase,'done');assert.ok(river);assert.ok(s.towns.some(t=>t.owner===who&&t.river===river&&t.tile));
 assert.deepEqual(g.decode(g.encode(s)),s);
 const save=JSON.parse(g.encode(s));save.version=17;assert.throws(()=>g.decode(JSON.stringify(save)));
});
