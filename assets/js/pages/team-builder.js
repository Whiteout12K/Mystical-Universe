const DATA_PATH="/images/mlg-assets/data-character.json",SKILL_VIEW_PATH="/webpages/apps/skill.html",$=s=>document.querySelector(s);
let enhancements=null;
let PRESET_TEAMS={};
let characters={},team=["","",""],support="",activeSlot=0,activeTarget="team",resonance=null;

const rarityColors={c:"#777",un:"#83c76a",r:"#5555ff",sr:"#bb55ff",ssr:"#ffb733",ur:"#ff5555",lr:"#e8b9d2"};
const esc=MLPage.escapeHTML;
const rarityClass=r=>{r=String(r||"c").toLowerCase();return rarityColors[r]?r:"c"};
const rarityColor=r=>rarityColors[rarityClass(r)];
const skills=c=>Array.isArray(c?.skills)?c.skills:[];
const technicalSkills=c=>skills(c).filter(s=>/^T\d+$/i.test(String(s).split(".").at(-1)));
const dupeSkills=c=>skills(c).filter(s=>/(?:^|-)Dupes$/i.test(String(s)));
const abilitySkills=c=>{const list=skills(c),inherited=s=>/^c\d+[a-z]*\./i.test(s);return [...list.filter(s=>!inherited(s)&&/^T\d+$/i.test(s)),...list.filter(s=>!inherited(s)&&/(?:^|-)Dupes$/i.test(s)),...list.filter(inherited)];};
const activeIds=()=>[...team,support].filter(Boolean);
const getCharacters=d=>Object.fromEntries(Object.entries(d||{}).filter(([id,c])=>/^c\d+[a-z]?$/i.test(id)&&c?.id).map(([id,c])=>[id,{...(d[c.base_character]||{}),...c,character_synergies:Array.isArray(c.character_synergies)?c.character_synergies:[]}]));
const characterFamily=id=>characters[id]?.base_character||id;

function cleanRoster(main=[],sup=""){
 const used=new Set(),t=main.slice(0,3).map(id=>{
  if(!id||used.has(characterFamily(id))||!characters[id])return"";
  used.add(characterFamily(id));return id;
 });
 return{team:[...t,"",""].slice(0,3),support:sup&&characters[sup]&&!used.has(characterFamily(sup))?sup:""};
}

/* PRESETS */
function loadPresets(){
 const s=$("#team-select");
 Object.keys(PRESET_TEAMS).forEach(n=>{
  const o=document.createElement("option");
  o.value=o.textContent=n;
  s.appendChild(o);
 });
}

function loadPreset(name){
 const p=PRESET_TEAMS[name];
 if(!p)return;
 if(enhancements){enhancements.loadPreset(p);$('#team-select').value=name;return;}
 enhancements?.resetExtras();
 ({team,support}=cleanRoster(p.team,p.support));
 resonance=null;

 if(p.resonance?.id&&characters[p.resonance.id]&&technicalSkills(characters[p.resonance.id])
 .some(s=>s.toLowerCase()===String(p.resonance.skill).toLowerCase()))
  resonance={...p.resonance};

 refresh();
}

/* CARDS */
function characterMarkup(c,i,sup=false){
 return `
 <button class="remove-slot" type="button" aria-label="Remove ${esc(c.name)}" ${sup?"data-remove-support":`data-remove="${i}"`}>×</button>
 ${c.profile_image?`<img class="slot-image" src="${esc(c.profile_image)}" alt="${esc(c.name)}" draggable="false">`:""}
 <div class="slot-shade"></div>
 ${c.rarity_img?`<img class="rarity-img" src="${esc(c.rarity_img)}" alt="" draggable="false">`:""}
 <div class="slot-info">
  <div class="slot-name">${esc(c.name)}</div>
  <div class="slot-rarity" style="color:${rarityColor(c.rarity)}">${esc(c.rarity||"C").toUpperCase()}</div>
 </div>`;
}

