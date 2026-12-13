import {validateDocument,serializeDocument} from './skill-editor-model.js';
export function effectImage(className){return className?'/images/mlg-assets/Effect-Icons/'+className+'.svg':'';}
const plainObject=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
const inputKey=/^[A-Za-z_$][\w$]*$/;
const reservedInputs=new Set(['__proto__','constructor','prototype','stat','percent','basis','stacks']);
const inputValue=value=>typeof value==='string'||typeof value==='boolean'||Number.isFinite(value);
function validateJScratch(id,game){
 if(!plainObject(game))throw Error(id+'.jscratch must be an object.');
 if(game.duration!==undefined&&game.duration!=='i'&&!(Number.isFinite(game.duration)&&game.duration>0))
  throw Error(id+'.jscratch.duration must be positive seconds or "i".');
 if(game.interval!==undefined&&!(Number.isFinite(game.interval)&&game.interval>0))
  throw Error(id+'.jscratch.interval must be positive seconds.');
 if(game.stackLimit!==undefined&&game.stackLimit!=='unlimited'&&!(Number.isInteger(game.stackLimit)&&game.stackLimit>0))
  throw Error(id+'.jscratch.stackLimit must be a positive integer or "unlimited".');
 if(game.scale!==undefined){
  const scale=game.scale;
  if(!plainObject(scale)||typeof scale.stat!=='string'||!scale.stat.trim()||
     !Number.isFinite(scale.percent)||scale.percent<0||scale.basis!==undefined&&!['target','source'].includes(scale.basis))
   throw Error(id+'.jscratch.scale needs a stat, nonnegative percent, and optional target or source basis.');
 }
 if(game.inputs===undefined)return;
 if(!Array.isArray(game.inputs))throw Error(id+'.jscratch.inputs must be an array.');
 const keys=new Set();
 for(const input of game.inputs){
  if(!plainObject(input)||typeof input.key!=='string'||!inputKey.test(input.key)||reservedInputs.has(input.key)||keys.has(input.key)||
     typeof input.label!=='string'||!input.label.trim()||!inputValue(input.default)||
     input.options!==undefined&&(!Array.isArray(input.options)||!input.options.every(inputValue)||!input.options.includes(input.default)))
   throw Error(id+'.jscratch.inputs needs unique keys, labels, and primitive defaults included in any options.');
  keys.add(input.key);
 }
}
export function validateEffects(data){
 validateDocument(data);
 for(const [id,effect]of Object.entries(data)){
  if(!/^[a-z0-9][a-z0-9-]*$/.test(id))throw Error('Effect IDs use lowercase letters, numbers, and hyphens.');
  if(typeof effect.name!=='string'||typeof effect.class!=='string'||typeof effect.type!=='string')throw Error(id+' needs name, class, and type fields.');
  if(effect.class&&!/^[a-z0-9][a-z0-9-]*$/.test(effect.class))throw Error('Use a lowercase hyphenated effect class.');
  if(effect.icon!=null&&(typeof effect.icon!=='string'||(effect.icon.trim()&&!/^\/images\/[^\s<>"']+$/.test(effect.icon.trim()))))
   throw Error('Effect icons must be blank or use a website image path.');
  if(effect.stat_modifiers!==undefined&&!Array.isArray(effect.stat_modifiers))throw Error(id+'.stat_modifiers must be an array.');
  if(effect.jscratch!==undefined)validateJScratch(id,effect.jscratch);
 }
 return data;
}
export function serializeEffects(data,original=''){
 validateEffects(data);
 if(original&&JSON.stringify(JSON.parse(original))===JSON.stringify(data))return original;
 // Keep the same keyed records, property order, inline styles and compact arrays.
 return serializeDocument(data).replace(/^\{\n/,'{\n\n\n').replace(/\n\n  "/g,'\n\n\n  "');
}
export function newEffect(id){return {name:id.split('-').map(word=>word[0].toUpperCase()+word.slice(1)).join(' '),class:id,icon:effectImage(id),type:'Buff',description:'',stat_modifiers:[],description_style:{paddingTop:7}};}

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
