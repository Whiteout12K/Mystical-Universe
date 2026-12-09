import {identityFor,identityVocabulary,registerIdentity} from '../shared/identity-tags.js';
import {el,button,select,input} from './fields.js';
const escape=value=>value.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function setCardIdentity(entry,identity){
 entry.identity=registerIdentity({species:[...new Set(identity.species)],affiliations:[...new Set(identity.affiliations)]});
 entry.subtype=[...entry.identity.species.map(name=>'<span class="box species-'+name.toLowerCase().replace(/[^a-z0-9]+/g,'')+'">'+escape(name)+'</span>'),...entry.identity.affiliations.map(escape)].join(' / ');
}
export function identityFields(host,entry,cards,changed){
 const identity=identityFor(entry),vocabulary=identityVocabulary(cards),group=el('fieldset','editor-group editor-identity-fields');group.append(el('legend','','Species & affiliations'));host.append(group);
 for(const [key,label]of [['species','Species'],['affiliations','Affiliations']]){
  const row=el('section','editor-identity-row'),list=el('div','editor-row-actions');row.append(el('strong','',label),list);group.append(row);
  const save=()=>{setCardIdentity(entry,identity);changed(true);};
  for(const name of identity[key]){const remove=button(name+' ×',()=>{identity[key]=identity[key].filter(n=>n!==name);save();});remove.setAttribute('aria-label','Remove '+label+' '+name);list.append(remove);}
  let chosen='';const chooser=select([['','Choose '+label.toLowerCase()+'…'],...vocabulary[key].filter(n=>!identity[key].includes(n))],'','Existing '+label,v=>chosen=v),custom=input('','Custom '+label,()=>{});custom.placeholder='Add custom '+label.toLowerCase();custom.maxLength=80;
  const add=name=>{name=name.trim();if(!name||identity[key].some(n=>n.toLowerCase()===name.toLowerCase()))return;identity[key].push(name);save();};
  const controls=el('div','editor-identity-controls');controls.append(chooser,button('Add',()=>add(chosen)),custom,button('Add Custom',()=>add(custom.value)));row.append(controls);
 }
}
