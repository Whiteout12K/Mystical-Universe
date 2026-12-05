const DB='mystical-tcg-editor',KEY='mystical-universe-folder';
export const CARD_FILE_PATH='webpages/apps/tcg/tcg-cards.json';
function folder(value){return new Promise((resolve,reject)=>{const r=indexedDB.open(DB,1);r.onupgradeneeded=()=>r.result.createObjectStore('settings');r.onerror=()=>reject(r.error);r.onsuccess=()=>{const db=r.result,t=db.transaction('settings',value?'readwrite':'readonly'),s=t.objectStore('settings'),op=value?s.put(value,KEY):s.get(KEY);t.oncomplete=()=>{db.close();resolve(op.result||null);};t.onerror=()=>{db.close();reject(t.error);};};});}
export class CardStorage{
 constructor(){this.directory=null;}
 async restore(){try{this.directory=await folder();}catch{}return this.directory;}
 async cardFile(directory=this.directory){
  if(!directory)throw Error('Connect the Mystical-Universe folder first.');
  let current=directory;
  try{for(const segment of ['webpages','apps','tcg'])current=await current.getDirectoryHandle(segment);return await current.getFileHandle('tcg-cards.json');}
  catch(error){if(error.name==='NotFoundError'||error.name==='TypeMismatchError')throw Error('Choose the main Mystical-Universe folder containing '+CARD_FILE_PATH+'.');throw error;}
 }
 async connect(){if(!window.showDirectoryPicker)throw Error('Direct saving needs Chrome or Edge. Use Download JSON in this browser.');const d=await window.showDirectoryPicker({mode:'readwrite',id:'mystical-universe'});await this.cardFile(d);await folder(d);this.directory=d;return d;}
 async read(){const h=await this.cardFile();return JSON.parse(await (await h.getFile()).text());}
 async save(text,expected){
  if(!this.directory)await this.connect();const options={mode:'readwrite'};
  if(await this.directory.queryPermission(options)!=='granted'&&await this.directory.requestPermission(options)!=='granted')throw Error('Allow the Mystical-Universe folder to save changes.');
  const handle=await this.cardFile(),disk=JSON.parse(await (await handle.getFile()).text());if(expected&&JSON.stringify(disk)!==JSON.stringify(expected))throw Error('The card file changed outside this editor. Import the current file before saving to preserve those changes.');
  const writer=await handle.createWritable();try{await writer.write(text);await writer.close();}catch(e){await writer.abort().catch(()=>{});throw e;}
 }
}
export function download(text){const url=URL.createObjectURL(new Blob([text],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download='tcg-cards.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
