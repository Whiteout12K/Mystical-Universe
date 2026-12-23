// Add new public blocks here with defineJScratchBlock(metadata, handler).
// The editor reads the metadata automatically; imported code is never evaluated.
// See BLOCKS.md for commands, reporters, containers, defaults and required checks.

// User-authored methods: definitions are collected before any startup script runs.
defineJScratchBlock({name:"defineFunction",kind:"container",label:"define block",category:"custom",params:[{name:"name",default:"My block"},{name:"parameters",default:[]}]},()=>{throw new Error("defineFunction must be at the top level");});
defineJScratchBlock({name:"callFunction",kind:"command",variadic:true,label:"call block",category:"custom",params:[{name:"name",default:"My block"}]},()=>{});
defineJScratchBlock({name:"functionValue",kind:"reporter",label:"local / parameter",category:"custom",params:[{name:"name",default:"amount"}]},(b,c)=>c?.functionScope?.values[String(resolveValue(b.name,c))]??"");
defineJScratchBlock({name:"setFunctionValue",kind:"command",label:"set local",category:"custom",params:[{name:"name",default:"amount"},{name:"value",default:0}]},(b,c)=>{
    if(!c.functionScope)throw new Error("setFunctionValue requires a custom block call");
    c.functionScope.values[String(resolveValue(b.name,c))]=resolveValue(b.value,c);
});
defineJScratchBlock({name:"returnFunction",kind:"command",label:"return",category:"custom",params:[{name:"value",default:0}]},()=>{});
defineJScratchBlock({name:"functionResult",kind:"reporter",label:"last block result",category:"custom",params:[]},(_b,c)=>c?.functionResult??"");
defineJScratchBlock({name:"beginGameAtBroadcast",kind:"command",label:"restart at broadcast",category:"control",params:[{name:"message",default:"World",picker:"broadcast"}]},(b,c)=>{
    if(ENGINE.suppressBroadcasts)return; // Replaying startup must not restart itself.
    const message=String(resolveValue(b.message,c));c.ended=true;void startRuntime({broadcast:message});
});
defineJScratchBlock({name:"makeCloneWith",kind:"command",label:"create configured clone of",category:"clone",params:[
    {name:"name",default:"Skill Effect",picker:"sprite"},{name:"x",default:0},{name:"y",default:0},
    {name:"variables",label:"sprite variables",default:{}},{name:"overrides",label:"overrides",default:{}}
]},spawnConfiguredClone);

// Fixed logical stage dimensions; browser fitting never changes these units.
defineJScratchBlock({name:"canvasSize",kind:"command",label:"set canvas size",category:"canvas",params:[{name:"width",default:540},{name:"height",default:360}]},(b,c)=>setCanvasDimensions(resolveValue(b.width,c),resolveValue(b.height,c)));
defineJScratchBlock({name:"canvasWidth",kind:"reporter",label:"canvas width",category:"canvas",params:[]},()=>ENGINE.width);
defineJScratchBlock({name:"canvasHeight",kind:"reporter",label:"canvas height",category:"canvas",params:[]},()=>ENGINE.height);

defineJScratchBlock({name:"screenWidth",kind:"reporter",label:"visible screen width",category:"canvas",params:[]},()=>ENGINE.baseViewWidth);
defineJScratchBlock({name:"screenHeight",kind:"reporter",label:"visible screen height",category:"canvas",params:[]},()=>ENGINE.baseViewHeight);
// Loading: list every image a scene uses, then wait for them all (with a 0..1 progress variable for a loading bar).
// Entries can be paths, lists of paths (by list name), or nested arrays such as framePaths(...).
defineJScratchBlock({name:"framePaths",kind:"reporter",label:"frame paths",category:"canvas",params:[{name:"pattern",default:"images/world/avery/idle_down_{n}.png"},{name:"frames",default:6}]},(b,c)=>{const pattern=String(resolveValue(b.pattern,c)),count=Math.max(0,Math.floor(Number(resolveValue(b.frames,c))||0));return Array.from({length:count},(_,i)=>pattern.replace(/\{n\}/g,String(i+1)));});
defineJScratchBlock({name:"preloadImages",kind:"command",label:"preload images and wait",category:"canvas",params:[{name:"images",default:["images/world/arena-floor.png"]},{name:"progress",label:"progress variable",default:"Loading",picker:"variable"}]},async(b,c)=>{
    const paths=[],seen=new Set(),add=value=>{
        value=resolveValue(value,c);
        if(Array.isArray(value)){for(const item of value)add(item);return;}
        const text=String(value??"").trim();if(!text||seen.has(text))return;seen.add(text);
        if(Object.hasOwn(ENGINE.lists,text)){for(const item of ENGINE.lists[text])add(item);return;}
        paths.push(text);
    };
    add(b.images);
    const progress=String(resolveValue(b.progress,c)??"");
    if(progress)ENGINE.variables[progress]=paths.length?0:1;
    const results=await preloadAssets(paths,(done,total)=>{if(progress)ENGINE.variables[progress]=total?done/total:1;});
    for(const result of results)if(!result.loaded)console.warn("Preload failed:",result.path,result.error);
});
// Render resolution cap: 2 keeps pixel art sharp on phones with 3× screens while drawing about half the pixels.
defineJScratchBlock({name:"setMaxPixelRatio",kind:"command",label:"limit render resolution to",category:"canvas",params:[{name:"ratio",label:"× device pixels",default:2}]},(b,c)=>{const v=Number(resolveValue(b.ratio,c));configureRuntime({maxPixelRatio:Number.isFinite(v)&&v>0?v:Infinity});});
defineJScratchBlock({name:"screenPixelScale",kind:"reporter",label:"screen pixels per unit",category:"canvas",params:[]},()=>ENGINE.displayScale||1);

