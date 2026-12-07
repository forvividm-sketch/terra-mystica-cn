'use strict';
const assert=require('node:assert/strict');
const game=require('../slices/frontier-v2/model.js');
const {startRoom}=require('../lan/host.cjs');

const modes=['base','merchants','fire-ice','fire-ice-merchants'];
const basic=['witches','engineers','cultists','wasteland','desert'];
const expanded=['ice-maidens','shapeshifters','dragonlords','riverwalkers','acolytes'];
function settings(mode,i){
  const human=(mode.includes('fire-ice')?expanded:basic)[i],start={mode,human};
  const home=game.soloMenu(start).humanTerrains;
  start.humanTerrain=home[(i+2)%home.length];
  const second=game.soloMenu(start).secondHumans;
  start.secondHuman=second[(i*3+1)%second.length];
  const colors=game.soloMenu(start).secondTerrains;
  start.secondTerrain=colors[i%colors.length];
  const menu=game.soloMenu(start);
  return {...start,terrain:menu.terrains[i%menu.terrains.length],map:menu.maps[i%menu.maps.length],
    final:menu.finals[(i+1)%menu.finals.length],seed:40500+10*modes.indexOf(mode)+i,level:game.soloLevels[i]};
}
async function run(){
  const room=await startRoom({bind:'127.0.0.1',port:0});
  const total={games:0,humanCommands:0,cardTurns:0,accepted:0,declined:0,exports:0};
  try{
    async function api(route,data,token){
      const r=await fetch(new URL('api/'+route,room.localUrl),{method:data?'POST':'GET',
        headers:{'content-type':'application/json',...(token?{authorization:'Bearer '+token}:{})},
        body:data?JSON.stringify(data):undefined});
      const out=await r.json();assert.equal(r.status,200,route+': '+(out.error||r.status));return out;
    }
    const host=await api('host',{}),guest=await api('join',{code:host.code});
    let lobby=guest;
    const auth={[host.seat]:host.token,[guest.seat]:guest.token};
    for(const mode of modes)for(const [i] of game.soloLevels.entries()){
      const cfg=settings(mode,i),first=i%2?host.seat:guest.seat,second=first===host.seat?guest.seat:host.seat;
      const owners={[cfg.human]:first,[cfg.secondHuman]:second};
      let local=game.initialSoloTable(cfg);
      let remote=await api('start-solo',{revision:lobby.revision,firstSeat:first,settings:cfg},host.token);
      for(let j=0;;j++){
        assert.ok(j<1000);
        while(local.phase!=='done'&&game.actor(local)===local.solo.bot){
          local=game.dispatch(local,{type:'solo-turn'},local.solo.bot);total.cardTurns++;
        }
        // Compare the complete wire-visible board, including pending responses and the event log.
        assert.deepEqual(remote.state,JSON.parse(JSON.stringify(local)),mode+' '+i+' @'+j);
        if(local.phase==='done')break;
        const who=game.actor(local);let cmd=game.computer(local,'standard');
        if(local.phase==='offer'){
          const accept=(total.accepted+total.declined)%3!==0;
          cmd={type:'leech',accept};total[accept?'accepted':'declined']++;
        }
        assert.ok(owners[who]);local=game.dispatch(local,cmd,who);
        remote=await api('action',{revision:remote.revision,cmd},auth[owners[who]]);
        total.humanCommands++;
      }
      const last=await api('state',null,guest.token);
      assert.deepEqual(last.state.finalScore,local.finalScore);
      assert.equal(game.encode(last.state),game.encode(local));assert.equal(local.round,6);
      total.games++;total.exports+=local.fleet?.markers[local.solo.bot].length||0;
      lobby=await api('rematch',{revision:last.revision},host.token);assert.deepEqual(lobby.seats,guest.seats);
    }
    for(const value of Object.values(total))assert.ok(value>0);
    console.log(JSON.stringify(total));
  }finally{await room.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
