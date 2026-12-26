const pathParts=location.pathname.split("/").filter(Boolean),params=new URLSearchParams(location.search);
let username=params.get("username")||pathParts.at(-1);
let characterDatabase={},accountStyleDatabase={},weaponDatabase={},accessoryDatabase={},artifactDatabase={},currentPlayerData={},equipmentStatModule,characterStatsModule,equipmentRules={};
let currentProfileName="",profileSignature="",rankingRequest;
const premiumNames={diamond_core:"Diamond Core",sr_star_lv_frag:"SR Star Lv. Fragments",ssr_star_lv_frag:"SSR Star Lv. Fragments",ur_star_lv_frag:"UR Star Lv. Fragments"};
const rarityClasses=["","c","un","r","sr","ssr","ur","lr"];
const rarityNames=["","C","UN","R","SR","SSR","UR","LR"];
const additionalStats=new Set(["gauge_gain","cooldown_red"]);
const percentStats=new Set(["crit_rate","crit_dmg","healing_rate","gauge_gain","cooldown_red"]);
const statOrder=["health","attack","defense","mana","mana_regen","stamina","stamina_regen","crit_rate","crit_dmg","speed","piercing","healing_rate","luck","gauge_gain","cooldown_red"];

async function loadJSON(path){
 try{const r=await fetch(path,{cache:"no-cache"});return r.ok?await r.json():{}}
 catch(e){console.error("JSON load failed:",path,e);return{}}
}
async function loadDatabases(){
 [characterDatabase,accountStyleDatabase,weaponDatabase,accessoryDatabase,artifactDatabase,equipmentRules,equipmentStatModule,characterStatsModule]=await Promise.all([
  loadJSON("/images/mlg-assets/data-character.json"),
  loadJSON("/images/mlg-assets/account-styles.json"),
  loadJSON("/images/mlg-assets/data-weapon.json"),
  loadJSON("/images/mlg-assets/data-accessory.json"),
  loadJSON("/images/mlg-assets/data-artifact.json"),
  loadJSON("/images/mlg-assets/equipment-rules.json"),
  import("/webpages/apps/c-stat/equipment-stats.js"),
  import("/data/character-stats.mjs")
 ])
}

function getCharacterInfo(id){return MLPage.characterInfo(characterDatabase,id);}
function getDatabaseItem(db,id,prefix){
 const k=`${prefix}${id}`;
 return db?.[k]||db?.items?.[k]||(Array.isArray(db)?db.find(x=>Number(x?.id??x?.artifact_id)===Number(id)):{})||{}
}
const normalizeAssetPath=MLPage.assetPath;
function getAccountStyleAsset(section,key){
 const s=accountStyleDatabase?.[section];
 return s&&Object.prototype.hasOwnProperty.call(s,key)?normalizeAssetPath(s[key]):""
}
const getAvatarImage=id=>getAccountStyleAsset("avatar",`img_${id}`);
const getAvatarFrame=id=>getAccountStyleAsset("avatar",`frame_${id}`);
const getBackgroundImage=id=>getAccountStyleAsset("background",`img_${id}`);
const imageAttrs=(loading="lazy",priority="low")=>` loading="${loading}" decoding="async" fetchpriority="${priority}"`;

async function loadProfile(){
 try{
  if(!username||/^view(?:\.html)?$/.test(username)&&!params.has("username"))return showError("Choose a player","Search the profile directory to view an ML Game account.");
  const {loadPlayerProfile}=await import("/assets/js/player-data.js");
  const result=await loadPlayerProfile(username);
  if(!result)return showError("Player Not Found","This profile does not exist.");
  const data=result?.data&&typeof result.data==="object"?result.data:{},name=result?.username||username;
  const signature=JSON.stringify([name,data]);
  if(signature===profileSignature&&document.querySelector(".profile-page"))return;
  currentPlayerData=data;currentProfileName=name;profileSignature=signature;
  renderProfile(name,data)
 }catch(e){console.error("Profile loading error:",e);showError("Connection Error","Could not load this profile.")}
}

