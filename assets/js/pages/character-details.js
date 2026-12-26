"use strict";

let activeSkillVariant=0;
let characterRoster=null;
let characterData=null,skills=[],activeSkillIndex=-1,skillLoadToken=0,skillResizeObserver=null,pendingSkillIframe=null,requestedSkillIndex=-1;
let splashToggleEvents=null;
const TRANSITION_DURATION=250,MIN_SKILL_HEIGHT=120,SKILL_VIEW_PATH="/webpages/apps/skill.html";
const $=id=>document.getElementById(id);

function getCharacterId(){
  const id=(new URLSearchParams(location.search).get("char")||"c1").toLowerCase();
  return characterRoster?.[id]?.base_character||id;
}

function characterFormHash(id,baseId){
  if(id===baseId)return "#a";
  return id.startsWith(baseId)&&id.length>baseId.length?"#"+id.slice(baseId.length):"#form="+encodeURIComponent(id);
}

function getSelectedCharacterId(){
  const requested=(new URLSearchParams(location.search).get("char")||"c1").toLowerCase();
  const baseId=getCharacterId();
  const forms=Object.keys(characterRoster||{}).filter(id=>id===baseId||characterRoster[id].base_character===baseId);
  const selected=forms.find(id=>characterFormHash(id,baseId)===location.hash);
  return selected||(forms.includes(requested)?requested:baseId);
}

// Explicit skill lists take priority; forms without one inherit the base kit.
function resolveCharacter(id){
  const character=characterRoster[id];
  if(!character?.base_character)return character;
  const base=characterRoster[character.base_character];
  const overrides=character.skill_overrides||{};
  const inherited=(base.skills||[]).map(skill=>overrides[skill]||skill);
  // Costumes belong to each form, even when its skills are inherited.
  const shared=Object.fromEntries(Object.entries(base).filter(([key])=>!/^costume_\d+$/.test(key)));
  return {...shared,...character,skills:Array.isArray(character.skills)?character.skills:[...new Set([...inherited,...(character.additional_skills||[])])]};
}

function createCharacterFormSelector(){
  const selector=$("character-form-selector");
  selector.replaceChildren();
  const baseId=getCharacterId();
  const forms=Object.keys(characterRoster).filter(id=>id===baseId||characterRoster[id].base_character===baseId);
  selector.hidden=forms.length<2;
  forms.forEach(id=>{
    const link=document.createElement("a");
    const form=characterRoster[id];
    if(form.formatted_name)link.innerHTML=form.formatted_name;
    else link.textContent=form.name;
    link.setAttribute("aria-label",form.name);
    const url=new URL(location.href);
    url.searchParams.set("char",baseId);url.hash=characterFormHash(id,baseId);
    link.href=url.href;
    if(id===getSelectedCharacterId())link.setAttribute("aria-current","true");
    selector.appendChild(link);
  });
}

function speciesClassName(species){
  return"species-"+String(species).toLowerCase().replace(/[^a-z0-9]+/g,"");
}

function createListItems(items,species=false){
  if(!Array.isArray(items))return"";
  return items.map(item=>species
    ?`<span class="species ${speciesClassName(item)} character-list-item">${item}</span>`
    :`<span class="character-list-item">${item}</span>`
  ).join(", ");
}

function getSkillCategory(skill){
  skill=skill.split(".").at(-1);
  if(/(?:^|-)Dupes$/i.test(skill))return"Dupes";
  if(skill.startsWith("B"))return"Basic";
  if(skill.startsWith("S"))return"Special";
  if(skill.startsWith("U"))return"Ultimate";
  if(skill.startsWith("T"))return"Technical";
  return"Other";
}

function getSkillIcon(skill,path){
  const reference=skill.match(/^(c\d+[a-z]*)\.(.+)$/i);
  if(reference){path=characterData?.skills_path||path;const owner=characterRoster?.[reference[1].toLowerCase()];path=owner?.skills_path||'/images/mlg-assets/Characters/'+reference[1].toUpperCase();skill=reference[2];}
  return /(?:^|-)Dupes$/i.test(skill)
    ?"/images/mlg-assets/Stars/dupe.svg"
    :`${path}/skill_b/${skill.toLowerCase()}.svg`;
}

