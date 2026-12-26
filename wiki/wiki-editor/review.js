import {wikiChanges} from './review-diff.mjs';
const $=id=>document.getElementById(id),api='/api/wiki-edits',node=(tag,text)=>{const el=document.createElement(tag);if(text!==undefined)el.textContent=text;return el;};
const button=(text,click)=>{const b=node('button',text);b.type='button';b.onclick=click;return b;};
let edits=[],selected=new Set(),offset=0,hasMore=false,busy=false,loadVersion=0,searchTimer;
async function request(params={},body){
 const response=await fetch(api+(body?'':'?'+new URLSearchParams(params)),{cache:'no-store',...(body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})}),data=await response.json();
 if(!response.ok)throw Error(data.error||'Review service unavailable.');return data;
}
const eligible=action=>edits.filter(e=>selected.has(e.id)&&e.status===(action==='remove'?'published':'pending')).map(e=>e.id);
function controls(){
 const selectable=edits.filter(e=>['pending','published'].includes(e.status)),count=selectable.filter(e=>selected.has(e.id)).length;
 $('review-select-all').checked=!!selectable.length&&count===selectable.length;$('review-select-all').indeterminate=count>0&&count<selectable.length;$('review-select-all').disabled=busy||!selectable.length;
 $('review-selection').textContent=count+' selected';$('review-approve').disabled=busy||!eligible('approve').length;$('review-discard').disabled=busy||!eligible('reject').length;$('review-remove').disabled=busy||!eligible('remove').length;
 $('review-prev').disabled=busy||offset===0;$('review-next').disabled=busy||!hasMore;$('refresh-reviews').disabled=busy;$('review-search').disabled=busy;$('review-filter').disabled=busy;$('review-page').textContent='Page '+(Math.floor(offset/50)+1);
 $('review-list').querySelectorAll('button,input').forEach(el=>el.disabled=busy||el.dataset.unavailable==='true');
}
async function process(action,ids,extra={}){
 if(busy||!ids.length)return;const label={approve:'publish',reject:'discard',remove:'remove history for',merge:'publish merged'}[action];
 if(!confirm('Confirm '+label+' '+ids.length+' suggestion(s)?'+(action==='remove'?' This does not undo published article changes.':'')))return;
 busy=true;++loadVersion;clearTimeout(searchTimer);controls();const results=[];$('review-results').textContent='Processing…';
 try{
  for(let i=0;i<ids.length;i+=5){const chunk=ids.slice(i,i+5);try{const data=await request({}, {action,ids:chunk,...extra});results.push(...data.results);}catch(error){results.push(...chunk.map(id=>({id,ok:false,message:error.message})));break;}}
  const successes=results.filter(r=>r.ok).length,lines=results.filter(r=>!r.ok).map(r=>(edits.find(e=>e.id===r.id)?.path||r.id)+': '+r.message);
  $('review-results').replaceChildren(node('p',successes+' of '+ids.length+' processed.'));for(const line of lines)$('review-results').append(node('p',line));
 }finally{busy=false;await load();}
}
function drawDiff(host,before,source){
 const changes=wikiChanges(before,source);host.replaceChildren(node('h2',changes.length+' Change'+(changes.length===1?'':'s')));
 const items=node('ol');items.className='review-change-list';
 for(const change of changes){const item=node('li');item.append(node('h3',(change.removed.length&&change.added.length?'Changed':change.removed.length?'Removed':'Added')+' · Original line '+change.line));for(const [key,label] of [['removed','Removed'],['added','Added']])if(change[key].length){const block=node('div');block.className='review-'+key;block.append(node('strong',label),node('pre',change[key].join('\n')));item.append(block);}items.append(item);}host.append(items);
}
function render(){
 const list=$('review-list');list.replaceChildren();
 for(const edit of edits){
  const box=node('details'),summary=node('summary'),check=node('input');check.type='checkbox';check.setAttribute('aria-label','Select '+edit.path+' by '+edit.author);check.checked=selected.has(edit.id);if(edit.status==='publishing')check.dataset.unavailable='true';
  check.onclick=event=>event.stopPropagation();check.onchange=()=>{check.checked?selected.add(edit.id):selected.delete(edit.id);controls();};
  summary.append(check,node('span',edit.path+' · '+edit.author+' · '+edit.status));box.append(summary,node('p',new Date(edit.created_at).toLocaleString()));
  const link=node('a','View Article');link.href=edit.path;box.append(link);
  const comparison=node('section');comparison.className='review-changes';comparison.append(node('p','Open to load changes…'));box.append(comparison);
  let loaded=false;box.addEventListener('toggle',async()=>{
   if(!box.open||loaded)return;loaded=true;
   try{const {edit:full}=await request({id:edit.id});let before=full.base_source;if(before==null)before=(await request({path:edit.path})).source;drawDiff(comparison,before,full.source);
    const source=node('details');source.append(node('summary','Full proposed source'),node('pre',full.source));comparison.append(source);
    if(edit.status==='pending')comparison.append(button('Merge with latest article',async()=>{try{
     const latest=await request({path:edit.path}),panel=node('section'),proposed=node('pre',full.source),input=node('textarea');input.value=latest.source;input.rows=15;input.setAttribute('aria-label','Merged article source');panel.append(node('h3','Merge proposal into current source'),node('p','Copy the changes you want from the proposal below into the editable current source. Publishing replaces only the wiki text block.'),proposed,input,button('Publish merged source',()=>process('merge',[edit.id],{source:input.value,baseHash:latest.baseHash})));comparison.append(panel);input.focus();
    }catch(error){$('review-results').textContent=error.message;}}));
   }catch(error){loaded=false;comparison.replaceChildren(node('p',error.message+' Close and reopen to retry.'));}
  });
  if(edit.status==='pending')box.append(button('Publish',()=>process('approve',[edit.id])),button('Discard',()=>process('reject',[edit.id])));
  if(edit.status==='published')box.append(button('Remove history',()=>process('remove',[edit.id])));
  list.append(box);
 }
 controls();
}
async function load(){
 const version=++loadVersion;try{const data=await request({status:$('review-filter').value,q:$('review-search').value,offset});if(version!==loadVersion)return;if(!data.edits.length&&offset>0){offset=Math.max(0,offset-50);return load();}edits=data.edits;hasMore=data.hasMore;selected.clear();$('review-toolbar').hidden=false;$('review-pagination').hidden=false;$('review-status').textContent='Signed in as '+data.reviewer+' · '+(edits.length?edits.length+' suggestions shown':'No suggestions match.');render();}
 catch(error){if(version===loadVersion){$('review-status').textContent=error.message;$('review-toolbar').hidden=true;$('review-pagination').hidden=true;$('review-list').replaceChildren();}}
}
$('review-select-all').onchange=()=>{selected=new Set($('review-select-all').checked?edits.filter(e=>['pending','published'].includes(e.status)).map(e=>e.id):[]);for(const [i,check] of [...$('review-list').querySelectorAll('summary input')].entries())check.checked=selected.has(edits[i].id);controls();};
$('review-approve').onclick=()=>process('approve',eligible('approve'));$('review-discard').onclick=()=>process('reject',eligible('reject'));$('review-remove').onclick=()=>process('remove',eligible('remove'));
$('review-filter').onchange=()=>{offset=0;load();};$('review-search').oninput=()=>{clearTimeout(searchTimer);searchTimer=setTimeout(()=>{offset=0;load();},250);};
$('review-prev').onclick=()=>{offset=Math.max(0,offset-50);load();};$('review-next').onclick=()=>{if(hasMore){offset+=50;load();}};$('refresh-reviews').onclick=load;load();
