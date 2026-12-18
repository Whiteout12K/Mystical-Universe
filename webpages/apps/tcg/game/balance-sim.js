// Quick AI-vs-AI playtests shared by the balance audit script and the editor's Quick Playtest.
// Fixed seeds make a run repeatable: the same cards and settings give the same games.
import {deckPresets} from '../shared/cards.js';
import {createGame,reactionDetails,definition,characterAttacks} from './engine.js';
import {cardAbilities} from '../shared/abilities.js';
import {chooseAIAction,applyAIAction,wrapUpAction} from './ai.js';
import {decisionOwner} from './automation.js';

const nameOf=card=>{try{return definition(card).name;}catch{return card?.id||'?';}};
const findCard=(game,uid)=>{for(const p of game.players)for(const c of [p.district,...p.characters,...p.locations,...(p.spells||[])]){if(c.uid===uid)return c;for(const a of [...(c.skills||[]),...(c.equipment||[])])if(a.uid===uid)return a;}return null;};
const bump=(map,key,n=1)=>{map[key]=(map[key]||0)+n;};
const sorted=map=>Object.entries(map).sort((a,b)=>b[1]-a[1]).map(([name,count])=>({name,count}));

// Name the move before it is applied (hand indexes and reaction tickets change afterwards).
function describe(game,action){
 const p=game.players[game.active];
 if(action.kind==='play')return{kind:'play',name:nameOf({id:p.hand[action.index]})};
 if(action.kind==='equip')return{kind:'equip',name:nameOf(findCard(game,action.uid)||{id:p.armory?.find(a=>a.uid===action.uid)?.id})};
 if(action.kind==='attack'){const c=findCard(game,action.uid),option=characterAttacks(c).find(o=>o.id===action.attackId);return{kind:'attack',name:nameOf(c)+' · '+(option?.d?.name||option?.d?.attacks?.[0]?.name||'Attack')};}
 if(action.kind==='ability'){const c=findCard(game,action.uid),ability=c&&cardAbilities(definition(c)).find(a=>a.id===action.abilityId);return{kind:'ability',name:nameOf(c)+' · '+(ability?.name||'Ability')};}
 if(action.kind==='reaction'){const d=reactionDetails(game,action.reactionId);return{kind:'reaction',name:d?nameOf(d.entry.source)+' · '+(d.ability.name||'Reaction'):'Reaction'};}
 // A block resolves the pending attack, so credit that attack for whatever it finishes.
 if(action.kind==='defend')return{kind:'block',name:nameOf(findCard(game,action.uid)),resolves:game.pending?.name?game.pending.name+' · '+(game.pending.skill||'Attack'):''};
 if(action.kind==='roll-crit'||action.kind==='resolve-area')return{kind:action.kind,name:action.kind,resolves:game.pending?.name?game.pending.name+' · '+(game.pending.skill||'Attack'):''};
 return{kind:action.kind,name:action.kind};
}
const endingReason=message=>/12 District Points/.test(message||'')?'District Points':/opposing leader/.test(message||'')?'Leader defeated':/opposing district/.test(message||'')?'District destroyed':'Card victory effect';

