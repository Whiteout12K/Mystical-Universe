/* JScratch bindings for the shared Mystical Legends combat engine. */
let mlEffectCatalog=null,mlEffectLoading=null;
const mlEffectBindings=new Map(),mlEffectImages=new Map();
const {createCombat,effectCatalogPath,mlEffectNumber,mlStatKey,mlEffectPools}=MLCombat;
const mlEffectSprite=target=>typeof target==="string"?mlEffectBoundSprite(target):target;
const mlEffectVars=target=>typeof target==="string"?ENGINE.variables:target?.variables;
const mlEffectVar=(target,key)=>typeof target==="string"?mlLabel(target)+" "+key:key;
const {
    mlEffectId,mlEffectDefinition,mlEffectMap,mlEffectEntry,mlStacks,
    mlTeamBaseStat,mlCombatStat,mlEffectResource,mlActiveTeamStat,mlChangeEffectResource,
    mlClearStatus,mlApplyStatus,mlActionValue,mlLinkedTargets,
    mlEffectDamage,mlUpdateEffects,mlEffectTargets,mlEffectEvent:mlRunEffectEvent
}=createCombat({
    getCatalog:()=>mlEffectCatalog,
    getBaseStats:target=>typeof target==="string"?ML_GAME.final[target]?.stats:undefined,
    getVariables:mlEffectVars,variableKey:mlEffectVar,clock:()=>ENGINE.clock,
    goddessSource:target=>mlEnsureCharacterStats("c1")?"c1":target,
    position:mlEffectPosition,distance:mlEffectDistance,actors:mlEffectActors,team:mlEffectTeam,
    knockback:mlKnockback,partyAffinity:mlPartyAffinity
});

