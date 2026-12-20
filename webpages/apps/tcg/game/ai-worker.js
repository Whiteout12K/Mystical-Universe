import {chooseAIAction} from './ai.js';
import {restoreGame} from './engine.js';

self.addEventListener('message', ({data})=>{
 try{
  const game=restoreGame(data.game);
  self.postMessage({action:chooseAIAction(game,data.options)});
 }catch(error){
  self.postMessage({error:error.message});
 }
});
