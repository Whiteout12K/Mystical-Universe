// Clicking a block in the palette opens a small explanation card. Editor-only; nothing is executed.
import {blockHelp} from './help.mjs';
import {blockTitle} from './labels.mjs';
import {appendEffectHelp} from './effect-help.mjs';
const BUILTIN={
    js_expression:{title:'value',kind:'Reporter — gives a value',text:'A typed value: text in quotes ("Player"), a number (25), true/false, or a list like ["a","b"]. Drop it into any input.',params:[]},
    js_boolean_expression:{title:'true / false',kind:'True/false reporter',text:'A fixed true or false value for conditions.',params:[]},
    js_boolean_test:{title:'test',kind:'True/false reporter',text:'Turns any value into true or false so it fits a condition (0, empty text and false count as false).',params:[]},
    js_code:{title:'JavaScript',kind:'Command',text:'Raw JavaScript kept exactly as written. Use it for code the blocks do not cover.',params:[]}
};
const element=(tag,className,text)=>{const node=document.createElement(tag);if(className)node.className=className;if(text!==undefined)node.textContent=text;return node;};
export function setupBlockHelp(Blockly,workspace,catalog,getEffectsCatalog){
    const definitions=new Map(catalog.map(d=>['js_'+d.name+(d.reporter?'_value':''),d]));
    const card=element('div','block-help');card.id='block-help';card.setAttribute('role','dialog');card.setAttribute('aria-label','Block help');card.hidden=true;document.body.append(card);
    let shownFor=null;
    const close=()=>{card.hidden=true;shownFor=null;};
    function show(block,fromPalette=false){
        const root=fromPalette?(block.getRootBlock?.()??block):block,d=definitions.get(root.type);
        const help=d?blockHelp(d,blockTitle(d)):BUILTIN[root.type];if(!help)return;
        if(fromPalette&&shownFor===root.id&&!card.hidden)return;
        shownFor=root.id;card.replaceChildren();
        const top=element('div','block-help-top'),closeButton=element('button','block-help-close','×');closeButton.setAttribute('aria-label','Close help');closeButton.onclick=close;
        top.append(element('strong','block-help-title',help.title),closeButton);
        card.append(top,element('span','block-help-kind',help.kind),element('p','block-help-text',help.text));
        if(help.params.length){
            const list=element('dl','block-help-params');
            for(const param of help.params){list.append(element('dt','',param.name),element('dd','',param.text));}
            card.append(element('div','block-help-subtitle','Inputs'),list);
        }
        if(d)appendEffectHelp(card,root,d,getEffectsCatalog?.());
        if(d)card.append(element('code','block-help-code',d.name+'('+d.params.map(p=>p.name).join(', ')+(d.rest?(d.params.length?', ':'')+'…blocks':'')+')'));
        if(root.isInFlyout)card.append(element('p','block-help-hint','Drag the block onto the canvas to use it.'));
        card.hidden=false;
        const rect=root.getSvgRoot?.()?.getBoundingClientRect?.(),width=card.offsetWidth||320,height=card.offsetHeight||200;
        const left=rect?Math.min(window.innerWidth-width-12,rect.right+14):80,topPos=rect?Math.min(window.innerHeight-height-12,Math.max(12,rect.top-6)):80;
        card.style.left=Math.max(12,left)+'px';card.style.top=Math.max(12,topPos)+'px';
    }
    let attached=null;
    const attach=()=>{
        const flyoutWorkspace=workspace.getFlyout?.()?.getWorkspace?.()??workspace.getToolbox?.()?.getFlyout?.()?.getWorkspace?.();
        if(!flyoutWorkspace||attached===flyoutWorkspace)return;attached=flyoutWorkspace;
        // The palette never auto-closes, so a plain click (no drag) arrives as a CLICK event here.
        flyoutWorkspace.addChangeListener(event=>{
            if(event.type===Blockly.Events.CLICK&&event.blockId){const block=flyoutWorkspace.getBlockById(event.blockId);if(block)show(block,true);}
            else if(event.type===Blockly.Events.BLOCK_DRAG&&event.isStart)close();
        });
    };
    attach();workspace.addChangeListener(event=>{if(event.type===Blockly.Events.TOOLBOX_ITEM_SELECT){attach();close();}});
    document.addEventListener('pointerdown',event=>{if(!card.hidden&&!card.contains(event.target)&&!event.target.closest?.('.blocklyFlyout'))close();},true);
    document.addEventListener('keydown',event=>{if(event.key==='Escape'&&!card.hidden)close();});
    return {show,close};
}
