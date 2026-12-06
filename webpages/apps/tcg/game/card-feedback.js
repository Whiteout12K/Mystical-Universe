// Temporary emphasis is shared by damage, healing and triggered effects.
// Leases prevent overlapping cues from restoring a card too early.
const focused=new Map();
export function emphasizeCard(card){
 let leases=focused.get(card);if(!leases){leases=new Set();focused.set(card,leases);card.classList.add('tcg-feedback-focus');const label=typeof document==='undefined'?null:document.querySelector?.('.tcg-pinned-status[data-card-uid="'+card.dataset?.cardUid+'"]');if(label){leases.label=label;label.classList.add('tcg-feedback-focus');}}
 const lease={};leases.add(lease);
 return()=>{leases.delete(lease);if(!leases.size){card.classList.remove('tcg-feedback-focus');leases.label?.classList.remove('tcg-feedback-focus');focused.delete(card);}};
}