function renderProfile(name,data){
 rankingRequest?.abort();
 const owned=ownedCharacterIds(data).length;
 const achievements=Object.values(data.achievements||{}).filter(Boolean).length;
 const avatar=getAvatarImage(num(data.avatar,1)),frame=getAvatarFrame(num(data.avatar_frame,1)),bg=getBackgroundImage(num(data.bg,1));
 const achievementsPanel=createAchievements(data);
 const progression=[createSkillTree(data),createCharacterSystems(data),createFlags(data)].join("");
 document.title=`${name} · Mystical Legends Profile`;
 document.getElementById("app").innerHTML=`
 <main class="page profile-page">
  <a class="profile-back" href="/webpages/mlg/cviewer.html"><span aria-hidden="true">←</span> Player profiles</a>
  <header class="profile${bg?" profile-custom-background":""}">
  ${bg?`<img class="profile-banner" src="${escapeAttribute(bg)}" alt="" aria-hidden="true"${imageAttrs("eager","auto")}>`:""}
  <div class="profile-content">
   <div class="avatar-wrap"><div class="avatar">
    ${avatar?`<img class="profile-avatar-image" src="${escapeAttribute(avatar)}" alt=""${imageAttrs("eager","high")} width="160" height="160" onerror="handleAvatarError(this)">`:`<span class="avatar-fallback-letter" aria-hidden="true">${escapeHtml(name[0]?.toUpperCase())}</span>`}
    ${frame?`<img class="profile-avatar-frame" src="${escapeAttribute(frame)}" alt="" aria-hidden="true"${imageAttrs("eager","high")} width="160" height="160" onerror="this.style.display='none'">`:""}
   </div></div>
   <div class="profile-heading"><p class="subtitle">Mystical Legends Player Profile</p><h1 class="username">${escapeHtml(name)}</h1><div class="rank"><span>Adventure Rank</span><strong>${formatStat(num(data.ar_level,1))}</strong></div></div>
  </div></header>
  <nav class="profile-jump" aria-label="Profile sections">
   <a href="#overview">Overview</a><a href="#characters">Characters</a><a href="#treasury">Treasury</a>
   ${achievementsPanel?'<a href="#achievements">Achievements</a>':""}${progression?'<a href="#progression">Progression</a>':""}
  </nav>
  <section id="overview" aria-label="Overview">
   <dl class="stats">${stat("Silver Coins",num(data.silver_coin),"◉")}${stat("Energy",num(data.energy),"ϟ")}${stat("Characters",owned,"◇")}${stat("Achievements",achievements,"✧")}</dl>
   <div class="progress-panels">${createAdventure(data)}${createSeasonPass(data)}</div>
  </section>
  ${createCharacters(data)}${createPremium(data)}${achievementsPanel}
  ${progression?`<div id="progression" class="profile-progression">${progression}</div>`:""}
 </main>`;
 const search=document.getElementById("character-filter");
 search?.addEventListener("input",filterCharacters);
}
function ownedCharacterIds(data){
 const originals=Array.isArray(data.c_owned)?data.c_owned.flatMap((v,i)=>Number(v)>0?[String(i+1)]:[]):[];
 const alters=Object.keys(characterDatabase.characters||characterDatabase).filter(key=>/^c[1-9]\d*[a-z]$/.test(key)&&Number(data.c_alter_owned?.[key]??data[key]?.owned)>0).map(key=>key.slice(1));
 return [...originals,...alters];
}
function savedCharacter(data,id){
 const key=`c${id}`,p=data[key];
 return p&&Object.keys(p).length?p:data[key.replace(/[a-z]$/,"")]||{};
}
function characterStatResult(id,data){
 return characterStatsModule.computeCharacterStats({character:characterDatabase,weapon:weaponDatabase,accessory:accessoryDatabase,artifact:artifactDatabase,rules:equipmentRules},data,`c${id}`);
}
function toggleRanking(button,id){
 const details=button.closest(".character-details"),panel=details.querySelector(".ranking-panel"),normal=details.querySelector(".character-normal"),open=panel.hidden;
 rankingRequest?.abort();
 panel.hidden=!open;normal.hidden=open;
 button.setAttribute("aria-expanded",String(open));
 button.textContent=open?"Back to character":"View rankings";
 if(open)loadRanking(id,panel);
}
async function loadRanking(id,panel){
 rankingRequest?.abort();
 const controller=new AbortController();rankingRequest=controller;
 const key=`c${id}`,i=getCharacterInfo(id),p=savedCharacter(currentPlayerData,id);
 let stats;
 try{
  const info=characterStatsModule.getCharacterInfo(characterDatabase,key);
  if(!info.base_stats)throw Error("Missing character stats");
  const result=characterStatResult(id,currentPlayerData),star=Math.max(0,Math.min(16,Math.floor(num(p.star_level)))),rarity=result.rarity,splash=i.splash_image||"";
  stats=Object.fromEntries(characterStatsModule.rankingStatKeys(info).filter(k=>Number.isFinite(result.stats[k])).map(k=>[k,result.stats[k]]));
  panel.innerHTML=`<article class="ranking-showcase">
   <header class="ranking-card-header"><div><div class="ranking-owner">${escapeHtml(currentProfileName)} · Character rankings</div><h3>${escapeHtml(result.name)}</h3></div><div class="ranking-card-level">${rarityHTML(rarity,i.rarity_img||"")}<strong>Lv. ${result.level}</strong><img src="/images/mlg-assets/Stars/Star-${star}.svg" alt="${star} Star Level" width="90" height="18"></div></header>
   <div class="ranking-card-top"><div class="ranking-portrait"><div class="ranking-portrait-art">${splash?`<img src="${escapeAttribute(splash)}" alt="${escapeAttribute(result.name)}"${imageAttrs()} onerror="handleEquipmentImageError(this)">`:""}</div>${createCharacterMeta(getValues(i.species,p.species),getValues(i.role,p.role),getValues(i.affinity,p.affinity))}</div><div class="ranking-stat-panel"><h4>Combat stats</h4><div class="ranking-table-wrap">${createRankingTable(stats)}</div></div><div class="ranking-radar-panel"><h4>Build comparison</h4><div class="ranking-overall" aria-live="polite">${createOverallRanking()}</div><div class="ranking-radar">${createRankingRadar(stats)}</div><p class="ranking-status" role="status">Comparing with other saved builds…</p><button type="button" class="ranking-refresh" onclick="loadRanking('${id}',this.closest('.ranking-panel'))">Refresh comparison</button></div></div>
   <div class="ranking-gear">${createEquipment(getCharacterEquipment(p))}</div></article>`;
 }catch(e){panel.innerHTML='<p class="empty" role="status">Character stats unavailable.</p>';return;}
 const status=panel.querySelector(".ranking-status");
 try{
  const query=new URLSearchParams({character:key,username:currentProfileName,stats:JSON.stringify(stats)});
  const response=await fetch("/api/rankings?"+query,{cache:"no-store",signal:controller.signal});
  if(!response.ok)throw Error("Rankings unavailable");
  const result=await response.json();
  if(controller.signal.aborted)return;
  status.textContent=result.count?`Compared with ${formatStat(result.count)} other ${result.count===1?"owner":"owners"}. Percentile counts lower stats plus half of ties.`:"No other saved builds for this character yet.";
  panel.querySelector(".ranking-overall").innerHTML=createOverallRanking(result.overall);
  panel.querySelector(".ranking-table-wrap").innerHTML=createRankingTable(stats,result.stats);
  panel.querySelector(".ranking-radar").innerHTML=createRankingRadar(stats,result.stats);
 }catch(e){if(!controller.signal.aborted){status.textContent="Comparison unavailable. Your current build is shown.";panel.querySelector(".ranking-overall").innerHTML=createOverallRanking(null);}}
}
function createOverallRanking(overall){
 if(overall===undefined)return '<span class="ranking-overall-pending">Calculating overall rank…</span>';
 if(!overall||!Number.isFinite(overall.topPercent)||!Number.isInteger(overall.rank)||!Number.isInteger(overall.total))return '<span class="ranking-overall-pending">Overall rank unavailable</span>';
 const top=overall.topPercent.toLocaleString(undefined,{maximumSignificantDigits:3});
 return `<div class="ranking-overall-label">Overall rank</div><strong class="ranking-overall-top">Top ${top}%</strong><span class="ranking-overall-position">${overall.tied>1?"Tied ":""}#${formatStat(overall.rank)} of ${formatStat(overall.total)}</span><div class="ranking-overall-method">Equal-weight stat percentiles · Same character</div>`;
}
function createRankingTable(stats,comparison={}){
 const percent=n=>Number.isFinite(n)?formatStat(n)+"%":"—";
 return `<table class="ranking-table"><thead><tr><th scope="col">Stat</th><th scope="col">Profile</th><th scope="col">Avg.</th><th scope="col">% Avg.</th><th scope="col"><abbr title="Percentile">Pctile</abbr></th></tr></thead><tbody>${Object.entries(stats).map(([k,value])=>{
  const row=comparison?.[k],avg=row?.average,rank=row?.percentile,hasAvg=Number.isFinite(avg),ratio=hasAvg&&avg!==0?value/avg*100:NaN;
  return `<tr><th scope="row">${escapeHtml(getCharacterStatDisplayName(k))}</th><td class="ranking-own-value">${formatCharacterStat(k,value)}</td><td>${hasAvg?formatCharacterStat(k,avg):"—"}</td><td>${percent(ratio)}</td><td class="ranking-percentile-value">${percent(rank)}</td></tr>`;
 }).join("")}</tbody></table>`;
}
function createRankingRadar(stats,comparison={}){
 const labels={health:"HP",attack:"ATK",defense:"DEF",mana:"MP",mana_regen:"MP/s",stamina:"STA",stamina_regen:"STA/s",crit_rate:"CR",crit_dmg:"CD",speed:"SPD",piercing:"PEN",healing_rate:"HEAL",luck:"LUCK",gauge_gain:"EG",cooldown_red:"CDR"};
 const keys=Object.keys(stats).filter(k=>Number.isFinite(comparison?.[k]?.average)&&comparison[k].average>0),size=320,cx=160,cy=160,r=112;
 if(keys.length<3)return '<div class="ranking-radar-empty">Radar available when enough peer stats are present.</div>';
 const point=(i,scale)=>{const angle=i*2*Math.PI/keys.length-Math.PI/2;return [cx+Math.cos(angle)*r*scale,cy+Math.sin(angle)*r*scale]};
 const points=scale=>keys.map((k,i)=>point(i,typeof scale==="function"?scale(k):scale).map(n=>n.toFixed(1)).join(",")).join(" ");
 const ratio=k=>Math.max(0,Math.min(2,stats[k]/comparison[k].average))/2;
 return `<svg viewBox="0 0 ${size} ${size}" class="ranking-radar-svg" role="img" aria-label="Radar chart of character stats relative to peer averages. Gold shows the profile, dashed lavender shows 100 percent of the average. Exact values appear in the stat table.">${[.25,.5,.75,1].map(scale=>`<polygon class="ranking-radar-grid" points="${points(scale)}"/>`).join("")}${keys.map((k,i)=>{const [x,y]=point(i,1),[lx,ly]=point(i,1.18);return `<line class="ranking-radar-grid" x1="${cx}" y1="${cy}" x2="${x}" y2="${y}"/><text x="${lx}" y="${ly}" text-anchor="middle" dominant-baseline="middle">${labels[k]||escapeHtml(k)}</text>`}).join("")}<polygon class="ranking-radar-peer" points="${points(.5)}"/><polygon class="ranking-radar-own" points="${points(ratio)}"/>${keys.map((k,i)=>{const [x,y]=point(i,ratio(k));return `<circle class="ranking-radar-dot" cx="${x}" cy="${y}" r="2.7"/>`}).join("")}</svg><div class="ranking-legend"><span class="ranking-own">Profile</span><span class="ranking-average">Peer average</span></div><p class="ranking-radar-note">Rings: 50%, 100%, 150%, 200% of average. Zero averages excluded; values above 200% capped visually.</p>`;
}
function handleAvatarError(img){
 const a=img.parentElement;img.remove();
 if(a&&!a.querySelector(".avatar-fallback-letter")){
  const f=document.createElement("span");f.className="avatar-fallback-letter";f.textContent=currentProfileName[0]?.toUpperCase()||"";f.setAttribute("aria-hidden","true");a.prepend(f)
 }
}
const stat=(label,value,icon)=>`<div class="stat"><span class="stat-icon" aria-hidden="true">${icon}</span><dt class="stat-label">${label}</dt><dd class="stat-value">${formatStat(value)}</dd></div>`;

