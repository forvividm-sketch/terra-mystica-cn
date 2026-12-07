const test=require('node:test');
const assert=require('node:assert/strict');
const original=require('../slices/frontier-v2/classic-map.js');
const T=require('../slices/frontier-v2/towns.js');
const R=require('../slices/frontier-v2/classic-river-town.js');
const who='mermaids';
function geometry(board,bridges=[]){
  const g=new Map(board.map(h=>[h.id,board.filter(x=>Math.max(Math.abs(h.q-x.q),Math.abs(h.r-x.r),
    Math.abs(h.q+h.r-x.q-x.r))===1)]));
  const by=new Map(board.map(h=>[h.id,h]));
  for(const {a,b} of bridges){g.get(a).push(by.get(b));g.get(b).push(by.get(a));}
  return g;
}
function state(pieces){
  const board=original.board();
  for(const [id,building] of Object.entries(pieces)){
    Object.assign(board.find(h=>h.id===id),{owner:who,terrain:'lakes',building});
  }
  return {active:who,phase:'action',board,bridges:[],towns:[],players:{
    mermaids:{keys:0,favors:[],vp:25,workers:1,passed:false},witches:{}
  }};
}
const opts=s=>R.riverOptions(s,who,geometry);
const choose=(s,id)=>R.declare(s,who,id,geometry);
test('the original B2 channel touches three separate groups: a single voluntary town takes all three',()=>{
  const s=state({A3:'temple',A4:'dwelling',B1:'temple',C3:'trading-post'});
  const before=structuredClone(s);
  assert.deepEqual(opts(s).find(x=>x.river==='B2'),{river:'B2',cells:['A3','A4','B1','C3']});
  assert.deepEqual(s,before);
  const out=choose(s,'B2');
  assert.deepEqual(out.towns,[{owner:who,cells:['A3','A4','B1','C3'],tile:null,river:'B2'}]);
  assert.equal(out.players.mermaids.keys,1);assert.equal(out.players.mermaids.vp,25);
  assert.strictEqual(out.board,s.board);
  assert.deepEqual(out.board.find(h=>h.id==='B2'),before.board.find(h=>h.id==='B2'));
  assert.throws(()=>choose(out,'B2'));
});
test('a river counts as neither a fourth building nor a power point; a sanctuary or Fire 2 changes the actual threshold',()=>{
  const s=state({A3:'stronghold',B1:'temple',C3:'trading-post'});
  assert.equal(opts(s).length,0);
  s.board.find(h=>h.id==='A3').building='sanctuary';
  assert.ok(opts(s).some(x=>x.river==='B2'));
  s.board.find(h=>h.id==='C3').building='dwelling';
  assert.equal(opts(s).length,0);
  s.players.mermaids.favors=['favor-fire-2'];
  assert.ok(opts(s).some(x=>x.river==='B2'));
});
test('a later shore building expands the existing town, only in the town graph',()=>{
  let s=state({A3:'dwelling',A4:'trading-post',C3:'temple',D3:'temple'});
  s=choose(s,'B2');
  s.board=s.board.map(h=>h.id==='B1'?{...h,terrain:'lakes',owner:who,building:'dwelling'}:h);
  const direct=geometry(s.board,s.bridges),townGraph=R.townGraph(s,who,geometry);
  assert.ok(!direct.get('B1').some(h=>h.id==='A3'));
  assert.ok(townGraph.get('B1').some(h=>h.id==='A3'));
  const enlarged=T.reconcile(s,who,townGraph);
  assert.equal(enlarged.towns.length,1);
  assert.equal(enlarged.towns[0].river,'B2');assert.ok(enlarged.towns[0].cells.includes('B1'));
  assert.equal(enlarged.players[who].keys,1);
});
test('a marked neighboring river or an old land town blocks a new river town; an opponent town does not',()=>{
  const s=state({A3:'temple',A4:'dwelling',B1:'temple',C3:'trading-post'});
  s.towns=[{owner:who,river:'B3',cells:['I6'],tile:'town-power'}];
  assert.ok(!opts(s).some(x=>x.river==='B2'));
  s.towns=[{owner:who,cells:['C3'],tile:'town-power'}];
  assert.ok(!opts(s).some(x=>x.river==='B2'));
  s.towns=[{owner:'witches',cells:['A2'],tile:'town-power'}];
  assert.ok(opts(s).some(x=>x.river==='B2'));
});
test('no out-of-turn, post-pass, cleanup or exhausted-pool declarations',()=>{
  const s=state({A3:'sanctuary',B1:'temple',C3:'temple'});
  for(const phase of ['offer','cult-spade','setup-dwelling','done']){
    s.phase=phase;assert.equal(opts(s).length,0);
  }
  for(const phase of ['action','after','favor','town']){
    s.phase=phase;assert.ok(opts(s).length>0);
  }
  s.players.mermaids.passed=true;assert.equal(opts(s).length,0);
  s.players.mermaids.passed=false;s.active='witches';assert.equal(opts(s).length,0);
  s.active=who;s.towns=Array.from({length:10},()=>({owner:'witches',cells:[],tile:'town-power'}));
  assert.equal(opts(s).length,0);
});
test('a normal town connected by actual bridges cannot be re-declared as a river town',()=>{
  const s=state({A3:'temple',A4:'dwelling',B1:'temple',C3:'trading-post'});
  s.bridges=[{a:'A3',b:'C3',owner:who},{a:'B1',b:'C3',owner:who}];
  assert.equal(T.reconcile(s,who,geometry(s.board,s.bridges)).towns.length,1);
  assert.equal(opts(s).length,0);
});
test('when either side of a channel works, the owner decides both the turn and the precise river hex',()=>{
  const s=state({A3:'dwelling',A4:'trading-post',C3:'temple',D3:'temple'});
  const choices=opts(s).map(x=>x.river);
  assert.ok(choices.includes('B2') && choices.includes('B3'));
  const later={...s,round:2,phase:'after'};
  assert.deepEqual(opts(later),opts(s));
  const left=choose(s,'B2'),right=choose(later,'B3');
  assert.equal(left.towns[0].river,'B2');assert.equal(right.towns[0].river,'B3');
  assert.deepEqual(left.towns[0].cells,right.towns[0].cells);
  assert.equal(opts(left).length,0);assert.equal(opts(right).length,0);
});
