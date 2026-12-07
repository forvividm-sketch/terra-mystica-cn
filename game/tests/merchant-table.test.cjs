const test=require('node:test'),assert=require('node:assert/strict');
const game=require('../slices/frontier-v2/model.js');
for(const mode of ['merchants','fire-ice-merchants'])test(mode+' setup, port before scrolls, actor authority and deterministic replay',()=>{
  let s=game.initial(mode==='merchants'?['witches','dwarves']:['yetis','mermaids'],mode,123,'v3',{map:'original',final:'trade-markers'});
  assert.equal(s.roundTiles.length,6);
  let docked=false;
  for(let i=0;i<32 && s.setup;i++){
    const rows=game.mapOptions(s);assert.ok(rows.length,s.phase);
    const row=s.phase==='setup-dwelling'?(rows.find(o=>{const h=s.board.find(x=>x.id===o.cell);
      return s.board.some(r=>r.terrain==='river'&&Math.max(Math.abs(h.q-r.q),Math.abs(h.r-r.r),Math.abs(h.q+h.r-r.q-r.r))===1);})||rows[0]):rows[0];
    if(s.phase==='sea-dock'){docked=true;assert.ok(Object.values(s.bonus.held).every(x=>x===null));}
    assert.throws(()=>game.dispatch(s,row.cmd,'absent'));
    s=game.dispatch(s,row.cmd);
  }
  assert.ok(docked);assert.equal(s.setup,null);assert.equal(JSON.parse(game.encode(s)).version,21);
  assert.deepEqual(game.decode(game.encode(s)),s);
});
test('old maps, deck and archive remain isolated from merchants',()=>{
  const s=game.initial(['witches','engineers'],'fire-ice',123,'v3');
  assert.equal(s.fleet,undefined);assert.equal(JSON.parse(game.encode(s)).version,20);
  assert.throws(()=>game.initial(['witches','yetis'],'merchants',10));
  assert.throws(()=>game.initial(['witches','engineers'],'fire-ice',10,'v3',{final:'trade-markers'}));
  assert.deepEqual(game.decode(game.encode(s)),s);
});
