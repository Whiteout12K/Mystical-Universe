let characterDatabase={};

const rarityMap={c:"C",un:"UN",r:"R",sr:"SR",ssr:"SSR",ur:"UR",lr:"LR"};

async function loadJSON(path){
 const r=await fetch(path,{cache:"no-cache"});
 if(!r.ok)throw Error(`HTTP ${r.status}`);
 return r.json()
}

function getCharacterInfo(id){return MLPage.characterInfo(characterDatabase,id);}

function asset(path){return path?MLPage.assetPath(path):"";}

const esc=MLPage.escapeHTML;

function rarityClass(v){
 const n=Number(v);
 const r=Number.isFinite(n)
  ?({1:"c",2:"un",3:"r",4:"sr",5:"ssr",6:"ur",7:"lr"}[n]||"c")
  :String(v||"c").toLowerCase().replace(/[^a-z]/g,"");
 return rarityMap[r]?r:"c"
}

function rarityName(r){
 return rarityMap[r]||"C"
}

function renderLoggedOut(){
 document.querySelector(".character-section").innerHTML=`
  <h2 class="character-heading">Your Characters</h2>
  <div class="loading">Sign in to view your characters.</div>`
}

async function load(){
 try{
  const {loadPlayerSession,loadPlayerProfile}=await import("/assets/js/player-data.js");
  const meData=await loadPlayerSession();
  const username=String(meData?.username||meData?.user?.username||"").trim();
  if(!username)return renderLoggedOut();

  const[result,db]=await Promise.all([
   loadPlayerProfile(username),
   loadJSON("/images/mlg-assets/data-character.json")
  ]);

  if(!result)throw Error("Could not load player data");

  characterDatabase=db;

  const data=result?.data||result?.user?.data||{};
  const owned=Array.isArray(data.c_owned)?data.c_owned:[];

  const chars=owned.map((v,i)=>{
   if(!v)return"";

   const id=i+1;
   const key=`c${id}`;
   const info=getCharacterInfo(id);

   /*
    * RARITY COMES FROM THE DATABASE:
    * data.c1.rarity, data.c2.rarity, data.c3.rarity, etc.
    *
    * data-character.json is NOT used for rarity.
    */
   const characterData=data[key]&&typeof data[key]==="object"?data[key]:{};
   const rarity=rarityClass(characterData.rarity);

   const name=info.name||characterData.name||`Character ${id}`;
   const image=asset(info.profile_image||info.head_image||info.image||"");

   return`
    <a class="character-card ${rarity}" href="/webpages/apps/damage_test.html?username=${encodeURIComponent(username)}&c=${key}">
     <span class="rarity-label">${rarityName(rarity)}</span>
     <div class="character-art">
      ${image?`<img class="character-image" src="${esc(image)}" alt="${esc(name)}" loading="lazy">`:""}
     </div>
     <div class="character-info">
      <div class="character-name">${esc(name)}</div>
     </div>
    </a>`
  }).filter(Boolean);

  document.querySelector(".character-section").innerHTML=`
   <h2 class="character-heading">Your Characters</h2>
   ${chars.length
    ?`<div class="character-grid">${chars.join("")}</div>`
    :`<div class="loading">No owned characters found.</div>`}`
 }catch(e){
  console.error("Damage Test character loading error:",e);
  document.querySelector(".character-section").innerHTML=`
   <h2 class="character-heading">Your Characters</h2>
   <div class="error">Unable to load your characters.</div>`
 }
}

load();
