import {createGame} from '../../webpages/apps/tcg/game/engine.js';
import {deckPresets} from '../../webpages/apps/tcg/shared/cards.js';
import {chooseAIAction,applyAIAction} from '../../webpages/apps/tcg/game/ai.js';
const seeds=Number(process.argv[2]||12),results=[];
for(let seed=1;seed<=seeds;seed++)for(const startingPlayer of [0,1]){
 let state=seed;const random=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;};
 const game=createGame(deckPresets.slice(0,2),random,{startingPlayer}),turns=new Map();let steps=0;
 while(game.winner===null&&game.turn<=50&&steps<1600){
  const owner=game.pending?1-game.active:game.active;let context=turns.get(owner);if(!context||context.turn!==game.turn){context={turn:game.turn,steps:0,used:new Set()};turns.set(owner,context);}
  const action=context.steps>=64&&!game.pending?{kind:'end'}:chooseAIAction(game,{used:context.used,lookahead:false,limit:20});
  if(!action)throw Error('No legal action');applyAIAction(game,action);if(action.key)context.used.add(action.key);context.steps++;steps++;
 }
 results.push({seed,startingPlayer,winner:game.winner,turn:game.turn,steps,reason:game.log.at(-1)?.message});
}
const wins=[0,0];for(const r of results)if(r.winner!==null)wins[r.winner]++;
console.log(JSON.stringify({games:results.length,decks:deckPresets.map(d=>d.name),wins,draws:results.filter(r=>r.winner===null).length,meanTurns:Math.round(results.reduce((n,r)=>n+r.turn,0)/results.length*10)/10,results},null,2));
