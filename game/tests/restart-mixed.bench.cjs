'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {spawn}=require('node:child_process'),{createInterface}=require('node:readline');
const game=require('../slices/frontier-v2/model.js'),auction=require('../slices/frontier-v2/fire-ice-auction.js');
const hostScript=require.resolve('../lan/host.cjs');
async function main(){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'tm-lan-restart-match-')),file=path.join(dir,'room.json');
  const people=['witches','engineers','wasteland'],tokens={},rounds=new Set();
  let child,closed,url,snap,rooms=0,humanMoves=0,bids=0;
  async function launch(){
    child=spawn(process.execPath,[hostScript,'--bind','127.0.0.1','--port','0','--save-file',file],{stdio:['ignore','pipe','pipe'],windowsHide:true});
    closed=new Promise(resolve=>child.once('close',resolve));
    let stderr='';child.stderr.setEncoding('utf8').on('data',d=>{stderr+=d;});
    const lines=createInterface({input:child.stdout});
    url=await new Promise((resolve,reject)=>{
      const timeout=setTimeout(()=>reject(Error('房主进程未就绪')),15000);
      child.once('error',e=>{clearTimeout(timeout);reject(e);});
      closed.then(code=>{clearTimeout(timeout);reject(Error('房主退出 '+code+': '+stderr));});
      lines.on('line',line=>{const match=line.match(/http:\/\/127\.0\.0\.1:\d+\//);if(match){clearTimeout(timeout);resolve(match[0]);}});
    });
    rooms++;
  }
  async function stop(){if(!child)return;child.kill('SIGKILL');await closed;child=null;}
  async function api(route,data,seat,status=200){
    const r=await fetch(new URL('api/'+route,url),{method:data===undefined?'GET':'POST',
      headers:{origin:new URL(url).origin,'content-type':'application/json',...(tokens[seat]?{authorization:'Bearer '+tokens[seat]}:{})},
      body:data===undefined?undefined:JSON.stringify(data)});
    const ans=await r.json();assert.equal(r.status,status,route+': '+(ans.error||''));return ans;
  }
  async function restart(){
    const before=snap;
    await stop();await launch();
    assert.equal((await api('info')).hostClaimed,false);
    for(const seat of people)await api('state',undefined,seat,401);
    const h=await api('host',{});tokens[people[0]]=h.token;
    assert.deepEqual(Object.keys(h.resumeCodes).sort(),people.slice(1).sort());
    for(const seat of people.slice(1)){
      const result=await api('resume-seat',{seat,code:h.resumeCodes[seat]});tokens[seat]=result.token;
    }
    for(const seat of people){
      snap=await api('state',undefined,seat);assert.equal(snap.seat,seat);assert.equal(snap.playingAs,before.lineup?.[seat]||seat);
      for(const key of ['state','draft','lineup'])assert.deepEqual(snap[key],before[key],key+' after restart #'+rooms);
      assert.deepEqual(snap.seats.map(s=>[s.id,s.mode,s.preferredFaction]),before.seats.map(s=>[s.id,s.mode,s.preferredFaction]));
    }
    if(before.state)assert.equal(game.encode(snap.state),game.encode(before.state));
  }
  try{
    await launch();let h=await api('host',{});tokens.witches=h.token;
    for(const [seat,mode] of [['wasteland','open'],['lakes','ai.easy'],['desert','ai.hard']])h=await api('config',{revision:h.revision,seat,mode},'witches');
    for(const seat of people.slice(1)){snap=await api('join',{seat,code:h.code});tokens[seat]=snap.token;}
    const lobby=snap.seats.map(s=>[s.id,s.mode]);
    snap=await api('start',{revision:snap.revision,scenario:'fire-ice-merchants',auction:true,seed:2,edition:'v3',
      settings:{map:'fjords',final:'settlements',variableOrder:true}},'witches');
    while(snap.draft){
      const a=snap.draft.auction,cmd=auction.computer(a,'standard'),req={revision:snap.revision,cmd};
      snap=await api('auction-action',req,a.actor);bids++;assert.ok(bids<200);
      if(bids===1){assert.ok(snap.draft);await restart();await api('auction-action',req,a.actor,409);}
    }
    const seats=Object.fromEntries(Object.entries(snap.lineup).map(([seat,faction])=>[faction,seat]));
    let interrupted=null;
    while(snap.state.phase!=='done'){
      const s=snap.state,actor=game.actor(s),seat=seats[actor];assert.ok(people.includes(seat));
      rounds.add(s.round);const req={revision:snap.revision,cmd:game.computer(s,'standard')};
      snap=await api('action',req,seat);humanMoves++;assert.ok(humanMoves<1000);
      if(!interrupted&&snap.state.round>=2&&snap.state.phase==='offer'){
        interrupted={actor:game.actor(snap.state),round:snap.state.round};
        await restart();await api('action',req,seat,409);
      }
    }
    assert.ok(interrupted,'expected a mid-game power offer');assert.deepEqual([...rounds],[1,2,3,4,5,6]);
    const final=snap.state;assert.equal(final.order.length,5);assert.ok(final.fleet);assert.ok(final.finalScore.winners.length);
    await restart();const back=await api('rematch',{revision:snap.revision},'witches');
    assert.equal(back.started,false);assert.equal(back.lineup,null);assert.deepEqual(back.seats.map(s=>[s.id,s.mode]),lobby);
    console.log(JSON.stringify({processes:rooms,humans:3,computer:['easy','hard'],expansions:2,auctionCalls:bids,humanMoves,actions:final.actions.length,interrupted,rounds:rounds.size,rematch:true}));
  }finally{await stop();fs.rmSync(dir,{recursive:true,force:true});}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