function createAdventure(data){
 const l=num(data.ar_level,1),x=num(data.ar_xp);
 return`<section class="section"><h2 class="section-title">Adventure Progress</h2>${progress("Adventure Rank XP",x,xpForRank(l))}${detail("Adventure Rank",l)}</section>`
}
function createSeasonPass(data){
 const l=num(data.season_pass_level,1),x=num(data.season_pass_xp);
 return`<section class="section"><h2 class="section-title">Season Pass</h2>${progress("Season Pass XP",x,xpForRank(l))}${detailGrid({Status:data.season_pass_owned?"Owned":"Not Owned",Level:l})}</section>`
}
function createPremium(data){
 const p=data.premium||{};
 return`<section class="section" id="treasury"><h2 class="section-title">Premium Treasury</h2><dl class="grid treasury-grid">${Object.entries(premiumNames).map(([k,n])=>`<div class="item treasury-item"><dt class="item-name">${n}</dt><dd>${formatStat(num(p[k]))}</dd></div>`).join("")}</dl></section>`
}
function createCharacters(data){
 const chars=ownedCharacterIds(data).map(id=>createCharacterTab(id,data));
 return`<section class="section character-collection" id="characters"><div class="collection-heading"><h2 class="section-title">Character Collection${chars.length?` <span class="collection-count">${chars.length} owned</span>`:""}</h2>${chars.length>6?'<label class="character-search"><span class="visually-hidden">Filter characters</span><input type="search" id="character-filter" placeholder="Find a character" autocomplete="off"></label>':""}</div>${chars.length?`<div id="character-list" class="character-list">${chars.join("")}</div><p id="character-empty" class="empty" role="status" hidden>No characters match your search.</p>`:`<div class="empty">No characters have been obtained yet.</div>`}</section>`
}
function createCharacterTab(id,data){
 const i=getCharacterInfo(id),p=savedCharacter(data,id),name=i.name||p.name||`Character ${id}`,rarity=p.rarity??i.rarity??"",star=Math.max(0,Math.min(16,Math.floor(num(p.star_level)))),ri=i.rarity_img||"",img=i.profile_image||"";
 return`<button type="button" class="character-tab" data-character-id="${id}" data-character-name="${escapeAttribute(name.toLowerCase())}" data-rarity="${getRarityClass(rarity)}" aria-expanded="false" onclick="toggleCharacter('${id}')"><div class="character-icon-wrap">${img?`<img class="character-icon" src="${escapeAttribute(img)}" alt=""${imageAttrs()} width="96" height="96" onerror="handleEquipmentImageError(this)">`:`<span class="item-symbol"></span>`}</div><div class="character-tab-info"><div class="character-name">${escapeHtml(name)}</div><div class="character-card-meta"><span>Lv. ${characterStatsModule.getCharacterLevel(p)}</span>${rarity!==""?rarityHTML(rarity,ri):""}</div><div class="character-id character-star-level"><img class="character-star-image" src="/images/mlg-assets/Stars/Star-${star}.svg" alt="${star} Star Level" width="90" height="18" loading="lazy" decoding="async" onerror="this.style.display='none'"></div></div><span class="character-chevron" aria-hidden="true">⌄</span></button>`
}
function rarityHTML(rarity,img=""){
 const c=getRarityClass(rarity),n=getRarityName(rarity);
 return`<div class="character-rarity ${c}">${img?`<img src="${escapeAttribute(img)}" alt="${escapeAttribute(n)}"${imageAttrs()} onerror="this.style.display='none'">`:""}${escapeHtml(n)}</div>`
}