function renderCharacterSlot(slot,i,c){
 if(!c){
  slot.className="team-slot empty";
  slot.style.removeProperty("--rarity-glow");
  slot.innerHTML=`<span class="slot-number">${i+1}</span>`;
  return;
 }
 const r=rarityClass(c.rarity);
 slot.className=`team-slot rarity-${r}${enhancements?.isUnowned(team[i])?' account-unowned':''}`;
 slot.style.setProperty("--rarity-glow",`${rarityColor(r)}66`);
 slot.innerHTML=`<span class="slot-number">${i+1}</span>${characterMarkup(c,i)}`;
}

function renderSupport(){
 const slot=$("#support-slot"),c=characters[support];

 if(!c){
  slot.className="support-slot empty";
  slot.style.removeProperty("--rarity-glow");
  slot.innerHTML="";
  return;
 }

 const r=rarityClass(c.rarity);
 slot.className=`support-slot rarity-${r}${enhancements?.isUnowned(support)?' account-unowned':''}`;
 slot.style.setProperty("--rarity-glow",`${rarityColor(r)}66`);
 slot.innerHTML=characterMarkup(c,0,true);
}

function renderTeam(){
 document.querySelectorAll(".team-slot").forEach((s,i)=>renderCharacterSlot(s,i,characters[team[i]]));
 renderSupport();
}

/* PICKER */
function renderCharacters(){
 const list=$("#character-list"),used=new Set(activeIds().map(characterFamily)),entries=Object.entries(characters).filter(([,c])=>!c.base_character);

 if(!entries.length){
  list.innerHTML=`<div class="no-characters">No playable characters found.</div>`;
  return;
 }

 list.innerHTML=entries.map(([id,c])=>{
  const selected=used.has(characterFamily(id)),r=rarityClass(c.rarity);
  return `<button class="pick-character rarity-${r}${selected?" selected":""}${enhancements?.isUnowned(id)?" account-unowned":""}" type="button"
   data-character="${esc(id)}" ${selected?"disabled":""} title="${esc(selected?`${c.name} is already active`:enhancements?.isUnowned(id)?`${c.name} — Not owned`:c.name)}">
   ${c.profile_image?`<img src="${esc(c.profile_image)}" alt="${esc(c.name)}" loading="lazy" draggable="false">`:""}
   <div class="pick-shade"></div>
  </button>`;
 }).join("");
}

/* SKILLS */
const skillIcon=(s,p)=>{const reference=String(s).match(/^(c\d+[a-z]*)\.(.+)$/i);if(reference){p=characters[reference[1].toLowerCase()]?.skills_path||'/images/mlg-assets/Characters/'+reference[1].toUpperCase();s=reference[2];}return /(?:^|-)Dupes$/i.test(String(s))?"/images/mlg-assets/Stars/dupe.svg":`${p}/skill_b/${String(s).toLowerCase()}.svg`;};
const skillUrl=(s,id)=>`${SKILL_VIEW_PATH}?char=${encodeURIComponent(characterFamily(id))}&form=${encodeURIComponent(id)}&skill=${encodeURIComponent(s)}&id=${/(?:^|-)Dupes$/i.test(String(s))?(enhancements?.starLevel(id)??0):1}`;
const skillLabel=s=>/(?:^|-)Dupes$/i.test(String(s))?"Star Level":`Technical Skill ${String(s).split(".").at(-1).replace(/^T/i,"")}`;

function abilitySkill(s,id,c){
 const label=enhancements?.skillData[id]?.[s]?.name||skillLabel(s),source=enhancements?.skillData[id]?.[s]?.skill_source;
 return `<div class="ability-skill">
  <button class="ability-skill-head" type="button">
   <img class="ability-skill-icon" src="${esc(skillIcon(s,c.skills_path))}" alt="${esc(label)}" loading="lazy" draggable="false">
   <span class="ability-skill-name">${esc(label)}${source?`<small class="skill-source-attribution">From ${esc(source.name)}</small>`:""}</span><span class="ability-skill-arrow">▼</span>
  </button>
  <div class="ability-skill-content"><div class="ability-skill-frame-wrap">
   <iframe class="ability-skill-frame" title="${esc(c.name)} ${esc(label)}" data-src="${esc(skillUrl(s,id))}"></iframe>
  </div></div>
 </div>`;
}

