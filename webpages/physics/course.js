import {articleFor,guideById} from './articles.js';
import {appendArticleBlocks,appendSources,renderGuide} from './equation-guide.js';
import {stages,modules,questions,references} from './bank.js';
import {lessons} from './lessons.js';
import {curriculum,orderedQuestions,curriculumById,curriculumUnits,phases,phaseCounts,firstUnfinished,orderedSummary} from './curriculum.js';
import {renderGuidedLesson,makeCheckpoint} from './guided-learning.js';
const $=id=>document.getElementById(id), all=(s,root=document)=>[...root.querySelectorAll(s)];
const api='/api/physics-progress';
let userId,storageKey,mode='ordered',studyMode='ordered',guidedRead=new Set(),selectedModule=modules[0].id,filtered=[],index=0,selection=null,locked=false,order=[],state={},pending={},syncing=false,timer,notesTimer,activeQuestion;
const known=new Set(questions.map(q=>q.id)), validMark=new Set(['none','work','skilled']);
function cleanEntry(e){return {attempts:Math.max(0,Math.min(100000,Math.trunc(Number(e?.attempts)||0))),correct:Math.max(0,Math.min(100000,Math.trunc(Number(e?.attempts)||0),Math.trunc(Number(e?.correct)||0))),lastCorrect:e?.lastCorrect===true,guidedRead:e?.guidedRead===true,mark:validMark.has(e?.mark)?e.mark:'none',saved:e?.saved===true,note:typeof e?.note==='string'?e.note.slice(0,2000):'',updated:Number.isSafeInteger(e?.updated)&&e.updated>=0&&e.updated<=Date.now()+300000?e.updated:0};}
function cleanMap(data){return Object.fromEntries(Object.entries(data||{}).filter(([k,v])=>known.has(k)&&v&&typeof v==='object').map(([k,v])=>[k,cleanEntry(v)]));}
function entry(q){return cleanEntry(state[q.id]);}
function localSave(){try{localStorage.setItem(storageKey,JSON.stringify({state,pending,module:selectedModule,studyMode,guidedRead:[...guidedRead]}));return true;}catch{$('sync').textContent='Local storage unavailable';return false;}}
function save(q,patch){const e={...entry(q),...patch,updated:Date.now()};if(guidedRead.has(q.id))e.guidedRead=true;state[q.id]=e;pending[q.id]=e;localSave();metrics();renderModules();updateStudyProgress();clearTimeout(timer);timer=setTimeout(sync,750);}
async function sync(){
 if(syncing||!userId)return;syncing=true;let success=false;const sent=Object.fromEntries(Object.entries(pending).slice(0,80));$('sync').textContent='Syncing…';
 try{const request=Object.keys(sent).length?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({entries:sent})}:{};
 const r=await fetch(api,{...request,credentials:'same-origin',cache:'no-store'});if(r.status===401||r.status===403){$('sync').textContent='Session expired — sign in again';return;}if(!r.ok)throw Error('Sync unavailable');
 const data=await r.json();if(data.userId!==userId)throw Error('Account changed');
 for(const [id,v] of Object.entries(sent))if(pending[id]?.updated===v.updated)delete pending[id];
 const remote=cleanMap(data.entries);for(const [id,e] of Object.entries(remote))if(e.guidedRead){guidedRead.add(id);if(pending[id])pending[id].guidedRead=true;}state={...remote,...pending};success=true;localSave();metrics();renderModules();updateStudyProgress();if(activeQuestion){updateFlags(activeQuestion);if(document.activeElement!==$('note'))$('note').value=entry(activeQuestion).note;}$('sync').textContent=Object.keys(pending).length?'Changes pending':'Saved to D1';
 }catch{$('sync').textContent='Local backup • sync pending';}finally{syncing=false;if(success&&Object.keys(pending).length)timer=setTimeout(sync,750);}
}
function metrics(){const es=Object.values(state),done=es.filter(e=>e.attempts).length,a=es.reduce((n,e)=>n+e.attempts,0),c=es.reduce((n,e)=>n+e.correct,0);$('metric-done').textContent=done+'/'+questions.length;$('metric-accuracy').textContent=a?Math.round(c/a*100)+'%':'—';$('metric-skilled').textContent=es.filter(e=>e.mark==='skilled').length;$('metric-review').textContent=questions.filter(review).length;$('compact-progress').textContent=done+' / '+questions.length+' studied';}
function verified(q){return state[q.id]?.lastCorrect===true||state[q.id]?.mark==='skilled';}
function readOnly(q){return !verified(q)&&(state[q.id]?.guidedRead===true||guidedRead.has(q.id));}
function review(q){const e=entry(q);return e.mark==='work'||(e.attempts>0&&!e.lastCorrect&&e.mark!=='skilled')||readOnly(q);}
function renderModules(){
 const root=$('module-list');
 if(!root.options.length){stages.forEach((stage,i)=>{const group=document.createElement('optgroup');group.label=stage;modules.filter(m=>m.stage===i).forEach(m=>{const opt=document.createElement('option');opt.value=m.id;group.append(opt);});root.append(group);});}
 for(const opt of root.options){const m=modules.find(x=>x.id===opt.value),done=m.questions.filter(q=>entry(q).attempts).length;opt.textContent=m.title+' ('+done+'/'+m.questions.length+')';}
 root.value=selectedModule;$('module-picker').hidden=mode!=='course';$('module-picker').parentElement.classList.toggle('no-subject',mode!=='course');
}
function filter(){if(mode==='ordered')return orderedQuestions;const term=$('search').value.trim().toLowerCase(),status=$('level').value;let pool=mode==='course'?modules.find(m=>m.id===selectedModule).questions:questions;
 if(mode==='saved')pool=pool.filter(q=>entry(q).saved);if(mode==='review')pool=pool.filter(review);
 return pool.filter(q=>{const e=entry(q),m=modules.find(x=>x.id===q.module);return (!term||(q.prompt+' '+q.simple+' '+q.detail+' '+m.title).toLowerCase().includes(term))&&(status==='all'||status==='new'&&!e.attempts||status==='attempted'&&e.attempts>0||status==='read-only'&&readOnly(q)||status==='work'&&review(q)||status==='skilled'&&e.mark==='skilled'||status==='number'&&q.type==='number'||status==='choice'&&q.type==='choice');});}
