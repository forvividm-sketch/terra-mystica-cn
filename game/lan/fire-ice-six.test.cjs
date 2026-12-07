'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {startRoom}=require('./host.cjs');
const game=require('../slices/frontier-v2/model.js'),auction=require('../slices/frontier-v2/fire-ice-auction.js');

test('five-seat Fire & Ice auction and six rounds via HTTP survive mid-game seat recovery',async t=>{
  const room=await startRoom({bind:'127.0.0.1',port:0});t.after(()=>room.close());
  const origin=new URL(room.localUrl).origin;
  function client(){
    let auth='',cookie='';
    return {
      forget(){auth='';},
      async request(method,data,status=200){
        const res=await fetch(origin+'/api/'+method,{method:data===undefined?'GET':'POST',headers:{
          origin,'content-type':'application/json',...(auth?{authorization:'Bearer '+auth}:{}),...(cookie?{cookie}:{})},
          body:data===undefined?undefined:JSON.stringify(data)});
        cookie=res.headers.get('set-cookie')?.split(';')[0]||cookie;
        const body=await res.json();assert.equal(res.status,status,method+': '+(body.error||''));
        if(body.token)auth=body.token;
        return body;
      }
    };
  }
  const host=client(),second=client(),third=client(),clients={witches:host,engineers:second,wasteland:third};
  let r=await host.request('host',{});const code=r.code;
  r=await host.request('config',{revision:r.revision,seat:'wasteland',mode:'open'});
  r=await host.request('config',{revision:r.revision,seat:'lakes',mode:'ai.easy'});
  await second.request('join',{seat:'engineers',code});
  r=await third.request('join',{seat:'wasteland',code});
  r=await host.request('start',{revision:r.revision,scenario:'fire-ice',auction:true,seed:2,edition:'v3',
    settings:{map:'fire-ice',final:'settlements',variableOrder:true}});
  const auctionVisits=new Set();
  while(r.draft){
    const a=r.draft.auction,seat=a.actor,c=clients[seat];assert.ok(c);auctionVisits.add(seat);
    assert.deepEqual(a.pool,['yetis','engineers','riverwalkers','mermaids','dragonlords']);
    const cmd=auction.computer(a,'standard'),body={revision:r.revision,cmd};
    if(auctionVisits.size===1 && a.actions.length<=2){
      await Object.values(clients).find(x=>x!==c).request('auction-action',body,403);
    }
    r=await c.request('auction-action',body);
  }
  assert.equal(auctionVisits.size,3);
  let s=r.state,settings=s.fireIce;
  const claims=auction.result(auction.replay(settings.auction.seats,s.seed,settings.auction.actions));
  assert.deepEqual(s.order,claims.order);assert.deepEqual(r.lineup,claims.lineup);
  for(const id of s.order)assert.equal(s.players[id].vp,40-claims.prices[id]);
  const seatOf=Object.fromEntries(Object.entries(claims.lineup).map(([seat,faction])=>[faction,seat]));
  const rounds=new Set(),requests={};let recovered=false,staleChecked=false;
  while(s.phase!=='done'){
    const actor=game.actor(s),slot=seatOf[actor],c=clients[slot];
    assert.ok(c,'AI should yield to an authenticated human');rounds.add(s.round);
    requests[slot]=(requests[slot]||0)+1;assert.ok(s.actions.length<1200,'game must make progress');
    const cmd=game.computer(s,slot==='engineers'?'easy':'standard');
    const body={revision:r.revision,cmd};
    if(!staleChecked){
      await Object.values(clients).find(x=>x!==c).request('action',body,403);
      r=await c.request('action',body);await c.request('action',body,409);staleChecked=true;
    }else r=await c.request('action',body);
    s=r.state;
    if(!recovered && s.round>=3){
      third.forget();await third.request('state',undefined,401);
      const back=await third.request('recover',{});
      assert.equal(back.seat,'wasteland');assert.equal(back.playingAs,claims.lineup.wasteland);
      assert.deepEqual(back.state,s);assert.equal(back.revision,r.revision);
      assert.deepEqual(JSON.parse(JSON.stringify(game.decode(game.encode(s)))),s);recovered=true;
    }
  }
  assert.equal(recovered,true);assert.deepEqual([...rounds],[1,2,3,4,5,6]);assert.equal(s.round,6);
  for(const k of Object.keys(clients))assert.ok(requests[k]>6);
  assert.ok(s.finalScore.winners.length>0);
  for(const id of s.order){
    const row=s.finalScore.seats[id];assert.equal(s.players[id].vp,row.total);assert.ok(Number.isInteger(row.fireIce));
  }
  const encoded=game.encode(s);
  assert.deepEqual(JSON.parse(JSON.stringify(game.decode(encoded))),s);
  for(const [seat,c] of Object.entries(clients)){
    const end=await c.request('state');
    assert.equal(end.seat,seat);assert.equal(end.playingAs,claims.lineup[seat]);
    assert.deepEqual(end.state,s);assert.equal(end.revision,r.revision);
  }
  t.diagnostic('5 seats, 3 HTTP human clients, 2 host-driven AI; '+s.actions.length+' game decisions, '+
    settings.auction.actions.length+' bids/passes/choices; final totals '+s.order.map(id=>id+' '+s.players[id].vp).join(', '));
});
