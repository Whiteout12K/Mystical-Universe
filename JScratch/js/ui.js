/* Costume-free sprites. Their canvas image is generated only when visuals change. */
const ML_UI={elements:Object.create(null),order:[],nextId:1,interactive:new Set(),bubbles:new Set(),tooltips:new Set(),textStyle:{},textStyleRevision:0};
let UI_TEXT_OVERRIDE=null; // Text outline/shadow settings for the UI being painted (see uiTextOverrides).
const UI_SHARED=new Set(["x","y","rotation","scale","layer","visible","opacity","flipX","flipY","touchable","coordinateMode"]);
const UI_VISUAL_FIELDS=["text","value","max","color","foreground","background","radius","size","font","weight","style","align","baseline","outlineWidth","outlineColor","gradient","shadow","textSize","textColor","textWeight","textOutlineWidth","textOutlineColor","textShadow","toX","toY","strokeWidth","cap","path","anchor"];
function uiValue(v,f="",c=null){const result=resolveValue(v,c);return result==null?f:result;}
function uiNumber(v,f=0,c=null){const number=Number(uiValue(v,f,c));return Number.isFinite(number)?number:f;}
function uiString(v,f="",c=null){return String(uiValue(v,f,c));}
function uiBool(v,f=false,c=null){return v==null?f:mediaBoolean(v,c);}
function uiScale(){return ENGINE.baseUnitScale||1;} // Legacy helper; coordinate modes are handled by Sprite.draw().
function uiResolved(value,c){
    if(!value||typeof value!=="object")return value;
    if(value.type)return resolveValue(value,c);
    if(Array.isArray(value))return value.map(v=>uiResolved(v,c));
    return Object.fromEntries(Object.entries(value).map(([key,v])=>[key,uiResolved(v,c)]));
}
function uiDefaults(type){
    const defaults={color:"#fff",outlineWidth:0,outlineColor:"#000",radius:0};
    if(type==="text")return {...defaults,text:"",size:24,font:"Arial",weight:"normal",style:"normal",align:"center"};
    if(type==="circle")return {...defaults,radius:20};
    if(type==="line")return {...defaults,toX:100,toY:0,strokeWidth:2,cap:"round"};
    if(type==="progress"||type==="bar")return {...defaults,width:200,height:20,value:0,max:100,background:"rgba(255,255,255,.2)",foreground:"#fff",radius:5};
    if(type==="button")return {...defaults,width:140,height:45,text:"Button",textSize:20,textColor:"#fff",textWeight:"bold",color:"#444",radius:8};
    if(UI_EXTRA_DEFAULTS[type])return {...defaults,...UI_EXTRA_DEFAULTS[type]};
    return {...defaults,width:type==="panel"?200:100,height:type==="panel"?100:100};
}
function uiFont(v,size=v.size||24,weight=v.weight||"normal"){return `${v.style||"normal"} ${weight} ${Math.max(1,Number(size)||24)}px ${v.font||"Arial"}`;}
function uiLayout(type,v,context){
    if(UI_EXTRA_LAYOUTS[type])return UI_EXTRA_LAYOUTS[type](v,context);
    if(type==="text"){
        const size=Math.max(1,Number(v.size)||24),lines=String(v.text??"").split("\n");context.font=uiFont(v,size);
        let width=1;for(const line of lines){const metrics=context.measureText(line);width=Math.max(width,metrics.width||0,(metrics.actualBoundingBoxLeft||0)+(metrics.actualBoundingBoxRight||0));}
        const pad=2+Math.max(0,Number(v.outlineWidth)||0);
        return {width:Math.max(1,Number(v.width)||width+pad*2),height:Math.max(1,Number(v.height)||lines.length*size*1.3+pad*2)};
    }
    if(type==="line")return {width:Math.max(1,Number(v.width)||Math.abs(Number(v.toX)||0)+Math.max(1,Number(v.strokeWidth)||2)+2),height:Math.max(1,Number(v.height)||Math.abs(Number(v.toY)||0)+Math.max(1,Number(v.strokeWidth)||2)+2)};
    if(type==="circle")return {width:Math.max(1,Number(v.width)||Math.max(0,Number(v.radius)||0)*2+Math.max(0,Number(v.outlineWidth)||0)),height:Math.max(1,Number(v.height)||Math.max(0,Number(v.radius)||0)*2+Math.max(0,Number(v.outlineWidth)||0))};
    return {width:Math.max(1,Number(v.width)||1),height:Math.max(1,Number(v.height)||1)};
}
function uiRounded(context,x,y,w,h,r=0){
    r=Math.max(0,Math.min(Number(r)||0,w/2,h/2));context.beginPath();
    if(context.roundRect){context.roundRect(x,y,w,h,r);return;}
    context.moveTo(x+r,y);context.lineTo(x+w-r,y);context.quadraticCurveTo(x+w,y,x+w,y+r);context.lineTo(x+w,y+h-r);context.quadraticCurveTo(x+w,y+h,x+w-r,y+h);context.lineTo(x+r,y+h);context.quadraticCurveTo(x,y+h,x,y+h-r);context.lineTo(x,y+r);context.quadraticCurveTo(x,y,x+r,y);context.closePath();
}
function uiFill(context,v,width,height,color=v.color||"#fff"){
    if(!v.gradient)return color;
    const g=v.gradient,direction=String(g.direction||"vertical").toLowerCase();
    const gradient=context.createLinearGradient(0,0,direction==="vertical"?0:width,direction==="horizontal"?0:height);
    gradient.addColorStop(0,g.from||color);gradient.addColorStop(1,g.to||color);return gradient;
}
function uiShadow(context,shadow){if(!shadow)return;context.shadowColor=shadow.color||"rgba(0,0,0,.5)";context.shadowBlur=Math.max(0,Number(shadow.blur)||0);context.shadowOffsetX=Number(shadow.x)||0;context.shadowOffsetY=Number(shadow.y)||0;}
function uiPaint(context,type,v,w,h,imageFrame){
    UI_TEXT_OVERRIDE=uiTextOverrides(v);
    if(UI_PAINTERS[type]){context.save();try{UI_PAINTERS[type](context,v,w,h,imageFrame);}finally{context.restore();UI_TEXT_OVERRIDE=null;}return;}
    const outline=Math.max(0,Number(v.outlineWidth)||0),inset=outline/2;
    context.save();uiShadow(context,v.shadow);
    if(type==="text"||type==="button"){
        if(type==="button"){
            uiRounded(context,inset,inset,Math.max(0,w-outline),Math.max(0,h-outline),v.radius);context.fillStyle=uiFill(context,v,w,h);context.fill();
            if(outline){context.lineWidth=outline;context.strokeStyle=v.outlineColor||"#000";context.stroke();}
        }
        context.shadowColor="transparent";uiShadow(context,type==="button"?v.textShadow:v.shadow);
        const size=type==="button"?Number(v.textSize)||20:Number(v.size)||24,lines=String(v.text??"").split("\n");
        context.font=uiFont(v,size,type==="button"?v.textWeight||"bold":v.weight||"normal");context.textBaseline="middle";context.textAlign=type==="button"?"center":v.align||"center";
        context.fillStyle=type==="button"?v.textColor||"#fff":v.color||"#fff";
        const pad=2+outline,x=context.textAlign==="left"?pad:context.textAlign==="right"?w-pad:w/2;
        const o=UI_TEXT_OVERRIDE||{};UI_TEXT_OVERRIDE=null;
        const textOutline=o.outline??(type==="button"?Number(v.textOutlineWidth)||0:outline),textOutlineColor=o.outlineColor??(type==="button"?v.textOutlineColor||"#000":v.outlineColor||"#000");
        if(o.shadow!==undefined){context.shadowColor=o.shadow>0?o.shadowColor??"rgba(0,0,0,.45)":"transparent";context.shadowBlur=o.shadow||0;context.shadowOffsetX=o.shadowX??0;context.shadowOffsetY=o.shadowY??size*.06;}
        for(let i=0;i<lines.length;i++){
            const y=h/2+(i-(lines.length-1)/2)*size*1.3;
            if(textOutline){context.lineWidth=textOutline;context.strokeStyle=textOutlineColor;context.strokeText(lines[i],x,y);}
            context.fillText(lines[i],x,y);
        }
    }else if(type==="line"){
        const stroke=Math.max(1,Number(v.strokeWidth)||2),dx=Math.sign(Number(v.toX)||0)*Math.max(0,w-stroke-2),dy=Math.sign(Number(v.toY)||0)*Math.max(0,h-stroke-2);context.beginPath();context.moveTo(w/2-dx/2,h/2+dy/2);context.lineTo(w/2+dx/2,h/2-dy/2);context.lineWidth=Math.max(1,Number(v.strokeWidth)||2);context.strokeStyle=v.color||"#fff";context.lineCap=v.cap||"round";context.stroke();
    }else if(type==="circle"){
        context.beginPath();context.ellipse(w/2,h/2,Math.max(0,(w-outline)/2),Math.max(0,(h-outline)/2),0,0,Math.PI*2);context.fillStyle=uiFill(context,v,w,h);context.fill();if(outline){context.lineWidth=outline;context.strokeStyle=v.outlineColor||"#000";context.stroke();}
    }else if(type==="image"){
        if(imageFrame)context.drawImage(imageFrame.source,0,0,w,h);
    }else{
        uiRounded(context,inset,inset,Math.max(0,w-outline),Math.max(0,h-outline),v.radius);
        context.fillStyle=type==="bar"||type==="progress"?v.background??"rgba(255,255,255,.2)":uiFill(context,v,w,h);context.fill();
        if(type==="bar"||type==="progress"){
            const max=Number(v.max)||0,value=Number(v.value)||0,ratio=max>0?clamp(value/max,0,1):0;
            context.save();context.clip();context.fillStyle=uiFill(context,v,w,h,v.foreground||"#fff");context.fillRect(0,0,w*ratio,h);context.restore();
        }
        if(outline){context.lineWidth=outline;context.strokeStyle=v.outlineColor||"#000";context.stroke();}
    }
    context.restore();
}
class UISprite extends Sprite{
    constructor(name,clone=false){
        super(name,clone);this.costume="";this.isUI=true;this.uiType="box";this.uiData=uiDefaults("box");this.uiBindings=new Map();this.uiContexts=new Map();
        this.uiContext=createScriptContext(clone?this:null);this.uiRevision=0;this.uiBaseWidth=100;this.uiBaseHeight=100;this._uiPreparing=false;this._uiKey=null;this._uiSnapshot=null;this._uiError="";
        for(const [dimension,base] of [["width","uiBaseWidth"],["height","uiBaseHeight"]])Object.defineProperty(this,dimension,{
            configurable:true,enumerable:true,get(){return this[base]*this.scale;},
            set(value){const number=Number(value);if(!Number.isFinite(number))return;this[base]=Math.max(1,number/(this.scale||1));this.uiData[dimension]=this[base];}
        });
        this.image=document.createElement("canvas");this.image.width=this.image.height=1;this.loaded=true;
        imageMedia.set(this.image,{frameProvider:()=>{this.ensureRaster();return {source:this.image,width:this.image.width,height:this.image.height,version:this.uiRevision};}});
    }
    get id(){return this.isClone?this.cloneIdName:this.name;}
    get type(){return this.uiType;}
    get progress(){const max=Number(this.max)||0;return max>0?clamp((Number(this.value)||0)/max,0,1):0;}
    readVisual(key){const preparing=this._uiPreparing;this._uiPreparing=true;try{return uiResolved(this.uiData[key],this.uiContexts.get(key)||this.uiContext);}finally{this._uiPreparing=preparing;}}
    setUIProperty(key,value,c=this.uiContext,bind=false){
        if(key==="id"||key==="name"||key==="type"||key==="image")throw new Error("UI property "+key+" is read-only");
        if(key==="space")key="coordinateMode";
        if(UI_SHARED.has(key)){
            this.uiBindings.delete(key);
            if(bind)this.uiBindings.set(key,{value,context:c});
            else this.applyShared(key,resolveValue(value,c));
        }else{this.uiData[key]=value;this.uiContexts.set(key,c);}
        this.prepareFrame();
    }
    applyShared(key,value){
        const previous=this[key];
        if(key==="coordinateMode"){setSpriteCoordinateMode(this,value);return;}
        if(key==="scale"){this.setScale(Math.max(.01,Number(value)||1));return;}
        if(key==="visible"||key==="touchable")this[key]=mediaBoolean(value);
        else if(key==="opacity")this.opacity=clamp(Number(value)||0,0,1);
        else this[key]=Number.isFinite(Number(value))?Number(value):0;
        if(key==="layer"&&previous!==this.layer)ENGINE.spriteOrderDirty=true;
    }
    applyDefinition(type,data,c){
        this.uiType=type;this.uiData={...uiDefaults(type)};this.uiContext=c||createScriptContext();
        this.uiBindings.clear();this.uiContexts.clear();
        for(const [key,value] of Object.entries(data)){
            if(["id","type","_id","_handled"].includes(key)||value===undefined)continue;
            if(UI_SHARED.has(key))this.applyShared(key,resolveValue(value,c));else this.uiData[key]=value;
        }
        if(UI_INTERACTIVE.has(type))ML_UI.interactive.add(this);else ML_UI.interactive.delete(this);
        this._uiKey=null;this.prepareFrame();ENGINE.spriteOrderDirty=true;return this;
    }
    updateSize(){} // Width/height accessors combine generated dimensions with the shared scale.
    setCostume(path,scale=1){this.uiType="image";this.costume=String(path||"");this.uiData.path=this.costume;this.setScale(scale);this._uiKey=null;this.prepareFrame();}
    prepareFrame(){
        if(this._uiPreparing||this.deleted)return;
        this._uiPreparing=true;
        try{
            for(const [key,binding] of this.uiBindings)this.applyShared(key,resolveValue(binding.value,binding.context||this.uiContext));
            const values=Object.fromEntries(Object.entries(this.uiData).map(([key,value])=>[key,uiResolved(value,this.uiContexts.get(key)||this.uiContext)]));
            uiDerive(this,values); // Animated/interactive state (bar easing, hover, typing) becomes part of the visual key.
            const dataKey=JSON.stringify([this.uiType,values],(_key,value)=>typeof value==="bigint"?String(value):typeof value==="number"&&!Number.isFinite(value)?String(value):value);
            if(this._uiSnapshot?.key===dataKey){this.updateSize();return;}
            const layout=uiLayout(this.uiType,values,this.image.getContext("2d"));
            this.uiBaseWidth=layout.width;this.uiBaseHeight=layout.height;this.updateSize();
            const assetPath=uiAssetPath(this.uiType,values);
            if(assetPath!==this._uiAssetPath){
                this._uiAssetPath=assetPath;this._uiAsset=this._uiAssetPath?loadImageAsset(this._uiAssetPath):null;
                this._uiAsset?.ready.then(()=>{this._uiKey=null;}).catch(error=>this.reportUIError(error));
            }
            this._uiSnapshot={values,...layout,key:dataKey};
        }catch(error){this.reportUIError(error);}
        finally{this._uiPreparing=false;}
    }
    reportUIError(error){const message=error.message||String(error);if(message!==this._uiError){this._uiError=message;reportRuntimeError(error,null,{...this.uiContext,scriptName:"UI "+this.id});}}
    ensureRaster(){
        this.prepareFrame();const snapshot=this._uiSnapshot;if(!snapshot||this.deleted)return;
        try{
            const asset=this._uiAsset,imageFrame=asset?.image?.naturalWidth?getImageFrame(asset.image,spriteAnimationClock(this),this.gifFPS):null;
            // Rasterize at the on-screen resolution so text and glass edges stay sharp on zoomed/high-DPI canvases.
            const rasterScale=uiRasterScale(this,snapshot);
            const key=snapshot.key+"|"+rasterScale+"|"+(imageFrame?imageFrame.version+":ready":"pending");if(key===this._uiKey)return;
            const width=Math.max(1,Math.ceil(snapshot.width*rasterScale)),height=Math.max(1,Math.ceil(snapshot.height*rasterScale));
            if(this.image.width!==width)this.image.width=width;if(this.image.height!==height)this.image.height=height;
            const context=this.image.getContext("2d");context.setTransform(1,0,0,1,0,0);context.clearRect(0,0,width,height);context.imageSmoothingEnabled=false;
            context.save();context.scale(width/snapshot.width,height/snapshot.height);uiPaint(context,this.uiType,snapshot.values,snapshot.width,snapshot.height,imageFrame);uiPaintCaption(context,snapshot.values,snapshot.width,snapshot.height);context.restore();
            this.uiRevision++;this._uiKey=key;this._uiError="";
        }catch(error){this.reportUIError(error);}
    }
    copyUIStateTo(clone){
        clone.uiType=this.uiType;clone.uiCreatedAs=this.uiCreatedAs;clone.uiData={...this.uiData};if(ML_UI.interactive.has(this))ML_UI.interactive.add(clone);clone.uiContexts=new Map();clone.uiContext=createScriptContext(clone);clone.uiBindings=new Map([...this.uiBindings].map(([key,binding])=>[key,{value:binding.value,context:clone.uiContext}]));clone._uiKey=null;clone.prepareFrame();
    }
    usesEffectHud(){
        return this.uiType==="damage"||
            this.uiType==="health"&&typeof mlEffectBarBound==="function"&&mlEffectBarBound(this);
    }
    drawOverlay(context,scale){
        const values=this._uiSnapshot?.values;
        if(values?.portrait&&values._portraitGlow>0)uiDrawPortraitGlow(context,values,scale*this.scale);
        if(this.uiType!=="health")return;
        if(values?._breakFill>0)uiDrawSuperShieldGlow(context,values,scale*this.scale);
        if(typeof mlDrawEffectIcons==="function")mlDrawEffectIcons(this,context,scale);
    }
    onDelete(){ML_UI.interactive.delete(this);ML_UI.bubbles.delete(this);uiForgetInput(this);if(ML_UI.elements[this.name]===this){delete ML_UI.elements[this.name];const i=ML_UI.order.indexOf(this.name);if(i>=0)ML_UI.order.splice(i,1);}}
}
for(const key of UI_VISUAL_FIELDS)Object.defineProperty(UISprite.prototype,key,{configurable:true,get(){return this.readVisual(key);},set(value){if(this.uiData){this.uiData[key]=value;this.uiContexts?.delete(key);}}});
/* UI NAMES: every UI sprite is named "ui-…" so it is easy to tell apart from ordinary sprites.
   A name given without the prefix gets it automatically ("HP" becomes "ui-HP"). */
