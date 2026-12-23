import {questions,modules} from './bank.js';
import {drillFamilies} from './drills.js';
import {calculationSteps} from './calculation-steps.js';
import {calculationReviews} from './review-calculations.js';
import {conceptReviews} from './review-concepts.js';
import {conceptReviews2} from './review-concepts-2.js';
import {reviewFor} from './reviews.js';
import {equationNotes} from './equation-notes.js';
import {conceptMath} from './concept-math.js';
import {conceptArticles} from './concept-articles.js';
import {beginnerBlocks} from './beginner-explanations.js';
import {glossaryBlock} from './learning-glossary.js';
const raw=String.raw;
const keyOf=q=>q.id.startsWith('drill-')?q.id.replace(/^drill-/,'').replace(/-\d+$/,''):q.type==='number'?'legacy-'+q.id.replace(/-\d+$/,''):q.id;
const families=new Map(drillFamilies.map(f=>[f.module+'-'+f.key,f]));
const concepts={...conceptReviews,...conceptReviews2};
const legacyNotes={
 rabi:{title:'Resonant pi-pulse duration',formula:raw`$t_\pi=\pi/\Omega=1/(2f_R)$`,symbols:raw`$t_\pi$ is pulse duration, $\Omega$ is angular Rabi frequency in radians per second, and $f_R=\Omega/(2\pi)$ is cyclic Rabi frequency in Hz.`,origin:raw`A resonant transverse drive rotates a two-state Bloch vector by angle $\Omega t$. Starting from ground, the population becomes $P_e=\sin^2(\Omega t/2)$. Full inversion first occurs when the rotation reaches pi radians, giving $\Omega t=\pi$. A full oscillation lasts one over cyclic frequency, so the pi pulse requires half that time.`,meaning:'A stronger drive shortens the pulse. The calculation assumes an ideal resonant rectangular pulse; detuning and imperfect calibration can reduce transfer.',links:['amo-detuned','amo-contrast']},
 nvshift:{title:'Single-branch NV Zeeman shift',formula:raw`$|\Delta f|=g_f|B_z|$`,symbols:raw`$g_f$ is the cyclic electron gyromagnetic slope in Hz/T, $B_z$ the field projected along an NV axis, and $\Delta f$ one transition shift in Hz.`,origin:raw`An NV spin-one level has a zero-field splitting and a linear axial magnetic interaction. In the axial approximation the two transition frequencies are $f_\pm=D\pm g_fB_z$. A single resonance thus moves by plus or minus the magnetic shift; the whole branch separation is twice that shift.`,meaning:'When using GHz/T and microtesla, the product is kHz. A measured shift can also contain zero-field splitting drift unless common shifts are removed.',links:['nv-split','nv-axial','nv-projection']},
 proton:{...equationNotes['atomicmag-protonfield'],title:'Proton precession frequency',formula:raw`$f_L=(\gamma_p/(2\pi))B$`,origin:raw`A polarized nuclear spin ensemble precesses around the ambient field after excitation. The angular precession rate is $|\gamma_p|B$; dividing by $2\pi$ gives cycles per second. For the slope specified in the question, 42.58 MHz/T is numerically 42.58 Hz per microtesla.`,links:['atomicmag-opm','atomicmag-protonfield']},
 noise:{...equationNotes['metrology-asdrms'],formula:raw`$\sigma_B=\eta_B\sqrt{\Delta f}$`,links:['metrology-asdrms','metrology-gainnoise']},
 coil:{...equationNotes['classmag-induction'],formula:raw`$|V|=NA|\dot B|$`,links:['classmag-induction']},
 gradient:{...equationNotes['metrology-gradient'],formula:raw`$G\approx\Delta B/d$`,links:['metrology-gradient','specialmag-gradiometernoise']},
 larmor:{...equationNotes['atomicmag-opm'],title:'Inferring atomic field from Larmor frequency',formula:raw`$B=f_L/(|\gamma|/(2\pi))$`,links:['atomicmag-opm']},
 ramsey:{...equationNotes['qm-phase'],title:'Ramsey phase from cyclic detuning',formula:raw`$\phi=2\pi\Delta f\tau$`,symbols:raw`$\Delta f$ is the frequency difference in Hz, $\tau$ the free evolution time in seconds, and $\phi$ the relative phase in radians.`,links:['qm-phase','atomicmag-ramseyfield']}
};
const legacySteps={
 rabi:n=>raw`The specified cyclic Rabi rate is $${n}\,\mathrm{MHz}$, so it is ${n} million complete cycles per second. The full period in microseconds is $1/${n}$; half of this is the pi-pulse duration. Converting from microseconds to nanoseconds multiplies by 1000, giving the shortcut 500 divided by the rate in MHz. The pulse must rotate the state by pi radians, not two pi.`,
 nvshift:n=>raw`The cyclic frequency slope of 28 GHz per tesla is the same numerical slope as 28 kHz per microtesla, because multiplying by one microtesla reduces GHz to kHz. Apply it to the ${n} microtesla field along the NV axis. Multiplying gives one transition's shift; using both resonance frequencies would produce twice this shift. Strain or transverse mixing is ignored here.`,
 proton:n=>raw`The slope 42.58 MHz/T converts to exactly 42.58 Hz per microtesla with the precision supplied. The field is ${n*5} microtesla. Multiply the two values, canceling microtesla and leaving Hz. This is a cyclic frequency, so do not insert another factor of two pi. The result can be detected as an oscillatory nuclear precession signal.`,
 noise:n=>raw`The supplied ASD is ${n} pT per square root hertz. Squaring it yields a noise power density of $${n*n}\,\mathrm{pT^2/Hz}$. The ideal filter passes 25 Hz of this constant density. Integrate by multiplying by bandwidth, then take the root of the resulting variance. Field standard deviation remains in pT and is not a peak-to-peak noise estimate.`,
 coil:n=>raw`The coil contains 100 turns of area 2 square centimetres. Since one square centimetre is $10^{-4}$ square metres, use $2\times10^{-4}\,\mathrm{m^2}$. The ramp of ${n} millitesla per second becomes ${n} times $10^{-3}$ T/s. Multiply turns, area and ramp to obtain volts; convert to microvolts using $10^6$. Taking magnitude drops the orientation-dependent sign in Faraday's law.`,
 gradient:n=>raw`The measured difference is ${2*n} nT, and the separation of 2 cm is 0.02 m. Divide the field difference by 0.02 rather than by 2 because the requested denominator unit is metres. This is a finite-distance average gradient component; if the field varies strongly across the baseline, it may differ from the local derivative at any single sensor.`,
 larmor:n=>raw`The known slope is 7 Hz/nT, and the measured frequency is ${70*n} Hz. Dividing the frequency by this slope cancels Hz to leave nT. The stated slope is cyclic, not angular, so the result does not contain a separate factor of two pi. The frequency identifies a field magnitude under the specified spin-resonance model.`,
 ramsey:n=>raw`The given frequency detuning is ${10*n} Hz and evolution interval is 10 ms, or 0.010 s. Multiply them to get the number of relative phase cycles accumulated during free evolution. One cycle corresponds to two pi radians, so multiply once by that factor. The result is the unwrapped phase; the final population measurement is periodic in it.`
};
const moduleMap=new Map(modules.map(m=>[m.id,m]));
const sources={
 qm:[['MIT OpenCourseWare · Quantum Theory II','https://www.ocw.mit.edu/courses/8-322-quantum-theory-ii-spring-2003/pages/lecture-notes/'],['MIT OpenCourseWare · Quantum Mechanics II','https://ocw.mit.edu/courses/5-74-introductory-quantum-mechanics-ii-spring-2009/pages/lecture-notes/']],
 open:[['MIT OpenCourseWare · Quantum Mechanics II','https://ocw.mit.edu/courses/5-74-introductory-quantum-mechanics-ii-spring-2009/pages/lecture-notes/'],['Degen et al. · Quantum sensing','https://arxiv.org/abs/1611.02427']],
 nv:[['Barry et al. · Sensitivity optimization for NV-diamond magnetometry','https://arxiv.org/abs/1903.08176'],['Degen et al. · Quantum sensing','https://arxiv.org/abs/1611.02427']],
 atomicmag:[['Budker & Romalis · Optical magnetometry','https://arxiv.org/abs/physics/0611246'],['Degen et al. · Quantum sensing','https://arxiv.org/abs/1611.02427']]
};
for(const m of ['amo','metrology','classmag','research','advanced','specialmag'])sources[m]=[['Degen et al. · Quantum sensing','https://arxiv.org/abs/1611.02427']];
export const sourcesFor=m=>sources[m]||[];
const blocks=(title,paragraphs,extra={})=>({title,paragraphs:Array.isArray(paragraphs)?paragraphs:[paragraphs],...extra});
function tidy(s){return s.replace(/\b\d+\.\d{9,}\b/g,x=>String(Number(Number(x).toPrecision(7))));}
function exactFormula(s){return s?.startsWith('$')&&s.endsWith('$')?'$$'+s.slice(1,-1)+'$$':s;}
const byKey=new Map();
for(const q of questions)if(!byKey.has(keyOf(q)))byKey.set(keyOf(q),q);
function accessibleBlocks(id,original,context=''){
 const introduction=beginnerBlocks(id);
 const text=[context,...introduction.flatMap(b=>b.paragraphs),...original.flatMap(b=>[b.title,...b.paragraphs])].join(' ');
 const glossary=glossaryBlock(text);
 return [...introduction,...(glossary?[glossary]:[]),...original];
}
export const guideEntries=[...byKey].map(([id,q])=>{
 const old=reviewFor(q);
 if(families.has(id)){
  const f=families.get(id),n=equationNotes[id];
  if(!n)throw Error(id);
  return {id,module:q.module,title:n.title,formula:exactFormula(f.formula),blocks:[
   blocks('What the symbols mean',n.symbols),blocks('Where the equation comes from',n.origin),blocks('How to interpret it',[n.meaning,calculationReviews[id].insight]),blocks('Worked example',[old[3].paragraph,calculationSteps[id].replaceAll('[a]','4').replaceAll('[b]','3')],{equation:old[3].equation})
  ],links:[]};
 }
 if(q.type==='number'){
  const n=legacyNotes[id.slice(7)];
  return {id,module:q.module,title:n.title,formula:exactFormula(n.formula),blocks:[
   blocks('What the symbols mean',n.symbols),blocks('Where the equation comes from',n.origin),blocks('How to interpret it',[n.meaning,old[3].paragraph]),blocks('Worked example',old[2].paragraph)
  ],links:n.links};
 }
 const n=conceptArticles[id],r=concepts[id];
 const supplement=conceptMath[id];
 const formula=supplement?'$$'+supplement.formula.slice(1,-1)+'$$':q.answer.startsWith('$')&&q.answer.endsWith('$')&&q.answer.split('$').length===3?exactFormula(q.answer):null;
 return {id,module:q.module,title:n.title,formula,blocks:[
  blocks('Background',n.background),blocks('Relationship and technical reasoning',[q.simple,q.detail]),...(supplement?[blocks('Derivation and notation',supplement.detail)]:[]),blocks('Concrete example',r.example),blocks('Use and limitations',r.application)
 ],links:n.links};
}).map(g=>({...g,blocks:accessibleBlocks(g.id,g.blocks,byKey.get(g.id)?.prompt||'')}));
export const guideById=new Map(guideEntries.map(e=>[e.id,e]));
function technicalArticleFor(q){
 const id=keyOf(q),g=guideById.get(id),old=reviewFor(q);
 if(!g)throw Error('Missing guide '+q.id);
 const formulaLinks=[id,...g.links];
 if(families.has(id)){
  const f=families.get(id),n=equationNotes[id];
  const i=Number(q.id.split('-').at(-1))-1,a=i+2,b=2+(7*i+3)%13;
  const fill=(s,x,y)=>s.replaceAll('[a]',String(x)).replaceAll('[b]',String(y));
  const step=calculationSteps[id];if(!step)throw Error('Missing step '+id);
  const x=a===4&&b===3?5:4,y=a===4&&b===3?4:3;
  return {title:g.title,blocks:[
   blocks('The core physics',q.simple),
   blocks('Understanding the equation',[n.origin,n.symbols],{equation:exactFormula(f.formula),links:[id]}),
   blocks('Solving this question, step by step',[fill(step,a,b),calculationReviews[id].insight],{equation:old[2].equation}),
   blocks('A second worked example',[old[3].paragraph,fill(step,x,y)],{equation:old[3].equation}),
   blocks('Review and interpretation',n.meaning,{links:formulaLinks})
  ]};
 }
 if(q.type==='number'){
  const n=legacyNotes[id.slice(7)];
  return {title:g.title,blocks:[
   blocks('The core physics',q.simple),blocks('Understanding the equation',[n.origin,n.symbols],{equation:exactFormula(n.formula),links:[id]}),
   blocks('Solving this question, step by step',[legacySteps[id.slice(7)](Number(q.id.split('-').at(-1))),tidy(q.detail)]),blocks('A second worked example',old[2].paragraph),blocks('Review and interpretation',old[3].paragraph,{links:formulaLinks})
  ]};
 }
 const c=conceptArticles[id],r=concepts[id],supplement=conceptMath[id],related=equationNotes[c.links[0]];
 return {title:c.title,blocks:[
  blocks('The core physics',[q.simple,c.background]),
  blocks('The physics and mathematics',q.detail,{links:formulaLinks}),
  ...(supplement?[blocks(supplement.title,supplement.detail,{equation:exactFormula(supplement.formula),links:[id]})]:related?[blocks('A related quantitative model',[related.symbols,related.origin],{equation:exactFormula(families.get(c.links[0]).formula),links:[c.links[0]]})]:[]),
  blocks('A concrete example',r.example),
  blocks('Applying the concept',r.application),
  ...(c.links.length?[blocks('Connections to other equations','Explore the related models for symbol definitions, derivations, worked numerical examples and limits of the approximations.',{links:c.links})]:[])
 ]};
}
export function articleFor(q){
 const article=technicalArticleFor(q);
 return {...article,blocks:accessibleBlocks(keyOf(q),article.blocks,q.prompt)};
}
export function guideTitle(id){return guideById.get(id)?.title||id;}
export function moduleTitle(id){return moduleMap.get(id)?.title||id;}