function shuffle(a){a=[...a];for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}
// Ordered completion is distinct from scoring. A correct answer, a skilled
// mark, or explicit continuation after reading feedback completes a step.
const isComplete=q=>verified(q)||readOnly(q);
const unitPhase=new Map();for(const e of curriculum){const key=e.phase+':'+e.unit.id;if(!unitPhase.has(key))unitPhase.set(key,[]);unitPhase.get(key).push(e.q);}
function validGuidedReads(value){return Array.isArray(value)?value.filter(id=>typeof id==='string'&&known.has(id)):[];}
function topicName(e){if(!e)return '';const id=e.node.startsWith('drill-')?e.node.slice(6):e.node;return guideById.get(id)?.title||e.unit.title;}
function updateOrderedPath(){
 if(mode!=='ordered')return;
 const item=curriculum[index],summary=orderedSummary(isComplete);if(!item)return;
 const phase=phases[item.phase];
 $('path-phase').textContent='Phase '+(item.phase+1)+' of '+phases.length+' · '+phase.title;
 $('path-title').textContent=item.unit.title;
 $('path-objective').textContent=item.phase===0?item.unit.objective:phase.description+' '+item.unit.objective;
 $('path-progress').max=curriculum.length;$('path-progress').value=summary.done;
 $('path-count').textContent=summary.done+' / '+curriculum.length+' completed ('+Math.round(100*summary.done/curriculum.length)+'%)';
 const root=$('path-phases');root.replaceChildren();
 phases.forEach((p,i)=>{const span=document.createElement('span');span.className='path-phase-chip'+(i===item.phase?' current':'')+(summary.counts[i]===phaseCounts[i]?' complete':'');span.textContent=p.title+' '+summary.counts[i]+'/'+phaseCounts[i];if(i===item.phase)span.setAttribute('aria-current','step');root.append(span);});
 $('path-resume').disabled=summary.first<0||summary.first===index;
 const localUnit=unitPhase.get(item.phase+':'+item.unit.id)||[],unitDone=localUnit.filter(isComplete).length,unitVerified=localUnit.filter(verified).length;
 $('path-unit-progress').textContent='This unit: '+unitDone+'/'+localUnit.length+' completed · '+unitVerified+' correct or marked skilled'+(unitDone>unitVerified?' · '+(unitDone-unitVerified)+' reviewed only':'');
 $('path-status').textContent=summary.first<0?'Curriculum complete. Revisit any completed question.':isComplete(item.q)?(readOnly(item.q)?'Reviewed, not yet solved independently. You can revisit it in Review mode.':'Completed step. Continue or revisit the explanation.'):locked?'Review the explanation, then continue to the next step.':'Answer or read the explanation to unlock the next step.';
 $('jump').max=summary.first<0?curriculum.length:Math.max(index+1,summary.first+1);
 $('module-progress').textContent=summary.counts[item.phase]+' / '+phaseCounts[item.phase]+' phase steps';
 if($('path-outline').open)renderOutline();
 updateNavigation();
}
function renderOutline(){
 const root=$('path-outline-content');root.replaceChildren();const current=curriculum[index]?.unit.id;
 let last='',group,list,number=0;
 for(const unit of curriculumUnits){
  if(unit.module!==last){last=unit.module;group=document.createElement('section');const title=document.createElement('h4');title.textContent=(++number)+'. '+modules.find(m=>m.id===last).title;list=document.createElement('ul');group.append(title,list);root.append(group);}
  const row=document.createElement('li');row.textContent=unit.title;
  if(unit.id===current){row.className='current';row.setAttribute('aria-current','step');}
  list.append(row);
 }
}
function updateStudyProgress(){if(mode==='ordered')updateOrderedPath();else $('module-progress').textContent=filtered.filter(x=>entry(x).attempts).length+' / '+filtered.length+' attempted';}
function updateNavigation(){
 const q=activeQuestion,ordered=mode==='ordered',last=index===filtered.length-1;
 $('previous').disabled=!q||index===0;$('shuffle').hidden=ordered;
 $('next').textContent=ordered?(last?(q&&isComplete(q)?'Path complete':'Finish path'):q&&!isComplete(q)&&locked?'Review & continue →':'Next step →'):'Next →';
 $('next').disabled=!q||(ordered?((last&&isComplete(q))||(!isComplete(q)&&!locked)):last);
}
let equationReturn=null;
function openEquation(id){setMode('equations',id);}
function backFromEquation(){if(!equationReturn)return;const saved=equationReturn;equationReturn=null;mode=saved.mode;all('[data-mode]').forEach(b=>b.classList.toggle('active',b.dataset.mode===mode));$('extra').hidden=true;$('study').hidden=false;$('ordered-path').hidden=mode!=='ordered';$('practice-panel').hidden=mode==='ordered';renderModules();updateStudyProgress();requestAnimationFrame(()=>{window.scrollTo(0,saved.scroll);const target=$('feedback').hidden?$('prompt'):$('feedback');target.setAttribute('tabindex','-1');target.focus({preventScroll:true});});}
function setMode(m,id){
 if(m==='equations'&&!$('study').hidden){equationReturn={mode,scroll:window.scrollY};}else if(m!=='equations')equationReturn=null;
 mode=m;if(['ordered','course','mixed'].includes(m)){studyMode=m;localSave();}
 all('[data-mode]').forEach(b=>b.classList.toggle('active',b.dataset.mode===m));
 $('study').hidden=['lab','reference','equations'].includes(m);$('extra').hidden=!$('study').hidden;
 $('ordered-path').hidden=m!=='ordered';$('practice-panel').hidden=m==='ordered';
 renderModules();
 if(m==='lab')return lab();if(m==='reference')return refs();if(m==='equations'){renderGuide($('extra'),id,equationReturn?backFromEquation:null);$('extra').scrollIntoView({block:'start',behavior:'smooth'});return;}refresh(true);
}
function refresh(reset=false){
 const old=filtered[index]?.id,previous=filtered;filtered=filter();
 if(mode==='ordered'){index=reset?firstUnfinished(isComplete):Math.max(0,filtered.findIndex(q=>q.id===old));show();return;}
 if(mode==='mixed'||mode==='course'){if(reset)filtered=shuffle(filtered);else{const rank=new Map(previous.map((q,i)=>[q.id,i]));filtered=[...filtered].sort((a,b)=>(rank.get(a.id)??Infinity)-(rank.get(b.id)??Infinity));}}
 index=reset?0:Math.max(0,filtered.findIndex(q=>q.id===old));show();
}
function show(){
 const q=filtered[index];activeQuestion=q;
 const m=modules.find(x=>x.id===(mode==='ordered'?q?.module:selectedModule))||modules[0];
 const title={mixed:'Mixed practice',saved:'Saved questions',review:'Review queue'}[mode];
 $('stage').textContent=mode==='ordered'||mode==='course'?stages[m.stage]:'Personal study';
 $('module-title').textContent=title||m.title;
 $('module-description').textContent=mode==='ordered'||mode==='course'?m.summary+' • '+m.source:mode==='review'?'Incorrect answers, explanation-only steps, and questions you marked for more work.':'Practice across the entire curriculum.';
 const lessonModule=mode==='course'||mode==='ordered'?m.id:q?.module;
 $('lesson').hidden=!lessonModule;
 if($('lesson').dataset.module!==lessonModule){window.physicsMathClear?.($('lesson-content'));$('lesson').dataset.module=lessonModule||'';$('lesson-content').textContent=lessons[lessonModule]||'';if($('lesson').open)window.physicsTypeset?.($('lesson-content'));}
 $('question').hidden=!q;$('empty').hidden=!!q;const learning=$('guided-lesson');delete learning.dataset.question;learning.querySelector('.guided-content').hidden=false;renderGuidedLesson(learning,q?curriculumById.get(q.id):null,openEquation,{completed:q&&isComplete(q),autoOpen:false});
 if(!q){updateStudyProgress();updateNavigation();return;}
 window.physicsMathClear?.($('prompt'),$('answers'),$('feedback'));selection=null;locked=false;
 $('jump').value=index+1;$('jump').max=filtered.length;$('counter').textContent='of '+filtered.length;$('q-type').textContent=q.type==='number'?'Calculation':'Multiple choice';
 $('prompt').textContent=q.prompt;$('answers').replaceChildren();$('feedback').hidden=true;$('feedback').replaceChildren();$('check').disabled=true;$('reveal').disabled=false;$('retry').hidden=true;
 if(q.type==='number'){const row=document.createElement('div');row.className='number-row';const inp=document.createElement('input');inp.id='numeric';inp.type='number';inp.step='any';inp.placeholder='Enter value';inp.setAttribute('aria-label','Numerical answer in '+q.unit);const span=document.createElement('span');span.textContent=q.unit;row.append(inp,span);$('answers').append(row);inp.oninput=()=>{$('check').disabled=inp.value.trim()===''||!Number.isFinite(inp.valueAsNumber);};inp.onkeydown=e=>{if(e.key==='Enter'&&!$('check').disabled)grade(false);};}
 else{order=shuffle(q.options);order.forEach((opt,i)=>{const b=document.createElement('button');b.className='answer';b.type='button';b.setAttribute('aria-pressed','false');const letter=document.createElement('span');letter.className='letter';letter.textContent=String.fromCharCode(65+i);const str=document.createElement('span');str.textContent=opt;b.append(letter,str);b.onclick=()=>{if(locked)return;selection=opt;all('.answer').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));$('check').disabled=false;};$('answers').append(b);});}
 const e=entry(q);$('note').value=e.note;updateFlags(q);updateStudyProgress();updateNavigation();window.physicsTypeset?.($('prompt'),$('answers'));
}
function updateFlags(q){const e=entry(q);$('bookmark').textContent=e.saved?'★ Saved':'☆ Save';$('bookmark').setAttribute('aria-pressed',String(e.saved));all('[data-mark]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mark===e.mark)));}
function formatNumber(x){const n=Number(x.toPrecision(6));if(n!==0&&(Math.abs(n)<.001||Math.abs(n)>=1e6)){const [m,e]=n.toExponential(5).split('e');return '$'+Number(m)+'\\times10^{'+Number(e)+'}$';}return '$'+n+'$';}
function grade(reveal){const q=activeQuestion;if(!q||locked)return;let correct=false;if(!reveal){if(q.type==='number'){const val=$('numeric').valueAsNumber;if(!Number.isFinite(val))return;correct=Math.abs(val-q.answer)<=Math.max(Math.abs(q.answer)*q.tol,1e-8);}else{if(selection===null)return;correct=selection===q.answer;}const e=entry(q);save(q,{attempts:e.attempts+1,correct:e.correct+(correct?1:0),lastCorrect:correct});}
 locked=true;$('check').disabled=true;$('reveal').disabled=true;$('retry').hidden=false;
 if(q.type==='choice')all('.answer').forEach((b,i)=>{b.disabled=true;if(order[i]===q.answer)b.classList.add('is-correct');else if(order[i]===selection)b.classList.add('is-wrong');});else $('numeric').disabled=true;
 const learning=$('guided-lesson'),f=$('feedback');learning.querySelector('.guided-content').hidden=true;learning.querySelector('summary').textContent='Answer & explanation';learning.hidden=false;learning.open=true;f.hidden=false;const h=document.createElement('h4');h.textContent=reveal?'Answer revealed — not scored':correct?'Correct':'Not quite';f.append(h);
 const ans=document.createElement('p');ans.className='review-answer';ans.textContent='Answer: '+(q.type==='number'?formatNumber(q.answer)+' '+q.unit:q.answer);f.append(ans);
 const article=articleFor(q),body=document.createElement('article');body.className='question-article';const title=document.createElement('h4');title.className='article-title';title.textContent=article.title;body.append(title);appendArticleBlocks(body,article.blocks,openEquation);appendSources(body,q.module);f.append(body);
 if(mode==='ordered'){
  const here=curriculumById.get(q.id),following=curriculum[here.index+1],bridge=document.createElement('section'),heading=document.createElement('h5'),p=document.createElement('p');
  bridge.className='ordered-bridge';heading.textContent=following?'What comes next':'Curriculum review';
  p.textContent=!following?'This is the final step. Review the explanation and finish the path.':following.phase!==here.phase?'You have reached the end of '+phases[here.phase].title+'. Next: '+phases[following.phase].title+', beginning with '+following.unit.title+'.':following.node===here.node?'Apply the same physical relationship to another version of '+topicName(following)+'.':following.unit.id===here.unit.id?'Continue this learning unit with '+topicName(following)+'.':'Next learning unit: '+following.unit.title+'. '+following.unit.objective;
  if(here.phase===0&&(!following||following.unit.id!==here.unit.id||following.phase!==here.phase))f.append(makeCheckpoint(here));
  bridge.append(heading,p);f.append(bridge);
 }
 const source=document.createElement('p');source.className='review-source';source.textContent='Further study: '+modules.find(m=>m.id===q.module).source;f.append(source);
 updateStudyProgress();updateNavigation();window.physicsTypeset?.(f);
}
function refs(){const e=$('extra');window.physicsMathClear?.(e);e.innerHTML='<div class="card reference"><h2>Reference library</h2><p>Original study questions, with topic references rather than reproduced textbook exercises. Read primary sources and derive the results independently.</p><h3>Graduate courses and research</h3><ul id="links"></ul><h3>Textbooks</h3><p>Griffiths — Introduction to Quantum Mechanics; Thornton &amp; Rex — Modern Physics; Shankar — Principles of Quantum Mechanics; Sakurai — Modern Quantum Mechanics; Arfken — Mathematical Methods for Physicists; Goldstein — Classical Mechanics; Jackson — Classical Electrodynamics; Pathria — Statistical Mechanics; Nielsen &amp; Chuang — Quantum Computation and Quantum Information; Foot — Atomic Physics; Scully &amp; Zubairy — Quantum Optics; Breuer &amp; Petruccione — The Theory of Open Quantum Systems; Kittel — Introduction to Solid State Physics; Saleh &amp; Teich — Fundamentals of Photonics.</p><h3>Core relationships</h3><div id="equations"></div></div>';for(const [title,url] of references){const li=document.createElement('li'),a=document.createElement('a');a.href=url;a.target='_blank';a.rel='noopener';a.textContent=title;li.append(a);$('links').append(li);}const p=$('equations');p.textContent=String.raw`$$i\hbar\partial_t|\psi\rangle=H|\psi\rangle$$ $$\omega_L=|\gamma|B,\qquad f_L=\omega_L/(2\pi)$$ $$\sigma_B=\eta_B\sqrt{\Delta f}$$ $$\Phi_B=\int\mathbf B\cdot d\mathbf A,\qquad \mathcal E=-N\,d\Phi_B/dt$$ $$\Phi_0=h/(2e)$$ $$\operatorname{Var}(\hat\theta)\ge1/F$$`;window.physicsTypeset?.(e);}
function lab(){const e=$('extra');window.physicsMathClear?.(e);e.innerHTML='<div class="module-head"><div><h2>Research laboratory</h2><p>Change parameters and observe idealized models. Validate assumptions before using them for experimental analysis.</p></div></div><div class="lab-grid" id="labs"></div><div class="card" style="margin-top:15px"><h3>Independent research exercises</h3><ol><li>Derive a two-level rotating-frame Hamiltonian and compare resonant and detuned Rabi trajectories.</li><li>Design a three-axis magnetometer calibration experiment and propagate covariance through the fitted response matrix.</li><li>Compare atomic, NV, fluxgate, and SQUID sensors for a specified field range, bandwidth, spatial resolution and uncertainty budget.</li><li>Reproduce an open quantum sensing paper figure; document assumptions, errors, and one extension.</li><li>Derive a Ramsey filter function, then compare the calculated sensitivity with a Hahn echo under white and colored noise.</li></ol><p class="lab-note">Use personal notes on related questions to record derivations and follow-up work.</p></div>';
 const models=[['Larmor frequency',String.raw`$f=|\gamma|B/(2\pi)$`,[['Field (nT)',50],['Cyclic gyromagnetic ratio (Hz/nT)',7]],([b,g])=>Math.abs(b*g),'Hz'],['NV axial Zeeman shift',String.raw`$\Delta f=\gamma_e B_z$`,[['Axial field (µT)',10],['Electron slope (GHz/T)',28]],([b,g])=>b*g,'kHz'],['White magnetic noise',String.raw`$\sigma_B=\eta_B\sqrt{\Delta f}$`,[['ASD (pT/√Hz)',2],['Bandwidth (Hz)',25]],([a,b])=>a>=0&&b>=0?a*Math.sqrt(b):NaN,'pT RMS'],['Induction coil',String.raw`$|V|=NA|dB/dt|$`,[['Turns',100],['Area (cm²)',2],['Field ramp (mT/s)',5]],([n,a,b])=>n>=0&&a>=0?n*a*Math.abs(b)*.1:NaN,'µV'],['Rabi oscillation',String.raw`$P_e=\frac{\Omega^2}{\Omega^2+\delta^2}\sin^2(\sqrt{\Omega^2+\delta^2}t/2)$`,[['Rabi rate (MHz)',2],['Detuning (MHz)',1],['Time (µs)',.2]],([r,d,t])=>{const w=Math.hypot(r,d);return w===0?0:r*r/(w*w)*Math.sin(Math.PI*w*t)**2;},'probability'],['Field gradient',String.raw`$G\approx(B_2-B_1)/d$`,[['Field difference (nT)',4],['Baseline (cm)',2]],([b,d])=>d>0?100*b/d:NaN,'nT/m']];
 for(const [title,formula,params,fn,unit] of models){const card=document.createElement('article');card.className='card';const h=document.createElement('h3');h.textContent=title;const p=document.createElement('p');p.textContent=formula;card.append(h,p);const inputs=params.map(([name,v])=>{const label=document.createElement('label');label.textContent=name;const inp=document.createElement('input');inp.type='number';inp.step='any';inp.value=v;label.append(inp);card.append(label);return inp;});const result=document.createElement('div');result.className='lab-result';result.setAttribute('aria-live','polite');card.append(result);const update=()=>{const val=fn(inputs.map(x=>x.valueAsNumber));result.textContent=Number.isFinite(val)?Number(val.toPrecision(6))+' '+unit:'Enter valid parameters';};inputs.forEach(x=>x.oninput=update);update();$('labs').append(card);}window.physicsTypeset?.(e);}
function focusStudy(){$('prompt').focus({preventScroll:true});$('question').scrollIntoView({block:'start',behavior:'smooth'});}
function bootEvents(){$('retry').onclick=show;
 $('module-list').onchange=()=>{selectedModule=$('module-list').value;localSave();setMode('course');};
 $('jump').onchange=()=>{const n=Number($('jump').value),limit=mode==='ordered'?Number($('jump').max):filtered.length;if(Number.isInteger(n)&&n>=1&&n<=limit){index=n-1;show();}else $('jump').value=index+1;};
 $('path-outline').ontoggle=()=>{if($('path-outline').open)renderOutline();};
 $('path-resume').onclick=()=>{if(mode==='ordered'){index=firstUnfinished(isComplete);show();focusStudy();}};
$('lesson').ontoggle=()=>{if($('lesson').open)window.physicsTypeset?.($('lesson-content'));};all('[data-mode]').forEach(b=>b.onclick=()=>setMode(b.dataset.mode));$('level').onchange=()=>refresh(true);$('search').oninput=()=>refresh(true);$('check').onclick=()=>grade(false);$('reveal').onclick=()=>grade(true);$('next').onclick=()=>{const q=activeQuestion;if(!q)return;if(mode==='ordered'){if(!isComplete(q)){if(!locked)return;guidedRead.add(q.id);save(q,{guidedRead:true});}if(index===filtered.length-1){updateOrderedPath();return;}}if(index<filtered.length-1){index++;show();focusStudy();}};$('previous').onclick=()=>{if(index>0){index--;show();focusStudy();}};$('shuffle').onclick=()=>{if(mode!=='ordered'&&filtered.length){index=Math.floor(Math.random()*filtered.length);show();focusStudy();}};$('bookmark').onclick=()=>{const q=activeQuestion;if(q){save(q,{saved:!entry(q).saved});updateFlags(q);}};all('[data-mark]').forEach(b=>b.onclick=()=>{const q=activeQuestion;if(q){save(q,{mark:b.dataset.mark});updateFlags(q);}});$('note').oninput=()=>{const q=activeQuestion;if(q)save(q,{note:$('note').value.slice(0,2000)});};$('sync-now').onclick=sync;window.addEventListener('online',sync);$('export').onclick=()=>{const blob=new Blob([JSON.stringify({version:1,entries:state,guidedRead:[...guidedRead]},null,2)],{type:'application/json'});const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='physics-progress.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);};$('import').onchange=async e=>{try{const file=e.target.files[0];if(!file)return;if(file.size>16000000)throw Error();const data=JSON.parse(await file.text());if(data.version!==1||!data.entries)throw Error();for(const id of validGuidedReads(data.guidedRead))guidedRead.add(id);for(const [k,v] of Object.entries(cleanMap(data.entries))){if(v.guidedRead)guidedRead.add(k);if(!state[k]||v.updated>state[k].updated){state[k]=v;pending[k]=v;}}for(const id of guidedRead){if(!state[id]?.guidedRead){state[id]={...cleanEntry(state[id]),guidedRead:true,updated:Date.now()};pending[id]=state[id];}}localSave();metrics();refresh();sync();}catch{alert('Invalid progress backup.');}e.target.value='';};}
async function init(){try{const r=await fetch(api+'?access=1',{cache:'no-store',credentials:'same-origin'});if(r.status===401||r.status===403){$('gate').innerHTML='<h1>Physics Research Academy</h1><p>This private course is available only to the signed-in Avery account.</p><a href="/webpages/account.html">Go to account</a>';return;}if(!r.ok)throw Error();const data=await r.json();if(data.username!=='Avery'||!data.userId)throw Error();userId=data.userId;storageKey='ml:physics:v1:'+userId;
 try{const local=JSON.parse(localStorage.getItem(storageKey)||'{}');state=cleanMap(local.state);pending=cleanMap(local.pending);if(modules.some(m=>m.id===local.module))selectedModule=local.module;if(['ordered','course','mixed'].includes(local.studyMode))studyMode=local.studyMode;guidedRead=new Set(validGuidedReads(local.guidedRead));}catch{}
 $('gate').querySelector('p').textContent='Loading your saved progress…';bootEvents();metrics();await sync();$('gate').hidden=true;$('workspace').hidden=false;setMode(studyMode);const hash=location.hash.match(/^#equation=(.+)$/);if(hash){try{const id=decodeURIComponent(hash[1]);if(guideById.has(id))openEquation(id);}catch{}}}catch{$('gate').innerHTML='<h1>Physics Research Academy</h1><p>Unable to verify your session. Check your connection or sign in again.</p><button onclick="location.reload()">Retry</button>';}}
init();
