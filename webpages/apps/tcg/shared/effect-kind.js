import {statusCodex,statusIdFromName} from './status-codex.js';
// Classification is display metadata: never change stored status IDs or bracket names.
export function effectKind(text,unit=null){
 const raw=String(text).match(/\[([^\]]+)\]/)?.[1]||String(text),name=raw.replace(/^(?:Buff|Debuff)\s*-\s*/i,'').trim(),status=statusCodex[statusIdFromName(name)];
 if(status)return status.kind==='buff'?'Buff':status.kind==='neutral'?'Marker':'Debuff';
 if(/^(?:(?:light|water|fire|wind|shadow|earth|colorless)\s+)?(?:element resistance|element boost|boost|grounded|regrowth|bastion|enlightened)$/i.test(name))return 'Buff';
 if(/^(?:(?:light|water|fire|wind|shadow|earth|colorless)\s+)?(?:weakened|vulnerable)$/i.test(name))return 'Debuff';
 const modifier=unit?.modifiers?.find(m=>m.label?.toLowerCase()===name.toLowerCase());
 if(modifier){if(modifier.kind==='stats')return Object.values(modifier.stats||{}).some(v=>v<0)?'Debuff':'Buff';return modifier.amount<0?'Debuff':'Buff';}
 return '';
}
// Category belongs in the opened explanation, not in compact status chips.
export function prependEffectKind(parent,label,unit=null){
 const kind=effectKind(label,unit);if(!kind||parent.querySelector(':scope>.tcg-effect-kind'))return;
 const category=document.createElement('span');category.className='tcg-effect-kind';category.textContent=kind+' - ';parent.prepend(category);
}