function getSkillFile(skill,charId){
  const params=new URLSearchParams(location.search);
  const requested=Number(params.get("level"));
  const id=/(?:^|-)Dupes$/i.test(skill)?16:params.get("skill")===skill&&requested>0?Math.trunc(requested):1;
  return`${SKILL_VIEW_PATH}?char=${encodeURIComponent(charId)}&skill=${encodeURIComponent(skill)}&id=${id}&style=rich-3&form=${encodeURIComponent(getSelectedCharacterId())}&variant=${activeSkillVariant}`;
}

function createSkillButtons(character){
  const sidebar=$("skillSidebar");
  sidebar.innerHTML="";
  const overrides=character.skill_variants?.[activeSkillVariant]?.skill_overrides||{};
  const listed=[...new Set((Array.isArray(character.skills)?character.skills:[]).map(skill=>overrides[skill]||skill))];
  const inherited=key=>/^c\d+[a-z]*\./i.test(key),dupes=key=>/(?:^|-)Dupes$/i.test(key);
  skills=[...listed.filter(key=>!inherited(key)&&!dupes(key)),...listed.filter(key=>!inherited(key)&&dupes(key)),...listed.filter(inherited)];
  sidebar.style.display=skills.length?"flex":"none";

  let previousCategory=null;

  skills.forEach((skill,index)=>{
    const category=/^c\d+[a-z]*\./i.test(skill)?"Inherited":getSkillCategory(skill);

    if(previousCategory!==null&&category!==previousCategory){
      const divider=document.createElement("div");
      divider.className="skill-divider";
      sidebar.appendChild(divider);
    }

    const button=document.createElement("button");
    button.type="button";
    button.className=`skill-btn${inherited(skill)?" skill-btn-inherited":""}${index===0?" active":""}`;
    button.dataset.index=index;
    button.addEventListener("click",()=>showSkill(index));

    const image=document.createElement("img");
    image.src=getSkillIcon(skill,character.skills_path);
    image.alt=skill;
    image.loading="eager";
    image.decoding="async";
    button.title=skill;
    image.addEventListener("error",()=>{
      image.remove();
      button.textContent=skill.split("-")[0];
    },{once:true});

    button.appendChild(image);
    sidebar.appendChild(button);
    previousCategory=category;
  });
}

function createSkillVariantSelector(character){
  const selector=$("skill-variant-selector");
  selector.replaceChildren();
  const variants=character.skill_variants||[];
  selector.hidden=variants.length===0;
  const query=new URLSearchParams(location.search);
  const requestedVariant=Number(query.get("variant")??(Number(query.get("skill")?.match(/-(\d+)$/)?.[1]||1)-1));
  activeSkillVariant=variants[requestedVariant]?requestedVariant:0;
  variants.forEach((variant,index)=>{
    const button=document.createElement("button");
    button.type="button";
    button.textContent=variant.name;
    button.setAttribute("aria-pressed",String(index===activeSkillVariant));
    button.addEventListener("click",()=>{
      if(activeSkillVariant===index)return;
      const skillIndex=Math.max(0,activeSkillIndex);
      activeSkillVariant=index;
      selector.querySelectorAll("button").forEach((item,i)=>item.setAttribute("aria-pressed",String(i===index)));
      activeSkillIndex=-1;
      createSkillButtons(character);
      showSkill(Math.min(skillIndex,skills.length-1));
    });
    selector.appendChild(button);
  });
}

function setActiveButton(index){
  document.querySelectorAll(".skill-btn").forEach((button,i)=>{
    button.classList.toggle("active",i===index);
    button.setAttribute("aria-pressed",String(i===index));
  });
}

/* ---------------------------------------------------------
   Iframe
--------------------------------------------------------- */

