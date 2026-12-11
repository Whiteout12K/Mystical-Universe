// Run from the repository root: node scripts/tcg-balance-audit.mjs [result.json] [difficulty] [seeds] [deck id] [deck id]
// Without deck ids it plays the first two presets (Radiant Vanguard vs Tempest Constructs).
// Fixed seeds provide regression evidence, not a human-play win-rate estimate.
// Each seed plays twice (each deck goes first once). The report lists wins, how games ended,
// and per deck the cards played, attacks used, abilities/reactions fired and finishing moves.
import {writeFile} from 'node:fs/promises';
import {runBalanceGames} from '../webpages/apps/tcg/game/balance-sim.js';
import {deckPresets} from '../webpages/apps/tcg/shared/cards.js';

const difficulty=process.argv[3]||'standard',seeds=Number(process.argv[4]||12);
if(!['practice','standard','tactician'].includes(difficulty)||!Number.isInteger(seeds)||seeds<1||seeds>64)throw Error('Use: node scripts/tcg-balance-audit.mjs [result.json] [practice|standard|tactician] [1–64 seeds]');
const ids=process.argv.slice(5,7),decks=ids.length===2?ids.map(id=>deckPresets.find(d=>d.id===id)||(()=>{throw Error('Unknown deck '+id+'. Decks: '+deckPresets.map(d=>d.id).join(', '));})()):deckPresets.slice(0,2);
const result=runBalanceGames({games:seeds*2,difficulty,decks});
const top=(list,n=5)=>list.slice(0,n).map(x=>x.name+' ×'+x.count).join(', ')||'—';
console.log(`${result.games} games · ${difficulty} · mean ${result.meanTurns.toFixed(1)} turns · unfinished ${result.unfinished}`);
for(const d of result.decks){
 console.log(`\n${d.deck}: ${d.wins} wins (${d.winsGoingFirst} going first)`);
 console.log('  won by:   '+top(d.winReasons)+'\n  lost by:  '+top(d.lossReasons)+'\n  finishers: '+top(d.finishers,3));
 console.log('  played:   '+top(d.played,8)+'\n  attacks:  '+top(d.attacks,6)+'\n  abilities: '+top(d.abilities,6)+'\n  reactions: '+top(d.reactions,6)+'\n  triggered: '+top(d.triggered,6));
}
if(process.argv[2])await writeFile(process.argv[2],JSON.stringify(result,null,2)+'\n');
if(result.unfinished||result.failures.length)process.exitCode=1;
