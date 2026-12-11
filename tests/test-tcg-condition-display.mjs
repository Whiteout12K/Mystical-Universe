import {createGame,definition,stats} from '../webpages/apps/tcg/game/engine.js';
import {deckPresets} from '../webpages/apps/tcg/shared/cards.js';
import test from 'node:test';import assert from 'node:assert/strict';
import {restingCondition,cardCondition} from '../webpages/apps/tcg/shared/condition-display.js';
import {abilityText} from '../webpages/apps/tcg/shared/abilities.js';
import {conditionMet,conditionText} from '../webpages/apps/tcg/shared/rules.js';
const condition={left:{of:'target',stat:'rested'},operator:'eq',right:1};
test('unrest card text omits the redundant check without changing its actual condition',()=>{const a={trigger:'activated',target:'self-or-ally',condition,effects:[{type:'ready'}]};const before=JSON.stringify(a);assert.equal(cardCondition(a),null);assert(!abilityText(a).includes('Requires'));assert.equal(JSON.stringify(a),before);const g=createGame(deckPresets.slice(0,2),()=>.4),card=g.players[0].characters[0],context={game:g,owner:0,host:card,target:card,definition,stats};card.rested=false;assert.equal(conditionMet(condition,context),false);card.rested=true;assert.equal(conditionMet(condition,context),true);});
test('other conditions survive and resting-only mechanics remain explicit in plain language',()=>{const atk={left:{of:'self',stat:'atk'},operator:'gte',right:3},a={target:'self-or-ally',effects:[{type:'ready'}],condition:{all:[condition,atk]}};assert.deepEqual(cardCondition(a),{all:[atk]});assert.equal(conditionText(condition),'the chosen card is resting');assert.match(abilityText({target:'self-or-ally',effects:[{type:'heal',amount:2}],condition}),/chosen card is resting/);assert.equal(restingCondition({left:{of:'self',stat:'rested'},operator:'eq',right:0}).resting,false);});