// Explicit cloud upload. Regular data writes only touch the browser save.
defineJScratchBlock({name:"saveToD1",kind:"command",label:"save to D1",category:"data",params:[]},(_b,c)=>queuePlayerWrite(c,()=>uploadPlayerSave(c)));

defineJScratchBlock({name:"addField",kind:"command",label:"add field",category:"data",params:[{name:"path",default:""},{name:"value",default:0}]},(b,c)=>{
    const path=String(resolveValue(b.path,c)).trim(),value=parseDataValue(resolveValue(b.value,c));
    return queuePlayerWrite(c,()=>addPlayerDataField(path,value));
});

defineJScratchBlock({name:"hideAllSprites",kind:"command",label:"hide all sprites",category:"sprite",params:[]},()=>{
    for(const sprite of getAllSprites())sprite.visible=false;
});

// Opt-in floating movement stick for touch screens (lower-left zone); presses arrow keys for keyPressed scripts.
defineJScratchBlock({name:"touchControls",kind:"command",label:"touch controls",category:"sensing",params:[{name:"mode",default:"dpad",options:["dpad","off"]}]},(b,c)=>setTouchControls(resolveValue(b.mode,c)));

// <----- Glass UI widgets. Every UI name starts with "ui-" (added automatically) and must be unique. ----->
// Values/text accept reporters such as getVar("HP"), so bars keep tracking a variable every frame.
defineJScratchBlock({name:"uiHealthBar",kind:"command",style:true,label:"UI health bar",category:"ui",params:[{name:"id",default:"ui-health"},{name:"x",default:0},{name:"y",default:0},{name:"width",default:240},{name:"height",default:6},{name:"value",default:100},{name:"max",default:100},{name:"text",default:"{value} / {max}"},{name:"color",default:"#97d23c",picker:"color"},{name:"label",default:"Lv.70"}]},(b,c)=>uiCreateElement(b.id,"health",b,c));
defineJScratchBlock({name:"uiManaBar",kind:"command",style:true,label:"UI mana bar",category:"ui",params:[{name:"id",default:"ui-mana"},{name:"x",default:0},{name:"y",default:0},{name:"width",default:240},{name:"height",default:4},{name:"value",default:100},{name:"max",default:100},{name:"text",default:"{value} / {max}"},{name:"color",default:"#5ab8ff",picker:"color"},{name:"label",default:""}]},(b,c)=>uiCreateElement(b.id,"mana",b,c));
defineJScratchBlock({name:"uiGlassPanel",kind:"command",style:true,label:"UI glass panel",category:"ui",params:[{name:"id",default:"ui-panel"},{name:"x",default:0},{name:"y",default:0},{name:"width",default:260},{name:"height",default:140},{name:"radius",default:14}]},(b,c)=>uiCreateElement(b.id,"glassPanel",b,c));
defineJScratchBlock({name:"uiGlassButton",kind:"command",style:true,label:"UI glass button",category:"ui",params:[{name:"id",default:"ui-button"},{name:"x",default:0},{name:"y",default:0},{name:"width",default:160},{name:"height",default:44},{name:"text",default:"Start"}]},(b,c)=>uiCreateElement(b.id,"glassButton",b,c));
defineJScratchBlock({name:"uiSkillButton",kind:"command",style:true,label:"UI skill button",category:"ui",params:[{name:"id",default:"ui-skill"},{name:"x",default:0},{name:"y",default:0},{name:"size",default:64},{name:"icon",label:"icon",default:""},{name:"key",default:"E"},{name:"cooldown",default:0},{name:"cooldownMax",label:"of",default:0},{name:"energy",default:0},{name:"energyMax",label:"of",default:0}]},(b,c)=>uiCreateElement(b.id,"skill",b,c));
defineJScratchBlock({name:"uiKeyCap",kind:"command",style:true,label:"UI key hint",category:"ui",params:[{name:"id",default:"ui-key"},{name:"x",default:0},{name:"y",default:0},{name:"text",label:"key",default:"E"},{name:"size",default:6}]},(b,c)=>{const e=uiCreateElement(b.id,"keycap",b,c);if(e){e.touchable=false;e.uiPassThrough=true;}return e;});
defineJScratchBlock({name:"uiIconButton",kind:"command",style:true,label:"UI round button",category:"ui",params:[{name:"id",default:"ui-jump"},{name:"x",default:0},{name:"y",default:0},{name:"size",default:56},{name:"icon",default:""}]},(b,c)=>uiCreateElement(b.id,"iconButton",{...b,key:"",cooldown:0,cooldownMax:0},c));
defineJScratchBlock({name:"uiSlider",kind:"command",style:true,label:"UI slider",category:"ui",params:[{name:"id",default:"ui-slider"},{name:"x",default:0},{name:"y",default:0},{name:"width",default:200},{name:"variable",default:"Volume",picker:"variable"},{name:"min",default:0},{name:"max",default:100},{name:"step",default:1}]},(b,c)=>uiCreateElement(b.id,"slider",b,c));
defineJScratchBlock({name:"uiToggle",kind:"command",style:true,label:"UI toggle",category:"ui",params:[{name:"id",default:"ui-toggle"},{name:"x",default:0},{name:"y",default:0},{name:"variable",default:"Music On",picker:"variable"},{name:"label",default:"Music"}]},(b,c)=>uiCreateElement(b.id,"toggle",b,c));
defineJScratchBlock({name:"uiTextInput",kind:"command",style:true,label:"UI text input",category:"ui",params:[{name:"id",default:"ui-input"},{name:"x",default:0},{name:"y",default:0},{name:"width",default:220},{name:"variable",default:"Player Name",picker:"variable"},{name:"placeholder",default:"Type here…"}]},(b,c)=>uiCreateElement(b.id,"input",b,c));
defineJScratchBlock({name:"uiLabel",kind:"command",style:true,label:"UI wrapped text",category:"ui",params:[{name:"id",default:"ui-label"},{name:"x",default:0},{name:"y",default:0},{name:"width",default:240},{name:"text",default:"Text that wraps onto more lines when it gets too long."},{name:"size",default:16},{name:"align",default:"left",options:["left","center","right"]},{name:"color",default:"#ffffff",picker:"color"}]},(b,c)=>uiCreateElement(b.id,"label",b,c));
defineJScratchBlock({name:"uiNineSlice",kind:"command",style:true,label:"UI nine-slice image",category:"ui",params:[{name:"id",default:"ui-frame"},{name:"path",default:""},{name:"x",default:0},{name:"y",default:0},{name:"width",default:200},{name:"height",default:100},{name:"border",default:16}]},(b,c)=>uiCreateElement(b.id,"nineSlice",b,c));
defineJScratchBlock({name:"uiDialog",kind:"command",style:true,label:"UI dialog and wait",category:"ui",params:[{name:"id",default:"ui-dialog"},{name:"speaker",default:"Avery"},{name:"text",default:"Hello! Click or press Enter to continue."},{name:"portrait",default:""},{name:"speed",label:"letters/sec",default:40}]},(b,c)=>uiRunDialog(b,c));
defineJScratchBlock({name:"uiArrange",kind:"command",label:"arrange",category:"ui",params:[{name:"names",label:"sprites",default:["ui-a","ui-b","ui-c"]},{name:"layout",default:"row",options:["row","column","grid"]},{name:"x",default:0},{name:"y",default:0},{name:"gap",default:10},{name:"columns",default:3}]},(b,c)=>uiArrangeSprites(resolveValue(b.names,c),resolveValue(b.layout,c),resolveValue(b.x,c),resolveValue(b.y,c),resolveValue(b.gap,c),resolveValue(b.columns,c),c));
defineJScratchBlock({name:"uiTooltip",kind:"command",label:"tooltip on hover",category:"ui",params:[{name:"name",default:"ui-button",picker:"sprite"},{name:"text",default:"Shown while the pointer is over it"}]},(b,c)=>uiSetTooltip(b.name,b.text,c));

