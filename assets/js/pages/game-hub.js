const CHARACTER_JSON="/images/mlg-assets/data-character.json";

/*
Change these paths to your actual element icon files.
An empty path means that affinity will not be displayed.
*/
const AFFINITY_ICONS={
  Light:"/images/mlg-assets/Characters/c-roles/light.svg",
  Dark:"/images/mlg-assets/Characters/c-roles/shadow.svg",
  Fire:"/images/mlg-assets/Characters/c-roles/fire.svg",
  Water:"/images/mlg-assets/Characters/c-roles/water.svg",
  Wind:"/images/mlg-assets/Characters/c-roles/wind.svg",
  Earth:"/images/mlg-assets/Characters/c-roles/earth.svg"
};

const RARITY_ICONS={
  C:"/images/mlg-assets/Characters/rarity/c.svg",
  UN:"/images/mlg-assets/Characters/rarity/un.svg",
  R:"/images/mlg-assets/Characters/rarity/r.svg",
  SR:"/images/mlg-assets/Characters/rarity/sr.svg",
  SSR:"/images/mlg-assets/Characters/rarity/ssr.svg",
  UR:"/images/mlg-assets/Characters/rarity/ur.svg",
  LR:"/images/mlg-assets/Characters/rarity/lr.svg"
};

const ROLE_ICONS={
  Agent:"/images/mlg-assets/Characters/c-roles/agent.svg",
  Defense:"/images/mlg-assets/Characters/c-roles/defense.svg",
  Fighter:"/images/mlg-assets/Characters/c-roles/fighter.svg",
  Healer:"/images/mlg-assets/Characters/c-roles/healer.svg"
};

const characterLinks={
  c1:"/webpages/game-c?char=c1",
  c1b:"/webpages/game-c?char=c1#b",
  c2:"/webpages/game-c?char=c2",
  c3:"/webpages/game-c?char=c3",
  c4:"/webpages/game-c?char=c4",
  c5:"/webpages/game-c?char=c5",
  c6:"/webpages/game-c?char=c6",
  c7:"/webpages/game-c?char=c7",
  c8:"/webpages/game-c?char=c8",
  c9:"/webpages/game-c?char=c9",
  c10:"/webpages/game-c?char=c10",
  c11:"/webpages/game-c?char=c11",
  c12:"/webpages/game-c?char=c12",
  c13:"/webpages/game-c?char=c13",
  c14:"",
  c15:"",
  c16:"",
  c17:"/webpages/game-c?char=c17",
  c18:"/webpages/game-c?char=c18",
  c19:"",
  c20:"/webpages/game-c?char=c20",
  c20b:"/webpages/game-c?char=c20#b",
  c21:"",
  c22:""
};

let characterData={};
let characters=[];
const selectedForms={};

const selectedFilters={
  affinity:new Set(),
  rarity:new Set(),
  role:new Set(),
  affiliation:new Set(),
  species:new Set(),
  attributes:new Set(),
  specialty:new Set()
};

const grid=document.getElementById("characterGrid");
const resultCount=document.getElementById("characterResultCount");
const noResults=document.getElementById("characterNoResults");
const searchInput=document.getElementById("characterSearch");

const normalize=value=>String(value??"").toLowerCase().trim();
const array=value=>Array.isArray(value)?value:value?[value]:[];
const unique=values=>[...new Set(values.filter(Boolean))].sort((a,b)=>String(a).localeCompare(String(b)));
const rarityClass=value=>normalize(value).replace(/[^a-z0-9]/g,"");
const hasPath=value=>typeof value==="string"&&value.trim()!=="";

const escapeHTML=MLPage.escapeHTML;

function getFormattedName(character){
  if(character.formatted_name)return character.formatted_name;
  return `<b>${escapeHTML(character.name||character.nickname||"Unknown")}</b>`;
}

function getCharacterEvent(character){
  return character["character-event"]||"";
}

function getRoleIcon(role){
  if(hasPath(ROLE_ICONS[role]))return ROLE_ICONS[role];

  const character=characters.find(character=>
    array(character.role).some(value=>normalize(value)===normalize(role))&&
    hasPath(character.rarity_img)
  );

  return character?.rarity_img||"";
}

