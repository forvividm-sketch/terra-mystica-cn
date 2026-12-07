'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const g=require('../slices/frontier-v2/model.js');
const pass={type:'pass'},decline={type:'leech',accept:false},double={type:'double-turn'},finish={type:'finish'};
const fort=id=>({type:'stronghold',id}), storm=(id,build=false)=>({type:'sandstorm',id,build});
const freePost=id=>({type:'swarm-trade',id});
const hex=(id,q,r,owner,building)=>({id,q,r,owner,building,terrain:g.factions[owner].terrain});
const land=(id,q,r,terrain)=>({id,q,r,owner:null,building:null,terrain});
function scenario(id,...board){
  const s=g.initial([id,'witches']);s.board=board;s.bridges=[];s.bridgeSites=[];return s;
}
const at=(s,id)=>s.board.find(c=>c.id===id);

for(const [id,coins,workers,incomePower,incomeWorkers] of [
  ['desert',8,4,2,0],['lakes',8,5,4,0],['wasteland',4,4,0,2]
])test(id+' builds a single stronghold at its faction cost and replaces the exposed trading income',()=>{
  const s=scenario(id,hex('P',0,0,id,'trading-post'),hex('F',4,0,id,'trading-post'));
  const none=scenario(id,hex('F',4,0,id,'trading-post')), base=g.income(none,id);
  const n=g.dispatch(s,fort('P')), p=n.players[id],inc=g.income(n,id);
  assert.equal(at(n,'P').building,'stronghold');assert.deepEqual(p.favors,[]);
  assert.deepEqual([p.coins,p.workers],[s.players[id].coins-coins,s.players[id].workers-workers]);
  assert.deepEqual(inc,{...base,power:base.power+incomePower,workers:base.workers+incomeWorkers});
  const another=g.dispatch(n,pass);Object.assign(another.players[id],{coins:20,workers:10});
  assert.throws(()=>g.dispatch(another,fort('F')));
  for(const [c,w] of [[coins-1,workers],[coins,workers-1]]){
    const short=structuredClone(s);Object.assign(short.players[id],{coins:c,workers:w});assert.throws(()=>g.dispatch(short,fort('P')));
  }
});