// <----- Events: click and key hats. ----->
defineJScratchBlock({name:"whenClicked",kind:"container",hat:true,label:"when sprite clicked",category:"control",params:[{name:"name",default:"ui-button",picker:"sprite"}]},()=>{});
defineJScratchBlock({name:"whenKeyPressed",kind:"container",hat:true,label:"when key pressed",category:"control",params:[{name:"key",default:"space",options:["space","enter","escape","w","a","s","d","e","q","r","f","uparrow","downarrow","leftarrow","rightarrow","shift","1","2","3","any"]}]},()=>{});
defineJScratchBlock({name:"spriteHovered",kind:"reporter",output:"boolean",label:"pointer over sprite?",category:"sensing",params:[{name:"name",default:"ui-button",picker:"sprite"}]},(b,c)=>{UI_INPUT.wantsHover=true;const s=getContextSprite(b.name,c);return !!s&&uiPointerTarget()===s;});
defineJScratchBlock({name:"spritePressed",kind:"reporter",output:"boolean",label:"sprite pressed?",category:"sensing",params:[{name:"name",default:"ui-button",picker:"sprite"}]},(b,c)=>{UI_INPUT.wantsHover=true;const s=getContextSprite(b.name,c);return !!s&&SENSING.leftClick&&uiPointerTarget()===s;});

// <----- Animation. "wait" false lets the next block start right away. ----->
defineJScratchBlock({name:"tween",kind:"command",label:"tween",category:"motion",params:[{name:"name",default:"ui-button",picker:"sprite"},{name:"property",default:"y",options:["x","y","size","rotation","opacity","ghost","brightness","color","width","height","value"]},{name:"to",default:50},{name:"seconds",default:.5},{name:"easing",default:"easeOut",options:["easeOut","easeIn","easeInOut","linear","back","bounce","elastic"]},{name:"wait",default:true,picker:"boolean"}]},(b,c)=>uiTween(b,c));
defineJScratchBlock({name:"phaseInSprite",kind:"command",label:"phase in sprite (no wait)",category:"sprite",params:[{name:"name",default:"Player",picker:"sprite"},{name:"time",default:.3}]},(b,c)=>uiPhaseSprite(b,c,"in"));
defineJScratchBlock({name:"phaseOutSprite",kind:"command",label:"phase out sprite (no wait)",category:"sprite",params:[{name:"name",default:"Player",picker:"sprite"},{name:"time",default:.3}]},(b,c)=>uiPhaseSprite(b,c,"out"));

// <----- Speech bubbles. Empty text removes the bubble. ----->
defineJScratchBlock({name:"say",kind:"command",label:"say",category:"sprite",params:[{name:"name",default:"Player",picker:"sprite"},{name:"text",default:"Hello!"}]},(b,c)=>{uiSay(b.name,resolveValue(b.text,c),"say",c);});
defineJScratchBlock({name:"think",kind:"command",label:"think",category:"sprite",params:[{name:"name",default:"Player",picker:"sprite"},{name:"text",default:"Hmm…"}]},(b,c)=>{uiSay(b.name,resolveValue(b.text,c),"think",c);});
defineJScratchBlock({name:"sayFor",kind:"command",label:"say for seconds",category:"sprite",params:[{name:"name",default:"Player",picker:"sprite"},{name:"text",default:"Hello!"},{name:"seconds",default:2}]},async(b,c)=>{
    const bubble=uiSay(b.name,resolveValue(b.text,c),"say",c);if(!bubble)return;
    await runtimeWait(Math.max(0,Number(resolveValue(b.seconds,c))||0)*1000,c);
    if(!bubble.deleted)removeSpriteObject(bubble);
});