function characterMatchesFilter(character,type){
  const selected=selectedFilters[type];

  if(!selected.size)return true;

  const values=type==="rarity"
    ?[character.rarity]
    :array(character[type]);

  const normalizedValues=values.map(normalize);

  if(type==="affiliation"||type==="species"||type==="attributes"||type==="specialty"){
    return [...selected].every(selectedValue=>
      normalizedValues.includes(normalize(selectedValue))
    );
  }

  return [...selected].some(selectedValue=>
    normalizedValues.includes(normalize(selectedValue))
  );
}

function renderCharacters(){
  const query=normalize(searchInput.value);

  const matches=character=>{
    if(query){
      const searchable=[
        character.name,
        character.nickname,
        character.character_id,
        ...array(character.affinity),
        ...array(character.role),
        ...array(character.species),
        ...array(character.attributes),
        ...array(character.specialty),
        ...array(character.affiliation)
      ].map(normalize).join(" ");

      if(!searchable.includes(query))return false;
    }

    if(!characterMatchesFilter(character,"affinity"))return false;
    if(!characterMatchesFilter(character,"rarity"))return false;
    if(!characterMatchesFilter(character,"role"))return false;
    if(!characterMatchesFilter(character,"affiliation"))return false;
    if(!characterMatchesFilter(character,"species"))return false;
    if(!characterMatchesFilter(character,"attributes"))return false;
    if(!characterMatchesFilter(character,"specialty"))return false;

    return true;
  };
  const filtered=characters.filter(character=>!character.base_character).flatMap(original=>{
    const forms=characters.filter(character=>character.character_id===original.character_id||character.base_character===original.character_id);
    const selected=forms.find(character=>character.character_id===selectedForms[original.character_id])||original;
    const match=matches(selected)?selected:forms.find(matches);
    return match?[match]:[];
  });

  const markup=filtered.map(character=>{
    const rarity=rarityClass(character.rarity||"c");
    const event=getCharacterEvent(character);
    const laterRelease=/\blater\s+release\b/i.test(event);
    const id=character.character_id;

    const link=Object.prototype.hasOwnProperty.call(characterLinks,id)
      ?characterLinks[id]
      :`/webpages/game-c?char=${encodeURIComponent(id)}`;

    const profileImage=hasPath(character.profile_image)
      ?`<img class="avatar" loading="lazy" src="${escapeHTML(character.profile_image.trim())}" alt="">`
      :"";

    const roleImage=hasPath(character.rarity_img)
      ?`<img class="character-role" src="${escapeHTML(character.rarity_img.trim())}" alt="" onerror="this.remove()">`
      :"";

    const affinityImage=hasPath(character.affinity_img)
      ?`<img class="character-role character-affinity" src="${escapeHTML(character.affinity_img.trim())}" alt="${escapeHTML(array(character.affinity).join(', '))}" onerror="this.remove()">`
      :"";

    return `
      <div class="character-card rarity-${rarity}${laterRelease?' character-later-release':''}" data-character="${escapeHTML(id)}" data-link="${escapeHTML(link)}">
        ${profileImage}
        ${characters.some(candidate=>candidate.base_character===(character.base_character||id))?`<button type="button" class="character-form-switch" aria-label="Switch ${escapeHTML(character.nickname||character.name)} form" title="Switch Original / Alter"><img src="/assets/icons/switch-form.svg" alt="" width="22" height="22"></button>`:''}
        ${roleImage}
        ${affinityImage}
        <div class="character-name name-${rarity}">${getFormattedName(character)}</div>
        ${event}
      </div>
    `;
  }).join("");

  const template=document.createElement('template');
  template.innerHTML=markup;
  const existing=new Map([...grid.querySelectorAll('.character-card')].map(card=>[card.dataset.character,card]));
  let cursor=grid.firstElementChild;
  for(const fresh of [...template.content.children]){
    const card=existing.get(fresh.dataset.character)||fresh;
    if(card===cursor)cursor=cursor.nextElementSibling;
    else grid.insertBefore(card,cursor);
  }
  const visible=new Set(filtered.map(character=>character.character_id));
  for(const card of [...grid.children])if(!visible.has(card.dataset.character))card.remove();

  resultCount.textContent=`${filtered.length} Character${filtered.length===1?"":"s"}`;
  noResults.classList.toggle("show",filtered.length===0);

  grid.querySelectorAll(".character-card").forEach(card=>{
    if(card.dataset.bound)return;
    card.dataset.bound="true";
    const link=card.dataset.link;
    card.querySelector('.character-form-switch')?.addEventListener('click',async event=>{
      event.stopPropagation();
      const id=card.dataset.character,base=characterData[id]?.base_character||id;
      const forms=characters.filter(character=>character.character_id===base||character.base_character===base);
      const next=forms[(forms.findIndex(character=>character.character_id===id)+1)%forms.length];
      const button=event.currentTarget;
      if(button.disabled)return;
      button.disabled=true;
      try{
        await Promise.all([next.profile_image,next.rarity_img,next.affinity_img].filter(hasPath).map(src=>new Promise(resolve=>{
          const image=new Image();
          image.onload=image.onerror=resolve;
          image.src=src.trim();
          if(image.complete)resolve();
        })));
        selectedForms[base]=next.character_id;
        renderCharacters();
      }finally{button.disabled=false;}
    });

    if(!link){
      card.classList.add("character-card-disabled");
      return;
    }

    card.addEventListener("click",()=>{
      window.location.href=link;
    });
  });

  renderActiveFilters();
}

