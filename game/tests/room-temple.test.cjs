'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path');
const model=require('../slices/frontier-v2/model.js');
const {startRoom}=require('../lan/host.cjs');

test('a temple pauses for a passed neighbor, then a recovered guest claims exactly one favor',async t=>{
  const room=await startRoom({bind:'127.0.0.1',port:0,gameRoot:path.join(__dirname,'..'),model});
  t.after(()=>room.close());
  const origin=new URL(room.localUrl).origin;
  function client() {
    let token,cookie;
    return {
      forgetToken(){token=undefined;},
      async call(route,body,status=200) {
        const headers={'content-type':'application/json',origin};
        if(token) headers.authorization='Bearer '+token;
        if(cookie) headers.cookie=cookie;
        const r=await fetch(new URL('api/'+route,room.localUrl),{method:body?'POST':'GET',headers,body:body&&JSON.stringify(body)});
        assert.equal(r.status,status,route);
        const pair=r.headers.get('set-cookie'); if(pair) cookie=pair.split(';')[0];
        const data=await r.json(); if(data.token) token=data.token;
        return data;
      }
    };
  }
  const host=client(),guest=client();
  const h=await host.call('host',{});
  const g=await guest.call('join',{code:h.code,seat:'engineers'});
  const cfg=await host.call('config',{revision:g.revision,seat:'desert',mode:'closed'});
  let f=await host.call('start',{revision:cfg.revision});
  const act=async(who,cmd)=>{f=await who.call('action',{revision:f.revision,cmd});};
  async function unchanged(expected) {
    const other=await host.call('state');
    assert.equal(other.revision,expected.revision);
    assert.deepEqual(other.state,expected.state);
  }
  await act(host,{type:'build',id:'C4'});
  await act(guest,{type:'leech',accept:true});
  await act(guest,{type:'upgrade',id:'D4'});
  await act(host,{type:'leech',accept:false});
  await act(host,{type:'pass'});
  const prior=f.state.players.engineers;
  await act(guest,{type:'temple',id:'D4',after:true});
  assert.equal(f.state.board.find(c=>c.id==='D4').building,'temple');
  assert.equal(f.state.players.engineers.coins,prior.coins-4);
  assert.equal(f.state.players.engineers.workers,prior.workers-1);
  assert.equal(f.state.phase,'offer');
  assert.equal(model.actor(f.state),'witches');
  const favor={type:'favor',id:'favor-water-2'};
  await guest.call('action',{revision:f.revision,cmd:favor},403);
  await host.call('action',{revision:f.revision,cmd:favor},400);
  await unchanged(f);
  await act(host,{type:'leech',accept:true});
  const waiting=f;
  assert.equal(waiting.state.phase,'favor');
  assert.equal(model.actor(waiting.state),'engineers');
  guest.forgetToken();
  await guest.call('state',undefined,401);
  assert.equal((await guest.call('info')).recoverSeat,'engineers');
  const recovered=await guest.call('recover',{});
  assert.equal(recovered.seat,'engineers');
  assert.deepEqual(recovered.state,waiting.state);
  await host.call('action',{revision:f.revision,cmd:favor},403);
  await guest.call('action',{revision:f.revision,cmd:{type:'favor',id:'unprinted'}},400);
  await guest.call('action',{revision:f.revision,cmd:{type:'finish'}},400);
  await unchanged(waiting);
  await act(guest,favor);
  assert.equal(f.state.phase,'after');
  await guest.call('action',{revision:waiting.revision,cmd:favor},409);
  await guest.call('action',{revision:f.revision,cmd:favor},400);
  await unchanged(f);
  assert.equal(f.state.actions.filter(c=>c.type==='favor').length,1);
  await act(guest,{type:'finish'});
  const other=await host.call('state');
  assert.deepEqual(other.state,f.state);
  assert.deepEqual(model.decode(model.encode(f.state)),f.state);
});
