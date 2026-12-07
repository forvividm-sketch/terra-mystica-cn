'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const {existsSync} = require('node:fs');
const model = require('../slices/frontier-v2/model.js');

const gameRoot = [path.resolve(__dirname,'..'),path.resolve(__dirname,'../../../game')]
  .find(dir=>existsSync(path.join(dir,'assets/classic-v1.0.1/manifest.json')));
const {startRoom} = require(path.join(gameRoot,'lan/host.cjs'));

test('three-seat HTTP room serializes free and shared actions, and restores a held turn',async t=>{
  const room = await startRoom({port:0,bind:'127.0.0.1',gameRoot,model});
  t.after(()=>room.close());
  async function request(route,payload,token) {
    const headers={};
    if (payload!==undefined) headers['content-type']='application/json';
    if (token) headers.authorization='Bearer '+token;
    const r=await fetch(new URL('api/'+route,room.localUrl),{
      method:payload===undefined?'GET':'POST',headers,body:JSON.stringify(payload)
    });
    return {status:r.status,data:await r.json()};
  }
  function success(reply) {assert.equal(reply.status,200);return reply.data;}
  const host=success(await request('host',{}));
  const guest=success(await request('join',{code:host.code,seat:'engineers'}));
  const tokens={witches:host.token,engineers:guest.token};
  const start=success(await request('start',{revision:guest.revision},tokens.witches));
  assert.deepEqual(start.state.order,['witches','engineers','desert']);
  assert.equal(start.seats.find(x=>x.id==='desert').mode,'ai.standard');
  const move=(rev,id,cmd)=>request('action',{revision:rev,cmd},tokens[id]);
  const read=async id=>success(await request('state',undefined,tokens[id]));
  const coin={type:'convert',id:'power-coin'}, worker={type:'convert',id:'worker-coin'};
  const shared={type:'power',id:'coins'};

  // Two clients claiming the same click must cycle one token and commit just one revision.
  const burst=await Promise.all([move(start.revision,'witches',coin),move(start.revision,'witches',coin)]);
  assert.deepEqual(burst.map(x=>x.status).sort(),[200,409]);
  let current=await read('witches');
  assert.equal(current.revision,start.revision+1);
  assert.equal(model.actor(current.state),'witches');
  assert.equal(current.state.players.witches.coins,start.state.players.witches.coins+1);
  assert.deepEqual(current.state.players.witches.bowls,[3,5,4]);
  assert.equal((await move(current.revision,'engineers',coin)).status,403);
  assert.equal((await request('action',{revision:current.revision,seat:'witches',cmd:coin},tokens.engineers)).status,400);
  assert.equal((await read('engineers')).revision,current.revision);

  const held=success(await move(current.revision,'witches',{...shared,after:true}));
  assert.equal(held.revision,current.revision+1);
  assert.equal(held.state.phase,'after');
  assert.equal(model.actor(held.state),'witches');
  assert.equal(held.state.usedPower.coins,'witches');
  assert.equal(held.state.players.witches.coins,start.state.players.witches.coins+8);
  assert.deepEqual(held.state.players.witches.bowls,[7,5,0]);
  const refresh=await read('engineers');
  assert.equal(refresh.revision,held.revision);
  assert.equal(model.actor(refresh.state),'witches');
  assert.equal((await move(held.revision,'engineers',{type:'finish'})).status,403);
  assert.equal((await move(held.revision,'witches',shared)).status,400);
  current=success(await move(held.revision,'witches',worker));
  assert.equal(current.state.phase,'after');
  assert.equal(current.revision,held.revision+1);
  assert.deepEqual((await read('witches')).state,current.state);
  current=success(await move(current.revision,'witches',{type:'finish'}));
  assert.equal(model.actor(current.state),'engineers');
  assert.equal((await move(current.revision,'engineers',shared)).status,400);
  assert.equal((await read('witches')).revision,current.revision);

  let decisions=0;
  while (current.state.round===1) {
    assert.ok(++decisions<100,'first round did not finish');
    const id=model.actor(current.state);
    assert.ok(Object.hasOwn(tokens,id),'the CPU yielded without resolving its own decision');
    const cmd=current.state.phase==='offer'?{type:'leech',accept:false}:
      current.state.phase==='after'?{type:'finish'}:{type:'pass'};
    current=success(await move(current.revision,id,cmd));
  }
  assert.equal(current.state.round,2);
  assert.equal(model.actor(current.state),'engineers','the first player to pass starts round two');
  assert.ok(!current.state.usedPower.coins);
  assert.ok(current.state.actions.length>decisions+4,'the server also recorded AI decisions');
  current=success(await move(current.revision,'engineers',{...shared,after:true}));
  assert.equal(current.state.usedPower.coins,'engineers');
  assert.equal(model.actor(current.state),'engineers');
  assert.equal((await move(current.revision,'witches',worker)).status,403);
  assert.deepEqual((await read('witches')).state,current.state);
  assert.deepEqual(model.decode(model.encode(current.state)),current.state);
});