function createSkillIframe(){
  const iframe=document.createElement("iframe");
  iframe.className="skill-frame";
  iframe.title="Skill information";

  iframe.loading="eager";

  return iframe;
}

function loadSkillIframe(iframe,url){
  return new Promise(resolve=>{
    let finished=false;

    const finish=()=>{
      if(finished)return;
      finished=true;
      clearTimeout(timeout);
      iframe.removeEventListener("load",finish);
      resolve();
    };

    const timeout=setTimeout(finish,8000);

    iframe.addEventListener("load",finish,{once:true});
    iframe.src=url;
  });
}

// Only game-c supplies the shortcut; standalone skill.html keeps its original UI.
function attachSkillLevelToggle(iframe){
  const doc=iframe.contentDocument,win=iframe.contentWindow,display=doc?.getElementById("level-display");
  if(!display||doc.getElementById("game-skill-level-toggle"))return;
  const label=doc.createElement("span");label.className="game-skill-level-label";
  while(display.firstChild)label.appendChild(display.firstChild);
  const button=doc.createElement("button");button.id="game-skill-level-toggle";button.type="button";button.className="game-skill-level-toggle";
  const sync=()=>{button.disabled=typeof win.setMLSkillLevel!=="function";button.textContent=Number(doc.getElementById("level")?.textContent)===10?"Initial Level":"Max Level";};
  button.addEventListener("click",()=>{win.setMLSkillLevel?.(Number(doc.getElementById("level")?.textContent)===10?1:10);sync();});
  doc.addEventListener("ml-skill-level-ready",sync);doc.addEventListener("ml-skill-level-change",sync);
  display.append(label,button);sync();
}

async function prepareIframe(iframe){
  try{
    const doc=iframe.contentDocument||iframe.contentWindow.document;
    if(!doc)return;

    if(!doc.getElementById('game-skill-content-style')){
      const style=doc.createElement('link');style.id='game-skill-content-style';style.rel='stylesheet';style.href='/assets/css/game-skill-content.css';
      await new Promise((resolve,reject)=>{style.onload=resolve;style.onerror=reject;doc.head.appendChild(style);});
    }
    attachSkillLevelToggle(iframe);

  }catch(error){
    console.error("Skill iframe preparation error:",error);
  }
}

function getIframeHeight(iframe){
  try{
    const doc=iframe.contentDocument||iframe.contentWindow.document;
    if(!doc)return MIN_SKILL_HEIGHT;

    const body=doc.body;
    // Measure natural content, never the iframe viewport: viewport height
    // would feed the previous assigned height back into the next resize.
    return Math.max(
      Math.ceil(body?.getBoundingClientRect().height||0)+20,
      MIN_SKILL_HEIGHT
    );
  }catch{
    return MIN_SKILL_HEIGHT;
  }
}

/*
  Wait for the mobile iframe to finish responsive
  layout before calculating its final height.
*/
async function waitForStableHeight(iframe){
  let previous=-1,stable=0,height=MIN_SKILL_HEIGHT;
  const deadline=performance.now()+3000;

  while(performance.now()<deadline){
    await new Promise(resolve=>requestAnimationFrame(resolve));

    height=getIframeHeight(iframe);

    if(Math.abs(height-previous)<=1)stable++;
    else stable=0;

    previous=height;

    if(!iframe.isConnected)return MIN_SKILL_HEIGHT;
    const content=iframe.contentDocument?.querySelector("#skill-content");
    const ready=!content||content.childElementCount>0||content.textContent.trim().length>0;
    if(ready&&stable>=2)break;
  }

  await new Promise(resolve=>requestAnimationFrame(resolve));
  return Math.max(getIframeHeight(iframe),MIN_SKILL_HEIGHT);
}

