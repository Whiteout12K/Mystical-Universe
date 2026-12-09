import test from 'node:test';import assert from 'node:assert/strict';
import {logCardState} from '../webpages/apps/tcg/game/log-card-state.js';
const player=characters=>({name:'Test',district:null,characters,locations:[],armory:[]});
test('log inspection uses recorded effects and matches duplicate cards by UID',()=>{
 const card={id:'lucy',uid:'lucy-a',statuses:[{id:'burn',turns:2}],skills:[],equipment:[]},other={...card,uid:'lucy-b',statuses:[]},frame={turn:2,logCount:6,players:[player([card,other])]},game={players:[player([{...card,statuses:[]}])]};
 const found=logCardState({id:'lucy'},{turn:2,sourceUid:'lucy-a'},4,[frame],game);assert.equal(found.card,card);assert.equal(found.card.statuses[0].id,'burn');assert.equal(logCardState({id:'lucy'},{turn:2},4,[frame],game),null);
});
test('legacy logs without snapshots can inspect current public attachments',()=>{
 const item={id:'weapon-staff',uid:'staff'},host={id:'lucy',uid:'lucy',skills:[],equipment:[item]};const found=logCardState({id:item.id},{sourceUid:item.uid},0,[],{players:[player([host])]});assert.equal(found.card,item);
});