function createAffinityFilters(){
  const available=new Set(
    characters.flatMap(character=>array(character.affinity))
  );

  const affinities=Object.keys(AFFINITY_ICONS).filter(affinity=>
    available.has(affinity)
  );

  document.getElementById("affinityFilters").innerHTML=affinities.map(affinity=>{
    const icon=AFFINITY_ICONS[affinity];

    if(!hasPath(icon))return "";

    return `
      <button
        type="button"
        class="filter-icon-button affinity-icon affinity-${normalize(affinity)}"
        data-type="affinity"
        data-value="${escapeHTML(affinity)}"
        title="${escapeHTML(affinity)}"
        aria-label="${escapeHTML(affinity)}"
      >
        <img src="${escapeHTML(icon.trim())}" alt="" onerror="this.closest('.filter-icon-button').remove()">
      </button>
    `;
  }).join("");
}

function createRarityFilters(){
  const rarityOrder=["C","UN","R","SR","SSR","UR","LR"];
  const available=unique(characters.map(character=>character.rarity));

  const rarities=[
    ...rarityOrder.filter(rarity=>available.includes(rarity)),
    ...available.filter(rarity=>!rarityOrder.includes(rarity))
  ];

  document.getElementById("rarityFilters").innerHTML=rarities.map(rarity=>{
    const icon=RARITY_ICONS[rarity]||"";

    return `
      <button
        type="button"
        class="filter-icon-button rarity-icon rarity-icon-${normalize(rarity)}"
        data-type="rarity"
        data-value="${escapeHTML(rarity)}"
        title="${escapeHTML(rarity)}"
        aria-label="${escapeHTML(rarity)}"
      >
        ${hasPath(icon)
          ?`<img src="${escapeHTML(icon.trim())}" alt="" onerror="this.style.display='none';this.nextElementSibling.style.display='flex'">`
          :""
        }
        <span class="rarity-text-fallback"${hasPath(icon)?' style="display:none"':""}>${escapeHTML(rarity)}</span>
      </button>
    `;
  }).join("");
}

function createRoleFilters(){
  const roles=unique(
    characters.flatMap(character=>array(character.role))
  );

  document.getElementById("roleFilters").innerHTML=roles.map(role=>{
    const icon=getRoleIcon(role);

    if(!hasPath(icon))return "";

    return `
      <button
        type="button"
        class="filter-icon-button role-icon"
        data-type="role"
        data-value="${escapeHTML(role)}"
        title="${escapeHTML(role)}"
        aria-label="${escapeHTML(role)}"
      >
        <img src="${escapeHTML(icon.trim())}" alt="" onerror="this.closest('.filter-icon-button').remove()">
      </button>
    `;
  }).join("");
}