const UI_PREFIX="ui-";
function uiNormalizeName(name){
    const text=String(name??"").trim();if(!text)return "";
    return /^ui-/i.test(text)?UI_PREFIX+text.slice(3):UI_PREFIX+text;
}
const UI_KIND_LABELS={text:"text",panel:"panel",box:"box",line:"line",circle:"circle",progress:"progress bar",bar:"bar",button:"button",image:"image",health:"health bar",mana:"mana bar",glassPanel:"glass panel",glassButton:"glass button",skill:"skill button",keycap:"key hint",iconButton:"round button",slider:"slider",toggle:"toggle",input:"text input",label:"label",nineSlice:"nine-slice panel",dialog:"dialog box",damage:"damage number",bubble:"speech bubble",tooltip:"tooltip"};
// Extra formatting from the editor's ⚙ panel arrives as one trailing object ({textOutline:1, border:0, caption:"Go"}).
function uiStyleObject(style){return style&&typeof style==="object"&&!Array.isArray(style)&&!style.type?style:null;}
function uiCreateElement(id,type="box",data={},c=null){
    if("style" in data){const style=uiStyleObject(data.style);data={...data};delete data.style;if(style)Object.assign(data,style);}
    const resolved=resolveSpriteName(id,c);
    let e=resolved&&typeof resolved==="object"?resolved:String(resolved).includes("#")?getContextSprite(uiNormalizeName(resolved),c)||getContextSprite(resolved,c):null;
    if(e&&!e.isUI)throw new Error("That name belongs to an ordinary sprite, not a UI sprite: "+e.name);
    if(!e){
        const name=uiNormalizeName(resolved)||UI_PREFIX+ML_UI.nextId++;
        e=ENGINE.sprites[name]||null;
        if(e&&!e.isUI)throw new Error("UI name already belongs to a sprite: "+name);
        // Names are unique: re-running the same kind of block updates it; a different kind is an error.
        if(e&&e.uiCreatedAs&&e.uiCreatedAs!==type)throw new Error(`UI name "${name}" is already used by a ${UI_KIND_LABELS[e.uiCreatedAs]??e.uiCreatedAs}. Each UI needs its own unique name.`);
        if(!e){e=new UISprite(name);e.uiCreatedAs=type;ENGINE.sprites[name]=e;ML_UI.elements[name]=e;ML_UI.order.push(name);}
    }
    return e.applyDefinition(type,data,c);
}
function uiGetElement(id,c=null){
    const resolved=resolveSpriteName(id,c);
    if(resolved&&typeof resolved==="object")return resolved.isUI&&!resolved.deleted?resolved:null;
    const e=getContextSprite(uiNormalizeName(resolved),c)||getContextSprite(resolved,c);
    return e?.isUI&&!e.deleted?e:null;
}
function uiDeleteElement(id,c=null){const e=uiGetElement(id,c);if(e)removeSpriteObject(e);}
function uiClearElements(){
    for(const sprite of getAllSprites())if(sprite.isUI){markSpriteDeleted(sprite);if(!sprite.isClone&&ENGINE.sprites[sprite.name]===sprite)delete ENGINE.sprites[sprite.name];}
    ENGINE.clones=ENGINE.clones.filter(sprite=>!sprite.deleted);ML_UI.order.length=0;ENGINE.spriteOrderDirty=true;releaseInactiveWaiters();
}
function renderUI(){
    for(const sprite of getAllSprites().filter(s=>s.isUI).sort((a,b)=>a.layer-b.layer)){
        sprite.draw(spriteUsesEffectHud(sprite)?effectHudContext:ctx);
    }
} // Manual compatibility API only; normal render already draws UI once.

/* Constructors keep their existing signatures. Visual reporters remain live. */
const UI_KINDS={uiText:"text",uiPanel:"panel",uiBox:"box",uiLine:"line",uiCircle:"circle",uiProgressBar:"progress",uiBar:"bar",uiButton:"button",uiImage:"image"};
for(const [type,kind] of Object.entries(UI_KINDS))registerBlock(type,(b,c)=>{
    const data={...b};if(kind==="line"){data.strokeWidth=b.width;delete data.width;}
    return uiCreateElement(b.id,kind,data,c);
});
function withUI(b,c,handler){const e=uiGetElement(b.id,c);if(e)return handler(e);}
registerBlock("uiDelete",(b,c)=>uiDeleteElement(b.id,c));registerBlock("uiClear",uiClearElements);
for(const [type,property] of Object.entries({uiSetVisible:"visible",uiSetOpacity:"opacity",uiSetText:"text",uiSetLayer:"layer",uiSetRotation:"rotation",uiSetScale:"scale",uiSetValue:"value",uiSetMax:"max"}))registerBlock(type,(b,c)=>withUI(b,c,e=>e.setUIProperty(property,b[property],c)));
registerBlock("uiShow",(b,c)=>withUI(b,c,e=>{e.visible=true;}));registerBlock("uiHide",(b,c)=>withUI(b,c,e=>{e.visible=false;}));
registerBlock("uiSetPosition",(b,c)=>withUI(b,c,()=>ENGINE.blocks.moveTo.execute({name:b.id,x:b.x,y:b.y},c)));
registerBlock("uiMove",(b,c)=>withUI(b,c,()=>ENGINE.blocks.move.execute({name:b.id,x:b.dx,y:b.dy},c)));
registerBlock("uiSetSize",(b,c)=>withUI(b,c,e=>{e.setUIProperty("width",b.width,c);e.setUIProperty("height",b.height,c);}));
registerBlock("uiSetColor",(b,c)=>withUI(b,c,e=>{for(const key of ["color","foreground","background"])if(b[key]!==undefined)e.setUIProperty(key,b[key],c);}));
registerBlock("uiBringToFront",(b,c)=>withUI(b,c,()=>ENGINE.blocks.goFront.execute({name:b.id},c)));
registerBlock("uiSendToBack",(b,c)=>withUI(b,c,()=>ENGINE.blocks.goBack.execute({name:b.id},c)));
registerBlock("uiSet",(b,c)=>withUI(b,c,e=>e.setUIProperty(String(resolveValue(b.property,c)),b.value,c)));
registerBlock("uiBind",(b,c)=>withUI(b,c,e=>e.setUIProperty(String(resolveValue(b.property,c)),b.value,c,true)));
registerBlock("uiUnbind",(b,c)=>withUI(b,c,e=>{const requested=String(resolveValue(b.property,c)),property=requested==="space"?"coordinateMode":requested;e.prepareFrame();if(UI_SHARED.has(property))e.uiBindings.delete(property);else e.uiData[property]=e.readVisual(property);e.prepareFrame();}));
registerReporter("uiExists",(b,c)=>!!uiGetElement(b.id,c));
registerReporter("uiGet",(b,c)=>{const e=uiGetElement(b.id,c);if(!e)return "";const property=String(resolveValue(b.property,c)),key=property==="space"?"coordinateMode":property;return e[key]??e.readVisual(key)??"";});
function uiSet(id,property,value){return uiRun("uiSet",{id,property,value});}
function uiBind(id,property,value){return uiRun("uiBind",{id,property,value});}
function uiUnbind(id,property){return uiRun("uiUnbind",{id,property});}
function uiSetValue(id,value){return uiRun("uiSetValue",{id,value});}
function uiSetMax(id,max){return uiRun("uiSetMax",{id,max});}
function uiExists(id){return createReporter("uiExists",{id});}
function uiGet(id,property){return createReporter("uiGet",{id,property});}

