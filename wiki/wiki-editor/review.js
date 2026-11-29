import {wikiChanges} from './review-diff.mjs';
(()=>{
 const skillMode=new URLSearchParams(location.search).get('type')==='skills',api=skillMode?'/api/skill-edits':'/api/wiki-edits';
 if(skillMode){document.title='Skill Edit Reviews';document.querySelector('h1').textContent='Skill Edit Reviews';}
 const status=document.getElementById('review-status'),list=document.getElementById('review-list');
 const node=(tag,text)=>{const element=document.createElement(tag);if(text!==undefined)element.textContent=text;return element;};
 async function load(){
  try{const response=await fetch(api,{cache:'no-store'}),data=await response.json();if(!response.ok)throw Error(data.error);list.replaceChildren();status.textContent='Signed in as '+data.reviewer+(skillMode?'. Review character skill changes below.':'. Review existing articles below.');
   for(const edit of data.edits){const box=node('details'),heading=node('summary',edit.path+' · '+edit.author+' · '+edit.status);box.append(heading,node('p',new Date(edit.created_at).toLocaleString()));
    const link=node('a',skillMode?'View Character JSON':'View Article');link.href=edit.path;box.append(link);
    const comparison=node('section');comparison.className='review-changes';comparison.setAttribute('aria-label','Changes');comparison.append(node('p','Open to load changes…'));box.append(comparison);
    let loaded=false;box.addEventListener('toggle',async()=>{
     if(!box.open||loaded)return;loaded=true;
     try{
      let before=edit.base_source;
      if(before==null){
       const response=await fetch(edit.path,{cache:'no-store'});if(!response.ok)throw Error('Current source could not load.');
       const html=await response.text();before=html.match(/<script\b[^>]*type=["']text\/x-wiki["'][^>]*>([\s\S]*?)<\/script>/i)?.[1];
       if(before==null)throw Error('No wiki content found.');
      }
      const changes=wikiChanges(before,edit.source);comparison.replaceChildren(node('h2',changes.length+' Change'+(changes.length===1?'':'s')));
      if(edit.base_source==null)comparison.append(node('p','Older revision: compared with the currently published article, since its original source was not stored.'));
      if(!changes.length)comparison.append(node('p','No text changes.'));
      const items=node('ol');items.className='review-change-list';
      for(const change of changes){
       const item=node('li');item.append(node('h3',(change.removed.length&&change.added.length?'Changed':change.removed.length?'Removed':'Added')+' · Original Line '+change.line));
       for(const [key,label] of [['removed','Removed'],['added','Added']])if(change[key].length){
        const block=node('div');block.className='review-'+key;block.append(node('strong',label),node('pre',change[key].join('\n')));item.append(block);
       }
       items.append(item);
      }
      comparison.append(items);
      const source=node('details');source.append(node('summary','Full Proposed Source'),node('pre',edit.source));comparison.append(source);
     }catch(error){loaded=false;comparison.replaceChildren(node('p',error.message+' Close and reopen to retry.'));}
    });
    if(edit.status==='pending')for(const [action,label] of [['approve','Approve & Publish'],['reject','Reject']]){const button=node('button',label);button.type='button';button.onclick=async()=>{button.disabled=true;try{const response=await fetch(api,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,id:edit.id})}),data=await response.json();if(!response.ok)throw Error(data.error);await load();status.textContent=data.message;}catch(error){status.textContent=error.message;}finally{button.disabled=false;}};box.append(button);}
    list.append(box);
   }if(!data.edits.length)status.textContent='No revisions submitted yet.';
  }catch(error){status.textContent=error.message||(skillMode?'Sign in as Avery to review skill edits.':'Sign in as Avery or Admin to review edits.');}
 }
 document.getElementById('refresh-reviews').onclick=load;load();
})();
