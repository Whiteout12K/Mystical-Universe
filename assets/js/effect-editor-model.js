import {validateDocument,serializeDocument} from './skill-editor-model.js';
export function effectImage(className){return className?'/images/mlg-assets/Effect-Icons/'+className+'.svg':'';}
export function validateEffects(data){
 validateDocument(data);
 for(const [id,effect]of Object.entries(data)){
  if(!/^[a-z0-9][a-z0-9-]*$/.test(id))throw Error('Effect IDs use lowercase letters, numbers, and hyphens.');
  if(typeof effect.name!=='string'||typeof effect.class!=='string'||typeof effect.type!=='string'||typeof effect.icon!=='string')throw Error(id+' needs name, class, type, and icon fields.');
  if(effect.class&&!/^[a-z0-9][a-z0-9-]*$/.test(effect.class))throw Error('Use a lowercase hyphenated effect class.');
  if(effect.icon&&!/^\/images\/[^\s<>"']+$/.test(effect.icon))throw Error('Effect icons must use a website image path.');
  if(effect.stat_modifiers!==undefined&&!Array.isArray(effect.stat_modifiers))throw Error(id+'.stat_modifiers must be an array.');
 }
 return data;
}
export function serializeEffects(data,original=''){
 validateEffects(data);
 if(original&&JSON.stringify(JSON.parse(original))===JSON.stringify(data))return original;
 // Keep the same keyed records, property order, inline styles and compact arrays.
 return serializeDocument(data).replace(/^\{\n/,'{\n\n\n').replace(/\n\n  "/g,'\n\n\n  "');
}
export function newEffect(id){return {name:id.split('-').map(word=>word[0].toUpperCase()+word.slice(1)).join(' '),class:id,icon:effectImage(id),type:'Buff',description:'',stat_modifiers:[],description_style:{paddingTop:3}};}

export function editEffectDescriptions(effect,index,action){
 const keys=Object.keys(effect).filter(key=>/^description\d*$/.test(key));
 const entries=keys.map(key=>({text:effect[key],...(Object.hasOwn(effect,key+'_style')?{style:structuredClone(effect[key+'_style'])}:{})}));
 if(index<0||index>=entries.length)return effect;
 if(action==='duplicate')entries.splice(index+1,0,structuredClone(entries[index]));
 else if(action==='remove')entries.splice(index,1);
 else if((action===-1||action===1)&&entries[index+action]) [entries[index],entries[index+action]]=[entries[index+action],entries[index]];
 else return effect;
 const result={};let inserted=false;
 const append=()=>{entries.forEach((entry,i)=>{const key='description'+(i?i+1:'');result[key]=entry.text;if(Object.hasOwn(entry,'style'))result[key+'_style']=entry.style;});inserted=true;};
 for(const [key,value]of Object.entries(effect)){
  if(/^description\d*(?:_style)?$/.test(key)){if(!inserted)append();}
  else result[key]=value;
 }
 return result;
}
