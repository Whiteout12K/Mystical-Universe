import {definition,stats} from './engine.js';
import {catalog} from '../shared/cards.js';
import {canAttachSkill} from '../shared/mana-identity.js';
// Only the deciding player's hand and public board inform card-choice ranking.
export function cardUtility(id,player){
 const d=catalog[id];if(!d)return 0;
 const copies=player.hand.filter(value=>value===id).length,cost=Object.values(d.cost||{}).reduce((n,v)=>n+v,0);
 let value=3-cost*.15-Math.max(0,copies-1)*1.2;
 if(d.type==='skill')value+=player.characters.some(c=>!c.skills.length&&canAttachSkill(d,catalog[c.id]||{}))?8:1;
 if(d.type==='character')value+=4+(d.atk||0)*.7+(d.def||0)*.3;
 if(d.type==='equipment')value+=player.characters.some(c=>!c.equipment.some(item=>catalog[item.id]?.subtype===d.subtype))?5:0;
 if(d.type==='location')value+=4+Object.entries(d.production||{}).reduce((n,[color,amount])=>n+amount*(player.hand.some(id=>catalog[id]?.cost?.[color])?2:1),0);
 return value;
}
// Relative public investment; cost pickers spend expendable bodies before engines.
export function publicUnitValue(player,card){
 const d=definition(card),s=stats(player,card),critical=card.leader||d.type==='district';
 const actions=(d.attacks||[]).length+(card.skills||[]).length,ready=!card.rested&&!card.attacked;
 return (critical?1000+(card.hp<7?200:0):card.minion?2:8)+Math.max(0,card.hp)*.3+(s.atk||0)*.7+(s.def||0)*.5+(s.int||0)*.3+(card.equipment||[]).length*4+(card.skills||[]).length*3+Object.values(d.production||{}).reduce((n,v)=>n+v,0)*4+(d.dp||0)*(player.locations.length>=3?5:2)+(ready?actions*2:0);
}
export function choiceVariants(descriptors,player,{limit=12}={}){
 let variants=[{}];const exclusive=new Set(descriptors.filter(c=>c.exclusive).map(c=>c.key));
 for(const choice of descriptors){
  const discarding=choice.key.startsWith('discard:')||choice.label==='Discard From Hand',paying=choice.key.startsWith('cost:');
  const publicCards=[player.district,...player.characters,...player.locations,...player.spells||[]].filter(Boolean).flatMap(c=>[c,...c.skills||[],...c.equipment||[]]);
  const options=[...choice.options].sort(([a],[b])=>{const value=id=>paying?publicUnitValue(player,publicCards.find(c=>c.uid===id)):cardUtility(discarding?player.hand[Number(id)]:choice.key==='attach'?(id.startsWith('hand:')?player.hand[Number(id.slice(5))]:player.armory.find(c=>c.uid===id.slice(7))?.id):id,player);return discarding||paying?value(a)-value(b):value(b)-value(a);});
  variants=variants.flatMap(values=>options.slice(0,6).filter(([value])=>!(discarding||choice.exclusive)||!Object.entries(values).some(([key,used])=>(key.startsWith('discard:')||exclusive.has(key))&&used===value)).map(([value])=>({...values,[choice.key]:value}))).slice(0,limit);
 }
 return variants;
}
