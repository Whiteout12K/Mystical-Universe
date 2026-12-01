// Shared authoring/storage conversion. HTML stays compatible with data-dmg renderers.
const numeric=/[+−-]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?/g;
const number=value=>Number(String(value).replace(/,/g,'').replace('−','-'));
const attr=tag=>tag.match(/\bdata-dmg\s*=\s*["']([^"']+)["']/i)?.[1];
const contentKey=key=>/^(?:description\d*|text|paragraphs)$/.test(key);
export function inferValueType(context,unit){
 const text=context.replace(/<[^>]*>/g,' ').replace(/&(?:nbsp|#160);/g,' ').toLowerCase(),position=text.indexOf('|value|');
 const before=position<0?'':text.slice(0,position).split(/[.;!?]\s+/).at(-1),after=(position<0?text:text.slice(position+7)).split(/[.;!?]\s+/)[0];
 if(unit==='%'&&/^\s*%?\s*(?:of|from)\s+(?:[a-z’' ]{0,25})?(?:attack|health|defense)/.test(after)){
  if(/heal|recover|regenerat/.test(before)&&!/damage|deal/.test(before))return 'healing';
  if(/damage|deal/.test(before)||/damage/.test(after))return 'damage';
 }
 if(unit!=='%'&&/^\s*(?:seconds?|secs?|s\b)/.test(after))return 'duration';
 const types={duration:/seconds?|cooldown|duration/g,chance:/chance|probability/g,healing:/heal(?:ing)?|recover|regenerat/g,damage:/damage|dealing|deal\b/g,resource:/energy|mana|\bmp\b|stamina/g,stat_modifier:/attack|defense|health|crit|piercing|resistance|speed|stats?/g,count:/stacks?|times|targets?|swords?|blades?/g,distance:/meters?|radius|range/g};
 let result='value',best=Infinity;
 for(const [type,pattern]of Object.entries(types))for(const match of text.matchAll(pattern)){
  const distance=position<0?match.index:Math.min(Math.abs(match.index-position),Math.abs(match.index+match[0].length-position));
  const score=distance-(['damage','healing'].includes(type)?8:0);
  if(score<best){best=score;result=type;}
 }
 if(best<75)return result;
 return 'value';
}
const statTerms=[
 ['healing_rate',/healing rate/g],['crit_dmg',/crit(?:ical)?(?: hit)? damage/g],['crit_rate',/crit(?:ical)?(?: hit)? rate/g],['mana_regen',/(?:mana|mp) regen(?:eration)?/g],['attack_speed',/attack speed/g],['movement_speed',/movement speed/g],['energy_gauge',/energy gauge/g],['damage_received',/(?:received|incoming) damage/g],['health_consumed',/health consumed/g],['health',/(?:max(?:imum)? )?(?:health|hp)\b/g],['attack',/attack\b/g],['defense',/defen[sc]e\b/g],['mana',/(?:mana|mp)\b/g],['stamina',/stamina\b/g],['piercing',/piercing\b/g],['resistance',/resistance\b/g],['damage',/damage\b/g]
];
function statMatches(text){
 const found=[];
 for(const [stat,pattern]of statTerms)for(const match of text.matchAll(pattern)){
  if(found.some(item=>match.index>=item.index&&match.index<item.end))continue;
  found.push({stat,index:match.index,end:match.index+match[0].length});
 }
 return found.sort((a,b)=>a.index-b.index);
}
export function inferValueReference(context,unit){
 const plain=context.replace(/<[^>]*>/g,' ').replace(/&(?:nbsp|#160);/g,' ').toLowerCase();
 const [before='',after='']=plain.split('|value|');
 const suffix=after.replace(/^\s*%?\s*/,'');
 const basis={stat:null,owner:'unspecified',measure:'unspecified'};
 // Only explicit "of/from" wording establishes a stat basis; nearby stat names alone do not.
 const ratio=suffix.match(/^(?:of|from)\s+(.+)/s);
 if(ratio){
  const phrase=ratio[1].split(/[.;!?]|\b(?:as damage|per hit|per second|then|but)\b/)[0];
  const stat=statMatches(phrase)[0];
  if(stat){
   basis.stat=stat.stat;
   const owner=phrase.slice(0,stat.end);
   if(/\b(?:their|target|opponent|enemy|enemies|allies|ally|active character)\b/.test(owner))basis.owner='target';
   else if(/\b(?:inflictor|attacker|caster)\b/.test(owner))basis.owner='source';
   else if(/\{\{possessive:c\d/.test(owner))basis.owner='character';
   else if(/\b(?:self|own|his|her|equipping character)|\{\{possessive\}\}/.test(owner)||!/[’']s/.test(owner))basis.owner='self';
   const character=owner.match(/\{\{possessive:(c\d+[a-z]?)\}\}/);if(character)basis.character_id=character[1];
   basis.measure=/\bmax(?:imum)?\b/.test(owner)?'maximum':/\bbase\b/.test(owner)?'base':/\b(?:current|remaining)\b/.test(owner)?'current':'unspecified';
  }
 }
 const clause=before.split(/[.;!?]\s+/).at(-1);
 let affected=[];
 if(!basis.stat){
  // Buff wording identifies the changed stat, separately from a damage/healing scaling basis.
  const modifier=clause.match(/(?:increase|decrease|reduce|boost|gain|raises?|lowers?)(?:s|d)?\s+(.{0,90}?)(?:\s+by)?\s*$/);
  if(modifier)affected=[...new Set(statMatches(modifier[1]).map(item=>item.stat))];
 }
 return {basis,affected_stats:affected};
}
export function dynamicDefinition(record,key){return Array.isArray(record.dynamic_values)?record.dynamic_values.find(value=>value.key===key):record.dynamic_values?.[key];}
export function normalizeValueRecord(record,{scales=true,preserveLiterals=false}={}){
 const entries=Array.isArray(record.dynamic_values)?record.dynamic_values.map(value=>[value.key,value]):Object.entries(record.dynamic_values||{});
 const metadata=new Map(entries),original={...(record.base_damage||{}),...Object.fromEntries(entries.filter(([,value])=>Number.isFinite(value.base)).map(([key,value])=>[key,value.base]))};
 const values={},definitions={};let order=0;
 function add(base,oldKey,context,unit=''){
  if(!Number.isFinite(base))return null;
  const key='value'+(++order),previous=metadata.get(oldKey);
  values[key]=base;
  definitions[key]={order,base,unit,type:inferValueType(context,unit),scaling:!scales?'fixed':previous?.scaling||((oldKey||!preserveLiterals)?'skill-level':'fixed'),...inferValueReference(context,unit)};
  return '<span data-dmg="'+key+'"></span>';
 }
 function html(source){
  const markers=[];
  // Existing markers may have editable text inside; that text takes priority over the saved base.
  source=source.replace(/<span\b[^>]*\bdata-dmg\s*=\s*["'][^"']+["'][^>]*>[\s\S]*?<\/span>/gi,(tag,offset)=>{
   const key=attr(tag),text=tag.replace(/<[^>]*>/g,'').trim();
   const base=text&&/^[+−-]?[\d,.]+$/.test(text)&&(!preserveLiterals||metadata.has(key)||original[key]===undefined)?number(text):original[key];
   const index=markers.push({key,base,context:source.slice(Math.max(0,offset-90),offset)+'|VALUE|'+source.slice(offset+tag.length,offset+tag.length+100),unit:/^(?:\s|<\/[^>]+>)*%/.test(source.slice(offset+tag.length))?'%':''})-1;
   return '\uE000'+index+'\uE001';
  });
  let bold=0,cursor=0;const stack=[];
  return source.split(/(<[^>]+>)/g).map(part=>{
   const partOffset=cursor;cursor+=part.length;
   if(part.startsWith('<')){
    const closing=part.match(/^<\/([a-z0-9]+)/i),opening=part.match(/^<([a-z0-9]+)/i);
    if(closing){const at=stack.map(entry=>entry.tag).lastIndexOf(closing[1].toLowerCase());if(at>=0){for(const entry of stack.splice(at))if(entry.bold)bold--;}}
    else if(opening&&!/\/>$/.test(part)&&!/^<(?:br|img|hr)\b/i.test(part)){const isBold=/^(b|strong)$/i.test(opening[1])||/class\s*=\s*["'][^"']*\bcodex-value\b/i.test(part)||/font-weight\s*:\s*(?:bold|[6-9]00)/i.test(part);stack.push({tag:opening[1].toLowerCase(),bold:isBold,fixed:/class\s*=\s*["'][^"']*\bskill-static\b/i.test(part)});if(isBold)bold++;}
    return part;
   }
   let pieceCursor=0;
   return part.split(/(\uE000\d+\uE001|\[[^\]]*\]|\{\{[^}]*\}\}|&(?:#[0-9]+|#x[0-9a-f]+|[a-z]+);)/gi).map(piece=>{
    const pieceOffset=pieceCursor;pieceCursor+=piece.length;
    const marker=piece.match(/^\uE000(\d+)\uE001$/);
    if(marker){const value=markers[Number(marker[1])];if(!bold&&metadata.has(value.key)&&Number.isFinite(value.base))return String(value.base);const token=add(value.base,value.key,value.context,value.unit)||'<span data-dmg="'+value.key+'"></span>';return bold?token:'<b>'+token+'</b>';}
    if(stack.some(entry=>entry.fixed)||!bold||piece.startsWith('[')||piece.startsWith('{{')||/^&[^;]+;$/.test(piece))return piece;
    return piece.replace(numeric,(match,offset)=>{
     if(/[\w]/.test(piece[offset-1]||'')||/[a-z0-9_]/i.test(piece[offset+match.length]||''))return match;
     const position=partOffset+pieceOffset+offset;
     const unit=/^(?:\s|<\/[^>]+>)*%/.test(source.slice(position+match.length))?'%':'';
     const token=add(number(match),null,source.slice(Math.max(0,position-80),position)+'|VALUE|'+source.slice(position+match.length,position+match.length+100),unit);return token?(match.startsWith('+')?'+':'')+token:match;
    });
   }).join('');
  }).join('');
 }
 function walk(value,key=''){
  if(typeof value==='string'&&contentKey(key))return html(value);
  if(Array.isArray(value))return value.map(item=>walk(item,key));
  if(value&&typeof value==='object'){
   for(const [field,child]of Object.entries(value))if(!['base_damage','dynamic_values'].includes(field))value[field]=walk(child,field);
  }
  return value;
 }
 walk(record);
 if(order){record.base_damage=values;record.dynamic_values=definitions;}
 else if(record.dynamic_values){delete record.base_damage;delete record.dynamic_values;}
 return record;
}
export function fixedSkillValues(id='',record={}){return /^T\d/i.test(id)||/(?:^|-)Dupes/i.test(id)||/technical|star levels?/i.test(record.type||'');}
export function normalizeValueDocument(data,{catalog=false,preserveLiterals=false}={}){
 for(const [id,record]of Object.entries(data))normalizeValueRecord(record,{scales:!catalog&&!fixedSkillValues(id,record),preserveLiterals});
 return data;
}
export function dynamicValue(record,key,level=1){
 const definition=dynamicDefinition(record,key),base=definition?.base??record.base_damage?.[key];if(base===undefined)return undefined;
 return base*(definition?.scaling==='fixed'||fixedSkillValues('',record)?1:1+(record.level_multiplier??0.1)*(level-1));
}
export function resolveDynamicHTML(text,record,level=1){
 return String(text||'').replace(/<span\b[^>]*\bdata-dmg\s*=\s*["']([^"']+)["'][^>]*>[\s\S]*?<\/span>/gi,(tag,key)=>{
  const value=dynamicValue(record,key,level);return value===undefined?tag:String(Number(value.toFixed(6)));
 });
}