// <----- Timer and questions. ----->
defineJScratchBlock({name:"timer",kind:"reporter",label:"timer",category:"sensing",params:[]},(_b,c)=>uiTimer(c));
defineJScratchBlock({name:"resetTimer",kind:"command",label:"reset timer",category:"sensing",params:[]},(_b,c)=>{ENGINE.timerStart=runtimeClock(c);});
defineJScratchBlock({name:"ask",kind:"command",label:"ask and wait",category:"sensing",params:[{name:"question",default:"What's your name?"}]},(b,c)=>uiAsk(String(resolveValue(b.question,c)),c));
defineJScratchBlock({name:"answer",kind:"reporter",label:"answer",category:"sensing",params:[]},()=>ENGINE.answer??"");

// <----- Default text style for all UI text (outline thickness/color, shadow blur/color). -1 or "" = keep each widget's own look.
// Per-UI formatting lives in each UI block's optional trailing style object (the editor's ⚙ panel). ----->
defineJScratchBlock({name:"uiDefaultTextStyle",kind:"command",label:"default text style for all UI",category:"ui",params:[{name:"outline",default:1},{name:"outlineColor",label:"outline color",default:"rgba(0,0,0,.25)",picker:"color"},{name:"shadow",default:3},{name:"shadowColor",label:"shadow color",default:"rgba(0,0,0,.4)",picker:"color"}]},(b,c)=>uiSetTextStyle(null,b,c));

// <----- Damage numbers: element name (fire, water, wind, lightning, nature, ice, earth, light, dark, heal, physical) or any color. ----->
defineJScratchBlock({name:"damageNumber",kind:"command",style:true,label:"show damage number",category:"ui",params:[{name:"name",default:"Player",picker:"sprite"},{name:"amount",default:1250},{name:"element",default:"fire",options:["physical","fire","water","wind","lightning","nature","ice","earth","light","dark","heal"]},{name:"size",default:22},{name:"crit",default:false,picker:"boolean"}]},(b,c)=>{uiDamageNumber(b,c);});

// <----- ML Game Specific: active team and character stats (uses the Character Stats page's calculator). ----->
// Loading a character sets active variables "C1 health", "C1 attack", … plus "C1 level" and "C1 name" that the game can change freely;
// characterStat() keeps reporting the calculated (unchanged) final value, e.g. for max HP.
defineJScratchBlock({name:"loadCharacterStats",kind:"command",label:"load character stats",category:"mlgame",params:[{name:"character",default:"C1",options:["C1","C2","C3","C4","C5","C6","C7","C8","C9","C10","C11","C12","C13","C14","C15","C16","C17","C18","C19","C20","C21","C22","C1b","C20b"]}]},(b,c)=>mlLoadCharacter(b.character,c).then(()=>{}));
defineJScratchBlock({name:"loadActiveTeamStats",kind:"command",label:"load active team stats",category:"mlgame",params:[]},async(_b,c)=>{
    if(!PLAYER.loaded&&!PLAYER.guest)await _loadPlayerData(c);
    const team=mlActiveTeam();for(const value of [...team.main,...team.support])if(value&&contextActive(c))await mlLoadCharacter(value,c);
});
defineJScratchBlock({name:"resetCharacterStats",kind:"command",label:"reset character stats",category:"mlgame",params:[{name:"character",default:"C1",options:["C1","C2","C3","C4","C5","C6","C7","C8","C9","C10","C11","C12","C13","C14","C15","C16","C17","C18","C19","C20","C21","C22","C1b","C20b"]}]},(b,c)=>{mlResetCharacter(mlCharacterKey(resolveValue(b.character,c)));});
defineJScratchBlock({name:"characterStat",kind:"reporter",label:"final stat of",category:"mlgame",params:[{name:"character",default:"C1",options:["C1","C2","C3","C4","C5","C6","C7","C8","C9","C10","C11","C12","C13","C14","C15","C16","C17","C18","C19","C20","C21","C22","C1b","C20b"]},{name:"stat",default:"health",options:["health","attack","defense","mana","mana_regen","stamina","stamina_regen","crit_rate","crit_dmg","speed","piercing","healing_rate","luck","gauge_gain","cooldown_red"]}]},(b,c)=>{
    const result=ML_GAME.final[mlCharacterKey(resolveValue(b.character,c))];return result?.stats?.[String(resolveValue(b.stat,c))]??0;
});
defineJScratchBlock({name:"characterInfo",kind:"reporter",label:"character info",category:"mlgame",params:[{name:"character",default:"C1",options:["C1","C2","C3","C4","C5","C6","C7","C8","C9","C10","C11","C12","C13","C14","C15","C16","C17","C18","C19","C20","C21","C22","C1b","C20b"]},{name:"field",default:"level",options:["level","name","rarity","profile_image","costume","primary_affinity"]}]},(b,c)=>{
    const character=resolveValue(b.character,c);
    if(character==="")return "";
    const key=mlCharacterKey(character),field=String(resolveValue(b.field,c)),library=ML_GAME.library;
    if(library&&["profile_image","costume","primary_affinity"].includes(field)){
        const info=library.stats.getCharacterInfo(library.dbs.character,key);
        if(field==="primary_affinity")return (Array.isArray(info.affinity)?info.affinity[0]:info.affinity)??"";
        return (field==="profile_image"?info.profile_image:info.costume_1?.preview_path)??"";
    }
    return ML_GAME.final[key]?.[field]??"";
});
defineJScratchBlock({name:"activeTeamCharacter",kind:"reporter",label:"active team",category:"mlgame",params:[{name:"slot",default:"main 1",options:["main 1","main 2","main 3","support 1"]}]},(b,c)=>mlTeamSlot(resolveValue(b.slot,c)));
defineJScratchBlock({name:"activeTeamStats",kind:"reporter",label:"active team stats",category:"mlgame",params:[{name:"stat",default:"health",options:["health","max_health","attack","defense","mana","max_mana","mana_regen","stamina","max_stamina","stamina_regen","energy","max_energy","crit_rate","crit_dmg","speed","piercing","healing_rate","luck","gauge_gain","cooldown_red","combat_power"]},{name:"target",label:"of",default:"active"}]},(b,c)=>
    mlActiveTeamStat(mlEffectTarget(b.target,c),mlStatKey(resolveValue(b.stat,c))));
