// Data Blocks

let PLAYER={
    username:"",account:null,loggedIn:false,data:{},loaded:false,loading:null
};

const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const createDataBlock=(type,data={})=>{
    const b=createBlock(type,data);
    ENGINE.recordBlock(b);
    return b;
};

// Guests (signed out, chose "Continue as Guest" in js/player-gate.js) play from the
// data a new account starts with. It lives only in memory, so a refresh starts over.
const GUEST_ACCOUNT={mode:"guest",id:"guest",username:"Guest"};
let guestStartData=null,guestData=null;
async function loadGuestData(){
    if(guestData)return guestData;
    try{
        guestStartData??=import("/data/player-registration.mjs").then(m=>m.createInitialData());
        guestData=JSON.parse(JSON.stringify(await guestStartData));
    }catch(error){
        // Outside the website (other JScratch projects) there is no starter data.
        console.warn("New-player data is unavailable. The guest starts empty.",error);
        guestData={};
    }
    return guestData;
}
const isGuest=()=>window.MLGameGuest===true&&!PlayerStore.localAccount();

let playerLoadRun=-1;
async function _loadPlayerData(c=createScriptContext()){
    if(PLAYER.loading&&playerLoadRun===c.runId)return PLAYER.loading;
    playerLoadRun=c.runId;
    const load=(async()=>{
        const snapshot={username:"",account:null,loggedIn:false,data:{},loaded:true,loading:null};
        try{
            const cached=PlayerStore.localAccount();
            if(cached)Object.assign(snapshot,{account:cached,username:cached.username,loggedIn:true,data:PlayerStore.record(cached)?.data??{}});
            if(!PlayerStore.isSignedOut()){
                const cloud=await fetchPlayerSave(c);
                if(!contextActive(c))return snapshot;
                const online=PlayerStore.activateCloud(cloud);
                if(online){
                    const {account,saved}=online;
                    Object.assign(snapshot,{account,username:account.username,loggedIn:true,data:saved.data});
                }
            }
        }catch(error){
            if(contextActive(c)&&snapshot.account)console.warn("D1 is unavailable. Using the browser save.",error);
        }
        if(!snapshot.account&&isGuest()){
            const data=await loadGuestData();
            Object.assign(snapshot,{account:GUEST_ACCOUNT,username:GUEST_ACCOUNT.username,loggedIn:false,guest:true,data});
        }
        if(contextActive(c)){PLAYER=snapshot;ensureSavedActiveTeam();}
        return snapshot;
    })();
    PLAYER.loading=load;
    try{return await load;}finally{if(PLAYER.loading===load)PLAYER.loading=null;}
}
function fetchPlayerSave(c){
    return runtimeFetchJson("/api/save",{cache:"no-store"},c,2500);
}

const refreshPlayerOnReturn=()=>{
    if(PLAYER.loaded&&ENGINE.running){
        void _loadPlayerData(createScriptContext());
    }
};
window.addEventListener("focus",refreshPlayerOnReturn);
window.addEventListener("online",refreshPlayerOnReturn);

registerBlock("loadPlayerData",async(b,c)=>{await _loadPlayerData(c);});

function activePlayer(){
    const account=PLAYER.account;
    if(PLAYER.loaded&&PLAYER.guest&&account===GUEST_ACCOUNT)return isGuest()?account:null;
    if(!PLAYER.loaded||!PLAYER.loggedIn||!account)return null;
    const active=PlayerStore.localAccount();
    if(active?.id!==account.id||active.mode!==account.mode)return null;
    return account;
}

function syncPlayerRecord(){
    try{
        const account=activePlayer();
        if(account&&account!==GUEST_ACCOUNT)PLAYER.data=PlayerStore.record(account)?.data??PLAYER.data;
        return account;
    }catch(error){
        console.warn("Unable to read player save:",error);
        return null;
    }
}

registerReporter("getUsername",()=>syncPlayerRecord()?PLAYER.username:"");
registerReporter("getLoggedIn",()=>{const account=syncPlayerRecord();return Boolean(account)&&account!==GUEST_ACCOUNT;});