function uiRun(type,data={}){
    return ENGINE.recordBlock(createBlock(type,data));
}

function uiText(id,text,x=0,y=0,size=24,color="#fff",...extra){
    return uiRun("uiText",{id,text,x,y,size,color,style:extra[0]});
}

function uiPanel(id,x=0,y=0,width=200,height=100,color="rgba(0,0,0,.7)",radius=10,...extra){
    return uiRun("uiPanel",{id,x,y,width,height,color,radius,style:extra[0]});
}

function uiBox(id,x=0,y=0,width=100,height=100,color="#fff",radius=0,...extra){
    return uiRun("uiBox",{id,x,y,width,height,color,radius,style:extra[0]});
}

function uiLine(id,x=0,y=0,toX=100,toY=0,width=2,color="#fff",...extra){
    return uiRun("uiLine",{id,x,y,toX,toY,width,color,style:extra[0]});
}

function uiCircle(id,x=0,y=0,radius=20,color="#fff",...extra){
    return uiRun("uiCircle",{id,x,y,radius,color,style:extra[0]});
}

function uiProgressBar(id,x=0,y=0,width=200,height=20,value=0,max=100,background="rgba(255,255,255,.2)",foreground="#fff",...extra){
    return uiRun("uiProgressBar",{id,x,y,width,height,value,max,background,foreground,style:extra[0]});
}

function uiBar(id,x=0,y=0,width=200,height=20,value=0,max=100,background="rgba(255,255,255,.2)",foreground="#fff",...extra){
    return uiRun("uiBar",{id,x,y,width,height,value,max,background,foreground,style:extra[0]});
}

function uiButton(id,x=0,y=0,width=140,height=45,text="Button",color="#444",textColor="#fff",...extra){
    return uiRun("uiButton",{id,x,y,width,height,text,color,textColor,style:extra[0]});
}

function uiImage(id,path,x=0,y=0,width=100,height=100,...extra){
    return uiRun("uiImage",{id,path,x,y,width,height,style:extra[0]});
}

function uiDelete(id){
    return uiRun("uiDelete",{id});
}

function uiClear(){
    return uiRun("uiClear");
}

function uiShow(id){
    return uiRun("uiShow",{id});
}

function uiHide(id){
    return uiRun("uiHide",{id});
}

function uiSetVisible(id,visible){
    return uiRun("uiSetVisible",{id,visible});
}

function uiSetOpacity(id,opacity){
    return uiRun("uiSetOpacity",{id,opacity});
}

function uiSetText(id,text){
    return uiRun("uiSetText",{id,text});
}

function uiSetPosition(id,x,y){
    return uiRun("uiSetPosition",{id,x,y});
}

function uiMove(id,dx,dy){
    return uiRun("uiMove",{id,dx,dy});
}

function uiSetSize(id,width,height){
    return uiRun("uiSetSize",{id,width,height});
}

function uiSetColor(id,color){
    return uiRun("uiSetColor",{id,color});
}

function uiSetLayer(id,layer){
    return uiRun("uiSetLayer",{id,layer});
}

function uiSetRotation(id,rotation){
    return uiRun("uiSetRotation",{id,rotation});
}

function uiSetScale(id,scale){
    return uiRun("uiSetScale",{id,scale});
}

function uiBringToFront(id){
    return uiRun("uiBringToFront",{id});
}

function uiSendToBack(id){
    return uiRun("uiSendToBack",{id});
}


window.MLGame.UI={
    get elements(){return ML_UI.elements;},get order(){return ML_UI.order;},
    create:uiCreateElement,get:uiGetElement,delete:uiDeleteElement,clear:uiClearElements,render:renderUI
};


/* ===================== GLASS WIDGETS, INPUT, ANIMATION ===================== */
// Light holographic "glass" HUD style: translucent panels, thin glowing borders and white text.
// Everything below is still a UISprite, so sprite blocks (move, size, effects, layers, clones) work on it.
const UI_TOP=1e6; // Layer used by tooltips, dialogs and ask() so they sit above game sprites.
const UI_FONT='system-ui,"Segoe UI",Roboto,Arial,sans-serif';
const UI_GLASS={tint:"rgba(120,160,255,.10)",accent:"#9be7ff"};
let uiGlyphCanvas=null;
const UI_INTERACTIVE=new Set(["glassButton","skill","iconButton","slider","toggle","input"]);
const UI_BAR_DEFAULTS={width:240,height:6,value:100,max:100,text:"{value} / {max}",label:"",color:"#97d23c",textSize:9,labelSize:10,textColor:"#fff",lowColors:true,lowAt:.5,warnAt:.3,criticalAt:.15,lowColor:"#f2cf43",warnColor:"#f09a36",criticalColor:"#ec4c4c",trailColor:"rgba(205,208,216,.32)",track:"rgba(28,30,38,.32)",border:1,borderColor:"rgba(255,255,255,.14)",animate:true,speed:2.5};
const UI_SHIELD_COLOR="#9cddff";
const UI_SUPER_SHIELD_COLOR="#ff983e";
const UI_EXTRA_DEFAULTS={
    health:UI_BAR_DEFAULTS,
    mana:{...UI_BAR_DEFAULTS,height:4,color:"#5ab8ff",lowColors:false},
    glassPanel:{width:260,height:140,radius:14,tint:UI_GLASS.tint},
    glassButton:{width:160,height:44,radius:22,text:"Button",textSize:16,textColor:"#fff",tint:"rgba(12,14,24,.36)"},
    skill:{size:64,ring:false,icon:"",key:"E",cooldown:0,cooldownMax:0,energy:0,energyMax:0,iconTint:"#ffffff",color:"#ffe082"},
    slider:{width:200,height:24,variable:"",min:0,max:100,step:1,color:UI_GLASS.accent},
    toggle:{variable:"",label:"",color:UI_GLASS.accent,textSize:15},
    input:{width:220,height:34,variable:"",placeholder:"Type here…",textSize:14,radius:9,color:UI_GLASS.accent},
    label:{width:240,text:"",size:16,align:"left",color:"#fff",lineHeight:1.3,weight:"normal"},
    nineSlice:{path:"",width:200,height:100,border:16},
    dialog:{width:600,height:124,speaker:"",text:"",portrait:"",speed:40,textSize:16,color:"#ffd780"},
    bubble:{text:"",mode:"say",textSize:14,maxWidth:200},
    tooltip:{text:"",textSize:13,maxWidth:240}
};
const uiGlassFont=(size,weight="600")=>`${weight} ${Math.max(1,Number(size)||14)}px ${UI_FONT}`;
function uiTruthy(v){return v===true||(typeof v==="number"&&v!==0)||(typeof v==="string"&&!["","false","0","no","off"].includes(v.trim().toLowerCase()));}
function uiRGB(color){
    const text=String(color??"").trim(),hex=typeof parseColor==="function"?parseColor(text):null;if(hex)return {...hex,a:1};
    const m=text.match(/^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:[\s,/]+([\d.]+)(%?))?\s*\)$/i);
    if(!m)return null;return {r:+m[1],g:+m[2],b:+m[3],a:m[4]===undefined?1:m[5]?m[4]/100:+m[4]};
}
function uiAlpha(color,alpha){const c=uiRGB(color);return c?`rgba(${c.r},${c.g},${c.b},${clamp(alpha*c.a,0,1)})`:color;}
function uiMix(color,other,t){const a=uiRGB(color),b=uiRGB(other);if(!a||!b)return color;const m=(x,y)=>Math.round(x+(y-x)*t);return `rgba(${m(a.r,b.r)},${m(a.g,b.g)},${m(a.b,b.b)},${a.a+(b.a-a.a)*t})`;}
// Optional text style for any UI: textOutline (thickness), textOutlineColor, textShadow (blur, 0 = none),
// textShadowColor, textShadowX/Y. Per-UI values win; uiDefaultTextStyle supplies the rest; else each widget's look.
function uiTextOverrides(v){
    const global=ML_UI.textStyle,set=value=>value!==undefined&&value!==null&&value!==""&&!(typeof value==="number"&&value<0);
    const pick=key=>set(v[key])?v[key]:set(global[key])?global[key]:undefined,num=value=>value===undefined?undefined:Number(value)||0;
    let shadow=pick("textShadow"),shadowColor=pick("textShadowColor"),shadowX=pick("textShadowX"),shadowY=pick("textShadowY");
    if(shadow&&typeof shadow==="object"){shadowColor??=shadow.color;shadowX??=shadow.x;shadowY??=shadow.y;shadow=shadow.blur??0;}
    const style={outline:num(pick("textOutline")),outlineColor:pick("textOutlineColor"),shadow:num(shadow),shadowColor,shadowX:num(shadowX),shadowY:num(shadowY)};
    return Object.values(style).some(value=>value!==undefined)?style:null;
}
function uiDrawText(context,text,x,y,{size=14,weight="600",color="#fff",align="center",outline=0,outlineColor="rgba(0,0,0,.55)",shadow=true,shadowAlpha=.45,glyphCenter=false}={}){
    const o=UI_TEXT_OVERRIDE||{};let shadowBlur=size*.25,shadowColor=`rgba(0,0,0,${shadowAlpha})`;
    if(o.outline!==undefined)outline=o.outline;if(o.outlineColor!==undefined)outlineColor=o.outlineColor;
    if(o.shadow!==undefined){shadow=o.shadow>0;shadowBlur=o.shadow;}if(o.shadowColor!==undefined)shadowColor=o.shadowColor;
    context.save();context.font=uiGlassFont(size,weight);context.textAlign=align;context.textBaseline="middle";
    if(glyphCenter){
        // Center the visible glyphs (digits, letters) on y instead of the font's em box.
        context.textBaseline="alphabetic"; // Glyph bounds are measured from the current baseline.
        const m=context.measureText(String(text)),ascent=m.actualBoundingBoxAscent,descent=m.actualBoundingBoxDescent;
        if(Number.isFinite(ascent)&&Number.isFinite(descent)&&ascent+descent>0)y+=(ascent-descent)/2;else context.textBaseline="middle";
    }
    if(shadow){context.shadowColor=shadowColor;context.shadowBlur=shadowBlur;context.shadowOffsetX=o.shadowX??0;context.shadowOffsetY=o.shadowY??size*.06;}
    if(outline){context.lineJoin="round";context.lineWidth=outline;context.strokeStyle=outlineColor;context.strokeText(text,x,y);}
    context.fillStyle=color;context.fillText(text,x,y);context.restore();
}
function uiWrap(context,text,maxWidth,font){
    context.font=font;const lines=[],width=t=>context.measureText(t).width||0;
    for(const paragraph of String(text??"").split("\n")){
        let line="";
        for(const word of paragraph.split(/(\s+)/)){
            if(!word)continue;
            const next=line+word;
            if(line&&word.trim()&&width(next)>maxWidth){lines.push(line.trimEnd());line=word;}else line=next;
            while(line.length>1&&width(line)>maxWidth){let i=line.length-1;while(i>1&&width(line.slice(0,i))>maxWidth)i--;lines.push(line.slice(0,i));line=line.slice(i);}
        }
        lines.push(line.trimEnd());
    }
    return lines;
}
// Translucent glass surface: dark base for readability, light gradient, holographic sheen and a thin bright edge.
function uiGlass(context,x,y,w,h,r,{tint=UI_GLASS.tint,hover=0,pressed=0}={}){
    if(w<=0||h<=0)return;
    context.save();uiRounded(context,x,y,w,h,r);
    context.fillStyle="rgba(20,26,44,.42)";context.fill();
    const light=context.createLinearGradient(0,y,0,y+h);
    light.addColorStop(0,`rgba(255,255,255,${.24+hover*.1})`);light.addColorStop(.55,`rgba(255,255,255,${.09+hover*.05})`);light.addColorStop(1,"rgba(255,255,255,.04)");
    context.fillStyle=light;context.fill();context.fillStyle=tint;context.fill();
    context.clip();
    const sheen=context.createLinearGradient(x,y,x+w,y+h);
    sheen.addColorStop(0,"rgba(255,255,255,0)");sheen.addColorStop(.38,"rgba(185,225,255,.09)");sheen.addColorStop(.5,"rgba(255,235,255,.14)");sheen.addColorStop(.62,"rgba(185,255,240,.08)");sheen.addColorStop(1,"rgba(255,255,255,0)");
    context.fillStyle=sheen;context.fillRect(x,y,w,h);
    const topHeight=Math.min(h*.5,18),top=context.createLinearGradient(0,y,0,y+topHeight);
    top.addColorStop(0,"rgba(255,255,255,.32)");top.addColorStop(1,"rgba(255,255,255,0)");context.fillStyle=top;context.fillRect(x,y,w,topHeight);
    if(pressed){context.fillStyle="rgba(0,0,0,.16)";context.fillRect(x,y,w,h);}
    context.restore();
    context.save();uiRounded(context,x+.5,y+.5,Math.max(0,w-1),Math.max(0,h-1),r);context.lineWidth=1;context.strokeStyle=`rgba(255,255,255,${.45+hover*.3})`;context.stroke();context.restore();
}
function uiFormatNumber(n){const x=Number(n);if(!Number.isFinite(x))return String(n??"");return String(Math.abs(x)>=10||Number.isInteger(x)?Math.round(x):Math.round(x*10)/10);}
function uiBarText(template,value,max,ratio){
    if(template==null||template==="")return "";
    return String(template).replaceAll("{value}",uiFormatNumber(value)).replaceAll("{max}",uiFormatNumber(max)).replaceAll("{percent}",Math.round(ratio*100)+"%");
}
function uiBarColor(v,ratio){
    if(!uiTruthy(v.lowColors))return v.color;
    if(ratio<=Number(v.criticalAt))return v.criticalColor;
    if(ratio<=Number(v.warnAt))return v.warnColor;
    if(ratio<=Number(v.lowAt))return v.lowColor;
    return v.color;
}
function uiCooldownText(value){const n=Number(value)||0;return n>=1?String(Math.ceil(n)):n.toFixed(1);}
function uiAssetPath(type,v){return String((type==="image"||type==="nineSlice"?v.path:type==="skill"||type==="iconButton"?v.icon:type==="dialog"?v.portrait:"")||"");}
function uiRasterScale(sprite,snapshot){
    const unit=isCanvasSprite(sprite)?ENGINE.baseUnitScale:ENGINE.unitScale;
    const wanted=Math.ceil(clamp(Math.abs(Number(sprite.scale)||1)*(Number(unit)||1),1,6)*4)/4;
    return Math.max(.25,Math.min(wanted,4096/Math.max(1,snapshot.width),4096/Math.max(1,snapshot.height)));
}
function uiInputText(e,v){if(e.uiStore)return String(e.uiStore.value??"");const name=String(v.variable??"");return name?String(ENGINE.variables[name]??""):"";}

