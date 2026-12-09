import {formatText} from './formatter.js';
import {prependEffectKind} from './effect-kind.js';
// One formatter/palette for regular effects, sub-elements and custom explanations.
export function renderEffectDescription(parent,label,text,unit=null){
 parent.classList.add('tcg-effect-description');parent.replaceChildren();
 formatText(parent,text);prependEffectKind(parent,label,unit);return parent;
}
