/* Explicit prerequisite-aware curriculum, separate from immutable question IDs.
   @ = drill family; ~ = original numerical family. Each appears once in the core
   map. All remaining variants are revisited in successive practice passes. */
import {questions,modules} from './bank.js';
const plan=`
math | Vectors and eigenstates | Establish vector normalization, observable eigenvalues and the meaning of a Hamiltonian eigenbasis. | @norm math-1 @eigen
math | Combining spaces and probabilities | Build composite basis dimensions, then preview normalized probability weights and matrix purity. | math-2 @tensor @trace
math | Oscillations and Fourier analysis | Connect cycles to angular frequency, then understand differentiation, filtering and frequency-domain analysis. | @frequency math-7 math-3
math | Analytical response methods | Move from contour integrals to Green functions and computational inversion. | math-4 math-8 math-5 @condition concept-math-svd
math | Symmetry and generators | Introduce rotations and conserved quantities; preview phase evolution in an eigenbasis. | math-6 math-9 concept-math-eigenbasis
classical | Action and Hamiltonian mechanics | Understand the variational formulation, canonical coordinates and momentum. | classical-1 concept-classical-action classical-2 @hamilton concept-classical-poiss
classical | Oscillators and mechanical energy | Use restoring forces, natural frequency and conserved energy before coupled normal modes. | classical-3 @spring @oscenergy @pendulum classical-4
classical | Rotation, relative motion and dynamics | Extend mechanics to angular momentum, two-body systems and sensitivity to initial conditions. | @angular @reduced classical-5
em | Static magnetic fields | Establish divergence-free magnetic fields and apply field laws to wires, coils and dipoles. | em-1 @wire @solenoid em-3 @dipole
em | Energy and electromagnetic induction | Relate energy storage, induced EMF and electromagnetic potentials. | @capacitor em-2 em-6
em | Wave propagation and shielding | Connect electric and magnetic wave amplitudes, near fields and shielding mechanisms. | em-4 @wave concept-em-farnear em-5 @skin concept-em-shield
stat | Thermal probabilities | Build normalized Boltzmann weights and the partition function before quantum statistics. | stat-1 @partition @boltzmann stat-2
stat | Entropy and thermodynamics | Count microstates, extend entropy to quantum states and connect it to free energy. | @entropy stat-4 stat-5 @free
stat | Energy fluctuations and thermal noise | Understand equipartition, heat capacity, ensembles and the origin of equilibrium noise. | @equipartition stat-3 @variance concept-stat-ensembles concept-stat-fluct
qm | States, measurements and confinement | Use the Born rule and averages of observables before bound-state energies and uncertainty. | @born qm-1 @expect qm-3 @well qm-6 @osc
qm | Time evolution and spin | Understand Hamiltonian evolution, relative phase and spin addition. | qm-2 concept-qm-phases @phase qm-10
qm | Perturbations and transitions | Learn nondegenerate and degenerate perturbation theory before transition rates and tunneling. | qm-4 qm-5 concept-qm-degeneracy @perturb qm-8 qm-9 qm-7
open | Density operators and composite states | Normalize mixed states, distinguish purity and entropy, and trace over an unobserved subsystem. | open-1 @purity @mixed open-2
open | Quantum channels | Establish completely positive, trace-preserving maps and amplitude damping. | open-3 concept-open-cp @channel
open | Relaxation, dephasing and master equations | Understand longitudinal and transverse loss before combined coherence rates and environmental memory. | open-4 @relax @dephase open-5 @t2 open-6 concept-open-markov
amo | Atomic levels and spectroscopy | Learn hyperfine structure, Zeeman shifts, selection rules, polarization and optical frequency shifts. | amo-2 amo-1 @zeeman amo-6 concept-amo-polarization concept-amo-acstark @doppler @linewidth @clock
amo | Coherent spin control | Start with the rotating-wave approximation and resonant drive, then detuning and Ramsey phase. | amo-4 amo-3 ~rabi @detuned @contrast amo-5 ~ramsey
optics | Photons and shot noise | Connect photon energy to coherent counting statistics and intensity correlations. | @photon optics-1 @poisson optics-2 @g2 concept-optics-shot
optics | Interference and optical resonators | Understand beam splitting, photon indistinguishability, standing modes and finesse. | @coupler optics-3 concept-optics-hom optics-6 @cavity @finesse
optics | Quantum light–matter coupling | Extend oscillator quantization to atom–photon interaction and quadrature noise. | optics-4 optics-5
solid | Crystal structure and excitations | Learn crystal density and diffraction, Bloch states and quantized vibrations. | @density @bragg solid-1 solid-2 @phonon
solid | Electronic states and defects | Connect band gaps, confinement and localized defect spins. | @band solid-4 concept-solid-trap
solid | Superconducting quantum hardware | Understand flux quantization, Josephson nonlinearity and thermal population. | solid-5 @flux solid-3 @transmon concept-solid-thermal
qinfo | Joint states and fidelity | Build register dimensions, compare pure states, quantify entanglement and understand no-cloning. | @dimension @fidelity qinfo-1 @entanglement qinfo-2
qinfo | Readout and algorithms | Interpret generalized measurements and Pauli statistics before amplitude amplification and teleportation. | qinfo-3 @samples qinfo-4 @grover qinfo-6
qinfo | Noise, errors and benchmarking | Connect stochastic errors to syndromes, error correction and realistic performance evaluation. | @survival qinfo-5 concept-qinfo-qec qinfo-7 concept-qinfo-benchmark
metrology | Noise and responsivity | Translate output noise to field noise and integrate spectral density over equivalent bandwidth. | metrology-1 @gainnoise concept-metrology-enbw @asdrms ~noise
metrology | Averaging and estimation | Learn statistical averaging, Allan stability and Fisher-information limits. | metrology-3 @averaging metrology-4 @allan concept-metrology-allan metrology-2 @fisher
metrology | Calibrating magnetic instruments | Understand phase-sensitive lock-in detection, response matrices and spatial gradients. | metrology-5 metrology-6 concept-metrology-crossaxis metrology-7 @gradient ~gradient
advanced | Driven Hamiltonians and effective models | Extend coherent control to time ordering, rotating-frame splittings and Magnus corrections. | advanced-1 @rotframe advanced-4 concept-advanced-magnus
advanced | Quantum metrology and entanglement | Link generator variance to quantum Fisher information, bounds and entanglement witnesses. | advanced-3 @qfi @qcrb concept-advanced-fisher advanced-5
advanced | Advanced dynamics and many-body tools | Connect adiabaticity to geometric phase, short-time Zeno dynamics, scattering and fermion mapping. | @adiabatic advanced-8 @berry advanced-7 @zy advanced-2 advanced-6
atomicmag | Larmor field transduction | Go from resonance frequency to field, phase accumulation and nuclear magnetometry. | atomicmag-1 @opm ~larmor @ramseyfield atomicmag-4 @protonfield ~proton atomicmag-5
atomicmag | Optical pumping and atomic resonances | Learn polarization, coherence-limited linewidth, RF detection and field-to-voltage calibration. | atomicmag-3 @transverse concept-atomicmag-pump atomicmag-6 @slope atomicmag-7
atomicmag | SERF and real instrument errors | Compare precession and exchange rates, then understand near-zero-field operation and heading effects. | atomicmag-2 @serf concept-atomicmag-serfhigh concept-atomicmag-headingerror
nv | NV energy levels and ODMR | Understand spin-dependent fluorescence and the linear axial Zeeman shift before reading two branches. | nv-1 nv-2 ~nvshift @split nv-3 @axial
nv | Vector sensing and model limitations | Reconstruct projections, separate temperature effects and understand strain or transverse-field mixing. | @projection nv-5 concept-nv-temp concept-nv-strain
nv | Sensitivity and spatial resolution | Evaluate contrast, photon noise, echo sensing and dipole distance trade-offs. | @contrast @sensitivity nv-4 nv-6 @distance concept-nv-ensemble
classmag | Electronic magnetic transducers | Understand Hall voltage, anisotropic resistance and spin-dependent transport. | classmag-1 @hall classmag-2 @amr classmag-3 @tmr
classmag | Inductive and fluxgate methods | Learn induction and its low-frequency limit, then driven-core sensing and remanence. | classmag-5 @induction ~coil concept-classmag-coilnoise classmag-4 concept-classmag-remanence
classmag | Superconducting and optical readout | Convert flux quanta to field and understand feedback and polarization rotation. | classmag-6 @squid classmag-7 concept-classmag-fluxlocked classmag-8 @faraday
classmag | Mechanical and spatial methods | Compare magnetostriction, vibrating samples and force-gradient microscopy. | classmag-9 classmag-10 classmag-11
specialmag | Vector and gradiometric architectures | Distinguish scalar/vector instruments, heading errors, common-mode rejection and gradient noise. | specialmag-2 @heading specialmag-3 specialmag-1 concept-specialmag-commonmode @gradiometernoise
specialmag | Field concentration and magnetic transport | Compare concentrator gain with field-referred noise, magnetoimpedance and tunnel junctions. | specialmag-7 @opticalgain concept-specialmag-fluxgain specialmag-4 @gmi specialmag-8 specialmag-10
specialmag | Mechanical, hybrid and optical sensitivities | Explore torque, magnetoelectric transduction, resonant bandwidth and ODMR optimization. | specialmag-6 @torsion specialmag-5 @magel concept-specialmag-mech specialmag-9
research | Signal acquisition and analysis | Match sample rate and duration to frequency resolution, alias protection and phase-sensitive readout. | @sampling @fft concept-research-alias research-3
research | Quantified experimental performance | Separate precision and accuracy, combine uncertainty, calibrate responsivity and test predictive models. | research-2 @uncertainty @snr @calibration research-4 research-6 concept-research-validation
research | Control and numerical validation | Connect actuator response, numerical convergence and pulse-sequence filter functions. | @control research-1 research-5
breadth | Relativistic physics and fields | Understand relativistic invariants, field transformations, spacetime curvature and field excitations. | breadth-1 @relativity concept-breadth-relativity breadth-2 breadth-3
breadth | Nuclear physics, plasmas and fluids | Apply decay, screening, plasma oscillations, Reynolds number and diffusion. | breadth-4 @decay breadth-5 concept-breadth-plasma @plasma breadth-6 @reynolds breadth-9 @diffusion
breadth | Matter, stars and applications | Connect blackbody radiation, stellar equilibrium, many-electron approximation and MRI encoding. | @wien breadth-7 breadth-8 breadth-10
`;
const byId=new Map(questions.map(q=>[q.id,q]));
const moduleById=new Map(modules.map(m=>[m.id,m]));
const familyGroups=new Map();
for(const q of questions){
 let key=q.id.startsWith('drill-')?q.id.replace(/-\d+$/,''):q.type==='number'?'legacy-'+q.id.replace(/-\d+$/,''):null;
 if(key){if(!familyGroups.has(key))familyGroups.set(key,[]);familyGroups.get(key).push(q);}
}
for(const group of familyGroups.values())group.sort((a,b)=>Number(a.id.split('-').at(-1))-Number(b.id.split('-').at(-1)));
const seenTokens=new Set();
export const curriculumUnits=plan.trim().split('\n').map((line,i)=>{
 const [module,title,objective,keys]=line.split(' | ');
 if(!moduleById.has(module)||!title||!objective||!keys)throw Error('Invalid curriculum unit '+i);
 const nodes=keys.trim().split(/\s+/).map(token=>{
  const key=token.startsWith('@')?'drill-'+module+'-'+token.slice(1):token.startsWith('~')?'legacy-'+token.slice(1):token;
  const group=familyGroups.get(key)||[byId.get(key)];
  if(seenTokens.has(key)||!group[0]||group.some(q=>q.module!==module))throw Error('Invalid or repeated curriculum topic '+key);
  seenTokens.add(key);
  return {key,questions:group};
 });
 return {id:'unit-'+(i+1),module,title,objective,nodes};
});
export const phases=[
 {title:'Core learning',description:'Build each prerequisite in sequence with concepts, introductory calculations and worked explanations.'},
 {title:'Reinforcement I',description:'Revisit the same equations with new numbers and retrieve earlier knowledge.'},
 {title:'Reinforcement II',description:'Build calculation fluency through mixed retrieval within each subject.'},
 {title:'Mastery practice',description:'Complete the remaining variations and consolidate the full curriculum.'}
];
const entries=[];
function add(q,unit,phase,node,round=0){
 entries.push({q,unit,phase,node:node.key,round});
}
// Concepts and the first choice/numerical pair for each drill family.
// Original free-response families introduce one calculation in the core.
for(const unit of curriculumUnits)for(const node of unit.nodes){
 const n=node.key.startsWith('drill-')?2:1;
 for(const q of node.questions.slice(0,n))add(q,unit,0,node);
}
const ranges=[[2,12],[12,24],[24,36]];
// Each reinforcement round rotates among related problems rather than showing
// 34 near-identical variants consecutively. Legacy questions join proportionally.
for(let p=1;p<phases.length;p++){
 const [lo,hi]=ranges[p-1];
 for(const unit of curriculumUnits){
  const groups=unit.nodes.filter(n=>n.questions.length>1).map(node=>{
   const legacy=node.key.startsWith('legacy-');
   const a=legacy?[1,3,5][p-1]:lo,b=legacy?[3,5,8][p-1]:hi;
   return {node,qs:node.questions.slice(a,b)};
  });
  for(let r=0;r<Math.max(0,...groups.map(g=>g.qs.length));r++)for(const g of groups)if(g.qs[r])add(g.qs[r],unit,p,g.node,r+1);
 }
}
export const curriculum=entries.map((e,i)=>({...e,index:i}));
export const orderedQuestions=curriculum.map(e=>e.q);
export const curriculumById=new Map(curriculum.map(e=>[e.q.id,e]));
if(curriculumById.size!==questions.length||curriculum.length!==questions.length||questions.some(q=>!curriculumById.has(q.id)))throw Error('Curriculum must include every question exactly once');
export const phaseCounts=phases.map((_,i)=>curriculum.filter(e=>e.phase===i).length);
export function firstUnfinished(isComplete){const i=curriculum.findIndex(e=>!isComplete(e.q));return i===-1?curriculum.length-1:i;}
export function orderedSummary(isComplete){
 const counts=phases.map(()=>0);let done=0,first=-1;
 for(const e of curriculum){if(isComplete(e.q)){counts[e.phase]++;done++;}else if(first<0)first=e.index;}
 return {counts,done,first};
}