function abilityList(list,id,c){
 let inherited=false;
 return list.map(skill=>{
  const borrowed=/^c\d+[a-z]*\./i.test(skill),heading=borrowed&&!inherited?'<div class="ability-inherited-heading">Inherited skills</div>':'';
  if(borrowed)inherited=true;
  return heading+(skill==='SkillTree'?skillTreeAbility():abilitySkill(skill,id,c));
 }).join('');
}

function skillTreeAbility(){
 return `<div class="ability-skill">
  <button class="ability-skill-head" type="button">
   <img class="ability-skill-icon" src="/images/mlg-assets/Characters/C4/skill-tree-b/heart.svg" alt="" loading="lazy" draggable="false">
   <span class="ability-skill-name">Skill Tree</span><span class="ability-skill-arrow">▼</span>
  </button>
  <div class="ability-skill-content"><div class="ability-skill-frame-wrap">
   <iframe class="ability-skill-frame" title="Main Character Skill Tree" data-tree-path="true" data-src="/webpages/apps/skill_tree_path.html"></iframe>
  </div></div>
 </div>`;
}

const abilityGroup=(title,content,extra="")=>
 `<div class="ability-character" ${extra}><div class="ability-character-title">${title}</div>${content}</div>`;

function renderAbilities(){
 const box=$("#abilities-inner"),ids=team.filter(id=>id&&characters[id]);
 let html="";

 if(!ids.length&&!support&&!resonance){
  box.innerHTML=`<div class="ability-empty">Select characters to view their abilities.</div>`;
  return;
 }

 ids.forEach(id=>{
  const c=characters[id],list=enhancements?.abilitySkills(id)||abilitySkills(c);
  if(id.toLowerCase()==="c4"){html+=abilityGroup(esc(c.name),`<div class="ability-skills">${abilityList(list,id,c)}${skillTreeAbility()}</div>`);return;}
  html+=abilityGroup(esc(c.name),list.length
   ?`<div class="ability-skills">${abilityList(list,id,c)}</div>`
   :`<div class="ability-empty">No technical skills or star levels listed.</div>`);
 });

 if(support&&characters[support]){
  const c=characters[support],list=enhancements?.abilitySkills(support)||abilitySkills(c);
  if(support.toLowerCase()==="c4")list.push("SkillTree");
  html+=abilityGroup(`Support — ${esc(c.name)}`,list.length
   ?`<div class="ability-skills">${abilityList(list,support,c)}</div>`
   :`<div class="ability-empty">No star levels listed.</div>`,
   'style="border-top-color:#d6aa4560"');
 }

 if(resonance&&characters[resonance.id]){
  const c=characters[resonance.id];
  html+=abilityGroup("Resonance Skill",
   `<div class="ability-skills">${abilitySkill(resonance.skill,resonance.id,c)}</div>`,
   'style="border-top-color:#d6aa4560"');
 }

 box.innerHTML=html;
}

/* IFRAMES */
function resizeIframe(f){
 try{
  const d=f.contentDocument||f.contentWindow.document,b=d.body,h=d.documentElement;
  f.style.height=`${Math.max(b?.scrollHeight||0,b?.offsetHeight||0,b?.clientHeight||0,h?.scrollHeight||0,h?.offsetHeight||0,h?.clientHeight||0,60)}px`;
 }catch{}
}

function prepareIframe(f){
 try{
  const d=f.contentDocument||f.contentWindow.document,s=d.createElement("style");

  s.textContent=`
   html{margin:0!important;padding:0!important;background:#0f0f0f!important;color:#e6e6e6!important;overflow:hidden!important}
   body{position:relative!important;margin:0!important;padding:8px 9px!important;background:#0f0f0f!important;color:#e6e6e6!important;overflow:hidden!important;font-family:Arial,sans-serif!important;zoom:1.5!important}
   body:after{content:"";position:fixed;inset:0;z-index:9998;background:#0f0f0f;opacity:.3;pointer-events:none}
   .undim{position:relative!important;z-index:9999!important}
  `;

  d.head?.appendChild(s);

  const resize=()=>resizeIframe(f);
  f.contentWindow.addEventListener("load",resize);

  if(typeof ResizeObserver!=="undefined"&&d.body){
   const ro=new ResizeObserver(resize);
   ro.observe(d.body);
   d.documentElement&&ro.observe(d.documentElement);
   f._abilityObserver=ro;
  }

  [50,150,300,600].forEach(t=>setTimeout(resize,t));
 }catch{}
}