function closeCharacter(list){
 rankingRequest?.abort();
 list.querySelector(".character-details")?.remove();
 const active=list.querySelector(".character-tab.active");
 active?.classList.remove("active");
 active?.setAttribute("aria-expanded","false");
 active?.removeAttribute("aria-controls");
}
function filterCharacters(event){
 const list=document.getElementById("character-list"),query=event.target.value.trim().toLowerCase();
 let matches=0;
 for(const tab of list.querySelectorAll(".character-tab")){
  tab.hidden=!tab.dataset.characterName.includes(query);
  if(tab.hidden&&tab.classList.contains("active"))closeCharacter(list);
  if(!tab.hidden)matches++;
 }
 document.getElementById("character-empty").hidden=matches>0;
}
function toggleCharacter(id){
 const list=document.getElementById("character-list");if(!list)return;
 const clicked=list.querySelector(`[data-character-id="${id}"]`),alreadyOpen=clicked?.classList.contains("active");
 closeCharacter(list);
 if(!clicked||alreadyOpen)return;
 const tabs=[...list.querySelectorAll(".character-tab:not([hidden])")],idx=tabs.indexOf(clicked),top=clicked.offsetTop;
 let end=clicked;
 for(let i=idx+1;i<tabs.length&&tabs[i].offsetTop===top;i++)end=tabs[i];
 clicked.classList.add("active");
 clicked.setAttribute("aria-expanded","true");
 clicked.setAttribute("aria-controls",`character-details-${id}`);
 try{end.insertAdjacentHTML("afterend",createCharacterDetails(id,currentPlayerData))}
 catch(e){console.error("Character stat loading error:",e);end.insertAdjacentHTML("afterend",`<div class="character-details" id="character-details-${id}"><p class="empty" role="status">Could not load character stats.</p></div>`)}
}

