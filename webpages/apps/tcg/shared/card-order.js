// Stable gallery order. Districts belong with locations; IDs never change when renumbering.
const ranks={character:0,skill:1,location:2,district:2,equipment:3};
const data=card=>card.game||card;
export const cardNumber=card=>Number(String(card.card_number||card.print?.card_number||'').match(/\d+/)?.[0]||0);
export function compareCards(a,b){return (ranks[data(a).type]??4)-(ranks[data(b).type]??4)||cardNumber(a)-cardNumber(b)||a.name.localeCompare(b.name);}
