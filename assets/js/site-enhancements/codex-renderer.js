import {el,link as coreLink,normalize,rich} from './core.js';
import {usedBy} from './effect-usage.js';
import {equipmentAnchor,equipmentSections,equipmentImage,equipmentPieces,rarityClass,elementClasses,effectDescriptionParagraphs,effectParagraphStyle,equipmentEffectDefinition} from './equipment-catalog.js';
// One renderer for the public codex and live editor drafts.
export function createCodexRenderer(effects,{linkBase=''}={}){
 const effectNames=new Map(Object.entries(effects).map(([id,e])=>[normalize(e.name),id]));
 const link=(text,href)=>coreLink(text,href.startsWith('#')?linkBase+href:href);
 function formatted(value,autoValues=true){
  const fragment=rich(value),walker=document.createTreeWalker(fragment,NodeFilter.SHOW_TEXT),texts=[];while(walker.nextNode())texts.push(walker.currentNode);
  for(const text of texts){const replacement=document.createDocumentFragment();for(const part of text.textContent.split(/(\{\{effect:[^}]+\}\}|\[[^\]\n]+\]|[+−-]?\d+(?:\.\d+)?%?)/g)){
   const token=part.match(/^\{\{effect:([^}]+)\}\}$/),bracket=part.match(/^\[([^\]]+)\]$/),id=token?.[1]||(bracket&&effectNames.get(normalize(bracket[1])));
   if(bracket&&text.parentElement?.closest('b,strong'))replacement.append(document.createTextNode(part));
   else if(id&&effects[id]){const effect=effects[id],a=el('a',{href:linkBase+'#'+id,class:'ml-effect-reference'}),label=el('b',{class:effect.class||id},part.startsWith('{{')?effect.name:part);a.append(label);replacement.append(a);}
   else if(bracket&&elementClasses[normalize(bracket[1])])replacement.append(el('b',{class:elementClasses[normalize(bracket[1])]},part));
   else if(autoValues&&/^[+−-]?\d+(?:\.\d+)?%?$/.test(part)&&!text.parentElement?.closest('b,strong'))replacement.append(el('b',{class:'codex-value'},part));
   else replacement.append(document.createTextNode(part));
  }text.replaceWith(replacement);}
  return fragment;
 }
 function imageFrame(path,cls='codex-art'){const frame=el('div',{class:cls});if(path){const image=el('img',{src:path,alt:'',loading:'lazy'});image.addEventListener('error',()=>image.remove(),{once:true});frame.append(image);}else frame.setAttribute('aria-hidden','true');return frame;}
 function effectCard(id,item,embedded=false){
 if(embedded){
  const row=el('div',{class:'codex-embedded-effect','data-effect':id}),copy=el('div',{class:'codex-effect-text'}),name=link('','#'+id);
  name.className='ml-effect-reference';name.append(el('b',{class:item.class||id},'['+item.name+']'));copy.append(name);
  effectDescriptionParagraphs(item).forEach(({text,style},index)=>{const paragraph=el('div',{class:'codex-skill-copy'});Object.assign(paragraph.style,effectParagraphStyle(style));if(index===0)paragraph.append(el('span',{class:String(item.type).toLowerCase()==='buff'?'buff':'debuff'},item.type||'Mechanic'),': ');paragraph.append(formatted(text,false));copy.append(paragraph);});
  row.append(imageFrame(item.icon,'codex-effect-art'),copy);return row;
 }
 const card=el(embedded?'section':'article',{class:embedded?'codex-embedded-effect':'ml-effect-card',...(embedded?{'data-effect':id}:{id})}),heading=el(embedded?'h4':'h2'),label=link(item.name,'#'+id);
 label.className=item.class||id;heading.append(imageFrame(item.icon,'codex-effect-art'),label);card.append(heading,el('p',{class:'ml-muted codex-effect-type'},item.type||'Mechanic'));
 for(const {text,style} of effectDescriptionParagraphs(item)){const p=el('p',{class:'codex-skill-copy'});Object.assign(p.style,effectParagraphStyle(style));p.append(formatted(text,!embedded));card.append(p);}
 if(!embedded)card.append(link('Open effect details','/webpages/apps/effect.html?effect='+encodeURIComponent(id)),usedBy(id));return card;
 }
 function gearCard(id,item,category){const anchor=equipmentAnchor(category,id),card=el('article',{class:'ml-effect-card codex-equipment',id:anchor}),header=el('div',{class:'codex-card-header'}),heading=el('h2');heading.append(link(item.name,'#'+anchor));const rarityLine=el('span',{class:'codex-category'}),rarities=(item.rarities||[item.rarity]).filter(Boolean);rarities.forEach((r,index)=>{if(index)rarityLine.append(' / ');rarityLine.append(el('span',{class:'codex-rarity '+rarityClass(r)},r));});rarityLine.append(' · '+(item.weapon_type||item.type));header.append(rarityLine,heading);
 const content=el('div',{class:'codex-equipment-body'}),tone=rarityClass(item.rarity);if(category!=='artifacts'&&tone){card.classList.add('codex-rarity-card');card.append(el('span',{class:'codex-rarity-wash rarity-'+tone,'aria-hidden':'true'}));}card.append(content);content.append(header);
 if(category!=='artifacts')content.append(imageFrame(equipmentImage(item)));
 else if(equipmentImage(item))content.append(imageFrame(equipmentImage(item)));
 if(item.restriction)content.append(el('p',{class:'codex-restriction'},item.restriction));
 if(item.seal_ring_name)content.append(el('p',{class:'codex-seal'},'Seal Ring — '+item.seal_ring_name));
 if(item.reference_stats?.length){const table=el('table',{class:'codex-stat-table'}),caption=el('caption',{},'Equipment stats');table.append(caption);const head=el('thead'),row=el('tr');for(const text of ['Stat','Level 1','Level 100'])row.append(el('th',{scope:'col'},text));head.append(row);table.append(head);const body=el('tbody');for(const stat of item.reference_stats){const tr=el('tr');tr.append(el('th',{scope:'row'},stat.name));for(const key of ['level_1','level_100'])tr.append(el('td',{},'+'+stat[key].toLocaleString()+stat.unit));body.append(tr);}table.append(body);content.append(table);}
 if(category==='artifacts'){const pieces=el('div',{class:'codex-pieces','aria-label':'Set pieces'});for(const piece of equipmentPieces(item)){const row=el('div',{class:'codex-piece'}),copy=el('div');copy.append(el('span',{class:'codex-piece-slot'},piece.slot),el('span',{class:'codex-piece-name'},piece.name||'Name not specified'));row.append(imageFrame(piece.image,'codex-piece-art'),copy);pieces.append(row);}content.append(pieces);}
 for(const section of equipmentSections(item)){const group=el('section',{class:'codex-item-section'});const title=el('h3',{class:'codex-skill-title'}),split=section.title.match(/^Weapon Skill:\s*(.+)$/);if(split){title.append(el('span',{class:'skill-type'},'Weapon Skill'),el('span',{class:'skill-name'},split[1]));}else title.textContent=section.title;group.append(title);if(!section.paragraphs.length||(section.title==='Weapon Skill'&&section.paragraphs.every(p=>/^(Cooldown|Energy Gauge):/.test(p))))group.append(el('p',{class:'ml-muted'},'Details have not been specified yet.'));for(const [index,text] of section.paragraphs.entries()){const definition=equipmentEffectDefinition(text,effects);if(definition){const effect=effectCard(definition.id,definition.effect,true);Object.assign(effect.style,effectParagraphStyle(section.paragraphs_styles?.[index]));group.append(effect);continue;}const p=el('p',{class:'codex-skill-copy'+(/^(?:Cooldown|Energy Gauge|Mana Cost|>)/.test(text)?' skill-meta':'')});Object.assign(p.style,effectParagraphStyle(section.paragraphs_styles?.[index]));p.append(formatted(text,false));group.append(p);}content.append(group);}
 for(const text of item.reference_notes||[])content.append(el('p',{class:'codex-source-detail'},text));return card;}

 return {effectCard,gearCard};
}
