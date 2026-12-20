import roster from '../../../../images/mlg-assets/data-character.json' with {type:'json'};
import {characterTagOptions} from '../shared/character-tags.js';
import {el,button,select} from './fields.js';

const options=characterTagOptions(roster);
const names=new Map(options);

export function characterTagFields(entry,changed){
 const fields=el('fieldset','editor-group editor-character-tags');
 const list=el('div','editor-row-actions'),controls=el('div','editor-identity-controls');
 const chooser=select([], '', 'Choose character tag',()=>{add.disabled=!chooser.value;});
 const add=button('Add Tag',()=>{
  if(!chooser.value)return;
  update([...new Set([...(entry.character_tags||[]),chooser.value])]);
  chooser.focus();
 });
 function update(tags){
  entry.character_tags=tags;
  changed();
  paint();
 }
 function paint(){
  const tags=entry.character_tags||[];
  list.replaceChildren();
  for(const tag of tags){
   const name=names.get(tag)||tag;
   const remove=button(name+' ×',()=>{
    update(tags.filter(value=>value!==tag));
    chooser.focus();
   });
   remove.setAttribute('aria-label','Remove '+name);
   list.append(remove);
  }
  const choices=options.filter(([tag])=>!tags.includes(tag));
  chooser.replaceChildren(new Option(choices.length?'Choose a character…':'All characters are tagged',''),...choices.map(([tag,name])=>new Option(name,tag)));
  chooser.disabled=!choices.length;
  add.disabled=true;
 }
 controls.append(chooser,add);
 fields.append(el('legend','','Character Tags'),list,controls,el('p','editor-note','The card appears in every tagged character’s library. Alternate forms share a tag.'));
 paint();
 return fields;
}