registerReporter("getData",(b,c)=>{
    if(!syncPlayerRecord())return 0;
    const key=resolveValue(b.key,c);
    if(key==null||key==="")return formatDataResult(PLAYER.data);
    const v=getNestedData(PLAYER.data,String(key).trim());
    return v==null?0:formatDataResult(v);
});

function formatDataResult(v){
    if(v==null)return 0;
    if(typeof v==="string"||typeof v==="boolean")return v;
    if(typeof v==="number")return Number.isFinite(v)?v:0;
    if(typeof v==="object"){
        try{return JSON.stringify(v);}
        catch(e){console.error("Unable to format data value:",e);return 0;}
    }
    return String(v);
}

function parseDataValue(v){
    if(v==null)return null;
    if(typeof v==="number")return Number.isFinite(v)?v:0;
    if(typeof v==="boolean")return v;
    if(typeof v==="object"){
        try{return JSON.parse(JSON.stringify(v));}
        catch(e){console.error("Unable to serialize data value:",e);return null;}
    }
    if(typeof v==="string"){
        const s=v.trim();
        if((s[0]==="{"&&s.at(-1)==="}")||(s[0]==="["&&s.at(-1)==="]"))
            try{return JSON.parse(s)}catch{}
        return v;
    }
    return String(v);
}

function parseDataPath(path){
    return String(path)
        .replace(/\[["']?([^"'[\]]+)["']?\]/g,".$1")
        .split(".").map(v=>v.trim()).filter(Boolean);
}

function getNestedData(data,path){
    if(!data||typeof data!=="object")return undefined;

    const parts=parseDataPath(path);
    if(!parts.length)return data;

    let v=data;

    for(const p of parts){
        if(v==null)return undefined;

        if(Array.isArray(v)){
            const i=Number(p);
            if(!Number.isInteger(i)||i<0||i>=v.length)return undefined;
            v=v[i];
        }else{
            if(typeof v!=="object"||!own(v,p))return undefined;
            v=v[p];
        }
    }

    return v;
}

function setNestedData(data,path,value){
    const parts=parseDataPath(path);
    if(!parts.length)return;
    if(parts.some(k=>["__proto__","prototype","constructor"].includes(k)))throw new Error("Unsafe data path");

    let v=data;
    for(let i=0;i<parts.length-1;i++){
        const k=parts[i],next=parts[i+1];
        if(v[k]==null||typeof v[k]!=="object")
            v[k]=/^\d+$/.test(next)?[]:{};
        v=v[k];
    }
    v[parts.at(-1)]=value;
}

function savePlayerChange(block, change){
    const account=activePlayer();
    if(!account){
        console.warn("Sign in and load player data before saving.");
        return false;
    }
    const path=String(block.data).trim();
    if(!parseDataPath(path).length)throw new Error("A player data name is required.");
    if(account===GUEST_ACCOUNT){
        // Guest changes last for this visit only and are never stored.
        setNestedData(PLAYER.data,path,change(getNestedData(PLAYER.data,path)));
        return true;
    }
    const saved=PlayerStore.record(account);
    const data=JSON.parse(JSON.stringify(saved?.data??PLAYER.data));
    setNestedData(data,path,change(getNestedData(data,path)));
    PLAYER.data=PlayerStore.stage(account,data,saved).data;
    return true;
}

// For each run, order mutations and uploads across all its scripts.
const playerWriteQueues=new Map();
function queuePlayerWrite(c,handler){
    const account=activePlayer();
    const previous=playerWriteQueues.get(c.runId)||Promise.resolve();
    const pending=previous.catch(()=>{}).then(()=>{
        if(!contextActive(c))return false;
        const current=activePlayer();
        if(current?.mode!==account?.mode||current?.id!==account?.id)return false;
        return handler();
    });
    playerWriteQueues.set(c.runId,pending);
    return pending.finally(()=>{if(playerWriteQueues.get(c.runId)===pending)playerWriteQueues.delete(c.runId);});
}

function registerPlayerWrite(type,handler){
    registerBlock(type,(b,c)=>{
        const data={...b,data:resolveValue(b.data,c)};
        if("value" in b)data.value=resolveValue(b.value,c);
        if("amount" in b)data.amount=resolveValue(b.amount,c);
        return queuePlayerWrite(c,()=>handler(data,c));
    });
}