function mlLoadEffects(){
    if(mlEffectCatalog)return Promise.resolve(mlEffectCatalog);
    mlEffectLoading??=fetch(effectCatalogPath,{cache:"no-cache"}).then(response=>{
        if(!response.ok)throw new Error("Cannot load "+effectCatalogPath);
        return response.json();
    }).then(catalog=>mlEffectCatalog=catalog).catch(error=>{mlEffectLoading=null;throw error;});
    return mlEffectLoading;
}
function mlEffectTarget(value,c){
    let name=String(resolveValue(value,c)).trim();
    if(name.toLowerCase()==="active")name=String(ENGINE.variables.P1||mlTeamSlot("main 1"));
    const sprite=getContextSprite(name,c,false);
    if(sprite&&!sprite.isUI&&!sprite.deleted)return sprite;
    if(/^(?:c\d+[a-z]?|\d+)$/i.test(name)){
        const key=mlCharacterKey(name);return mlEnsureCharacterStats(key)?key:null;
    }
    return null;
}
function mlEffectOptions(value,c){
    const options=resolveValue(value,c);
    return options&&typeof options==="object"&&!Array.isArray(options)
        ?Object.fromEntries(Object.entries(options).map(([key,arg])=>[key,resolveValue(arg,c)])):{};
}
function mlEffectPosition(target){
    const sprite=mlEffectSprite(target);
    return sprite&&!sprite.deleted?getSpriteWorldGeometry(sprite):null;
}
function mlEffectDistance(first,second){
    const a=mlEffectPosition(first),b=mlEffectPosition(second);
    return a&&b?Math.hypot(a.x-b.x,a.y-b.y):Infinity;
}
function mlKnockback(target,source,distance){
    const sprite=mlEffectSprite(target),p=mlEffectPosition(target),origin=mlEffectPosition(source);
    if(!sprite||!p)return;
    const x=origin?p.x-origin.x:0,y=origin?p.y-origin.y:0,length=Math.hypot(x,y);
    const dest=worldPointForSprite(sprite,p.x+distance*(length?x/length:sprite.flipX),p.y+distance*(length?y/length:0));
    moveSpriteWithSolids(sprite,dest.x,dest.y);
}
function mlEffectTeam(target){return mlEffectVars(target)?.[mlEffectVar(target,"team")]??(typeof target==="string"?"party":"enemy");}
function mlEffectActors(){
    const targets=new Set([...Object.keys(ML_GAME.final),...mlEffectTargets.keys()]);
    const bodies=new Set([...targets].filter(target=>typeof target==="string").map(mlEffectBoundSprite));
    for(const sprite of getAllSprites())if(!sprite.isUI&&!bodies.has(sprite)&&sprite.variables.max_health!==undefined)targets.add(sprite);
    return [...targets].filter(target=>!target.deleted);
}
function mlPartyAffinity(){
    const library=ML_GAME.library;
    if(!library)return "";
    const counts=new Map(),team=mlActiveTeam();
    for(const id of [...team.main,...team.support]){
        if(!id)continue;
        const raw=library.stats.getCharacterInfo(library.dbs.character,id).affinity;
        for(const element of (Array.isArray(raw)?raw:[raw])){
            const key=String(element??"").toLowerCase();
            if(["fire","wind","earth","water"].includes(key))counts.set(key,(counts.get(key)??0)+1);
        }
    }
    return [...counts].sort((a,b)=>b[1]-a[1])[0]?.[0]??"";
}
function mlMoveAffected(target,sprite,x,y,c){
    if(!target||!sprite||!mlActionValue(target,"can_move"))return;
    const p=getSpriteWorldGeometry(sprite),step=spriteMotionToWorld(sprite,x,y);
    let dest={x:p.x+step.x,y:p.y+step.y};
    const mark=mlEffectEntry(target,"claw-mark"),origin=mark&&mlEffectPosition(mark.source);
    if(origin){
        const dx=dest.x-origin.x,dy=dest.y-origin.y,distance=Math.hypot(dx,dy);
        if(distance>10)dest={x:origin.x+dx*10/distance,y:origin.y+dy*10/distance};
    }
    const native=worldPointForSprite(sprite,dest.x,dest.y);
    moveSpriteWithSolids(sprite,native.x,native.y,c);
}
function mlEffectBarTarget(bar){
    const binding=mlEffectBindings.get(bar);return binding?mlEffectTarget(binding.target,binding.context):null;
}
function mlEffectBarBound(bar){return mlEffectBindings.has(bar);}
function mlEffectBarShields(bar){
    const target=mlEffectBarTarget(bar);
    const barrier=mlEffectEntry(target,"super-shield");
    return {
        shield:(mlEffectEntry(target,"shield")?.capacity??0)+(mlEffectEntry(target,"ultimate-shield")?.capacity??0),
        breakFraction:barrier?.initialCapacity>0?clamp(barrier.capacity/barrier.initialCapacity,0,1):0
    };
}
function mlEffectBoundSprite(target){
    for(const [bar,binding] of mlEffectBindings){
        if(!bar.deleted&&mlEffectBarTarget(bar)===target){
            const sprite=getContextSprite(binding.sprite,binding.context,false);
            if(sprite&&!sprite.deleted)return sprite;
        }
    }
    return null;
}
function mlEffectIconLayout(barWidth,barHeight,count){
    const size=Math.min(8.25,barWidth),gap=2,padding=4;
    const columns=Math.max(1,Math.floor((barWidth+gap)/(size+gap)));
    return Array.from({length:count},(_,i)=>({
        size,x:-barWidth/2+(i%columns)*(size+gap),y:-barHeight/2-padding-size-Math.floor(i/columns)*(size+gap)
    }));
}
function mlEffectIconOpacity(expires){
    const remaining=(expires-ENGINE.clock)/1000;
    if(remaining>=3)return 1;
    const elapsed=3-Math.max(0,remaining),progress=elapsed/3;
    const pulse=(1-Math.cos(elapsed*2*Math.PI))/2;
    return 1-.5*progress-(.2+.1*progress)*pulse;
}
function mlDrawEffectIcons(bar,context,scale){
    const target=mlEffectBarTarget(bar);
    const effects=[...mlEffectMap(target)?.values()??[]];
    if(!effects.length)return;
    const v=bar._uiSnapshot?.values;if(!v)return;
    const width=Math.max(1,Number(v.width)-2),height=Math.max(2,Number(v.height)||6);
    const unit=scale*bar.scale;
    const positions=mlEffectIconLayout(width,height,effects.length);
    const baseOpacity=context.globalAlpha;
    context.save();
    try{
        for(const [i,e] of effects.entries()){
            const path=typeof e.definition.icon==="string"?e.definition.icon.trim():"";
            if(path&&!mlEffectImages.has(path)){
                const asset=loadImageAsset(path);mlEffectImages.set(path,asset);asset.ready.catch(()=>{});
            }
            const image=mlEffectImages.get(path)?.image,{x,y,size}=positions[i];
            context.globalAlpha=baseOpacity*mlEffectIconOpacity(e.expires);
            if(image?.complete&&image.naturalWidth>0&&image.naturalHeight>0){
                const fit=size/Math.max(image.naturalWidth,image.naturalHeight),w=image.naturalWidth*fit,h=image.naturalHeight*fit;
                context.drawImage(image,(x+(size-w)/2)*unit,(y+(size-h)/2)*unit,w*unit,h*unit);
            }else{
                const words=String(e.definition.name??"").trim().split(/[\s-]+/);
                const initials=words.slice(0,2).map(word=>word[0]).join("").toUpperCase()||"?";
                context.fillStyle=e.definition.type==="Debuff"?"#803e4f":"#385c75";
                context.fillRect(x*unit,y*unit,size*unit,size*unit);
                uiDrawText(context,initials,(x+size/2)*unit,(y+size/2)*unit,{size:size*.52*unit,outline:0,shadow:false,glyphCenter:true});
            }
            if(e.stacks>1)uiDrawText(context,String(e.stacks),(x+size)*unit,(y+size*.82)*unit,{size:size*.45*unit,align:"right",outline:.75*unit});
        }
    }finally{context.restore();}
}
function mlEffectEvent(target,event,options,c){
    const targets=Array.isArray(options.targets)?options.targets.map(value=>mlEffectTarget(value,c)).filter(Boolean):null;
    mlRunEffectEvent(target,event,options,targets);
}
function mlEffectSpriteOpacity(sprite){
    for(const [target,state] of mlEffectTargets){
        if(state.effects.get("stealth")?.hidden&&mlEffectSprite(target)===sprite)return .45;
    }
    return 1;
}
ENGINE.frameHooks.push(()=>{
    mlUpdateEffects();
    for(const [bar,binding] of mlEffectBindings)if(bar.deleted||binding.context?.clone?.deleted)mlEffectBindings.delete(bar);
});
ENGINE.resetHooks.push(()=>{mlEffectTargets.clear();mlEffectBindings.clear();});