function observeIframeHeight(iframe,panel,token){
  const doc=iframe.contentDocument;
  if(!doc?.body)return null;
  let frame=0,lastHeight=0;
  const update=()=>{
    frame=0;
    if(token!==skillLoadToken||!iframe.isConnected)return;
    const height=getIframeHeight(iframe);
    if(Math.abs(height-lastHeight)<2)return;
    lastHeight=height;
    iframe.style.height=`${height}px`;
    const style=getComputedStyle(panel);
    const extra=[style.paddingTop,style.paddingBottom,style.borderTopWidth,style.borderBottomWidth].reduce((sum,value)=>sum+(parseFloat(value)||0),0);
    panel.style.height=`${height+extra}px`;
  };
  const schedule=()=>{
    if(!frame)frame=requestAnimationFrame(update);
  };
  const resize=typeof ResizeObserver!=="undefined"?new ResizeObserver(schedule):null;
  resize?.observe(doc.body);
  resize?.observe(panel);
  const mutation=new MutationObserver(schedule);
  mutation.observe(doc.body,{subtree:true,childList:true,characterData:true,attributes:true});
  doc.addEventListener("load",schedule,true);
  doc.addEventListener("error",schedule,true);
  window.addEventListener("resize",schedule);
  doc.fonts?.ready.then(schedule).catch(()=>{});
  schedule();
  return {disconnect(){
    resize?.disconnect();
    mutation.disconnect();
    if(frame)cancelAnimationFrame(frame);
    doc.removeEventListener("load",schedule,true);
    doc.removeEventListener("error",schedule,true);
    window.removeEventListener("resize",schedule);
  }};
}


/* ---------------------------------------------------------
   Skill display
--------------------------------------------------------- */

async function showSkill(index){
  if(!characterData||!skills[index])return;
  const panel=$("skillPanel"),oldIframe=panel.querySelector(".skill-frame:not(.skill-frame-pending):not(.skill-frame-outgoing)");
  if(oldIframe)oldIframe.style.opacity="1";
  if(index===requestedSkillIndex&&pendingSkillIframe)return;
  const token=++skillLoadToken;
  if(pendingSkillIframe){pendingSkillIframe.remove();pendingSkillIframe=null;}
  panel.querySelectorAll(".skill-frame-outgoing").forEach(frame=>frame.remove());
  if(index===activeSkillIndex&&oldIframe){
    requestedSkillIndex=-1;setActiveButton(index);panel.setAttribute("aria-busy","false");
    skillResizeObserver?.disconnect();skillResizeObserver=observeIframeHeight(oldIframe,panel,token);return;
  }
  requestedSkillIndex=index;setActiveButton(index);panel.setAttribute("aria-busy","true");
  const currentHeight=panel.getBoundingClientRect().height;
  if(currentHeight>0)panel.style.height=`${currentHeight}px`;
  const next=createSkillIframe();pendingSkillIframe=next;
  next.classList.add("skill-frame-pending");next.setAttribute("aria-hidden","true");next.style.height=`${MIN_SKILL_HEIGHT}px`;
  const url=getSkillFile(skills[index],characterData.base_character||getSelectedCharacterId());
  const loaded=loadSkillIframe(next,url);panel.appendChild(next);await loaded;
  if(token!==skillLoadToken){next.remove();return;}
  await prepareIframe(next);
  const height=await waitForStableHeight(next);
  if(token!==skillLoadToken){next.remove();return;}
  skillResizeObserver?.disconnect();
  const style=getComputedStyle(panel),extra=[style.paddingTop,style.paddingBottom,style.borderTopWidth,style.borderBottomWidth].reduce((sum,value)=>sum+(parseFloat(value)||0),0);
  const duration=window.matchMedia("(prefers-reduced-motion: reduce)").matches?0:TRANSITION_DURATION;
  next.style.height=`${height}px`;next.style.opacity="0";
  next.classList.remove("skill-frame-pending");next.removeAttribute("aria-hidden");
  if(oldIframe){oldIframe.classList.add("skill-frame-outgoing");oldIframe.setAttribute("aria-hidden","true");oldIframe.style.pointerEvents="none";}
  activeSkillIndex=index;requestedSkillIndex=-1;pendingSkillIframe=null;
  // Commit only the most recent request; no blank panel between skills.
  requestAnimationFrame(()=>{
    if(token!==skillLoadToken)return;
    panel.style.height=`${height+extra}px`;next.style.opacity="1";
    if(oldIframe)oldIframe.style.opacity="0";
  });
  if(oldIframe){if(duration)setTimeout(()=>oldIframe.remove(),duration+20);else oldIframe.remove();}
  panel.setAttribute("aria-busy","false");
  skillResizeObserver=observeIframeHeight(next,panel,token);
}


