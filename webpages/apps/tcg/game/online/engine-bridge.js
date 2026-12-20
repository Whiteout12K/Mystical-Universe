import * as local from '../engine.js';
export * from '../engine.js';
let adapter=null;
export function setOnlineEngine(value){adapter=value;}
const units=g=>g.players.flatMap(p=>[p.district,...p.characters,...p.locations,...(p.spells||[]),...p.armory].flatMap(c=>[c,...(c.skills||[]),...(c.equipment||[])]));
const find=(g,id)=>units(g).find(c=>c.uid===id);
function issue(kind,data,original,args,revision){if(!adapter)return original(...args);return adapter.command({kind,...data},revision).catch(adapter.onError);}
export function play(g,index,targetUid,options={}){return issue('play',{index,targetUid,...options},local.play,[g,index,targetUid,options]);}
export function equip(g,uid,targetUid,options={}){return issue('equip',{uid,targetUid,...options},local.equip,[g,uid,targetUid,options]);}
export function attack(g,uid,attackId,{revision,...options}={}){return issue('attack',{uid,attackId,...options},local.attack,[g,uid,attackId,options],revision);}
export function defend(g,uid,options={}){return issue('defend',{uid,...options},local.defend,[g,uid,options]);}
export function endTurn(g){return issue('end',{},local.endTurn,[g]);}
export function resolveOpening(g,indexes){return issue('opening',{indexes},local.resolveOpening,[g,indexes]);}
export function activateAbility(g,uid,abilityId,options={}){return issue('ability',{uid,abilityId,...options},local.activateAbility,[g,uid,abilityId,options]);}
export function activateReaction(g,reactionId,options={}){return issue('reaction',{reactionId,...options},local.activateReaction,[g,reactionId,options]);}
export function abilityState(g,source,ability,automatic=null){if(!g.online)return local.abilityState(g,source,ability,automatic);return g.online.abilities[source.uid]?.[ability.id]?.state||{enabled:false,reason:'Wait for your action window.'};}
export function abilityTargets(g,uid,ability){if(!g.online)return local.abilityTargets(g,uid,ability);return(g.online.abilities[uid]?.[ability.id]?.targetUids||[]).map(id=>find(g,id)).filter(Boolean);}
export function abilityChoices(g,uid,ability){return g.online?g.online.abilities[uid]?.[ability.id]?.choices||[]:local.abilityChoices(g,uid,ability);}
export function summonCandidates(g,id){return g.online?(g.online.summons[id]||[]).map(uid=>find(g,uid)).filter(Boolean):local.summonCandidates(g,id);}
export function attachmentChoices(g,card){return g.online?(g.online.attachments[card.id]||[]).map(d=>({source:find(g,d.sourceUid),host:find(g,d.hostUid),ability:d.ability})).filter(d=>d.source&&d.host):local.attachmentChoices(g,card);}
export function reactionDetails(g,id){
 if(!g.online)return local.reactionDetails(g,id);const d=g.online.reactions[id],ticket=g.pendingReactions.find(r=>r.id===id);if(!d||!ticket)return null;
 return{ticket,entry:{source:find(g,d.sourceUid),host:find(g,d.hostUid),owner:ticket.owner},ability:d.ability,state:d.state,targets:d.targetUids.map(uid=>find(g,uid)).filter(Boolean),choices:d.choices};
}
export function legalTargets(g){return g.online?g.online.legalTargets.map(uid=>find(g,uid)).filter(Boolean):local.legalTargets(g);}
export function defenseOptions(g){
 if(!g.online?.defense)return local.defenseOptions(g);
 return g.online.defense.map(({uid,...option})=>({...option,card:find(g,uid)})).filter(o=>o.card);
}
export function targetedAttackTargets(g,attacker,definition,id){
 const targets=g.online?.attackTargets;
 if(!targets)return local.targetedAttackTargets(g,attacker,definition);
 return (targets[attacker?.uid]?.[id]||[]).map(uid=>find(g,uid)).filter(Boolean);
}
export function damagePreview(g,card){return g.online?g.online.damage[card?.uid]||0:local.damagePreview(g,card);}

export function rollCritical(g){return issue('roll-crit',{},local.rollCritical,[g]);}
export function resolveAreaAttack(g){return issue('resolve-area',{},local.resolveAreaAttack,[g]);}
export function discardSpell(g,uid){return issue('discard-spell',{uid},local.discardSpell,[g,uid]);}
