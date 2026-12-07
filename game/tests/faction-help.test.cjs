const test=require('node:test'),assert=require('node:assert/strict');
const lib='../slices/frontier-v2/';
const help=require(lib+'faction-help'),game=require(lib+'model'),solo=require(lib+'solo-automa');

test('all playable factions have uniquely named innate and stronghold sections',()=>{
  assert.equal(Object.keys(game.factions).length,40);
  for(const [id,{name}] of Object.entries(game.factions)){
    const key='faction-'+id,row=help.lookup(key);
    assert.equal(row.name,name);assert.equal(row.id,key);assert.equal(help.keyForName(name),key);
    assert.ok(row.innate.length>=5&&row.stronghold.length>=5);
    assert.equal(row.effect,'固有能力：'+row.innate+'\n要塞能力：'+row.stronghold);
    assert.ok(Object.isFrozen(row));assert.ok(help.ids.includes(key)&&help.labels.includes(name));
  }
});
test('Automa uses the actual decision faction rather than its borrowed building color',()=>{
  assert.equal(Object.keys(solo.factions).length,10);
  for(const [id,card] of Object.entries(solo.factions)){
    const row=help.lookup('automa-'+id);
    assert.equal(row.name,card.name);assert.equal(row.innate,card.summary);assert.equal(row.stronghold,null);
    assert.equal(help.keyForName(card.name),row.id);assert.match(row.effect,/单人盒/);assert.ok(row.effect.includes(card.summary));
    assert.doesNotMatch(row.effect,/要塞能力/);
  }
  assert.notEqual(help.lookup('automa-simpletons').name,game.factions.lakes.name);
  assert.equal(help.lookup('automa-lakes'),null);assert.equal(help.lookup('faction-simpletons'),null);
  for(const key of ['__proto__','faction-toString',null,undefined])assert.equal(help.lookup(key),null);
  assert.equal(help.keyForName(''),null);assert.equal(help.lookup('faction-witches',null).name,'女巫');
});
test('core distinctions, numeric conditions, and legacy availability are explicit',()=>{
  const wc=help.lookup('faction-witches'),eg=help.lookup('faction-engineers'),ct=help.lookup('faction-cultists');
  assert.match(wc.innate,/建城.{0,12}5 分/);assert.match(wc.stronghold,/每轮.{0,16}森林/);
  assert.match(eg.innate,/2 工人.{0,8}桥/);assert.match(eg.stronghold,/两端.{0,18}3 分/);
  assert.match(ct.innate,/全部放弃.{0,10}1 魔力/);
  assert.match(help.lookup('faction-lakes',{hasTowns:false}).effect,/本局未启用城镇/);
  assert.match(help.lookup('faction-desert',{strongholdAvailable:false}).effect,/本局未启用.*要塞/);
  assert.doesNotMatch(help.lookup('faction-desert').effect,/未启用/);
  assert.match(help.lookup('faction-auren').innate,/无额外/);
});
test('Fire & Ice and Merchants separate printed abilities, strongholds and paid movement',()=>{
  const river=help.lookup('faction-riverwalkers'),mixed=help.lookup(river.id,{merchants:true});
  assert.match(river.innate,/解锁/);assert.match(river.stronghold,/免费.{0,8}两座桥/);
  assert.doesNotMatch(river.effect,/航程/);assert.match(mixed.innate,/1 魔力.{0,10}3 格/);
  assert.match(help.lookup('faction-ice-maidens').stronghold,/让过.{0,20}神庙.{0,6}3 分/);
  assert.match(help.lookup('faction-shapeshifters').innate,/第三碗/);
  assert.match(help.lookup('faction-shapeshifters').stronghold,/5 魔力.{0,14}5 枚筹码/);
  assert.match(help.lookup('faction-fakirs',{merchants:true}).stronghold,/范围.{0,6}一档/);
  assert.match(help.lookup('faction-lakes',{merchants:true}).innate,/第二碗/);
});