function createCharacterDetails(id,data){
 const i=getCharacterInfo(id),p=savedCharacter(data,id),name=i.name||p.name||`Character ${id}`,rarity=p.rarity??i.rarity??"",splash=i.splash_image||"",ri=i.rarity_img||"";
 const {level,breakdown}=characterStatResult(id,data);
 return`<div class="character-details" id="character-details-${id}"><div class="character-actions"><button type="button" class="ranking-toggle" aria-expanded="false" aria-controls="ranking-panel-${id}" onclick="toggleRanking(this,'${id}')">View rankings</button>${data[`c${id}`]?`<a class="character-test-link" href="/webpages/apps/damage_test.html?username=${encodeURIComponent(currentProfileName)}&amp;c=c${id}">Test damage <span aria-hidden="true">→</span></a>`:""}</div><div class="character-normal"><div class="character-details-top"><div class="character-splash-wrap">${splash?`<img class="character-splash" src="${escapeAttribute(splash)}" alt=""${imageAttrs()} width="320" height="320" onerror="handleEquipmentImageError(this)">`:`<span class="item-symbol"></span>`}</div><div class="character-info"><div class="character-detail-heading"><h3 class="character-detail-name">${escapeHtml(name)}</h3>${rarity!==""?`<div class="character-detail-rarity ${getRarityClass(rarity)}">${ri?`<img src="${escapeAttribute(ri)}" alt=""${imageAttrs()} onerror="this.style.display='none'">`:""}${escapeHtml(getRarityName(rarity))}</div>`:""}</div><div class="character-detail-level">Level <strong>${level}</strong></div>${createCharacterMeta(getValues(i.species,p.species),getValues(i.role,p.role),getValues(i.affinity,p.affinity))}${createCharacterStats(breakdown)}</div></div>${createEquipment(getCharacterEquipment(p))}</div><div class="ranking-panel" id="ranking-panel-${id}" hidden></div></div>`
}
function createCharacterMeta(species,roles,affinities){
 const row=(label,items,type)=>items.length?`<div class="character-meta-block"><div class="character-meta-label">${label}</div><div class="character-meta-values">${createCharacterListItems(items,type)}</div></div>`:"";
 return`<div class="character-meta-section">${row("Species",species,"species")}${row("Role",roles,"role")}${row("Affinity",affinities,"affinity")}</div>`
}
function createCharacterListItems(items,type="normal"){
 if(!Array.isArray(items))return"";
 return items.map(v=>{
  const c=type==="species"?`species ${speciesClassName(v)}`:type==="affinity"?`affinity ${affinityClassName(v)}`:type==="element"?`element ${elementClassName(v)}`:"";
  const tag=type==="affinity"?"b":"span";
  return`<${tag} class="${c} character-list-item">${escapeHtml(v)}</${tag}>`
 }).join(" ")
}
const speciesClassName=v=>`species-${cleanClass(v)}`;
const elementClassName=v=>`element-${cleanClass(v)}`;
const affinityClassName=v=>cleanClass(v);
const cleanClass=v=>String(v).toLowerCase().replace(/[^a-z0-9]+/g,"");
function getValues(a,b){
 const v=Array.isArray(a)?a:a!=null&&a!==""?[a]:Array.isArray(b)?b:b!=null&&b!==""?[b]:[];
 return[...new Set(v.flat(Infinity).filter(x=>x!=null&&String(x).trim()).map(String))]
}
function getRarityClass(v){
 const n=Number(v);
 return Number.isFinite(n)?rarityClasses[n]||"":rarityClasses.includes(String(v).toLowerCase())?String(v).toLowerCase():""
}
function getRarityName(v){
 const n=Number(v);return Number.isFinite(n)?rarityNames[n]||String(v):String(v||"")
}
const getRarityBoxClass=v=>{const r=getRarityClass(v);return r?`rarity-${r}`:""};

