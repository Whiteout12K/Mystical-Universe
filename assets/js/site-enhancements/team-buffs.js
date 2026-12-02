import {el} from './core.js';
import {analyzeTeamBuffs} from './team-buff-model.js';

const percent=value=>new Intl.NumberFormat(undefined,{maximumFractionDigits:3}).format(value)+'%';
function conditionText(text,owner,context){
 return text.replace(/\{\{([^}:]+)(?::([^}]+))?\}\}/g,(_,token,reference)=>{
  if(token==='effect')return '['+(context.effects[reference]?.name||reference)+']';
  if(/^(nickname|name)$/i.test(token)){const character=reference?context.character(reference)||{}:owner;return character.nickname||character.name||'the character';}
  return ({subject:'they',object:'them',possessive:'their',possessive_pronoun:'theirs',reflexive:'themselves'})[token.toLowerCase()]||'the character';
 });
}
export function teamBuffs(context,plan,builds){
 const panel=el('section',{class:'team-buffs','aria-label':'Team Buffs'});
 panel.append(el('h2',{},'Team Buffs'),el('p',{class:'team-buff-help'},'Conditional maximum for each character while on-field: level-10 skills, selected Star Levels, and equipped item passives. Each bonus type is totaled separately.'));
 const members=analyzeTeamBuffs(context,plan,builds);
 if(!members.length){panel.append(el('p',{class:'build-muted'},'Select a main-team character to see their buffs.'));return panel;}
 const list=el('div',{class:'team-buff-members'});
 for(const member of members){
  const character=context.character(member.id),card=el('article',{class:'team-buff-member'});
  card.append(el('h3',{},character.nickname||character.name||member.id));
  const stats=el('dl',{class:'team-buff-totals'});
  for(const total of member.totals){
   const row=el('div',{class:'team-buff-total'});
   row.append(el('dt',{},total.label),el('dd',{},(total.stat.endsWith('_reduction')&&total.stat!=='damage_reduction'?'−':'+')+percent(total.value)));
   stats.append(row);
  }
  if(member.totals.length)card.append(stats);else card.append(el('p',{class:'build-muted'},'No documented percentage bonuses detected for this selection.'));
  if(member.totals.length||member.unresolved.length){
   const details=el('details',{class:'team-buff-breakdown'});details.append(el('summary',{},'Sources & Conditions'));
   for(const total of member.totals){
    const group=el('section');group.append(el('h4',{},total.label));
    for(const source of total.sources){const owner=context.character(source.owner)||{},line=el('p');
     line.append(el('span',{class:'team-buff-value'},(source.stat.endsWith('_reduction')&&source.stat!=='damage_reduction'?'−':'+')+percent(source.value)+' · '),document.createTextNode((owner.nickname||owner.name||source.owner)+' · '+source.source),el('small',{},conditionText(source.text,owner,context)));group.append(line);
    }
    details.append(group);
   }
   if(member.unresolved.length){
    const group=el('section',{class:'team-buff-unresolved'});group.append(el('h4',{},'Not Included in Totals'));
    for(const item of member.unresolved){const line=el('p');line.append(document.createTextNode(item.source+' · '+item.reason),el('small',{},conditionText(item.text,context.character(item.owner)||{},context)));group.append(line);}
    details.append(group);
   }
   card.append(details);
  }
  list.append(card);
 }
 panel.append(list,el('p',{class:'team-buff-note'},'Assumes the written activation conditions are met. Repeated applications of the same effect use the strongest instance. Uncapped, stat-dependent, or unclear bonuses are listed separately; attack, damage, and resistance changes are not a combined damage multiplier.'));
 return panel;
}