registerPlayerWrite("updateData",b=>savePlayerChange(b,()=>parseDataValue(b.value)));

registerPlayerWrite("changeDataBy",b=>savePlayerChange(b,previous=>{
    const amount=Number(b.amount);
    if(!Number.isFinite(amount))throw new Error("The player data increment must be a number.");
    const current=Number(previous);
    return (Number.isFinite(current)?current:0)+amount;
}));

function addPlayerDataField(path,value){
    const account=activePlayer();
    if(!account)return false;
    if(account===GUEST_ACCOUNT)return PlayerStore.addMissingField(PLAYER.data,path,value);
    const saved=PlayerStore.record(account);
    const data=JSON.parse(JSON.stringify(saved?.data??PLAYER.data));
    if(!PlayerStore.addMissingField(data,path,value))return false;
    PLAYER.data=PlayerStore.stage(account,data,saved).data;
    return true;
}

// Every save has an active team (3 main + 1 support). Older local, D1 and guest saves get the default,
// staged into the browser save so the next save-to-D1 stores it too.
const DEFAULT_ACTIVE_TEAM={main:["c1","c2","c10"],support:["c3"]};
function ensureSavedActiveTeam(){
    const team=PLAYER.data?.active_team;
    if(team&&typeof team==="object"&&Array.isArray(team.main)&&Array.isArray(team.support))return false;
    try{return addPlayerDataField("active_team",JSON.parse(JSON.stringify(DEFAULT_ACTIVE_TEAM)));}
    catch(error){console.warn("Could not add the default active team:",error);return false;}
}

async function uploadPlayerSave(c){
    try{
        const account=activePlayer();
        if(!account)throw new Error("Sign in and load player data before uploading.");
        if(account===GUEST_ACCOUNT)throw new Error("Guests have no save. Create an account to save progress.");
        const isLocal=account.mode==="local";
        const cloud=await fetchPlayerSave(c);
        if(!contextActive(c))return false;
        const current=activePlayer();
        if(current?.id!==account.id||current.mode!==account.mode)return false;
        if(!PlayerStore.matchesCloud(account,cloud)){
            throw new Error("Sign in to the matching website account on this server first.");
        }
        const cloudAccount=PlayerStore.cloudAccount(cloud);
        const saved=PlayerStore.acceptCloud(cloud,account);
        if(saved.revision!==cloud.revision){
            throw new Error("D1 and this browser changed the same save field. Your browser copy was kept.");
        }
        if(!saved.dirty)return true;
        const response=await runtimeFetchJson("/api/save",{
            method:"POST",cache:"no-store",headers:{"Content-Type":"application/json"},
            body:PlayerStore.uploadBody(cloudAccount,saved)
        },c);
        if(!response.success)throw new Error(response.error||"D1 rejected the save.");
        if(contextActive(c))PlayerStore.markUploaded(account,saved,response.revision,
            isLocal?cloudAccount.id:undefined);
        return true;
    }catch(error){
        if(contextActive(c)){
            const message={
                "HTTP 401":"Sign in to the website again.",
                "HTTP 409":"D1 has a newer save. Your browser copy was kept.",
                "HTTP 503":"D1 is unavailable on this server."
            }[error.message]??error.message;
            console.warn("Save to D1 failed. Your browser save is still available.",message);
        }
        return false;
    }
}

/* Data Block Creation */

function loadPlayerData(){return createDataBlock("loadPlayerData");}
function getUsername(){return createReporter("getUsername",{});}
function getLoggedIn(){return createReporter("getLoggedIn",{});}
function getData(key){return createReporter("getData",{key});}
function updateData(data,value){return createDataBlock("updateData",{data,value});}
function changeDataBy(data,amount){return createDataBlock("changeDataBy",{data,amount});}
function refreshPlayerData(){return createDataBlock("loadPlayerData");}
/* ML GAME SPECIFIC: active team and character stats (Mystical Legends website only).
   Final stats come from /data/character-stats.mjs — the same calculator as the Character Stats page —
   using data-character.json, the equipment databases, and each character's saved level and equipment. */
