const el=(tag,cls,text)=>{const n=document.createElement(tag);n.className=cls;if(text!==undefined)n.textContent=text;return n;};
export function cardFilters(onChange,initial={}){
 const bar=el('div','tcg-library-filters'),search=el('input',''),controls={query:search};search.type='search';search.placeholder='Name or rules…';search.setAttribute('aria-label','Search cards');search.value=initial.query||'';
 bar.append(search);
 for(const [key,label,values]of [['type','Card Type',['character','location','skill','equipment','district']],['affinity','Affinity',['light','shadow','fire','water','wind','earth']],['cost','Mana Cost',['0','1','2','3','4','5','6','7']]]){
  const select=el('select','');select.setAttribute('aria-label',label);select.append(new Option('All '+(key==='type'?'Types':key==='cost'?'Costs':'Affinities'),''));for(const v of values)select.append(new Option(key==='cost'?(v==='7'?'7+':v):v[0].toUpperCase()+v.slice(1),v));select.value=initial[key]||'';controls[key]=select;bar.append(select);
 }
 const read=()=>Object.fromEntries(Object.entries(controls).map(([k,c])=>[k,c.value]));for(const c of Object.values(controls))c.addEventListener(c===search?'input':'change',()=>onChange(read()));
 return {bar,read,controls};
}