function createAffiliationDropdown(){
  const affiliations=unique(characters.flatMap(character=>array(character.affiliation)));
  const species=unique(characters.flatMap(character=>array(character.species)));
  const attributes=unique(characters.flatMap(character=>array(character.attributes)));
  const specialty=unique(characters.flatMap(character=>array(character.specialty)));
  const container=document.getElementById("affiliationOptions");

  const createOptions=(type,values)=>values.map(value=>`
    <button
      type="button"
      class="filter-dropdown-option"
      data-type="${escapeHTML(type)}"
      data-value="${escapeHTML(value)}"
    >
      <span class="dropdown-check">✓</span>
      <span>${escapeHTML(value)}</span>
    </button>
  `).join("");

  container.innerHTML=`
    <div class="filter-dropdown-group-title">Affiliation</div>
    ${createOptions("affiliation",affiliations)}
    <div class="filter-dropdown-group-title">Species</div>
    ${createOptions("species",species)}
    <div class="filter-dropdown-group-title">Attributes</div>
    ${createOptions("attributes",attributes)}
    <div class="filter-dropdown-group-title">Specialty</div>
    ${createOptions("specialty",specialty)}
  `;
}

function toggleFilter(type,value){
  if(!selectedFilters[type])return;

  if(selectedFilters[type].has(value)){
    selectedFilters[type].delete(value);
  }else{
    selectedFilters[type].add(value);
  }

  syncFilterButtons();
  renderCharacters();
}

function syncFilterButtons(){
  document.querySelectorAll("[data-type][data-value]").forEach(button=>{
    const type=button.dataset.type;
    const value=button.dataset.value;

    if(!selectedFilters[type])return;

    button.classList.toggle(
      "selected",
      selectedFilters[type].has(value)
    );
  });

  document.querySelectorAll(".filter-dropdown").forEach(dropdown=>{
    const count=selectedFilters.affiliation.size+selectedFilters.species.size+selectedFilters.attributes.size+selectedFilters.specialty.size;

    dropdown.querySelector(".filter-dropdown-label").textContent=
      count?`Affiliation (${count})`:"Affiliation";
  });
}

function renderActiveFilters(){
  const container=document.getElementById("activeFilters");
  const filters=[];

  Object.entries(selectedFilters).forEach(([type,set])=>{
    set.forEach(value=>{
      filters.push(`
        <button
          type="button"
          class="active-filter-tag"
          data-remove-type="${escapeHTML(type)}"
          data-remove-value="${escapeHTML(value)}"
        >
          <span>${escapeHTML(value)}</span>
          <b>×</b>
        </button>
      `);
    });
  });

  container.innerHTML=filters.join("");
  container.classList.toggle("show",filters.length>0);
}

function resetFilters(){
  Object.values(selectedFilters).forEach(set=>set.clear());

  searchInput.value="";

  document.querySelectorAll(".filter-dropdown-search").forEach(input=>{
    input.value="";
    filterDropdownOptions(input);
  });

  syncFilterButtons();
  renderCharacters();
}

function filterDropdownOptions(input){
  const query=normalize(input.value);
  const dropdown=input.closest(".filter-dropdown");

  dropdown.querySelectorAll(".filter-dropdown-option").forEach(option=>{
    option.hidden=!normalize(option.dataset.value).includes(query);
  });
}

const mobileFilterLayout=window.matchMedia('(max-width: 640px)');
const hubAdvancedFilters=document.getElementById('hubAdvancedFilters');
function syncMobileFilters(){hubAdvancedFilters.open=!mobileFilterLayout.matches;}
syncMobileFilters();
mobileFilterLayout.addEventListener('change',syncMobileFilters);

