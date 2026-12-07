'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {classicChoice}=require('../slices/frontier-v2/power-bot.js');
const hex=(id,q,r,terrain,owner=null,building=null)=>({id,q,r,terrain,owner,building});
const picks=(type,...ids)=>ids.map(id=>({cmd:{type,id}}));
test('standard opening seeks affordable expansion and a trading neighbour; easy stays predictable',()=>{
  const board=[hex('A',0,0,'forest'),hex('B',5,2,'forest'),hex('C',6,2,'mountains','engineers','dwelling'),
    hex('D',5,3,'forest'),hex('E',4,3,'lakes')];
  const opts=picks('setup-dwelling','A','B');
  assert.equal(classicChoice({board},'standard',opts,'witches').id,'B');
  assert.equal(classicChoice({board},'easy',opts,'witches').id,'A');
});
test('drafting considers money on an available scroll and values buildings for pass points',()=>{
  const s={players:{witches:{coins:5,workers:3,priests:0,shipping:1}},
    board:Array.from({length:7},(_,i)=>hex(String(i),i,0,'forest','witches','dwelling')),
    bonus:{coins:{'bonus-dwelling':0,'bonus-treasury':0}},round:5};
  const pass=['bonus-treasury','bonus-dwelling'].map(bonus=>({cmd:{type:'pass',bonus}}));
  assert.equal(classicChoice(s,'standard',pass,'witches').bonus,'bonus-dwelling');
  s.bonus.coins['bonus-treasury']=15;
  assert.equal(classicChoice(s,'standard',pass,'witches').bonus,'bonus-treasury');
  assert.deepEqual(classicChoice(s,'standard',[{cmd:{type:'pass'}}],'witches'),{type:'pass'});
});
