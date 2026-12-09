import {glossaryEntry} from './effect-glossary.js';
export const effectNameCase=text=>text.toLowerCase().replace(/(^|[\s-])(\p{L})/gu,(_,space,letter)=>space+letter.toUpperCase()).replace(/\b(?:Hp|Atk|Def|Int|Dp)\b/g,word=>word.toUpperCase());
// Only explicitly bracketed effects are references; ordinary prose stays untouched.
export function effectReference(text){
 const match=String(text).match(/\[([^\[\]]+)\]/);if(!match)return null;
 const entry=glossaryEntry(match[1]);if(!entry)return null;
 return {start:match.index,end:match.index+match[0].length,text:'['+effectNameCase(match[1])+']',entry};
}
export function bracketEffectFragment(text,start,reference){
 if(!reference)return text;
 const left=Math.max(start,reference.start),right=Math.min(start+text.length,reference.end);if(left>=right)return text;
 return text.slice(0,left-start)+reference.text.slice(left-reference.start,right-reference.start)+text.slice(right-start);
}
