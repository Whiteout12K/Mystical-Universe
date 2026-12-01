// Dim text runs rather than their ancestor so partywide text can stay bright.
export function prepareUndimText(root=document){
 for(const content of root.querySelectorAll('.dupe-level.dimmed .dupe-text')){
  const walker=document.createTreeWalker(content,NodeFilter.SHOW_TEXT),texts=[];
  while(walker.nextNode())texts.push(walker.currentNode);
  for(const text of texts){
   if(!text.textContent.trim()||text.parentElement.closest('.undim,.skill-dimmed-run,script,style'))continue;
   const span=document.createElement('span');span.className='skill-dimmed-run';
   text.replaceWith(span);span.append(text);
  }
  for(const image of content.querySelectorAll('img'))image.classList.toggle('skill-dimmed-art',!image.closest('.undim'));
 }
}