function createCharacterStats(cstats){
 const groups=["total","base","mainEquipment","artifact"].map(k=>cstats[k]);
 const keys=[...new Set(groups.flatMap(Object.keys))];
 keys.sort((a,b)=>{
  const ai=statOrder.indexOf(a),bi=statOrder.indexOf(b);
  return ai<0&&bi<0?a.localeCompare(b):ai<0?1:bi<0?-1:ai-bi
 });
 if(!keys.length)return`<div class="empty">No character stats defined.</div>`;
 const normal=keys.filter(k=>!additionalStats.has(normalizeStatKey(k))),extra=keys.filter(k=>additionalStats.has(normalizeStatKey(k)));
 const [total,base,equipment,artifact]=groups;
 return`<div class="character-stats-heading"><span class="character-stats-heading-title">Stats</span><div class="character-stats-heading-legend"><span class="character-stats-legend-total">Total</span><span class="character-stats-legend-equipment">Main Equipment</span><span class="character-stats-legend-artifact">Artifact</span><span class="character-stats-legend-base">Base</span></div></div><div class="character-stats">${normal.map(k=>createStatRow(k,total,base,equipment,artifact)).join("")}</div>${extra.length?createAdditionalStats(extra,total,base,equipment,artifact):""}`
}
function createStatRow(key,total,base,equipment,artifact){
 return`<div class="character-stat"><span class="character-stat-name">${escapeHtml(getCharacterStatDisplayName(key))}</span><span class="character-stat-values"><span class="character-stat-current">${formatCharacterStat(key,total[key])}</span><span class="character-stat-equipment">${equipment[key]?`+${formatCharacterStat(key,equipment[key])}`:""}</span><span class="character-stat-artifact">${artifact[key]?`+${formatCharacterStat(key,artifact[key])}`:""}</span><span class="character-stat-base">(${formatCharacterStat(key,base[key])})</span></span></div>`
}
function createAdditionalStats(keys,total,base,equipment,artifact){
 return`<div class="character-additional-stats"><button type="button" class="character-additional-stats-button" onclick="toggleAdditionalStats(this)"><span>Additional Stats</span><span class="character-additional-stats-arrow">+</span></button><div class="character-additional-stats-content">${keys.map(k=>createStatRow(k,total,base,equipment,artifact)).join("")}</div></div>`
}
function toggleAdditionalStats(button){
 const box=button.parentElement,open=box.classList.toggle("open"),arrow=button.querySelector(".character-additional-stats-arrow");
 if(arrow)arrow.textContent=open?"−":"+"
}
const normalizeStatKey=v=>String(v||"").toLowerCase().trim().replace(/\s+/g,"_").replace(/-/g,"_");
function getCharacterStatDisplayName(name){
 const key=normalizeStatKey(name);
 return{
  mana_regen:"Mana Regen (MP/s)",mana_regeneration:"Mana Regen (MP/s)",mp_regen:"Mana Regen (MP/s)",
  mp_regeneration:"Mana Regen (MP/s)",stamina_regen:"Stamina Regen (p/s)",stamina_regeneration:"Stamina Regen (p/s)",
  stamina_recovery:"Stamina Regen (p/s)",gauge_gain:"EG Gain",cooldown_red:"CD Red"
 }[key]||pretty(name)
}
function formatCharacterStat(name,value){
 const key=normalizeStatKey(name);
 return`${formatStat(value)}${percentStats.has(key)?"%":""}`
}

function getCharacterEquipment(p){
 const s=p.equip||p.equipment||p.equipped||{};
 return{
  weapon:getEquipmentArray(s.weapon),accessory:getEquipmentArray(s.accessory),
  artifacts:[1,2,3,4].map(n=>getEquipmentArray(s[`artifact${n}`]))
 }
}
const getEquipmentArray=v=>Array.isArray(v)?v[0]||null:v&&typeof v==="object"?v:null;
function createEquipment(e){
 return`<div class="equipped-section"><div class="subsection-title">Equipped</div><div class="equipped-primary-row">${createEquipmentItem(e.weapon,"weapon")}${createEquipmentItem(e.accessory,"accessory")}</div><div class="equipped-artifact-row">${e.artifacts.map(v=>createEquipmentItem(v,"artifact")).join("")}</div></div>`
}
function createEquipmentItem(v,type){
 if(!v)return`<div class="equipped-item equipped-empty"><span class="equipped-name equipped-none">None Equipped</span></div>`;
 return type==="weapon"?createWeaponItem(v):type==="accessory"?createAccessoryItem(v):createArtifactItem(v)
}
function createEquipmentCard(p,type,db,prefix,imageKey,label){
 const id=p.id,i=getDatabaseItem(db,id,prefix),name=i.name||p.name||`Unknown ${label}`,rarity=p.rarity??i.rarity;
 const rc=getRarityClass(rarity),level=num(p.level,i.level||1),image=normalizeAssetPath(i[imageKey]||p[imageKey]||"");
 return`<div class="equipped-item equipped-display ${getRarityBoxClass(rarity)}"><div class="equipment-card"><div class="equipment-image-wrap">${image?`<img class="equipment-image" src="${escapeAttribute(image)}" alt="${escapeAttribute(name)}"${imageAttrs()} width="96" height="96" onerror="handleEquipmentImageError(this)">`:`<span class="item-symbol"></span>`}</div><div class="equipment-info"><div class="equipment-rarity-line"><span class="equipment-rarity ${rc}">${escapeHtml(getRarityName(rarity))}</span><span class="equipment-type ${rc}">${label}</span></div><div class="equipment-name">${escapeHtml(name)}</div><div class="equipment-level">Level <span>${level}</span></div>${createEquipmentMainStats(calculateEquipmentMainStats(i,level))}</div></div></div>`
}
function createWeaponItem(p){return createEquipmentCard(p,"weapon",weaponDatabase,"w","weapon_img","Weapon")}
function createAccessoryItem(p){return createEquipmentCard(p,"accessory",accessoryDatabase,"a","accessory_img","Accessory")}

