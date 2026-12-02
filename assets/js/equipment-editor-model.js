import {validateDocument} from './skill-editor-model.js';
export const equipmentEditors={weapons:{name:'Weapons',singular:'Weapon',file:'data-weapon.json',prefix:'w'},accessories:{name:'Accessories',singular:'Accessory',file:'data-accessory.json',prefix:'a'},artifacts:{name:'Artifacts',singular:'Artifact',file:'data-artifact.json',prefix:'o'}};
export function validateEquipment(data,kind){
 validateDocument(data);const config=equipmentEditors[kind];if(!config)throw Error('Unknown equipment category.');
 for(const [id,item]of Object.entries(data)){
  if(!new RegExp('^'+config.prefix+'[1-9]\\d*$').test(id))throw Error('Use IDs such as '+config.prefix+'1.');
  if(typeof item.name!=='string'||item.type!==config.singular)throw Error(id+' needs a name and type '+config.singular+'.');
  if(item[kind==='artifacts'?'artifact_id':'id']!==Number(id.slice(1)))throw Error(id+' must match its numeric ID.');
  for(const [key,value]of Object.entries(item))if(key.endsWith('_img')&&(typeof value!=='string'||value&&!/^\/images\/[^\s<>"']+$/.test(value)))throw Error(id+' images must use a website image path.');
  if(item.reference_sections!==undefined&&(!Array.isArray(item.reference_sections)||item.reference_sections.some(s=>!s||typeof s.title!=='string'||!Array.isArray(s.paragraphs)||s.paragraphs.some(p=>typeof p!=='string'))))throw Error(id+' has invalid reference sections.');
  if(item.set_bonuses!==undefined&&(!Array.isArray(item.set_bonuses)||item.set_bonuses.some(s=>!s||!Number.isInteger(s.pieces)||!Array.isArray(s.description)||s.description.some(p=>typeof p!=='string'))))throw Error(id+' has invalid set bonuses.');
 }
 return data;
}
export function serializeEquipment(data,kind,original=''){
 validateEquipment(data,kind);if(original&&JSON.stringify(JSON.parse(original))===JSON.stringify(data))return original;
 function format(value,depth,key=''){
  if(value===null||typeof value!=='object')return JSON.stringify(value);
  const pad=' '.repeat(depth);
  if(Array.isArray(value)){
   if(!value.length)return '[]';
   if(value.every(v=>v===null||typeof v!=='object'))return '['+value.map(v=>JSON.stringify(v)).join(', ')+']';
   return '[\n'+value.map(v=>' '.repeat(depth+2)+format(v,depth+2,['reference_stats','dynamic_values'].includes(key)?'inline':'')).join(',\n')+'\n'+pad+']';
  }
  if(['source','stat_change_by_level','base_damage','inline'].includes(key)||/^value\d+$/.test(key))return '{'+Object.entries(value).map(([k,v])=>JSON.stringify(k)+': '+JSON.stringify(v)).join(', ')+'}';
  return '{\n'+Object.entries(value).map(([k,v])=>' '.repeat(depth+2)+JSON.stringify(k)+': '+format(v,depth+2,k)).join(',\n')+'\n'+pad+'}';
 }
 return '{\n'+Object.entries(data).map(([id,item])=>'  '+JSON.stringify(id)+': '+format(item,2)).join(',\n\n')+'\n}\n';
}
export function newEquipment(kind,id,template){
 const item=structuredClone(template);item[kind==='artifacts'?'artifact_id':'id']=Number(id.slice(1));item.name='New '+equipmentEditors[kind].singular;
 for(const key of Object.keys(item))if(/_img$/.test(key)||/^piece_num_\d+_name$/.test(key)||key==='restriction'||key==='seal_ring_name')item[key]='';
 item.reference_sections=[];if(item.set_bonuses)item.set_bonuses=[];delete item.source;delete item.reference_notes;
 return item;
}

// Equipment paragraphs remain strings; matching style arrays keep spacing editable.
export function editEquipmentParagraphs(section,key,index,action){
 const list=section[key],styleKey=key+'_styles';
 if(action==='add'){
  const styles=section[styleKey]||Array.from(list,()=>({}));
  list.push('');styles.push({paddingTop:7});section[styleKey]=styles;return;
 }
 const styles=section[styleKey];
 if(action==='duplicate'){list.splice(index+1,0,list[index]);if(styles)styles.splice(index+1,0,structuredClone(styles[index]||{}));}
 else if(action==='remove'){list.splice(index,1);if(styles)styles.splice(index,1);}
 else if((action===-1||action===1)&&index+action>=0&&index+action<list.length){
  [list[index],list[index+action]]=[list[index+action],list[index]];
  if(styles)[styles[index],styles[index+action]]=[styles[index+action]||{},styles[index]||{}];
 }
}
