// Keep transport errors and publication state separate from editable document state.
export async function submitSkillSave({path,source,baseSaved,baseHash,fetcher=fetch,timeoutMs=30000}){
 if(!baseHash){
  const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(baseSaved));
  baseHash=Array.from(new Uint8Array(hash),byte=>byte.toString(16).padStart(2,'0')).join('');
 }
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),timeoutMs);
 try{
  const response=await fetcher('/api/skill-edits',{method:'POST',credentials:'same-origin',cache:'no-store',signal:controller.signal,headers:{'Content-Type':'application/json'},body:JSON.stringify({path,source,baseHash})});
  const result=await response.json().catch(()=>null);
  if(!result)throw Error('The save service returned an invalid response. Your draft is still available; try again.');
  if(!response.ok)throw Error(result.error||'Could not submit skill changes.');
  if(result.published!==true||typeof result.message!=='string'||typeof result.id!=='string')throw Error('The save service did not confirm this revision. Your draft is still available. Reload the latest source before retrying if needed.');
  return result;
 }catch(error){
  if(controller.signal.aborted)throw Error('The save request timed out. Your draft is still available. Reload the latest source before retrying if needed.');
  throw error;
 }finally{clearTimeout(timer);}
}
export function completeSkillSave(entry,snapshot,result){
 const newer=JSON.stringify(entry.data)!==snapshot;
 const saved=result.source?JSON.stringify(JSON.parse(result.source)):snapshot;
 entry.saved=saved;
 entry.baseSaved=saved;
 if(!newer&&saved!==snapshot)entry.data=JSON.parse(saved);
 if(result.published&&result.baseHash)entry.baseHash=result.baseHash;
 return newer;
}