function getArtifactPieceData(info,p,n){
 n=Number(n)||1;
 return{
  name:info?.[`piece_num_${n}_name`]||p?.[`piece_num_${n}_name`]||"",
  image:normalizeAssetPath(info?.[`piece_num_${n}_img`]||p?.[`piece_num_${n}_img`]||"")
 }
}
function createArtifactItem(p){
 const id=p.id,i=getDatabaseItem(artifactDatabase,id,"o"),name=i.name||p.name||"Unknown Artifact",rarity=p.rarity??i.rarity;
 const rc=getRarityClass(rarity),level=num(p.level,i.level||1),pieceNum=num(p.piece_num,1),piece=getArtifactPieceData(i,p,pieceNum);
 const pieceName=getArtifactPieceName(pieceNum),display=piece.name?`${pieceName}: ${piece.name}`:pieceName;
 const main=calculateArtifactMainStat(i,p,level),subs=calculateArtifactSubStats(p);
 return`<div class="equipped-item equipped-display artifact-display ${getRarityBoxClass(rarity)}"><div class="artifact-heading"><div class="artifact-image-wrap">${piece.image?`<img class="artifact-image" src="${escapeAttribute(piece.image)}" alt="${escapeAttribute(display)}"${imageAttrs()} width="64" height="64" onerror="handleEquipmentImageError(this)">`:`<span class="item-symbol"></span>`}</div><div class="artifact-heading-info"><div class="equipment-rarity-line"><span class="equipment-rarity ${rc}">${escapeHtml(getRarityName(rarity))}</span><span class="equipment-type ${rc}">Artifact</span></div><div class="artifact-name">${escapeHtml(name)}</div><div class="artifact-level">Level <span>${level}</span></div></div></div><div class="artifact-piece"><strong>${escapeHtml(display)}</strong></div>${main?`<div class="artifact-main-stat"><span class="artifact-stat-label">Main Stat</span><span class="artifact-stat-value"><span class="artifact-stat-name">${escapeHtml(getCharacterStatDisplayName(main.name))}</span>: ${formatGearStat(main.name,main.value,main.type)}</span></div>`:""}${subs.length?`<div class="artifact-sub-stats">${subs.map(s=>`<div class="artifact-sub-stat"><span>${escapeHtml(getCharacterStatDisplayName(s.name))}${createRollDots(s.rolls)}</span><strong>${formatGearStat(s.name,s.value,s.type)}</strong></div>`).join("")}</div>`:""}</div>`
}
function createRollDots(rolls){
 const n=Math.min(5,Math.max(0,Number(rolls)||0));return n?` <span class="artifact-roll-dots" aria-label="${n} rolls">${"• ".repeat(n).trim()}</span>`:""
}
function handleEquipmentImageError(img){
 img.style.display="none";const w=img.parentElement;
 if(w&&!w.querySelector(".item-symbol")){const f=document.createElement("span");f.className="item-symbol";w.appendChild(f)}
}
function calculateEquipmentMainStats(info,level){return equipmentStatModule.getEquipmentStatEntries(info,level)}
function createEquipmentMainStats(stats){
 return stats.length?`<div class="equipment-main-stats">${stats.map(s=>`<div class="equipment-main-stat"><span class="equipment-stat-name">${escapeHtml(pretty(s.name))}</span><span class="equipment-stat-value">: ${formatGearStat(s.name,s.value,s.type)}</span></div>`).join("")}</div>`:""
}
function calculateArtifactMainStat(info,p,level){return equipmentStatModule.getArtifactMainStat(info,p,level,equipmentRules.artifacts?.stat_scaling)}
function calculateArtifactSubStats(p){return equipmentStatModule.getArtifactSubStats(p,equipmentRules.artifacts?.stat_scaling)}
const getArtifactPieceName=n=>({1:"Headgear",2:"Chestplate",3:"Leggings",4:"Boots"})[Number(n)]||`Piece ${n}`;
function formatGearStat(name,value,type=""){
 const s=normalizeStatKey(name);return`+${formatStat(value)}${percentStats.has(s)||String(type).trim()==="%"?"%":""}`
}

