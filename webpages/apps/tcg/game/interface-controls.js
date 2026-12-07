export function controlIcon(kind){
 const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');svg.setAttribute('focusable','false');
 const shape=(tag,attrs)=>{const n=document.createElementNS(ns,tag);for(const [key,value]of Object.entries(attrs))n.setAttribute(key,String(value));svg.append(n);};
 if(kind==='pause'){for(const x of [7,14])shape('rect',{x,y:5,width:3,height:14,rx:1,fill:'currentColor'});}
 else{shape('rect',{x:3.5,y:4,width:17,height:16,rx:2,fill:'none',stroke:'currentColor','stroke-width':1.7});shape('path',{d:'M10 4v16',stroke:'currentColor','stroke-width':1.5});shape('path',{d:kind==='show'?'m14 9 3 3-3 3':'m17 9-3 3 3 3',fill:'none',stroke:'currentColor','stroke-width':1.7,'stroke-linecap':'round','stroke-linejoin':'round'});}
 return svg;
}
// UI-only preferences survive board rerenders without touching game state.
const state={hidden:false,mana:true};
export function mountMatchControls(app,{button}){
 const mana=app.querySelector('.tcg-mana');if(!mana)return;
 const items=document.createElement('div');items.className='tcg-mana-items';items.id='tcg-mana-items';items.append(...mana.childNodes);
 const manaToggle=button('Mana',()=>{state.mana=!state.mana;paint();},'tcg-mana-toggle');manaToggle.setAttribute('aria-controls',items.id);mana.replaceChildren(manaToggle,items);
 const toggle=button('',()=>{state.hidden=!state.hidden;paint();},'tcg-controls-toggle');toggle.setAttribute('aria-controls','tcg-mana-items tcg-tray-controls');app.append(toggle);
 const tray=app.querySelector('.tcg-tray-controls');if(tray)tray.id='tcg-tray-controls';
 function paint(){
  app.classList.toggle('tcg-controls-collapsed',state.hidden);mana.classList.toggle('is-compact-mana',!state.mana);items.hidden=!state.mana;
  manaToggle.setAttribute('aria-expanded',String(state.mana));manaToggle.setAttribute('aria-label',state.mana?'Collapse mana':'Expand mana');
  const label=state.hidden?'Show game controls':'Hide game controls';toggle.replaceChildren(controlIcon(state.hidden?'show':'hide'));toggle.title=label;toggle.setAttribute('aria-label',label);toggle.setAttribute('aria-expanded',String(!state.hidden));
  for(const panel of [mana,tray].filter(Boolean)){panel.toggleAttribute('inert',state.hidden);panel.setAttribute('aria-hidden',String(state.hidden));}
 }
 paint();
}
