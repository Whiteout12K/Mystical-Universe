/* JScratch bindings for the shared Mystical Legends combat engine. */
let mlEffectCatalog=null,mlEffectLoading=null;
const mlEffectBindings=new Map(),mlEffectImages=new Map();
const mlEnemies=new Map();
const ML_ENEMY_LIST="Active Enemies";
const ML_BOSS_BAR_WIDTH=240;
const ML_ENEMY_PATH="/images/mlg-assets/data-enemy.json";
let mlEnemyCatalog=null,mlEnemyCatalogLoading=null;
let mlEnemyTintCanvas;
const {createCombat,effectCatalogPath,mlEffectNumber,mlStatKey,mlEffectPools,scaleStat}=MLCombat;
let mlManaRegenAt=0;
const mlEffectSprite=target=>typeof target==="string"?mlEffectBoundSprite(target):target;
const mlEffectVars=target=>typeof target==="string"?ENGINE.variables:target?.variables;
const mlEffectVar=(target,key)=>typeof target==="string"?mlLabel(target)+" "+key:key;
const {
    mlEffectId,mlEffectDefinition,mlEffectMap,mlEffectEntry,mlStacks,
    mlTeamBaseStat,mlCombatStat,mlEffectResource,mlActiveTeamStat,mlChangeEffectResource,mlRestorePassiveMana,
    mlClearStatus,mlApplyStatus,mlActionValue,mlLinkedTargets,
    mlEffectDamage,mlUpdateEffects,mlEffectTargets,mlEffectEvent:mlRunEffectEvent
}=createCombat({
    getCatalog:()=>mlEffectCatalog,
    getBaseStats:target=>typeof target==="string"?ML_GAME.final[target]?.stats:mlEnemies.get(target)?.base,
    getVariables:mlEffectVars,variableKey:mlEffectVar,clock:()=>ENGINE.clock,
    goddessSource:target=>mlEnsureCharacterStats("c1")?"c1":target,
    position:mlEffectPosition,distance:mlEffectDistance,actors:mlEffectActors,team:mlEffectTeam,
    knockback:mlKnockback,partyAffinity:mlPartyAffinity,
    onDamage:mlShowDamageDealt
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
    const selection=resolveValue(value,c);
    if(selection&&typeof selection==="object"){
        if(typeof selection.sprite!=="string")return null;
        const enemy=getContextSprite(selection.sprite,c,false);
        return mlEnemies.has(enemy)&&!enemy.deleted?enemy:null;
    }
    let name=String(selection).trim();
    if(name.toLowerCase()==="active")name=String(ENGINE.variables["Active Character"]??(ENGINE.variables.P1||mlTeamSlot("main 1")));
    const sprite=getContextSprite(name,c,false);
    if(sprite&&!sprite.isUI&&!sprite.deleted)return sprite;
    if(/^(?:c\d+[a-z]?|\d+)$/i.test(name)){
        const key=mlCharacterKey(name);return mlEnsureCharacterStats(key)?key:null;
    }
    return null;
}
function mlSelectedActors(value,c){
    const selection=resolveValue(value,c);
    const group=typeof selection==="string"?selection.trim().toLowerCase():"";
    if(group==="all enemies")return mlLivingEnemySprites();
    if(["all party members","main party","support party"].includes(group)){
        const {main,support}=mlActiveTeam();
        const members=[...(group==="support party"?[]:main),...(group==="main party"?[]:support)];
        return [...new Set(members.map(member=>mlEffectTarget(member,c)).filter(Boolean))];
    }
    const actor=mlEffectTarget(selection,c);
    return actor?[actor]:[];
}
async function mlForEachSelectedActor(b,c){
    for(const actor of mlSelectedActors(b.group,c)){
        if(!contextActive(c))break;
        if(typeof actor==="object"&&!mlEnemyAlive(actor))continue;
        (c.mlActorStack??=[]).push(typeof actor==="string"?mlLabel(actor):mlEnemySpriteName(actor));
        try{await executeBlocks(b.blocks,c);}finally{c.mlActorStack.pop();}
    }
}
function mlEffectOptions(value,c){
    const options=resolveValue(value,c);
    return options&&typeof options==="object"&&!Array.isArray(options)
        ?Object.fromEntries(Object.entries(options).map(([key,arg])=>[key,resolveValue(arg,c)])):{};
}
function mlShowDamageDealt(target,amount,element,crit,secondaryElements){
    const body=mlEffectSprite(target);
    const enemy=mlEnemies.get(body);
    if(enemy&&amount>0)enemy.flashUntil=ENGINE.clock+150;
    if(body&&!body.deleted)uiSpawnDamageNumber(body,{
        amount,element,secondaryElements,size:14,crit,combat:true,
        bossBar:enemy?.mode==="boss"?enemy.bar:null
    });
}
function mlDealBlockHit(block,c,scaling=false){
    if(c)c.mlHitLanded=false;
    const targets=mlSelectedActors(block.target,c);
    if(!targets.length)return;
    const source=mlEffectTarget(block.source,c);
    const details=mlEffectOptions(block.details,c);
    if(Array.isArray(details.targets))details.targets=details.targets.map(value=>mlEffectTarget(value,c)).filter(Boolean);
    if(scaling){
        details.stat=resolveValue(block.stat,c);
        details.percent=resolveValue(block.percent,c);
        details.element=resolveValue(block.element,c);
        const kind=String(resolveValue(block.damageType,c)??"any").trim().toLowerCase();
        if(kind!=="any")details.skill=kind;
        if(["indirect","passive","periodic"].includes(kind))details.indirect=true;
        if(kind==="periodic")details.dot=true;
    }
    const raw=details.stat===undefined?mlEffectNumber(resolveValue(block.amount,c)):0;
    let total=0;
    for(const target of targets){
        const basis=details.basis==="target"?target:source??target;
        const amount=details.stat===undefined?raw:scaleStat(mlCombatStat(basis,details.stat),mlEffectNumber(details.percent,100));
        const trace=c?{}:undefined;
        mlEffectDamage(target,amount,source,details,trace);
        total+=trace?.beforeShields??0;
    }
    if(c){
        c.mlHitLanded=total>0;
        if(c.mlSkillCast)c.mlSkillCast.lastDamage=total;
    }
}
function mlEffectPosition(target){
    const sprite=mlEffectSprite(target);
    return sprite&&!sprite.deleted?getSpriteWorldGeometry(sprite):null;
}
function mlEffectDistance(first,second){
    const a=mlEffectPosition(first),b=mlEffectPosition(second);
    return a&&b?Math.hypot(a.x-b.x,a.y-b.y):Infinity;
}
const ML_KNOCKBACK_PIXELS_PER_METER=5;
function mlKnockback(target,source,meters){
    const sprite=mlEffectSprite(target),p=mlEffectPosition(target),origin=mlEffectPosition(source);
    if(!sprite||!p)return;
    const distance=meters*ML_KNOCKBACK_PIXELS_PER_METER;
    const x=origin?p.x-origin.x:0,y=origin?p.y-origin.y:0,length=Math.hypot(x,y);
    const dest=worldPointForSprite(sprite,p.x+distance*(length?x/length:sprite.flipX),p.y+distance*(length?y/length:0));
    moveSpriteWithSolids(sprite,dest.x,dest.y);
}
function mlEffectTeam(target){return mlEffectVars(target)?.[mlEffectVar(target,"team")]??(typeof target==="string"?"party":"enemy");}
function mlEffectActors(pool="health"){
    const targets=new Set([...Object.keys(ML_GAME.final),...mlEffectTargets.keys()]);
    const bodies=new Set([...targets].filter(target=>typeof target==="string").map(mlEffectBoundSprite));
    for(const sprite of getAllSprites())if(!sprite.isUI&&!bodies.has(sprite)&&sprite.variables["max_"+pool]!==undefined)targets.add(sprite);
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
    const binding=mlEffectBindings.get(bar);
    return binding?.actor??(binding?mlEffectTarget(binding.target,binding.context):null);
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
function mlEffectIconLayout(barWidth,barHeight,count,below=false){
    const size=Math.min(8.25,barWidth),gap=2,padding=4;
    const columns=Math.max(1,Math.floor((barWidth+gap)/(size+gap)));
    return Array.from({length:count},(_,i)=>({
        size,x:-barWidth/2+(i%columns)*(size+gap),
        y:below?barHeight/2+padding+Math.floor(i/columns)*(size+gap):
            -barHeight/2-padding-size-Math.floor(i/columns)*(size+gap)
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
    const binding=mlEffectBindings.get(bar);
    if(!effects.length&&!binding?.bossName)return;
    const v=bar._uiSnapshot?.values;if(!v)return;
    const width=Math.max(1,Number(v.width)-2),height=Math.max(2,Number(v.height)||6);
    const unit=scale*bar.scale;
    const positions=mlEffectIconLayout(width,height,effects.length,binding?.iconsBelow===true);
    const baseOpacity=context.globalAlpha;
    context.save();
    try{
        if(binding?.bossName){
            uiDrawText(context,binding.bossName,0,(-height/2-7)*unit,{
                size:8*unit,weight:"700",outline:unit,glyphCenter:true
            });
        }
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

const mlEnemySpriteName=sprite=>sprite.isClone?sprite.cloneIdName:sprite.name;
const mlEnemyAlive=sprite=>!sprite.deleted&&!sprite.variables["Enemy Template"]&&mlEffectResource(sprite,"health")>0;
function mlEnemyRow(sprite,enemy){
    const stats=Object.fromEntries(Object.keys(enemy.base).map(stat=>[stat,mlCombatStat(sprite,stat)]));
    return {
        sprite:mlEnemySpriteName(sprite),id:enemy.id,name:enemy.name,level:enemy.level,bar:enemy.mode,
        base:{...enemy.base},stats,current:Object.fromEntries([...mlEffectPools].map(pool=>[pool,mlEffectResource(sprite,pool)])),
        effects:[...mlEffectMap(sprite)??[]].filter(([,entry])=>entry.expires>ENGINE.clock)
            .map(([id,entry])=>({id,stacks:entry.stacks})),
        shield:(mlEffectEntry(sprite,"shield")?.capacity??0)+(mlEffectEntry(sprite,"ultimate-shield")?.capacity??0),
        super_shield:mlEffectEntry(sprite,"super-shield")?.capacity??0
    };
}
function mlLivingEnemySprites(){return [...mlEnemies.keys()].filter(mlEnemyAlive);}
function mlActiveEnemies(){return mlLivingEnemySprites().map(sprite=>mlEnemyRow(sprite,mlEnemies.get(sprite)));}
function loadMLEnemyCatalog(){
    if(mlEnemyCatalog)return Promise.resolve(mlEnemyCatalog);
    mlEnemyCatalogLoading??=fetch(ML_ENEMY_PATH,{cache:"no-cache"}).then(response=>{
        if(!response.ok)throw new Error("Cannot load "+ML_ENEMY_PATH);
        return response.json();
    }).then(catalog=>mlEnemyCatalog=catalog).catch(error=>{mlEnemyCatalogLoading=null;throw error;});
    return mlEnemyCatalogLoading;
}
const mlEnemyId=value=>String(value??"").trim().toLowerCase();
function mlReadEnemyData(id,field){
    const key=mlEnemyId(id);
    return mlEnemyCatalog&&Object.hasOwn(mlEnemyCatalog,key)?getNestedJson(mlEnemyCatalog[key],field)??"":"";
}
function mlEnemyProfile(id,catalog){
    if(!Object.hasOwn(catalog,id))throw new Error("Unknown ML enemy ID: "+id);
    return catalog[id];
}
async function mlRegisterEnemyActor(b,c){
    const sprite=getContextSprite(b.sprite,c,false);
    if(!sprite||sprite.isUI||sprite.deleted)return;
    const template=mlEnemyId(resolveValue(b.template,c)),options=mlEffectOptions(b.stats,c);
    const isCharacter=/^(?:c\d+[a-z]?|\d+)$/.test(template);
    let profile=null,id="";
    if(isCharacter){
        if(!PLAYER.loaded&&!PLAYER.guest)await _loadPlayerData(c);
        const library=await mlGameLibrary();
        if(!contextActive(c))return;
        profile=library.stats.computeCharacterStats(library.dbs,PLAYER.data,template);
    }else if(template){
        id=template;
        profile=mlEnemyProfile(id,await loadMLEnemyCatalog());
    }
    const {PARTY_STAT_KEYS}=await mlGameStatModule();
    if(contextActive(c)&&!sprite.deleted)mlAssignEnemyStats(sprite,id,profile,options,PARTY_STAT_KEYS,c);
}
function mlAssignEnemyStats(sprite,id,profile,options,statKeys,c){
    const base=Object.fromEntries([...statKeys,"combat_power"].map(stat=>[stat,0]));
    Object.assign(base,{health:1000},id?null:profile?.stats);
    const catalogStats=id?Object.entries(profile.stats??{}):[];
    for(const [key,value] of [...catalogStats,...Object.entries(options)]){
        const stat=mlStatKey(key);
        if(Object.hasOwn(base,stat)&&stat!=="combat_power")base[stat]=mlEffectNumber(value,base[stat]);
    }
    const enemy=mlEnemies.get(sprite)??{mode:"none",bar:null};
    Object.assign(enemy,{base,id,name:String(options.name||(id&&profile.name)||sprite.name),level:mlEffectNumber(options.level,profile?.level??1)});
    mlEnemies.set(sprite,enemy);
    base.combat_power=mlTeamBaseStat(sprite,"combat_power");
    for(const [stat,value] of Object.entries(base)){
        sprite.variables[stat]=value;
        if(mlEffectPools.has(stat))sprite.variables["max_"+stat]=value;
    }
    sprite.variables.team="enemy";
    // Read the same stats that the combat blocks use, even immediately after a hit.
    Object.defineProperty(ENGINE.lists,ML_ENEMY_LIST,{enumerable:true,configurable:true,get:mlActiveEnemies});
    if(enemy.bar)mlSetEnemyBar(sprite,enemy.mode,c);
}
// Enemy clones start with independent full resources and no inherited status stacks.
ENGINE.cloneHooks.push((source,clone)=>{
    const enemy=mlEnemies.get(source);if(!enemy)return;
    clone.variables["Enemy Template"]=false;
    const options={...enemy.base,name:clone.variables["Enemy Name"]||enemy.name,level:enemy.level};
    mlAssignEnemyStats(clone,enemy.id,{stats:enemy.base,name:enemy.name,level:enemy.level},options,Object.keys(enemy.base),createScriptContext(clone));
    const mode=clone.variables["Enemy Bar"]??enemy.mode;
    if(mode!=="none")mlSetEnemyBar(clone,mode,createScriptContext(clone));
});
async function mlConfigureEnemyTemplate(b,c){
    const sprite=getContextSprite(b.sprite,c,false);if(!sprite)return;
    sprite.visible=false;sprite.variables["Enemy Template"]=true;
    await mlRegisterEnemyActor(b,c);
}
async function mlSpawnWave(b,c){
    const entries=listValues(b.enemies,c);
    if(!entries.length)return;
    const [catalog,{PARTY_STAT_KEYS}]=await Promise.all([loadMLEnemyCatalog(),mlGameStatModule()]);
    if(!contextActive(c))return;
    const wave=entries.map(entry=>{
        const options=mlEffectOptions(entry,c);
        const id=mlEnemyId(typeof entry==="string"?entry:options.enemy);
        return {id,profile:mlEnemyProfile(id,catalog),options,stats:mlEffectOptions(options.stats,c)};
    });
    const names=new Set(Object.keys(ENGINE.sprites));
    for(const enemy of wave){
        const name=String(enemy.options.sprite??"").trim();
        if(!name)continue;
        if(/^ui-/i.test(name)||names.has(name))throw new Error("Cannot spawn ML enemy with sprite name: "+name);
        names.add(name);
        enemy.name=name;
    }
    for(const {id,profile,options,stats,name} of wave){
        const baseName=profile.name||id;
        let spriteName=name||baseName;
        if(!name)for(let i=2;names.has(spriteName);i++)spriteName=baseName+" "+i;
        names.add(spriteName);
        const sprite=new Sprite(spriteName);
        ENGINE.sprites[spriteName]=sprite;
        sprite.setCostume(profile.costume,profile.scale);
        sprite.touchable=!!profile.costume;
        moveSpriteWithSolids(sprite,mlEffectNumber(options.x),mlEffectNumber(options.y),c);
        mlAssignEnemyStats(sprite,id,profile,stats,PARTY_STAT_KEYS,c);
        mlSetEnemyBar(sprite,options.bar??"above",c);
        ENGINE.spriteOrderDirty=true;
    }
}
function mlSetEnemyBar(sprite,mode,c){
    const enemy=mlEnemies.get(sprite);
    if(!enemy)return;
    enemy.mode=mode==="boss"||mode==="above"?mode:"none";
    if(enemy.mode==="none"){
        if(enemy.bar)removeSpriteObject(enemy.bar);
        enemy.bar=null;
        return;
    }
    const boss=mode==="boss",name=mlEnemySpriteName(sprite);
    const bar=uiCreateElement("ui-enemy-hp-"+name,"health",{
        width:boss?ML_BOSS_BAR_WIDTH:57,height:boss?8:5,color:"#df6262",lowColors:false,border:1,
        value:activeTeamStats("health",name),max:activeTeamStats("max_health",name),
        text:boss?"{value} / {max}":"",textSize:6.5
    },c);
    Object.assign(bar,{coordinateMode:boss?"screen":"world",coordinateHorizontal:"middle",coordinateVertical:"top",uiPassThrough:true,touchable:false});
    mlEffectBindings.set(bar,{actor:sprite,iconsBelow:boss,bossName:boss?enemy.name:""});
    enemy.bar=bar;
    mlUpdateEnemyBars();
}
function mlUpdateEnemyBars(){
    let bossY=24,bossWidth;
    for(const [sprite,enemy] of mlEnemies){
        const bar=enemy.bar;
        if(sprite.deleted){
            if(bar&&!bar.deleted)removeSpriteObject(bar);
            mlEnemies.delete(sprite);
        }else if(bar&&!bar.deleted){
            bar.visible=sprite.visible&&mlEnemyAlive(sprite);
            if(!bar.visible)continue;
            if(enemy.mode==="boss"){
                bar.x=0;bar.y=bossY;
                if(bossWidth===undefined){
                    const available=stageVisibleArea().width;
                    // Touch layouts use 16 CSS pixels of padding at each visible stage edge.
                    bossWidth=Math.max(4,touchScreen()
                        ?available-32/ENGINE.displayScale
                        :Math.min(ML_BOSS_BAR_WIDTH,available-20));
                }
                if(bar.uiData.width!==bossWidth)bar.setUIProperty("width",bossWidth);
                const columns=Math.max(1,Math.floor(bossWidth/10.25));
                bossY+=Math.max(1,Math.ceil((mlEffectMap(sprite)?.size??0)/columns))*12+26;
            }else{
                const {x,y,height}=getSpriteWorldGeometry(sprite);
                bar.x=x;bar.y=y+height/2+7;
            }
        }
    }
}
function mlSyncWorldBarLayers(){
    for(const [bar,binding] of mlEffectBindings){
        let owner=null;
        if(bar.coordinateMode==="world"){
            const actor=mlEffectBarTarget(bar);
            owner=binding.actor??getContextSprite(binding.sprite,binding.context,false)??(typeof actor==="object"?actor:null);
        }
        bar.worldLayerOwner=owner&&!owner.deleted&&!owner.isUI?owner:null;
        if(bar.worldLayerOwner&&bar.layer!==owner.layer){
            bar.layer=owner.layer;
            ENGINE.spriteOrderDirty=true;
        }
    }
}
let mlDepthRequest=null;
function mlQueueActorDepth(player,baseLayer){
    mlDepthRequest={player,baseLayer};
    mlSortActorDepth(player,baseLayer);
}
function mlSortActorDepth(player,baseLayer){
    const actors=[...new Set([player,...mlEnemies.keys(),...ENGINE.clones.filter(sprite=>sprite.variables["Depth Trail"]===true)])]
        .filter(sprite=>sprite?.visible&&!sprite.deleted&&!sprite.isUI&&sprite.coordinateMode==="world")
        .map(sprite=>{
            const {y,height}=getSpriteWorldGeometry(sprite);
            const offset=sprite.variables["Feet Offset"];
            return {sprite,feet:y-(typeof offset==="number"&&Number.isFinite(offset)?offset:height/2)};
        });
    actors.sort((a,b)=>b.feet-a.feet||a.sprite.layer-b.sprite.layer);
    const assign=(sprite,layer)=>{
        if(sprite.layer===layer)return;
        sprite.layer=layer;
        ENGINE.spriteOrderDirty=true;
    };
    const layers=new Map();
    for(const [index,{sprite}] of actors.entries()){
        assign(sprite,baseLayer+index);
        if(!sprite.isClone)layers.set(sprite.name,sprite.layer);
    }
    for(const sprite of Object.values(ENGINE.sprites)){
        const owner=layers.get(sprite.variables["Depth Owner"]);
        if(owner===undefined||sprite.coordinateMode!=="world"||sprite.isUI)continue;
        assign(sprite,owner+Math.max(-.49,Math.min(.49,mlEffectNumber(sprite.variables["Depth Offset"]))));
    }
}
function mlReadEnemyInfo(enemy,field,c){
    if(typeof enemy==="number")return getNestedJson(mlActiveEnemies()[enemy-1],field)??"";
    if(enemy&&typeof enemy==="object")return getNestedJson(enemy,field)??"";
    const sprite=getContextSprite(enemy,c,false),entry=mlEnemies.get(sprite);
    return entry?getNestedJson(mlEnemyRow(sprite,entry),field)??"":"";
}
function mlShieldEntry(target,id){
    return target&&["shield","ultimate-shield","super-shield"].includes(id)?mlEffectEntry(target,id):null;
}
function mlDispatchEnemyDefeats(){
    const handlers=ENGINE.hats.whenMLEnemyDefeated;
    if(!ENGINE.running||ENGINE.paused||!handlers?.length)return;
    for(const [sprite,enemy] of mlEnemies){
        if(sprite.deleted||sprite.variables["Enemy Template"])continue;
        if(mlEnemyAlive(sprite)){enemy.defeatNotified=false;continue;}
        if(enemy.defeatNotified)continue;
        enemy.defeatNotified=true;
        for(const hat of handlers){
            const context=createScriptContext();
            context.defeatedEnemy=mlEnemySpriteName(sprite);
            context.scriptName="When ML enemy defeated";
            launchScript(hat.blocks,context);
        }
    }
}
function mlDrawEnemyHit(sprite,context,source,x,y,width,height){
    const remaining=(mlEnemies.get(sprite)?.flashUntil??0)-ENGINE.clock;
    if(remaining<=0)return;
    const canvas=mlEnemyTintCanvas??=document.createElement("canvas"),mask=canvas.getContext("2d");
    const w=source.naturalWidth||source.width,h=source.naturalHeight||source.height;
    if(!w||!h)return;
    if(canvas.width!==w)canvas.width=w;
    if(canvas.height!==h)canvas.height=h;
    mask.clearRect(0,0,w,h);mask.drawImage(source,0,0);
    mask.globalCompositeOperation="source-in";mask.fillStyle="#ff453f";mask.fillRect(0,0,w,h);
    mask.globalCompositeOperation="source-over";
    context.save();context.globalAlpha*=.53*remaining/150;
    context.drawImage(canvas,x,y,width,height);
    context.restore();
}
ENGINE.frameHooks.push(()=>{
    mlUpdateEffects();
    const seconds=Math.floor((ENGINE.clock-mlManaRegenAt)/1000);
    if(ENGINE.running&&!ENGINE.paused&&seconds>0){
        mlManaRegenAt+=seconds*1000;
        for(const actor of mlEffectActors("mana"))mlRestorePassiveMana(actor,seconds);
    }
    for(const [bar,binding] of mlEffectBindings)if(bar.deleted||binding.context?.clone?.deleted)mlEffectBindings.delete(bar);
    mlUpdateEnemyBars();
    mlDispatchEnemyDefeats();
    if(mlDepthRequest){
        const {player,baseLayer}=mlDepthRequest;
        mlDepthRequest=null;
        mlSortActorDepth(player,baseLayer);
    }
    mlSyncWorldBarLayers();
});
ENGINE.resetHooks.push(()=>{mlEffectTargets.clear();mlEffectBindings.clear();mlEnemies.clear();mlManaRegenAt=0;mlDepthRequest=null;});

// Read-only inspector snapshot. Read only loaded party stats so inspecting a
// character never initializes its stats or changes game variables.
function mlPartyStatsSnapshot(){
    const library=ML_GAME.library,team=mlActiveTeam();
    const slotList=[...team.main.slice(0,3).map((id,i)=>[id,"Main "+(i+1)]),...team.support.slice(0,1).map(id=>[id,"Support"])];
    const active=String(ENGINE.variables["Active Character"]??(ENGINE.variables.P1||team.main[0]||"")).toLowerCase();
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