/* ---------------------------------------------------------
   Character styles
--------------------------------------------------------- */

function isVideoFile(path){
  return/\.(mp4|webm|ogg|mov|m4v)$/i.test(path);
}

function createCostumePreview(costume){
  if(isVideoFile(costume.preview_path)){
    const video=document.createElement("video");

    Object.assign(video,{
      autoplay:true,
      loop:true,
      muted:true,
      playsInline:true,
      src:costume.preview_path,
      className:"pixel-portrait"
    });

    return video;
  }

  const image=document.createElement("img");

  image.src=costume.preview_path;
  image.className="card-img-top pixel-portrait";
  // Optional source dimensions keep GIF and PNG pixel art at a crisp integer scale.
  const [width,height]=Array.isArray(costume.preview_size)?costume.preview_size:[];
  if(Number.isInteger(width)&&width>0&&Number.isInteger(height)&&height>0){
    const fit=Math.min(200/width,200/height),scale=fit>=1?Math.floor(fit):fit;
    image.width=width;
    image.height=height;
    image.className+=" pixel-sized";
    image.style.setProperty("--sprite-width",`${width*scale}px`);
    image.style.setProperty("--sprite-height",`${height*scale}px`);
  }
  image.alt=costume.name||"Character Style";
  image.loading="lazy";
  image.decoding="async";

  return image;
}

function loadCharacterStyles(character){
  const section=$("characterStylesSection");
  const container=$("characterStyles");

  container.innerHTML="";

  const costumes=Object.keys(character)
    .filter(key=>/^costume_\d+$/.test(key))
    .sort((a,b)=>Number(a.split("_")[1])-Number(b.split("_")[1]))
    .map(key=>character[key])
    .filter(costume=>costume&&costume.preview_path);

  if(!costumes.length){
    section.style.display="none";
    return;
  }

  section.style.display="block";

  costumes.forEach(costume=>{
    const card=document.createElement("div");
    card.className="card text-center style-card";
    card.appendChild(createCostumePreview(costume));

    const body=document.createElement("div");
    body.className="card-body p-2";
    body.textContent=costume.name||`Costume ${costume.id}`;

    card.appendChild(body);
    container.appendChild(card);
  });
}

