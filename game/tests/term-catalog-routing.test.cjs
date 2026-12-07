const test=require('node:test'),assert=require('node:assert/strict');
const terms=require('../slices/frontier-v2/term-data');

test('printed player names, solo names and track labels resolve through the same tooltip service as other terms',()=>{
  for(const [name,id] of [['女巫','faction-witches'],['简朴族','automa-simpletons'],['火教','cult-track-fire'],['奖励卷','term-bonus']]){
    assert.equal(terms.keyForName(name),id);
    assert.equal(terms.labels.filter(label=>label===name).length,1);
    assert.ok(terms.ids.includes(id));
    assert.ok(terms.lookup(id).effect);
  }
  assert.match(terms.lookup(terms.keyForName('简朴族')).kind,/单人盒/);
  assert.equal(terms.keyForName('Automa'),'term-automa');
  assert.equal(terms.keyForName('贸易标记'),null);
  assert.match(terms.lookup('faction-riverwalkers',{merchants:true}).effect,/航程/);
});
