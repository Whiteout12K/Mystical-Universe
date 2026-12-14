import '../js/player-store.js';

const store=globalThis.PlayerStore;
const unsafe=new Set(['__proto__','prototype','constructor']);

export function playerDataKeys(data){
    const paths=[],pending=[[data,'']];
    while(pending.length){
        const [object,parent]=pending.pop();
        if(!object||typeof object!=='object')continue;
        for(const [key,value] of Object.entries(object)){
            if(!key||key!==key.trim()||/[.\[\]]/.test(key)||unsafe.has(key))continue;
            const path=parent?parent+'.'+key:key;
            paths.push(path);
            if(value&&typeof value==='object')pending.push([value,path]);
        }
    }
    return paths.sort((a,b)=>a.localeCompare(b,undefined,{numeric:true}));
}

function cachedPlayerRecord(){
    const account=store.localAccount();
    const save=account&&store.record(account);
    return {account,save};
}

export function cachedPlayerKeys(){
    const {account,save}=cachedPlayerRecord();
    return {account,save,keys:playerDataKeys(save?.data)};
}

export async function loadEditorPlayerSave(){
    try{
        if(store.isSignedOut())return null;
        const cached=cachedPlayerRecord();
        if(cached.save?.dirty)return cached.save;
        const response=await fetch('/api/save',{cache:'no-store',signal:AbortSignal.timeout(2500)});
        const profile=response.ok?await response.json():null;
        if(store.isSignedOut())return null;
        const current=cachedPlayerRecord();
        if(current.save?.dirty)return current.save;
        if(profile?.authenticated&&(!current.account||store.matchesCloud(current.account,profile))){
            return {data:profile.data};
        }
        return current.save??null;
    }catch{
        return store.isSignedOut()?null:cachedPlayerRecord().save??null;
    }
}
export async function loadPlayerKeys(){return playerDataKeys((await loadEditorPlayerSave())?.data);}
