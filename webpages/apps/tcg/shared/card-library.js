// Switch every rule table to one card library: cards, decks, custom effects ([Statuses]),
// effect descriptions and which cards hold reactions. Used by the editor's Quick Playtest
// worker and by the online match server, so both play with exactly the cards given.
import {cardDatabase,useCardDatabase} from './cards.js';
import {configureStatuses} from './status-codex.js';
import {configureReactionIndex} from './reaction-index.js';
import {configureEffectDescriptions} from './effect-glossary.js';
export function applyCardLibrary(db){
 configureStatuses(db.statusDefinitions);configureEffectDescriptions(db.effectDescriptions);configureReactionIndex(db.cards);useCardDatabase(db);
}


// Include printed cards, preset lists and effect tables in the room version.
export function cardLibraryRevision(db=cardDatabase){
 let hash=2166136261;
 for(const character of JSON.stringify(db))hash=Math.imul(hash^character.charCodeAt(0),16777619);
 return (hash>>>0).toString(16);
}
