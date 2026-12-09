import database from '../tcg-cards.json' with {type:'json'};
import {reactionName} from './element-reactions.js';
// Every named element reaction in the library, including those carried by constructs,
// so a [Reaction Name] written on any card can be coloured and opened for its explanation.
let source=database.cards,cache=null;
export function configureReactionIndex(cards){source=cards||{};cache=null;}
function collect(abilities,owner,index){
 for(const a of abilities||[]){
  if(a.elementReaction){const name=reactionName(a.elementReaction),key=name.toLowerCase();if(!index.has(key))index.set(key,{name,element:a.elementReaction.element||'colorless',kind:a.elementReaction.kind,owner});}
  for(const e of a.effects||[])if(e.type==='summon-minions')collect(e.abilities,e.name||owner,index);
 }
}
export function reactionIndex(){if(!cache){cache=new Map();for(const c of Object.values(source))collect(c.game?.abilities,c.name,cache);}return cache;}
export const findReaction=name=>reactionIndex().get(String(name||'').replace(/[\[\]]/g,'').trim().toLowerCase())||null;
export const reactionSources=()=>Object.values(source).map(c=>({name:c.name,abilities:c.game?.abilities||[]}));
