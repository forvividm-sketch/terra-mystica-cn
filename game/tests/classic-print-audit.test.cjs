'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const game=require('../slices/frontier-v2/model.js');

// Independent transcription: printed boards, B01 pp. 5/11/20, B03/B04 original-map VP.
// Columns: home, starting VP/coins/workers/priests/bowl I, fire-water-earth-air,
// stronghold workers/coins and sanctuary workers/coins. Do not source this from game constants.
const print={
  witches:['forest',20,15,3,0,5,'0002',4,6,4,6],
  auren:['forest',25,15,3,0,5,'0101',4,6,4,8],
  engineers:['mountains',15,10,2,0,3,'0000',3,6,3,6],
  dwarves:['mountains',20,15,3,0,5,'0020',4,6,4,6],
  desert:['desert',20,15,2,0,5,'1010',4,8,4,6],
  fakirs:['desert',30,15,3,0,7,'1001',4,10,4,6],
  wasteland:['wasteland',20,15,4,0,5,'2000',4,4,4,8],
  giants:['wasteland',25,15,3,0,5,'1001',4,6,4,6],
  lakes:['lakes',20,20,8,0,3,'1111',5,8,5,8],
  mermaids:['lakes',20,15,3,0,3,'0200',4,6,4,8],
  cultists:['plains',15,15,3,0,5,'1010',4,8,4,8],
  halflings:['plains',20,15,3,0,3,'0011',4,8,4,6],
  darklings:['swamp',15,15,1,1,5,'0110',4,6,4,10],
  alchemists:['swamp',25,15,3,0,5,'1100',4,6,4,6]
};
const ids=Object.keys(print),tracks=['fire','water','earth','air'];
const other=id=>print[id][0]==='forest'?'engineers':'witches';
const start=id=>game.initial([id,other(id)],'classic-base-draw',1987);
function funded(id){
  const s=start(id);
  s.setup=null;s.phase='action';s.active=id;
  Object.assign(s.players[id],{coins:26,workers:20,priests:3,bowls:[5,7,0]});
  return s;
}

test('the fourteen original faction boards match setup before any income or dwelling',()=>{
  assert.deepEqual([...game.classicSeats].sort(),ids.slice().sort());
  for(const [id,[home,vp,coins,workers,priests,bowl,cult]] of Object.entries(print)){
    const s=start(id),p=s.players[id];
    assert.equal(game.factions[id].terrain,home,id);
    assert.deepEqual([p.vp,p.coins,p.workers,p.priests,p.bowls],[vp,coins,workers,priests,[bowl,12-bowl,0]],id);
    assert.equal(tracks.map(k=>p.cult[k]).join(''),cult,id);
    assert.equal(p.shipping,['dwarves','fakirs'].includes(id)?null:id==='mermaids'?1:0,id);
    assert.equal(p.digRate,id==='darklings'?null:3,id);
  }
});

test('all two to five seat selections enforce exactly one faction of each printed home terrain',()=>{
  const totals=[0,0,0,0],rejected=[0,0,0,0];
  for(let mask=0;mask<2**ids.length;mask++){
    const order=ids.filter((_,i)=>mask&(1<<i)),n=order.length;
    if(n<2||n>5)continue;
    if(new Set(order.map(id=>print[id][0])).size===n){
      const s=game.initial(order,'classic-base-draw',1818);
      assert.equal(s.setup.queue.length,2*n+Number(order.includes('desert'))-Number(order.includes('wasteland')));
      totals[n-2]++;
    }else{
      assert.throws(()=>game.initial(order,'classic-base-draw',1818),/席位|同色/);
      rejected[n-2]++;
    }
  }
  assert.deepEqual(totals,[84,280,560,672]);
  assert.deepEqual(rejected,[7,84,441,1330]);
});

