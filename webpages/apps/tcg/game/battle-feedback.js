import {attackElement} from './engine.js';
// Feedback text lives above cards and their separate pinned-icon layer.
// Position only while a cue exists; there is no permanent animation loop.
const cues=new Map();let layer=null,frame=0;
export function scheduleBattleFeedback(){if(cues.size&&!frame)frame=requestAnimationFrame(positionFeedback);}
function positionFeedback(){
 frame=0;const width=window.visualViewport?.width||innerWidth,height=window.visualViewport?.height||innerHeight,counts=new Map();
 for(const [label,card]of cues){if(!card.isConnected){label.remove();cues.delete(label);continue;}const rect=card.getBoundingClientRect(),slot=counts.get(card)||0;counts.set(card,slot+1);label.style.left=Math.max(8,Math.min(width-label.offsetWidth-8,rect.left+rect.width/2-label.offsetWidth/2))+'px';label.style.top=Math.max(8,Math.min(height-label.offsetHeight-8,rect.top+Math.min(20,rect.height*.12)+slot*32))+'px';}
}
export function floatBattleFeedback(card,label){
 if(!layer){layer=document.createElement('div');layer.className='tcg-feedback-layer';document.body.append(layer);}label.classList.add('tcg-floating-feedback');layer.append(label);cues.set(label,card);scheduleBattleFeedback();
 return()=>{cues.delete(label);label.remove();if(!cues.size){layer?.remove();layer=null;}};
}
if(typeof window!=='undefined'){window.addEventListener('resize',scheduleBattleFeedback,{passive:true});window.addEventListener('scroll',scheduleBattleFeedback,{passive:true,capture:true});window.visualViewport?.addEventListener('resize',scheduleBattleFeedback,{passive:true});}
export function attackPhaseText(game,viewer){
 if(!game.pending)return '';
 if(game.responseOwner!==null&&game.responseOwner!==undefined)return game.responseOwner===viewer?'Choose your optional reactions before blocking.':'Waiting for '+game.players[game.responseOwner].name+' to resolve reactions.';
 const defender=1-game.active;return viewer===defender?'Choose '+game.pending.remaining+' blocker'+(game.pending.remaining===1?'':'s')+' for '+game.pending.power+' incoming '+(attackElement(null,{affinity:game.pending.affinity,subElement:game.pending.subElement})?attackElement(null,{affinity:game.pending.affinity,subElement:game.pending.subElement})+' ':'')+'ATK.':'Waiting for '+game.players[defender].name+' to choose blockers.';
}
