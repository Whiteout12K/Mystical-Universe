import {catalog} from '../shared/cards.js';
import {definition,attackPower,attackElement,defenseOptions,damagePreview,reactionDetails,characterAttacks} from './engine.js';
import {cardAbilities,triggerLabel} from '../shared/abilities.js';
import {effectDefinitions} from '../shared/effects.js';
export const moveHoldMs=2700;
export function describeMove(game,action,owner){
 if(action.kind==='roll-crit')return{text:'Rolling [Crit] · dice',sourceUid:game.pending?.attacker};
 if(action.kind==='resolve-area')return{text:'Resolving the area attack.',sourceUid:game.pending?.attacker};
 if(action.kind==='discard-spell')return{text:'Discarding an unresolved [Mage] spell.',sourceUid:action.uid};

 const player=game.players[owner],all=game.players.flatMap(p=>[p.district,...p.characters,...p.locations,...(p.spells||[]),...p.armory].flatMap(c=>[c,...(c.skills||[]),...(c.equipment||[])])),source=all.find(c=>c.uid===action.uid),target=all.find(c=>c.uid===(action.targetUid||action.options?.targetUid));
 const name=card=>card?definition(card).name:'',payment=action.payment||action.options?.payment||{},price=Object.entries(payment).filter(([,n])=>n).map(([color,n])=>n+' ['+color.charAt(0).toUpperCase()+color.slice(1)+']').join(' + '),cost=price?' · Pays '+price:'';
 let text='';
 if(action.kind==='play'){const card=catalog[player.hand[action.index]];text=player.name+(card.spellMode?' casts ':card.type==='skill'?' attaches ':' plays ')+card.name+(target?' → '+name(target):'')+cost;}
 if(action.kind==='equip')text=player.name+' equips '+name(source)+' → '+name(target)+cost;
 if(action.kind==='ability'){const ability=cardAbilities(definition(source)).find(a=>a.id===action.abilityId),label=ability.name||(ability.effects||[]).map(e=>effectDefinitions[e.type]?.label||triggerLabel(ability.trigger)).join(' + '),gift=Number.isInteger(action.options?.handIndex)?catalog[player.hand[action.options.handIndex]]:null;text=name(source)+' · '+label+(gift?' → '+gift.name:target?' → '+name(target):'')+cost;}
 if(action.kind==='attack'){const unit=source,attack=unit&&characterAttacks(unit).find(o=>o.id===action.attackId)?.d;text=attack?name(unit)+' attacks with '+attack.name+(target?' → '+name(target):'')+' · '+attackPower(player,unit,attack)+' '+(attackElement(unit,attack)?attackElement(unit,attack)+' ':'')+'damage before DEF'+cost:name(unit)+' attacks';}
 if(action.kind==='defend'){
  const option=defenseOptions(game).find(({card})=>card===source);
  text=(option?.forced?name(source)+' takes the hit':player.name+' blocks with '+name(source))+' · '+damagePreview(game,source)+' damage'+(option?.cost?' · '+option.cost+' [Colorless]':'');
 }
 if(action.kind==='reaction'){const d=reactionDetails(game,action.reactionId);text=name(source)+' · '+(d?.ability.name||'Paid reaction')+cost;}
 if(action.kind==='skip-reactions')text=player.name+' passes optional reactions';
 if(action.kind==='end')text=player.name+' ends the turn';
 if(action.kind==='opening')text=player.name+' keeps the opening hand';
 return{text,sourceUid:source?.uid,targetUid:target?.uid,kind:action.kind};
}