defineJScratchBlock({name:"teamStats",kind:"reporter",label:"team stats",category:"mlgame",params:[{name:"stat",default:"health",options:["health","attack","defense","mana","mana_regen","stamina","stamina_regen","energy","crit_rate","crit_dmg","speed","piercing","healing_rate","luck","gauge_gain","cooldown_red","combat_power"]},{name:"target",label:"of",default:"active"}]},(b,c)=>
    mlTeamBaseStat(mlEffectTarget(b.target,c),mlStatKey(resolveValue(b.stat,c))));

// <----- Mystical Legends effects. Rules and timing live in effects.js. ----->
defineJScratchBlock({name:"mlApplyEffect",kind:"command",label:"apply ML effect",category:"mlgame",params:[{name:"effect",default:"enlightened"},{name:"target",label:"to",default:"C1",options:["all party members","main party","support party","all enemies"]},{name:"seconds",label:"seconds",default:0},{name:"source",label:"from",default:""},{name:"details",default:{}}]},async(b,c)=>{
    const targets=mlSelectedActors(b.target,c),source=mlEffectTarget(b.source,c);
    const effect=resolveValue(b.effect,c),seconds=resolveValue(b.seconds,c),details=mlEffectOptions(b.details,c);
    await mlLoadEffects();
    if(!contextActive(c))return;
    const id=mlEffectId(effect);
    if(!mlEffectDefinition(id))throw new Error("Unknown Mystical Legends effect: "+effect);
    for(const target of targets)mlApplyStatus(target,id,seconds,source,details);
});
defineJScratchBlock({name:"mlRemoveEffect",kind:"command",label:"remove ML effect",category:"mlgame",params:[{name:"effect",default:"enlightened"},{name:"target",label:"from",default:"C1",options:["all party members","main party","support party","all enemies"]}]},(b,c)=>{
    const id=mlEffectId(resolveValue(b.effect,c));
    for(const target of mlSelectedActors(b.target,c))mlClearStatus(target,id);
});
defineJScratchBlock({name:"mlForEachActor",kind:"container",label:"for each ML actor in",category:"mlgame",params:[
    {name:"group",default:"all party members",options:["all party members","main party","support party","all enemies"]}
]},mlForEachSelectedActor);
defineJScratchBlock({name:"mlCurrentActor",kind:"reporter",label:"current ML actor",category:"mlgame",params:[]},(_b,c)=>c?.mlActorStack?.at(-1)??"");
defineJScratchBlock({name:"mlShieldCapacity",kind:"reporter",label:"remaining ML shield",category:"mlgame",params:[
    {name:"shield",default:"shield",options:["shield","ultimate-shield","super-shield"]},{name:"target",label:"of",default:"C1"}
]},(b,c)=>mlShieldEntry(mlEffectTarget(b.target,c),mlEffectId(resolveValue(b.shield,c)))?.capacity??0);
defineJScratchBlock({name:"mlSpendShield",kind:"command",label:"spend ML shield",category:"mlgame",params:[
    {name:"shield",default:"shield",options:["shield","ultimate-shield","super-shield"]},{name:"target",label:"of",default:"C1",options:["all party members","main party","support party","all enemies"]},{name:"amount",label:"by",default:10}
]},(b,c)=>{
    const id=mlEffectId(resolveValue(b.shield,c)),amount=Math.max(0,mlEffectNumber(resolveValue(b.amount,c)));
    for(const target of mlSelectedActors(b.target,c)){
        const shield=mlShieldEntry(target,id);
        if(!shield)continue;
        shield.capacity-=amount;
        if(shield.capacity<=0)mlClearStatus(target,id);
    }
});
defineJScratchBlock({name:"mlEffectStacks",kind:"reporter",label:"ML effect stacks",category:"mlgame",params:[{name:"effect",default:"enlightened"},{name:"target",label:"on",default:"C1"}]},(b,c)=>mlStacks(mlEffectTarget(b.target,c),mlEffectId(resolveValue(b.effect,c))));
defineJScratchBlock({name:"mlEffectiveStat",kind:"reporter",label:"ML effective stat",category:"mlgame",params:[{name:"stat",default:"attack"},{name:"target",label:"of",default:"C1"}]},(b,c)=>mlCombatStat(mlEffectTarget(b.target,c),resolveValue(b.stat,c)));
defineJScratchBlock({name:"mlBindEffectBar",kind:"command",label:"show ML effects above",category:"mlgame",params:[{name:"bar",default:"ui-hp",picker:"sprite"},{name:"target",label:"for",default:"C1"},{name:"sprite",label:"body sprite",default:"",picker:"sprite"}]},(b,c)=>{
    const bar=uiGetElement(b.bar,c);
    if(bar?.uiType==="health")mlEffectBindings.set(bar,{target:b.target,sprite:b.sprite,context:c});
});
defineJScratchBlock({name:"mlLoadEnemyData",kind:"command",label:"load ML enemy data",category:"mlgame",params:[]},loadMLEnemyCatalog);
defineJScratchBlock({name:"mlEnemyData",kind:"reporter",label:"ML enemy data",category:"mlgame",params:[
    {name:"enemy",label:"ID",default:"training-dummy"},{name:"field",label:"field",default:"stats.health"}
]},(b,c)=>mlReadEnemyData(resolveValue(b.enemy,c),resolveValue(b.field,c)));
defineJScratchBlock({name:"mlSpawnEnemyWave",kind:"command",label:"spawn ML enemy wave",category:"mlgame",params:[
    {name:"enemies",label:"enemies",default:[{"enemy":"training-dummy","x":80,"y":-7,"bar":"above"}]}
]},mlSpawnWave);
defineJScratchBlock({name:"mlRegisterEnemy",kind:"command",label:"register ML enemy",category:"mlgame",params:[
    {name:"sprite",default:"Training Dummy",picker:"sprite"},{name:"template",label:"stats from enemy or character",default:""},
    {name:"stats",label:"stat overrides",default:{}}
]},mlRegisterEnemyActor);
defineJScratchBlock({name:"mlEnemyHealthBar",kind:"command",label:"set ML enemy bar",category:"mlgame",params:[
    {name:"sprite",default:"Training Dummy",picker:"sprite"},{name:"mode",label:"style",default:"above",options:["above","boss","none"]}
]},(b,c)=>mlSetEnemyBar(getContextSprite(b.sprite,c,false),resolveValue(b.mode,c),c));
defineJScratchBlock({name:"mlEnemyInfo",kind:"reporter",label:"ML enemy info",category:"mlgame",params:[
    {name:"enemy",default:1},{name:"field",label:"field",default:"sprite"}
]},(b,c)=>mlReadEnemyInfo(resolveValue(b.enemy,c),resolveValue(b.field,c),c));
defineJScratchBlock({name:"whenMLEnemyDefeated",kind:"container",hat:true,label:"when ML enemy defeated",category:"mlgame",params:[]},()=>{});
defineJScratchBlock({name:"mlDefeatedEnemy",kind:"reporter",label:"defeated ML enemy",category:"mlgame",params:[]},(_b,c)=>c?.defeatedEnemy??"");
defineJScratchBlock({name:"mlNextLivingPartyCharacter",kind:"reporter",label:"next living main character after",category:"mlgame",params:[
    {name:"character",default:""}
]},(b,c)=>{
    const current=String(resolveValue(b.character,c)).trim().toLowerCase();
    const members=["main 1","main 2","main 3"].map(mlTeamSlot);
    const start=current?members.findIndex(member=>member.toLowerCase()===current)+1:0;
    return [...members.slice(start),...members.slice(0,start)].find(member=>
        member&&mlEffectResource(mlEffectTarget(member,c),"health")>0
    )??"";
});
defineJScratchBlock({name:"mlSortActorLayers",kind:"command",label:"sort ML actors by depth",category:"mlgame",params:[
    {name:"sprite",label:"player sprite",default:"Player",picker:"sprite"},
    {name:"baseLayer",label:"from layer",default:0}
]},(b,c)=>mlQueueActorDepth(getContextSprite(b.sprite,c,false),mlEffectNumber(resolveValue(b.baseLayer,c))));
defineJScratchBlock({name:"mlChangeResource",kind:"command",label:"change ML resource",category:"mlgame",params:[{name:"resource",default:"health",options:["health","mana","stamina","energy"]},{name:"target",label:"of",default:"C1",options:["all party members","main party","support party","all enemies"]},{name:"amount",label:"by",default:10},{name:"mode",default:"direct",options:["direct","cost"]}]},(b,c)=>{
    const resource=String(resolveValue(b.resource,c)),amount=mlEffectNumber(resolveValue(b.amount,c)),mode=resolveValue(b.mode,c);
    for(const target of mlSelectedActors(b.target,c))mlChangeEffectResource(target,resource,amount,mode);
});
defineJScratchBlock({name:"mlDealScaledDamage",kind:"command",label:"deal ML damage",category:"mlgame",params:[
    {name:"target",label:"to",default:"Enemy",options:["all party members","main party","support party","all enemies"]},{name:"source",label:"from",default:"active"},
    {name:"percent",label:"damage %",default:100},
    {name:"stat",label:"of",default:"attack",options:["attack","health","defense","mana","stamina","energy","speed","piercing","crit_rate","crit_dmg","mana_regen","stamina_regen","healing_rate","combat_power"]},
    {name:"element",default:"physical",options:["physical","light","shadow","fire","water","wind","earth","glass","lightning","ice","plant","true-light"]},
    {name:"damageType",label:"damage type",default:"any",options:["any","normal","basic","special","ultimate","technical","passive","indirect","periodic"]},
    {name:"details",label:"options",default:{}}
]},(b,c)=>mlDealBlockHit(b,c,true));
defineJScratchBlock({name:"mlDealDamage",kind:"command",label:"deal flat ML damage",category:"mlgame",params:[{name:"amount",default:50},{name:"target",label:"to",default:"Enemy",options:["all party members","main party","support party","all enemies"]},{name:"source",label:"from",default:"C1"},{name:"details",label:"options",default:{}}]},(b,c)=>mlDealBlockHit(b,c));
defineJScratchBlock({name:"mlHitLanded",kind:"reporter",output:"boolean",label:"last ML hit landed?",category:"mlgame",params:[]},(_b,c)=>c?.mlHitLanded===true);
defineJScratchBlock({name:"mlAction",kind:"reporter",label:"ML action value",category:"mlgame",params:[{name:"query",default:"movement",options:["movement","can_move","can_attack","can_special","can_ultimate","can_spend_mana","basic_stage","attack_size","aura_duration","elemental_advantage","fire_infusion","extra_affinity","light_skill_ready","hidden"]},{name:"target",label:"of",default:"C1"}]},(b,c)=>mlActionValue(mlEffectTarget(b.target,c),String(resolveValue(b.query,c))));
defineJScratchBlock({name:"mlMove",kind:"command",label:"move ML actor",category:"mlgame",params:[{name:"target",default:"C1"},{name:"sprite",label:"sprite",default:"Player",picker:"sprite"},{name:"x",label:"by x",default:0},{name:"y",label:"y",default:0}]},(b,c)=>{
    mlMoveAffected(mlEffectTarget(b.target,c),getContextSprite(b.sprite,c),mlEffectNumber(resolveValue(b.x,c)),mlEffectNumber(resolveValue(b.y,c)),c);
});
defineJScratchBlock({name:"mlSkillEvent",kind:"command",label:"run ML skill event",category:"mlgame",params:[{name:"event",default:"dash",options:["dash","swap out","light finishing","lux bind"]},{name:"target",label:"for actor",default:"C1"},{name:"details",default:{}}]},(b,c)=>{
    mlEffectEvent(mlEffectTarget(b.target,c),String(resolveValue(b.event,c)),mlEffectOptions(b.details,c),c);
});
defineJScratchBlock({name:"mlLoadSkills",kind:"command",label:"load ML party skills",category:"mlgame",params:[]},mlLoadSkillCatalog);
defineJScratchBlock({name:"mlSkillData",kind:"reporter",label:"ML skill info",category:"mlgame",params:[
    {name:"character",default:"C1"},{name:"slot",default:"basic",options:["basic","special1","special2","technical","ultimate"]},{name:"field",default:"icon"}
]},mlSkillRead);
defineJScratchBlock({name:"mlUseSkill",kind:"command",label:"prepare ML skill cast",category:"mlgame",params:[
    {name:"character",default:"C1"},{name:"slot",default:"basic",options:["basic","special1","special2","technical","ultimate"]},{name:"stage",label:"stage",default:"auto"}
]},mlUseWorldSkill);
defineJScratchBlock({name:"mlSkillCast",kind:"reporter",label:"current ML skill cast",category:"mlgame",params:[{name:"field",default:"stage"}]},mlReadSkillCast);
defineJScratchBlock({name:"mlWorldDash",kind:"command",label:"dash with ML character",category:"mlgame",params:[{name:"target",default:"active"},{name:"distance",default:34},{name:"cost",label:"stamina cost",default:20}]},mlDashInWorld);
defineJScratchBlock({name:"mlDashResult",kind:"reporter",label:"last dash result",category:"mlgame",params:[]},(_b,c)=>c?.mlDashResult??"");

