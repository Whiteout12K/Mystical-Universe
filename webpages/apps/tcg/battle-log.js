// Keep the turn owner separate from the acting player (for defense and reactions).
export function recordLog(game,type,message,details={}){
 const entry={turn:game.turn,active:game.active,player:game.active,type,message,...details};
 game.log.push(entry);return entry;
}
export function logTurns(entries){
 const turns=new Map();
 for(const entry of entries){if(!turns.has(entry.turn))turns.set(entry.turn,{turn:entry.turn,active:entry.active,entries:[]});turns.get(entry.turn).entries.push(entry);}
 return [...turns.values()].sort((a,b)=>b.turn-a.turn);
}
