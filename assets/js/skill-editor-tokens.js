const escapePattern=value=>value.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
export const matchTokenCase=(word,value)=>word===word.toUpperCase()?value.toUpperCase():/^[A-Z]/.test(word)?value[0].toUpperCase()+value.slice(1):value;
const tokenCase=matchTokenCase;
// Her is an object in “give her a shield”, but possessive in “give her weapon”.
// Work with the surrounding visible text, including across inline formatting.
const visibleText=text=>text.replace(/<[^>]*>/g,'').replace(/&nbsp;|&#160;|&#xa0;/gi,' ').replace(/\u00a0/g,' ');
function objectComplement(after,before=''){
 const previous=visibleText(before),next=visibleText(after).trimStart();
 // Causative/result clauses take an object before an adjective or verb.
 // “makes her immune” differs from “makes her weapon immune”.
 if(!/\b(?:mak(?:e|es|ing)|made|render(?:s|ed|ing)?|keep(?:s|ing)?|kept|leav(?:e|es|ing)|left|turn(?:s|ed|ing)?)\s*$/i.test(previous))return false;
 return /^(?:(?:temporarily|completely|fully|briefly|nearly|almost|more|less|very|highly|especially|increasingly)\s+)*(?:immune|invulnerable|invincible|invisible|visible|untargetable|uncontrollable|unstoppable|intangible|unaffected|unable|able|resistant|stronger|weaker|faster|slower|strong|weak|fast|slow|vulnerable|immobile|mobile|stationary|airborne|afloat|unconscious|conscious|silent|alive|dead|safe|hidden|stunned|frozen|rooted|protected|empowered|charged|attack|heal|move|cast|gain|use|take|deal|run|fight)\b/i.test(next);
}
function possessiveContext(after,before=''){
 if(objectComplement(after,before))return false;
 const next=visibleText(after).trimStart();
 if(!next||/^[.,;:!?)}]/.test(next))return false;
 if(/^(?:a|an|the|another|him|her|them|his|hers|and|or|but|who|whom|which|that|is|was|has|had|will|would|can|could|does|did|to|for|with|from|on|in|as|than|when|while|until|after|before|during|without|at|by|into|through)\b/i.test(next))return false;
 const transfer=/\b(?:giv(?:e|es|ing)|gave|grant(?:s|ed|ing)?|offer(?:s|ed|ing)?|send(?:s|ing)?|sent|provid(?:e|es|ed|ing))\s*$/i.test(before);
 if(transfer&&/^(?:\[|\{\{effect:|[+−-]?\d|some\b|more\b)/i.test(next))return false;
 // Clear action clauses follow an object: “watch her attack”, “let her heal”.
 if(/\b(?:let|lets|watch|watches|see|sees|help|helps|make|makes|made)\s*$/i.test(before)&&/^(?:attack|heal|move|cast|gain|use|take|deal|run|fight)\b/i.test(next))return false;
 return /^(?:\{\{|\[|[a-z])/i.test(next);
}
export function repairPronounTokens(text){
 return String(text).replace(/\{\{(object|possessive)(:c\d+[a-z]?(?::\d+)?)?\}\}/gi,(token,kind,reference='',offset,source)=>{
  const following=source.slice(offset+token.length),preceding=source.slice(0,offset);
  if(kind.toLowerCase()==='possessive')return objectComplement(following,preceding)?'{{'+tokenCase(kind,'object')+reference+'}}':token;
  // Only repair clear possessive noun phrases; ambiguous clauses stay authored.
  const after=source.slice(offset+token.length),visible=after.replace(/<[^>]*>/g,'').replace(/&nbsp;/gi,' ').trimStart();
  if(!/^(?:own\s+|(?:max(?:imum)?|base|current|total|remaining|elemental|physical|basic|special|ultimate|technical)\s+)*(?:attack|health|defen[cs]e|mana|energy|damage|crit(?:ical)?|resistance|weapon|accessor(?:y|ies)|artifacts?|skills?|abilities|allies|team|shield|body|hands?|sword|power|movement|speed)\b/i.test(visible))return token;
  return possessiveContext(after,source.slice(0,offset))?'{{'+tokenCase(kind,'possessive')+reference+'}}':token;
 });
}
// Text only: callers walk HTML text nodes so attributes and CSS classes stay intact.
export function tokenizeCharacterText(text,character={}, {pronouns=false,before='',after=''}={}){
 const names=[...new Set([character.name,character.nickname].filter(value=>typeof value==='string'&&value.trim()).map(value=>value.trim()))].sort((a,b)=>b.length-a.length);
 const namesPattern=names.length?new RegExp('(?<![\\p{L}\\p{N}_])(?:'+names.map(escapePattern).join('|')+')(?![\\p{L}\\p{N}_])','giu'):null;
 const input=repairPronounTokens(String(text));let position=0;
 return input.split(/(\{\{[^}]*\}\}|\[[^\]]*\]|https?:\/\/\S+)/g).map(part=>{
  const partStart=position;position+=part.length;
  if(/^(?:\{\{|\[|https?:\/\/)/.test(part))return part;
  if(namesPattern)part=part.replace(namesPattern,'{{nickname}}');
  return part.split(/(\{\{[^}]*\}\})/g).map(segment=>{
   if(segment.startsWith('{{')||!pronouns)return segment;
   return segment.replace(/\b(he|she|himself|herself|him|hers|his|her)(?:([’'])(s|ll|re))?\b/gi,(word,pronoun,apostrophe,ending,offset,source)=>{
    const lower=pronoun.toLowerCase();let key;
    if(lower==='he'||lower==='she')key='subject';
    else if(lower==='him')key='object';
    else if(lower==='himself'||lower==='herself')key='reflexive';
    else if(lower==='hers')key='possessive_pronoun';
    else{
     const next=(source.slice(offset+word.length)+input.slice(partStart+part.length)+after).trimStart();
     const possessive=possessiveContext(next,before+source.slice(0,offset));
     key=possessive?'possessive':lower==='his'?'possessive_pronoun':'object';
    }
    return '{{'+tokenCase(pronoun,key)+'}}'+(ending?({s:' is',ll:' will',re:' are'}[ending.toLowerCase()]||''):'');
   });
  }).join('');
 }).join('');
}
export const editableTokenPattern=/\{\{((?:nickname|subject|object|possessive_pronoun|possessive|reflexive)(?::c\d+[a-z]?(?::\d+)?)?)\}\}/gi;

export function tokenDisplayText(token,roster,currentId,variantIndex=0){
 const [kind,id,index]=String(token).split(':');
 const entry=roster[id||currentId]||{};
 const person=(id?(index===undefined?null:entry.skill_variants?.[Number(index)]):entry.skill_variants?.[Number(variantIndex)])||entry;
 if(kind==='nickname')return person!==entry?(person.nickname||person.name?.split(' ')[0]||entry.nickname||entry.name||'Character'):(entry.nickname||entry.name||'Character');
 const gender=String(person.gender||'neutral').toLowerCase();
 const forms=gender==='male'?{subject:'he',object:'him',possessive:'his',possessive_pronoun:'his',reflexive:'himself'}:gender==='female'?{subject:'she',object:'her',possessive:'her',possessive_pronoun:'hers',reflexive:'herself'}:{subject:'they',object:'them',possessive:'their',possessive_pronoun:'theirs',reflexive:'themself'};
 const word=forms[kind.toLowerCase()];
 return word?matchTokenCase(kind,word):'{{'+token+'}}';
}