// <----- Combat & Animation: build skills from visible blocks (animations, hitboxes, who gets hit). ----->
defineJScratchBlock({name:"playFrames",kind:"command",label:"play costume frames",category:"combat",params:[{name:"name",default:"Player",picker:"sprite"},{name:"path",default:"images/world/avery/fx/swing_{n}.png"},{name:"frames",default:4},{name:"fps",default:10},{name:"play",default:"once",options:["once","once and wait","loop"]}]},(b,c)=>actionPlayFrames(b,c));
defineJScratchBlock({name:"setAnimationSpeed",kind:"command",label:"set animation speed",category:"combat",params:[{name:"name",default:"Player",picker:"sprite"},{name:"multiplier",label:"× speed",default:1}]},(b,c)=>{const s=getContextSprite(b.name,c);if(s){spriteAnimationClock(s);const v=Number(resolveValue(b.multiplier,c));s.animationSpeed=Number.isFinite(v)?Math.max(0,v):1;}});
defineJScratchBlock({name:"setGifFPS",kind:"command",label:"set GIF frame rate",category:"sprite",params:[{name:"name",default:"Player",picker:"sprite"},{name:"fps",label:"frames / second",default:12}]},(b,c)=>{
    const s=getContextSprite(b.name,c),fps=Number(resolveValue(b.fps,c));
    if(!Number.isFinite(fps)||fps<0)throw new Error("GIF frame rate must be a non-negative number (0 uses original timing)");
    if(s)s.gifFPS=fps;
});
defineJScratchBlock({name:"animationSpeed",kind:"reporter",label:"animation speed of",category:"combat",params:[{name:"name",default:"Player",picker:"sprite"}]},(b,c)=>spriteAnimationSpeed(getContextSprite(b.name,c)));
defineJScratchBlock({name:"angleToPoint",kind:"reporter",label:"angle from",category:"combat",params:[{name:"name",default:"Player",picker:"sprite"},{name:"x",label:"to x",default:0},{name:"y",label:"y",default:0}]},(b,c)=>{const s=getContextSprite(b.name,c);if(!s)return 0;const p=getSpriteWorldGeometry(s);return aimDegrees(Number(resolveValue(b.x,c))-p.x,p.y-Number(resolveValue(b.y,c)));});
defineJScratchBlock({name:"joystickActive",kind:"reporter",output:"boolean",label:"joystick held?",category:"sensing",params:[]},()=>stickHeld());
defineJScratchBlock({name:"joystickAngle",kind:"reporter",label:"joystick angle",category:"sensing",params:[]},()=>stickAngle());
defineJScratchBlock({name:"joystickStrength",kind:"reporter",label:"joystick strength",category:"sensing",params:[]},()=>stickStrength());
defineJScratchBlock({name:"mouseOnStage",kind:"reporter",output:"boolean",label:"mouse on stage?",category:"sensing",params:[]},()=>pointerSeenOnStage());
defineJScratchBlock({name:"pointerOverUI",kind:"reporter",output:"boolean",label:"pointer over UI?",category:"sensing",params:[]},()=>{UI_INPUT.wantsHover=true;const hit=uiPointerTarget();return !!hit&&!!hit.isUI;});
defineJScratchBlock({name:"isTouchScreen",kind:"reporter",output:"boolean",label:"touch screen?",category:"sensing",params:[]},()=>touchScreen());
defineJScratchBlock({name:"animationPlaying",kind:"reporter",output:"boolean",label:"frames playing?",category:"combat",params:[{name:"name",default:"Player",picker:"sprite"}]},(b,c)=>!!getContextSprite(b.name,c)?.frameAnimation);
defineJScratchBlock({name:"placeInFront",kind:"command",label:"place in front of",category:"combat",params:[{name:"name",default:"Slash",picker:"sprite"},{name:"of",default:"Player",picker:"sprite"},{name:"distance",default:30},{name:"side",default:0}]},(b,c)=>actionPlaceInFront(b,c));
defineJScratchBlock({name:"facingAngle",kind:"reporter",label:"facing angle of",category:"combat",params:[{name:"name",default:"Player",picker:"sprite"}]},(b,c)=>{const s=getContextSprite(b.name,c);return s?spriteFacingAngle(s):0;});
defineJScratchBlock({name:"pointTowards",kind:"command",label:"point towards",category:"combat",params:[{name:"name",default:"Orb",picker:"sprite"},{name:"target",default:"Training Dummy",picker:"sprite"}]},(b,c)=>actionPointTowards(b,c));
defineJScratchBlock({name:"moveSteps",kind:"command",label:"move steps forward",category:"combat",params:[{name:"name",default:"Orb",picker:"sprite"},{name:"steps",default:5}]},(b,c)=>actionMoveSteps(b,c));
defineJScratchBlock({name:"forEachHit",kind:"container",label:"for each hit by",category:"combat",params:[{name:"hitbox",default:"self",picker:"sprite"},{name:"who",label:"on",default:"enemies",options:["enemies","players","anyone","Active Enemies"]},{name:"once",label:"once each",default:true,picker:"boolean"}]},(b,c)=>combatForEachHit(b,c));
defineJScratchBlock({name:"hitTarget",kind:"reporter",label:"hit target",category:"combat",params:[]},(_b,c)=>{const t=c?.hitTargets?.at(-1);return t?combatName(t):"";});
defineJScratchBlock({name:"clearHits",kind:"command",label:"clear hits of",category:"combat",params:[{name:"hitbox",default:"self",picker:"sprite"}]},(b,c)=>{const s=getContextSprite(b.hitbox,c);if(s)s.hitMemory=new Set();});
defineJScratchBlock({name:"nearestTarget",kind:"reporter",label:"nearest",category:"combat",params:[{name:"who",default:"enemies"},{name:"from",label:"to",default:"Player",picker:"sprite"},{name:"range",label:"within",default:200}]},(b,c)=>{const from=getContextSprite(b.from,c);if(!from)return "";const t=combatNearest(from,resolveValue(b.who,c),Number(resolveValue(b.range,c))||0);return t?combatName(t):"";});
defineJScratchBlock({name:"targetsInRange",kind:"reporter",label:"how many",category:"combat",params:[{name:"who",default:"enemies"},{name:"from",label:"within range of",default:"Player",picker:"sprite"},{name:"range",default:120}]},(b,c)=>{const from=getContextSprite(b.from,c);if(!from)return 0;const range=Number(resolveValue(b.range,c))||0;return combatCandidates(resolveValue(b.who,c)).filter(s=>s!==from&&combatDistance(from,s)<=range).length;});

