// A first tap only arms End Turn. Any reset or timeout cancels that intent.
export function confirmTurn(button,commit,{timeout=5000,confirmation='Confirm End Turn'}={}){
 const label=button.textContent;let armed=false,timer=null;
 function reset(){clearTimeout(timer);timer=null;armed=false;button.textContent=label;button.classList.remove('tcg-turn-armed');button.setAttribute('aria-label',label);}
 button.onclick=()=>{
  if(armed){reset();commit();return;}
  armed=true;button.textContent=confirmation;button.setAttribute('aria-label',confirmation);button.classList.add('tcg-turn-armed');timer=setTimeout(reset,timeout);
 };
 return reset;
}
