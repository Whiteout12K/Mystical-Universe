import {stringLiteral} from './symbols.mjs';
import {effectInputDefinitions,selectedEffect} from './effect-inputs.mjs';

export const effectBlocks=new Set([
    'mlApplyEffect','mlRemoveEffect','mlEffectStacks','mlEffectiveStat','mlBindEffectBar',
    'mlChangeResource','mlDealDamage','mlAction','mlMove','mlSkillEvent'
]);

const effectNotes={
    'knockback':'Move the target away from the source. With no positioned source, use the target’s facing.',
    'knockback3':'Move the target away from the source. With no positioned source, use the target’s facing.',
    'shield':'Use the scaling fields for a percentage of a target or source stat. An amount in details sets a flat shield.',
    'ultimate-shield':'Give the effect at least five seconds for the conversion.',
    'super-shield':'It lasts until broken by damage with empowered set to true, or until an explicit duration ends.',
    'embrace-goddess':'Use details.light for the points in the light meter.',
    'letm-cook':'Every ten stacks adds Invention. The action associated with the invention can be scripted from its stack count.',
    'overwhelming-mana':'Tracks energy-charge stacks for the skill using them.',
    'holy-aura':'Use details.level for the equipment level.',
    'jaune':'Deals one pulse each second. Set details.element and optionally details.radius in stage units (default 5).',
    'charged':'Use the ML damage block with the hit’s aura, element and skillLevel in details. The AoE radius defaults to 5 stage units.',
    'inferno':'Use the dash skill-event block with the Stage 3 damage and the sprites hit by the flames.',
    'angels-enlightened':'Use ML action value for the extra affinity and Light Skill readiness. Use ML skill event for Light Finishing, Lux Bind and an off-field strike.',
    'attack-up1-5':'Use details.tier from 1 to 5 or enter an ID from attack-up1 through attack-up5.',
    'lifelink':'Use the same details.group on linked actors. Use details.share on eligible effect applications to share those applications with the linked group.',
    'armor-piercing':'Use details.maxStacks of 2 when the caster’s Gold Star allows it.',
    'broken-shard':'Use details.shards for the battlefield’s shard count and details.glass for a glass attack.',
    'bleu':'The catalog has no mechanic for this effect yet. JScratch tracks its timer and icon.',
    'violet':'The catalog has no mechanic for this effect yet. JScratch tracks its timer and icon.',
    'blanc':'The catalog has no mechanic for this effect yet. JScratch tracks its timer and icon.',
    'noir':'The catalog has no mechanic for this effect yet. JScratch tracks its timer and icon.'
};

export function appendEffectHelp(card,block,definition,catalog){
    const index=definition.params.findIndex(param=>param.name==='effect');
    if(index<0||!catalog)return;
    const selected=stringLiteral(block.getInputTargetBlock('ARG'+index)?.getFieldValue('VALUE')??'')??'';
    const entries=Object.entries(catalog).sort((a,b)=>a[1].name.localeCompare(b[1].name));
    const picker=document.createElement('select'),description=document.createElement('div');
    picker.setAttribute('aria-label','Effect to explain');
    picker.className='block-help-effect';
    for(const [id,entry] of entries)picker.append(new Option(entry.name+' ['+id+']',id));
    picker.value=selectedEffect(catalog,selected)??entries[0]?.[0]??'';
    const explain=()=>{
        const entry=catalog[picker.value];description.replaceChildren();if(!entry)return;
        for(const [field,html] of Object.entries(entry)){
            if(!/^description\d*$/.test(field)||!html)continue;
            const paragraph=document.createElement('p');
            paragraph.textContent=new DOMParser().parseFromString(html,'text/html').body.textContent.replace(/^\s*>\s*/,'');
            description.append(paragraph);
        }
        const settings=entry.jscratch;
        const fields=effectInputDefinitions(entry,[]);
        if(settings?.duration!==undefined||fields.length){
            const paragraph=document.createElement('p');
            const defaults=fields.map(field=>field.label+' '+(field.default===''?'(empty)':field.default));
            if(settings?.duration!==undefined){
                defaults.unshift('duration '+(settings.duration==='i'?'indefinite':settings.duration+' seconds'));
            }
            paragraph.textContent='Defaults · '+defaults.join(', ');
            description.append(paragraph);
        }
        const note=effectNotes[picker.value];
        if(note){const paragraph=document.createElement('p');paragraph.textContent=note;description.append(paragraph);}
    };
    picker.addEventListener('change',explain);explain();
    const heading=document.createElement('div');heading.className='block-help-subtitle';heading.textContent='Effect guide';
    card.append(heading,picker,description);
}
