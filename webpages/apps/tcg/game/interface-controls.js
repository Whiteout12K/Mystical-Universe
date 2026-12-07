// UI-only state survives board rerenders. No card data, observers, or engine calls.
const state={hidden:false,mana:true,tools:false};
const icon=(name)=>name==='hide'?'◧':name==='show'?'◨':'⋯';
export function mountMatchControls(app,{button}){
 const mana=app.querySelector('.tcg-mana'),utility=app.querySelector('.tcg-match-utility');
 if(!mana||!utility)return;
 const manaItems=document.createElement('div');manaItems.className='tcg-mana-items';manaItems.append(...mana.childNodes);
 const manaToggle=button('Mana',()=>{state.mana=!state.mana;paint();},'tcg-mana-toggle');manaToggle.setAttribute('aria-controls','tcg-mana-items');manaItems.id='tcg-mana-items';mana.replaceChildren(manaToggle,manaItems);
 const tools=document.createElement('div');tools.className='tcg-utility-items';tools.id='tcg-utility-items';tools.append(...utility.childNodes);
 const toolsToggle=button(icon('tools')+' Tools',()=>{state.tools=!state.tools;paint();},'tcg-tools-toggle');toolsToggle.setAttribute('aria-controls',tools.id);utility.replaceChildren(toolsToggle,tools);
 const toggle=button('',()=>{state.hidden=!state.hidden;paint();},'tcg-controls-toggle');
 toggle.setAttribute('aria-controls','tcg-mana-items tcg-utility-items tcg-turn-actions');app.append(toggle);
 function paint(){
  app.classList.toggle('tcg-controls-collapsed',state.hidden);
  mana.classList.toggle('is-compact-mana',!state.mana);utility.classList.toggle('is-compact-tools',!state.tools);
  manaItems.hidden=!state.mana;tools.hidden=!state.tools;
  manaToggle.setAttribute('aria-expanded',String(state.mana));manaToggle.setAttribute('aria-label',state.mana?'Collapse mana':'Expand mana');
  toolsToggle.setAttribute('aria-expanded',String(state.tools));toolsToggle.setAttribute('aria-label',state.tools?'Collapse battle tools':'Expand battle tools');
  const label=state.hidden?'Show game controls':'Hide game controls';toggle.textContent=icon(state.hidden?'show':'hide');toggle.title=label;toggle.setAttribute('aria-label',label);toggle.setAttribute('aria-expanded',String(!state.hidden));
  for(const panel of app.querySelectorAll('.tcg-mana,.tcg-side-controls,.tcg-tray-controls,.tcg-match-utility')){panel.toggleAttribute('inert',state.hidden);panel.setAttribute('aria-hidden',String(state.hidden));}
 }
 paint();
}
