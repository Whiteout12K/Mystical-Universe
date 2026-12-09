import {canAttachSkill} from './mana-identity.js';
export function attachmentOptions(player,host,ability,catalog,definition){
 const effects=(ability.effects||[]).filter(e=>e.type==='attach');if(!effects.length||!host||host.hp<=0||definition(host)?.type!=='character')return [];
 const allowed=(d,zone)=>d&&!d.awakening&&!d.spellMode&&['skill','equipment'].includes(d.type)&&effects.every(e=>((e.zone||'hand')==='hand-or-armory'||(e.zone||'hand')===zone)&&(e.cardTypes||[]).includes(d.type==='equipment'?d.subtype:'skill'))&&(d.type!=='skill'||canAttachSkill(d,definition(host)))&&(d.type!=='equipment'||!host.equipment.some(c=>definition(c).subtype===d.subtype));
 return [...player.hand.flatMap((id,index)=>allowed(catalog[id],'hand')?[{value:'hand:'+index,index,id,zone:'hand',label:catalog[id].name+' · Hand'}]:[]),...player.armory.flatMap(card=>allowed(definition(card),'armory')?[{value:'armory:'+card.uid,uid:card.uid,id:card.id,zone:'armory',label:definition(card).name+' · Armory'}]:[])];
}
