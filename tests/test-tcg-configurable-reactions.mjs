import test from 'node:test';import assert from 'node:assert/strict';
import {catalog,cardDatabase} from '../webpages/apps/tcg/shared/cards.js';
import {createGame,attack,defend,activateAbility,stats,canBlock,damagePreview,restoreGame} from '../webpages/apps/tcg/game/engine.js';
import {reactionAbility,reactionMatches,reactionError} from '../webpages/apps/tcg/shared/element-reactions.js';
import {prepareDatabase,validateDatabase,compactDatabase} from '../webpages/apps/tcg/editor/model.js';
import {migrateReactions} from '../scripts/migrate-tcg-reactions.mjs';
function fixture(rules,fn,element='light'){
 const original=catalog.avery;catalog.avery={...original,abilities:structuredClone(rules),attacks:[{id:'qa-hit',affinity:element,bonus:8}]};
 try{const g=createGame([{leader:'avery',district:'regnum'},{leader:'kaden',district:'agency'}],()=>.4),a=g.players[0].characters[0],b=g.players[1].characters[0];b.hp=100;g.players[0].mana={colorless:30,light:30,water:30,wind:30};fn(g,a,b);}finally{catalog.avery=original;}
}
const hit=(g,a,b)=>{attack(g,a.uid,'card:qa-hit');defend(g,b.uid);};
test('Light + Burn triggers True Light on the inflictor, never an unconfigured character',()=>{
 for(const enabled of [false,true])fixture(enabled?[reactionAbility('true-light')]:[],(g,a,b)=>{b.statuses=[{id:'burn',amount:1,turns:2}];hit(g,a,b);assert.equal(a.statuses.some(s=>s.id==='true-light'),enabled);assert(!b.statuses.some(s=>s.id==='true-light'));});
});
test('Wind on [Charged] triggers Lightning on the exact damaged opponent and spends a stack',()=>{
 fixture([reactionAbility('lightning')],(g,a,b)=>{b.statuses=[{id:'charged',amount:3}];const before=stats(g.players[1],b);hit(g,a,b);assert(b.statuses.some(s=>s.id==='lightning'));assert.equal(stats(g.players[1],b).def,before.def-1);assert(!a.statuses.some(s=>s.id==='lightning'));},'wind');
});
test('any/all status lists, damage element and recipient can be customized',()=>{
 for(const match of ['any','all'])for(const complete of [false,true]){const a=reactionAbility('glass');a.elementReaction={kind:'glass',element:'fire',statuses:['burn','marked'],match};a.target='enemy';a.effects=[{type:'buff',stats:{def:-2},duration:{turns:2}},{type:'shield',amount:3,target:'self',duration:{turns:2}}];fixture([a],(g,c,b)=>{b.statuses=[{id:'burn',amount:1,turns:2},...(complete?[{id:'marked',amount:1,turns:2}]:[])];hit(g,c,b);const triggered=complete||match==='any';assert.equal(b.modifiers.some(m=>m.stats?.def===-2),triggered);assert.equal(c.modifiers.some(m=>m.kind==='shield'&&m.amount===3),triggered);},'fire');}
});
test('zero damage and a nonmatching element or status never trigger reactions',()=>{
 for(const cause of ['shield','element','status'])fixture([reactionAbility('true-light')],(g,a,b)=>{b.statuses=[{id:cause==='status'?'marked':'burn',amount:1,turns:2}];if(cause==='shield')b.modifiers=[{kind:'shield',amount:999}];hit(g,a,b);assert(!a.statuses.some(s=>s.id==='true-light'));},cause==='element'?'water':'light');
});
test('conditions use the pre-hit snapshot even when Water consumes Charged',()=>{
 fixture([reactionAbility('ice')],(g,a,b)=>{b.statuses=[{id:'charged',amount:5,turns:2}];hit(g,a,b);assert(!b.statuses.some(s=>s.id==='charged'));assert(b.statuses.some(s=>s.id==='ice'));assert.equal(canBlock(b),false);},'water');
});
test('direct elemental abilities trigger configured reactions but reaction damage does not recurse',()=>{
 const reaction=reactionAbility('true-light');reaction.target='enemy';reaction.effects=[{type:'damage',affinity:'light',amount:1}];
 fixture([reaction,{id:'qa-magic',trigger:'activated',limit:'none',target:'enemy',effects:[{type:'damage',affinity:'light',amount:3}]}],(g,a,b)=>{b.statuses=[{id:'burn',amount:1,turns:2}];const hp=b.hp;activateAbility(g,a.uid,'qa-magic',{targetUid:b.uid});assert.equal(hp-b.hp,4);assert(!g.log.some(e=>e.message.includes('128-event')));});
});
test('multiple printed reaction rules can resolve for a single matching hit',()=>{
 const one=reactionAbility('true-light'),two=reactionAbility('glass');two.elementReaction={...one.elementReaction,kind:'glass'};
 fixture([one,two],(g,a,b)=>{b.statuses=[{id:'burn',amount:1,turns:2}];hit(g,a,b);assert(a.statuses.some(s=>s.id==='true-light'));assert(a.statuses.some(s=>s.id==='glass'));});
});
test('reactions survive catalog serialization and saved matches',()=>{
 const db=prepareDatabase(cardDatabase);validateDatabase(db);const saved=JSON.parse(compactDatabase(db));assert(saved.cards['106'].game.abilities.some(a=>a.elementReaction));assert.deepEqual(migrateReactions(saved),[]);
 fixture([reactionAbility('true-light')],(g,a,b)=>{b.statuses=[{id:'burn',amount:1,turns:2}];attack(g,a.uid,'card:qa-hit');const restored=restoreGame(JSON.parse(JSON.stringify(g)));defend(restored,b.uid);assert(restored.players[0].characters[0].statuses.some(s=>s.id==='true-light'));});
});
test('unsupported outcomes and empty status conditions are rejected',()=>{
 const a=reactionAbility('true-light');assert.equal(reactionError(a),'');a.elementReaction.statuses=[];assert(reactionError(a));a.elementReaction.statuses=['burn'];a.effects=[{type:'search'}];assert(reactionError(a));
});

