/* SENSING BLOCKS */

const SENSING={
    mouseX:0,mouseY:0,leftClick:false,rightClick:false,keys:{},
    pointerType:"",touchIds:new Set() // Active screen touches (not on-screen controls).
};

let lastPointerClient=null;
function getMousePosition(event){
    lastPointerClient={x:event.clientX,y:event.clientY};
    if(event.pointerType)SENSING.pointerType=event.pointerType;
    refreshMousePosition();
}
// The canvas rect only changes on resize (resizeGame/requestResize clear it), so
// pointer moves no longer force a layout read each time.
function refreshMousePosition(){
    if(!lastPointerClient)return;
    let rect=ENGINE.canvasRect;
    if(!rect){rect=canvas.getBoundingClientRect();if(rect.width>0&&rect.height>0)ENGINE.canvasRect=rect;}
    if(rect.width<=0||rect.height<=0)return;
    const scaleX=canvas.width/rect.width;
    const scaleY=canvas.height/rect.height;

    SENSING.mouseX=(lastPointerClient.x-rect.left)*scaleX;
    SENSING.mouseY=(lastPointerClient.y-rect.top)*scaleY;
}

function getCanvasPoint(){
    return{
        x:(SENSING.mouseX-canvas.width/2)/ENGINE.unitScale+ENGINE.camera.x,
        y:-(SENSING.mouseY-canvas.height/2)/ENGINE.unitScale+ENGINE.camera.y
    };
}

function sensingValue(type,evaluate){
    return createReporter(type,{evaluate});
}

function sensingSprite(name,c=null){
    return getContextSprite(name,c);
}


/* TOUCHING */

