// Online rooms play with the cards the website serves right now, not only the copy bundled when
// this worker was deployed. A room takes the latest library from the site while players are in the
// lobby, keeps that snapshot for the whole match (stored with the room), and falls back to the
// bundled cards for rooms created before the site origin was recorded. Rooms can share one isolate,
// so each room re-applies its own snapshot before it touches the engine.
import {cardDatabase,deckPresets} from '../../../webpages/apps/tcg/shared/cards.js';
import {applyCardLibrary,cardLibraryRevision} from '../../../webpages/apps/tcg/shared/card-library.js';
import {validateOnlineDeck} from '../../../webpages/apps/tcg/shared/deck-code.js';
const bundled=structuredClone(cardDatabase),cache=new Map(),freshForMs=30000;
let active=bundled;
export const bundledLibrary=bundled;
const versions=new WeakMap();
export function roomLibraryRevision(db=bundled){
 if(!versions.has(db))versions.set(db,cardLibraryRevision(db));
 return versions.get(db);
}
export const cardLibraryPath='/webpages/apps/tcg/tcg-cards.json';
export function useRoomLibrary(db){
 const target=db||bundled;if(active===target)return;
 try{applyCardLibrary(target);active=target;}catch(error){if(target!==bundled){applyCardLibrary(bundled);active=bundled;}throw error;}
}
export function validOrigin(origin){try{const url=new URL(origin);return ['https:','http:'].includes(url.protocol)&&url.origin===origin;}catch{return false;}}
export async function latestLibrary(origin,{fetcher=fetch,now=Date.now(),requireFresh=false}={}){
 if(!validOrigin(origin))return null;const hit=cache.get(origin);if(!requireFresh&&hit&&now-hit.at<freshForMs)return hit.db;
 try{
  const response=await fetcher(origin+cardLibraryPath,{cache:'no-store',redirect:'error',headers:{Accept:'application/json'}});if(!response.ok)throw Error('HTTP '+response.status);
  const db=await response.json();if(!db?.cards||Array.isArray(db.cards)||typeof db.cards!=='object'||!Array.isArray(db.decks)||db.decks.length<2)throw Error('Not a card library.');
  // Make sure the library loads before a room depends on it; a broken file keeps the last good one.
  const previous=active;
  if(!hit||roomLibraryRevision(hit.db)!==roomLibraryRevision(db)){
   try{applyCardLibrary(db);for(const preset of deckPresets)validateOnlineDeck(preset);}finally{applyCardLibrary(previous);active=previous;}
  }else{hit.at=now;return hit.db;}
  cache.set(origin,{db,at:now});return db;
 }catch{return requireFresh?null:hit?.db||null;}
}
