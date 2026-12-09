// Presentation helpers only; the engine always evaluates the original condition.
export function restingCondition(c){
 if(!c||Object.keys(c).some(k=>!['left','operator','right'].includes(k))||!c.left||Object.keys(c.left).some(k=>!['of','stat'].includes(k))||c.left.stat!=='rested'||!['self','target'].includes(c.left.of)||typeof c.right!=='number')return null;
 const compare={eq:(a,b)=>a===b,ne:(a,b)=>a!==b,gte:(a,b)=>a>=b,lte:(a,b)=>a<=b,gt:(a,b)=>a>b,lt:(a,b)=>a<b}[c.operator||'gte'];
 if(!compare||compare(0,c.right)===compare(1,c.right))return null;
 return {subject:c.left.of,resting:compare(1,c.right)};
}
export function cardCondition(ability){
 const readyOnly=ability.effects?.length&&ability.effects.every(e=>e.type==='ready');
 function display(c){
  const state=restingCondition(c);
  if(readyOnly&&state?.resting&&ability.effects.some(e=>{const target=e.target||ability.target||'self';return state.subject==='self'?target==='self':['ally','self-or-ally','character','event-target'].includes(target);}))return null;
  if(c?.all){const all=c.all.map(display).filter(Boolean),rest={...c};delete rest.all;if(all.length)rest.all=all;return Object.keys(rest).length?rest:null;}
  return c;
 }
 return display(ability.condition);
}
