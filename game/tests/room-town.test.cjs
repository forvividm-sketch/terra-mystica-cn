'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path');
const game=require('../slices/frontier-v2/model.js');
const {startRoom}=require('../lan/host.cjs');

test('town claim waits for a passed neighbor; seat recovery and duplicate requests cannot double the reward',async t=>{
  const room=await startRoom({bind:'127.0.0.1',port:0,gameRoot:path.resolve(__dirname,'..'),model:game});
  t.after(()=>room.close());
  const origin=new URL(room.localUrl).origin;
  function client(){
    let token,cookie;
    return {closeTab(){token=null;},async request(route,body,status=200){
      const headers={'content-type':'application/json',origin};
      if(token)headers.authorization='Bearer '+token;
      if(cookie)headers.cookie=cookie;
      const r=await fetch(new URL('api/'+route,room.localUrl),{method:body?'POST':'GET',headers,body:body&&JSON.stringify(body)});
      assert.equal(r.status,status,route);
      const pair=r.headers.get('set-cookie');if(pair)cookie=pair.split(';',1)[0];
      const data=await r.json();if(data.token)token=data.token;
      return data;
    }};
  }
  const host=client(),guest=client();
  const hello=await host.request('host',{});
  const joined=await guest.request('join',{code:hello.code,seat:'engineers'});
  const cfg=await host.request('config',{revision:joined.revision,seat:'desert',mode:'closed'});
  let table=await host.request('start',{revision:cfg.revision});
  const act=async(client,cmd)=>{table=await client.request('action',{revision:table.revision,cmd});};
  const refuse=(client,cmd,status)=>client.request('action',{revision:table.revision,cmd},status);
  async function same(){
    const snapshot=await guest.request('state');
    assert.equal(snapshot.revision,table.revision);
    assert.deepEqual(snapshot.state,table.state);
  }
  const decline={type:'leech',accept:false},tile={type:'town',id:'town-coins'};
  await act(host,{type:'build',id:'B3'});await act(guest,{type:'pass'});
  await act(host,{type:'build',id:'C4'});await act(guest,decline);
  await act(host,{type:'upgrade',id:'B3'});await act(host,{type:'upgrade',id:'C4',after:true});
  assert.equal(table.state.phase,'offer');
  assert.equal(game.actor(table.state),'engineers');
  await refuse(host,tile,403);await refuse(guest,tile,400);await same();
  await act(guest,decline);
  assert.equal(table.state.phase,'town');assert.equal(game.actor(table.state),'witches');
  const prior=table;
  host.closeTab();await host.request('state',undefined,401);
  assert.equal((await host.request('info')).recoverSeat,'witches');
  const recovered=await host.request('recover',{});
  assert.deepEqual(recovered.state,prior.state);
  assert.equal(recovered.revision,prior.revision);
  await refuse(guest,tile,403);await refuse(host,{type:'finish'},400);
  await refuse(host,{...tile,coins:100},400);await refuse(host,{type:'town',id:'missing'},400);
  await same();await act(host,tile);
  assert.equal(table.state.phase,'after');
  assert.equal(table.state.players.witches.coins,6);
  assert.equal(table.state.players.witches.vp,36);
  assert.equal(table.state.actions.filter(c=>c.type==='town').length,1);
  await host.request('action',{revision:prior.revision,cmd:tile},409);
  await refuse(host,tile,400);await same();
  await act(host,{type:'convert',id:'worker-coin'});await act(host,{type:'finish'});
  const a=await host.request('state');assert.deepEqual(a.state,table.state);
  await same();
  assert.deepEqual(game.decode(game.encode(table.state)),table.state);
});