test('custom reaction descriptions change explanation only, preserving every outcome',async()=>{
 const {reactionDescriptions}=await import('../webpages/apps/tcg/shared/reaction-descriptions.js'),a=reactionAbility('glass');a.elementReaction.description='A ward of mirror glass surrounds the inflictor.';a.effects.push({type:'heal',amount:2});
 const text=reactionDescriptions('[Glass]',[{name:'Example',abilities:[a]}]).join('\n');assert.match(text,/mirror glass/);assert.doesNotMatch(text,/Trigger & effects|After you deal/);assert.equal(text,a.elementReaction.description);assert.doesNotMatch(text,/Charged|Electrocute/);
 fixture([a],(g,c,b)=>{c.hp=5;b.statuses=[{id:'water-aura',amount:1,turns:1}];hit(g,c,b);assert.equal(c.hp,7);assert(c.statuses.some(s=>s.id==='glass'));},'wind');
});

test('paid reaction outcomes and their listeners run only after choosing to pay',async()=>{
 const {activateReaction}=await import('../webpages/apps/tcg/game/engine.js'),a=reactionAbility('true-light');a.cost={light:1};
 fixture([a,{id:'qa-response',trigger:'on-element-reaction',target:'self',limit:'none',effects:[{type:'shield',amount:2,duration:{turns:2}}]}],(g,c,b)=>{b.statuses=[{id:'burn',amount:1,turns:2}];hit(g,c,b);assert(!c.statuses.some(s=>s.id==='true-light'));const ticket=g.pendingReactions.find(r=>r.abilityId===a.id);assert(ticket);activateReaction(g,ticket.id);assert(c.statuses.some(s=>s.id==='true-light'));assert(c.modifiers.some(m=>m.kind==='shield'&&m.amount===2));});
});
test('a reaction never retargets a different opponent after the original recipient is defeated',()=>{
 const a=reactionAbility('lightning');fixture([a],(g,c,b)=>{const district=g.players[1].district;b.leader=false;b.hp=1;b.statuses=[{id:'charged',amount:2}];hit(g,c,b);assert(!district.statuses.some(s=>s.id==='lightning'));},'wind');
});