async function loadCharacterTeams(){
  const section=$("characterTeamsSection");
  const container=$("characterTeams");
  const characterId=getSelectedCharacterId();
  section.hidden=false;
  container.textContent="Loading teams…";
  try{
    const [PRESET_TEAMS,{planHash}]=await Promise.all([
      fetch('/webpages/apps/team_presets.json',{cache:'no-cache'}).then(response=>{if(!response.ok)throw Error('Preset teams could not load.');return response.json();}),
      import("/assets/js/site-enhancements/team-builder-model.js")
    ]);
    if(characterId!==getSelectedCharacterId())return;
    container.replaceChildren();
    const priority=plan=>plan.team.includes(characterId)?0:plan.support===characterId?1:2;
    const teams=Object.entries(PRESET_TEAMS).sort((a,b)=>priority(a[1])-priority(b[1]));
    for(const [name,plan] of teams){
      if(![...plan.team,plan.support,plan.resonance?.id].includes(characterId))continue;
      const card=document.createElement("a");
      card.className="character-team-card";
      card.href="/webpages/apps/team_builder.html"+planHash({version:1,...plan});
      const title=document.createElement("strong");
      title.textContent=name;
      card.append(title);
      const members=document.createElement("span");
      members.className="character-team-members";
      function portrait(id){
        const character=characterRoster[id];
        const member=document.createElement("span");
        member.className="character-team-member rarity-"+String(character?.rarity||"c").toLowerCase();
        member.setAttribute("aria-label",character?.name||id);
        if(id===characterId)member.classList.add("is-current");
        if(character?.profile_image){
          const image=document.createElement("img");
          image.src=character.profile_image;
          image.alt="";
          image.loading="lazy";
          member.append(image);
        }
        return member;
      }
      for(const id of plan.team)members.append(portrait(id));
      function extra(label,content){
        const group=document.createElement("span");
        group.className="character-team-extra";
        const caption=document.createElement("span");
        caption.className="character-team-extra-label";
        caption.textContent=label;
        group.append(caption,content);
        members.append(group);
      }
      if(plan.support)extra("Support",portrait(plan.support));
      if(plan.resonance){
        const resonance=plan.resonance;
        const owner=characterRoster[resonance.id];
        const icon=document.createElement("span");
        icon.className="character-team-resonance";
        if(resonance.id===characterId)icon.classList.add("is-current");
        icon.setAttribute("aria-label",(owner?.name||resonance.id)+" · "+resonance.skill);
        if(owner?.skills_path){
          const image=document.createElement("img");
          image.src=owner.skills_path+"/skill_b/"+resonance.skill.toLowerCase()+".svg";
          image.alt="";
          image.loading="lazy";
          icon.append(image);
        }
        extra("Resonance",icon);
      }
      card.append(members);
      container.append(card);
    }
    if(!container.children.length)container.textContent="No preset teams include this character yet.";
  }catch(error){
    if(characterId===getSelectedCharacterId())container.textContent="Teams could not load. Please reload to try again.";
    console.error("Character teams:",error);
  }
}

/* ---------------------------------------------------------
   Character
--------------------------------------------------------- */

function setupCharacterSplash(splash,character,characterId){
  splashToggleEvents?.abort();
  const wingedArt=characterId==="c1"?character.winged_splash_image:null;
  splash.src=character.splash_image;
  splash.alt=`${character.name} Splash`;
  splash.loading="eager";
  splash.decoding="async";
  if(character.splash_color)splash.style.filter=character.splash_color;

  splash.classList.toggle("splash-art-toggle",Boolean(wingedArt));
  if(!wingedArt){
    for(const attribute of ["role","tabindex","aria-label","aria-pressed","title","draggable"]){
      splash.removeAttribute(attribute);
    }
    return;
  }

  splash.setAttribute("role","button");
  splash.tabIndex=0;
  splash.setAttribute("aria-label",`${character.name} winged splash art`);
  splash.setAttribute("aria-pressed","false");
  splash.title="Double-click or double-tap to switch splash art";
  splash.draggable=false;

  splashToggleEvents=new AbortController();
  const options={signal:splashToggleEvents.signal};
  const doubleTapDelay=350,tapDistance=28;
  let winged=false,lastInput=null,touchStart=null,lastTap=null;

  function toggleArt(){
    winged=!winged;
    lastTap=null;
    splash.src=winged?wingedArt:character.splash_image;
    splash.alt=winged?`${character.name} Winged Splash`:`${character.name} Splash`;
    splash.setAttribute("aria-pressed",String(winged));
  }

  splash.addEventListener("pointerdown",event=>{
    lastInput=event.pointerType;
    if(event.pointerType==="touch"&&event.isPrimary){
      touchStart=event;
    }else{
      touchStart=lastTap=null;
    }
  },options);
  splash.addEventListener("pointercancel",()=>{
    touchStart=lastTap=null;
  },options);
  splash.addEventListener("pointerup",event=>{
    if(!touchStart||event.pointerId!==touchStart.pointerId)return;
    const start=touchStart;
    touchStart=null;
    if(event.timeStamp-start.timeStamp>doubleTapDelay||
      Math.hypot(event.clientX-start.clientX,event.clientY-start.clientY)>tapDistance){
      lastTap=null;
      return;
    }
    if(lastTap&&event.timeStamp-lastTap.timeStamp<=doubleTapDelay&&
      Math.hypot(event.clientX-lastTap.clientX,event.clientY-lastTap.clientY)<=tapDistance){
      toggleArt();
    }else{
      lastTap=event;
    }
  },options);
  splash.addEventListener("dblclick",()=>{
    // A touch double tap can also emit a compatibility mouse event.
    if(lastInput!=="touch")toggleArt();
  },options);
  splash.addEventListener("keydown",event=>{
    if(event.key!=="Enter"&&event.key!==" ")return;
    event.preventDefault();
    if(!event.repeat)toggleArt();
  },options);
  splash.addEventListener("click",event=>{
    if(event.detail===0)toggleArt();
  },options);
}