// Per-frame visual state. It is added to the resolved values, so the raster updates only when it changes.
function uiDerive(e,v){
    const type=e.uiType,a=e.uiAnim??={clock:ENGINE.clock};
    const dt=clamp((ENGINE.clock-a.clock)/1000,0,.25);a.clock=ENGINE.clock;
    v._textStyle=ML_UI.textStyleRevision; // Redraw when the global text style changes.
    if(UI_INTERACTIVE.has(type)){v._hover=UI_INPUT.hover===e?1:0;v._pressed=v._hover&&typeof SENSING!=="undefined"&&SENSING.leftClick?1:0;}
    if(type==="health"||type==="mana"){
        const max=Number(v.max)||0,value=Number(v.value)||0,target=max>0?clamp(value/max,0,1):0;
        const actor=type==="health"&&typeof mlEffectBarTarget==="function"?mlEffectBarTarget(e):null;
        if(a.shown===undefined||a.actor!==actor||!uiTruthy(v.animate)){a.shown=a.trail=target;a.hold=0;}
        else{
            // Damage drops instantly and leaves a white chunk that drains; healing grows smoothly.
            if(target<a.shown-1e-6){a.shown=target;a.hold=.45;}
            else if(target>a.shown){const speed=Math.max(.05,Number(v.speed)||2.5);a.shown=Math.min(target,a.shown+Math.max(dt*speed*.25,(target-a.shown)*(1-Math.exp(-dt*speed*3))));}
            if(a.trail<a.shown)a.trail=a.shown;
            else if(a.trail>a.shown){if(a.hold>0)a.hold-=dt;else a.trail=Math.max(a.shown,a.trail-dt*Math.max(.4,(a.trail-a.shown)*3));}
        }
        a.actor=actor;
        const round=n=>Math.round(n*1000)/1000;
        v._shown=round(a.shown);v._trail=round(a.trail);v._target=round(target);v._color=uiBarColor(v,target);
        v._pulse=uiTruthy(v.lowColors)&&target>0&&target<=Number(v.criticalAt)?Math.round((.5+.5*Math.sin(ENGINE.clock/170))*8)/8:0;
        const {shield,breakFraction}=type==="health"&&typeof mlEffectBarShields==="function"
            ?mlEffectBarShields(e):{shield:0,breakFraction:0};
        if(breakFraction>0){
            v._breakFill=breakFraction;
            v._breakPulse=Math.round((.5+.5*Math.cos(ENGINE.clock/360))*16)/16;
        }
        v._text=uiBarText(v.text,shield>0?value+shield:v.value,v.max,target);
        if(shield>0){
            v._shieldFill=max>0?clamp(shield/max,0,1):0;
            v._shieldValue=uiFormatNumber(value+shield);
            v._shieldText=String(v.text??"").split("{value}").map(part=>uiBarText(part,v.value,v.max,target));
        }
    }else if(type==="slider"){
        const min=Number(v.min)||0,max=Number(v.max)||0,low=Math.min(min,max),high=Math.max(min,max);
        v._value=clamp(Number(ENGINE.variables[String(v.variable)])||0,low,high);v._ratio=max!==min?Math.round((v._value-min)/(max-min)*1000)/1000:0;
    }else if(type==="toggle"){
        const on=uiTruthy(ENGINE.variables[String(v.variable)]),goal=on?1:0;
        a.knob=a.knob===undefined?goal:a.knob+(goal-a.knob)*(1-Math.exp(-dt*18));if(Math.abs(a.knob-goal)<.01)a.knob=goal;
        v._on=on;v._knob=Math.round(a.knob*100)/100;
    }else if(type==="input"){
        v._value=uiInputText(e,v);v._focus=UI_INPUT.focus===e;v._caret=v._focus?Math.floor(ENGINE.clock/530)%2:0;
    }else if(type==="dialog"){
        const text=String(v.text??"");if(a.text!==text){a.text=text;a.reveal=0;}
        if(!(Number(v.speed)>0))a.reveal=text.length;else if(a.reveal<text.length)a.reveal=Math.min(text.length,a.reveal+dt*Number(v.speed));
        v._reveal=Math.floor(a.reveal);v._done=v._reveal>=text.length;v._blink=v._done?Math.floor(ENGINE.clock/450)%2:0;
    }else if(type==="skill"||type==="iconButton"){
        v._ready=!(Number(v.cooldown)>0);v._cool=v._ready?0:Math.round(Number(v.cooldown)*10)/10;
        const energyMax=Number(v.energyMax)||0;v._energy=energyMax>0?Math.round(clamp((Number(v.energy)||0)/energyMax,0,1)*500)/500:-1;
        v._glow=v._energy>=1?Math.round((.5+.5*Math.sin(ENGINE.clock/260))*8)/8:0;
        if(uiTruthy(v.portrait)){
            const selected=uiTruthy(v.selected);
            const opacity=selected ? .92 : v._hover ? .68 : .46;
            a.portraitOpacity=opacity+((a.portraitOpacity??opacity)-opacity)*Math.exp(-dt*10);
            v._portraitOpacity=Math.round(a.portraitOpacity*100)/100;
            a.portraitGlow=(selected?1:0)+((a.portraitGlow??0)-(selected?1:0))*Math.exp(-dt*10);
            v._portraitGlow=Math.round(a.portraitGlow*100)/100;
        }
    }
}
function uiBarLayout(v,context){
    const size=Number(v.textSize)||9,text=v._text!==undefined?v._text:String(v.text??""),label=String(v.label??"");
    let side=0;if(label&&context){context.font=uiGlassFont(Number(v.labelSize)||11,"600");side=(context.measureText(label).width||0)+10;}
    v._side=side;return {width:Math.max(4,Number(v.width)||240)+side*2,height:Math.max(Number(v.height)||6,text||label?size*1.6:0)+4};
}
const UI_EXTRA_LAYOUTS={
    health:uiBarLayout,mana:uiBarLayout,
    glassPanel:v=>({width:Math.max(1,Number(v.width)||260),height:Math.max(1,Number(v.height)||140)}),
    glassButton:v=>({width:Math.max(1,Number(v.width)||160),height:Math.max(1,Number(v.height)||44)}),
    skill:v=>{const size=Math.max(8,Number(v.size)||64);return {width:size,height:size};},
    // Keyboard key hint under a skill button (Genshin-style): a small dark key with its label, at least square.
    keycap:(v,context)=>{const size=Math.max(3,Number(v.size)||6),height=Math.round(size*1.7);context.font=uiGlassFont(size,"700");return {width:Math.max(height,Math.ceil((context.measureText(String(v.text??"")).width||0)+size*1.2)),height};},
    slider:v=>({width:Math.max(20,Number(v.width)||200),height:Math.max(12,Number(v.height)||24)}),
    toggle:(v,context)=>{context.font=uiGlassFont(v.textSize);const label=String(v.label??"");return {width:48+(label?10+(context.measureText(label).width||0)+4:0),height:30};},
    input:v=>({width:Math.max(40,Number(v.width)||220),height:Math.max(16,Number(v.height)||34)}),
    label:(v,context)=>{
        const size=Math.max(1,Number(v.size)||16),width=Math.max(10,Number(v.width)||240);
        v._lines=uiWrap(context,v.text,width-4,uiGlassFont(size,v.weight==="bold"?"700":"500"));
        return {width,height:Math.max(size,v._lines.length*size*(Number(v.lineHeight)||1.3))+4};
    },
    nineSlice:v=>({width:Math.max(1,Number(v.width)||200),height:Math.max(1,Number(v.height)||100)}),
    dialog:(v,context)=>{
        const width=Math.max(160,Number(v.width)||600),height=Math.max(70,Number(v.height)||124),left=v.portrait?height-28+30:20;
        v._lines=uiWrap(context,v.text,Math.max(40,width-left-24),uiGlassFont(v.textSize,"500"));return {width,height};
    },
    bubble:(v,context)=>{
        const size=Number(v.textSize)||14,font=uiGlassFont(size,"600");v._lines=uiWrap(context,v.text,Math.max(30,Number(v.maxWidth)||200),font);
        context.font=font;const width=Math.max(...v._lines.map(line=>context.measureText(line).width||0),10)+24;
        return {width:Math.max(40,width),height:v._lines.length*size*1.3+16+10};
    },
    tooltip:(v,context)=>{
        const size=Number(v.textSize)||13,font=uiGlassFont(size,"500");v._lines=uiWrap(context,v.text,Math.max(30,Number(v.maxWidth)||240),font);
        context.font=font;const width=Math.max(...v._lines.map(line=>context.measureText(line).width||0),10)+20;
        return {width,height:v._lines.length*size*1.3+14};
    }
};
function uiPaintBar(context,v,w,h){
    const side=v._side||0,barHeight=Math.max(2,Number(v.height)||6),y=(h-barHeight)/2,x=side+1,width=Math.max(1,w-side*2-2),r=barHeight/2,color=v._color||v.color;
    // Keep a sliver visible even on large HP pools, and reserve those pixels while HP animates.
    const shieldWidth=v._shieldFill>0?Math.min(width,Math.max(3,width*v._shieldFill)):0;
    const paintHealth=(ratio,fill)=>{
        const exposed=width*ratio-shieldWidth;
        if(exposed<=0)return;
        context.fillStyle=fill;
        context.fillRect(x+shieldWidth,y,exposed,barHeight);
    };
    // Flat 2D style: solid colors only, no gradient, gloss or drop shadow.
    context.save();uiRounded(context,x,y,width,barHeight,r);context.fillStyle=v.track;context.fill();context.clip();
    if(v._target>v._shown)paintHealth(v._target,uiAlpha(color,.4));
    if(v._trail>v._shown)paintHealth(v._trail,v.trailColor);
    paintHealth(v._shown,color);
    if(shieldWidth>0){
        context.fillStyle=UI_SHIELD_COLOR;
        context.fillRect(x,y,shieldWidth,barHeight);
    }
    if(v._breakFill>0){
        context.fillStyle=uiAlpha(UI_SUPER_SHIELD_COLOR,.65+.18*v._breakPulse);
        context.fillRect(x,y,width*v._breakFill,barHeight);
    }
    context.restore();
    // Faint edge keeps the bar readable on any background (border 0 hides it); low health pulses it red.
    const border=Math.max(0,Number(v.border)||0);
    if(v._pulse||border){context.save();const line=Math.max(1,border);uiRounded(context,x+line/2,y+line/2,width-line,barHeight-line,r);context.lineWidth=line;context.strokeStyle=v._pulse?uiAlpha(v.criticalColor,.4+.6*v._pulse):v.borderColor;context.stroke();context.restore();}
    const soft={weight:"600",color:v.textColor||"#fff",outline:1,outlineColor:"rgba(0,0,0,.18)",shadow:true,shadowAlpha:.25,glyphCenter:true};
    if(v._text)uiPaintBarReadout(context,v,w/2,y+barHeight/2,soft);
    const label=String(v.label??"");if(label)uiDrawText(context,label,side-6,y+barHeight/2,{...soft,size:Number(v.labelSize)||11,align:"right"});
}
function uiDrawSuperShieldGlow(context,v,unit){
    const width=Math.max(2,(Number(v.width)||240)-2)*unit;
    const healthHeight=Math.max(2,Number(v.height)||6)*unit;
    context.save();
    uiRounded(context,-width/2,-healthHeight/2,width,healthHeight,healthHeight/2);
    context.lineWidth=.7*unit;
    context.shadowColor=uiAlpha(UI_SUPER_SHIELD_COLOR,.35+.3*v._breakPulse);
    context.shadowBlur=(1.5+1.2*v._breakPulse)*unit;
    context.strokeStyle=uiAlpha(UI_SUPER_SHIELD_COLOR,.4+.15*v._breakPulse);
    context.stroke();
    context.restore();
}
function uiDrawPortraitGlow(context,v,unit){
    const rim=(Number(v.size)/2-1.5)*unit;
    const edge=rim+4*unit,color=v.glowElement?uiElementColor(v.glowElement):v.color||"#ffe082";
    const halo=context.createRadialGradient(0,0,rim-.4*unit,0,0,edge);
    halo.addColorStop(0,uiAlpha(color,0));
    halo.addColorStop(.34,uiAlpha(color,.32*v._portraitGlow));
    halo.addColorStop(1,uiAlpha(color,0));
    context.save();
    context.fillStyle=halo;
    context.fillRect(-edge,-edge,edge*2,edge*2);
    context.restore();
}
function uiPaintBarReadout(context,v,x,y,style){
    const size=Number(v.textSize)||9,soft={...style,size};
    if(!v._shieldText||v._shieldText.length<2){
        uiDrawText(context,v._text,x,y,soft);
        return;
    }
    context.font=uiGlassFont(size,soft.weight);
    const spans=v._shieldText.flatMap((part,index)=>index===0?[part]:[v._shieldValue,part]);
    const widths=spans.map(text=>context.measureText(text).width);
    let left=x-widths.reduce((sum,width)=>sum+width,0)/2;
    for(const [index,span] of spans.entries()){
        if(index%2===0)uiDrawText(context,span,left,y,{...soft,align:"left"});
        else{
            const override=UI_TEXT_OVERRIDE;
            UI_TEXT_OVERRIDE=null;
            try{
                uiDrawText(context,span,left,y,{...soft,align:"left",color:"#122333",outlineColor:UI_SHIELD_COLOR,outline:Math.max(.8,size*.2),shadow:false});
            }finally{UI_TEXT_OVERRIDE=override;}
        }
        left+=widths[index];
    }
}
function uiPaintLines(context,lines,x,y,size,{color="#fff",align="left",weight="500",lineHeight=1.3,shadow=true,limit=Infinity}={}){
    let remaining=limit;
    for(let i=0;i<lines.length&&remaining>0;i++){
        const line=lines[i].slice(0,remaining);remaining-=lines[i].length+1;
        uiDrawText(context,line,x,y+size*lineHeight*i,{size,weight,color,align,shadow});
    }
}
const UI_PAINTERS={
    health:uiPaintBar,mana:uiPaintBar,
    keycap:(context,v,w,h)=>{
        const size=Math.max(3,Number(v.size)||6),r=Math.min(h*.28,3);
        uiRounded(context,.5,.5,w-1,h-1,r);context.fillStyle=v.tint||"rgba(12,14,24,.62)";context.fill();
        context.lineWidth=.75;context.strokeStyle=v.borderColor||"rgba(255,255,255,.45)";context.stroke();
        uiDrawText(context,String(v.text??""),w/2,h/2,{size,weight:"700",color:v.textColor||"rgba(255,255,255,.92)",shadow:false,glyphCenter:true});
    },
    glassPanel:(context,v,w,h)=>uiGlass(context,.5,.5,w-1,h-1,Math.min(Number(v.radius)||0,w/2,h/2),{tint:v.tint}),
    glassButton:(context,v,w,h)=>{
        const pressed=v._pressed?1:0,hover=v._hover||0,inset=pressed?1.5:.75,r=Math.min(Number(v.radius)||h/2,h/2,w/2);
        uiRounded(context,inset,inset,w-inset*2,h-inset*2,r);context.fillStyle=v.tint||"rgba(12,14,24,.36)";context.fill();
        if(hover||pressed){context.fillStyle=pressed?"rgba(0,0,0,.15)":"rgba(255,255,255,.08)";context.fill();}
        context.lineWidth=1.5;context.strokeStyle=`rgba(255,255,255,${.55+hover*.25})`;context.stroke();
        uiDrawText(context,String(v.text??""),w/2,h/2+pressed,{size:Number(v.textSize)||16,weight:"600",color:v.textColor||"#fff",outline:0});
    },
    skill:(context,v,w,h,frame)=>{
        const energy=v._energy>=0,ring=energy||uiTruthy(v.ring),soft=uiTruthy(v.soft),hover=v._hover||0,scale=v._pressed?.94:1,accent=v.color||"#ffe082";
        const R=Math.min(w,h)/2-(soft?(ring?2:1):(ring?4:1.5));
        context.translate(w/2,h/2);context.scale(scale,scale);
        if(uiTruthy(v.portrait)){
            context.save();
            context.globalAlpha*=v._portraitOpacity;
            context.beginPath();context.arc(0,0,R,0,Math.PI*2);
            context.fillStyle="rgba(12,14,24,.27)";context.fill();
            if(frame){
                const {width,height}=frame;
                const factor=2*R/Math.min(width,height),iw=width*factor,ih=height*factor;
                context.save();context.clip();context.imageSmoothingEnabled=true;
                context.drawImage(frame.source,-iw/2,-ih/2,iw,ih);
                context.restore();
            }
            context.restore();
            return;
        }
        context.beginPath();context.arc(0,0,R,0,Math.PI*2);context.fillStyle=`rgba(12,14,24,${(soft?.24:.34)+hover*.06})`;context.fill();
        if(frame){
            const size=R*1.15,tint=soft?"":String(v.iconTint??"");
            context.save();context.beginPath();context.arc(0,0,soft?R:R*.86,0,Math.PI*2);context.clip();context.imageSmoothingEnabled=true;
            if(tint&&typeof document!=="undefined"&&typeof document.createElement==="function"){
                // Genshin-style glyph: the icon's shape filled with one flat color.
                const px=Math.max(8,Math.ceil(size*(context.getTransform?.().a||2))),glyph=uiGlyphCanvas||=document.createElement("canvas");
                glyph.width=glyph.height=px;const g=glyph.getContext("2d");
                if(g){g.clearRect(0,0,px,px);g.globalCompositeOperation="source-over";g.drawImage(frame.source,0,0,px,px);g.globalCompositeOperation="source-in";g.fillStyle=tint;g.fillRect(0,0,px,px);g.globalCompositeOperation="source-over";context.globalAlpha=v._ready?.95:.55;context.drawImage(glyph,-size/2,-size/2,size,size);}
            }else if(soft){
                const scale=2*R/Math.min(frame.width,frame.height);
                const width=frame.width*scale,height=frame.height*scale;
                context.globalAlpha*=(v._ready?.8:.55)*.7;
                context.drawImage(frame.source,-width/2,-height/2,width,height);
            }else{
                context.globalAlpha=v._ready?1:.55;
                context.drawImage(frame.source,-size/2,-size/2,size,size);
            }
            context.restore();
        }
        if(!v._ready){
            const max=Number(v.cooldownMax)||0,ratio=max>0?clamp(Number(v.cooldown)/max,0,1):1;
            const start=-Math.PI/2,end=start+Math.PI*2*ratio;
            if(soft){
                context.save();
                context.lineWidth=.9;
                context.lineCap="round";
                context.strokeStyle="rgba(222,232,247,.45)";
                context.beginPath();context.arc(0,0,R-.65,start,end);context.stroke();
                uiDrawText(context,uiCooldownText(v.cooldown),0,0,{
                    size:Math.max(7,R*.65),weight:"400",color:uiAlpha("#ffffff",.48+.12*ratio),
                    outline:0,shadow:false,glyphCenter:true,
                });
                context.restore();
            }else{
                context.beginPath();context.moveTo(0,0);context.arc(0,0,R,start,end);context.closePath();context.fillStyle="rgba(0,0,0,.4)";context.fill();
                uiDrawText(context,uiCooldownText(v.cooldown),0,0,{size:Math.max(10,R*.52),weight:"600",outline:2,outlineColor:"rgba(0,0,0,.4)"});
            }
        }
        if(!soft){
            context.beginPath();context.arc(0,0,R-.75,0,Math.PI*2);context.lineWidth=1.5;context.strokeStyle=`rgba(255,255,255,${(v._ready?.6:.38)+hover*.25})`;context.stroke();
        }
        if(ring){
            const ringRadius=R+(soft?1:2.5);
            context.beginPath();context.arc(0,0,ringRadius,0,Math.PI*2);context.lineWidth=soft?1.2:3;context.strokeStyle="rgba(255,255,255,.18)";context.stroke();
            if(v._energy>0){context.beginPath();context.arc(0,0,ringRadius,-Math.PI/2,-Math.PI/2+Math.PI*2*v._energy);context.lineCap="round";context.strokeStyle=v._energy>=1?uiAlpha(accent,.75+.25*v._glow):uiAlpha(accent,.85);context.stroke();}
        }
        if(Array.isArray(v.elements)&&v.elements.length>1){
            const size=Math.max(6,R*.72);
            for(const [index,element] of v.elements.slice(1).entries()){
                uiDrawText(context,"*",R-2-index*size*.55,R*.7,{size,color:uiElementColor(element),outline:.8,shadow:false});
            }
        }
        const key=String(v.key??"");
        if(key){
            const kr=Math.max(6,R*.24),ky=R*.78;context.beginPath();context.arc(R*.7,ky,kr,0,Math.PI*2);context.fillStyle="rgba(12,14,24,.7)";context.fill();
            context.lineWidth=1;context.strokeStyle="rgba(255,255,255,.5)";context.stroke();uiDrawText(context,key,R*.7,ky+.5,{size:kr*1.15,weight:"700",shadow:false});
        }
    },
    slider:(context,v,w,h)=>{
        const knob=Math.min(h/2-1,9),track=Math.max(3,Math.min(6,h/3)),x0=knob+1,x1=w-knob-1,y=h/2,kx=x0+(x1-x0)*(v._ratio||0),accent=v.color||UI_GLASS.accent;
        uiGlass(context,x0-track/2,y-track/2,x1-x0+track,track,track/2);
        const fill=context.createLinearGradient(x0,0,Math.max(x0+1,kx),0);fill.addColorStop(0,uiAlpha(accent,.55));fill.addColorStop(1,accent);
        context.save();uiRounded(context,x0-track/2,y-track/2,kx-x0+track,track,track/2);context.fillStyle=fill;context.fill();context.restore();
        context.save();context.shadowColor="rgba(0,0,0,.4)";context.shadowBlur=4;context.beginPath();context.arc(kx,y,knob*(v._pressed?1.08:1),0,Math.PI*2);context.fillStyle="rgba(255,255,255,.95)";context.fill();context.restore();
        context.beginPath();context.arc(kx,y,knob*.42,0,Math.PI*2);context.fillStyle=accent;context.fill();
    },
    toggle:(context,v,w,h)=>{
        const tw=46,th=26,y=(h-th)/2,k=v._knob||0,accent=v.color||UI_GLASS.accent;
        uiGlass(context,1,y,tw,th,th/2,{tint:k?uiAlpha(accent,.5*k):UI_GLASS.tint,hover:v._hover||0});
        const r=th/2-3,kx=1+th/2+(tw-th)*k;
        context.save();context.shadowColor="rgba(0,0,0,.35)";context.shadowBlur=3;context.beginPath();context.arc(kx,y+th/2,r,0,Math.PI*2);context.fillStyle="#fff";context.fill();context.restore();
        const label=String(v.label??"");if(label)uiDrawText(context,label,tw+11,h/2,{size:Number(v.textSize)||15,weight:"600",align:"left",color:v.textColor||"#fff"});
    },
    input:(context,v,w,h)=>{
        const r=Math.min(Number(v.radius)||9,h/2),size=Number(v.textSize)||14,pad=10,text=String(v._value??"");
        uiGlass(context,.5,.5,w-1,h-1,r,{hover:v._hover||0});
        if(v._focus){context.save();uiRounded(context,1,1,w-2,h-2,r);context.lineWidth=1.5;context.strokeStyle=v.color||UI_GLASS.accent;context.stroke();context.restore();}
        context.save();context.beginPath();context.rect(pad/2,0,w-pad,h);context.clip();
        context.font=uiGlassFont(size,"500");const textWidth=text?context.measureText(text).width||0:0,offset=Math.min(0,w-pad*2-textWidth-4);
        if(text)uiDrawText(context,text,pad+offset,h/2,{size,weight:"500",align:"left",shadow:false,color:v.textColor||"#fff"});
        else uiDrawText(context,String(v.placeholder??""),pad,h/2,{size,weight:"500",align:"left",color:"rgba(255,255,255,.5)",shadow:false});
        if(v._focus&&!v._caret){context.fillStyle="#fff";context.fillRect(pad+offset+textWidth+1,h/2-size*.6,1.5,size*1.2);}
        context.restore();
    },
    label:(context,v,w)=>{
        const size=Math.max(1,Number(v.size)||16),align=["left","center","right"].includes(v.align)?v.align:"left",x=align==="left"?2:align==="right"?w-2:w/2;
        uiPaintLines(context,v._lines||[],x,2+size*.65,size,{color:v.color||"#fff",align,weight:v.weight==="bold"?"700":"500",lineHeight:Number(v.lineHeight)||1.3});
    },
    nineSlice:(context,v,w,h,frame)=>{
        if(!frame)return;
        const source=frame.source,sw=frame.width||source.naturalWidth||source.width,sh=frame.height||source.naturalHeight||source.height,border=Math.max(0,Number(v.border)||0);
        const sb=Math.min(border,sw/2,sh/2),db=Math.min(border,w/2,h/2),xs=[0,sb,sw-sb,sw],ys=[0,sb,sh-sb,sh],xd=[0,db,w-db,w],yd=[0,db,h-db,h];
        for(let i=0;i<3;i++)for(let j=0;j<3;j++){
            const sx=xs[i+1]-xs[i],sy=ys[j+1]-ys[j],dx=xd[i+1]-xd[i],dy=yd[j+1]-yd[j];
            if(sx>0&&sy>0&&dx>0&&dy>0)context.drawImage(source,xs[i],ys[j],sx,sy,xd[i],yd[j],dx,dy);
        }
    },
    dialog:(context,v,w,h,frame)=>{
        uiGlass(context,.5,.5,w-1,h-1,16,{tint:"rgba(20,24,40,.25)"});
        let left=20;
        if(v.portrait){
            const size=h-28,cx=14+size/2,cy=h/2;
            context.save();context.beginPath();context.arc(cx,cy,size/2,0,Math.PI*2);context.fillStyle="rgba(255,255,255,.08)";context.fill();context.clip();
            if(frame){context.imageSmoothingEnabled=true;context.drawImage(frame.source,cx-size/2,cy-size/2,size,size);}context.restore();
            context.beginPath();context.arc(cx,cy,size/2,0,Math.PI*2);context.lineWidth=1.5;context.strokeStyle="rgba(255,255,255,.6)";context.stroke();
            left=14+size+16;
        }
        const speaker=String(v.speaker??""),size=Number(v.textSize)||16;let top=18;
        if(speaker){
            context.font=uiGlassFont(14,"700");const tw=context.measureText(speaker).width||0;
            uiGlass(context,left-8,10,tw+20,22,11,{tint:"rgba(255,215,128,.12)"});uiDrawText(context,speaker,left+2,21.5,{size:14,weight:"700",color:v.color||"#ffd780",align:"left"});top=42;
        }
        uiPaintLines(context,v._lines||[],left,top+size*.55,size,{limit:v._reveal??Infinity});
        if(v._done&&!v._blink){context.beginPath();context.moveTo(w-26,h-20);context.lineTo(w-14,h-20);context.lineTo(w-20,h-13);context.closePath();context.fillStyle="rgba(255,255,255,.85)";context.fill();}
    },
    bubble:(context,v,w,h)=>{
        const tail=10,bh=h-tail,think=String(v.mode)==="think",fill="rgba(255,255,255,.95)",size=Number(v.textSize)||14;
        context.save();context.shadowColor="rgba(0,0,0,.3)";context.shadowBlur=6;context.shadowOffsetY=2;uiRounded(context,1,1,w-2,bh-2,Math.min(12,bh/2));context.fillStyle=fill;context.fill();context.restore();
        context.fillStyle=fill;
        if(think){context.beginPath();context.arc(w*.3,bh+2,3.5,0,Math.PI*2);context.fill();context.beginPath();context.arc(w*.22,bh+7.5,2,0,Math.PI*2);context.fill();}
        else{context.beginPath();context.moveTo(w*.22,bh-2);context.lineTo(w*.18,h-1);context.lineTo(w*.36,bh-2);context.closePath();context.fill();}
        context.save();uiRounded(context,1.5,1.5,w-3,bh-3,Math.min(12,bh/2));context.lineWidth=1;context.strokeStyle="rgba(110,130,175,.55)";context.stroke();context.restore();
        uiPaintLines(context,v._lines||[],w/2,8+size*.65,size,{color:"#1d2333",align:"center",weight:"600",shadow:false});
    },
    tooltip:(context,v,w,h)=>{
        const size=Number(v.textSize)||13;uiGlass(context,.5,.5,w-1,h-1,8,{tint:"rgba(6,10,22,.45)"});
        uiPaintLines(context,v._lines||[],10,7+size*.65,size,{weight:"500"});
    }
};