function loadIframe(f){
 const item=f.closest(".ability-skill");
 if(!item?.classList.contains("open"))return;

 if(f.dataset.loaded==="true"){
  f.style.opacity="1";
  resizeIframe(f);
  return;
 }

 if(f.dataset.loaded==="loading")return;
 f.dataset.loaded="loading";

 f.addEventListener("load",()=>{
  if(!item.classList.contains("open"))return;
  f.dataset.loaded="true";
  prepareIframe(f);
  requestAnimationFrame(()=>{
   resizeIframe(f);
   f.style.opacity="1";
  });
 },{once:true});

 f.src=f.dataset.src;
}

function toggleAbility(item){
 const open=item.classList.contains("open");

 document.querySelectorAll(".ability-skill.open").forEach(x=>{
  if(x===item)return;
  x.classList.remove("open");
  const f=x.querySelector(".ability-skill-frame");
  if(f){
   f.style.opacity="0";
   f.style.visibility="hidden";
   f.style.pointerEvents="none";
  }
 });

 if(open){
  item.classList.remove("open");
  return;
 }

 item.classList.add("open");

 const f=item.querySelector(".ability-skill-frame");
 if(f){
  f.style.visibility="visible";
  f.style.pointerEvents="auto";
  loadIframe(f);
 }
}

/* SYNERGY */
function getAffiliationSynergies(){
 const map=new Map();

 activeIds().forEach(id=>{
  const c=characters[id];
  if(!Array.isArray(c?.affiliation))return;

  [...new Set(c.affiliation)].forEach(name=>{
   name=String(name).trim();
   if(!name)return;
   if(!map.has(name))map.set(name,[]);
   map.get(name).push(c.name);
  });
 });

 return [...map.entries()]
 .map(([name,members])=>({
  type:"affiliation",
  name,
  members:[...new Set(members)],
  count:new Set(members).size
 }))
 .filter(x=>x.count>=2);
}

function getCharacterBonds(){
 const active=new Set(activeIds()),found=new Map();

 Object.entries(characters).forEach(([id,c])=>{
  (Array.isArray(c?.character_synergies)?c.character_synergies:[]).forEach(b=>{
   if(!b||!Array.isArray(b.with)||!b.with.length)return;

   const ids=[id,...b.with].map(String);
   if(ids.some(x=>!characters[x]||!active.has(x)))return;

   const unique=[...new Set(ids)],key=unique.slice().sort().join("|");
   if(found.has(key))return;

   found.set(key,{
    type:"bond",
    ids:unique,
    name:b.name||"Character Bond",
    effect:b.effect||"",
    count:unique.length,

    /* Bond names use nickname */
    members:unique.map(x=>characters[x]?.nickname||characters[x]?.name||x)
   });
  });
 });

 return [...found.values()];
}

function getSynergies(){
 return [...getAffiliationSynergies(),...getCharacterBonds()].sort((a,b)=>
  b.count-a.count||a.type.localeCompare(b.type)||a.name.localeCompare(b.name)
 );
}

function renderSynergy(){
 const list=$("#synergy-list"),count=$("#synergy-count"),synergies=getSynergies();

 if(!synergies.length){
  list.innerHTML=`<div class="synergy-empty">No shared affiliations or character bonds yet.</div>`;
  count.textContent="No shared bonds";
  return;
 }

 count.textContent=`${synergies.length} shared ${synergies.length===1?"affiliation or bond":"affiliations / bonds"}`;

 list.innerHTML=synergies.map(s=>{
  const strong=s.type==="bond"||s.count>=3;
  const members=s.members.join(" + ");

  return `<div class="synergy-item ${s.type==="bond"?"synergy-bond ":""}active${strong?" strong":""}"
   title="${esc(s.effect?`${members} — ${s.effect.replace(/<[^>]*>/g,"")}`:members)}">
   <span class="synergy-dot"></span>
   <span class="synergy-name">${esc(s.name)}</span>
   ${s.type==="affiliation"
    ?`<span class="synergy-value">${s.count} members</span>`
    :`<span class="synergy-members">${esc(members)}</span>`}
   ${s.effect?`<span class="synergy-effect">${s.effect}</span>`:""}
  </div>`;
 }).join("");
}