function setupCharacter(character){
  characterData=character;
  const characterId=getSelectedCharacterId();
  $("characterTcgSection").dataset.character=characterId;
  document.dispatchEvent(new CustomEvent('tcg-character-change'));
  activeSkillIndex=-1;
  createCharacterFormSelector();
  document.title=`MLG - ${character.name}`;
  $("page-heading").textContent=" ";

  setupCharacterSplash($("character-splash"),character,characterId);

  if(character.button_color){
    document.documentElement.style.setProperty(
      "--character-button-color",
      character.button_color
    );
  }

  $("character-name").textContent=character.name;

  const rarity=$("character-rarity");
  rarity.textContent=character.rarity;
  rarity.className=character.rarity.toLowerCase();

  const role=$("character-role");
  role.src=character.rarity_img;
  role.alt=`${character.rarity} Role`;
  role.loading="eager";

  $("character-species").innerHTML=createListItems(character.species,true);
  $("character-specialty").innerHTML=createListItems(character.specialty);
  $("character-affiliation").innerHTML=createListItems(character.affiliation);
  $("character-attributes").innerHTML=createListItems(character.attributes);

  createSkillVariantSelector(character);
  createSkillButtons(character);
  loadCharacterStyles(character);
  loadCharacterTeams();

  const requestedSkill=new URLSearchParams(location.search).get("skill");
  const requestedIndex=skills.indexOf(requestedSkill);
  if(skills.length)showSkill(requestedIndex>=0?requestedIndex:0);
  else{
    ++skillLoadToken;pendingSkillIframe?.remove();pendingSkillIframe=null;requestedSkillIndex=-1;
    skillResizeObserver?.disconnect();skillResizeObserver=null;
    const panel=$("skillPanel"),message=document.createElement("p");
    message.textContent="No skills available yet.";message.setAttribute("role","status");
    panel.replaceChildren(message);panel.style.height="auto";panel.setAttribute("aria-busy","false");
  }
}

/* ---------------------------------------------------------
   Load
--------------------------------------------------------- */

async function loadCharacter(){
  const charId=getCharacterId();

  try{
    const response=await fetch(
      "/images/mlg-assets/data-character.json",
      {cache:"default"}
    );

    if(!response.ok)
      throw new Error(`Failed to load character data: ${response.status}`);

    const data=await response.json();
    characterRoster=data;
    const requested=(new URLSearchParams(location.search).get("char")||"c1").toLowerCase();
    const baseId=getCharacterId();
    if(requested!==baseId){
      const url=new URL(location.href);
      const selected=getSelectedCharacterId();
      url.searchParams.set("char",baseId);
      url.hash=characterFormHash(selected,baseId);
      history.replaceState(null,"",url);
    }
    const character=resolveCharacter(getSelectedCharacterId());

    if(!character)
      throw new Error(`Character "${charId}" was not found in data-character.json`);

    setupCharacter(character);
  }catch(error){
    console.error("Character loading error:",error);

    $("page-heading").textContent=
      "Mystical Legends Game - Character Not Found";

    $("character-name").textContent="Character Not Found";
    $("skillSidebar").style.display="none";
    $("characterStylesSection").style.display="none";
    $("characterTeamsSection").hidden=true;
  }
}

window.addEventListener("hashchange",()=>{
  if(!characterRoster)return;
  const character=resolveCharacter(getSelectedCharacterId());
  if(character)setupCharacter(character);
});
loadCharacter();