function setupDropdowns(){
  document.querySelectorAll(".filter-dropdown-button").forEach(button=>{
    button.addEventListener("click",event=>{
      event.preventDefault();
      event.stopPropagation();

      const dropdown=button.closest(".filter-dropdown");
      const shouldOpen=!dropdown.classList.contains("open");

      document.querySelectorAll(".filter-dropdown").forEach(item=>{
        if(item!==dropdown){item.classList.remove("open");item.querySelector(".filter-dropdown-button")?.setAttribute("aria-expanded","false");}
      });

      dropdown.classList.toggle("open",shouldOpen);
      button.setAttribute("aria-expanded",String(shouldOpen));

    });
  });

  document.querySelectorAll(".filter-dropdown-menu").forEach(menu=>{
    menu.addEventListener("click",event=>{
      const option=event.target.closest(".filter-dropdown-option");

      if(option){
        event.preventDefault();
        toggleFilter(option.dataset.type,option.dataset.value);
      }

      event.stopPropagation();
    });
  });

  document.querySelectorAll(".filter-dropdown-search").forEach(input=>{
    input.addEventListener("input",()=>{
      filterDropdownOptions(input);
    });

    input.addEventListener("click",event=>{
      event.stopPropagation();
    });
  });

  document.addEventListener("click",()=>{
    document.querySelectorAll(".filter-dropdown").forEach(dropdown=>{
      dropdown.classList.remove("open");
      dropdown.querySelector(".filter-dropdown-button")?.setAttribute("aria-expanded","false");
    });
  });
}

function setupFilterEvents(){
  document.getElementById("char").addEventListener("click",event=>{
    const filterButton=event.target.closest(".filter-icon-button[data-type][data-value]");

    if(filterButton){
      event.preventDefault();
      event.stopPropagation();

      toggleFilter(
        filterButton.dataset.type,
        filterButton.dataset.value
      );

      return;
    }

    const removeButton=event.target.closest("[data-remove-type][data-remove-value]");

    if(removeButton){
      event.preventDefault();

      const type=removeButton.dataset.removeType;
      const value=removeButton.dataset.removeValue;

      if(selectedFilters[type]){
        selectedFilters[type].delete(value);
      }

      syncFilterButtons();
      renderCharacters();
    }
  });

  searchInput.addEventListener("input",renderCharacters);

  document.getElementById("clearCharacterSearch").addEventListener("click",()=>{
    searchInput.value="";
    searchInput.focus();
    renderCharacters();
  });

  document.getElementById("clearCharacterFilters").addEventListener("click",resetFilters);
  document.getElementById("noResultsReset").addEventListener("click",resetFilters);
}

function parseCharacterId(id){
  const match=String(id).match(/^c(\d+)([a-z]*)$/i);

  if(!match)return null;

  return {
    number:parseInt(match[1],10),
    variant:match[2].toLowerCase()
  };
}

function compareCharacterIds(a,b){
  const aId=parseCharacterId(a.character_id);
  const bId=parseCharacterId(b.character_id);

  if(!aId&&!bId)return a.character_id.localeCompare(b.character_id);
  if(!aId)return 1;
  if(!bId)return -1;

  if(aId.number!==bId.number)return aId.number-bId.number;

  if(aId.variant===bId.variant)return 0;
  if(!aId.variant)return -1;
  if(!bId.variant)return 1;

  return aId.variant.localeCompare(bId.variant);
}

async function loadCharacters(){
  try{
    const response=await fetch(CHARACTER_JSON,{cache:"no-store"});

    if(!response.ok){
      throw new Error(`HTTP ${response.status}`);
    }

    characterData=await response.json();
    if(!characterData || typeof characterData!=="object" || Array.isArray(characterData))throw new Error("Invalid character data");

    characters=Object.entries(characterData)
      .filter(([id,data])=>
        /^c\d+[a-z]*$/i.test(id)&&
        data&&
        typeof data==="object"
      )
      .map(([character_id,data])=>({
        ...(characterData[data.base_character]||{}),
        character_id,
        ...data
      }))
      .sort(compareCharacterIds);

    createAffinityFilters();
    createRarityFilters();
    createRoleFilters();

    createAffiliationDropdown();

    setupDropdowns();
    setupFilterEvents();
    syncFilterButtons();
    renderCharacters();

  }catch(error){
    console.error("Unable to load character data:",error);

    grid.innerHTML=`
      <div class="character-load-error">
        <div></div>
        <strong>Character data could not be loaded.</strong>
        <span>${escapeHTML(error.message)}</span>
      </div>
    `;

    resultCount.textContent="Character data unavailable";
    const retry=document.createElement('button');retry.type='button';retry.className='fantasy-button';retry.textContent='Retry loading characters';retry.onclick=()=>{grid.textContent='Loading characters…';loadCharacters();};grid.append(retry);
  }
}

loadCharacters();
