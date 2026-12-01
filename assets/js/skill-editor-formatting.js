// Normalize browser/clipboard styling to semantic markup before sanitizing it.
// In particular, Google Docs and mobile browsers often use styled spans for B/U.
export function normalizeEditorFormatting(html,{paste=false,classes=new Set()}={}){
 const template=document.createElement('template');template.innerHTML=html;
 for(const node of [...template.content.querySelectorAll('*')]){
  const weight=node.style.fontWeight;
  const bold=weight==='bold'||Number(weight)>=600;
  const normal=weight==='normal'||weight==='400';
  const italic=node.style.fontStyle==='italic';
  const underline=/\bunderline\b/.test(node.style.textDecoration+' '+node.style.textDecorationLine);
  if(paste){
   const keep=[...node.classList].filter(name=>classes.has(name)||['skill-static','skill-dynamic'].includes(name));
   node.removeAttribute('class');if(keep.length)node.className=keep.join(' ');
   node.removeAttribute('style');
  }else{
   node.style.removeProperty('font-weight');node.style.removeProperty('font-style');
   node.style.removeProperty('text-decoration');node.style.removeProperty('text-decoration-line');
  }
  let target=node;
  if(normal&&/^(B|STRONG)$/.test(node.tagName)){
   target=document.createElement('span');
   for(const attribute of [...node.attributes])target.setAttribute(attribute.name,attribute.value);
   target.append(...node.childNodes);node.replaceWith(target);
  }
  for(const [enabled,tag]of [[bold,'b'],[italic,'i'],[underline,'u']]){
   if(!enabled||target.matches(tag)||target.closest(tag))continue;
   const wrapper=document.createElement(tag);wrapper.append(...target.childNodes);target.append(wrapper);
  }
 }
 return template.innerHTML;
}

// Rebuild one editing paragraph around the exact selection. This avoids browser
// removeFormat collapsing the selection before a second insert command runs.
export function clearEditorSelection(editor,range){
 if(range.collapsed||!editor.contains(range.commonAncestorContainer))return null;
 const before=range.cloneRange();before.selectNodeContents(editor);before.setEnd(range.startContainer,range.startOffset);
 const after=range.cloneRange();after.selectNodeContents(editor);after.setStart(range.endContainer,range.endOffset);
 const leading=before.cloneContents(),trailing=after.cloneContents();
 const replacement=document.createElement('span');replacement.dataset.editorPaste='true';
 const text=range.toString();
 // Keep explicit line breaks without carrying formatting or character fields.
 const content=range.cloneContents();
 for(const node of [...content.querySelectorAll('*')].reverse()){
  if(node.tagName==='BR')continue;
  if(/^(P|DIV|LI)$/.test(node.tagName)&&node.nextSibling)node.after(document.createElement('br'));
  node.replaceWith(...node.childNodes);
 }
 replacement.append(content);
 if(!replacement.childNodes.length&&text)replacement.textContent=text;
 editor.replaceChildren(leading,replacement,trailing);
 range.selectNodeContents(replacement);
 return replacement;
}
