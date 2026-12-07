'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const game=require('./model.js');

function squeezed() {
  const s=game.initial();
  Object.assign(s.players.witches,{coins:0,workers:0,priests:1,bowls:[0,11,1]});
  return s;
}
test('standard targets both Air thresholds and can actually pay for the next public move',()=>{
  const s=squeezed(), cmd=game.computer(s,'standard');
  assert.deepEqual(cmd,{type:'send-priest',id:'air',slot:0});
  const next=game.dispatch(s,cmd);
  assert.equal(next.players.witches.bowls[2],4);
  assert.equal(next.players.witches.priests,0);
  const returned=game.dispatch(next,{type:'pass'});
  assert.ok(game.economy(returned).some(o=>o.legal && o.cmd.id==='coins' && o.burn===0));
});
test('standard returns the priest when the same charge is available without locking another piece',()=>{
  const s=squeezed();
  s.players.witches.cult={fire:9,water:9,earth:9,air:6};
  for(const el of ['fire','water']) s.cultOrders[el][0]='witches';
  s.cultOrders.earth=['witches','witches','witches','witches'];
  assert.equal(game.priestSupply(s,'witches'),0);
  const cmd=game.computer(s,'standard');
  assert.deepEqual(cmd,{type:'send-priest',id:'air',slot:'return'});
  const next=game.dispatch(s,cmd);
  assert.equal(game.priestSupply(next,'witches'),1);
  assert.equal(game.income(next,'witches').priests,1);
});
test('easy can send a real priest but neither difficulty spends one solely for imaginary cult points',()=>{
  const s=squeezed(), choice=game.computer(s,'easy');
  assert.equal(choice.type,'send-priest');
  assert.ok(game.cultOptions(s).some(o=>o.cmd.slot===choice.slot && o.cmd.id===choice.id));
  const capped=squeezed();
  capped.round=2;capped.players.witches.cult={fire:9,water:9,earth:9,air:9};
  for(const difficulty of ['easy','standard']) assert.notEqual(game.computer(capped,difficulty).type,'send-priest');
});

test('mixed bots finish and replay both seatings for each pair and rotating three- to five-seat tables',()=>{
  const orders=game.seats.flatMap(a=>game.seats.filter(b=>a!==b).map(b=>[a,b]));
  for(let n=3;n<=5;n++) for(let r=0;r<game.seats.length;r++){
    orders.push(game.seats.slice(r).concat(game.seats.slice(0,r)).slice(0,n));
  }
  const sends={easy:0,standard:0};
  for(const order of orders) for(const flip of [0,1]){
    let s=game.initial(order);
    for(let i=0;s.phase!=='done' && i<384;i++){
      const who=game.actor(s), difficulty=(order.indexOf(who)+flip)%2?'standard':'easy';
      const cmd=game.computer(s,difficulty);
      s=game.dispatch(s,cmd,who);
      if(cmd.type==='send-priest') sends[difficulty]++;
      for(const id of order) assert.ok(game.priestSupply(s,id)>=0);
    }
    assert.equal(s.phase,'done');
    assert.deepEqual(game.decode(game.encode(s)),s);
  }
  assert.ok(sends.easy>0 && sends.standard>0);
});
