// Which extra settings the ⚙ panel offers on each UI block. They serialize as one trailing object literal,
// for example uiHealthBar("ui-hp", …, { border: 0, textOutline: 1 }). Presentation metadata only.
import {parse} from './vendor/acorn.mjs';
import {UI_CREATORS} from './symbols.mjs';
const f=(key,label,type,extra={})=>({key,label,type,...extra});
const ADD_TEXT={title:'Add text',fields:[f('caption','Text on top','text'),f('captionSize','Size','number'),f('captionColor','Color','color'),f('captionX','Move right','number'),f('captionY','Move up','number')]};
const TEXT_LOOK=[f('textOutline','Outline thickness','number'),f('textOutlineColor','Outline color','color'),f('textShadow','Shadow blur','number'),f('textShadowColor','Shadow color','color'),f('textShadowX','Shadow x offset','number'),f('textShadowY','Shadow y offset','number')];
const textGroup=(withSize=true)=>({title:'Text',fields:[...(withSize?[f('textSize','Text size','number'),f('textColor','Text color','color')]:[]),...TEXT_LOOK]});
const LAYER={title:'Layer & opacity',fields:[f('layer','Layer','number'),f('opacity','Opacity (0–1)','number')]};
const BAR={title:'Bar',fields:[f('label','Level tag (left)','text'),f('labelSize','Tag size','number'),f('border','Edge thickness','number'),f('borderColor','Edge color','color'),f('track','Empty side color','color'),f('trailColor','Damage chunk color','color'),f('animate','Animate changes','boolean'),f('speed','Heal speed','number')]};
const LOW={title:'Low health colors',fields:[f('lowColors','Change color when low','boolean'),f('lowAt','Yellow at (0–1)','number'),f('warnAt','Orange at (0–1)','number'),f('criticalAt','Red at (0–1)','number'),f('lowColor','Yellow color','color'),f('warnColor','Orange color','color'),f('criticalColor','Red color','color')]};
const GLASS={title:'Look',fields:[f('tint','Fill color','color'),f('radius','Corner roundness','number')]};
const ROUND={title:'Look',fields:[f('iconTint','Icon color (empty = original)','color'),f('color','Energy ring color','color')]};
const PORTRAIT={title:'Portrait',fields:[f('portrait','Crop to circle','boolean'),f('selected','Highlight active portrait','boolean')]};
const ACCENT={title:'Look',fields:[f('color','Accent color','color')]};
const OUTLINE={title:'Shape outline',fields:[f('outlineWidth','Outline thickness','number'),f('outlineColor','Outline color','color')]};
const LEGACY_TEXT={title:'Font',fields:[f('font','Font','text'),f('weight','Weight','choice',{options:['normal','bold']}),f('align','Align','choice',{options:['left','center','right']})]};
const GROUPS={
    uiHealthBar:[textGroup(),BAR,LOW,ADD_TEXT,LAYER],uiManaBar:[textGroup(),BAR,ADD_TEXT,LAYER],
    uiGlassPanel:[GLASS,ADD_TEXT,textGroup(false),LAYER],uiGlassButton:[textGroup(),GLASS,ADD_TEXT,LAYER],
    uiSkillButton:[ROUND,textGroup(false),ADD_TEXT,LAYER],uiIconButton:[ROUND,PORTRAIT,ADD_TEXT,textGroup(false),LAYER],
    uiSlider:[ACCENT,ADD_TEXT,textGroup(false),LAYER],uiToggle:[textGroup(),ACCENT,ADD_TEXT,LAYER],uiTextInput:[textGroup(),ACCENT,ADD_TEXT,LAYER],
    uiLabel:[textGroup(false),ADD_TEXT,LAYER],uiNineSlice:[ADD_TEXT,textGroup(false),LAYER],uiDialog:[textGroup(),LAYER],
    uiText:[textGroup(false),LEGACY_TEXT,LAYER],uiButton:[textGroup(),OUTLINE,ADD_TEXT,LAYER],
    damageNumber:[{title:'Text',fields:TEXT_LOOK}]
};
const DEFAULT_GROUPS=[ADD_TEXT,textGroup(false),OUTLINE,LAYER];
export function styleable(definition){return !!definition&&!definition.reporter&&!definition.container&&(!!definition.style||UI_CREATORS.has(definition.name));}
export function styleGroups(definition){return GROUPS[definition.name]??DEFAULT_GROUPS;}
// Read a trailing { key: value } literal into {key: source text}; null if it is not a plain style object.
export function parseStyleObject(text){
    try{
        const node=parse('('+text+'\n)',{ecmaVersion:'latest'}).body[0].expression;
        if(node.type!=='ObjectExpression')return null;
        const source='('+text+'\n)',entries={};
        for(const p of node.properties){
            if(p.type!=='Property'||p.computed||p.kind!=='init'||p.method||p.shorthand)return null;
            const key=p.key.type==='Identifier'?p.key.name:typeof p.key.value==='string'?p.key.value:null;
            if(!key||!/^[A-Za-z_$][\w$]*$/.test(key))return null;
            entries[key]=source.slice(p.value.start,p.value.end);
        }
        return entries;
    }catch{return null;}
}
export function styleSource(entries){return '{ '+Object.entries(entries).map(([key,value])=>key+': '+value).join(', ')+' }';}