/* INPUT: hover, clicks, sliders, toggles, text fields, dialog advance and key hats. */
const UI_INPUT={hover:null,hoverKey:"",wantsHover:false,drag:null,focus:null,element:null,dialog:null,refocus:false};
// Topmost visible sprite or UI under the pointer. Sprites in front block the ones behind them.
function uiPointerTarget(force=false,pressing=false){
    if(typeof SENSING==="undefined"||typeof mouseOverSprite!=="function")return null;
    const key=ENGINE.frameNumber+"|"+SENSING.mouseX+"|"+SENSING.mouseY+"|"+SENSING.touchIds.size;
    if(!force&&UI_INPUT.hoverKey===key)return UI_INPUT.hover;
    updateSpriteOrder();let hit=null;
    for(let i=ENGINE.spriteOrder.length-1;i>=0;i--){
        const s=ENGINE.spriteOrder[i];
        if(s.deleted||s.uiPassThrough||s.pendingPresentation||s.opacity<=0||(s.effects?.ghost??0)>=100)continue;
        try{if(mouseOverSprite(s,pressing)){hit=s;break;}}catch{}
    }
    if(!force){UI_INPUT.hover=hit;UI_INPUT.hoverKey=key;}
    return hit;
}
function uiSliderValue(e){
    const v=e._uiSnapshot?.values||{},point=spritePointToPixel(e,getCanvasPoint(),{width:e.uiBaseWidth,height:e.uiBaseHeight});
    const knob=Math.min(e.uiBaseHeight/2-1,9),x0=knob+1,x1=e.uiBaseWidth-knob-1,ratio=clamp((point.x-x0)/Math.max(1,x1-x0),0,1);
    const min=Number(v.min)||0,max=Number(v.max)||0,step=Math.abs(Number(v.step))||0;
    let value=min+(max-min)*ratio;if(step)value=min+Math.round((value-min)/step)*step;
    return Math.round(value*1e6)/1e6;
}
function uiDragSlider(e){const name=String(e._uiSnapshot?.values?.variable??"");if(name)ENGINE.variables[name]=uiSliderValue(e);}
function uiSetInputText(e,text){
    if(!e)return;if(e.uiStore){e.uiStore.value=String(text);return;}
    const name=String(e._uiSnapshot?.values?.variable??"");if(name)ENGINE.variables[name]=String(text);
}
function uiFocusInput(e,event=null){
    UI_INPUT.focus=e;
    const doc=typeof document!=="undefined"?document:null;if(!doc?.body||typeof doc.createElement!=="function")return;
    let input=UI_INPUT.element;
    if(!input){
        // A hidden real <input> receives typing so phone keyboards open and game keys stay quiet while typing.
        input=doc.createElement("input");input.type="text";input.autocomplete="off";input.setAttribute?.("aria-label","Game text input");
        input.style.cssText="position:fixed;left:0;bottom:0;width:1px;height:1px;opacity:0;border:0;padding:0;font-size:16px;pointer-events:none";
        input.addEventListener("input",()=>uiSetInputText(UI_INPUT.focus,input.value));
        input.addEventListener("keydown",event=>{event.stopPropagation();if(event.key==="Enter"){event.preventDefault();uiSubmitInput();}else if(event.key==="Escape")uiBlurInput();});
        input.addEventListener("keyup",event=>event.stopPropagation());
        input.addEventListener("blur",()=>{if(!UI_INPUT.refocus)UI_INPUT.focus=null;});
        UI_INPUT.element=input;
    }
    if(!input.isConnected)doc.body.append(input);
    input.value=uiInputText(e,e._uiSnapshot?.values||{});
    event?.preventDefault?.(); // Keep the canvas press from stealing focus back.
    UI_INPUT.refocus=true;try{input.focus({preventScroll:true});}catch{}finally{UI_INPUT.refocus=false;}
}
function uiBlurInput(){UI_INPUT.focus=null;try{UI_INPUT.element?.blur?.();}catch{}}
function uiSubmitInput(){const e=UI_INPUT.focus;uiBlurInput();e?.uiStore?.onSubmit?.();}
function uiForgetInput(e){if(UI_INPUT.focus===e)uiBlurInput();if(UI_INPUT.drag===e)UI_INPUT.drag=null;if(UI_INPUT.hover===e)UI_INPUT.hover=null;}
function uiLaunchHat(hat,clone,label){const context=createScriptContext(clone||null);context.scriptName=label;launchScript(hat.blocks,context);}
function uiRunClickHats(target){
    for(const hat of ENGINE.hats.whenClicked||[]){
        let want;try{want=String(resolveValue(hat.name));}catch{continue;}
        const names=[want,uiNormalizeName(want)],source=target.isClone?target.cloneName:target.name;
        if(names.includes(source)||target.isClone&&target.cloneIdName===want)uiLaunchHat(hat,target.isClone?target:null,"When "+want+" clicked");
    }
}
function uiRunKeyHats(key){
    for(const hat of ENGINE.hats.whenKeyPressed||[]){
        let want;try{want=String(resolveValue(hat.key)).toLowerCase();}catch{continue;}
        const alias=typeof KEY_ALIASES!=="undefined"?KEY_ALIASES[want]??want:want;
        if(want==="any"||alias===key||want===key)uiLaunchHat(hat,null,"When "+want+" key pressed");
    }
}
function uiPress(event=null){
    if(!ENGINE.running||ENGINE.paused)return;
    if(event&&event.pointerType==="mouse"&&event.button!==0)return;
    if(UI_INPUT.dialog){if(typeof pointerInStage!=="function"||pointerInStage())UI_INPUT.dialog.advance();return;}
    const target=uiPointerTarget(true,true);
    if(UI_INPUT.focus&&UI_INPUT.focus!==target&&target?.uiFocusTarget!==UI_INPUT.focus)uiBlurInput();
    if(target?.uiFocusTarget)uiFocusInput(target.uiFocusTarget,event);
    if(target?.isUI){
        const v=target._uiSnapshot?.values||{};
        if(target.uiType==="slider"){UI_INPUT.drag=target;uiDragSlider(target);}
        else if(target.uiType==="toggle"){const name=String(v.variable??"");if(name)ENGINE.variables[name]=!uiTruthy(ENGINE.variables[name]);}
        else if(target.uiType==="input")uiFocusInput(target,event);
    }
    if(target)uiRunClickHats(target);
}
function uiKeyDown(event){
    if(!ENGINE.running||ENGINE.paused||event.repeat||UI_INPUT.focus)return;
    const key=String(event.key||"").toLowerCase();
    if(UI_INPUT.dialog&&(key===" "||key==="enter")){event.preventDefault?.();UI_INPUT.dialog.advance();return;}
    uiRunKeyHats(key);
}
if(typeof window!=="undefined"&&typeof window.addEventListener==="function"){
    window.addEventListener("pointerdown",event=>{try{if(typeof getMousePosition==="function")getMousePosition(event);uiPress(event);}catch(error){reportRuntimeError(error,null,{scriptName:"Pointer input"});}});
    window.addEventListener("keydown",event=>{try{uiKeyDown(event);}catch(error){reportRuntimeError(error,null,{scriptName:"Key input"});}});
}