function sensingTarget(s){s?.prepareFrame?.();return s&&!s.deleted&&s.loaded&&s.visible&&s.touchable!==false;}
// Shared axis-aligned world bounds of a sprite's full rotated costume box.
function spriteWorldBounds(s){
    let left=Infinity,right=-Infinity,bottom=Infinity,top=-Infinity;
    for(const p of spriteCorners(s)){if(p.x<left)left=p.x;if(p.x>right)right=p.x;if(p.y<bottom)bottom=p.y;if(p.y>top)top=p.y;}
    return {left,right,bottom,top};
}
function spriteCorners(s){
    s=getSpriteWorldGeometry(s);
    const angle=s.rotation*Math.PI/180,cos=Math.cos(angle),sin=Math.sin(angle);
    return [[-1,-1],[1,-1],[1,1],[-1,1]].map(([x,y])=>{
        const dx=x*s.width/2,dy=y*s.height/2;
        return {x:s.x+dx*cos+dy*sin,y:s.y-dx*sin+dy*cos};
    });
}
function spritePointToPixel(s,point,mask){
    s=getSpriteWorldGeometry(s);
    const angle=s.rotation*Math.PI/180,cos=Math.cos(angle),sin=Math.sin(angle);
    const dx=point.x-s.x,dy=point.y-s.y;
    return {
        x:(.5+(dx*cos-dy*sin)/(s.width*s.flipX))*mask.width,
        y:(.5-(dx*sin+dy*cos)/(s.height*s.flipY))*mask.height
    };
}
function pointerInStage(){
    const area=stageVisibleArea(),scale=ENGINE.baseUnitScale;
    return !(SENSING.mouseX<area.left*scale||SENSING.mouseX>=(area.left+area.width)*scale||SENSING.mouseY<0||SENSING.mouseY>=area.height*scale);
}
// Shared pixel-accurate pointer test for touchingMouse, click hats and UI hover.
function mouseOverSprite(target,pressing=false){
    // A lifted finger is not hovering: touch hover ends with the last touch.
    if(!pressing&&SENSING.pointerType==="touch"&&!SENSING.touchIds.size)return false;
    if(!pointerInStage()||!sensingTarget(target))return false;
    const point=getCanvasPoint(),bounds=spriteWorldBounds(target);
    if(point.x<bounds.left||point.x>bounds.right||point.y<bounds.bottom||point.y>bounds.top)return false;
    const mask=getImagePixels(target.image);if(!mask)return false;
    const pixel=spritePointToPixel(target,point,mask);
    const x=Math.floor(pixel.x),y=Math.floor(pixel.y);
    return x>=0&&y>=0&&x<mask.width&&y<mask.height&&mask.pixels[(y*mask.width+x)*4+3]>0;
}
function touchingMouse(sprite){
    return sensingValue("touchingMouse",c=>mouseOverSprite(sensingSprite(sprite,c)));
}
const collisionGeometry=new WeakMap();
// Size/rotation/flip-dependent offsets are cached per shape, so a sprite that only
// moves re-applies its position without recomputing mask-relative offsets.
const collisionShapes=new WeakMap();
function spriteCollisionGeometry(s){
    const mask=getImagePixels(s.image);if(!mask)return null;
    const geometrySprite=getSpriteWorldGeometry(s);
    const shapeKey=geometrySprite.width+"|"+geometrySprite.height+"|"+geometrySprite.rotation+"|"+geometrySprite.flipX+"|"+geometrySprite.flipY;
    const key=geometrySprite.x+"|"+geometrySprite.y+"|"+shapeKey;
    const cached=collisionGeometry.get(s);
    if(cached?.mask===mask&&cached.key===key)return cached;
    const angle=geometrySprite.rotation*Math.PI/180,cos=Math.cos(angle),sin=Math.sin(angle);
    let shape=collisionShapes.get(s);
    if(shape?.mask!==mask||shape.key!==shapeKey){
        const offset=(x,y)=>[(x/mask.width-.5)*geometrySprite.width*geometrySprite.flipX,(.5-y/mask.height)*geometrySprite.height*geometrySprite.flipY];
        shape={mask,key:shapeKey,offsets:mask.rectangles.map(r=>[offset(r.x,r.y),offset(r.x+r.width,r.y),offset(r.x+r.width,r.y+r.height),offset(r.x,r.y+r.height)])};
        collisionShapes.set(s,shape);
    }
    const rectangles=shape.offsets.map(corners=>{
        const rect={points:new Array(4),left:Infinity,right:-Infinity,bottom:Infinity,top:-Infinity};
        for(let i=0;i<4;i++){
            const dx=corners[i][0],dy=corners[i][1],p={x:geometrySprite.x+dx*cos+dy*sin,y:geometrySprite.y-dx*sin+dy*cos};
            rect.points[i]=p;
            if(p.x<rect.left)rect.left=p.x;if(p.x>rect.right)rect.right=p.x;if(p.y<rect.bottom)rect.bottom=p.y;if(p.y>rect.top)rect.top=p.y;
        }
        return rect;
    });
    const geometry={mask,key,rectangles,axes:[{x:cos,y:-sin},{x:sin,y:cos}],
        left:Infinity,right:-Infinity,bottom:Infinity,top:-Infinity};
    for(const r of rectangles){geometry.left=Math.min(geometry.left,r.left);geometry.right=Math.max(geometry.right,r.right);geometry.bottom=Math.min(geometry.bottom,r.bottom);geometry.top=Math.max(geometry.top,r.top);}
    collisionGeometry.set(s,geometry);return geometry;
}
function collisionBoundsOverlap(a,b){return a.left<b.right&&b.left<a.right&&a.bottom<b.top&&b.bottom<a.top;}
function collisionRectanglesOverlap(a,b,axes){
    if(!collisionBoundsOverlap(a,b))return false;
    for(const axis of axes){
        let minA=Infinity,maxA=-Infinity,minB=Infinity,maxB=-Infinity;
        for(const p of a.points){const n=p.x*axis.x+p.y*axis.y;minA=Math.min(minA,n);maxA=Math.max(maxA,n);}
        for(const p of b.points){const n=p.x*axis.x+p.y*axis.y;minB=Math.min(minB,n);maxB=Math.max(maxB,n);}
        if(maxA<=minB||maxB<=minA)return false;
    }
    return true;
}
// Pixel-accurate overlap of two sprite objects. Shared by touchingSprite and combat hit tests.
function spritesOverlap(a,b){
        if(!sensingTarget(a)||!sensingTarget(b))return false;
        // Reject separated full costume bounds before reading masks or building geometry.
        if(!collisionBoundsOverlap(spriteWorldBounds(a),spriteWorldBounds(b)))return false;
        const A=spriteCollisionGeometry(a),B=spriteCollisionGeometry(b);
        if(!A||!B||!collisionBoundsOverlap(A,B))return false;
        const axes=[...A.axes,...B.axes];
        for(const left of A.rectangles)for(const right of B.rectangles)
            if(collisionRectanglesOverlap(left,right,axes))return true;
        return false;
}
function touchingSprite(sprite,sprite2){
    return sensingValue("touchingSprite",c=>spritesOverlap(sensingSprite(sprite,c),sensingSprite(sprite2,c)));
}
function spriteHasColor(sprite,color_hex){
    return sensingValue("spriteHasColor",c=>{
        const target=sensingSprite(sprite,c),color=parseColor(resolveValue(color_hex,c));
        if(!sensingTarget(target)||!color)return false;
        const mask=getImagePixels(target.image);if(!mask)return false;
        const key=(color.r<<16)|(color.g<<8)|color.b;
        if(mask.colors.has(key))return mask.colors.get(key);
        let found=false;
        for(let i=0;i<mask.pixels.length;i+=4){
            const data=mask.pixels;
            if(data[i+3]&&data[i]===color.r&&data[i+1]===color.g&&data[i+2]===color.b){found=true;break;}
        }
        if(mask.colors.size>=128)mask.colors.delete(mask.colors.keys().next().value);
        mask.colors.set(key,found);return found;
    });
}
// Preserve the existing own-costume API. The stage-contact variant is explicit.
const touchingColor=spriteHasColor;
let stageColorCanvas=null,stageMaskCanvas=null;
function touchingStageColor(sprite,color_hex){
    return sensingValue("touchingStageColor",c=>{
        const target=sensingSprite(sprite,c),color=parseColor(resolveValue(color_hex,c));
        if(!sensingTarget(target)||!color)return false;
        const bounds=spriteWorldBounds(target),left=Math.floor(bounds.left),top=Math.ceil(bounds.top);
        const width=Math.max(1,Math.ceil(bounds.right-left)),height=Math.max(1,Math.ceil(top-bounds.bottom));
        const stage=stageColorCanvas||=document.createElement("canvas"),mask=stageMaskCanvas||=document.createElement("canvas");
        if(stage.width!==width||stage.height!==height){stage.width=mask.width=width;stage.height=mask.height=height;}
        const sc=stage.getContext("2d",{willReadFrequently:true}),mc=mask.getContext("2d",{willReadFrequently:true});
        sc.clearRect(0,0,width,height);mc.clearRect(0,0,width,height);
        sc.fillStyle=ENGINE.background;sc.fillRect(0,0,width,height);
        if(ENGINE.backgroundLoaded){
            // Same world size as drawBackground (declared canvas width), not a fixed 640.
            const effect=applyCanvasEffects(),w=ENGINE.width*(Number(ENGINE.backgroundScale)||1),h=w*ENGINE.backgroundImage.naturalHeight/ENGINE.backgroundImage.naturalWidth;
            if(effect){sc.globalAlpha=1-effect.ghost/100;sc.drawImage(effect.source,-w/2-left,top-h/2,w,h);sc.globalAlpha=1;}
        }
        const paint=(context,s)=>{
            const effect=applySpriteEffects(s);if(!effect)return;
            context.save();context.globalAlpha=1;context.imageSmoothingEnabled=false;
            const geometry=getSpriteWorldGeometry(s);
            context.translate(geometry.x-left,top-geometry.y);context.rotate(geometry.rotation*Math.PI/180);context.scale(geometry.flipX,geometry.flipY);
            context.drawImage(effect.source,-geometry.width/2,-geometry.height/2,geometry.width,geometry.height);context.restore();
        };
        updateSpriteOrder();
        for(const s of ENGINE.spriteOrder)if(s!==target&&!s.deleted&&s.visible&&s.loaded&&!spriteUsesEffectHud(s))paint(sc,s);
        paint(mc,target);
        try{
            const pixels=sc.getImageData(0,0,width,height).data,alpha=mc.getImageData(0,0,width,height).data;
            for(let i=0;i<pixels.length;i+=4)if(alpha[i+3]&&pixels[i]===color.r&&pixels[i+1]===color.g&&pixels[i+2]===color.b)return true;
        }catch(error){stageColorCanvas=stageMaskCanvas=null;throw new Error("Cannot read stage colors; use same-origin or CORS-enabled images: "+error.message);}
        return false;
    });
}

