const test=require('node:test');
const assert=require('node:assert/strict');
const lib='../slices/frontier-v2/';
const help=require(lib+'term-data');
const bonus=require(lib+'classic-bonus'),rounds=require(lib+'classic-rounds'),sea=require(lib+'merchants-components');
const favors=require(lib+'favors'),towns=require(lib+'towns'),final=require(lib+'fire-ice-options');

test('each playable bonus, round, favor, town and additional final has its own searchable explanation',()=>{
  const sources=[bonus.catalog,rounds.tiles,favors.catalog,towns.catalog,final.tiles,{'trade-markers':1}];
  const ids=sources.flatMap(Object.getOwnPropertyNames);
  for(const id of ids){
    const row=help.lookup(id);
    assert.ok(row?.effect.length>5,id);assert.equal(row.id,id);assert.ok(row.kind);
    assert.equal(help.keyForName(row.name),id==='trade-markers'?null:id);assert.ok(help.ids.includes(id));
  }
  for(const id of ['ms-b-ships','ms-f-air','ms-t-ships'])assert.ok(help.lookup(id).effect.includes(sea.effects[id]));
  assert.equal(help.lookup('favor-water-1').effect,favors.catalog['favor-water-1'].description);
  assert.ok(help.lookup('town-two-keys').effect.includes(towns.catalog['town-two-keys'].description));
});

test('round effects use the actual tile fields; round six keeps action VP and never promises a reward',()=>{
  for(const [id,t] of Object.entries(rounds.tiles)){
    const first=help.lookup(id,{round:1}),last=help.lookup(id,{round:6});
    assert.ok(first.effect.includes(t.vp+' 分'));assert.ok(last.effect.includes(t.vp+' 分'));
    assert.equal(first.action,last.action);assert.ok(first.effect.startsWith(first.action));assert.doesNotMatch(first.action,/轮末/);
    assert.match(first.effect,/轮末/);assert.match(last.effect,/第六轮不发轮末奖/);assert.doesNotMatch(last.effect,/每位|每满/);
    assert.match(help.lookup(id).effect,/第六轮不发轮末奖/);
  }
  const mx=help.lookup('round-temple',{round:2}).effect;
  assert.match(mx,/神庙.{0,8}4 分/);assert.match(mx,/常驻祭司.{0,8}2 钱币/);assert.doesNotMatch(mx,/5 分/);
  assert.match(help.lookup('ms-r03').effect,/船厂/);
  assert.doesNotMatch(help.lookup('round-monument-fire').effect,/船厂/);
  assert.match(help.lookup('ms-r10',{round:2}).effect,/船或商队/);
});

test('merchant temp range is distinguished from base shipping, with safe unknown IDs and stable results',()=>{
  assert.match(help.lookup('bonus-passage',{merchants:true}).effect,/范围/);
  assert.match(help.lookup('bonus-passage',{merchants:false}).effect,/矮人/);
  assert.match(help.lookup('bonus-voyage',{merchants:true}).effect,/永久范围/);
  assert.match(help.lookup('bonus-spade').effect,/1 铲/);
  assert.equal(help.keyForName('奖励卷'),'term-bonus');assert.equal(help.keyForName('宗教团'),'term-order');
  for(const bad of ['',null,undefined,{},'constructor','bonus-unknown'])assert.equal(help.lookup(bad),null);
  assert.equal(help.keyForName('无此板块'),null);
  assert.ok(Object.isFrozen(help.ids));assert.ok(Object.isFrozen(help.lookup('ms-b-ships')));
});

test('training, legacy town-disabled games and overlapping terms keep their own meanings',()=>{
  assert.match(help.lookup('practice-round-1').action,/贸易站.*3 分/);assert.match(help.lookup('practice-round-2').action,/住宅.*2 分/);
  assert.match(help.lookup('term-round',{practice:true}).effect,/两轮练习/);
  assert.match(help.lookup('term-cult',{practice:true}).effect,/不结算宗教排名/);
  assert.doesNotMatch(help.lookup('favor-fire-2',{hasTowns:false}).effect,/降为 6/);
  assert.match(help.lookup('favor-fire-2',{hasTowns:false}).effect,/不结算城镇/);
  assert.match(help.lookup('favor-fire-2',{hasTowns:true}).effect,/降为 6/);
  for(const name of ['神庙','住宅','圣所','要塞','贸易站','轮计分牌','起始奖励卷'])assert.ok(help.labels.includes(name));
  assert.equal(help.keyForName('贸易标记'),null);assert.ok(!help.labels.includes('贸易标记'));
  assert.match(help.lookup('trade-markers').effect,/排名/);assert.match(help.lookup('term-marker').effect,/交易|贸易/);
});

test('all base public action IDs and printed costs match the actual action rows',()=>{
  const game=require(lib+'model'),s=game.initial();
  const actual=game.economy(s).filter(o=>o.kind==='power').map(o=>[o.cmd.id,o.costText])
    .concat(game.spatial(s).filter(o=>o.kind==='power').map(o=>[o.id,o.price+' 魔力']));
  assert.equal(actual.length,6);
  for(const [id,cost] of actual)assert.ok(help.lookup('public-'+id).effect.includes('支付 '+cost));
});

test('economic and sea actions distinguish payment, charging, restoration and canal connectivity',()=>{
  for(const [id,cost] of Object.entries({priest:3,workers:4,coins:4,bridge:3,spade:4,'double-spade':6,'sea-begin':4,'sea-obtain':4,'sea-favor':5})){
    assert.match(help.lookup('public-'+id).effect,new RegExp('支付 '+cost+' 魔力')); 
  }
  assert.match(help.lookup('public-sea-favor').effect,/1 祭司/);
  assert.match(help.lookup('term-reset').effect,/派系板/);assert.match(help.lookup('term-reset').effect,/回收/);
  assert.match(help.lookup('term-canal').effect,/航运/);
});
