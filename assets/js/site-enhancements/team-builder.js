import {accountSkillAvailability,restrictAccountPlan} from './account-skill-access.js';
import {maxCharacterStarLevel,abilitySkillKeys} from './character-build-model.js';
import {loadPlayerSession} from '../player-data.js';
import {emptyCharacterBuild,ownsCharacter,ownedCharacterStarLevel,sharedFormBuild,formBuildUpdates} from '../../../data/character-build-defaults.mjs';
import {teamEffects} from './team-effects.js';
import {teamCoverage} from './team-coverage.js';
import {loadCharacterBuild,saveCharacterBuild} from './character-build-storage.js';
import {el,link} from './core.js';
import {normalizePlan,planHash,parsePlanHash,parseTeamLink} from './team-builder-model.js';
import {buildCatalog,refreshBuildSkills} from './build-catalog.js';
import {loadoutControls,equipmentControls} from './character-build-ui.js';
const DRAFT='ml-team-draft-v1';
export async function setupTeamBuilder(api){
 const roster=api.roster,context=await refreshBuildSkills(await buildCatalog()),catalogues=context.catalogs,skillData=Object.fromEntries(Object.keys(roster).map(id=>[id,context.skills(id)]));
 const account=await loadPlayerSession(),accountData=account?.data||{};
 let buildMode='test';
 let profileBuilds={};
 async function readBuilds(){profileBuilds=buildMode==='account'?accountData.character_builds||{}:Object.fromEntries(await Promise.all(Object.keys(roster).filter(id=>/^c\d+[a-z]?$/i.test(id)).map(async id=>[id,await loadCharacterBuild(id,{mode:'test'})])));}
 await readBuilds();
 const draftKey=()=>DRAFT+':'+(buildMode==='account'?account.id:'test');
 function buildFor(id){return sharedFormBuild(profileBuilds,id,roster[id]?.base_character||id);}
 function starLimit(id){return maxCharacterStarLevel(skillData[id]);}
 function accountBuild(id){if(!ownsCharacter(accountData,id))return {...emptyCharacterBuild(),loadout:{basic:[''],special:['',''],ultimate:[''],technical:['']}};const initial=emptyCharacterBuild(ownedCharacterStarLevel(accountData,id)),saved=buildFor(id);return {...initial,...saved,loadout:saved.loadout||initial.loadout,gear:saved.gear||initial.gear};}

 let equipmentAvailable=true,storageWarning='',equipment={},technical={},loadouts={},stars={},formStates={},loading=true;
 const root=el('section',{class:'builder-planning','aria-label':'Team planning'}),toolbar=el('section',{class:'plan-toolbar','aria-label':'Share team'}),notice=el('p',{class:'plan-message',role:'status'}),overview=el('section',{class:'plan-section plan-overview'});
 root.append(notice,overview);document.querySelector('#abilities').after(root);document.querySelector('.builder-header').append(toolbar);
 const shareButton=el('button',{type:'button'},'Copy Team Link'),shareField=el('input',{id:'team-share-link',readonly:'',hidden:'','aria-label':'Team share link'});const importForm=el('form',{class:'team-link-import','aria-label':'Load shared team'}),pasteField=el('input',{type:'text',id:'paste-team-link',placeholder:'Paste Team Link','aria-label':'Paste Team Link',autocomplete:'off',spellcheck:'false'}),loadButton=el('button',{type:'submit'},'Load');
 const modeLabel=el('label',{class:'team-build-mode'}),modeToggle=el('input',{type:'checkbox','aria-label':'Use Account Builds'});modeToggle.checked=buildMode==='account';modeToggle.disabled=!account;modeLabel.append(modeToggle,'Use Account Builds');if(!account)modeLabel.title='Sign in to use saved account builds.';
 importForm.append(pasteField,loadButton,modeLabel);toolbar.append(shareButton,importForm,shareField);shareButton.disabled=!equipmentAvailable;
 importForm.addEventListener('submit',async event=>{event.preventDefault();try{const plan=parseTeamLink(pasteField.value);if(buildMode==='account'){saveStorage(draftKey(),state());buildMode='test';modeToggle.checked=false;await readBuilds();}apply(plan);pasteField.value='';pasteField.removeAttribute('aria-invalid');message('Team loaded with selected skills and equipment.');}catch(error){pasteField.setAttribute('aria-invalid','true');message(error.message);}});

 modeToggle.addEventListener('change',async()=>{
  modeToggle.disabled=true;
  const previous=state();saveStorage(draftKey(),previous);
  buildMode=modeToggle.checked?'account':'test';
  try{await readBuilds();const draft=safeRead(draftKey(),null);apply({...draft,team:previous.team,support:previous.support,resonance:previous.resonance},{accountKit:buildMode==='account'});message(buildMode==='account'?'Using your owned account builds.':'Test kit mode — account builds are unchanged.');}
  catch{message('Build mode could not load. Reload to retry.');}
  finally{modeToggle.disabled=!account;}
 });
 function ownedEquipmentContext(){
  const inventory=[...(accountData.inventory1||[]),...(accountData.inventory2||[])];
  return {...context,catalogs:Object.fromEntries(Object.entries(catalogues).map(([category,items])=>[category,Object.fromEntries(Object.entries(items).filter(([key,item])=>inventory.some(owned=>Number(owned.id)===Number(item.id||item.artifact_id)&&String(owned.type).toLowerCase()===(category==='weapons'?'weapon':category==='accessories'?'accessory':'artifact'))))]))};
 }
 function message(text){notice.textContent=text;}
 function safeRead(key,fallback){try{return JSON.parse(localStorage.getItem(key)||'null')||fallback;}catch{storageWarning='Your previous draft could not be loaded. You can still copy a team link.';return fallback;}}
 function saveStorage(key,value){try{localStorage.setItem(key,JSON.stringify(value));return true;}catch{message('This browser could not save the team. Copy a team link to keep your selections.');return false;}}
 function persistBuild(id,plan){
  if(buildMode==='account'&&!ownsCharacter(accountData,id))return;
  const baseId=roster[id]?.base_character||id,star=buildMode==='account'?Math.min(starLimit(id),ownedCharacterStarLevel(accountData,id)):plan.stars[id];
  const updates=formBuildUpdates(profileBuilds,id,baseId,{loadout:plan.loadouts[id],gear:plan.equipment[id],stars:star});
  Object.assign(profileBuilds,updates);
  Promise.all(Object.entries(updates).map(([key,build])=>saveCharacterBuild(key,build,{mode:buildMode}))).then(results=>message(results.at(-1))).catch(()=>message('Build could not be saved.'));
 }

 function gateAccountPlan(plan){return buildMode==='account'?restrictAccountPlan(plan,accountData,roster,skillData):plan;}
 function state(){const current=api.getState();for(const id of [...current.team,current.support].filter(Boolean)){const cached=buildFor(id);const baseId=roster[id]?.base_character||id;for(const key of Object.keys(roster).filter(key=>key===baseId||roster[key]?.base_character===baseId)){if(!formStates[key]&&profileBuilds[key]?.loadout)formStates[key]={loadout:profileBuilds[key].loadout,stars:buildMode==='account'?ownedCharacterStarLevel(accountData,key):profileBuilds[key].stars||0};}if(buildMode==='account'&&!loadouts[id]){const build=accountBuild(id);loadouts[id]=build.loadout;equipment[id]=build.gear;stars[id]=build.stars;}if(!loadouts[id]&&cached.loadout)loadouts[id]=cached.loadout;if(!equipment[id]&&cached.gear)equipment[id]=cached.gear;if(stars[id]===undefined&&Number.isInteger(cached.stars))stars[id]=cached.stars;if(buildMode==='account')stars[id]=ownedCharacterStarLevel(accountData,id);}return gateAccountPlan(normalizePlan({...current,equipment,technical,loadouts,stars,forms:formStates},roster,catalogues,skillData));}
 function apply(raw,{accountKit=false}={}){if(accountKit){raw={...raw,loadouts:{},equipment:{},stars:{}};for(const id of [...(raw.team||[]),raw.support].filter(Boolean)){const build=accountBuild(id);raw.loadouts[id]=build.loadout;raw.equipment[id]=build.gear;raw.stars[id]=build.stars;}}const defaults={loadouts:{},equipment:{},stars:{}};for(const id of [...(raw.team||[]),raw.support].filter(Boolean)){const cached=buildFor(id);if(cached.loadout)defaults.loadouts[id]=cached.loadout;if(cached.gear)defaults.equipment[id]=cached.gear;if(Number.isInteger(cached.stars))defaults.stars[id]=cached.stars;}if(buildMode==='account'){raw={...raw,stars:Object.fromEntries([...(raw.team||[]),raw.support].filter(Boolean).map(id=>[id,ownedCharacterStarLevel(accountData,id)]))};}const plan=gateAccountPlan(normalizePlan({...raw,loadouts:{...defaults.loadouts,...raw.loadouts},equipment:{...defaults.equipment,...raw.equipment},stars:{...defaults.stars,...raw.stars}},roster,catalogues,skillData));equipment=plan.equipment;technical=plan.technical;loadouts=plan.loadouts;stars=plan.stars;formStates=plan.forms||{};api.setState(plan);if(location.hash.startsWith('#team='))history.replaceState(null,'',location.pathname+location.search+planHash(plan));document.querySelector('#team-select').value='';api.refresh();}
 shareButton.addEventListener('click',async()=>{const url=new URL(location.href);url.hash=planHash(state());shareField.value=url.href;shareField.hidden=false;try{await navigator.clipboard.writeText(url.href);message('Team link copied with characters, skill loadouts, equipment, support, and Resonance.');}catch{shareField.focus();shareField.select();message('Copy the selected link to share this team.');}});
 const picker=document.querySelector('#character-picker'),pickerTop=document.querySelector('.picker-top'),mini=el('div',{class:'picker-current-team','aria-label':'Current team'}),search=el('input',{type:'search',id:'team-character-search',placeholder:'Search name, element, role…','aria-label':'Search characters'});
 pickerTop.after(mini,search);search.addEventListener('input',filterPicker);
 function filterPicker(){const query=search.value.trim().toLowerCase();for(const button of document.querySelectorAll('[data-character]')){const c=roster[button.dataset.character];button.hidden=![c?.name,...(c?.affinity||[]),...(c?.role||[]),...(c?.specialty||[])].join(' ').toLowerCase().includes(query);}}
 function miniTeam(plan){mini.replaceChildren();plan.team.forEach((id,index)=>{const button=el('button',{type:'button'},(index+1)+': '+(roster[id]?.nickname||roster[id]?.name||'Empty'));button.addEventListener('click',()=>api.openPicker(index));mini.append(button);});const support=el('button',{type:'button'},'Support: '+(roster[plan.support]?.nickname||'Empty'));support.addEventListener('click',api.openSupportPicker);mini.append(support);}
 function switchForm(id,nextId,isSupport,index){
  const previous=state();persistBuild(id,previous);
  const saved=previous.forms?.[nextId]||buildFor(nextId);
  const plan={...previous,team:[...previous.team],loadouts:{...previous.loadouts},equipment:{...previous.equipment},stars:{...previous.stars}};
  if(isSupport)plan.support=nextId;else plan.team[index]=nextId;
  plan.loadouts[nextId]=saved?.loadout||previous.loadouts[id];plan.equipment[nextId]=previous.equipment[id];plan.stars[nextId]=saved?.stars??0;plan.forms={...previous.forms,[id]:{loadout:previous.loadouts[id],stars:previous.stars[id]}};
  if(plan.resonance?.id===id)plan.resonance=roster[nextId]?.skills?.includes(plan.resonance.skill)?{...plan.resonance,id:nextId}:null;
  apply(plan);persistBuild(nextId,state());
  message('Switched to '+roster[nextId].name+'. Form and build saved.');
 }
 function renderMember(id,index,isSupport,plan){
  const c=roster[id],card=el('article',{class:'plan-member','data-member':id}),head=el('div',{class:'plan-member-heading'}),identity=el('div',{class:'plan-member-identity'}),portrait=el('div',{class:'plan-member-portrait'+(buildMode==='account'&&!ownsCharacter(accountData,id)?' account-unowned':''),'aria-hidden':'true'}),copy=el('div');
  if(c.profile_image){const image=el('img',{src:c.profile_image,alt:'',loading:'lazy'});image.addEventListener('error',()=>image.remove(),{once:true});portrait.append(image);}
  const title=el('h3');title.append(link(c.name,'/webpages/game-c.html?'+new URLSearchParams({char:id}))); copy.append(el('span',{class:'plan-position'},isSupport?'Support':'Slot '+(index+1)),title,el('p',{class:'plan-member-meta'},[...(c.affinity||[]),...(c.role||[])].join(' · ')||'Role and element not specified'));identity.append(portrait,copy);head.append(identity);
  const actions=el('div',{class:'plan-member-actions'});if(!isSupport)for(const [delta,label,symbol]of [[-1,'Move left','←'],[1,'Move right','→']]){const button=el('button',{type:'button','aria-label':label+' — '+c.name,title:label},symbol);button.disabled=index+delta<0||index+delta>2;button.addEventListener('click',()=>{const p=state();[p.team[index],p.team[index+delta]]=[p.team[index+delta],p.team[index]];apply(p);});actions.append(button);}
  const replace=el('button',{type:'button','aria-label':'Replace '+c.name},'Swap');replace.addEventListener('click',()=>isSupport?api.openSupportPicker():api.openPicker(index));actions.append(replace);head.append(actions);card.append(head);
  const contributions=[...new Set(c.specialty||[])],tags=el('div',{class:'plan-contribution-tags','aria-label':c.name+' specialties'});for(const tag of contributions)tags.append(el('span',{},tag));card.append(tags);
  const builds=el('details',{class:'character-builds plan-member-build','data-build-member':id});
  builds.append(el('summary',{},'Skills & Equipment'));
  const starLabel=el('label',{class:'build-star-level'},'Star Level'),starSelect=el('select',{'aria-label':c.name+' Star Level'});
  for(let level=0;level<=starLimit(id);level++)starSelect.append(el('option',{value:level},String(level)));
  const unavailable=buildMode==='account'&&!ownsCharacter(accountData,id);
  starSelect.disabled=buildMode==='account';
  if(buildMode==='account')starSelect.title='Star Level comes from your account and cannot be changed here.';
  starSelect.value=plan.stars[id];starLabel.append(starSelect);builds.append(starLabel);
  starSelect.addEventListener('change',()=>{if(buildMode==='account')return;const updated=state();updated.stars[id]=Number(starSelect.value);apply(updated);persistBuild(id,updated);});
  const chosen=plan.loadouts[id];
  const accountSkills=buildMode==='account'?accountSkillAvailability(accountData,roster,id,skillData[id],chosen.variant||0):null;
  const selection=el('div',{class:'build-selection-layout'});
  selection.append(loadoutControls(c,skillData[id],chosen,next=>{const updated=state();updated.loadouts[id]=next;updated.technical[id]=next.technical[0]||'';apply(updated);persistBuild(id,updated);},{support:isSupport,allowedSkills:accountSkills}));
  selection.append(equipmentControls(buildMode==='account'?ownedEquipmentContext():context,id,plan.equipment[id],next=>{const updated=state();updated.equipment[id]=next;apply(updated);persistBuild(id,updated);}));
  if(unavailable){selection.querySelectorAll('fieldset').forEach(node=>{node.disabled=true;node.classList.add('build-skill-unavailable');});builds.append(el('p',{class:'build-muted'},'Not owned — turn off Use account builds to try a test kit.'));}
  builds.append(selection);
  if(context.guides[id]?.tree)builds.append(link('Explore Skill Tree','/webpages/game-c.html?char='+id+'&view=tree'));
  card.append(builds);return card;
 }
 function teamStarToggle(plan){
  const members=[...new Set([...plan.team,plan.support].filter(Boolean))];
  if(buildMode==='account'||!members.length)return null;
  const hasStars=members.some(id=>(plan.stars[id]||0)>0);
  const atMax=members.every(id=>(plan.stars[id]||0)===Math.min(5,starLimit(id)));
  return {max:hasStars,label:hasStars&&!atMax?'Custom Star Levels':undefined,change:()=>{
   if(buildMode==='account')return;
   const updated=state(),level=hasStars?0:5;
   for(const id of members)updated.stars[id]=Math.min(level,starLimit(id));
   apply(updated);
   for(const id of members)persistBuild(id,updated);
  }};
 }
 function render(){const opened=[...overview.querySelectorAll('[data-build-member][open]')].map(node=>node.dataset.buildMember);const focused=document.activeElement?.getAttribute('aria-label');const plan=state();equipment=plan.equipment;technical=plan.technical;loadouts=plan.loadouts;stars=plan.stars;formStates=plan.forms||{};overview.replaceChildren(el('h2',{},'Team Overview'));for(const [index,id]of plan.team.entries())if(id)overview.append(renderMember(id,index,false,plan));if(plan.support)overview.append(renderMember(plan.support,0,true,plan));if(!plan.team.some(Boolean))overview.append(el('p',{},'Select a character slot above to start planning.'));const sharedURL=new URL(location.href);sharedURL.hash=planHash(plan);shareField.value=sharedURL.href;const effectPlan=buildMode==='account'?{...plan,team:plan.team.filter(id=>ownsCharacter(accountData,id)),support:ownsCharacter(accountData,plan.support)?plan.support:'',resonance:ownsCharacter(accountData,plan.resonance?.id)?plan.resonance:null}:plan;overview.append(teamCoverage(context,effectPlan,profileBuilds),teamEffects(context,effectPlan,profileBuilds,teamStarToggle(plan)));miniTeam(plan);filterPicker();for(const id of opened){const details=overview.querySelector('[data-build-member="'+id+'"]');if(details)details.open=true;}if(focused){const target=[...root.querySelectorAll('[aria-label]')].find(e=>e.getAttribute('aria-label')===focused);target?.focus({preventScroll:true});}if(!loading&&equipmentAvailable)saveStorage(draftKey(),plan);}
 function resetExtras(){equipment={};technical={};loadouts={};stars={};formStates={};}
 
 document.querySelector('#support-slot').setAttribute('aria-label','Choose support character');
 for(const slot of document.querySelectorAll('.team-slot,#support-slot')){slot.tabIndex=0;slot.setAttribute('role','button');slot.addEventListener('keydown',event=>{if(event.target===slot&&['Enter',' '].includes(event.key)){event.preventDefault();slot.click();}});}
 function addFormSwitch(slot,id,index,isSupport=false){
  slot.querySelector('.slot-form-switch')?.remove();
  if(!id)return;
  const base=roster[id]?.base_character||id,forms=Object.keys(roster).filter(key=>key===base||roster[key]?.base_character===base);
  if(forms.length<2)return;
  const next=forms[(forms.indexOf(id)+1)%forms.length],label='Switch to '+(next===base?'Original':'Alter')+' — '+roster[next].name;
  const toggle=el('button',{type:'button',class:'slot-form-switch',title:label,'aria-label':label,'aria-pressed':String(id!==base)});
  toggle.append(el('img',{src:new URL('../../icons/switch-form.svg',import.meta.url).href,alt:'','aria-hidden':'true',width:'22',height:'22'}));
  toggle.addEventListener('click',event=>{event.stopPropagation();switchForm(id,next,isSupport,index);});
  slot.append(toggle);
 }
 const originalRender=render;function accessibleRender(){
  originalRender();const current=api.getState();
  document.querySelectorAll('.team-slot').forEach((slot,index)=>{const id=current.team[index];slot.setAttribute('aria-label','Choose character '+(index+1)+(roster[id]?' — '+roster[id].name:''));addFormSwitch(slot,id,index);});
  addFormSwitch(document.querySelector('#support-slot'),current.support,0,true);
 }

 let initial=null;try{initial=parsePlanHash(location.hash);}catch(error){message(error.message+' Your local draft was kept.');}if(!initial)initial=safeRead(draftKey(),buildMode==='test'?safeRead(DRAFT,null):null);
 if(initial)apply(initial,{accountKit:buildMode==='account'});loading=false;accessibleRender();if(storageWarning)message(storageWarning);
 window.addEventListener('hashchange',async()=>{try{const plan=parsePlanHash(location.hash);if(plan){if(buildMode==='account'){saveStorage(draftKey(),state());buildMode='test';modeToggle.checked=false;await readBuilds();}apply(plan);message('Shared team loaded.');}}catch(error){message(error.message);}});
 return {render:accessibleRender,canUseSkill:(id,key)=>buildMode!=='account'||Object.values(accountSkillAvailability(accountData,roster,id,skillData[id]||{})).some(keys=>keys.includes(key)),isUnowned:id=>buildMode==='account'&&!ownsCharacter(accountData,id),loadPreset:raw=>apply(raw,{accountKit:buildMode==='account'}),resetExtras,skillData,starLevel:id=>state().stars[id]??0,abilitySkills:id=>abilitySkillKeys(roster[id],skillData[id]||{},state().loadouts[id])};
}
