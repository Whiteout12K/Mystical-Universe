import {readFileSync,writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {reactionAbility,reactionElements,cardParagraphs} from '../webpages/apps/tcg/shared/element-reactions.js';
// Idempotent, scoped catalog migration; preserve all unrelated card edits.
export function migrateReactions(db){
 const updated=[];
 for(const c of Object.values(db.cards)){
  const added=[];
  function convert(node,top=false){
   if(!node||typeof node!=='object')return;
   const kinds=[];
   if(reactionElements[node.subElement]){kinds.push(node.subElement);delete node.subElement;}
   for(const attack of node.attacks||[])if(reactionElements[attack.subElement]){kinds.push(attack.subElement);delete attack.subElement;}
   for(const kind of new Set(kinds)){
    const a=reactionAbility(kind);node.abilities??=[];
    if(!node.abilities.some(x=>x.elementReaction?.kind===kind)){let id=a.id;while(node.abilities.some(x=>x.id===id))id+='-new';a.id=id;node.abilities.push(a);if(top)added.push(a.id);}
   }
   for(const [key,value]of Object.entries(node))if(key!=='attacks'){if(Array.isArray(value))value.forEach(v=>convert(v));else if(value&&typeof value==='object')convert(value);}
  }
  convert(c.game,true);
  const rows=cardParagraphs(c),removed=rows.length!==(c.additional||[]).length;c.additional=rows;
  if(added.length||removed){for(const row of c.additional)if(row.cardFields)row.cardFields=row.cardFields.filter(key=>key!=='subElement');updated.push(c.game.id);}
 }
 return updated;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){const file=process.argv[2];if(!file)throw Error('Pass a catalog JSON path.');const db=JSON.parse(readFileSync(file));console.log(migrateReactions(db));writeFileSync(file,JSON.stringify(db,null,2)+'\n');}
