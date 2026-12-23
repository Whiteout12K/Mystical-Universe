import {attackElement} from './engine.js';
// Feedback text lives above cards and their separate pinned-icon layer.
// Position only while a cue exists; there is no permanent animation loop.
const cues=new Map();let layer=null,frame=0;
export function scheduleBattleFeedback(){if(cues.size&&!frame)frame=requestAnimationFrame(positionFeedback);}
function positionFeedback(){
 frame=0;const width=window.visualViewport?.width||innerWidth,height=window.visualViewport?.height||innerHeight,anchors=new Map(),positions=[];
 for(const [label,card]of cues){
  if(!card.isConnected){label.remove();cues.delete(label);continue;}
  if(!anchors.has(card))anchors.set(card,{rect:card.getBoundingClientRect(),count:0});
  const anchor=anchors.get(card),rect=anchor.rect,w=label.offsetWidth,h=label.offsetHeight;
  positions.push([label,Math.max(8,Math.min(width-w-8,rect.left+(rect.width-w)/2)),Math.max(8,Math.min(height-h-8,rect.top+Math.min(20,rect.height*.12)+anchor.count++*32))]);
 }
 for(const [label,left,top]of positions){label.style.left=left+'px';label.style.top=top+'px';}
 if(!cues.size){layer?.remove();layer=null;}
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