/* SPEECH BUBBLES AND TOOLTIPS follow their sprite every frame. */
function uiBubbleName(sprite){return uiNormalizeName("bubble-"+String(sprite.isClone?sprite.cloneIdName:sprite.name).replace(/^ui-/i,"").replaceAll("#","-"));}
function uiSay(name,text,mode,c){
    const sprite=getContextSprite(name,c);if(!sprite||sprite.deleted)return null;
    const bubbleName=uiBubbleName(sprite),existing=ENGINE.sprites[bubbleName],value=text==null?"":String(text);
    if(!value){if(existing?.isUI)removeSpriteObject(existing);return null;}
    const e=uiCreateElement(bubbleName,"bubble",{text:value,mode},c);
    e.uiFollow=sprite;e.uiPassThrough=true;e.touchable=false;ML_UI.bubbles.add(e);uiPlaceBubble(e);return e;
}
function uiPlaceBubble(e){
    const s=e.uiFollow;if(!s||s.deleted){removeSpriteObject(e);return;}
    e.coordinateMode=s.coordinateMode;e.coordinateHorizontal=s.coordinateHorizontal;e.coordinateVertical=s.coordinateVertical;
    const fixed=isCanvasSprite(s),up=fixed&&s.coordinateVertical==="top"?-1:1,right=fixed&&s.coordinateHorizontal==="right"?-1:1;
    e.prepareFrame();e.x=s.x+right*(Math.abs(e.width)/4+Math.abs(s.width)*.15);e.y=s.y+up*(Math.abs(s.height)/2+Math.abs(e.height)/2+2);
    e.visible=s.visible&&!s.pendingPresentation;if(e.layer!==s.layer+.5){e.layer=s.layer+.5;ENGINE.spriteOrderDirty=true;}
}
function uiSetTooltip(name,text,c){
    const sprite=getContextSprite(name,c);if(!sprite)return;
    const empty=text==null||(typeof text!=="object"&&String(text)==="");
    if(empty){delete sprite.uiTooltip;ML_UI.tooltips.delete(sprite);}else{sprite.uiTooltip={value:text,c};ML_UI.tooltips.add(sprite);}
}
function uiUpdateTooltip(){
    for(const s of ML_UI.tooltips)if(s.deleted)ML_UI.tooltips.delete(s);
    let tip=ENGINE.sprites["ui-tooltip"];const hover=UI_INPUT.hover;let text="";
    if(hover?.uiTooltip){try{text=String(resolveValue(hover.uiTooltip.value,hover.uiTooltip.c)??"");}catch{text="";}}
    if(!text){if(tip?.uiCreatedAs==="tooltip")tip.visible=false;return;}
    if(!tip)tip=uiCreateElement("ui-tooltip","tooltip",{text},null);else if(tip.uiData.text!==text){tip.uiData.text=text;tip.uiContexts.delete("text");}
    Object.assign(tip,{uiPassThrough:true,touchable:false,visible:true,coordinateMode:"screen",coordinateHorizontal:"left",coordinateVertical:"top"});
    if(tip.layer!==UI_TOP+10){tip.layer=UI_TOP+10;ENGINE.spriteOrderDirty=true;}
    tip.prepareFrame();
    const area=stageVisibleArea(),scale=ENGINE.baseUnitScale||1,mx=SENSING.mouseX/scale-area.left,my=SENSING.mouseY/scale,w=tip.width,h=tip.height;
    tip.x=clamp(mx+14+w/2,w/2+2,Math.max(w/2+2,area.width-w/2-2));tip.y=clamp(my+18+h/2,h/2+2,Math.max(h/2+2,area.height-h/2-2));
}
function uiFrameUpdate(){
    if(!ENGINE.running)return;
    if(ML_UI.interactive.size||ML_UI.tooltips.size||ENGINE.hats.whenClicked?.length||UI_INPUT.wantsHover)uiPointerTarget();else UI_INPUT.hover=null;
    if(UI_INPUT.drag){if(UI_INPUT.drag.deleted||!SENSING.leftClick)UI_INPUT.drag=null;else uiDragSlider(UI_INPUT.drag);}
    for(const bubble of [...ML_UI.bubbles])uiPlaceBubble(bubble);
    uiUpdateTooltip();
}
function uiResetInput(){
    uiBlurInput();Object.assign(UI_INPUT,{hover:null,hoverKey:"",wantsHover:false,drag:null,dialog:null});
    ML_UI.interactive.clear();ML_UI.bubbles.clear();for(const s of ML_UI.tooltips)delete s.uiTooltip;ML_UI.tooltips.clear();
    ENGINE.timerStart=0;ENGINE.answer="";
}
ENGINE.frameHooks.push(uiFrameUpdate);ENGINE.resetHooks.push(uiResetInput);

