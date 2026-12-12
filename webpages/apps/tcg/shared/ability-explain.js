import {damagePhrase,attackPhrase} from './trigger-filters.js';
// Plain-language explanations of who starts an ability and who it affects.
// Used by the card editor and the effect manager; no DOM and no game state.

export const scopeChoices=[
 ['self','This card','Only this card (or the character it is attached to) can set it off.'],
 ['ally','Any ally','Any card on your side can set it off, including this one.'],
 ['opponent','Any opponent','Only cards on the opponent’s side can set it off.'],
 ['any','Anyone','A card on either side can set it off.']
];

// Activated and entry abilities are started by the player; the rest wait for an event.
// 'While this effect is active' is offered only for named effects.
export const statusTriggerGroup=['Named effect',[['while-active','While this effect is active (always on)']]];
// Cards: abilities that are always on while the card is in play (Stat Aura steps).
export const cardAuraGroup=['Always on',[['while-active','While this card is in play (aura)']]];
// Whether an ability works while its card is resting.
export const restingChoices=[['','Any time (resting or not)'],['only','Only while this card is resting'],['never','Only while this card is not resting']];
export const triggerGroups=[
 ['You choose',[['activated','During your turn (you activate it)'],['on-summon','When this character is summoned'],['on-play','When this card is played']]],
 ['Turn timing',[['turn-start','At the start of a turn'],['turn-end','At the end of a turn']]],
 ['Combat',[['on-attack','When … declares an attack'],['after-attack','After … finishes an attack'],['on-incoming-attack','When an attack targets your side'],['on-block','When … blocks'],['on-damage','When … takes damage'],['on-defeat','When … is defeated'],['on-element-reaction','When … causes an element reaction'],['on-element-hit','When this character’s hit causes a reaction']]],
 ['Healing, resting & cards',[['on-heal','When … is healed'],['on-status-applied','When … gains or refreshes an effect'],['on-rest','When … rests'],['on-equip','When … is equipped'],['on-card-play','When … plays a card'],['on-draw','When … draws cards']]]
];

const playerEvents=new Set(['on-card-play','on-draw']);
const eventVerbs={'on-attack':'declares an attack','after-attack':'finishes an attack','on-block':'blocks','on-damage':'takes damage','on-status-applied':'gains or refreshes an effect','on-heal':'is healed','on-rest':'rests','on-equip':'is equipped','on-defeat':'is defeated','on-element-reaction':'causes an element reaction'};
export const manualTriggers=new Set(['activated','on-summon','on-play']);

// Who can set the ability off, for the scope selector and summaries.
export function initiatorText(ability,{status=false}={}){
 const trigger=ability.trigger||'activated',scope=ability.triggerScope||'self';
 if(trigger==='activated')return 'You, during your turn';
 if(trigger==='while-active')return status?'Always on while the effect lasts':'Always on while this card is in play';
 if(trigger==='on-summon'||trigger==='on-play')return 'Entering play';
 if(trigger==='on-element-hit')return status?'The affected card’s hits':'This character’s hits';
 if(trigger==='on-incoming-attack')return 'An opposing attacker';
 return {self:status?'The affected card':'This card',ally:'Any ally',opponent:'Any opponent',any:'Anyone'}[scope];
}

// “When any ally is healed”, “At the start of the opponent’s turn”, …
export function triggerSentence(ability,options={}){
 return baseTriggerSentence(ability,options)+(options.status&&ability.onApply&&ability.trigger!=='on-status-applied'?' or when this effect is applied':'');
}
function baseTriggerSentence(ability,{status=false}={}){
 const trigger=ability.trigger||'activated',scope=ability.triggerScope||'self';
 const self=status?'the affected card':'this card';
 if(trigger==='activated')return 'You choose when to use it during your turn';
 if(trigger==='while-active')return status?'While this effect is active':'While this card is in play';
 if(trigger==='on-summon')return 'When this character is summoned';
 if(trigger==='on-play')return 'When this card is played';
 if(trigger==='on-element-hit')return 'When '+self+' hits an enemy and causes this reaction';
 if(trigger==='on-incoming-attack')return 'When an opposing '+(ability.triggerElement?attackPhrase(ability).replace(/^an? /,''):'attack')+' targets your side';
 if(trigger==='turn-start'||trigger==='turn-end'){
  const turn=status?{self:'its owner’s',ally:'its owner’s',opponent:'the other player’s',any:'each'}[scope]:{self:'your',ally:'your',opponent:'the opponent’s',any:'each'}[scope];
  return (trigger==='turn-start'?'At the start of ':'At the end of ')+turn+' turn';
 }
 if(playerEvents.has(trigger)){
  const who={self:'you',ally:'you',opponent:'your opponent',any:'either player'}[scope];
  return 'When '+who+' '+(trigger==='on-draw'?(scope==='self'||scope==='ally'?'draw':'draws')+' cards':(scope==='self'||scope==='ally'?'play':'plays')+' a card');
 }
 const subject={self,ally:'any ally (including '+self+')',opponent:'any opponent',any:'any card on either side'}[scope];
 const verb=trigger==='on-damage'?damagePhrase(ability):trigger==='on-attack'?'declares '+attackPhrase(ability):trigger==='after-attack'?'finishes '+attackPhrase(ability):eventVerbs[trigger]||trigger.replace(/^on-/,'').replace(/-/g,' ');
 return 'When '+subject+' '+verb;
}

