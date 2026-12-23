/* Read-only review data, separate from scoring and saved progress. */
import {drillFamilies} from './drills.js';
import {calculationReviews} from './review-calculations.js';
import {conceptReviews} from './review-concepts.js';
import {conceptReviews2} from './review-concepts-2.js';
const raw=String.raw;
const concepts={...conceptReviews,...conceptReviews2};
const families=new Map(drillFamilies.map(f=>[f.module+'-'+f.key,f]));
function texNumber(value){
 const n=Number(value.toPrecision(6));
 if(n!==0&&(Math.abs(n)<.001||Math.abs(n)>=1e6)){
  const [m,e]=n.toExponential(5).split('e');
  return raw`${Number(m)}\times10^{${Number(e)}}`;
 }
 return String(n);
}
function substitute(expression,a,b){return expression.replaceAll('[a]', '('+a+')').replaceAll('[b]', '('+b+')');}
function solutionText(expression,answer,unit){return '$'+expression+'='+texNumber(answer)+'$'+(unit&&unit!=='probability'?' '+unit:'')+'.';}
function fill(s,a,b){return s.replaceAll('[a]',String(a)).replaceAll('[b]',String(b));}
const legacy={
 rabi:[raw`For a resonant drive with cyclic Rabi frequency 4 MHz, the full oscillation takes 250 ns, so the pi pulse is half that: $t_\pi=1/(2\times4\,\mathrm{MHz})=125\,\mathrm{ns}$.`, 'A pi pulse ideally moves ground population to excited population. Detuning, pulse envelope and calibration can reduce inversion; do not confuse angular and cyclic Rabi rates.'],
 nvshift:[raw`At 5 microtesla, a one-branch NV slope of 28 kHz per microtesla gives $\Delta f=28\times5=140\,\mathrm{kHz}$. The two-branch separation would be 280 kHz in the simple axial model.`, 'Common zero-field splitting may drift with temperature; using both branches can reject that common shift. Transverse fields and strain may require a full spin-1 fit.'],
 proton:[raw`At 50 microtesla the proton resonance is $42.58\times50=2129\,\mathrm{Hz}$. Inverting that measured cyclic frequency using the gyromagnetic slope recovers the field magnitude.`, 'A precession sensor is a frequency-reference instrument. Distinguish cyclic Hz from angular rad/s, and account for shielding or chemical shifts when accuracy requirements are stringent.'],
 noise:[raw`For a white ASD $3\,\mathrm{pT}/\sqrt{\mathrm{Hz}}$ over 16 Hz equivalent noise bandwidth, $\sigma_B=3\sqrt{16}=12\,\mathrm{pT}$. The power spectral density is 9 pT squared per Hz.`, 'The square-root bandwidth rule assumes white noise and a specified equivalent noise bandwidth. For colored noise integrate the measured PSD times squared filter response.'],
 coil:[raw`For 50 turns of area $4\,\mathrm{cm^2}$ and a ramp of $2\,\mathrm{mT/s}$, $|V|=50(4\times10^{-4})(2\times10^{-3})=40\,\mu\mathrm V$. The sign would depend on the chosen coil orientation and ramp direction.`, 'The sensed quantity is changing flux. A fixed search coil has no response to a spatially uniform static field; low-frequency sensitivity is limited by declining slope.'],
 gradient:[raw`If two sensors separated by 5 cm measure fields differing by 3 nT, the finite-difference gradient is $3/0.05=60\,\mathrm{nT/m}$.`, 'Calibrate sensor gain and alignment before subtraction. Finite baseline averages a spatial gradient and may miss variation on scales smaller than that baseline.'],
 larmor:[raw`A measured precession frequency of 350 Hz and calibrated slope 7 Hz/nT imply $B=350/7=50\,\mathrm{nT}$. Measuring frequency rather than raw optical power provides a stable calibration method when level shifts are controlled.`, 'Use a gyromagnetic slope appropriate to the atom and hyperfine transition. Frequency-derived field magnitude can still suffer light shifts, gradients and heading errors.'],
 ramsey:[raw`A detuning of 50 Hz over 10 ms produces $\phi=2\pi(50)(0.010)=\pi\,\mathrm{rad}$. Two pi/2 pulses can convert this phase into a population change.`, 'Ramsey readout is periodic, so a larger unwrapped phase can become ambiguous. Choose free evolution time to balance sensitivity, coherence and dynamic range.']
};
export function reviewFor(q){
 if(q.id.startsWith('drill-')){
  const match=q.id.match(/^drill-(.+)-(\d+)$/),key=match?.[1],f=families.get(key),r=calculationReviews[key];
  if(!f||!r)throw Error('Missing worked review: '+q.id);
  const i=Number(match[2])-1,a=i+2,b=2+(7*i+3)%13;
  const otherA=a===4&&b===3?5:4,otherB=a===4&&b===3?4:3;
  return [
   {title:'Understand the principle',paragraph:q.simple},
   {title:'Physical model',paragraph:'The governing relationship is '+f.formula+'. '+r.insight},
   {title:'Worked solution',paragraph:'Using the numbers supplied in this question and expressing the result in the requested units gives:',equation:solutionText(substitute(r.expression,a,b),f.solve(a,b),f.unit)},
   {title:'Another worked example',paragraph:fill(f.prompt,otherA,otherB).trim(),equation:solutionText(substitute(r.expression,otherA,otherB),f.solve(otherA,otherB),f.unit)}
  ];
 }
 if(q.type==='number'){
  const key=q.id.replace(/-\d+$/,''),r=legacy[key];
  if(!r)throw Error('Missing legacy review '+q.id);
  return [{title:'Understand the principle',paragraph:q.simple},{title:'Worked solution',paragraph:q.detail},{title:'Another worked example',paragraph:r[0]},{title:'Experimental interpretation',paragraph:r[1]}];
 }
 const r=concepts[q.id];if(!r)throw Error('Missing conceptual review '+q.id);
 return [{title:'Understand the principle',paragraph:q.simple},{title:'Technical reasoning',paragraph:q.detail},{title:'Concrete example',paragraph:r.example},{title:'Application and common mistakes',paragraph:r.application}];
}
// Used by validation and future question-bank additions.
export const reviewCoverage={concepts:Object.keys(concepts).length,families:Object.keys(calculationReviews).length,legacy:Object.keys(legacy).length};