// Contact events/reporters retain a distinct target in each concurrent handler.
defineJScratchBlock({name:"whenTouching",kind:"container",hat:true,label:"when sprite starts touching",category:"sensing",params:[{name:"name",default:"Attack",picker:"sprite"},{name:"target",label:"target",default:"enemies"}]},()=>{});
defineJScratchBlock({name:"touchingId",kind:"reporter",label:"touching sprite ID",category:"sensing",params:[]},(_b,c)=>{const target=c?.hitTargets?.at(-1);return target?combatName(target):"";});
defineJScratchBlock({name:"touchingSourceId",kind:"reporter",label:"touching source ID",category:"sensing",params:[]},(_b,c)=>c?.touchingSource?combatName(c.touchingSource):"");
defineJScratchBlock({name:"touchingSpriteId",kind:"reporter",label:"touching sprite ID of",category:"sensing",params:[{name:"name",default:"Player",picker:"sprite"},{name:"target",label:"touching",default:"enemies"}]},touchingMatch);
defineJScratchBlock({name:"mlEnemyTemplate",kind:"command",label:"set enemy clone template",category:"mlgame",params:[{name:"sprite",default:"Enemy",picker:"sprite"},{name:"template",label:"enemy ID",default:"training-dummy"},{name:"stats",label:"stat overrides",default:{}}]},mlConfigureEnemyTemplate);
