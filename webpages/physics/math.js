/* Master TeX renderer; all course equations use $...$ or $$...$$. */
window.MathJax={tex:{inlineMath:[['$','$'],['\\(','\\)']],displayMath:[['$$','$$'],['\\[','\\]']],processEscapes:true},options:{skipHtmlTags:['script','noscript','style','textarea','pre','code','input']},startup:{typeset:false}};
let resolveMath;window.physicsMathReady=new Promise(r=>resolveMath=r);
const script=document.createElement('script');script.src='https://cdn.jsdelivr.net/npm/mathjax@3.2.2/es5/tex-chtml.js';script.async=true;
script.onload=()=>window.MathJax.startup.promise.then(()=>resolveMath(true)).catch(()=>resolveMath(false));
script.onerror=()=>resolveMath(false);document.head.append(script);
let running=Promise.resolve();
window.physicsTypeset=(...nodes)=>{running=running.catch(()=>{}).then(async()=>{if(await window.physicsMathReady)await window.MathJax.typesetPromise(nodes.filter(Boolean));});return running;};
window.physicsMathClear=(...nodes)=>window.MathJax?.typesetClear?.(nodes.filter(Boolean));
