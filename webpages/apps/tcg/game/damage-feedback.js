// A bounded compositor-only pulse: the element comes from the damaging source,
// never the recipient's own element. No image downloads, particles or idle loop.
export const impactColors={light:'#ffe48c',water:'#75cfff',fire:'#ff9864',wind:'#9be8d1',shadow:'#c299ff',earth:'#c6d987',colorless:'#efe5d3'};
export function impactAffinity(value){return Object.hasOwn(impactColors,value)?value:'colorless';}
export function damageImpact(card,affinity,animate,{reduced=false}={}){
 const element=document.createElement('span'),kind=impactAffinity(affinity);element.className='tcg-element-impact impact-'+kind;element.setAttribute('aria-hidden','true');element.style.setProperty('--impact-color',impactColors[kind]);card.append(element);
 const motion=reduced?[{opacity:.65},{opacity:0}]:[{opacity:0,scale:.45,rotate:'-12deg'},{opacity:.9,scale:1.02,rotate:'0deg',offset:.25},{opacity:0,scale:1.35,rotate:'10deg'}];
 animate(element,motion,{duration:reduced?160:620,easing:'ease-out'},()=>element.remove());
}
