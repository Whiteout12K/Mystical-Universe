// Only declarative data is accepted; custom wording never executes as code.
export function validateEffectCustomization(db,builtins={}){
 const names=new Map(Object.entries(builtins).map(([id,d])=>[d.name.toLowerCase(),id]));
 for(const [id,d]of Object.entries(db.statusDefinitions||{})){
  if(['constructor','prototype','__proto__'].includes(id)||!/^[a-z][a-z0-9-]{0,63}$/.test(id)||!d||typeof d!=='object')throw Error('Use a simple, unique effect ID.');
  if(typeof d.name!=='string'||!d.name.trim()||d.name.length>64||/[<>\[\]]/.test(d.name))throw Error('Effect names need 1–64 plain characters without brackets.');
  const name=d.name.trim().toLowerCase();if(names.has(name)&&names.get(name)!==id)throw Error('That effect name is already used.');names.set(name,id);
  if(typeof d.description!=='string'||!d.description.trim()||d.description.length>2000)throw Error('Add an effect description (up to 2000 characters).');
  if(!['buff','debuff'].includes(d.kind))throw Error('Choose Buff or Debuff.');
  if(d.stats&&Object.entries(d.stats).some(([stat,n])=>!['atk','def','int','hp'].includes(stat)||!Number.isInteger(n)||Math.abs(n)>99||stat==='hp'&&n<0))throw Error('Use whole stat changes from −99 to 99; maximum HP cannot be negative.');
  if(!Object.hasOwn(builtins,id)&&!Object.values(d.stats||{}).some(n=>n))throw Error('A new named status needs at least one stat change.');
 }
 for(const [name,text]of Object.entries(db.effectDescriptions||{}))if(!name.trim()||typeof text!=='string'||!text.trim()||text.length>2000)throw Error('Effect explanations need 1–2000 characters.');
}
