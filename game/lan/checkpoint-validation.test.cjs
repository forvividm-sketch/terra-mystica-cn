'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {validateCheckpoint}=require('./host.cjs'),game=require('../slices/frontier-v2/model.js');
const seats=game.seats.map((id,i)=>({id,mode:['host','human','ai.hard','closed','closed'][i]}));
const lobby=()=>({format:1,revision:9,seats:structuredClone(seats),game:null,draft:null,lineup:null});
test('offline validation runs the host restore rules without mutating the source',()=>{
  const checkpoint=lobby(),s=game.initial(seats.slice(0,3).map(s=>s.id));
  checkpoint.game=game.encode(game.dispatch(s,{type:'build',id:'C4'},'witches'));
  const before=structuredClone(checkpoint);
  assert.equal(validateCheckpoint(checkpoint),true);
  assert.deepEqual(checkpoint,before);
});
test('offline validation rejects mismatched ownership and unexpected checkpoint fields',()=>{
  const p=lobby(),ids=seats.slice(0,3).map(seat=>seat.id);
  assert.equal(validateCheckpoint(p),true);
  assert.throws(()=>validateCheckpoint({...p,resumeCodes:{}}));
  assert.throws(()=>validateCheckpoint({...p,seats:p.seats.map(s=>({...s,token:'not-a-room-field'}))}));
  const state=game.dispatch(game.initial(ids),{type:'build',id:'C4'},'witches');
  assert.throws(()=>validateCheckpoint({...p,game:game.encode(state),lineup:{witches:'witches',engineers:'desert',desert:'engineers'}}));
  assert.throws(()=>validateCheckpoint({...p,draft:{order:ids,active:'engineers'}}));
});