/* ANIMATION: tweens and instant phase effects. wait=false keeps the next block running immediately. */
const UI_EASINGS={
    linear:t=>t,easeIn:t=>t*t*t,easeOut:t=>1-Math.pow(1-t,3),easeInOut:t=>t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2,
    back:t=>{const c1=1.70158,c3=c1+1;return 1+c3*Math.pow(t-1,3)+c1*Math.pow(t-1,2);},
    bounce:t=>{const n=7.5625,d=2.75;if(t<1/d)return n*t*t;if(t<2/d)return n*(t-=1.5/d)*t+.75;if(t<2.5/d)return n*(t-=2.25/d)*t+.9375;return n*(t-=2.625/d)*t+.984375;},
    elastic:t=>t===0||t===1?t:Math.pow(2,-10*t)*Math.sin((t*10-.75)*(2*Math.PI)/3)+1
};
function uiRunAnimation(c,seconds,step,{wait=true,owner=null,key="",done=null}={}){
    const duration=Math.max(0,Number(seconds)||0)*1000,token={};
    if(owner)(owner.uiTweens??=Object.create(null))[key]=token; // A newer animation of the same property replaces this one.
    const current=()=>!owner||(!owner.deleted&&owner.uiTweens?.[key]===token);
    const run=async context=>{
        const start=runtimeClock(context);
        while(contextActive(context)&&current()){
            const t=duration?Math.min(1,(runtimeClock(context)-start)/duration):1;step(t);
            if(t>=1)break;
            await runtimeWait(context?.stepping?duration:0,context,true);
        }
        if(owner&&owner.uiTweens?.[key]===token)delete owner.uiTweens[key];
        done?.();
    };
    if(wait)return run(c);
    const child=createScriptContext(c?.clone||null);child.scriptName=(c?.scriptName||"Script")+" (animation)";child.group=c?.group;
    ENGINE.activeScripts.add(child);
    run(child).catch(error=>reportRuntimeError(error,null,child)).finally(()=>ENGINE.activeScripts.delete(child));
}
function uiTweenAccess(s,property,c){
    const p=String(property??"").trim();
    if(p==="x"||p==="y")return {get:()=>Number(s[p])||0,set:v=>moveSpriteWithSolids(s,p==="x"?v:s.x,p==="y"?v:s.y,c)};
    if(p==="size"||p==="scale")return {get:()=>Number(s.scale)||1,set:v=>s.setScale(Math.max(.01,v))};
    if(p==="rotation"||p==="direction")return {get:()=>Number(s.rotation)||0,set:v=>{s.rotation=v;}};
    if(p==="opacity")return {get:()=>Number(s.opacity)||0,set:v=>{s.opacity=clamp(v,0,1);}};
    if(p==="ghost"||p==="brightness"||p==="color")return {get:()=>Number(s.effects[p])||0,set:v=>{s.effects[p]=p==="brightness"?clamp(v,-100,100):clamp(v,0,100);}};
    if(s.isUI&&p&&!["id","name","type","image"].includes(p))return {get:()=>Number(s.readVisual(p))||0,set:v=>s.setUIProperty(p,v,c)};
    throw new Error("tween: "+p+" is not a number property of "+s.name);
}
function uiTween(b,c){
    const s=getContextSprite(b.name,c);if(!s||s.deleted)return;
    const property=String(resolveValue(b.property,c)),access=uiTweenAccess(s,property,c),from=access.get(),to=Number(resolveValue(b.to,c));
    if(!Number.isFinite(to))throw new Error("tween: target must be a number");
    const ease=UI_EASINGS[String(resolveValue(b.easing,c))]||UI_EASINGS.easeOut;
    return uiRunAnimation(c,resolveValue(b.seconds,c),t=>access.set(from+(to-from)*ease(t)),{wait:uiTruthy(resolveValue(b.wait,c)),owner:s,key:"tween:"+property});
}
function uiPhaseSprite(b,c,direction){
    const s=getContextSprite(b.name,c);if(!s||s.deleted)return;
    const from=direction==="in"?100:Number(s.effects.ghost)||0,to=direction==="in"?0:100;s.effects.ghost=from;
    uiRunAnimation(c,resolveValue(b.time,c),t=>{s.effects.ghost=from+(to-from)*t;},{wait:false,owner:s,key:"tween:ghost"});
}