test('named reactions need no paragraph and stay off printed card faces',async()=>{
 const {normalizeCard}=await import('../webpages/apps/tcg/shared/cards.js'),{reactionDescriptions}=await import('../webpages/apps/tcg/shared/reaction-descriptions.js'),db=prepareDatabase(cardDatabase),entry=db.cards['106'],a=reactionAbility('custom');a.elementReaction.name='Frost Binding';a.name='Frost Binding';entry.game.abilities.push(a);
 assert(!entry.additional.some(row=>row.abilityId===a.id));assert.doesNotThrow(()=>validateDatabase(db));
 const d=normalizeCard(entry);assert(!d.print.additional.some(row=>row.abilityId===a.id||row.text.includes('Frost Binding')));assert.match(reactionDescriptions('[Frost Binding]',[d]).join(' '),/Heal .*1 HP/);
 const saved=JSON.parse(compactDatabase(db));assert(saved.cards['106'].game.abilities.some(x=>x.id===a.id));assert(!saved.cards['106'].additional.some(row=>row.abilityId===a.id));
});
test('custom reaction names do not change configured behavior',()=>{
 const a=reactionAbility('custom');a.elementReaction.name='Radiant Promise';a.effects=[{type:'heal',amount:2}];fixture([a],(g,c,b)=>{c.hp=5;b.statuses=[{id:'burn',amount:1,turns:2}];hit(g,c,b);assert.equal(c.hp,7);});
});

test('a saved reaction link uses the current source rules in the popup and in battle',async()=>{
 const {normalizeCard}=await import('../webpages/apps/tcg/shared/cards.js');
 const {effectPopupDetails}=await import('../webpages/apps/tcg/shared/effect-glossary.js');
 const db=prepareDatabase(cardDatabase),template=Object.values(db.cards).find(card=>card.game.type==='character');
 const reaction={...reactionAbility('custom'),limit:'summon',effects:[{type:'heal',amount:2}]};
 reaction.elementReaction.name='Shared Renewal';
 const makeCard=(id,mechanics,additional)=>({...template,id,name:id,additional,game:{id,type:'character',affinity:'light',cost:{},useAuthoredRules:true,...mechanics}});
 db.cards['source-fixture']=makeCard('source-fixture',{abilities:[reaction]},[{text:'',reactionIds:[reaction.id]}]);
 const link={id:'linked-renewal',cardId:'source-fixture',abilityId:reaction.id};
 db.cards['recipient-fixture']=makeCard('recipient-fixture',{reactionLinks:[link]},[{text:'',reactionIds:[link.id]}]);
 validateDatabase(db);
 const saved=JSON.parse(compactDatabase(db));
 saved.cards['source-fixture'].game.abilities[0].effects[0].amount=3;
 const recipient=normalizeCard(saved.cards['recipient-fixture'],saved);
 assert.match(recipient.print.additional[0].text,/\[Shared Renewal\]/);
 assert.doesNotMatch(recipient.print.additional[0].text,/Burn|Heal|Once/);
 assert.match(effectPopupDetails('Shared Renewal',[recipient]).text,/Burn.*heal self 3 HP.*Once per summon/is);
 fixture(recipient.abilities,(g,a,b)=>{
  a.summonWindow=false;a.hp=5;
  b.statuses=[{id:'burn',amount:1,turns:2}];
  g.players[1].mana.colorless=1;
  hit(g,a,b);assert.equal(a.hp,8);
  a.rested=false;a.attacked=false;
  hit(g,a,b);assert.equal(a.hp,8);
 });
 delete saved.cards['source-fixture'];
 assert.throws(()=>validateDatabase(saved),/shared reaction is missing/i);
});

test('compact status text keeps an overridden duration in the effect popup',async()=>{
 const {normalizeCard}=await import('../webpages/apps/tcg/shared/cards.js');
 const {effectPopupDetails}=await import('../webpages/apps/tcg/shared/effect-glossary.js');
 const source=Object.values(cardDatabase.cards).find(card=>card.game.type==='character');
 const ability={id:'short-burn',name:'Quick Spark',trigger:'activated',target:'enemy-character',effects:[{type:'status',id:'burn',amount:2,turns:1}]};
 const card=normalizeCard({...source,game:{...source.game,abilities:[ability],reactionLinks:[]},additional:[{text:'',generated:true,abilityId:ability.id}]});
 assert.match(card.print.additional[0].text,/Apply 2 \[Burn\] to an enemy character/);
 assert.doesNotMatch(card.print.additional[0].text,/for 1 turn/);
 const popup=effectPopupDetails('Burn',[card]).text;
 assert.match(popup,/Lose X HP at the start/);
 assert.match(popup,/Quick Spark: Apply 2 \[Burn\] for 1 turn/);
});
