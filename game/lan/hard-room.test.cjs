'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),{startRoom}=require('./host.cjs');
const model=require('../slices/frontier-v2/model.js');
for(const legacy of [true,false])test('LAN difficulty negotiation and dispatch use the seated bot, legacy='+legacy,async t=>{
  const calls=[],engine={...model,difficulties:legacy?undefined:['easy','standard','hard'],computer(s,level){calls.push([model.actor(s),level]);return model.computer(s,level);}};
  const room=await startRoom({bind:'127.0.0.1',port:0,model:engine});t.after(()=>room.close());
  async function request(route,data,token){
    const r=await fetch(new URL('api/'+route,room.localUrl),{method:data?'POST':'GET',headers:{'content-type':'application/json',...(token?{authorization:'Bearer '+token}:{})},body:data&&JSON.stringify(data)});
    return {...await r.json(),status:r.status};
  }
  const h=await request('host',{}),ht=h.token,g=await request('join',{code:h.code,seat:'engineers'}),gt=g.token;
  assert.deepEqual((await request('info')).difficulties,legacy?['easy','standard']:['easy','standard','hard']);
  assert.ok(!h.scenarios.includes('solo-simpletons'));
  assert.equal((await request('start',{revision:g.revision,scenario:'solo-simpletons'},ht)).status,400);
  const change={revision:g.revision,seat:'desert',mode:'ai.hard'};
  assert.equal((await request('config',change,gt)).status,403);
  const cfg=await request('config',change,ht);if(legacy){assert.equal(cfg.status,400);return;}
  assert.equal(cfg.status,200);assert.deepEqual(cfg.difficulties,engine.difficulties);
  const full=await request('config',{revision:cfg.revision,seat:'wasteland',mode:'ai.easy'},ht);
  let p=await request('start',{revision:full.revision},ht);
  for(let i=0;calls.length<2&&i<20;i++){
    const who=model.actor(p.state),token=who==='witches'?ht:gt;
    const pass=model.options(p.state).find(o=>o.cmd.type==='pass');
    p=await request('action',{revision:p.revision,cmd:pass?.cmd||model.computer(p.state,'easy')},token);
    assert.equal(p.status,200);
  }
  assert.ok(calls.some(([seat,level])=>seat==='desert'&&level==='hard'));
  assert.ok(calls.some(([seat,level])=>seat==='wasteland'&&level==='easy'));
  assert.deepEqual((await request('state',undefined,gt)).state,p.state);
});
