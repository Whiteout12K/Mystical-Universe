// Keep the turn owner separate from the acting player (for defense and reactions).
export function recordLog(game,type,message,details={}){
 const previous=game.log.at(-1),sameTurn=previous?.turn===game.turn;
 const reaction=details.reaction||['Damage','Shield','Discard','Rule'].includes(type);
 const depth=details.depth??(reaction&&sameTurn?Math.max(1,game.ruleQueue?.running?2:1):0);
 let parent=null;if(depth&&sameTurn)for(let i=game.log.length-1;i>=0;i--){const candidate=game.log[i];if(candidate.turn!==game.turn)break;if((candidate.depth||0)<depth){parent=candidate;break;}}
 const entry={turn:game.turn,active:game.active,player:game.active,type,message,id:(game.logSerial=(game.logSerial||game.log.at(-1)?.id||0)+1),depth,parentId:parent?.id||null,...details};
 game.log.push(entry);return entry;
}
export function logTurns(entries){
 const turns=new Map();
 for(const entry of entries){if(!turns.has(entry.turn))turns.set(entry.turn,{turn:entry.turn,active:entry.active,entries:[]});turns.get(entry.turn).entries.push(entry);}
 return [...turns.values()].sort((a,b)=>b.turn-a.turn);
}