function parseColor(color){
    color=String(color).replace(/^#/,"").trim();

    if(/^[0-9a-f]{3}$/i.test(color))
        color=color.split("").map(c=>c+c).join("");

    if(!/^[0-9a-f]{6}$/i.test(color))return null;

    return{
        r:parseInt(color.substring(0,2),16),
        g:parseInt(color.substring(2,4),16),
        b:parseInt(color.substring(4,6),16)
    };
}


/* DISTANCE */

function distanceMouse(sprite){
    return sensingValue("distanceMouse",c=>{
        const targetSprite=sensingSprite(sprite,c);
        if(!targetSprite||targetSprite.deleted)return 0;

        const mouseWorld=getCanvasPoint(),mouse=worldPointForSprite(targetSprite,mouseWorld.x,mouseWorld.y);

        return Math.hypot(
            targetSprite.x-mouse.x,
            targetSprite.y-mouse.y
        );
    });
}

function distanceSprite(sprite,sprite2){
    return sensingValue("distanceSprite",c=>{
        const a=sensingSprite(sprite,c),b=sensingSprite(sprite2,c);
        if(!a||!b||a.deleted||b.deleted)return 0;

        const position=spriteTargetPosition(a,b);
        return Math.hypot(a.x-position.x,a.y-position.y);
    });
}


/* KEYBOARD / POINTER */

const KEY_ALIASES={
    rightarrow:"arrowright",
    leftarrow:"arrowleft",
    uparrow:"arrowup",
    downarrow:"arrowdown",
    space:" ",
    shift:"shift",
    leftclick:"leftclick",
    rightclick:"rightclick"
};
function keyPressed(key){
    return sensingValue("keyPressed",c=>{
        let value=String(resolveValue(key,c)).toLowerCase();

        value=KEY_ALIASES[value]||value;

        return!!SENSING.keys[value];
    });
}


/* MOUSE */

function mouseX(){
    return sensingValue("mouseX",()=>getCanvasPoint().x);
}

function mouseY(){
    return sensingValue("mouseY",()=>getCanvasPoint().y);
}


/* DATE / TIME */

function currentYear(){
    return sensingValue("currentYear",()=>new Date().getFullYear());
}

function currentMonth(){
    return sensingValue("currentMonth",()=>new Date().getMonth()+1);
}

function currentDay(){
    return sensingValue("currentDay",()=>new Date().getDate());
}

function currentHour(){
    return sensingValue("currentHour",()=>new Date().getHours());
}

function currentMin(){
    return sensingValue("currentMin",()=>new Date().getMinutes());
}


/* INPUT EVENTS */

window.addEventListener("pointermove",event=>{
    getMousePosition(event);
});

window.addEventListener("pointerdown",event=>{
    getMousePosition(event);

    /*
     * Primary pointer = left click.
     * This includes the primary mouse button and a finger press
     * on mobile/touch devices.
     */
    if(event.pointerType==="touch")SENSING.touchIds.add(event.pointerId);
    // Any screen touch counts, so a second finger still taps while another finger
    // holds the on-screen controls (those stop their own events).
    if((event.isPrimary||event.pointerType==="touch")&&event.button===0){
        SENSING.leftClick=true;
        SENSING.keys.leftclick=true;
    }

    /*
     * Right mouse button only.
     * Touch/pointer events with button 2 are not treated as
     * leftclick and do not overwrite the special rightclick state.
     */
    if(event.pointerType==="mouse"&&event.button===2){
        SENSING.rightClick=true;
        SENSING.keys.rightclick=true;
    }
});

function releaseTouch(event){
    SENSING.touchIds.delete(event.pointerId);
    if(!SENSING.touchIds.size){SENSING.leftClick=false;SENSING.keys.leftclick=false;}
}
window.addEventListener("pointerup",event=>{
    if(event.pointerType==="touch")releaseTouch(event);
    else if(event.isPrimary&&event.button===0){
        SENSING.leftClick=false;
        SENSING.keys.leftclick=false;
    }

    if(event.pointerType==="mouse"&&event.button===2){
        SENSING.rightClick=false;
        SENSING.keys.rightclick=false;
    }
});

window.addEventListener("pointercancel",event=>{
    if(event.pointerType==="touch")releaseTouch(event);
    else if(event.isPrimary){
        SENSING.leftClick=false;
        SENSING.keys.leftclick=false;
    }

    if(event.pointerType==="mouse"){
        SENSING.rightClick=false;
        SENSING.keys.rightclick=false;
    }
});

window.addEventListener("keydown",event=>{
    SENSING.keys[event.key.toLowerCase()]=true;
});

window.addEventListener("keyup",event=>{
    SENSING.keys[event.key.toLowerCase()]=false;
});

window.addEventListener("blur",()=>{
    SENSING.keys={};SENSING.touchIds.clear();
    SENSING.leftClick=false;
    SENSING.rightClick=false;
});

window.addEventListener("contextmenu",event=>event.preventDefault());

// Seconds elapsed in the latest simulation frame; use for frame-independent motion.
function deltaTime(){return createReporter("deltaTime");}
registerReporter("deltaTime",()=>ENGINE.deltaTime);


/* ON-SCREEN TOUCH CONTROLS */

// Opt-in movement stick for touch screens. It presses the arrow keys, so
// existing keyPressed("leftarrow") scripts work unchanged. Touches in its
// lower-left zone stop there: they never move the mouse or count as leftclick.
const TOUCH_CONTROLS={mode:"off",element:null,pad:null,knob:null,pointerId:null,rect:null,keys:new Set()};
function touchScreen(){
    try{
        // Touch-first devices (phones, tablets): the main pointer is a finger and nothing can hover.
        // Laptops with a touch screen still have a mouse or trackpad, so they count as desktop.
        if(typeof window.matchMedia==="function")return window.matchMedia("(pointer: coarse)").matches&&!window.matchMedia("(hover: hover)").matches;
        return typeof navigator!=="undefined"&&navigator.maxTouchPoints>0;
    }catch{return false;}
}
// x right / y down, in pad radii. Eight directions with a small dead zone.
function setTouchDirection(x,y){
    const length=Math.hypot(Number(x)||0,Number(y)||0),next=new Set();
    // Analog stick for 360° aiming (x right, y down, length 0..1); the arrow keys below stay 8-way.
    TOUCH_CONTROLS.stick={x:Number(x)||0,y:Number(y)||0,length};
    if(length>.3){
        const nx=x/length,ny=y/length;
        if(nx<-.38)next.add("arrowleft");if(nx>.38)next.add("arrowright");
        if(ny<-.38)next.add("arrowup");if(ny>.38)next.add("arrowdown");
    }
    for(const key of TOUCH_CONTROLS.keys)if(!next.has(key))SENSING.keys[key]=false;
    for(const key of next)SENSING.keys[key]=true;
    TOUCH_CONTROLS.keys=next;
}
// Floating stick: an invisible zone covers the lower-left of the screen. Pressing
// anywhere in it shows the stick centred under that finger; lifting hides it.
const TOUCH_STICK_RADIUS=66,TOUCH_KNOB_TRAVEL=38;
function releaseTouchPad(){
    TOUCH_CONTROLS.pointerId=null;TOUCH_CONTROLS.rect=null;
    if(TOUCH_CONTROLS.knob)TOUCH_CONTROLS.knob.style.transform="";
    if(TOUCH_CONTROLS.pad)TOUCH_CONTROLS.pad.style.display="none";
    setTouchDirection(0,0);
}
function buildTouchPad(){
    const zone=document.createElement("div"),pad=document.createElement("div"),knob=document.createElement("div");
    zone.id="jscratch-touch-zone";zone.setAttribute("aria-hidden","true");
    zone.style.cssText="position:fixed;z-index:9000;left:0;bottom:0;width:calc(min(50vw, 420px) + env(safe-area-inset-left, 0px));height:calc(min(50vh, 380px) + env(safe-area-inset-bottom, 0px));touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none";
    pad.id="jscratch-touch-dpad";
    pad.style.cssText=`position:fixed;display:none;left:0;top:0;width:${TOUCH_STICK_RADIUS*2}px;height:${TOUCH_STICK_RADIUS*2}px;box-sizing:border-box;border-radius:50%;background:rgba(255,255,255,.084);border:2px solid rgba(255,255,255,.21);pointer-events:none`;
    knob.style.cssText="position:absolute;left:50%;top:50%;width:56px;height:56px;margin:-28px 0 0 -28px;border-radius:50%;background:rgba(255,255,255,.266);pointer-events:none;will-change:transform";
    pad.append(knob);zone.append(pad);
    const own=event=>event.pointerId===TOUCH_CONTROLS.pointerId;
    const move=event=>{
        const center=TOUCH_CONTROLS.rect;if(!center)return;
        let x=(event.clientX-center.x)/TOUCH_STICK_RADIUS,y=(event.clientY-center.y)/TOUCH_STICK_RADIUS;
        const length=Math.hypot(x,y);if(length>1){x/=length;y/=length;}
        knob.style.transform=`translate(${x*TOUCH_KNOB_TRAVEL}px,${y*TOUCH_KNOB_TRAVEL}px)`;setTouchDirection(x,y);
    };
    const end=event=>{if(!own(event))return;event.stopPropagation();releaseTouchPad();};
    zone.addEventListener("pointerdown",event=>{
        event.stopPropagation();event.preventDefault();
        if(TOUCH_CONTROLS.pointerId!==null)return;
        TOUCH_CONTROLS.pointerId=event.pointerId;
        // Keep the whole stick on screen when pressing right at an edge.
        const margin=TOUCH_STICK_RADIUS+4,width=window.innerWidth||0,height=window.innerHeight||0;
        const x=clamp(event.clientX,margin,Math.max(margin,width-margin)),y=clamp(event.clientY,margin,Math.max(margin,height-margin));
        TOUCH_CONTROLS.rect={x,y};
        pad.style.left=(x-TOUCH_STICK_RADIUS)+"px";pad.style.top=(y-TOUCH_STICK_RADIUS)+"px";pad.style.display="block";
        try{zone.setPointerCapture(event.pointerId);}catch{}
        unlockAudio();move(event);
    });
    zone.addEventListener("pointermove",event=>{if(own(event)){event.stopPropagation();move(event);}});
    for(const type of ["pointerup","pointercancel","lostpointercapture"])zone.addEventListener(type,end);
    zone.addEventListener("contextmenu",event=>event.preventDefault());
    TOUCH_CONTROLS.knob=knob;TOUCH_CONTROLS.pad=pad;return zone;
}
function setTouchControls(mode){
    mode=String(mode??"").trim().toLowerCase();
    if(mode!=="dpad"&&mode!=="off")throw new Error('touchControls mode must be "dpad" or "off"');
    TOUCH_CONTROLS.mode=mode;
    const show=mode==="dpad"&&typeof document!=="undefined"&&!!document.body&&touchScreen();
    if(show){
        TOUCH_CONTROLS.element??=buildTouchPad();
        if(!TOUCH_CONTROLS.element.isConnected)document.body.append(TOUCH_CONTROLS.element);
    }else{
        releaseTouchPad();TOUCH_CONTROLS.element?.remove();
    }
}


/* COMBAT TARGETS: who a hitbox can hit. "enemies" = registered ML enemies that are still alive plus any sprite
   whose sprite variable "Team" is "enemy"; "players" = the Player sprite plus Team "player"; any other text
   matches that Team value, or the names stored in a list with that name. Clones are included. */
function combatCandidates(who){
    const key=String(who??"").trim(),lower=key.toLowerCase(),list=[];
    const alive=s=>{const hp=s.variables?.HP;return hp===undefined||hp===""||Number(hp)>0;};
    if(typeof ML_ENEMY_LIST!=="undefined"&&key===ML_ENEMY_LIST&&Object.getOwnPropertyDescriptor(ENGINE.lists,key)?.get===mlActiveEnemies){
        return mlLivingEnemySprites().filter(alive);
    }
    if(Object.hasOwn(ENGINE.lists,key)){
        for(const item of ENGINE.lists[key]){
            const s=getContextSprite(String(item?.sprite??item),null,false);
            if(s&&!s.deleted&&!s.isUI&&alive(s))list.push(s);
        }
        return list;
    }
    for(const s of getAllSprites()){
        if(s.deleted||s.isUI)continue;
        const team=String(s.variables?.Team??"").trim().toLowerCase();
        const mlEnemy=typeof mlEnemies!=="undefined"&&mlEnemies.has(s);
        let match;
        if(lower==="enemies"||lower==="enemy")match=mlEnemy?mlEnemyAlive(s):team==="enemy"&&alive(s);
        else if(lower==="players"||lower==="player"||lower==="allies")match=(team==="player"||!team&&!s.isClone&&s.name==="Player")&&alive(s);
        else if(lower==="anyone"||lower==="all")match=(mlEnemy?mlEnemyAlive(s):!!team&&alive(s));
        else match=team===lower&&alive(s);
        if(match)list.push(s);
    }
    return list;
}
const combatName=s=>s.isClone?s.cloneIdName:s.name;
function combatDistance(a,b){const p=getSpriteWorldGeometry(a),q=getSpriteWorldGeometry(b);return Math.hypot(p.x-q.x,p.y-q.y);}
function combatNearest(from,who,range){
    let best=null,bestDistance=Infinity;
    for(const s of combatCandidates(who)){if(s===from)continue;const d=combatDistance(from,s);if(d<=range&&d<bestDistance){best=s;bestDistance=d;}}
    return best;
}
// Runs the body once for every target the hitbox is touching. With "once", each target is hit only once
// per hitbox until "clear hits" (so a projectile or slash cannot hit the same enemy every frame).
async function combatForEachHit(b,c){
    const box=getContextSprite(b.hitbox,c);if(!box||box.deleted)return;
    const once=mediaBoolean(b.once,c),memory=box.hitMemory??=new Set();
    const targets=combatCandidates(resolveValue(b.who,c)).filter(t=>t!==box&&!(once&&memory.has(t))&&spritesOverlap(box,t));
    for(const target of targets){
        if(!contextActive(c))break;
        if(once)memory.add(target);
        (c.hitTargets??=[]).push(target);
        try{await executeBlocks(b.blocks,c);}finally{c.hitTargets.pop();}
    }
}

// 360° aiming: degrees with 0 = right, 90 = down, 180 = left, 270 = up (the same as "Facing" and direction).
function aimDegrees(dx,dyDown){return normDeg(Math.atan2(dyDown,dx)*180/Math.PI);}
function stickHeld(){const stick=TOUCH_CONTROLS.stick;return TOUCH_CONTROLS.pointerId!==null&&!!stick&&stick.length>.3;}
function stickAngle(){const stick=TOUCH_CONTROLS.stick;return stick&&stick.length>0?aimDegrees(stick.x,stick.y):0;}
function stickStrength(){const stick=TOUCH_CONTROLS.stick;return stickHeld()?Math.min(1,stick.length):0;}
function pointerSeenOnStage(){return !!lastPointerClient&&pointerInStage();}

// Contact events use the existing alpha collision geometry and exact clone IDs.
function touchingFamily(value,c){
    const name=String(resolveValue(value,c)??"");
    if(name==="self"){const sprite=getContextSprite(name,c,false);return sprite?[sprite]:[];}
    return getAllSprites().filter(s=>!s.deleted&&(s.isClone?s.cloneIdName===name||s.cloneName===name:s.name===name));
}
function touchingCandidates(value,c){
    const name=resolveValue(value,c),family=touchingFamily(name,c);
    return family.length?family:combatCandidates(name);
}
function touchingMatch(b,c){
    const source=getContextSprite(b.name,c,false);if(!source)return "";
    const target=touchingCandidates(b.target,c).find(t=>t!==source&&spritesOverlap(source,t));
    return target?combatName(target):"";
}
let touchingEvents=new WeakMap();
ENGINE.resetHooks.push(()=>{touchingEvents=new WeakMap();});
ENGINE.frameHooks.push(()=>{
    if(!ENGINE.running||ENGINE.paused||ENGINE.suppressBroadcasts)return;
    for(const hat of ENGINE.hats.whenTouching??[]){
        let sources=touchingEvents.get(hat);if(!sources){sources=new WeakMap();touchingEvents.set(hat,sources);}
        for(const source of touchingFamily(hat.name,null)){
            const context=createScriptContext(source.isClone?source:null);
            const previous=sources.get(source)??new Set(),current=new Set();sources.set(source,current);
            for(const target of touchingCandidates(hat.target,context)){
                if(target===source||!spritesOverlap(source,target))continue;
                current.add(target);if(previous.has(target))continue;
                const run=createScriptContext(source.isClone?source:null);
                run.hitTargets=[target];run.touchingSource=source;run.scriptName="When "+combatName(source)+" touches "+combatName(target);
                launchScript(hat.blocks,run);
            }
        }
    }
});
