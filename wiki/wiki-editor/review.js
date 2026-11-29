(()=>{
 const status=document.getElementById('review-status'),list=document.getElementById('review-list');
 const node=(tag,text)=>{const element=document.createElement(tag);if(text!==undefined)element.textContent=text;return element;};
 async function load(){
  try{const response=await fetch('/api/wiki-edits',{cache:'no-store'}),data=await response.json();if(!response.ok)throw Error(data.error);list.replaceChildren();status.textContent='Signed in as '+data.reviewer+'. Review existing articles below.';
   for(const edit of data.edits){const box=node('details'),heading=node('summary',edit.path+' · '+edit.author+' · '+edit.status);box.append(heading,node('p',new Date(edit.created_at).toLocaleString()));
    const link=node('a','View Article');link.href=edit.path;box.append(link);
    const comparison=node('div');comparison.className='review-comparison';
    const current=node('section'),proposed=node('section');current.append(node('h2','Current Source'));proposed.append(node('h2','Proposed Source'),node('pre',edit.source));comparison.append(current,proposed);box.append(comparison);
    let loaded=false;box.addEventListener('toggle',async()=>{if(!box.open||loaded)return;loaded=true;try{const response=await fetch(edit.path,{cache:'no-store'});if(!response.ok)throw Error();const html=await response.text();current.append(node('pre',html.match(/<script\b[^>]*type=["']text\/x-wiki["'][^>]*>([\s\S]*?)<\/script>/i)?.[1]||'No content found.'));}catch{current.append(node('p','Current source could not load.'));}});
    if(edit.status==='pending')for(const [action,label] of [['approve','Approve & Publish'],['reject','Reject']]){const button=node('button',label);button.type='button';button.onclick=async()=>{button.disabled=true;try{const response=await fetch('/api/wiki-edits',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,id:edit.id})}),data=await response.json();if(!response.ok)throw Error(data.error);await load();status.textContent=data.message;}catch(error){status.textContent=error.message;}finally{button.disabled=false;}};box.append(button);}
    list.append(box);
   }if(!data.edits.length)status.textContent='No revisions submitted yet.';
  }catch(error){status.textContent=error.message||'Sign in as Avery or Admin to review edits.';}
 }
 document.getElementById('refresh-reviews').onclick=load;load();
})();
