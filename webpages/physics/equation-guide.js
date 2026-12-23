import {guideEntries,guideById,guideTitle,moduleTitle,sourcesFor} from './articles.js';
import {modules} from './bank.js';
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text)n.textContent=text;if(cls)n.className=cls;return n;};
export function topicLinks(ids,onOpen){
 const div=el('div',null,'article-links');
 for(const id of [...new Set(ids||[])]){if(!guideById.has(id))continue;const a=el('a',guideTitle(id)+' ↗','equation-link');a.href='#equation='+encodeURIComponent(id);a.onclick=e=>{if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;e.preventDefault();onOpen(id);};div.append(a);}
 return div;
}
export function appendArticleBlocks(root,blocks,onOpen){
 for(const block of blocks){
  const section=el('section',null,'answer-review-section');
  section.append(el('h5',block.title));
  // Display the governing equation before its derivation and notation.
  if(block.equation&&block.equation.startsWith('$$'))section.append(el('div',block.equation,'review-equation'));
  for(const p of block.paragraphs)section.append(el('p',p));
  if(block.equation&&!block.equation.startsWith('$$'))section.append(el('div',block.equation,'review-equation'));
  if(block.links?.length)section.append(topicLinks(block.links,onOpen));
  root.append(section);
 }
}
export function appendSources(root,module){
 const sources=sourcesFor(module);
 if(!sources.length)return;
 const d=el('div',null,'article-sources');d.append(el('h5','Further reading'));
 for(const [title,url] of sources){const a=el('a',title);a.href=url;a.target='_blank';a.rel='noopener noreferrer';d.append(a);}
 root.append(d);
}
export function renderGuide(root,initialId,onBack){
 window.physicsMathClear?.(root);
 root.replaceChildren();
 const head=el('div',null,'guide-head'),heading=el('h2','Equation & concept guide');
 head.append(heading);
 if(onBack){const back=el('button','← Return to question','quiet');back.type='button';back.onclick=onBack;head.append(back);}
 root.append(head);
 const controls=el('div',null,'guide-controls'),searchWrap=el('label','Search equations or concepts'),search=el('input');search.type='search';search.placeholder='e.g. Larmor, Fourier, linewidth';searchWrap.append(search);
 const subjectWrap=el('label','Subject'),subject=el('select');subject.add(new Option('All subjects',''));for(const m of modules)subject.add(new Option(m.title,m.id));subjectWrap.append(subject);
 const entryWrap=el('label','Topic'),select=el('select');entryWrap.className='guide-topic';entryWrap.append(select);controls.append(searchWrap,subjectWrap,entryWrap);root.append(controls);
 const nav=el('div',null,'guide-nav'),prev=el('button','← Previous','quiet'),count=el('span'),next=el('button','Next →','quiet');nav.append(prev,count,next);root.append(nav);
 const article=el('article',null,'guide-article');article.tabIndex=-1;root.append(article);
 let current=initialId&&guideById.has(initialId)?initialId:guideEntries[0]?.id,pool=[];
 function display(focus=false){
  window.physicsMathClear?.(article);article.replaceChildren();
  const data=guideById.get(current);
  if(!data||!pool.some(e=>e.id===current)){article.append(el('p','No matching topics. Try a different search.'));prev.disabled=next.disabled=true;count.textContent='0 topics';return;}
  const i=pool.findIndex(e=>e.id===current);select.value=current;prev.disabled=i===0;next.disabled=i===pool.length-1;count.textContent=(i+1)+' of '+pool.length+' topics';
  article.append(el('p',moduleTitle(data.module),'guide-subject'),el('h3',data.title));
  const introduction=data.blocks.filter(b=>['Start here: the basic idea','Picture it in everyday life','Words to know before the equations'].includes(b.title));
  appendArticleBlocks(article,introduction,open);
  if(data.formula)article.append(el('div',data.formula,'review-equation'));
  appendArticleBlocks(article,data.blocks.filter(b=>!introduction.includes(b)),open);
  if(data.links.length){article.append(el('h5','Related equations'),topicLinks(data.links,open));}
  appendSources(article,data.module);
  window.physicsTypeset?.(article);
  if(focus){article.focus({preventScroll:true});article.scrollIntoView({block:'start',behavior:'smooth'});}
 }
 function filter(preferred=current){
  const term=search.value.trim().toLowerCase(),m=subject.value;
  pool=guideEntries.filter(e=>(!m||e.module===m)&&(!term||[e.title,moduleTitle(e.module),e.id,e.formula,...e.blocks.flatMap(b=>b.paragraphs)].join(' ').toLowerCase().includes(term)));
  select.replaceChildren();for(const e of pool)select.add(new Option(e.title,e.id));
  current=pool.some(e=>e.id===preferred)?preferred:pool[0]?.id;select.disabled=!pool.length;display();
 }
 function open(id){if(!guideById.has(id))return;search.value='';subject.value='';current=id;filter(id);article.focus({preventScroll:true});article.scrollIntoView({block:'start',behavior:'smooth'});}
 search.oninput=()=>filter();subject.onchange=()=>filter();select.onchange=()=>{current=select.value;display();};prev.onclick=()=>{current=pool[Math.max(0,pool.findIndex(e=>e.id===current)-1)]?.id;display();};next.onclick=()=>{current=pool[Math.min(pool.length-1,pool.findIndex(e=>e.id===current)+1)]?.id;display();};
 filter(current);
 if(initialId)heading.focus?.();
}
