/* MOTION BLOCKS */

const motionSprite=(n,c=null)=>getContextSprite(n,c);
const motionNum=(v,d=0,c=null)=>{
    v=Number(resolveValue(v,c));
    return Number.isFinite(v)?v:d;
};
const normDeg=v=>((v%360)+360)%360;
const recordMotionBlock=(type,data)=>ENGINE.recordBlock(createBlock(type,data));

registerBlock("moveTo",async(block,c)=>{
    const s=motionSprite(block.name,c);
    if(!s)return;
    moveSpriteWithSolids(s,motionNum(block.x,0,c),motionNum(block.y,0,c),c);
});

registerBlock("move",async(block,c)=>{
    const s=motionSprite(block.name,c);
    if(!s)return;
    moveSpriteWithSolids(s,s.x+motionNum(block.x,0,c),s.y+motionNum(block.y,0,c),c);
});

/* REPORTERS */

registerReporter("spriteX",(v,c)=>motionSprite(v.name,c)?.x??0);
registerReporter("spriteY",(v,c)=>motionSprite(v.name,c)?.y??0);
registerReporter("spriteDirection",(v,c)=>motionSprite(v.name,c)?.rotation??0);
registerReporter("isMobile",()=>ENGINE.mobile===true);

registerBlock("moveToSprite",async(block,c)=>{
    const s=motionSprite(block.name,c),t=motionSprite(block.target,c);
    if(!s||!t)return;
    const position=spriteTargetPosition(s,t);
    moveSpriteWithSolids(s,position.x,position.y,c);
});

registerBlock("facing",async(block,c)=>{
    const s=motionSprite(block.name,c);
    if(!s)return;
    s.flipX=s.flipY=1;
    switch(String(resolveValue(block.facing,c)).toLowerCase()){
        case"left":s.flipX=-1;break;
        case"down":s.flipY=-1;break;
    }
});

registerBlock("direction",async(block,c)=>{
    const s=motionSprite(block.name,c);
    if(s)s.rotation=normDeg(motionNum(block.direction,0,c));
});

registerBlock("turn",async(block,c)=>{
    const s=motionSprite(block.name,c);
    if(s)s.rotation=normDeg(s.rotation+motionNum(block.amount,0,c));
});


/* GLIDE */

async function glideSprite(s,x,y,time,context){
    if(!s)return;

    x=Number(resolveValue(x,context));
    y=Number(resolveValue(y,context));
    time=Number(resolveValue(time,context));

    if(!Number.isFinite(x)||!Number.isFinite(y))return;
    if(!Number.isFinite(time)||time<0)time=0;


    if(!time){
        moveSpriteWithSolids(s,x,y,context);
        return;
    }

    const sx=s.x,sy=s.y,start=runtimeClock(context),duration=time*1000;
    while(contextActive(context)){
        const progress=context?.stepping?1:Math.min(1,(runtimeClock(context)-start)/duration);moveSpriteWithSolids(s,sx+(x-sx)*progress,sy+(y-sy)*progress,context);
        if(progress>=1)break;await runtimeWait(0,context,true);
    }
}

registerBlock("glideTo",async(block,c)=>{
    const s=motionSprite(block.name,c);
    if(s)await glideSprite(s,block.x,block.y,block.time,c);
});

registerBlock("glideToSprite",async(block,c)=>{
    const s=motionSprite(block.name,c),t=motionSprite(block.target,c);
    if(!s||!t)return;
    const position=spriteTargetPosition(s,t);
    await glideSprite(s,position.x,position.y,block.time,c);
});


/* MOTION API */

function moveTo(name,x,y){
    return recordMotionBlock("moveTo",{name,x,y});
}

function moveBy(name,x,y){
    return recordMotionBlock("move",{name,x,y});
}

function spriteX(name){
    return createReporter("spriteX",{name});
}

function spriteY(name){
    return createReporter("spriteY",{name});
}

function spriteDirection(name){
    return createReporter("spriteDirection",{name});
}

function isMobile(){
    return createReporter("isMobile");
}

function moveToSprite(name,target){
    return recordMotionBlock("moveToSprite",{name,target});
}

function facing(name,value){
    return recordMotionBlock("facing",{name,facing:value});
}

function direction(name,value){
    return recordMotionBlock("direction",{name,direction:value});
}

function turn(name,amount){
    return recordMotionBlock("turn",{name,amount});
}

function glideTo(name,x,y,time){
    return recordMotionBlock("glideTo",{name,x,y,time});
}

function glideToSprite(name,target,time){
    return recordMotionBlock("glideToSprite",{name,target,time});
}
// World centers (default), or logical center distances from canvas/screen sides.
function spriteCoordinateMode(name,mode){return recordMotionBlock("spriteCoordinateMode",{name,mode});}
function coordinateModeOfSprite(name){return createReporter("coordinateModeOfSprite",{name});}
function setSpriteCoordinateMode(sprite,mode){
    const value=mode===true?"canvas":mode===false?"world":String(mode).toLowerCase();
    const normalized=value;
    if(!["world","canvas","screen"].includes(normalized))throw new Error("Coordinate mode must be world, canvas or screen");
    sprite.coordinateMode=normalized;
    if(normalized!=="world"&&(ENGINE.camera.follow===sprite||(!sprite.isClone&&ENGINE.camera.follow===sprite.name)))ENGINE.camera.follow=null;
}
registerBlock("spriteCoordinateMode",(b,c)=>{const s=getContextSprite(b.name,c);if(s)setSpriteCoordinateMode(s,resolveValue(b.mode,c));});
registerReporter("coordinateModeOfSprite",(b,c)=>getContextSprite(b.name,c)?.coordinateMode||"world");

