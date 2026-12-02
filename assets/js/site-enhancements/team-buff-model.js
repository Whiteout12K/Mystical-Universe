import {selectedSkills,skillParagraphsWithStars,isStarSkill,characterSkillDefinitions,effectReferences} from './character-build-model.js';
import {resolveDynamicHTML} from '../dynamic-values.js';
import {equipmentSections,equipmentEffectDefinition} from './equipment-catalog.js';
import {resonanceAssessment} from './team-builder-model.js';

const elements=['normal','physical','lightning','light','dark','fire','water','wind','earth','plant'];
const labels={attack:'Attack',health:'Health',defense:'Defense',damage:'Damage Bonus',basic_damage:'Basic Skill Damage',special_damage:'Special Skill Damage',ultimate_damage:'Ultimate Skill Damage',technical_damage:'Technical Skill Damage',ranged_damage:'Ranged Damage',melee_damage:'Melee Damage',crit_rate:'Crit Rate',crit_damage:'Crit Damage',attack_speed:'Attack Speed',movement_speed:'Movement Speed',damage_reduction:'Damage Reduction',damage_vulnerability:'Opponent Damage Taken',healing_rate:'Healing Rate',piercing:'Piercing',resistance_reduction:'Elemental Resistance Reduction',defense_reduction:'Opponent Defense Reduction',element_damage:'Conditional Element Damage'};
const aliases={attack:'attack',health:'health',defense:'defense',critRate:'crit_rate',critDmg:'crit_damage',attackSpeed:'attack_speed',speed:'movement_speed',damageIncrease:'damage',damageReduction:'damage_reduction',healingRate:'healing_rate',piercing:'piercing'};
export function buffPlain(value){return String(value||'').replace(/<br\s*\/?\s*>/gi,'. ').replace(/<[^>]*>/g,'').replace(/&(?:nbsp|#160);/gi,' ').replace(/&gt;/g,'>').replace(/&amp;/g,'&').replace(/[’]/g,"'").replace(/[−–]/g,'-');}
const normalize=value=>buffPlain(value).replace(/\([^)]*\)/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const round=value=>Math.round(value*10000)/10000;
export function buffLabel(stat){if(labels[stat])return labels[stat];const match=stat.match(/^(.+)_(damage|resistance_reduction)$/);return match?match[1].split('_').map(word=>word[0].toUpperCase()+word.slice(1)).join(' ')+(match[2]==='damage'?' Damage':' Resistance Reduction'):stat;}

function statsIn(value){
 let text=normalize(value).replace(/\bdmg\b/g,'damage'),found=[];
 if(/\bbase stats\b/.test(text))return ['base_stats'];
 if(/\b(?:all (?:max )?stats|every stat)\b/.test(text))return ['attack','health','defense','crit_rate','crit_damage','attack_speed','movement_speed','piercing','healing_rate'];
 const take=(pattern,stat)=>{if(pattern.test(text)){found.push(stat);text=text.replace(pattern,' ');}};
 if(/(?:crit|critical)(?: hit)? rate and damage/.test(text)){found.push('crit_rate','crit_damage');text=text.replace(/(?:crit|critical)(?: hit)? rate and damage/g,' ');}
 take(/(?:critical|crit)(?: hit)? (?:rate|chance)/g,'crit_rate');take(/(?:critical|crit)(?: hit)? damage/g,'crit_damage');
 take(/attack speed/g,'attack_speed');take(/movement speed/g,'movement_speed');
 take(/(?:damage reduction|incoming damage|damage taken|received damage)/g,'damage_reduction');take(/healing (?:rate|effectiveness)/g,'healing_rate');
 const resistance=/resistance/.test(text)&&/reduc|decreas|lower|shred/.test(text);
 if(resistance){
  const named=elements.filter(element=>new RegExp('\\b'+element+'(?: (?:and|or) \\w+){0,4} (?:element(?:al)? )?resistance\\b|\\bresistance (?:to|against|of) (?:the )?'+element+'\\b').test(text));
  found.push(...(/debuff resistance/.test(text)?['debuff_resistance_reduction']:/(?:absorbed|respective|that) element/.test(text)?['conditional_element_resistance_reduction']:named.length?named.map(e=>e+'_resistance_reduction'):['resistance_reduction']));text=text.replace(/resistance/g,'');
 }
 if(/damage/.test(text)){
  const named=elements.filter(element=>new RegExp('\\b'+element+'(?: (?:and|or) \\w+){0,4}(?: element(?:al)?)? damage\\b|\\bdamage (?:of|from) '+element+'\\b').test(text));
  if(named.length)found.push(...named.map(e=>e+'_damage'));
  else if(/(?:absorbed|that|respective|each) element/.test(text))found.push('element_damage');
  else if(/basic skill/.test(text))found.push('basic_damage');else if(/special skill/.test(text))found.push('special_damage');
  else if(/ultimate skill/.test(text))found.push('ultimate_damage');else if(/technical skill/.test(text))found.push('technical_damage');
  else if(/ranged/.test(text))found.push('ranged_damage');else if(/melee/.test(text))found.push('melee_damage');else found.push('damage');
  if(!/attack (?:and|,)|(?:and|,) attack/.test(text))text=text.replace(/\battacks?\b/g,'');
  text=text.replace(/damage/g,'');
 }
 take(/\battack\b/g,'attack');take(/\b(?:max(?:imum)? )?(?:health|hp)\b/g,'health');take(/\bdefen[cs]e\b/g,'defense');take(/\bpiercing\b/g,'piercing');
 if(!found.length)take(/\bspeed\b/g,'movement_speed');
 return [...new Set(found)];
}
function capFor(text,context,plan,group){
 const combined=text+' '+context;
 if(/\b(?:infinite|unlimited) stacks\b/i.test(combined))return null;
 const matches=[...combined.matchAll(/(?:max(?:imum)?(?: of)?|up to|limit of)\s+(\d+(?:\.\d+)?)\s*(?:stacks?|points?|times|additional times)?/gi)];
 const caps=[...new Set(matches.map(match=>Number(match[1])).filter(n=>n>0))];
 if(/(?:per|for each)\s+(?:same )?(?:cohort|party|team|allied|ally|other)/i.test(text)){
  const count=plan.team.filter(id=>id&&(!group||group.members.includes(id))).length;
  return caps.length?Math.min(count,Math.max(...caps)):count;
 }
 if(/(?:per|for each)\s+level/i.test(text))return 10;
 if(caps.length===1)return caps[0];
 return null;
}
function recipient(text,source){
 if(source.target&&source.target!=='documented')return source.target;
 const normalized=buffPlain(text).replace(/\{\{[^}]+\}\}/g,'self').toLowerCase();
 if(/\b(?:opponent|enemy|enemies|foe|target)['s]*\s+(?:element\w*\s+)?(?:resistance|defense)/.test(normalized)&&/reduc|decreas|lower|shred/.test(normalized))return 'enemies';
 if(/\b(?:party|team|teammates?)\b/.test(normalized))return 'party';
 if(/\b(?:allies|ally|inflictor|contributor)\b/.test(normalized))return /\b(?:self|own|caster|user|wearer)\b/.test(normalized)?'party':'allies';
 const intro=buffPlain(source.intro||'').toLowerCase();
 if(/(?:boosts?|buffs?|increases?|grants?)[^.!]{0,100}(?:cohort members|party|team)|for the inflictor and contributor/i.test(intro))return 'party';
 return 'self';
}
function groupFor(source,context,plan){
 const text=normalize(source.context);
 const affiliations=new Set([...plan.team,plan.support,source.owner].filter(Boolean).flatMap(id=>context.character(id)?.affiliation||[]).map(normalize).filter(Boolean));
 for(const affiliation of affiliations)if(text.includes(affiliation+' cohort member')||text.includes(affiliation+' member'))return {name:affiliation,members:plan.team.filter(id=>(context.character(id)?.affiliation||[]).map(normalize).includes(affiliation))};
 return null;
}

// Extract percentage modifiers, never damage coefficients, costs, durations or
// proc chances. Ambiguous/unbounded formulas are retained as review notes.
export function parseBuffPercentages(text,source={},plan={team:[]},group=null){
 const prose=buffPlain(text),result=[],unknown=[];
 const sentences=prose.split(/(?<=[.!?;])\s+/);
 for(const sentence of sentences){
  const percentages=[...sentence.matchAll(/([+-]?\d+(?:\.\d+)?)\s*%/g)];let previous=[];
  for(let i=0;i<percentages.length;i++){
   const match=percentages[i],prefix=sentence.slice(i?percentages[i-1].index+percentages[i-1][0].length:0,match.index),before=i&&prefix.includes(',')?prefix.slice(prefix.lastIndexOf(',')+1):prefix,after=sentence.slice(match.index+match[0].length,i+1<percentages.length?percentages[i+1].index:undefined);
   if(/^\s*(?:of|from)\b/i.test(after)){if(/increas|boost|gain/.test(before)&&/crit|attack|defense|bonus/.test(before)&&!/deals?|heals?|shield/i.test(before)&&/\b(?:attack|health|defense)\b/.test(after))unknown.push({text:sentence,reason:'Depends on character stats'});continue;}
   if(/^\s*(?:chance|probability)/i.test(after)||/\b(?:cooldown|duration|mana cost|energy gauge|chance|probability)\s*[:=]?\s*$/i.test(before))continue;
   const right=after.match(/^\s*(?:more\s+)?((?:\[?\w+\]?['s]*[\s-]+){0,8}(?:damage|attack|defense|health|rate|speed|piercing|resistance)(?:\s+(?:increase|reduction|bonus|boost))?)/i)?.[0]||'';
   const verbs=[...before.matchAll(/\b(?:increas\w*|boost\w*|enhanc\w*|gain\w*|grant\w*|receiv\w*|rais\w*|reduc(?:e[sd]?|ing)|decreas\w*|lower\w*|shred\w*)\b/gi)];
   const verb=verbs.at(-1),tail=verb?before.slice(verb.index+verb[0].length):before;
   const phrase=statsIn(right).length?right:statsIn(tail+' '+(verb?.[0]||'')).length?tail:verb?before.slice(0,verb.index).split(/[,;:]|\b(?:when|if|after|while)\b/i).at(-1):before;
   let stats=statsIn(phrase+' '+(/resistan|defen[cs]e/i.test(phrase)?before.match(/(?:reduc\w*|decreas\w*|lower\w*|shred\w*)/i)?.[0]||'':''));
   const tier=/^\s*\/\s*$/.test(before)||/^\s*\//.test(after);
   if(!stats.length&&(/\badditional\b/i.test(before)||tier))stats=previous;
   if(!stats.length||(!verb&&!right&&!/^[+\-]/.test(match[1])&&!tier))continue;
   previous=stats;
   let amount=Number(match[1]);
   const target=recipient(sentence,source),decrease=/\b(?:reduc(?:e[sd]?|ing)|decreas(?:e[sd]?|ing)|lower(?:s|ed|ing)?|shred(?:s|ded|ding)?)\b/i.test(before+' '+right);
   stats=stats.map(stat=>stat==='defense'&&target==='enemies'&&decrease?'defense_reduction':stat);
   if(!decrease&&/opponent|enem|foe/i.test(prose)&&/damage taken|incoming damage|received damage/i.test(phrase))stats=stats.map(stat=>stat==='damage_reduction'?'damage_vulnerability':stat);
   const per=/\bper (?:[\w'-]+\s+){0,4}(?:stack|point|level|member)|\bfor each\b/i.test(after);
   if(per){
    const cap=capFor(after,source.context||'',plan,group);
    if(cap===null){unknown.push({text:sentence,reason:/infinite|indefinite/i.test(source.context+' '+sentence)?'No finite stack limit':'Stack or point limit is not specified'});continue;}
    amount*=cap;
   }
   for(const stat of stats){
    const reduction=stat.endsWith('_reduction');
    if((amount<0||decrease)&&!reduction)continue;
    if(reduction&&!decrease&&amount>=0&&stat!=='damage_reduction')continue;
    if(reduction&&stat!=='damage_reduction'&&target!=='enemies'&&!/opponent|enem|foe|attacker/i.test(sentence))continue;
    const actualTarget=stat==='damage_vulnerability'||reduction&&stat!=='damage_reduction'?'enemies':target;
    // Bonuses to one particular attack are not universal damage bonuses.
    const specific=source.kind==='skill'&&!/^T\d/i.test(source.skill)&&!isStarSkill(source.skill)&&!/(?:all|any|of|other|equipped) skills|gain\w*[^.!]{0,30}damage|\b(?:self|allies|party|team|character)\b/i.test(sentence);
    const scoped=stat==='damage'&&(/this skill|skill's|special element attack|the special attack|for model [a-z]/i.test(sentence)||specific)?'specific:'+source.owner+':'+source.skill:stat;
    result.push({stat:scoped,label:scoped.startsWith('specific:')?(source.name||'Specific Skill')+' Damage':buffLabel(stat),value:Math.abs(amount),target:actualTarget,text:sentence,tier,additional:/additional|stackable upon each other/i.test(sentence)});
   }
  }
 }
 // Multiple tiers of the same effect are alternatives. Explicit additional
 // bonuses in the same paragraph add; other repeated statements use their max.
 const grouped=new Map();
 for(const row of result){const key=row.stat+':'+row.target,old=grouped.get(key);if(!old)grouped.set(key,row);else grouped.set(key,{...old,value:row.additional&&!row.tier&&!old.tier?old.value+row.value:Math.max(old.value,row.value)});}
 return {modifiers:[...grouped.values()],unknown};
}

function collectSources(context,plan,builds){
 const records=[];
 function addRecord(record,owner,skill,name,rows,options={}){
  const full=rows.map(row=>resolveDynamicHTML(row.text,record,/^T\d/i.test(skill)||isStarSkill(skill)?1:10)).map(buffPlain).join(' ');
  const intro=[record.description,...rows.slice(0,4).map(row=>row.text).filter(text=>/following.*effects|inflictor and contributor/i.test(buffPlain(text)))].join(' ');
  for(const [i,row]of rows.entries()){
   if(/^\s*(?:Resonance|Cooldown|Mana Cost|Energy Gauge)\s*:/i.test(buffPlain(row.text)))continue;
   if(equipmentEffectDefinition(row.text,context.effects))continue;
   records.push({owner,skill,kind:skill.includes(':')?'equipment':'skill',name:isStarSkill(skill)?'Star Level'+(row.star?' '+row.star:''):name,record,text:resolveDynamicHTML(row.text,record,/^T\d/i.test(skill)||isStarSkill(skill)?1:10),context:full,intro,key:owner+':'+skill+':'+i,...options});
  }
  for(const paragraph of rows){
  const definitions={[skill]:{name:record.name,type:record.type,effect_targets:record.effect_targets,additional:[{text:paragraph.text,level:paragraph.star||0}]}};
  for(const row of effectReferences(context.character(owner)||{},definitions,context.effects,{basic:[skill]},16)){
   const effect=context.effects[row.id];if(!effect)continue;
   const paragraphs=Object.entries(effect).filter(([key,value])=>/^description\d*$/.test(key)&&typeof value==='string').map(([,text])=>resolveDynamicHTML(text,effect));
   const explicitlyShared=row.sources.some(entry=>{
    const text=buffPlain(entry.text),label='['+effect.name+']',token='{{effect:'+row.id+'}}';
    const start=text.toLowerCase().indexOf(label.toLowerCase()),position=start>=0?start+label.length:text.indexOf(token)+token.length;
    const tail=text.slice(position).split(/\[|\{\{effect:/)[0];
    return /\b(?:for|to|on)\s+(?:self\s+and\s+(?:all\s+)?allies|(?:all\s+)?allies\s+and\s+self)\b/i.test(tail);
   });
   records.push({owner,skill,name:name+' → ['+effect.name+']',record:effect,text:paragraphs.join(' '),context:full+' '+paragraphs.join(' '),intro:'',key:'effect:'+row.id,effect:row.id,target:explicitlyShared?'party':row.target,...options});
  }
  }
 }
 for(const id of new Set([...plan.team,plan.support].filter(Boolean))){
  const character=context.character(id),definitions=context.skills(id),stars=plan.stars?.[id]??builds[id]?.stars??0;
  const loadout=id===plan.support?{technical:plan.loadouts[id]?.technical||[]}:plan.loadouts[id];
  const keys=new Set([...selectedSkills(loadout),...Object.keys(characterSkillDefinitions(definitions,character)).filter(isStarSkill)]);
  for(const key of keys){const record=definitions[key];if(record)addRecord(record,id,key,record.name||key,skillParagraphsWithStars(record).filter(row=>!isStarSkill(key)||row.star<=stars));}
  const gear=plan.equipment?.[id]||{},counts={};for(const key of gear.artifacts||[])if(key)counts[key]=(counts[key]||0)+1;
  for(const [kind,key,count]of [['weapons',gear.weapon],['accessories',gear.accessory],...Object.entries(counts).map(([key,count])=>['artifacts',key,count])]){
   const item=context.catalogs[kind]?.[key];if(!item)continue;
   const rows=equipmentSections({...item,set_bonuses:item.set_bonuses?.filter(bonus=>bonus.pieces<=count)}).flatMap(section=>(section.paragraphs||[]).map(text=>({text})));
   addRecord(item,id,kind+':'+key,item.name,rows);
  }
 }
 if(plan.resonance){
  const {id,skill}=plan.resonance,record=context.skills(id)[skill];
  const all=Object.fromEntries(Object.keys(context.roster||{}).map(key=>[key,context.skills(key)]));
  const eligible=resonanceAssessment(plan,context.roster||{},all).eligible;
  if(record&&eligible.length)addRecord(record,id,skill,record.name+' (Resonance)',skillParagraphsWithStars(record),{resonance:eligible});
 }
 const active=new Set([...plan.team,plan.support].filter(Boolean)),bonds=new Set();
 for(const id of active)for(const bond of context.character(id)?.character_synergies||[]){
  if(!Array.isArray(bond.with)||!bond.with.length||!bond.with.every(other=>active.has(other)))continue;
  const key=[...new Set([id,...bond.with])].sort().join('|');if(bonds.has(key))continue;bonds.add(key);
  records.push({owner:id,skill:'bond:'+key,kind:'bond',name:bond.name||'Character Bond',record:{},text:bond.effect||'',context:bond.effect||'',intro:'',key:'bond:'+key,target:'party'});
 }
 return records;
}

export function analyzeTeamBuffs(context,plan,builds={}){
 const members=[...new Set(plan.team.filter(Boolean))],sources=collectSources(context,plan,builds),output=members.map(id=>({id,totals:[],unresolved:[]}));
 for(const source of sources){
  const group=groupFor(source,context,plan),parsed=parseBuffPercentages(source.text,source,plan,group);
  // Explicit effect modifiers complement prose, without counting the same stat
  // twice. Stat-dependent and uncapped modifiers stay outside numeric totals.
  const seen=new Set();
  for(const modifier of source.effect?source.record.stat_modifiers||[]:[]){
   const identity=JSON.stringify(modifier);if(seen.has(identity))continue;seen.add(identity);
   const stat=aliases[modifier.stat];if(!stat||modifier.operation==='flat'||parsed.modifiers.some(row=>row.stat===stat))continue;
   if(modifier.operation==='from_stat'){parsed.unknown.push({text:source.text,reason:'Depends on character stats'});continue;}
   let value=Number(modifier.value);if(!Number.isFinite(value)||value<=0)continue;
   if(modifier.per_stack){const cap=capFor('per stack',source.context,plan,group);if(cap===null){parsed.unknown.push({text:source.text,reason:'No finite stack limit'});continue;}value*=cap;}
   parsed.modifiers.push({stat,label:buffLabel(stat),value,target:source.target,text:buffPlain(source.text)});
  }
  for(const member of output){
   function applies(target){
    if(group&&!group.members.includes(member.id))return false;
    if(target==='unconfirmed')return false;
    if(target==='enemies'||target==='party')return true;
    if(source.resonance)return source.resonance.includes(member.id);
    if(target==='allies')return /\b(?:active|on-field) character\b/i.test(source.text)||source.owner!==member.id;
    return source.owner===member.id;
   }
   for(const modifier of parsed.modifiers){
    if(!applies(modifier.target))continue;
    if(source.owner===member.id&&modifier.target==='self'&&/\b(?:while|when|if) (?:the (?:character|wearer) is )?off[ -]field\b/i.test(modifier.text))continue;
    const replace=/\binstead\b/i.test(source.context)&&!modifier.additional;
    const entry={...modifier,value:round(modifier.value),owner:source.owner,source:source.name,group:modifier.stat.startsWith('specific:')||replace&&!source.effect?source.owner+':'+source.skill+':'+modifier.stat:source.key};
    let total=member.totals.find(total=>total.stat===entry.stat);
    if(!total){total={stat:entry.stat,label:entry.label,value:0,sources:[]};member.totals.push(total);}
    const previous=total.sources.find(row=>row.group===entry.group);
    if(!previous)total.sources.push(entry);else if(previous.value<entry.value)Object.assign(previous,entry);
   }
   const target=source.target||recipient(source.text,source);
   for(const item of parsed.unknown){if(!applies(target))continue;const note={owner:source.owner,source:source.name,...item};if(!member.unresolved.some(row=>row.source===note.source&&row.reason===note.reason))member.unresolved.push(note);}
   if(source.target==='unconfirmed'&&parsed.modifiers.length&&!member.unresolved.some(row=>row.source===source.name))member.unresolved.push({owner:source.owner,source:source.name,text:buffPlain(source.text),reason:'Effect recipient is unspecified'});
  }
 }
 const order=['attack','damage','damage_vulnerability','crit_rate','crit_damage','attack_speed','defense','health','damage_reduction','movement_speed'];
 for(const member of output){
  for(const total of member.totals)total.value=round(total.sources.reduce((sum,row)=>sum+row.value,0));
  member.totals.sort((a,b)=>(order.includes(a.stat)?order.indexOf(a.stat):a.stat.startsWith('specific:')?100:50)-(order.includes(b.stat)?order.indexOf(b.stat):b.stat.startsWith('specific:')?100:50)||a.label.localeCompare(b.label));
 }
 return output;
}