test('Sandstorm transforms only actual neighboring non-desert empty land; bridges and shipping do not extend it',()=>{
  const s=scenario('desert',hex('S',0,0,'desert','stronghold'),land('a',1,0,'forest'),land('r',0,1,'river'),
    land('far',0,2,'mountains'),land('home',-1,0,'desert'),hex('e',1,1,'witches','temple'));
  s.bridges=[{owner:'desert',a:'S',b:'far'}];s.players.desert.shipping=3;
  for(const id of ['r','far','home','e','S'])assert.throws(()=>g.dispatch(s,storm(id)));
  const n=g.dispatch(s,storm('a'));assert.equal(at(n,'a').terrain,'desert');assert.equal(at(n,'a').building,null);
  assert.equal(n.phase,'action');assert.equal(g.actor(n),'witches');assert.equal(n.players.desert.vp,s.players.desert.vp);
  assert.deepEqual([n.players.desert.coins,n.players.desert.workers],[s.players.desert.coins,s.players.desert.workers]);
  assert.throws(()=>g.dispatch(g.dispatch(n,pass),storm('a',true)));
});
test('a dwelling added by Sandstorm pays its normal price, triggers a real leech and earns the round and favor bonuses',()=>{
  const s=scenario('desert',hex('S',0,0,'desert','stronghold'),land('a',1,0,'mountains'),land('b',-1,0,'lakes'),hex('e',2,0,'witches','temple'));
  s.round=2;s.players.desert.favors=['favor-earth-1'];
  const short=structuredClone(s);Object.assign(short.players.desert,{workers:0,coins:0});
  assert.throws(()=>g.dispatch(short,storm('a',true)));assert.equal(g.dispatch(short,storm('a')).phase,'action');
  const n=g.dispatch(s,{...storm('a',true),after:true}),p=n.players.desert;
  assert.deepEqual([p.coins,p.workers,p.vp],[s.players.desert.coins-2,s.players.desert.workers-1,s.players.desert.vp+4]);
  assert.equal(at(n,'a').building,'dwelling');assert.equal(n.offer.to,'witches');assert.equal(n.offer.amount,2);
  const after=g.dispatch(n,decline);assert.equal(after.phase,'after');
  const back=g.dispatch(g.dispatch(after,finish),pass);assert.throws(()=>g.dispatch(back,storm('b')));
});
test('free Swarmlings upgrade uses real pieces, scores round and water favor, and applies town and leech benefits',()=>{
  const s=scenario('lakes',hex('S',0,0,'lakes','stronghold'),hex('A',1,0,'lakes','dwelling'),
    hex('B',2,0,'lakes','dwelling'),hex('C',3,0,'lakes','dwelling'),hex('W',2,-1,'witches','temple'));
  Object.assign(s.players.lakes,{coins:0,workers:0,favors:['favor-water-1']});
  const n=g.dispatch(s,freePost('A'));assert.equal(at(n,'A').building,'trading-post');
  assert.deepEqual([n.players.lakes.coins,n.players.lakes.workers,n.players.lakes.vp],[0,3,s.players.lakes.vp+6]);
  assert.equal(n.offer.to,'witches');assert.equal(n.players.lakes.keys,1);assert.equal(n.towns.length,1);
  const town=g.dispatch(n,decline);assert.equal(town.phase,'town');
  const own=g.dispatch(g.dispatch(town,{type:'town',id:'town-coins'}),pass);assert.throws(()=>g.dispatch(own,freePost('B')));
  const full=structuredClone(s);for(let i=0;i<4;i++)full.board.push(hex('T'+i,9+3*i,3,'lakes','trading-post'));
  assert.throws(()=>g.dispatch(full,freePost('A')));
});
test('Chaos resolves leech, its two favors, and its after-exchange before taking the second main action',()=>{
  const s=scenario('wasteland',hex('S',0,0,'wasteland','stronghold'),hex('P',2,0,'wasteland','trading-post'),hex('W',3,0,'witches','temple'));
  let n=g.dispatch(s,double);assert.throws(()=>g.dispatch(n,double));
  n=g.dispatch(n,{type:'convert',id:'worker-coin'});
  n=g.dispatch(n,{type:'temple',id:'P',after:true});
  assert.equal(n.phase,'offer');assert.equal(g.actor(n),'witches');
  assert.throws(()=>g.dispatch(n,pass));n=g.dispatch(n,decline);
  for(const id of ['favor-earth-1','favor-water-1']){
    assert.equal(n.phase,'favor');n=g.dispatch(n,{type:'favor',id});
  }
  assert.equal(n.phase,'after');n=g.dispatch(n,{type:'convert',id:'worker-coin'});n=g.dispatch(n,finish);
  assert.equal(g.actor(n),'wasteland');assert.equal(n.phase,'action');
  n=g.dispatch(n,pass);assert.equal(n.players.wasteland.passed,true);assert.equal(g.actor(n),'witches');
});
test('two consecutive concrete actions are counted once each; the next faction then gets its turn',()=>{
  const s=scenario('wasteland',hex('S',0,0,'wasteland','stronghold'),land('A',1,0,'wasteland'),land('B',2,0,'wasteland'));
  let n=g.dispatch(s,double);n=g.dispatch(n,{type:'build',id:'A'});assert.equal(g.actor(n),'wasteland');
  n=g.dispatch(n,{type:'build',id:'B'});assert.equal(g.actor(n),'witches');
  const own=g.dispatch(n,pass);assert.throws(()=>g.dispatch(own,double));
  const fresh=g.dispatch(own,pass);assert.equal(fresh.round,2);
  const back=g.dispatch(fresh,pass);assert.equal(g.actor(back),'wasteland');assert.ok(g.options(back).some(o=>o.cmd.type==='double-turn'));
});
test('a town tile is claimed before the second Chaos action',()=>{
  const s=scenario('wasteland',hex('S',0,0,'wasteland','stronghold'),hex('P',1,0,'wasteland','trading-post'),
    hex('A',2,0,'wasteland','dwelling'),land('B',3,0,'wasteland'));
  const n=g.dispatch(g.dispatch(s,double),{type:'build',id:'B'});
  assert.equal(n.phase,'town');assert.throws(()=>g.dispatch(n,pass));
  const paid=g.dispatch(n,{type:'town',id:'town-coins'});assert.equal(g.actor(paid),'wasteland');
  assert.equal(paid.phase,'action');assert.equal(g.dispatch(paid,pass).active,'witches');
});
test('a double cannot be committed or left with no legal non-pass first action',()=>{
  const s=scenario('wasteland',hex('S',0,0,'wasteland','stronghold'),land('A',1,0,'wasteland'));
  Object.assign(s.players.wasteland,{bowls:[12,0,0],coins:2,workers:0,priests:0});
  assert.throws(()=>g.dispatch(s,double));
  s.players.wasteland.workers=1;
  const n=g.dispatch(s,double);assert.throws(()=>g.dispatch(n,pass));assert.throws(()=>g.dispatch(n,finish));
  assert.throws(()=>g.dispatch(n,{type:'convert',id:'worker-coin'}));
  assert.equal(g.dispatch(n,{type:'build',id:'A'}).active,'wasteland');
});
test('v12 saves replay both halves and the post-exchange; v11 cannot upgrade or activate the new strongholds',()=>{
  const order=['wasteland','witches'];let s=g.initial(order);const history=[];
  const first={type:'upgrade',id:'C5'}, fortress=fort('C5');
  for(const cmd of [first,pass,fortress,double,{type:'power',id:'workers',after:true},finish,pass]){
    s=g.dispatch(s,cmd);history.push(s);
    assert.equal(JSON.parse(g.encode(s)).version,12);assert.deepEqual(g.decode(g.encode(s)),s);
    assert.deepEqual(s.actions.reduce((a,c)=>g.dispatch(a,c),g.replayStart(s)),s);
  }
  assert.equal(history[4].phase,'after');assert.equal(history[5].active,'wasteland');
  const orig=JSON.parse(g.encode(history[1]));orig.version=11;
  const old=g.decode(JSON.stringify(orig));assert.throws(()=>g.dispatch(old,fortress));
  for(const cmd of [fortress,double,freePost('C5'),storm('C5')])
    assert.throws(()=>g.decode(JSON.stringify({...orig,actions:[...orig.actions,cmd]})));
});
