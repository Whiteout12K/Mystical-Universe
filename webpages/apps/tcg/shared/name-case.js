// Bracketed effect and element names always read in Title Case: [Water Boost], [Midnight Frost].
export const nameCase=text=>String(text??'').toLowerCase().replace(/(^|[\s-])(\p{L})/gu,(_,space,letter)=>space+letter.toUpperCase()).replace(/\b(?:Hp|Atk|Def|Int|Dp)\b/g,word=>word.toUpperCase());
export const bracketCase=text=>String(text??'').replace(/\[([^\[\]\r\n]+)\]/g,(_,value)=>'['+nameCase(value)+']');
// Escape text for use inside a regular expression.
export const escapeRegExp=value=>String(value).replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
