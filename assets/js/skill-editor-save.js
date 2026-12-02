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
  if(typeof result.message!=='string'||typeof result.id!=='string')throw Error('The save service did not confirm this revision. Your draft is still available. Check the review queue before retrying.');
  if(typeof result.published!=='boolean')result.published=Boolean(result.commit);
  return result;
 }catch(error){
  if(controller.signal.aborted)throw Error('The save request timed out. Your draft is still available. Check the review queue before retrying.');
  throw error;
 }finally{clearTimeout(timer);}
}
export function completeSkillSave(entry,snapshot,result){
 entry.saved=snapshot;
 entry.pendingReview=result.published===false;
 if(result.published&&result.baseHash)entry.baseHash=result.baseHash;
}
