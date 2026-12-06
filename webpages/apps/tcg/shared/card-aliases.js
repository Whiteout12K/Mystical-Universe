// Removed character editions resolve to the remaining character in old saved decks.
export const retiredCharacters={ellie:'avery',caela:'avery','avery-regnum':'avery','avery-winged':'avery','kaden-vanguard':'kaden','ted-magnet':'ted','amos-envoy':'amos','kiara-interlude':'kiara',ceresara:'lux'};
export const canonicalCardId=id=>retiredCharacters[id]||id;
export function upgradeSavedDeck(record,catalog,presets){
 if(!Array.isArray(record?.deck))return record;
 if(!record?.deck?.some(id=>retiredCharacters[id])&&!retiredCharacters[record?.leader])return record;
 const leader=canonicalCardId(record.leader),counts=new Map(),deck=record.deck.map(canonicalCardId).map(id=>{const count=counts.get(id)||0;if(!catalog[id]||count>=2)return null;counts.set(id,count+1);return id;}),template=presets.find(p=>p.leader===leader)||presets[0];
 for(let index=0;index<deck.length;index++)if(!deck[index]){const replacement=template.deck.find(id=>id!==leader&&(counts.get(id)||0)<2);if(!replacement)return record;deck[index]=replacement;counts.set(replacement,(counts.get(replacement)||0)+1);}
 return {...record,leader,deck};
}
