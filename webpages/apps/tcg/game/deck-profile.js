import {loadPlayerSession} from '../../../../assets/js/player-data.js';
import {tcgDecksError} from '../../../../data/tcg-decks.mjs';
const legacyKey='mystical-tcg-decks-v1';
export class ProfileDeckStorage{
 constructor({storage=null,loadSession=loadPlayerSession,playerStore=()=>globalThis.PlayerStore,request=globalThis.fetch}={}){
  try{this.storage=storage??globalThis.localStorage;}catch{this.storage=null;}this.loadSession=loadSession;this.playerStore=playerStore;this.request=request;this.account=null;this.loaded=false;this.message='';this.listeners=new Set();this.queue=Promise.resolve();
 }
 async initialize(){
  if(!this.ready)this.ready=(async()=>{try{this.account=await this.loadSession();}catch{this.account=this.playerStore()?.localAccount?.()||null;}this.loaded=true;this.changed();return this;})();
  return this.ready;
 }
 changed(){for(const listener of this.listeners)listener();}
 subscribe(listener){this.listeners.add(listener);return()=>this.listeners.delete(listener);}
 current(){
  if(!this.loaded)throw Error('Your profile is still loading. Try again shortly.');
  const active=this.playerStore()?.localAccount?.();if(this.account?active?.id!==this.account.id||active?.mode!==this.account.mode:!!active)throw Error('Your profile changed. Reopen the card game before saving.');
 }
 getItem(){
  if(!this.loaded)return '[]';this.current();
  return this.account?JSON.stringify(this.playerStore().record(this.account)?.data?.tcg_decks||[]):this.storage?.getItem(legacyKey)||'[]';
 }
 setItem(key,text){
  this.current();const decks=JSON.parse(text),invalid=tcgDecksError(decks);if(invalid)throw Error(invalid);
  if(!this.account){if(!this.storage)throw Error('Browser storage is unavailable.');this.storage.setItem(legacyKey,text);this.message='Saved in this browser.';this.changed();return;}
  const store=this.playerStore(),before=store.record(this.account);store.stage(this.account,{...before?.data,tcg_decks:decks});
  this.message='Saved to your offline profile.';this.changed();
  if(this.account.connected){this.message='Saved locally · syncing…';this.queue=this.queue.catch(()=>{}).then(()=>this.upload());this.changed();}
 }
 async upload(){
  try{
   this.current();const store=this.playerStore(),sent=store.record(this.account);
   const response=await this.request('/api/save',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({userId:this.account.userId,revision:sent.revision,data:sent.data}),signal:AbortSignal.timeout(5000)});
   const result=await response.json();if(!response.ok||!result.success)throw Error(result.error||'Sync unavailable.');
   store.markUploaded(this.account,sent,result.revision,this.account.userId);this.message='Saved to your profile.';
  }catch{this.message='Saved offline · sync from Account when connected.';}
  this.changed();
 }
 async flush(){await this.queue;return this.message;}
 get label(){return !this.loaded?'Loading profile…':this.account?this.account.username+(this.account.connected?' · Profile':' · Offline profile'):'Guest · This browser';}
}
export const deckProfile=new ProfileDeckStorage();
