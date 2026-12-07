'use strict';
const game=require('../slices/frontier-v2/model.js');
const order=['witches','engineers'];
let wins=0,ties=0,played=0,difference=0,maxMove=0;
for(let seed=0;seed<8;seed++)for(const standard of order){
  let s=game.initial(order,'classic-base-draw',seed);
  for(let who;(who=game.actor(s));){
    const start=performance.now();
    s=game.dispatch(s,game.computer(s,who===standard?'standard':'easy'),who);
    maxMove=Math.max(maxMove,performance.now()-start);
    if(s.actions.length>600)throw Error('对局未正常收束：'+seed);
  }
  const delta=s.players[standard].vp-s.players[order.find(id=>id!==standard)].vp;
  wins+=Number(delta>0);ties+=Number(delta===0);difference+=delta;played++;
}
console.log('原图二席，局号 0 至 7，每组轮换难度：'+played+' 局。标准电脑 '+wins+' 胜、'+ties+' 平、'+(played-wins-ties)+' 负。');
console.log('平均分差 '+(difference/played).toFixed(1)+'；本次最慢单步 '+Math.ceil(maxMove)+' 毫秒。');
