'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),{startRoom}=require('./host.cjs');
for(const mixed of [false,true])test('Merchants LAN validates mode, settings, active seat and disclosed deal: '+(mixed?'with Fire & Ice':'classic factions'),async t=>{
  const room=await startRoom({bind:'127.0.0.1',port:0});t.after(()=>room.close());
  async function request(route,data,token){
    const r=await fetch(new URL('api/'+route,room.localUrl),{method:data?'POST':'GET',headers:{'content-type':'application/json',...(token?{authorization:'Bearer '+token}:{})},body:data&&JSON.stringify(data)});
    return {status:r.status,...await r.json()};
  }
  let h=await request('host',{});const ht=h.token,scenario=mixed?'fire-ice-merchants':'merchants';
  assert.ok(h.scenarios.includes(scenario));
  const g=await request('join',{code:h.code,seat:'engineers'}),gt=g.token;
  let snapshot=await request('config',{revision:g.revision,seat:'wasteland',mode:'ai.easy'},ht);
  snapshot=await request('config',{revision:snapshot.revision,seat:'lakes',mode:'ai.standard'},ht);
  const settings={map:mixed?'fjords':'lakes',final:'trade-markers',variableOrder:mixed};
  const start={revision:snapshot.revision,seed:19,scenario,settings,draft:true};
  assert.equal((await request('start',start,gt)).status,403);
  assert.equal((await request('start',{...start,settings:{...settings,map:'unknown'}},ht)).status,400);
  assert.equal((await request('start',{...start,settings:{...settings,ships:{}}},ht)).status,400);
  h=await request('start',start,ht);assert.equal(h.status,200);assert.equal(h.draft.scenario,scenario);
  assert.equal(h.draft.available.length,mixed?20:14);
  assert.ok(h.draft.deal.roundTiles.every(id=>id.startsWith('ms-r')));
  const faction=mixed?'yetis':'dwarves',pick={revision:h.revision,faction,...(mixed?{terrain:'forest'}:{})};
  assert.equal((await request('pick-faction',pick,gt)).status,403);
  const old=h.revision;h=await request('pick-faction',pick,ht);assert.equal(h.status,200);
  assert.equal((await request('pick-faction',{revision:old,faction:'cultists'},gt)).status,409);
  const seen=await request('state',undefined,gt);assert.deepEqual(seen.draft,h.draft);
  const deal=h.draft.deal;
  const r=await request('pick-faction',{revision:h.revision,faction:'cultists'},gt);
  assert.equal(r.status,200);assert.equal(r.playingAs,'cultists');assert.equal(r.state.order.length,5);
  assert.equal(r.state.scenario,scenario);assert.deepEqual(r.state.roundTiles,deal.roundTiles);assert.deepEqual(r.state.bonus.pool,deal.bonusPool);
  assert.equal(r.state.fireIce.map,settings.map);assert.ok(r.state.fleet);
  assert.deepEqual((await request('state',undefined,ht)).state,r.state);
  for(const id of ['merchants-map','merchants-components','merchants-fleet']){
    assert.equal((await fetch(new URL('slices/frontier-v2/'+id+'.js',room.localUrl))).status,200);
  }
});