const ML_GAME={final:Object.create(null),library:null,loading:null};
const ML_TEAM_SLOTS={"main 1":["main",0],"main 2":["main",1],"main 3":["main",2],"support 1":["support",0],"support":["support",0]};
// "C1", "c1" and 1 all mean c1; alter forms keep their letter ("C20b").
function mlCharacterKey(value){
    const text=String(value??"").trim().toLowerCase();
    if(/^\d+$/.test(text))return "c"+text;
    if(!/^c\d+[a-z]?$/.test(text))throw new Error("Character must look like C1, C2 or C20b: "+value);
    return text;
}
const mlLabel=key=>"C"+key.slice(1); // Variable prefix, e.g. "C1 health".
const mlGameStatModule=()=>ML_GAME.library?.stats??import("/data/character-stats.mjs");
async function mlGameLibrary(){
    if(ML_GAME.library)return ML_GAME.library;
    ML_GAME.loading??=(async()=>{
        const stats=await mlGameStatModule();
        const dbs=Object.fromEntries(await Promise.all(Object.entries(stats.DATA_PATHS).map(async([key,path])=>{
            const response=await fetch(path,{cache:"no-store"});if(!response.ok)throw new Error("Cannot load "+path);return [key,await response.json()];
        })));
        return ML_GAME.library={stats,dbs};
    })().catch(error=>{ML_GAME.loading=null;throw new Error("ML Game character data is unavailable: "+error.message);});
    return ML_GAME.loading;
}
// Calculates final stats, remembers them, and copies them into active variables ("C1 health", "C1 attack", …).
async function mlLoadCharacter(value,c){
    const key=mlCharacterKey(resolveValue(value,c)),library=await mlGameLibrary();
    if(!contextActive(c))return null;
    if(!PLAYER.loaded&&!PLAYER.guest)await _loadPlayerData(c);
    if(!contextActive(c))return null;
    const result=library.stats.computeCharacterStats(library.dbs,PLAYER.data||{},key);
    ML_GAME.final[key]=result;mlResetCharacter(key);
    return result;
}
function mlEnsureCharacterStats(key){
    const cached=ML_GAME.final[key];
    if(cached)return cached;
    const library=ML_GAME.library;
    if(!library||(!PLAYER.loaded&&!PLAYER.guest)||!library.stats.getCharacterInfo(library.dbs.character,key).name)return null;
    const result=library.stats.computeCharacterStats(library.dbs,PLAYER.data||{},key);
    ML_GAME.final[key]=result;
    return result;
}
function mlResetCharacter(key){
    const result=ML_GAME.final[key];if(!result)return false;const label=mlLabel(key);
    for(const [stat,value] of Object.entries(result.stats))ENGINE.variables[label+" "+stat]=value;
    ENGINE.variables[label+" level"]=result.level;ENGINE.variables[label+" name"]=result.name;
    return true;
}
function mlActiveTeam(){
    const team=PLAYER.data?.active_team;
    // The old starter lineup was automatically written into earlier saves.
    if(Array.isArray(team?.main)&&team.main.join(",")==="c1,c2,c3"&&Array.isArray(team.support)&&team.support.length===1&&team.support[0]==="c5"){
        return DEFAULT_ACTIVE_TEAM;
    }
    return {main:Array.isArray(team?.main)?team.main:DEFAULT_ACTIVE_TEAM.main,support:Array.isArray(team?.support)?team.support:DEFAULT_ACTIVE_TEAM.support};
}
function mlTeamSlot(slot){
    const place=ML_TEAM_SLOTS[String(slot??"").trim().toLowerCase()];if(!place)throw new Error('Team slot must be "main 1", "main 2", "main 3" or "support 1"');
    const value=mlActiveTeam()[place[0]][place[1]];if(value==null||value==="")return "";
    try{return mlLabel(mlCharacterKey(value));}catch{return "";}
}
ENGINE.resetHooks.push(()=>{ML_GAME.final=Object.create(null);});
window.MLGame.ML={
    // Tests and tools can supply the calculator and databases without fetching them.
    setLibrary(stats,dbs){ML_GAME.library={stats,dbs};ML_GAME.loading=null;},
    get final(){return ML_GAME.final;},team:mlActiveTeam,slot:mlTeamSlot,key:mlCharacterKey
};
