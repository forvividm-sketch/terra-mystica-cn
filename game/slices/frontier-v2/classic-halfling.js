(function(root,factory){
  if(typeof module==='object' && module.exports)module.exports=factory();
  else root.FrontierHalfling=factory();
})(globalThis,function(){
  'use strict';
  const wheel=['forest','lakes','swamp','plains','desert','wasteland','mountains'];
  const names=['森林','湖泊','沼泽','平原','沙漠','荒原','山地'];
  function options(s,reach,mayBuild,drillerAdj=null,canPlaceDriller=false){
    const w=s.halflingWorks,rows=[];
    for(const h of s.board){
      if(h.owner || !reach.has(h.id))continue;
      const start=wheel.indexOf(h.terrain);
      if(start<0)continue;
      if(h.terrain==='plains' && mayBuild && !w.placedLandscape && (!w.used.length || w.homes.includes(h.id))){
        rows.push({cmd:{type:'halfling-build',id:h.id},cell:h.id,label:h.id+' 建住宅',
          detail:'支付 2 钱币、1 工人建住宅，放弃余铲并结束要塞奖励。'});
      }
      if(!w.digging || w.used.includes(h.id))continue;
      const discount=drillerAdj?.has(h.id)?1:0;
      for(const direction of [-1,1])for(let raw=1;raw<7;raw++){
        const count=Math.max(1,raw-discount);
        if(count>w.remaining)continue;
        const i=(start+direction*raw+7)%7,terrain=wheel[i];
        if(!rows.some(r=>r.cmd.type==='halfling-dig'&&r.cmd.id===h.id&&r.cmd.terrain===terrain&&r.cmd.count===count&&!r.cmd.landscape)){
          rows.push({cmd:{type:'halfling-dig',id:h.id,terrain,count},cell:h.id,label:h.id+' 改为'+names[i],
            detail:'用 '+count+' 把要塞奖励铲将 '+h.id+' 改为'+names[i]+'。'});
          if(terrain==='plains' && canPlaceDriller){
            rows.push({cmd:{type:'halfling-dig',id:h.id,terrain,count,landscape:true},cell:h.id,label:h.id+' 放置半穴屋',
              detail:'用 '+count+' 把要塞奖励铲将 '+h.id+' 改为半穴屋（特殊地形）。'});
          }
        }
        if(terrain==='plains')break;
      }
    }
    rows.push({cmd:{type:'halfling-finish'},label:'结束要塞奖励',detail:'不再建宅或改造，未用的铲不计分。'});
    return rows;
  }
  // The model validates the whole command against options before calling this.
  function dig(s,cmd){
    const w=s.halflingWorks,home=cmd.terrain==='plains',remaining=w.remaining-cmd.count;
    return {board:s.board.map(h=>h.id===cmd.id?{...h,terrain:cmd.terrain,...(cmd.landscape?{owner:'halflings',building:'landscape'}:{})}:h),
      halflingWorks:{remaining,used:[...w.used,cmd.id],homes:home&&!cmd.landscape?[...w.homes,cmd.id]:w.homes,
        placedLandscape:!!(w.placedLandscape||cmd.landscape),digging:home && remaining>0}};
  }
  return Object.freeze({options,dig});
});