// Target vocabulary grouped by side. “Self” means the card, or the character it is attached to.
export const targetGroups=[
 ['Your side',[['self','Self'],['ally','Another ally'],['self-or-ally','Any ally (self included)'],['self-and-ally','Self + one other ally'],['all-allies','All allies'],['leader','Your leader'],['district','Your district'],['all-locations','All your locations']]],
 ['Opponent’s side',[['enemy-character','One enemy character'],['enemy','One enemy card'],['all-enemies','All enemy characters'],['all-enemy-locations','All enemy locations']]],
 ['Either side',[['character','Any one character'],['all-field','Every card in play']]],
 ['From the trigger',[['event-target','The card that set it off']]]
];

const targetDetails={
 self:['self','Self','This card, or the character it is attached to.'],
 ally:['ally','Ally','You choose one other allied character.'],
 'self-or-ally':['ally','Ally','You choose one allied character, which can be this one.'],
 'self-and-ally':['ally','Self + ally','This card plus one other allied character you choose.'],
 'all-allies':['ally','All allies','Every character on your side.'],
 leader:['ally','Your leader','Your leader character.'],
 district:['ally','Your district','Your district card.'],
 'all-locations':['ally','Your locations','Every location on your side.'],
 'enemy-character':['enemy','Opponent','You choose one opposing character.'],
 enemy:['enemy','Opponent','You choose one opposing card (character, location or district).'],
 'all-enemies':['enemy','All opponents','Every opposing character (not locations or the district).'],
 'all-enemy-locations':['enemy','Enemy locations','Every opposing location.'],
 character:['both','Either side','You choose any one character on either side.'],
 'all-field':['both','Everyone','Every card in play on both sides.'],
 'event-target':['event','Triggering card','The card that set the ability off, or the card it attacked.']
};

export function targetInfo(target,{status=false,trigger=''}={}){
 const [side,label,detail]=targetDetails[target||'self']||targetDetails.self;
 if(status&&(target||'self')==='self')return {side:'self',label:'Affected card',detail:'The card carrying this effect.'};
 if(target==='event-target'&&manualTriggers.has(trigger))return {side:'event',label,detail:'Only works with an automatic trigger. Choose another target.'};
 return {side,label,detail};
}

// Card-flow effects act for the player rather than on a chosen card.
export const playerEffects=new Set(['mana','draw','search','recover','discard','mill','mana-drain','summon-minions']);
// Per-effect overrides only support self and leader.
export function effectTargetInfo(effect,ability,options={}){
 if(playerEffects.has(effect.type))return effect.type==='mana-drain'||effect.type==='mill'&&effect.owner!=='self'||effect.type==='discard'&&effect.owner==='opponent'?{side:'enemy',label:'Opponent',detail:'Affects the opposing player.'}:{side:'self',label:'You',detail:'Affects you as the player, not a chosen card.'};
 if(effect.target)return targetInfo(effect.target,{...options,trigger:ability.trigger});
 return targetInfo(ability.target||'self',{...options,trigger:ability.trigger});
}

export const effectPurposes={
 'prevent-targeting':'Stops opponents from choosing the affected card for attacks or abilities. It may still block and be hit by area effects.','prevent-return-hand':'Stops either player returning the affected card to hand, including with group effects.',
 mana:'Adds mana to your pool.','remove-status':'Removes named effects: one you choose, random ones, a specific one, or all of a kind (buffs, debuffs, markers). Works on permanent effects too.',buff:'Raises or lowers ATK, DEF, INT or HP for a while.',heal:'Restores HP, up to the card’s maximum.',draw:'Draws cards from your deck.',shield:'Adds a Shield that absorbs damage first.','element-buff':'Adds damage to attacks of one element.','element-weaken':'Lowers the damage of attacks of one element.','element-resistance':'Reduces incoming damage of one element.','element-vulnerable':'Increases incoming attack damage of one element.','reduce-damage':'Reduces the damage of the attack being resolved.',damage:'Deals damage directly, ignoring DEF.',cleanse:'Removes harmful statuses and debuffs.',status:'Applies a named effect such as [Burn] or [Charged].',search:'Finds a matching card in your deck.',recover:'Returns a matching card from your discard.',discard:'Discards cards from a hand.',attach:'Attaches a Skill or Equipment for free.','summon-minions':'Creates facedown constructs from your deck.',ready:'Lets a rested character act again.',mill:'Moves cards from the top of a deck to its discard.','mana-drain':'Removes mana from the opponent’s pool.','return-hand':'Returns a card to its owner’s hand.','return-all-hand':'Returns a card and its attachments to hand.',destroy:'Defeats a non-leader card.',exile:'Removes a non-leader card from the match.','shield-break':'Removes all Shield from a card.'
,'stat-aura':'Always on while this card is in play: changes ATK, DEF or INT of every matching card. Use the filter for ranks, such as allies with 5+ INT.'};
// In a named effect, “self” is the card carrying it.
export const statusWording=text=>String(text).replace(/\bself\b/g,'the affected card');
