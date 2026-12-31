// Short local lessons use scenario card pools and the shared duel rules.
import {catalog,deckPresets} from '../../shared/cards.js';
import {el,button} from '../../shared/dom.js';
import {canAttachSkill} from '../../shared/mana-identity.js';
import {isAttackSkill} from '../../shared/spells.js';
import {validateDeck,attack} from '../engine.js';
import {recordLog} from '../battle-log.js';

export const chapters=[
 {name:'Regnum Academy',description:'Learn the foundations of a mystical duel.',color:'#d8b976',missions:[
  {id:'first-lesson',name:'First Lesson',intro:'A friendly academy sparring match.',teach:'Mana, hand cards and turn flow',tips:['Open Actions to see what you can play.','Play a location to build mana for later turns.','Attach a compatible skill to your leader before attacking.'],hand:['site-training','skill-radiance','raymond','site-water'],rivalLeader:'lucy',rivalHand:['skill-gale','site-wind','lucy','weapon-staff'],limit:20},
  {id:'guard-duty',name:'Guard Duty',intro:'Protect your leader while your rival builds a field.',teach:'Blocking, resting and attack previews',tips:['Preview attacks before committing.','Attacking rests most characters; keep a ready defender.','Repeated blocks cost increasingly more Colorless mana.'],hand:['raymond','skill-radiance','artifact-aegis','josh'],rivalLeader:'kiara',rivalHand:['kiara','skill-storm-conductor','site-shadow','site-wind'],limit:24},
  {id:'academy-trial',name:'Academy Trial',intro:'Practise locations, equipment and a field ability.',teach:'Locations, District Points and equipment',tips:['Active locations grant District Points; reach 12 to win.','Inspect your skills and equipment for compatible carriers.','Keep mana available for optional reactions.'],hand:['site-light','site-water','site-training','weapon-lucis'],rivalHand:['site-water','skill-frost','raymond','site-mirror'],limit:26}
 ]},
 {name:'Icelander Tech',description:'Master advanced teamplay at the IT Agency.',color:'#82c5e5',missions:[
  {id:'agency-induction',name:'Agency Induction',intro:'Practice with the Agency’s water and wind roster.',teach:'Element identity and tactical equipment',player:'frozen-watch',rival:'starter',tips:['Skills require compatible colored mana identities.','Place equipment in the armory for free, then pay to equip it.','Read the attached abilities before choosing your attacker.'],hand:['kiara','skill-gale','weapon-storm-rod','site-wind'],rivalHand:['raymond','skill-radiance','site-training','weapon-lucis'],limit:26},
  {id:'tempest-drill',name:'Tempest Drill',intro:'Set up elemental reactions against a determined opponent.',teach:'Status effects, Charged and elemental reactions',player:'frozen-watch',rival:'starter',tips:['Inspect effects on cards to learn their stacks and durations.','Look for Wind or Water attacks against Charged targets.','Use the attack forecast and preserve mana for follow-up attacks.'],hand:['kiara','skill-frost','skill-tempest-cascade','site-water'],rivalHand:['river','skill-fading-tide','site-water','skill-radiance'],limit:28},
  {id:'ice-prince',name:'The Ice Prince',intro:'Win an advanced Agency field exercise.',teach:'Awakening, constructs and intelligent ability use',player:'frozen-watch',rival:'frozen-watch',tips:['Read the awakening requirements before attaching it.','Use constructs and their effects as described on the cards.','Look at the Actions panel for legal attacks and abilities.'],hand:['awakening-ice-prince','skill-frost','site-mirror','charlotte'],rivalHand:['awakening-ice-prince','skill-frost','site-mirror','charlotte'],limit:30}
 ]},
 {name:'The Volcanic Lair',description:'Face the Fire Increaser forces and their flame master.',color:'#ee967c',missions:[
  {id:'foundry',name:'Foundry Infiltration',intro:'Break through a fire-focused defense.',teach:'Healing and recovering from damage',rival:'fire',tips:['Inspect Burn and other effects; their duration matters.','Protect your mana-producing locations and watch enemy DP.','Do not spend every resource during your attack phase.'],hand:['site-water','skill-fading-tide','river','skill-radiance'],rivalLeader:'ellie',rivalHand:['site-forge','skill-inferno','skill-ember-mark','marin'],limit:28},
  {id:'inferno',name:'Trial by Inferno',intro:'The fire deck presses harder with weapons and spells.',teach:'Mage spells and choosing removal targets',player:'frozen-watch',rival:'fire',tips:['Mage spells resolve once; Sage spells remain on the field.','Use disruption when an opposing attacker becomes dangerous.','Balance lethal pressure against the need to block.'],hand:['skill-frost','mage-soul-sever','sage-zero-hour','site-water','weapon-staff'],swap:['site-reclamation','sage-zero-hour'],rivalLeader:'marin',rivalHand:['mage-cinder-rain','weapon-breaker','site-fire','skill-ascending-flame'],limit:30},
  {id:'flame-master',name:'The Flame Master',intro:'Combine your academy training in one short final exercise.',teach:'A complete tactical exam',rival:'fire',tips:['Watch all three victory conditions, not only leader HP.','Build mana early, then coordinate your strongest attacks.','Review the battle log and replay after a defeat to refine your strategy.'],hand:['site-training','site-water','skill-radiance','weapon-lucis'],rivalHand:['skill-inferno','skill-dawnfire','site-forge','mage-cinder-rain'],limit:32}
 ]}
];
// Teaching goals are scenario data; normal deck validation and card mechanics stay shared.
const lessons=[
 {size:10,handSize:2,limit:6,goals:['location','skill','attack']},
 {size:10,limit:8,openingAttack:true,goals:['block','skill']},
 {size:10,limit:8,goals:['location','equipment','ability']},
 {size:12,limit:8,goals:['equipment','skill','attack']},
 {size:12,limit:10,goals:['charged','attack']},
 {size:12,limit:10,goals:['awakening','construct','attack']},
 {size:14,limit:8,goals:['heal','attack']},
 {size:14,limit:10,goals:['mage','attack']},
 {size:14,limit:12,goals:['location','equipment','two-attacks']}
];
const goals={
 location:['Play a location','Actions → Play: choose a location. It will produce mana on your next turn.'],
 skill:['Attach a compatible skill','Actions → Play: open a skill and choose a character whose element identity matches.'],
 attack:['Resolve an attack','Actions → Attack: choose your attacker, preview the hit, then declare it.'],
 block:['Block an incoming attack','Leave a defender ready, end your turn, then choose a blocker when the rival attacks.'],
 equipment:['Equip an item','Store equipment from Actions → Play, then open a character and equip it from your armory.'],
 ability:['Activate a field ability','Actions → Abilities: open a card and use an available activated ability.'],
 charged:['Apply [Charged]','Play Kiara and use her Charged ability. Then follow up with a Water attack.'],
 awakening:['Awaken your leader','Attach the awakening skill to its matching character and inspect the new bonuses.'],
 construct:['Create a construct','Open your leader’s abilities and create a facedown construct from your deck.'],
 heal:['Restore an ally’s HP','Your leader starts wounded. Play River and use his healing ability on that leader.'],
 mage:['Resolve a Mage spell','Play the Mage card, choose its target, and resolve its effect before attacking.'],
 'two-attacks':['Resolve two attacks','Ready characters attack once per turn. Use another attacker or wait for your next turn.']
};
export const missions=chapters.flatMap((chapter,i)=>chapter.missions.map(m=>({...m,chapter:i}))).map((m,i)=>({...m,legacyLimit:m.limit,...lessons[i]}));
export const missionFor=id=>missions.find(m=>m.id===id);
const firePairs=['ellie','marin','lucy','carla','site-fire','site-forge','site-wind','site-canopy','skill-inferno','skill-ascending-flame','skill-ember-mark','skill-shatter','skill-dawnfire','skill-gale','skill-second-wind','weapon-breaker','weapon-axe','weapon-staff','mage-cinder-rain'];
function config(id,name,leader){
 const deck=id==='fire'?{id:'fire-campaign',name:'Volcanic Lair',leader:'pyrus',district:'cinderhold',deck:['pyrus',...firePairs.flatMap(id=>[id,id])]}:deckPresets.find(d=>d.id===id);
 if(!deck)throw Error('Campaign deck is unavailable.');
 leader=leader||deck.leader;
 const error=validateDeck(deck.deck,leader);if(error||catalog[deck.district]?.type!=='district')throw Error(error||'Campaign district unavailable.');
 return {...structuredClone(deck),deckId:deck.id,deckName:deck.name,leader,name:name||catalog[leader].name};
}
function includeTeachingCards(config,ids){
 for(const id of new Set(ids)){
  if(!catalog[id]||catalog[id].type==='district')throw Error('A lesson card is unavailable: '+id);
  if(config.deck.includes(id))continue;
  const index=config.deck.findIndex(card=>card!==config.leader&&!ids.includes(card));
  if(index<0)throw Error('Not enough room for the lesson cards.');config.deck[index]=id;
 }
 const error=validateDeck(config.deck,config.leader);if(error)throw Error(error);
}
function lessonPool(config,hand,size){
 const stock=[...config.deck],cards=[];
 const take=id=>{const i=stock.indexOf(id);if(i<0)return;cards.push(...stock.splice(i,1));};
 take(config.leader);for(const id of hand)if(id!==config.leader)take(id);
 for(const id of hand)if(cards.length<size-1&&id!==config.leader)take(id);
 // Extra copies reinforce the lesson; a small supporting cast keeps later draws focused.
 for(const id of stock.slice().sort((a,b)=>Number(catalog[b].type==='character')-Number(catalog[a].type==='character')))if(cards.length<size-1&&id!==config.leader)take(id);
 return cards;
}
export function campaignLaunch(id){
 const m=missionFor(id);if(!m)throw Error('Unknown campaign mission.');
 const player=config(m.player||'starter','You'),rival=config(m.rival||'frozen-watch',null,m.rivalLeader);
 const playerHand=[...m.hand],rivalHand=m.id==='guard-duty'?['skill-gale','site-wind','site-shadow','skill-second-wind']:[...m.rivalHand||[]];
 if(m.id==='agency-induction')playerHand.splice(1,1,'skill-frost');
 includeTeachingCards(player,playerHand);includeTeachingCards(rival,rivalHand);
 return {configs:[player,rival],options:{ai:true,mulligan:false,startingPlayer:0,aiDifficulty:m.chapter===0?'practice':'standard',campaign:{id,mode:'guided',pools:[lessonPool(player,playerHand,m.size),lessonPool(rival,rivalHand,m.size)],hands:[playerHand,rivalHand]}}};
}
function opening(p,ids,count=4){
 const pool=[...p.hand,...p.deck],hand=[];
 for(const id of ids){if(hand.length>=count)break;const i=pool.indexOf(id);if(i>=0)hand.push(...pool.splice(i,1));}
 hand.push(...pool.splice(0,Math.max(0,count-hand.length)));p.hand=hand;p.deck=pool;
}
export function prepareCampaign(game,option){
 const {id,mode}=option,m=missionFor(id);if(!m)throw Error('Unknown campaign mission.');
 const [p,q]=game.players;
 if(mode!=='guided'){opening(q,m.rivalHand||[],7);if(mode==='story')opening(p,m.hand,7);else q.mana.colorless=(q.mana.colorless||0)+2+m.chapter;return;}
 for(const [index,player]of game.players.entries()){
  const pool=[...option.pools[index]],leader=pool.indexOf(player.characters[0].id);if(leader<0)throw Error('A lesson deck needs its leader.');pool.splice(leader,1);
  player.hand=[];player.deck=pool;opening(player,option.hands[index],m.handSize||(m.chapter===2?5:4));
  // Supply the lesson actions up front, rather than asking learners to wait for mana turns.
  for(const id of player.hand)for(const [element,amount]of Object.entries(catalog[id].cost||{}))player.mana[element]=(player.mana[element]||0)+amount;
  player.mana.colorless=(player.mana.colorless||0)+3;player.mana[catalog[player.characters[0].id].affinity]=(player.mana[catalog[player.characters[0].id].affinity]||0)+4;
  player.district.hp=Math.min(player.district.hp,14);player.characters[0].hp=Math.min(player.characters[0].hp,index?10:catalog[player.characters[0].id].hp);
 }
 if(m.id==='foundry')p.characters[0].hp=Math.max(1,p.characters[0].hp-4);
 if(m.id==='guard-duty'){
  const skill=q.hand.concat(q.deck).find(id=>isAttackSkill(catalog[id])&&canAttachSkill(catalog[id],catalog[q.characters[0].id]));
  if(skill){const pile=q.hand.includes(skill)?q.hand:q.deck;pile.splice(pile.indexOf(skill),1);q.characters[0].skills.push({...structuredClone(q.characters[0]),id:skill,uid:'lesson-skill-'+id,leader:false,skills:[],equipment:[],statuses:[],abilityUses:{}});}
 }
 if(m.id==='inferno'){
  const id=q.deck.find(id=>catalog[id].type==='character');
  if(id){q.deck.splice(q.deck.indexOf(id),1);q.characters.push({...structuredClone(q.characters[0]),id,uid:'lesson-target-'+id,hp:catalog[id].hp,leader:false,skills:[],equipment:[],statuses:[],abilityUses:{}});}
 }
 if(m.openingAttack&&q.characters[0].skills.length){game.active=1;attack(game,q.characters[0].uid,q.characters[0].skills[0].uid);}
 game.campaignTraining={id,completed:[],logId:game.log.at(-1)?.id||0};
 recordLog(game,'Campaign',m.name+' · '+m.size+'-card lesson. Complete the guided objectives or win the short duel.');
}
export function lessonProgress(game){
 const state=game.campaignTraining,m=missionFor(state?.id);if(!m)return [];
 return m.goals.map(key=>({key,label:goals[key][0],hint:goals[key][1],done:state.completed.includes(key)}));
}
export function updateCampaign(game,option){
 const state=game.campaignTraining;if(option?.mode!=='guided'||!state||game.winner!==null)return;
 const p=game.players[0],units=[p.district,...p.characters,...p.locations],events=game.log.filter(e=>e.id>state.logId&&e.player===0);
 const met={location:p.locations.length>0,skill:p.characters.some(c=>c.skills.some(s=>!catalog[s.id]?.awakening)),equipment:p.characters.some(c=>c.equipment.length),ability:events.some(e=>e.type==='Ability'&&e.trigger==='activated'&&!e.reaction),
  attack:(game.metrics?.[0]?.attacks||0)>0,'two-attacks':(game.metrics?.[0]?.attacks||0)>=2,block:units.some(c=>c.blocked),charged:game.players.some(p=>[p.district,...p.characters,...p.locations].some(c=>c.statuses?.some(s=>s.id==='charged'))),
  awakening:!!p.awakeningsUsed?.length,construct:p.characters.some(c=>c.minion),heal:(game.metrics?.[0]?.healing||0)>0,mage:events.some(e=>e.type==='Ability'&&catalog[e.cardId]?.spellMode==='mage')};
 for(const step of lessonProgress(game))if(!step.done&&met[step.key])state.completed.push(step.key);
 state.logId=game.log.at(-1)?.id||state.logId;
 if(!game.pending&&!game.pendingReactions?.length&&lessonProgress(game).every(s=>s.done)){game.winner=0;recordLog(game,'Victory','Lesson complete · '+missionFor(state.id).name+'.',{player:0});}
}
const key=scope=>'ml-tcg-campaign-v1:'+scope;
export function readCampaign(storage,scope){
 try{const raw=JSON.parse(storage?.getItem(key(scope))||'{}');return Object.fromEntries(missions.map(m=>[m.id,Object.fromEntries(['guided','story','challenge'].flatMap(mode=>{const v=raw?.[m.id]?.[mode];return Number.isInteger(v?.turns)&&v.turns>0?[[mode,{turns:v.turns}]]:[];}))]));}catch{return {};}
}
export function unlocked(progress,index){return index===0||!!(progress[missions[index-1].id]?.guided||progress[missions[index-1].id]?.story||progress[missions[index-1].id]?.challenge);}
export function medals(progress,m){const r=progress[m.id]||{},done=!!(r.guided||r.challenge||r.story),fast=!!(r.guided&&r.guided.turns<=m.limit||r.challenge&&r.challenge.turns<=m.legacyLimit||r.story&&r.story.turns<=m.legacyLimit);return Number(done)+Number(fast);}
export function recordCampaign(storage,scope,game,option){
 if(game.winner!==0||!missionFor(option?.id)||!['guided','story','challenge'].includes(option.mode))return null;
 const progress=readCampaign(storage,scope),r=progress[option.id]||{},old=r[option.mode];
 if(!old||game.turn<old.turns)r[option.mode]={turns:game.turn};
 progress[option.id]=r;
 try{if(!storage)throw Error();storage.setItem(key(scope),JSON.stringify(progress));return {saved:true,medals:medals(progress,missionFor(option.id))};}catch{return {saved:false,medals:medals(progress,missionFor(option.id))};}
}
// Shared lesson metadata keeps the map and briefing in step as lessons change.
function lessonFacts(m,{brief=false}={}){
 const list=el('dl','tcg-campaign-facts');
 for(const [label,value]of [['Deck',m.size+' cards'],[brief?'Opening hand':'Objectives',brief?(m.handSize||(m.chapter===2?5:4))+' cards':String(m.goals.length)],['Speed medal',m.limit+' turns']]){
  const item=el('div');item.append(el('dt','',label),el('dd','',value));list.append(item);
 }return list;
}
function medalMarks(amount){
 const marks=el('span','tcg-campaign-medals');marks.setAttribute('role','img');marks.setAttribute('aria-label',amount+' of 2 medals');
 for(let i=0;i<2;i++){const star=el('span',i<amount?'is-earned':'','✦');star.setAttribute('aria-hidden','true');marks.append(star);}return marks;
}
export function missionBrief(option){
 const m=missionFor(option?.id),box=el('div','tcg-campaign-brief');if(!m)return box;
 const heading=el('header');heading.append(el('p','tcg-eyebrow',chapters[m.chapter].name),el('h3','',m.name),el('p','tcg-campaign-intro',m.intro));box.append(heading,lessonFacts(m,{brief:true}));
 box.append(el('h4','tcg-campaign-section-label','Your objectives'));
 const list=el('ol','tcg-campaign-objectives');for(const key of m.goals){const item=el('li');item.append(el('strong','',goals[key][0]),el('p','',goals[key][1]));list.append(item);}box.append(list);
 const note=el('aside','tcg-campaign-lesson-note');note.append(el('strong','',m.openingAttack?'A prepared attack is waiting':'You take the first turn'),el('p','','Lesson mana is supplied. Complete these objectives or win the short duel to finish.'));box.append(note);
 return box;
}
export function campaignScreen({storage,scope,start,back,resume,guide,practice}){
 const progress=readCampaign(storage,scope),root=el('section','tcg-campaign'),completed=missions.filter(m=>medals(progress,m)>0).length,score=missions.reduce((n,m)=>n+medals(progress,m),0);
 const nav=el('nav','tcg-campaign-nav');nav.setAttribute('aria-label','Campaign resources');nav.append(button('← Game modes',back,'tcg-text-button'));
 const help=el('div');if(guide)help.append(button('How to Play',guide,'tcg-text-button'));if(practice)help.append(button('Practice Boards',practice,'tcg-text-button'));nav.append(help);root.append(nav);
 const top=el('header','tcg-campaign-header'),intro=el('div','tcg-campaign-heading');intro.append(el('p','tcg-eyebrow','THE GUIDED CAMPAIGN'),el('h2','','Path of the Legends'),el('p','tcg-campaign-intro','Build your confidence, one short lesson at a time. Small decks. Prepared hands. A clear next step.'));
 const journey=el('section','tcg-campaign-journey');journey.setAttribute('aria-label','Your campaign progress');const totals=el('div','tcg-campaign-totals');totals.append(el('strong','',completed+' / '+missions.length),el('span','','lessons complete'),el('span','tcg-campaign-medal-total','✦ '+score+' / '+missions.length*2));
 const bar=el('progress');bar.max=missions.length;bar.value=completed;bar.setAttribute('aria-label','Lessons completed');journey.append(totals,bar,el('p','tcg-muted','Progress saved on this device'));top.append(intro,journey);root.append(top);
 if(resume){resume.classList.add('tcg-campaign-resume');root.append(resume);}
 const next=missions.find(m=>!medals(progress,m))||missions[0],nextIndex=missions.indexOf(next),nextLesson=el('section','tcg-campaign-next'),number=el('span','tcg-campaign-next-number',String(nextIndex+1).padStart(2,'0')),copy=el('div');number.setAttribute('aria-hidden','true');copy.append(el('p','tcg-eyebrow',completed===missions.length?'KEEP PRACTISING':completed?'CONTINUE YOUR JOURNEY':'YOUR FIRST LESSON'),el('h3','',next.name),el('p','',next.teach));
 const begin=button(completed===missions.length?'Replay lesson →':completed?'Continue lesson →':'Start first lesson →',()=>start(next.id),'tcg-primary');begin.setAttribute('aria-label',(completed===missions.length?'Replay ':completed?'Continue ':'Start ')+next.name);nextLesson.append(number,copy,begin);root.append(nextLesson);
 for(const [chapterIndex,chapter]of chapters.entries()){
  const chapterMissions=missions.filter(m=>m.chapter===chapterIndex),cleared=chapterMissions.filter(m=>medals(progress,m)).length,section=el('section','tcg-campaign-chapter'),heading=el('header','tcg-campaign-chapter-heading'),title=el('div');section.style.setProperty('--chapter-color',chapter.color);
  title.append(el('p','tcg-eyebrow','CHAPTER '+String(chapterIndex+1).padStart(2,'0')),el('h3','',chapter.name),el('p','tcg-muted',chapter.description));heading.append(title,el('span','tcg-campaign-chapter-count',cleared+' / '+chapterMissions.length+' complete'));section.append(heading);
  const grid=el('div','tcg-campaign-grid');
  for(const m of chapterMissions){
   const index=missions.indexOf(m),isUnlocked=unlocked(progress,index),r=progress[m.id]||{},best=r.guided||r.challenge||r.story,current=m===next&&completed<missions.length;
   const tile=el('article','tcg-campaign-mission'+(best?' is-complete':!isUnlocked?' is-locked':current?' is-current':'')),status=best?'Complete':!isUnlocked?'Locked':current?'Up next':'Ready',topline=el('div','tcg-campaign-mission-top'),identity=el('div');
   identity.append(el('span','tcg-campaign-number',String(index+1).padStart(2,'0')),el('span','tcg-campaign-state',status));topline.append(identity,medalMarks(medals(progress,m)));tile.append(topline,el('h4','',m.name),el('p','tcg-campaign-teach',m.teach),lessonFacts(m));
   const footer=el('footer'),note=el('p','tcg-campaign-status',!isUnlocked?'Finish '+missions[index-1].name+' to unlock.':best?'Your best · '+best.turns+' turns':current?'A good place to begin.':'Ready when you are.');
   const b=button(!isUnlocked?'Locked':best?'Replay lesson':'View lesson',()=>start(m.id),current?'tcg-primary':'');b.disabled=!isUnlocked;b.setAttribute('aria-label',(!isUnlocked?'Locked: ':best?'Replay ':'View ')+m.name);footer.append(note,b);tile.append(footer);grid.append(tile);
  }section.append(grid);root.append(section);
 }
 const note=el('p','tcg-campaign-footnote','One medal for completing a lesson. One more for finishing within its turn target. Finish a lesson to open the next.');root.append(note);return root;
}