test('every original faction pays the printed upgrade costs, including both trade prices',()=>{
  for(const id of ids){
    const s=funded(id),home=print[id][0],hex=s.board.filter(h=>h.terrain===home).slice(0,3);
    s.board=s.board.map(h=>{
      const ix=hex.findIndex(site=>site.id===h.id);
      return ix<0?h:{...h,owner:id,building:['dwelling','trading-post','temple'][ix]};
    });
    const [sw,sc,aw,ac]=print[id].slice(7),eng=id==='engineers',swarm=id==='lakes';
    const tw=eng?1:swarm?3:2,tc=eng?2:swarm?4:3;
    function paid(state,cell,type,workers,coins){
      const cmd=game.mapOptions(state).find(row=>row.cmd.type===type && row.cmd.id===cell)?.cmd;
      assert.ok(cmd,id+' '+type+' missing');
      const before=state.players[id],after=game.dispatch(state,cmd,id).players[id];
      assert.deepEqual([before.workers-after.workers,before.coins-after.coins],[workers,coins],id+' '+type);
    }
    paid(s,hex[1].id,'stronghold',sw,sc);
    paid(s,hex[2].id,'sanctuary',aw,ac);
    paid(s,hex[1].id,'temple',tw,eng?4:swarm?6:5);
    paid(s,hex[0].id,'upgrade',tw,2*tc);
    const q=hex[0].q,r=hex[0].r,neighbor=s.board.find(h=>!h.owner&&h.terrain!=='river'&&
      Math.max(Math.abs(h.q-q),Math.abs(h.r-r),Math.abs(h.q-q+h.r-r))===1);
    assert.ok(neighbor);
    const near={...s,board:s.board.map(h=>h!==neighbor?h:{...h,owner:other(id),terrain:print[other(id)][0],building:'dwelling'})};
    paid(near,hex[0].id,'upgrade',tw,tc);
  }
});

test('each printed shipping and spade upgrade has its own costs, points and stop',()=>{
  for(const id of ids){
    const s=funded(id),p=s.players[id],sail=id==='mermaids'?[2,3,4,5]:[2,3,4];
    if(['dwarves','fakirs'].includes(id))assert.equal(game.shippingOption(s,id),null,id);
    else{
      for(const [i,vp] of sail.entries()){
        p.shipping=i+(id==='mermaids'?1:0);
        const move=game.shippingOption(s,id),n=game.dispatch(s,move.cmd,id).players[id];
        assert.deepEqual([move.legal,p.coins-n.coins,p.priests-n.priests,n.shipping,n.vp-p.vp],[true,4,1,p.shipping+1,vp],id);
      }
      p.shipping++;assert.equal(game.shippingOption(s,id).legal,false,id);
    }
    if(id==='darklings'){assert.equal(game.digOption(s,id),null,id);continue;}
    const stop=id==='fakirs'?2:1;
    for(p.digRate=3;p.digRate>stop;p.digRate--){
      const move=game.digOption(s,id),n=game.dispatch(s,move.cmd,id).players[id];
      assert.deepEqual([move.legal,p.coins-n.coins,p.workers-n.workers,p.priests-n.priests,n.digRate,n.vp-p.vp],
        [true,id==='halflings'?1:5,2,1,p.digRate-1,6],id);
    }
    assert.equal(game.digOption(s,id).legal,false,id);
  }
});

test('308 exposed income-track configurations agree with the printed faction boards',()=>{
  let checked=0;
  for(const id of ids){
    const s=start(id),base=s.board,land=base.filter(h=>h.terrain===print[id][0]);
    s.players[id].priests=0;
    const dwell=id==='engineers'?[0,1,2,2,3,4,4,5,6]:id==='lakes'?[2,3,4,5,6,7,8,9,9]:[1,2,3,4,5,6,7,8,8];
    const special=['alchemists','desert'].includes(id);
    const cash=special?[0,2,4,7,11]:id==='dwarves'?[0,3,5,7,10]:id==='lakes'?[0,2,4,6,9]:[0,2,4,6,8];
    const power=special?[0,1,2,3,4]:id==='lakes'?[0,2,4,6,8]:[0,1,2,4,6];
    const fort={wasteland:[2,0,0,0],fakirs:[0,0,1,0],giants:[0,0,0,4],alchemists:[0,6,0,0],
      lakes:[0,0,0,4],mermaids:[0,0,0,4]}[id]||[0,0,0,2];
    for(const [kind,max] of [['dwelling',8],['trading-post',4],['temple',3],['sanctuary',1],['stronghold',1]]){
      for(let n=0;n<=max;n++){
        const cells=new Set(land.slice(0,n).map(h=>h.id));
        s.board=base.map(h=>cells.has(h.id)?{...h,owner:id,building:kind}:h);
        const expected={workers:dwell[kind==='dwelling'?n:0],coins:0,priests:0,power:0};
        if(kind==='trading-post'){expected.coins=cash[n];expected.power=power[n];}
        if(kind==='temple'){expected.power=id==='engineers'&&n>=2?5:0;expected.priests=n-(expected.power?1:0);}
        if(kind==='sanctuary')expected.priests=n*(['darklings','lakes'].includes(id)?2:1);
        if(kind==='stronghold'){
          expected.workers+=n*fort[0];expected.coins=n*fort[1];expected.priests=n*fort[2];expected.power=n*fort[3];
        }
        assert.deepEqual(game.income(s,id),expected,id+' '+kind+' '+n);
        checked++;
      }
    }
  }
  assert.equal(checked,308);
});
