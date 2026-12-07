'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
const g=require('../slices/frontier-v2/model.js');
const fort=id=>({type:'stronghold',id}), flight=id=>({type:'witch-flight',id});
const pass={type:'pass'}, decline={type:'leech',accept:false};
const hex=(id,q,r,owner,building,terrain)=>({id,q,r,owner,building,terrain:terrain||g.factions[owner].terrain});
const empty=(id,q,r,terrain='forest')=>hex(id,q,r,null,null,terrain);
function post(id){
  const s=g.initial([id,id==='witches'?'engineers':'witches']);
  s.board=[hex('A',0,0,id,'trading-post'),hex('B',3,0,id,'trading-post')];
  return s;
}
for(const [id,workers] of [['witches',4],['engineers',3]])test(id+' upgrades one trading post at the printed price; income replaces the space, no favor',()=>{
  const s=post(id), initial=structuredClone(s), p=s.players[id], income=g.income(s,id);
  const n=g.dispatch(s,{...fort('A'),after:true}), upgraded=n.players[id], next=g.income(n,id);
  assert.deepEqual(s,initial);assert.equal(n.board[0].building,'stronghold');assert.equal(n.phase,'after');
  assert.deepEqual([upgraded.coins,upgraded.workers,upgraded.vp],[p.coins-6,p.workers-workers,p.vp]);
  assert.deepEqual([next.power,next.coins],[income.power+1,income.coins-2]);
  assert.deepEqual(upgraded.favors,[]);assert.equal(n.pendingFavor,null);
  let back=g.dispatch(g.dispatch(n,{type:'finish'}),pass);
  Object.assign(back.players[id],{coins:20,workers:8});assert.throws(()=>g.dispatch(back,fort('B')));
  for(const [coins,w] of [[5,workers],[6,workers-1]]){
    const poor=structuredClone(s);Object.assign(poor.players[id],{coins,workers:w});
    assert.throws(()=>g.dispatch(poor,fort('A')));
  }
});
test('v11 limits factions, and every version requires an owned trading post and the acting player',()=>{
  for(const id of ['lakes','desert','wasteland']){
    const old=g.decode(JSON.stringify({version:11,scenario:'frontier-two-rounds',order:[id,'witches'],actions:[]}));
    old.board=post(id).board;assert.throws(()=>g.dispatch(old,fort('A')));
  }
  const s=g.initial();
  for(const id of ['B2','C3','D3','B3'])assert.throws(()=>g.dispatch(s,fort(id)));
  assert.throws(()=>g.dispatch(post('witches'),fort('A'),'engineers'));
});
test('two adjacent strongholds charge their owners three power without creating a favor choice',()=>{
  const s=post('witches');s.board.push(hex('E',0,1,'engineers','trading-post'));
  const n=g.dispatch(s,fort('A'));assert.equal(n.offer.to,'engineers');assert.equal(n.offer.amount,2);
  const e=g.dispatch(g.dispatch(n,decline),fort('E'));
  assert.equal(e.offer.to,'witches');assert.equal(e.offer.amount,3);assert.equal(e.offer.cost,2);
  assert.equal(g.dispatch(e,decline).phase,'action');
});
test('a witches ride flies to a preexisting empty forest with zero resources and uses its own build site for leech',()=>{
  const start=post('witches');
  start.board.push(empty('F',8,0),empty('F2',8,2),empty('L',8,3,'lakes'),empty('R',8,4,'river'),hex('E',9,0,'engineers','temple'));
  assert.throws(()=>g.dispatch(start,flight('F')));
  const ready=g.dispatch(g.dispatch(start,fort('A')),pass);
  Object.assign(ready.players.witches,{coins:0,workers:0});
  for(const id of ['R','L','E','A','Z'])assert.throws(()=>g.dispatch(ready,flight(id)));
  assert.throws(()=>g.dispatch(ready,{type:'witch-flight',take:false}));
  const n=g.dispatch(ready,{...flight('F'),after:true});
  assert.equal(n.players.witches.coins,0);assert.equal(n.players.witches.workers,0);
  assert.equal(n.board.find(h=>h.id==='F').building,'dwelling');
  assert.equal(n.offer.to,'engineers');assert.equal(n.offer.amount,2);
  const after=g.dispatch(n,decline);assert.equal(after.phase,'after');
  const back=g.dispatch(after,{type:'finish'});assert.throws(()=>g.dispatch(back,flight('F2')));
  const nextRound=g.dispatch(back,pass);assert.equal(nextRound.round,2);
  const witches=g.dispatch(nextRound,pass);assert.equal(g.actor(witches),'witches');
  assert.equal(g.dispatch(witches,flight('F2')).players.witches.vp,witches.players.witches.vp+2);
});
test('witches ride cannot place a ninth dwelling or create a town remotely by flight alone',()=>{
  const s=post('witches');s.board[0].building='stronghold';s.board.push(empty('F',8,0));
  for(let i=0;i<8;i++)s.board.push(hex('W'+i,12+i*3,0,'witches','dwelling'));
  assert.throws(()=>g.dispatch(s,flight('F')));
  s.board.pop();const n=g.dispatch(s,flight('F'));
  assert.equal(n.towns.length,0);assert.equal(n.board.filter(h=>h.building==='dwelling').length,8);
});
test('a witches ride is a dwelling for round scoring, earth favor, town strength and the faction town bonus',()=>{
  const s=post('witches');s.round=2;s.players.witches.favors=['favor-earth-1'];
  s.board=[hex('S',0,0,'witches','stronghold'),hex('T',1,0,'witches','trading-post'),
    hex('W',2,0,'witches','dwelling'),empty('F',3,0)];
  const n=g.dispatch(s,flight('F'));assert.equal(n.phase,'town');assert.equal(n.towns.length,1);
  assert.equal(n.players.witches.vp,s.players.witches.vp+2+2+5);assert.equal(n.players.witches.keys,1);
});
test('engineers score each completed personal bridge when passing, at both passes including the final one',()=>{
  const s=post('engineers');
  s.board=[hex('A',0,0,'engineers','trading-post'),hex('B',2,0,'engineers','dwelling'),
    hex('C',0,2,'engineers','dwelling'),empty('F',3,1),hex('W',4,0,'witches','dwelling')];
  s.bridges=[{owner:'engineers',a:'A',b:'B'},{owner:'engineers',a:'B',b:'C'},
    {owner:'engineers',a:'A',b:'F'},{owner:'witches',a:'W',b:'B'},{owner:'witches',a:'A',b:'C'}];
  assert.equal(g.dispatch(s,pass).players.engineers.vp,s.players.engineers.vp);
  const built=g.dispatch(s,fort('A'));assert.equal(built.players.engineers.vp,s.players.engineers.vp);
  const ready=g.dispatch(built,pass);const round2=g.dispatch(ready,pass);
  assert.equal(round2.round,2);assert.equal(round2.players.engineers.vp,s.players.engineers.vp+6);
  const last=g.dispatch(g.dispatch(round2,pass),pass);
  assert.equal(last.phase,'done');assert.equal(last.players.engineers.vp,s.players.engineers.vp+12);
});
test('v11 flight and fortress reload and undo use the same rules; previous saves reject new commands',()=>{
  const s=g.decode(JSON.stringify({version:11,scenario:'frontier-two-rounds',order:['witches','engineers'],actions:[]}));
  const upgraded=g.dispatch(s,{type:'upgrade',id:'B2'}), wait=g.dispatch(upgraded,pass);
  const n=g.dispatch(wait,fort('B2')), after=g.dispatch(n,{...flight('A5'),after:true});
  const pack=JSON.parse(g.encode(after));assert.equal(pack.version,11);assert.equal(after.phase,'after');
  assert.deepEqual(g.decode(g.encode(after)),after);
  assert.deepEqual(n.actions.reduce((p,c)=>g.dispatch(p,c),g.replayStart(after)),n);
  for(let version=2;version<=10;version++)assert.throws(()=>g.decode(JSON.stringify({...pack,version})));
  const old=g.decode(JSON.stringify({...pack,version:10,actions:wait.actions}));
  assert.equal(JSON.parse(g.encode(old)).version,10);
  assert.ok(g.options(old).some(o=>o.cmd.type==='sanctuary'));
  assert.throws(()=>g.dispatch(old,fort('B2')));assert.throws(()=>g.dispatch(old,flight('A5')));
});
