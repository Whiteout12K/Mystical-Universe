import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import vm from 'node:vm';
const html=readFileSync(new URL('../webpages/game-c.html',import.meta.url),'utf8');const source=html.slice(html.indexOf('async function showSkill('),html.indexOf('/* ---------------------------------------------------------\n   Character styles',html.indexOf('async function showSkill(')));
function harness(){
 const make=()=>{const classes=new Set(['skill-frame']);return {style:{},attrs:{},isConnected:false,classList:{add:c=>classes.add(c),remove:c=>classes.delete(c),contains:c=>classes.has(c)},setAttribute(k,v){this.attrs[k]=v},removeAttribute(k){delete this.attrs[k]},remove(){this.isConnected=false}}};
 const old=make();old.isConnected=true;const frames=[old],waiters=[],active=[];const panel={style:{},getBoundingClientRect:()=>({height:220}),querySelector:()=>frames.find(f=>f.isConnected&&!f.classList.contains('skill-frame-pending')&&!f.classList.contains('skill-frame-outgoing')),querySelectorAll:()=>frames.filter(f=>f.isConnected&&f.classList.contains('skill-frame-outgoing')),setAttribute(){},appendChild(f){f.isConnected=true;frames.push(f)}};
 const state={characterData:{},skills:['B1','S1','U1'],activeSkillIndex:0,requestedSkillIndex:-1,pendingSkillIframe:null,skillLoadToken:0,skillResizeObserver:null,$:()=>panel,getSelectedCharacterId:()=> 'c1',getSkillFile:s=>s,createSkillIframe:make,loadSkillIframe:f=>new Promise(r=>waiters.push({f,resolve:r})),prepareIframe:async()=>{},waitForStableHeight:async()=>180,getComputedStyle:()=>({paddingTop:'17px',paddingBottom:'17px',borderTopWidth:'1px',borderBottomWidth:'1px'}),setActiveButton:i=>active.push(i),observeIframeHeight:()=>({disconnect(){}}),MIN_SKILL_HEIGHT:120,TRANSITION_DURATION:250,window:{matchMedia:()=>({matches:true})},requestAnimationFrame:f=>f(),setTimeout:f=>f()};vm.createContext(state);vm.runInContext(source,state);return {state,old,frames,waiters,active,panel};
}
test('current skill stays visible while the requested skill loads',async()=>{const h=harness(),pending=h.state.showSkill(1);assert.equal(h.old.isConnected,true);assert.equal(h.waiters[0].f.classList.contains('skill-frame-pending'),true);assert.equal(h.active.at(-1),1);h.waiters[0].resolve();await pending;assert.equal(h.old.isConnected,false);assert.equal(h.state.activeSkillIndex,1);assert.equal(h.waiters[0].f.style.opacity,'1')});
test('rapid switching commits only the latest request',async()=>{const h=harness(),a=h.state.showSkill(1),b=h.state.showSkill(2);assert.equal(h.waiters[0].f.isConnected,false);h.waiters[1].resolve();await b;h.waiters[0].resolve();await a;assert.equal(h.state.activeSkillIndex,2);assert.equal(h.frames.filter(f=>f.isConnected).length,1)});
test('returning to the visible skill cancels pending replacement',async()=>{const h=harness(),a=h.state.showSkill(1);await h.state.showSkill(0);h.waiters[0].resolve();await a;assert.equal(h.old.isConnected,true);assert.equal(h.state.activeSkillIndex,0);assert.equal(h.active.at(-1),0)});
test('mobile styles disable sticky skill navigation and touch hover movement',()=>{assert.match(html,/\.game-character-page \.skill-sidebar\{position:static;top:auto;z-index:auto\}/);assert.match(html,/@media\(hover:none\),\(pointer:coarse\)\{\.skill-btn:hover,\.skill-btn.active\{transform:none\}\}/);assert.match(html,/@media\(hover:hover\) and \(pointer:fine\)/)});
test('inline scripts parse after the transition changes',()=>{for(const match of html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g))if(match[1].trim())new vm.Script(match[1])});

test('a new request keeps the committed frame visible before its first fade frame',async()=>{const h=harness(),queue=[];h.state.requestAnimationFrame=f=>queue.push(f);const a=h.state.showSkill(1);h.waiters[0].resolve();await a;const committed=h.waiters[0].f;assert.equal(committed.style.opacity,'0');const b=h.state.showSkill(2);assert.equal(committed.style.opacity,'1');h.waiters[1].resolve();await b;queue.forEach(f=>f());assert.equal(h.state.activeSkillIndex,2)});

test('the Main Character renders configured skills without switching tabs',async()=>{
 const h=harness();let opened=0;h.state.characterData={id:4};h.state.document={getElementById:()=>({click:()=>opened++})};
 const pending=h.state.showSkill(1);assert.equal(opened,0);assert.equal(h.waiters.length,1);h.waiters[0].resolve();await pending;assert.equal(h.state.activeSkillIndex,1);
});

test('empty skill lists render a status and clear stale frames without leaving Skills',()=>{
 const start=html.indexOf('  const requestedSkill=new URLSearchParams(location.search).get("skill");',html.indexOf('function setupCharacter'));
 const code=html.slice(start,html.indexOf('\n}\n',start));let message,invalidated=false;
 const panel={style:{height:'240px'},replaceChildren(node){message=node;},setAttribute(){}};
 const state={URLSearchParams,location:{search:'?char=c4&view=skills'},skills:[],skillLoadToken:3,pendingSkillIframe:{remove(){invalidated=true;}},requestedSkillIndex:1,skillResizeObserver:{disconnect(){}},$:()=>panel,document:{createElement:()=>({setAttribute(){}})},showSkill:()=>assert.fail('No iframe for an empty kit')};
 vm.createContext(state);vm.runInContext(code,state);assert.equal(message.textContent,'No skills available yet.');assert.equal(panel.style.height,'auto');assert.equal(state.skillLoadToken,4);assert(invalidated);
});

test('C4 tabs preserve their selection in the URL and default to Skills',()=>{
 const script=readFileSync(new URL('../assets/js/c4-skill-tree.js',import.meta.url),'utf8');
 const select=script.slice(script.indexOf(' function select(index)'),script.indexOf(' tabs.forEach((tab,i)=>'));
 for(const initial of ['', '?view=skills','?view=tree']){
  const nodes=new Map(),tabs=[{setAttribute(){}},{setAttribute(){}}];const location={href:'https://example.org/webpages/game-c.html?char=c4'+initial.replace('?', '&'),search:initial};let loads=0;
  const state={tabs,location,URL,URLSearchParams,el:id=>{if(!nodes.has(id))nodes.set(id,{});return nodes.get(id);},load:()=>loads++,history:{replaceState(a,b,url){location.href=url.href;location.search=url.search;}}};
  vm.createContext(state);vm.runInContext(select,state);assert.equal(nodes.get('skills-view').hidden,initial==='?view=tree');state.select(0);assert.equal(nodes.get('skills-view').hidden,false);assert.equal(new URL(location.href).searchParams.get('view'),'skills');state.select(1);assert.equal(new URL(location.href).searchParams.get('view'),'tree');assert(loads>0);
 }
});