/* RESONANCE */
function renderResonanceList(){
 const list=$("#resonance-skill-list"),entries=Object.entries(characters)
  .map(([id,c])=>({id,c,skills:technicalSkills(c).filter(skill=>!enhancements?.canUseSkill||enhancements.canUseSkill(id,skill))}))
  .filter(x=>x.skills.length);

 if(!entries.length){
  list.innerHTML=`<div class="rb-empty">No technical skills found.</div>`;
  return;
 }

 list.innerHTML=entries.map(({id,c,skills})=>`
  <div class="rb-character-group${enhancements?.isUnowned(id)?" account-unowned":""}">
   <div class="rb-character-name">${esc(c.name)} <small>${team.includes(id)?"In main team":"Outside main team"}</small></div>
   <div class="rb-skill-list">
    ${skills.map(s=>{
     const active=resonance?.id===id&&String(resonance.skill).toLowerCase()===String(s).toLowerCase();
     const fullName=enhancements?.skillData[id]?.[s]?.name||skillLabel(s);
     return `<div class="rb-choice"><button class="rb-skill${active?" rb-selected":""}" type="button"
      data-rb-character="${esc(id)}" data-rb-skill="${esc(s)}" title="${esc(fullName)}" aria-label="${esc(c.name+" — "+fullName)}">
      <img class="rb-skill-icon" src="${esc(skillIcon(s,c.skills_path))}" alt="" loading="lazy">
      <span class="rb-skill-number">${esc(String(s).split(".").at(-1).replace(/^T/i,""))}</span>
      ${active?`<span class="rb-skill-check">✓</span>`:""}
      <span class="rb-skill-tooltip">${esc(skillLabel(s))}</span>
     </button><span class="rb-choice-name">${esc(fullName)}${enhancements?.skillData[id]?.[s]?.skill_source?`<small class="skill-source-attribution">From ${esc(enhancements.skillData[id][s].skill_source.name)}</small>`:""}</span></div>`;
    }).join("")}
   </div>
  </div>`).join("");
}

function updateResonanceButton(){
 const b=$("#resonance-button"),img=b.querySelector("img");

 if(!resonance||!characters[resonance.id]){
  b.classList.remove("active");
  b.title="Choose Resonance Skill";
  img.removeAttribute("src");
  img.alt="";
  return;
 }

 const c=characters[resonance.id],label=skillLabel(resonance.skill);
 b.classList.add("active");
 b.title=`Resonance: ${c.name} — ${label}`;
 img.src=skillIcon(resonance.skill,c.skills_path);
 img.alt=label;
}

/* PICKER */
function openPicker(slot){
 const query=document.querySelector("#team-character-search");if(query)query.value="";
 activeTarget="team";
 activeSlot=slot;
 $("#picker-title").textContent=`SELECT MAIN CHARACTER ${slot+1}`;
 renderCharacters();
 $("#character-picker").inert=false;
 $("#character-picker").classList.add("open");
 document.querySelector("#team-character-search")?.focus();
}

function openSupportPicker(){
 const query=document.querySelector("#team-character-search");if(query)query.value="";
 activeTarget="support";
 $("#picker-title").textContent="SELECT SUPPORT CHARACTER";
 renderCharacters();
 $("#character-picker").inert=false;
 $("#character-picker").classList.add("open");
 document.querySelector("#team-character-search")?.focus();
}

function closePicker(){
 $("#character-picker").classList.remove("open");
 $("#character-picker").inert=true;
}

function selectCharacter(id){
 if(!characters[id]||activeIds().some(active=>characterFamily(active)===characterFamily(id)))return;

 activeTarget==="support"?support=id:team[activeSlot]=id;
 ({team,support}=cleanRoster(team,support));
 $("#team-select").value="";
 refresh();
 closePicker();
}

function updateStatus(){
 const n=team.filter(Boolean).length;
 $(".builder-status").textContent=`${n}/3 characters selected. ${support?"Support assigned.":"No support selected."}`;
}

function refresh(){
 renderTeam();
 renderCharacters();
 updateStatus();
 renderSynergy();
 renderAbilities();
 updateResonanceButton();
 enhancements?.render();
}