// decks: the two deck presets to play (default: the first two in the card file).
// inject: card ids put twice in each opening hand and on top of each deck, so one card gets tested.
export function playOneGame({seed=1,startingPlayer=0,difficulty='standard',decks=deckPresets.slice(0,2),maxTurns=36,maxActions=900,inject=[]}={}){
 let state=seed*1009;const random=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;};
 // AI look-ahead copies lose the game's seeded random source and fall back to Math.random;
 // seed that too for the length of the game so a run repeats exactly.
 let side=seed*7919+startingPlayer;const systemRandom=Math.random;Math.random=()=>{side=(Math.imul(side,1664525)+1013904223)>>>0;return side/4294967296;};
 try{const game=createGame(decks,random,{startingPlayer});for(const id of inject)for(const p of game.players){p.hand.push(id,id);p.deck.push(id,id);}return play(game);}finally{Math.random=systemRandom;}
 function play(game){
 const used=new Map(),failures=[];
 const players=game.players.map(()=>({played:{},attacks:{},abilities:{},reactions:{},triggered:{},blocks:0}));
 let actions=0,steps=0,turnKey='',finish=null;
 while(game.winner===null&&game.turn<maxTurns&&actions<maxActions){
  actions++;
  const reactions=(game.pendingReactions||[]).map(r=>reactionDetails(game,r.id)).filter(Boolean);
  game.pendingReactions=reactions.map(r=>r.ticket);game.responseOwner=reactions.find(r=>r.state.enabled)?.ticket.owner??null;
  const owner=decisionOwner(game),key=game.turn+':'+owner;if(key!==turnKey){turnKey=key;steps=0;}
  if(!used.has(key))used.set(key,new Set());
  // Same guard as the match screen: a turn that runs too long is wrapped up legally.
  const action=++steps>=64&&game.active===owner&&!game.pending&&game.responseOwner===null?wrapUpAction(game):chooseAIAction(game,{used:used.get(key),difficulty});
  if(!action){failures.push('The computer found no legal move on turn '+game.turn+'.');break;}
  let move=null;try{move=describe(game,action);}catch{}
  try{applyAIAction(game,action);if(action.key)used.get(key).add(action.key);}
  catch(error){failures.push(error.message);break;}
  const stats=players[owner];
  if(move){if(move.kind==='play'||move.kind==='equip')bump(stats.played,move.name);else if(move.kind==='attack')bump(stats.attacks,move.name);else if(move.kind==='ability')bump(stats.abilities,move.name);else if(move.kind==='reaction')bump(stats.reactions,move.name);else if(move.kind==='block')stats.blocks++;}
  if(game.winner!==null&&!finish)finish={by:move?.resolves||move?.name||'',kind:move?.resolves?'attack':move?.kind||'',player:move?.resolves?1-owner:owner};
 }
 // Automatic triggers come from the log, so passives and auras count even when no one chose them.
 for(const entry of game.log)if(entry.reaction&&entry.type==='Ability'&&entry.cardId&&entry.player!=null)bump(players[entry.player].triggered,nameOf({id:entry.cardId}));
 const ending=game.log.at(-1)?.message||'';
 // Effects that could not resolve point at card data the engine cannot carry out.
 const problems=game.log.filter(e=>/could not resolve/.test(e.message||'')).map(e=>e.message);
 const midgameDefeats=[0,0];
 for(const entry of game.log)if(entry.turn>=5&&entry.turn<=14&&entry.type==='Damage'&&entry.cardType==='Character'&&entry.message.endsWith(' — defeated.')&&entry.player!=null)midgameDefeats[entry.player]++;
 return{midgameDefeats,seed,startingPlayer,winner:game.winner,turn:game.turn,actions,failures,problems,ending,reason:game.winner===null?'Unfinished (turn limit)':endingReason(ending),finish,players,dp:game.players.map(p=>p.district?.hp)};
 }
}

export function summarize(records,{decks=deckPresets.slice(0,2),difficulty='standard'}={}){
 const per=decks.map((deck,index)=>{
  const merged={played:{},attacks:{},abilities:{},reactions:{},triggered:{}};let blocks=0;
  for(const r of records){const s=r.players[index];if(!s)continue;for(const key of Object.keys(merged))for(const [n,c]of Object.entries(s[key]))bump(merged[key],n,c);blocks+=s.blocks;}
  const wins=records.filter(r=>r.winner===index),losses=records.filter(r=>r.winner===1-index),lossReasons={},winReasons={};
  for(const r of wins)bump(winReasons,r.reason);for(const r of losses)bump(lossReasons,r.reason);
  return{deck:deck.name,wins:wins.length,winsGoingFirst:wins.filter(r=>r.startingPlayer===index).length,winReasons:sorted(winReasons),lossReasons:sorted(lossReasons),
   finishers:sorted(wins.reduce((m,r)=>(r.finish?.by&&bump(m,r.finish.by),m),{})),blocks,
   played:sorted(merged.played),attacks:sorted(merged.attacks),abilities:sorted(merged.abilities),reactions:sorted(merged.reactions),triggered:sorted(merged.triggered)};
 });
 const problems={};for(const r of records)for(const m of r.problems||[])bump(problems,m);
 return{difficulty,games:records.length,unfinished:records.filter(r=>r.winner===null).length,failures:records.flatMap(r=>r.failures),problems:sorted(problems),meanTurns:records.reduce((t,r)=>t+r.turn,0)/Math.max(1,records.length),decks:per,records};
}

// Plays `games` games, alternating who goes first. onGame(record,done,total) reports progress.
export function runBalanceGames({games=4,difficulty='standard',firstSeed=1,decks=deckPresets.slice(0,2),onGame=null,inject=[]}={}){
 const records=[];
 for(let i=0;i<games;i++){const record=playOneGame({seed:firstSeed+Math.floor(i/2),startingPlayer:i%2,difficulty,decks,inject});records.push(record);onGame?.(record,i+1,games);}
 return summarize(records,{decks,difficulty});
}
