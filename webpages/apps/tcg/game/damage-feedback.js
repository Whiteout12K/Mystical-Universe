// A bounded compositor-only pulse: the element comes from the damaging source,
// never the recipient's own element. No image downloads, particles or idle loop.
export const impactColors={light:'#ffe48c',water:'#75cfff',fire:'#ff9864',wind:'#9be8d1',shadow:'#c299ff',earth:'#c6d987',colorless:'#efe5d3'};
export function impactAffinity(value){return Object.hasOwn(impactColors,value)?value:'colorless';}
export function damageImpact(card,affinity,animate,{reduced=false,kind='damage'}={}){
 const color={heal:'#9bdc9e',shield:'#9dcaff',block:'#a4d9ed',attach:'#efd59a'}[kind]||impactColors[impactAffinity(affinity)];
 const element=document.createElement('span');element.className='tcg-element-impact is-'+kind;element.setAttribute('aria-hidden','true');element.style.setProperty('--impact-color',color);card.append(element);
 const motion=reduced?[{opacity:.55},{opacity:0}]:[{opacity:0,scale:.85},{opacity:.85,scale:1,offset:.26},{opacity:0,scale:1.12}];
 animate(element,motion,{duration:reduced?170:360,easing:'ease-out'},()=>element.remove());
}
