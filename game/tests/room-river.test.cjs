'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path');
const {existsSync}=require('node:fs');
const model=require('../slices/frontier-v2/model.js');
const {startRoom}=require('../lan/host.cjs');
const root=[path.join(__dirname,'..'),path.resolve('game')].find(p=>existsSync(path.join(p,'assets/classic-v1.0.1/catalog.js')));

test('two human seats see the same bridge, cross-river build and atomic double dig',async t=>{
  const room=await startRoom({bind:'127.0.0.1',port:0,gameRoot:root,model});
  t.after(()=>room.close());
  async function request(route,body,token,status=200) {
    const r=await fetch(new URL('api/'+route,room.localUrl),{
      method:body?'POST':'GET',headers:{'content-type':'application/json',...(token?{authorization:'Bearer '+token}:{})},
      body:body?JSON.stringify(body):undefined
    });
    assert.equal(r.status,status,route);
    return r.json();
  }
  const host=await request('host',{}), guest=await request('join',{code:host.code,seat:'engineers'});
  const configured=await request('config',{revision:guest.revision,seat:'desert',mode:'closed'},host.token);
  let frame=await request('start',{revision:configured.revision},host.token);
  const move=async(token,cmd)=>{frame=await request('action',{revision:frame.revision,cmd},token);};
  await move(host.token,{type:'build',id:'B3'});
  await move(guest.token,{type:'pass'});
  const original=frame;
  const bridge=model.plans(frame.state,'bridge').find(p=>[p.cmd.a,p.cmd.b].includes('A5') && [p.cmd.a,p.cmd.b].includes('B3')).cmd;
  await request('action',{revision:frame.revision,cmd:bridge},guest.token,403);
  await request('action',{revision:frame.revision,cmd:{...bridge,b:'Z99'}},host.token,400);
  assert.deepEqual((await request('state',undefined,host.token)).state,original.state);
  await move(host.token,bridge);
  await request('action',{revision:original.revision,cmd:bridge},host.token,409);
  const other=await request('state',undefined,guest.token);
  assert.equal(frame.state.bridges.length,1);
  assert.deepEqual(other.state,frame.state);
  assert.ok(!model.options(original.state).some(p=>p.cmd.type==='build' && p.cmd.id==='A5'));
  await move(host.token,{type:'build',id:'A5'});
  await move(host.token,{type:'pass'});
  assert.equal(model.actor(frame.state),'engineers');
  assert.equal(frame.state.bridges.length,1); assert.equal(frame.state.usedPower.bridge,undefined);
  const two=model.plans(frame.state,'double-spade').find(p=>p.cmd.build && p.cmd.second);
  assert.ok(two,'An engineer can place a dwelling and use the other spade');
  const before=frame;
  await request('action',{revision:before.revision,cmd:{...two.cmd,second:two.cmd.cell}},guest.token,400);
  assert.deepEqual((await request('state',undefined,host.token)).state,before.state);
  await move(guest.token,two.cmd);
  const read=await request('state',undefined,host.token);
  assert.equal(read.state.usedPower['double-spade'],'engineers');
  assert.equal(read.state.board.find(x=>x.id===two.cmd.cell).owner,'engineers');
  const second=read.state.board.find(x=>x.id===two.cmd.second);
  assert.equal(second.terrain,two.cmd.secondTerrain);assert.equal(second.owner,null);
  assert.deepEqual(model.decode(model.encode(read.state)),read.state);
});