/* LAYOUT, DIALOG AND ASK */
function uiArrangeSprites(names,layout,x,y,gap,columns,c){
    const list=(Array.isArray(names)?names:String(names??"").split(",")).map(name=>getContextSprite(typeof name==="string"?name.trim():name,c)).filter(s=>s&&!s.deleted);
    if(!list.length)return;
    const mode=String(layout||"row").toLowerCase(),space=Number(gap)||0,first=list[0],fixed=isCanvasSprite(first);
    const down=fixed&&first.coordinateVertical==="top"?1:-1,right=fixed&&first.coordinateHorizontal==="right"?-1:1;
    x=Number(x)||0;y=Number(y)||0;for(const s of list)s.prepareFrame?.();
    if(mode==="grid"){
        const cols=Math.max(1,Math.floor(Number(columns)||3)),cw=Math.max(...list.map(s=>Math.abs(s.width))),ch=Math.max(...list.map(s=>Math.abs(s.height)));
        list.forEach((s,i)=>{s.x=x+right*(i%cols)*(cw+space);s.y=y+down*Math.floor(i/cols)*(ch+space);});
    }else{
        let cursor=0;
        list.forEach((s,i)=>{
            const size=mode==="column"?Math.abs(s.height):Math.abs(s.width);if(i)cursor+=size/2;
            if(mode==="column"){s.x=x;s.y=y+down*cursor;}else{s.x=x+right*cursor;s.y=y;}
            cursor+=size/2+space;
        });
    }
}
function uiPinToScreen(e,x,yFromBottom,layer){
    Object.assign(e,{coordinateMode:"screen",coordinateHorizontal:"left",coordinateVertical:"bottom",x,y:yFromBottom,layer});ENGINE.spriteOrderDirty=true;
}
async function uiRunDialog(b,c){
    const name=uiNormalizeName(resolveValue(b.id,c))||"ui-dialog",area=stageVisibleArea(),width=Math.min(area.width-24,640),height=124;
    const e=uiCreateElement(name,"dialog",{speaker:b.speaker,text:b.text,portrait:b.portrait,speed:b.speed,width,height,style:resolveValue(b.style,c)},c);
    uiPinToScreen(e,area.width/2,height/2+12,UI_TOP);
    let done=false;
    const state={advance(){const v=e._uiSnapshot?.values;if(!v)return;if(!v._done){e.uiAnim.reveal=String(v.text??"").length;}else done=true;}};
    UI_INPUT.dialog=state;
    try{while(contextActive(c)&&!done&&!e.deleted)await runtimeWait(0,c,true);}
    finally{if(UI_INPUT.dialog===state)UI_INPUT.dialog=null;removeSpriteObject(e);}
}
async function uiAsk(question,c){
    const store={value:"",done:false};store.onSubmit=()=>{store.done=true;};
    const area=stageVisibleArea(),width=Math.min(area.width-32,520);
    const panel=uiCreateElement("ui-ask","glassPanel",{width,height:100,radius:14},c);
    const label=uiCreateElement("ui-ask-question","label",{width:width-32,text:question,size:15,weight:"bold"},c);
    const input=uiCreateElement("ui-ask-input","input",{width:width-32,height:34,placeholder:"Type your answer, then press Enter"},c);
    input.uiStore=store;panel.uiFocusTarget=label.uiFocusTarget=input;
    uiPinToScreen(panel,area.width/2,64,UI_TOP+1);uiPinToScreen(label,area.width/2,92,UI_TOP+2);uiPinToScreen(input,area.width/2,42,UI_TOP+2);
    uiFocusInput(input);
    try{while(contextActive(c)&&!store.done)await runtimeWait(0,c,true);}
    finally{if(UI_INPUT.focus===input)uiBlurInput();for(const e of [panel,label,input])removeSpriteObject(e);}
    ENGINE.answer=store.value;
}
function uiTimer(c){return Math.max(0,(runtimeClock(c)-(Number(ENGINE.timerStart)||0))/1000);}

Object.assign(window.MLGame.UI,{
    pointerTarget:()=>uiPointerTarget(true),press:uiPress,
    type:text=>uiSetInputText(UI_INPUT.focus,text),submit:uiSubmitInput,
    normalizeName:uiNormalizeName,easings:Object.keys(UI_EASINGS)
});
Object.defineProperty(window.MLGame.UI,"focus",{configurable:true,enumerable:true,get(){return UI_INPUT.focus;}});
// Round HUD buttons (jump, sprint, chat…) share the skill button's look without a key hint or cooldown.
UI_EXTRA_DEFAULTS.iconButton={...UI_EXTRA_DEFAULTS.skill,size:56,key:""};
UI_EXTRA_LAYOUTS.iconButton=UI_EXTRA_LAYOUTS.skill;UI_PAINTERS.iconButton=UI_PAINTERS.skill;

/* DAMAGE NUMBERS: bold tight digits, light top fading to the element color, pop + rise + fade. */
const UI_ELEMENT_PALETTE=new Set(["normal","light","dark","fire","water","wind","earth","lightning","plant","glass"]);
const UI_ELEMENT_ALIASES=new Map(Object.entries({
    physical:"normal",shadow:"dark","true-light":"light",pyro:"fire",hydro:"water",anemo:"wind",geo:"earth",
    electro:"lightning",nature:"plant",dendro:"plant",ice:"water",cryo:"water"
}));
function uiElementColor(value){
    const text=String(value??"").trim(),key=text.toLowerCase().replace(/-element$/,"");
    const element=UI_ELEMENT_ALIASES.get(key)??key;
    if(UI_ELEMENT_PALETTE.has(element)){
        return window.getComputedStyle?.(document.documentElement).getPropertyValue("--mlg-element-"+element).trim()||"#ffffff";
    }
    return key==="heal"?"#8ff07a":key==="crit"?"#ffd36b":text||"#ffffff";
}
const uiDamageFont=size=>`italic 800 ${Math.max(1,size)}px ${UI_FONT}`;
function uiDamageGlyphs(context,v){
    const size=Number(v.size)||22;context.font=uiDamageFont(size);
    const digits=[...String(v.text??"")],stars=v.asteriskColors??[];
    const chars=[...digits,...stars.map(()=>"*")],widths=chars.map(ch=>context.measureText(ch).width||size*.6),kern=size*.09;
    return {size,chars,widths,kern,starColors:stars,numberLength:digits.length,total:Math.max(1,widths.reduce((a,b)=>a+b,0)-kern*Math.max(0,chars.length-1))};
}
UI_EXTRA_DEFAULTS.damage={text:"",color:"#ffffff",size:22,crit:false};
UI_EXTRA_LAYOUTS.damage=(v,context)=>{const g=uiDamageGlyphs(context,v);return {width:g.total+g.size*.6,height:g.size*1.5};};
UI_PAINTERS.damage=(context,v,w,h)=>{
    const g=uiDamageGlyphs(context,v),color=v.color||"#ffffff",o=UI_TEXT_OVERRIDE||{},x0=(w-g.total)/2,y=h/2+g.size*.04;
    const outline=o.outline??Math.max(1.5,g.size*.11),outlineColor=o.outlineColor??uiAlpha(uiMix(color,"#000000",.72),.85),blur=o.shadow??g.size*.18;
    context.textBaseline="middle";context.textAlign="left";context.lineJoin="round";
    const each=draw=>{let x=x0;g.chars.forEach((ch,i)=>{draw(ch,x,i);x+=g.widths[i]-g.kern;});};
    if(blur>0){context.shadowColor=o.shadowColor??"rgba(0,0,0,.35)";context.shadowBlur=blur;context.shadowOffsetX=o.shadowX??0;context.shadowOffsetY=o.shadowY??g.size*.05;}
    if(outline>0){context.lineWidth=outline;context.strokeStyle=outlineColor;each((ch,x)=>context.strokeText(ch,x,y));}
    context.shadowColor="transparent";
    const fill=context.createLinearGradient(0,y-g.size*.5,0,y+g.size*.5);
    fill.addColorStop(0,uiMix(color,"#ffffff",.62));fill.addColorStop(.48,uiMix(color,"#ffffff",.28));fill.addColorStop(1,color);
    each((ch,x,i)=>{context.fillStyle=g.starColors[i-g.numberLength]??fill;context.fillText(ch,x,y);});
};
let uiDamageCount=0;
function uiDamageNumber(b,c){
    return uiSpawnDamageNumber(getContextSprite(b.name,c),{
        amount:resolveValue(b.amount,c),element:resolveValue(b.element,c),size:resolveValue(b.size,c),
        crit:uiTruthy(resolveValue(b.crit,c)),style:resolveValue(b.style,c)
    },c);
}
function uiSpawnDamageNumber(target,{amount,element,secondaryElements=[],size,crit,style,combat=false,bossBar=null},c){
    if(!target||target.deleted)return null;
    const geometry=getSpriteWorldGeometry(target),color=uiElementColor(element);
    const text=String(Number.isFinite(amount)?Math.round(amount):amount);
    size=(Number(size)||22)*(crit?1.35:1);
    const e=uiCreateElement("ui-damage-"+(++uiDamageCount),"damage",{text,color,asteriskColors:secondaryElements.map(uiElementColor),size,crit,style},c);
    // A little random spread so several hits in a row stay readable instead of stacking exactly.
    const spread=combat?(uiDamageCount%5)/5:Math.random();
    const lift=combat?2+(uiDamageCount%4):Math.random()*5;
    const x0=geometry.x+(spread-.5)*Math.max(18,Math.abs(geometry.width)*.5);
    const enemy=combat&&target.variables.team==="enemy";
    const y0=geometry.y+Math.abs(geometry.height)*(enemy ? .28 : combat ? .5 : .26)+lift;
    const keepInView=spriteInCameraView(target);
    Object.assign(e,{uiCombatNumber:combat,uiPassThrough:true,touchable:false,coordinateMode:"world",x:x0,y:y0,layer:UI_TOP-1});ENGINE.spriteOrderDirty=true;
    const life=crit?1.15:.9;
    uiRunAnimation(c,life,t=>{
        const pop=t<.16?1.45-.45*UI_EASINGS.easeOut(t/.16):1;
        e.setScale(pop);
        const y=y0+(combat?18:30)*UI_EASINGS.easeOut(t);
        if(keepInView){
            const {x,y:cameraY}=ENGINE.camera;
            const roomX=Math.max(0,(ENGINE.viewWidth-e.width)/2);
            const roomY=Math.max(0,(ENGINE.viewHeight-e.height)/2);
            e.x=clamp(x0,x-roomX,x+roomX);
            let top=cameraY+roomY;
            if(bossBar?.visible&&!bossBar.deleted){
                const bar=getSpriteWorldGeometry(bossBar);
                top=Math.min(top,bar.y-(bar.height+e.height)/2-3);
            }
            e.y=clamp(y,cameraY-roomY,Math.max(cameraY-roomY,top));
        }else e.y=y;
        e.opacity=t<.6?1:Math.max(0,1-(t-.6)/.4);
    },{wait:false,owner:e,key:"damage",done:()=>removeSpriteObject(e)});
    return e;
}
function uiSetTextStyle(target,b,c){
    const values={textOutline:resolveValue(b.outline,c),textOutlineColor:resolveValue(b.outlineColor,c),textShadow:resolveValue(b.shadow,c),textShadowColor:resolveValue(b.shadowColor,c)};
    if(target)for(const [key,value] of Object.entries(values))target.setUIProperty(key,value,c);
    else{ML_UI.textStyle={...values};ML_UI.textStyleRevision++;}
}
ENGINE.resetHooks.push(()=>{ML_UI.textStyle={};ML_UI.textStyleRevision++;});

// "Add text": any UI can show a caption centered on it, styled by its text outline/shadow settings.
function uiPaintCaption(context,v,w,h){
    const caption=v.caption==null?"":String(v.caption);if(!caption)return;
    UI_TEXT_OVERRIDE=uiTextOverrides(v);
    try{
        const size=Number(v.captionSize)||14,lines=caption.split("\n");
        lines.forEach((line,i)=>uiDrawText(context,line,w/2+(Number(v.captionX)||0),h/2-(Number(v.captionY)||0)+(i-(lines.length-1)/2)*size*1.25,{size,weight:"600",color:v.captionColor||"#fff",glyphCenter:true}));
    }finally{UI_TEXT_OVERRIDE=null;}
}