/* EVENTS */
$("#team-select").addEventListener("change",e=>{
 if(e.target.value)loadPreset(e.target.value);
});

$(".picker-close").addEventListener("click",closePicker);

$("#team-slots").addEventListener("click",e=>{
 const remove=e.target.closest("[data-remove]");

 if(remove){
  e.stopPropagation();
  team[+remove.dataset.remove]="";
  $("#team-select").value="";
  refresh();
  return;
 }

 const slot=e.target.closest(".team-slot");
 if(slot)openPicker(+slot.dataset.slot);
});

$("#support-slot").addEventListener("click",e=>{
 const remove=e.target.closest("[data-remove-support]");

 if(remove){
  e.stopPropagation();
  support="";
  $("#team-select").value="";
  refresh();
  return;
 }

 openSupportPicker();
});

$("#character-list").addEventListener("click",e=>{
 const b=e.target.closest("[data-character]");
 if(b&&!b.disabled)selectCharacter(b.dataset.character);
});

$("#abilities-toggle").addEventListener("click",()=>$("#abilities").classList.toggle("open"));

$("#abilities-inner").addEventListener("click",e=>{
 const b=e.target.closest(".ability-skill-head");
 if(b)toggleAbility(b.closest(".ability-skill"));
});

$("#resonance-button").addEventListener("click",()=>{
 renderResonanceList();
 $("#resonance-modal-popup").classList.add("rb-open");
 $("#resonance-close-button").focus();
});

$("#resonance-close-button").addEventListener("click",()=>{
 $("#resonance-modal-popup").classList.remove("rb-open");
});

$("#resonance-skill-list").addEventListener("click",e=>{
 const b=e.target.closest("[data-rb-character]");
 if(!b)return;

 const id=b.dataset.rbCharacter,skill=b.dataset.rbSkill,c=characters[id];
 if(enhancements?.canUseSkill&&!enhancements.canUseSkill(id,skill))return;
 if(!c||!technicalSkills(c).some(s=>s.toLowerCase()===String(skill).toLowerCase()))return;

 resonance={id,skill};
 renderResonanceList();
 refresh();
 $("#resonance-modal-popup").classList.remove("rb-open");
});

$("#resonance-modal-popup").addEventListener("click",e=>{
 if(e.target===$("#resonance-modal-popup"))
  $("#resonance-modal-popup").classList.remove("rb-open");
});

document.addEventListener("keydown",e=>{
 if(e.key==="Tab"&&$("#resonance-modal-popup").classList.contains("rb-open")){
  const nodes=[...$("#resonance-modal-popup").querySelectorAll("button:not(:disabled),a[href],select")],first=nodes[0],last=nodes.at(-1);
  if(e.shiftKey&&document.activeElement===first){e.preventDefault();last?.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus();}
 }
 if(e.key==="Escape"){
  closePicker();
  $("#resonance-modal-popup").classList.remove("rb-open");
 }
});

/* INIT */
async function init(){
 try{
  const r=await fetch(DATA_PATH,{cache:"no-cache"});
  if(!r.ok)throw Error(`HTTP ${r.status}`);

  characters=getCharacters(await r.json());
  const presetsResponse=await fetch('./team_presets.json',{cache:'no-cache'});
  if(!presetsResponse.ok)throw Error('Preset teams could not load.');
  PRESET_TEAMS=await presetsResponse.json();
  loadPresets();
  ({team,support}=cleanRoster(team,support));
  refresh();
  const {setupTeamBuilder}=await import('/assets/js/site-enhancements/team-builder.js');
  enhancements=await setupTeamBuilder({roster:characters,getState:()=>({team:[...team],support,resonance:resonance?{...resonance}:null}),setState:plan=>{team=[...plan.team];support=plan.support;resonance=plan.resonance;},refresh,openPicker,openSupportPicker});
  refresh();
 }catch(e){
  console.error(e);
  $("#character-list").innerHTML=`<div class="no-characters">Unable to load characters.</div>`;
  $("#abilities-inner").innerHTML=`<div class="ability-empty">Unable to load abilities.</div>`;
  $("#synergy-list").innerHTML=`<div class="synergy-empty">Unable to load synergies.</div>`;
 }
}

init();
