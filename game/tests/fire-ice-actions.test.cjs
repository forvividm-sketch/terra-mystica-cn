'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),g=require('../slices/frontier-v2/model.js');
const cell=(q,r,terrain,owner=null,building=owner?'dwelling':null)=>({id:q+':'+r,q,r,terrain,owner,building});
function position(id,board){
  const ids=[id,'witches'],s=g.initial(ids,'fire-ice',5,'v3',{startTerrains:{[id]:'desert'}});
  delete s.fiSetup;s.setup=null;s.phase='action';s.active=id;s.board=board;s.bridgeSites=[];
  Object.assign(s.players[id],{coins:25,workers:15,priests:0,bowls:[0,6,6]});return s;
}
const get=(s,fn)=>{const opt=g.options(s).find(o=>fn(o.cmd));assert.ok(opt,'missing '+s.phase);return opt.cmd;};
test('Yeti public discount affects payment, not conversions; occupied public spaces require a stronghold',()=>{
  const id='yetis',s=position(id,[cell(0,0,'ice',id,'stronghold')]);s.usedPower.coins='witches';s.usedPower.bridge='witches';
  assert.equal(g.economy(s).find(o=>o.cmd.id==='power-priest').costText,'5 魔力');
  const a=g.dispatch(s,{type:'power',id:'coins'});assert.deepEqual(a.players[id].bowls,[3,6,3]);assert.equal(a.usedPower.coins,'witches');
  const slot=g.spatial(s).find(o=>o.id==='bridge');assert.equal(slot.legal,true);assert.equal(slot.price,2);
  const b=g.dispatch(s,{type:'spatial',id:'bridge',take:false});assert.deepEqual(b.players[id].bowls,[2,6,4]);
  assert.equal(g.economy({...s,board:[cell(0,0,'ice',id)]}).find(o=>o.cmd.id==='coins').legal,false);
});
test('ice costs one spade even on starting terrain and fire and ice cannot be transformed away',()=>{
  const id='yetis',s=position(id,[cell(0,0,'ice',id),cell(1,0,'desert'),cell(0,1,'volcano'),cell(-1,1,'ice')]);
  const cmd=get(s,c=>c.type==='transform'&&c.id==='1:0'&&c.terrain==='ice'&&c.build);
  const a=g.dispatch(s,cmd);assert.equal(s.players[id].workers-a.players[id].workers,s.players[id].digRate+1);
  assert.ok(!g.options(s).some(o=>o.cmd.type==='transform'&&['0:1','-1:1'].includes(o.cmd.id)));
  assert.ok(!g.plans(s,'double-spade').some(o=>o.cmd.cell==='0:1'||o.cmd.second==='0:1'));
});
test('volcano payments are permanent and not spades, including opponent home premium',()=>{
  const id='dragonlords',s=position(id,[cell(0,0,'volcano',id),cell(1,0,'forest'),cell(0,1,'desert')]);
  s.roundTiles[0]='round-spade-earth';
  const cmd=get(s,c=>c.type==='fi-volcano'&&c.id==='1:0'&&!c.build&&c.remove==='0,1,1');
  const n=g.dispatch(s,cmd);assert.deepEqual(n.players[id].bowls,[0,5,5]);assert.equal(n.players[id].vp,s.players[id].vp);
  assert.equal(n.board[1].terrain,'volcano');assert.throws(()=>g.dispatch(s,{...cmd,remove:'0,0,1'}));
  const plan=g.plans(s,'double-spade').find(o=>o.cmd.gain);const a=g.dispatch(s,plan.cmd);
  assert.deepEqual(a.players[id].bowls,[8,6,0]);assert.equal(a.players[id].vp,s.players[id].vp+4);
});
test('shapeshifters choose one token only after the final reply, and retain their original piece colour',()=>{
  const id='shapeshifters',s=position(id,[cell(0,0,'desert',id,'stronghold'),cell(1,0,'desert'),cell(2,0,'forest','witches')]);
  const n=g.dispatch(s,{type:'build',id:'1:0'});assert.equal(n.phase,'offer');
  const a=g.dispatch(n,{type:'leech',accept:true});assert.equal(a.phase,'fi-benefit');
  const b=g.dispatch(a,{type:'fi-token',take:true});assert.equal(b.players[id].vp,a.players[id].vp-1);assert.equal(b.players[id].bowls[2],7);
  const c=g.dispatch(s,get(s,c=>c.type==='fi-shift'&&c.spend===5));
  assert.equal(c.players[id].startingTerrain,'desert');assert.notEqual(c.players[id].currentTerrain,'desert');
});
test('Riverwalker priest conversion opens a choice even with empty free supply; land-only adjacency never builds',()=>{
  const id='riverwalkers',s=position(id,[cell(0,0,'desert',id),cell(1,0,'river'),cell(2,0,'forest'),cell(-1,0,'desert')]);
  s.players[id].priests=1;
  assert.ok(!g.options(s).some(o=>o.cmd.type==='build'&&o.cmd.id==='-1:0'));
  const a=g.dispatch(s,get(s,c=>c.type==='convert'&&c.id==='power-priest'));
  assert.equal(a.phase,'fi-choice');assert.equal(g.actor(a),id);assert.throws(()=>g.dispatch(a,{type:'pass'}));
  const b=g.dispatch(a,{type:'fi-unlock',terrain:'forest'});assert.equal(b.players[id].coins,23);assert.equal(b.players[id].priests,1);
  assert.equal(g.priestSupply(b,id),1);assert.equal(b.phase,'action');
  const n=g.dispatch(b,{type:'build',id:'2:0'});assert.equal(n.board[2].owner,id);
});
test('after all leeches a Shapeshifter may resolve the temple favor or token first',()=>{
  const id='shapeshifters',s=position(id,[cell(0,0,'desert',id,'trading-post'),cell(1,0,'forest','witches')]);
  const built=g.dispatch(s,{type:'temple',id:'0:0'});assert.equal(built.phase,'offer');
  const a=g.dispatch(built,{type:'leech',accept:true});
  const favor=get(a,c=>c.type==='favor'),token=get(a,c=>c.type==='fi-token'&&c.take);
  const left=g.dispatch(g.dispatch(a,favor),token),right=g.dispatch(g.dispatch(a,token),favor);
  assert.deepEqual(left.players[id],right.players[id]);assert.equal(left.active,'witches');assert.equal(right.active,'witches');
});
