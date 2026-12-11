import test from 'node:test';import assert from 'node:assert/strict';
import {deckPresets} from '../webpages/apps/tcg/shared/cards.js';
import {createGame,endTurn,defend,attack} from '../webpages/apps/tcg/game/engine.js';
import {configureStatuses,statusCodex,builtinStatuses} from '../webpages/apps/tcg/shared/status-codex.js';
import {validateEffectCustomization,statusAbilityError} from '../webpages/apps/tcg/shared/effect-customization.js';
import {glossaryEntry} from '../webpages/apps/tcg/shared/effect-glossary.js';
import {triggerSentence,targetInfo,effectTargetInfo} from '../webpages/apps/tcg/shared/ability-explain.js';
import {cardDatabase} from '../webpages/apps/tcg/shared/cards.js';

const custom={'qa-venom':{name:'QA Venom',description:'A test poison.',kind:'debuff',stats:{},abilities:[{id:'tick',trigger:'turn-start',target:'self',effects:[{type:'damage',amount:1,perStack:true}]}]}};
function withStatus(fn){configureStatuses({...cardDatabase.statusDefinitions,...custom});try{fn();}finally{configureStatuses(cardDatabase.statusDefinitions);}}

test('a named effect’s additional effect runs for the affected card and scales by stacks',()=>withStatus(()=>{
 const g=createGame(deckPresets.slice(0,2),()=>.4),enemy=g.players[1].characters[0],hp=enemy.hp;
 enemy.statuses=[{id:'qa-venom',amount:2,turns:3,sourceId:'test',sourceUid:'none'}];
 endTurn(g);
 assert.equal(enemy.hp,hp-2);
 assert.match(JSON.stringify(g.log),/QA Venom/);
}));

test('additional effects only fire while the effect remains on the card',()=>withStatus(()=>{
 const g=createGame(deckPresets.slice(0,2),()=>.4),enemy=g.players[1].characters[0],hp=enemy.hp;
 endTurn(g);assert.equal(enemy.hp,hp);
}));

test('named effect additional abilities are validated as free automatic data',()=>{
 const db={statusDefinitions:structuredClone(custom)};assert.doesNotThrow(()=>validateEffectCustomization(db,builtinStatuses));
 assert.throws(()=>statusAbilityError([{id:'x',trigger:'activated',effects:[{type:'heal',amount:1}]}]),/automatic trigger/);
 assert.throws(()=>statusAbilityError([{id:'x',trigger:'turn-start',cost:{fire:1},effects:[{type:'heal',amount:1}]}]),/cannot have costs/);
 assert.throws(()=>statusAbilityError([{id:'x',trigger:'turn-start',effects:[]}]),/supported action/);
 assert.doesNotThrow(()=>validateEffectCustomization({statusDefinitions:{'qa-only':{name:'QA Only',description:'Ability only.',kind:'buff',abilities:custom['qa-venom'].abilities}}},builtinStatuses));
});

test('explanations include additional effects',()=>withStatus(()=>{
 const entry=glossaryEntry('[QA Venom]');assert.match(entry.description,/start of its owner’s turn/);assert.match(entry.description,/affected card/);
}));

test('editor explanations say who starts an ability and who it affects',()=>{
 assert.equal(triggerSentence({trigger:'on-heal',triggerScope:'ally'}),'When any ally (including this card) is healed');
 assert.equal(triggerSentence({trigger:'on-attack',triggerScope:'opponent'}),'When any opponent declares an attack');
 assert.equal(triggerSentence({trigger:'turn-start',triggerScope:'opponent'}),'At the start of the opponent’s turn');
 assert.equal(triggerSentence({trigger:'activated'}),'You choose when to use it during your turn');
 assert.equal(targetInfo('enemy-character').side,'enemy');assert.equal(targetInfo('self-or-ally').side,'ally');assert.equal(targetInfo('event-target').side,'event');
 assert.equal(effectTargetInfo({type:'draw',amount:1},{target:'enemy'}).label,'You');
 assert.equal(effectTargetInfo({type:'heal',amount:1,target:'leader'},{target:'enemy'}).label,'Your leader');
});

test('expanded card view shows the effect name with its remaining turns only',async()=>{
 const {expandedStatusLabel}=await import('../webpages/apps/tcg/shared/modifiers.js');
 assert.equal(expandedStatusLabel('[Frozen] · 1 Turn'),'[Frozen] - 1 Turn');
 assert.equal(expandedStatusLabel('[Burn] 2 · 3 Turns'),'[Burn] 2 - 3 Turns');
 assert.equal(expandedStatusLabel('[Frozen] · This turn'),'[Frozen]');
 assert.equal(expandedStatusLabel('[Charged] 3/5 · Until discharge'),'[Charged] 3/5');
});