// Read-only inspector snapshot. Read only loaded party stats so inspecting a
// character never initializes its stats or changes game variables.
function mlPartyStatsSnapshot(){
    const library=ML_GAME.library,team=mlActiveTeam();
    const slotList=[...team.main.slice(0,3).map((id,i)=>[id,"Main "+(i+1)]),...team.support.slice(0,1).map(id=>[id,"Support"])];
    const active=String(ENGINE.variables.P1||team.main[0]||"").toLowerCase();
    const members=[];
    const variableKeys=Object.keys(ENGINE.variables);
    for(const [id,slot] of slotList){
        if(id==null||id==="")continue;
        let key;try{key=mlCharacterKey(id);}catch{continue;}
        const record=ML_GAME.final[key];if(!record||!library)continue;
        const info=library.stats.getCharacterInfo(library.dbs.character,key);
        const prefix=mlLabel(key)+" ";
        const extra=variableKeys.filter(name=>name.startsWith(prefix)&&typeof ENGINE.variables[name]==="number")
            .map(name=>name.slice(prefix.length).replace(/^max_/,""))
            .filter(stat=>/^[a-z][a-z0-9_]{0,47}$/.test(stat)&&stat!=="level");
        for(const other of mlLinkedTargets(key)){
            for(const entry of mlEffectMap(other)?.values()??[]){
                for(const mod of entry.definition.stat_modifiers??[])extra.push(mlStatKey(mod.stat));
            }
        }
        const catalogKeys=library.stats.PARTY_STAT_KEYS;
        const keys=new Set([...catalogKeys,...[...Object.keys(record.stats),...extra.slice(0,80)]
            .filter(stat=>!/(?:_damage|_resistance)$/.test(stat))]);
        const base={},modified={},current={};
        for(const stat of keys){
            base[stat]=mlTeamBaseStat(key,stat);
            modified[stat]=mlCombatStat(key,stat);
            if(mlEffectPools.has(stat))current[stat]=mlEffectResource(key,stat);
        }
        const effects=[];
        for(const [effectId,entry] of mlEffectMap(key)??[]){
            if(entry.expires<=ENGINE.clock)continue;
            const def=entry.definition;
            effects.push({id:effectId,name:effectId==="shield-break"?"Shield Break":def.name,icon:def.icon??"",
                type:effectId==="shield-break"?"Debuff":def.type,stacks:entry.stacks,
                seconds:Number.isFinite(entry.expires)?Math.max(0,(entry.expires-ENGINE.clock)/1000):null,
                source:typeof entry.source==="string"?(ML_GAME.final[entry.source]?.name??mlLabel(entry.source)):entry.source?.name??""});
        }
        members.push({id:key,name:record.name,slot,level:record.level,portrait:info.profile_image??"",
            affinity:info.affinity??[],active:key===active,base,modified,current,effects});
    }
    return {state:!ENGINE.running?"stopped":ENGINE.paused?"paused":members.length?"live":"loading",members};
}
window.MLGame.ML.partyStatsSnapshot=mlPartyStatsSnapshot;
