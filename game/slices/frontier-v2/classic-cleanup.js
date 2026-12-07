(function(root,factory){
  if(typeof module==='object' && module.exports)module.exports=factory();
  else root.FrontierCleanup=factory();
})(globalThis,function(){
  'use strict';
  const wheel=['forest','lakes','swamp','plains','desert','wasteland','mountains'];
  const names=['森林','湖泊','沼泽','平原','沙漠','荒原','山地'];
  function options(s,id,remaining,reach,home){
    const result=[],used=new Set(s.cleanup?.used);
    for(const h of s.board){
      const start=wheel.indexOf(h.terrain);
      if(start<0 || h.owner || !reach.has(h.id) || used.has(h.id))continue;
      for(const direction of [-1,1])for(let count=1;count<=remaining;count++){
        const to=(start+direction*count+7)%7,terrain=wheel[to];
        result.push({cmd:{type:'cult-spade',id:h.id,terrain,count},cell:h.id,label:h.id+' 改为'+names[to],
          detail:'用 '+count+' 把轮末奖励铲改造 '+h.id+'，不建住宅。'});
        if(terrain===home)break;
      }
    }
    result.push({cmd:{type:'cult-spade-forfeit'},label:'放弃剩余奖励铲',detail:'本轮剩余的 '+remaining+' 把奖励铲将作废。'});
    return result;
  }
  return Object.freeze({options});
});
