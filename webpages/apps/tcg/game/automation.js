export function decisionOwner(game){return game.phase==='opening'?game.openingPlayer:game.pending?1-game.active:game.active;}
export function automatedPlayer(game,{ai=false,autoPlayers=new Set()}={}){if(!game||game.winner!==null)return null;const owner=decisionOwner(game);return (ai&&owner===1||autoPlayers.has(owner))?owner:null;}
