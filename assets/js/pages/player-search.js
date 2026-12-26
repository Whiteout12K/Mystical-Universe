let loggedInUsername="",currentUserData={},accountStyleDatabase={},allUsers=[],usersLoaded=false,usersError=false;

async function loadJSON(path){
 try{
  const r=await fetch(path,{cache:"no-cache"});
  if(!r.ok)throw Error(`HTTP ${r.status}`);
  return await r.json();
 }catch(e){
  console.error(`Could not load ${path}:`,e);
  return{};
 }
}

async function loadAccountStyleDatabase(){
 accountStyleDatabase=await loadJSON("/images/mlg-assets/account-styles.json");
}

const normalizeAssetPath=MLPage.assetPath;

function getAccountStyleAsset(section,key){
 const s=accountStyleDatabase?.[section];
 return s&&typeof s==="object"&&Object.prototype.hasOwnProperty.call(s,key)?normalizeAssetPath(s[key]):"";
}

function getAvatarImage(id){return getAccountStyleAsset("avatar",`img_${id}`)}
function getAvatarFrame(id){return getAccountStyleAsset("avatar",`frame_${id}`)}

async function loadCurrentUser(){
 try{
  const {loadPlayerSession,loadPlayerProfile}=await import("/assets/js/player-data.js");
  const me=await loadPlayerSession();
  loggedInUsername=me?.username||me?.user?.username||"";

  if(!loggedInUsername){
   renderViewer();
   loadAllUsers();
   return;
  }

  const result=await loadPlayerProfile(loggedInUsername);
  if(result){
   currentUserData=result?.data&&typeof result.data==="object"?result.data:{};
   loggedInUsername=result?.username||loggedInUsername;
  }

  renderViewer();
  loadAllUsers();
 }catch(e){
  console.error("Profile Viewer loading error:",e);
  loggedInUsername="";
  currentUserData={};
  renderViewer();
  loadAllUsers();
 }
}

async function loadAllUsers(){
 try{
  const r=await fetch("/api/search",{cache:"no-cache"});

  if(!r.ok)throw Error(`User database HTTP ${r.status}`);

  const result=await r.json();

  allUsers=(Array.isArray(result?.users)?result.users:[])
   .filter(user=>user&&user.username)
   .map(user=>({
    username:String(user.username),
    avatar:num(user.avatar,1),
    avatar_frame:num(user.avatar_frame,1)
   }));

  usersLoaded=true;
  usersError=false;
  if(document.activeElement?.id==="username-search")handleSearch();
 }catch(e){
  console.error("User database loading error:",e);
  allUsers=[];
  usersLoaded=false;
  usersError=true;
  if(document.activeElement?.id==="username-search")handleSearch();
 }
}

function renderViewer(){
 document.getElementById("app").innerHTML=`
 <main class="profile-viewer">
  <header class="viewer-header">
   <a class="viewer-back" href="/webpages/game-hub.html">← ML Game</a>
   <h1 class="viewer-title">Player Profiles</h1>
   <p class="viewer-subtitle">Find a player to view their characters, equipment, and progress.</p>
  </header>
  <section class="search-section">
   <label class="search-label" for="username-search">Search by username</label>
   <div class="search-wrap">
    <input id="username-search" class="search-input" type="text" placeholder="Enter a username..." autocomplete="off" spellcheck="false" maxlength="32">
    <div id="search-results" class="search-results" aria-live="polite"></div>
   </div>
  </section>
  ${loggedInUsername?`<section>${createProfilePreview()}</section>`:""}
 </main>`;

 const input=document.getElementById("username-search");

 input.addEventListener("input",handleSearch);

 input.addEventListener("keydown",e=>{
  if(e.key==="Escape")closeSearch();
  if(e.key==="Enter"){
   const first=document.querySelector(".search-result");
   if(first){e.preventDefault();first.click();}
  }
 });
}

function createProfilePreview(){
 const d=currentUserData||{};
 const avatar=getAvatarImage(num(d.avatar,1));
 const frame=getAvatarFrame(num(d.avatar_frame,1));
 const background=getAccountStyleAsset("background",`img_${num(d.bg,1)}`);

 return`
 <a class="profile-box" href="/webpages/apps/view?username=${encodeURIComponent(loggedInUsername)}" aria-label="View ${escapeAttribute(loggedInUsername)} profile">
  ${background?`<img class="profile-box-banner" src="${escapeAttribute(background)}" alt="" aria-hidden="true">`:""}
  <div class="profile-box-inner">
   <div class="profile-heading">
    <div class="avatar-wrap">
     <div class="avatar">
      <span class="avatar-fallback" aria-hidden="true">${escapeHtml(loggedInUsername.charAt(0).toUpperCase())}</span>
      ${avatar?`<img class="profile-avatar-image" src="${escapeAttribute(avatar)}" alt="" onerror="this.remove()">`:""}
      ${frame?`<img class="profile-avatar-frame" src="${escapeAttribute(frame)}" alt="" aria-hidden="true" onerror="this.style.display='none'">`:""}
     </div>
    </div>
    <div class="profile-info">
     <p class="profile-kicker">Your profile</p>
     <h2 class="profile-name">${escapeHtml(loggedInUsername)}</h2>
     <div class="rank">Adventure Rank ${num(d.ar_level,1)}</div>
    </div>
    <span class="profile-arrow" aria-hidden="true">›</span>
   </div>
  </div>
 </a>`;
}

function createSearchAvatar(user){
 const avatar=getAvatarImage(num(user.avatar,1));
 const frame=getAvatarFrame(num(user.avatar_frame,1));
 const fallback=escapeHtml(String(user.username).charAt(0).toUpperCase());

 return`
 <span class="search-result-avatar">
  <span class="avatar-fallback" aria-hidden="true">${fallback}</span>
  ${avatar?`<img class="search-result-avatar-image" src="${escapeAttribute(avatar)}" alt="" onerror="this.remove()">`:""}
  ${frame?`<img class="search-result-avatar-frame" src="${escapeAttribute(frame)}" alt="" aria-hidden="true" onerror="this.style.display='none'">`:""}
 </span>`;
}

function handleSearch(){
 const input=document.getElementById("username-search");
 const results=document.getElementById("search-results");

 if(!input||!results)return;

 const q=input.value.trim().toLowerCase();

 if(!q)return closeSearch();

 if(!usersLoaded){
  results.innerHTML=usersError?'<p class="search-message">Could not load players. Reload the page to try again.</p>':'<p class="search-message">Loading players…</p>';
  return;
 }

 const matches=allUsers
  .filter(user=>user.username.toLowerCase().startsWith(q))
  .slice(0,10);

 if(!matches.length){
  results.innerHTML=`<div class="search-message">No players found.</div>`;
  return;
 }

 results.innerHTML=matches.map(user=>`
  <a class="search-result" href="/webpages/apps/view?username=${encodeURIComponent(user.username)}">
   ${createSearchAvatar(user)}
   <span class="search-result-name">${escapeHtml(user.username)}</span>
   <span class="search-result-label" aria-hidden="true">View profile →</span>
  </a>
 `).join("");
}

function closeSearch(){
 const results=document.getElementById("search-results");

 if(results){
  results.innerHTML="";
 }
}

document.addEventListener("click",e=>{
 const section=document.querySelector(".search-section");

 if(section&&!section.contains(e.target))closeSearch();
});

const num=MLPage.number;

function escapeHtml(v){return MLPage.escapeHTML(String(v));}

const escapeAttribute=escapeHtml;

async function initializeViewer(){
 await loadAccountStyleDatabase();
 await loadCurrentUser();
}

initializeViewer();
