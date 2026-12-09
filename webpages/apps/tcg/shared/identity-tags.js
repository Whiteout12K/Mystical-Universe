import {cardIdentities} from './card-identities.js';
const unique=values=>[...new Set(values.map(v=>String(v).trim()).filter(Boolean))];
const species=new Set(Object.values(cardIdentities).flatMap(c=>c.species||[])),affiliations=new Set(Object.values(cardIdentities).flatMap(c=>c.affiliation||[]));
const plain=value=>String(value||'').replace(/<[^>]*>/g,'').replace(/&amp;/g,'&').replace(/&nbsp;/g,' ').trim();
let patterns=null;
export function registerIdentity(identity){const size=species.size+affiliations.size;for(const name of identity.species||[])species.add(name);for(const name of identity.affiliations||[])affiliations.add(name);if(size!==species.size+affiliations.size)patterns=null;return identity;}
export function identityFor(card){
 const entry=card.print||card,data=card.game||card;
 if(entry.identity||data.identity){const value=entry.identity||data.identity;return registerIdentity({species:unique(value.species||[]),affiliations:unique(value.affiliations||[])});}
 if(entry.subtype&&(!data.type||data.type==='character')){
  const marked=[...String(entry.subtype).matchAll(/<span\b[^>]*class=["'][^"']*species-[^"']*["'][^>]*>(.*?)<\/span>/gi)].map(m=>plain(m[1]));
  const names=unique(plain(entry.subtype).split('/'));
  return registerIdentity({species:names.filter(n=>marked.includes(n)||species.has(n)),affiliations:names.filter(n=>!marked.includes(n)&&!species.has(n))});
 }
 const fallback=cardIdentities[card.name]||{};return {species:[...(fallback.species||[])],affiliations:[...(fallback.affiliation||[])]};
}
export function identityVocabulary(cards=[]){for(const c of cards)if((c.game?.type||c.type)==='character')registerIdentity(identityFor(c));return {species:[...species].sort(),affiliations:[...affiliations].sort()};}
const escape=value=>value.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
export function identityRanges(text){
 const candidates=[];
 patterns??=[...species].map(name=>({name,kind:'species'})).concat([...affiliations].map(name=>({name,kind:'affiliation'}))).map(({name,kind})=>({pattern:new RegExp('(?<![\\p{L}\\p{N}])'+escape(name)+'(?![\\p{L}\\p{N}])','gu'),kind}));
 for(const {kind,pattern}of patterns)for(const match of text.matchAll(pattern))candidates.push({start:match.index,end:match.index+match[0].length,cls:'tcg-identity-'+kind});
 for(const match of text.matchAll(/\bDistrict[ \t]+\d+\b/g))candidates.push({start:match.index,end:match.index+match[0].length,cls:'tcg-identity-affiliation'});
 const selected=[];for(const range of candidates.sort((a,b)=>(b.end-b.start)-(a.end-a.start)))if(!selected.some(r=>r.start<range.end&&r.end>range.start))selected.push(range);return selected.sort((a,b)=>a.start-b.start);
}