// Select logical axes; x/y measure from the selected sides to the sprite center.
function coordinatePlane(name,horizontal="left",vertical="top"){
    return recordMotionBlock("coordinatePlane",{name,horizontal,vertical});
}
registerBlock("coordinatePlane",(b,c)=>{
    const s=motionSprite(b.name,c);if(!s)return;
    const side=v=>{v=String(resolveValue(v,c)).toLowerCase();return v==="center"?"middle":v;};
    const horizontal=side(b.horizontal),vertical=side(b.vertical);
    if(!["left","middle","right"].includes(horizontal)||!["top","middle","bottom"].includes(vertical))
        throw new Error("Coordinate plane requires left/middle/right and top/middle/bottom");
    setSpriteCoordinateMode(s,s.coordinateMode==="screen"?"screen":"canvas");
    s.coordinateHorizontal=horizontal;s.coordinateVertical=vertical;
});


/* ACTION MOVEMENT: top-down helpers for skills. Rotation 0 points right, 90 down, 180 left, 270 up. */
const FACING_ANGLES={right:0,down:90,left:180,up:270};
// Uses the sprite variable "Facing" (up/down/left/right or a number of degrees), else the sprite's rotation.
function spriteFacingAngle(s){
    const value=s?.variables?.Facing;
    if(typeof value==="string"&&Object.hasOwn(FACING_ANGLES,value.trim().toLowerCase()))return FACING_ANGLES[value.trim().toLowerCase()];
    if(value!==undefined&&value!==""&&Number.isFinite(Number(value)))return normDeg(Number(value));
    return normDeg(Number(s?.rotation)||0);
}
function actionPlaceInFront(b,c){
    const s=motionSprite(b.name,c),of=motionSprite(b.of,c);if(!s||!of)return;
    const angle=spriteFacingAngle(of),radians=angle*Math.PI/180,distance=motionNum(b.distance,0,c),side=motionNum(b.side,0,c);
    const p=getSpriteWorldGeometry(of),x=p.x+Math.cos(radians)*distance+Math.sin(radians)*side,y=p.y-Math.sin(radians)*distance+Math.cos(radians)*side;
    const target=worldPointForSprite(s,x,y);s.x=target.x;s.y=target.y;s.rotation=angle;
}
function actionPointTowards(b,c){
    const s=motionSprite(b.name,c),t=motionSprite(b.target,c);if(!s||!t||s===t)return;
    const a=getSpriteWorldGeometry(s),q=getSpriteWorldGeometry(t);
    if(a.x!==q.x||a.y!==q.y)s.rotation=normDeg(Math.atan2(-(q.y-a.y),q.x-a.x)*180/Math.PI);
}
function actionMoveSteps(b,c){
    const s=motionSprite(b.name,c);if(!s)return;
    const steps=motionNum(b.steps,0,c),radians=(Number(s.rotation)||0)*Math.PI/180,dx=Math.cos(radians)*steps,dy=-Math.sin(radians)*steps;
    // Screen/canvas sprites move in their own plane (y grows downward from a top edge).
    if(isCanvasSprite(s)){s.x+=s.coordinateHorizontal==="right"?-dx:dx;s.y+=s.coordinateVertical==="top"?-dy:dy;return;}
    moveSpriteWithSolids(s,s.x+dx,s.y+dy,c);
}

/* COSTUME FRAMES: play numbered images ("…/slash_{n}.png" with n = 1..frames). Another costume change stops it.
   The fps input is read again every frame, so a variable there changes the speed while it plays, and the
   sprite's "set animation speed" multiplier applies on top. */
function actionPlayFrames(b,c){
    const s=motionSprite(b.name,c);if(!s||s.deleted||s.isUI)return;
    const pattern=String(resolveValue(b.path,c)),count=Math.max(1,Math.floor(motionNum(b.frames,1,c)));
    const mode=String(resolveValue(b.play,c)||"once").toLowerCase(),loop=mode==="loop";
    const paths=Array.from({length:count},(_,i)=>pattern.replace(/\{n\}/g,String(i+1)));
    for(const path of paths)loadImageAsset(path);
    let fps=Math.max(0,motionNum(b.fps,12,c));
    const token={paths:new Set(paths)};s.frameAnimation=token;
    const run=async context=>{
        let last=runtimeClock(context),progress=0,started=false;
        while(contextActive(context)&&s.frameAnimation===token&&!s.deleted){
            if(started&&s.costume&&!token.paths.has(s.costume))break; // Someone set another costume: stop quietly.
            const now=runtimeClock(context),live=Number(resolveValue(b.fps,c));
            if(Number.isFinite(live))fps=Math.max(0,live);
            progress+=(now-last)/1000*fps*spriteAnimationSpeed(s);last=now;
            const index=Math.floor(progress);
            if(!loop&&index>=count)break;
            const path=paths[index%count];
            if(s.costume!==path)s.setCostume(path,s.scale);
            started=true;
            await runtimeWait(0,context,true);
        }
        if(s.frameAnimation===token)s.frameAnimation=null;
    };
    if(mode==="once and wait")return run(c);
    const child=createScriptContext(c?.clone||null);child.scriptName=(c?.scriptName||"Script")+" (animation)";child.group=c?.group;
    ENGINE.activeScripts.add(child);
    run(child).catch(error=>reportRuntimeError(error,null,child)).finally(()=>ENGINE.activeScripts.delete(child));
}
