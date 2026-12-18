// Module worker for the editor's Quick Playtest: plays AI games with the draft card library
// so the editor stays responsive. Message in: {database, games, difficulty}.
import {deckPresets} from '../shared/cards.js';
import {applyCardLibrary} from '../shared/card-library.js';
import {runBalanceGames} from './balance-sim.js';
self.onmessage=({data})=>{
 try{
  if(data.database)applyCardLibrary(data.database);
  const report=runBalanceGames({games:data.games,difficulty:data.difficulty,firstSeed:data.firstSeed||1,inject:Array.isArray(data.inject)?data.inject.filter(id=>typeof id==='string'):[],decks:(data.deckIds||[]).map(id=>deckPresets.find(d=>d.id===id)).filter(Boolean).length===2?data.deckIds.map(id=>deckPresets.find(d=>d.id===id)):deckPresets.slice(0,2),onGame:(record,done,total)=>self.postMessage({kind:'progress',done,total,winner:record.winner,turn:record.turn})});
  report.records=report.records.map(({players,...rest})=>rest);
  self.postMessage({kind:'done',report});
 }catch(error){self.postMessage({kind:'error',message:error.message||String(error)});}
};
