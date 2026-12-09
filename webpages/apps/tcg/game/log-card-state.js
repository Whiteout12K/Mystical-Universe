// Public replay frames retain effects without exposing hand/deck identities.
export function logCardState(definition,entry,index,frames,game){
 const frame=frames.find(f=>f.logCount>index&&f.turn===entry.turn);
 const state=frame||game;
 const candidates=[];
 for(const player of state.players||[])for(const root of [player.district,...player.characters||[],...player.locations||[],...player.spells||[],...player.armory||[]]){
  if(!root)continue;
  for(const card of [root,...root.skills||[],...root.equipment||[]])if(card.id===definition.id)candidates.push({card,player});
 }
 const uids=[entry.sourceUid,entry.targetUid,...entry.targetUids||[]].filter(Boolean);
 return candidates.find(c=>uids.includes(c.card.uid))|| (entry.cardId===definition.id&&entry.sourceUid?null:candidates.length===1?candidates[0]:null);
}