function createAchievements(data){
 const e=Object.entries(data.achievements||{});if(!e.length)return"";
 const u=e.filter(([,v])=>v).length;
 return`<section class="section" id="achievements"><h2 class="section-title">Achievements <span class="collection-count">${u} of ${e.length} unlocked</span></h2><div class="grid achievement-grid">${e.map(([k,v])=>`<div class="achievement ${v?"":"locked"}"><span class="achievement-symbol" aria-hidden="true">${v?"✧":"◇"}</span><div><div class="item-name">${escapeHtml(pretty(k))}</div><div class="item-sub">${v?"Unlocked":"Locked"}</div></div></div>`).join("")}</div></section>`
}
function createSkillTree(data){
 const tree=Array.isArray(data.mc_skill_tree_unlock)?data.mc_skill_tree_unlock:[];if(!tree.length)return"";
 return`<section class="section"><h2 class="section-title">Main Character Skill Tree</h2><div class="details">${detail("Nodes / Entries",countNested(tree))}${detail("Unlocked Levels",countNumbers(tree))}</div><div class="grid" style="margin-top:10px">${tree.map((g,i)=>`<div class="item"><div class="item-symbol"></div><div class="item-name">Ability Branch ${i+1}</div><div class="item-sub">${countNumbers(g)} unlocked levels</div></div>`).join("")}</div></section>`
}
function createCharacterSystems(data){
 const keys={equipped:"c_equipped_skills",skill1:"c_skill1_owned",skill2:"c_skill2_owned",skill3:"c_skill3_owned",skill4:"c_skill4_owned",costumes:"c_costume_owned"};
 const c=Object.fromEntries(Object.entries(keys).map(([k,v])=>[k,Array.isArray(data[v])?data[v]:[]]));
 const values={
  equipped:countNested(c.equipped),skill1:countNumbers(c.skill1),skill2:countNumbers(c.skill2),
  skill3:countNumbers(c.skill3),skill4:countNumbers(c.skill4),costumes:countNumbers(c.costumes)
 };
 const ec=Array.isArray(data.c_costume_equipped)?data.c_costume_equipped.filter(v=>v!=null).length:0;
 if(!Object.values(values).some(Boolean))return"";
 return`<section class="section"><h2 class="section-title">Character Progression</h2><div class="details">${detail("Equipped Skills",values.equipped)}${detail("Basic Skills Owned",values.skill1)}${detail("Special Skills Owned",values.skill2)}${detail("Ultimate Skills Owned",values.skill3)}${detail("Technical Skills Owned",values.skill4)}${detail("Costumes Owned",values.costumes)}${detail("Equipped Costumes",ec)}</div></section>`
}
function createFlags(data){
 const e=Object.entries(data.flags||{});if(!e.length)return"";
 return`<details class="section profile-milestones"><summary>Milestones &amp; Flags</summary><div class="details">${e.map(([k,v])=>detail(pretty(k),formatValue(v))).join("")}</div></details>`
}

const progress=(label,value,max)=>{
 value=Number(value)||0;max=Math.max(Number(max)||1,1);
 const percent=Math.min(100,Math.max(0,value/max*100));
 return`<div class="progress-container"><div class="progress-header"><span class="progress-label">${escapeHtml(label)}</span><span class="progress-value">${formatStat(value)} / ${formatStat(max)}</span></div><div class="progress" role="progressbar" aria-label="${escapeAttribute(label)}" aria-valuenow="${Math.round(percent)}"><div class="progress-bar" style="width:${percent}%"></div></div></div>`
};
const detail=(k,v)=>`<div class="detail"><span class="detail-key">${escapeHtml(k)}</span><span class="detail-value">${escapeHtml(v)}</span></div>`;
const detailGrid=o=>`<div class="details">${Object.entries(o).map(([k,v])=>detail(k,v)).join("")}</div>`;
const xpForRank=l=>Math.max(100,l*100);
function countNumbers(v){return Array.isArray(v)?v.reduce((t,x)=>t+countNumbers(x),0):typeof v==="number"&&v>0?v:0}
function countNested(v){return Array.isArray(v)?v.reduce((t,x)=>t+(Array.isArray(x)?countNested(x):1),0):0}
const pretty=v=>String(v).replaceAll("_"," ").replace(/\b\w/g,c=>c.toUpperCase());
function formatValue(v){return v===null?"None":typeof v==="object"?JSON.stringify(v):String(v)}
function formatStat(v){
 const n=Number(v);return Number.isFinite(n)?Number.isInteger(n)?n.toLocaleString():n.toLocaleString(undefined,{maximumFractionDigits:2}):String(v)
}
const num=MLPage.number;
const escapeHtml=MLPage.escapeHTML;
const escapeAttribute=escapeHtml;
const showError=(t,m)=>document.getElementById("app").innerHTML=`<main class="page"><div class="section error"><h1>${escapeHtml(t)}</h1><p>${escapeHtml(m)}</p><a class="profile-back" href="/webpages/mlg/cviewer.html">← Player profiles</a></div></main>`;

loadDatabases().then(()=>{loadProfile();window.addEventListener("focus",loadProfile);});
