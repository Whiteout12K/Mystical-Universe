// Module worker for the editor's Quick Playtest: plays AI games with the draft card library
// so the editor stays responsive. Message in: {database, games, difficulty}.
import {useCardDatabase,deckPresets} from '../shared/cards.js';
import {runBalanceGames} from './balance-sim.js';
import {configureStatuses} from '../shared/status-codex.js';
import {configureReactionIndex} from '../shared/reaction-index.js';
import {configureEffectDescriptions} from '../shared/effect-glossary.js';
self.onmessage=({data})=>{
 try{
  if(data.database){const db=data.database;configureStatuses(db.statusDefinitions);configureEffectDescriptions(db.effectDescriptions);configureReactionIndex(db.cards);useCardDatabase(db);}
  const report=runBalanceGames({games:data.games,difficulty:data.difficulty,firstSeed:data.firstSeed||1,decks:(data.deckIds||[]).map(id=>deckPresets.find(d=>d.id===id)).filter(Boolean).length===2?data.deckIds.map(id=>deckPresets.find(d=>d.id===id)):deckPresets.slice(0,2),onGame:(record,done,total)=>self.postMessage({kind:'progress',done,total,winner:record.winner,turn:record.turn})});
  report.records=report.records.map(({players,...rest})=>rest);
  self.postMessage({kind:'done',report});
 }catch(error){self.postMessage({kind:'error',message:error.message||String(error)});}
};
