// Campaigns are local solo scenarios. They use the same decks, rules and AI as duels.
import {catalog,deckPresets} from '../../shared/cards.js';
import {el,button} from '../../shared/dom.js';
import {validateDeck} from '../engine.js';
import {recordLog} from '../battle-log.js';

export const chapters=[
 {name:'Regnum Academy',description:'Learn the foundations of a mystical duel.',color:'#d8b976',missions:[
  {id:'first-lesson',name:'First Lesson',intro:'A friendly academy sparring match.',teach:'Mana, hand cards and turn flow',tips:['Open Actions to see what you can play.','Play a location to build mana for later turns.','Attach a compatible skill to your leader before attacking.'],hand:['site-training','skill-radiance','raymond','site-water'],rivalLeader:'lucy',rivalHand:['skill-gale','site-wind','lucy','weapon-staff'],limit:20},
  {id:'guard-duty',name:'Guard Duty',intro:'Protect your leader while your rival builds a field.',teach:'Blocking, resting and attack previews',tips:['Preview attacks before committing.','Attacking rests most characters; keep a ready defender.','Repeated blocks cost increasingly more Colorless mana.'],hand:['raymond','skill-radiance','artifact-aegis','josh'],rivalLeader:'kiara',rivalHand:['kiara','skill-storm-conductor','site-shadow','site-wind'],limit:24},
  {id:'academy-trial',name:'Academy Trial',intro:'Put your training together against a full rival deck.',teach:'District Points, attachments and reactions',tips:['Active locations grant District Points; reach 12 to win.','Inspect your skills and equipment for compatible carriers.','Keep mana available for optional reactions.'],hand:['site-light','site-water','site-training','weapon-lucis'],rivalHand:['site-water','skill-frost','raymond','site-mirror'],limit:26}
 ]},
 {name:'Icelander Tech',description:'Master advanced teamplay at the IT Agency.',color:'#82c5e5',missions:[
  {id:'agency-induction',name:'Agency Induction',intro:'Practice with the Agency’s water and wind roster.',teach:'Element identity and tactical equipment',player:'frozen-watch',rival:'starter',tips:['Skills require compatible colored mana identities.','Place equipment in the armory for free, then pay to equip it.','Read the attached abilities before choosing your attacker.'],hand:['kiara','skill-gale','weapon-storm-rod','site-wind'],rivalHand:['raymond','skill-radiance','site-training','weapon-lucis'],limit:26},
  {id:'tempest-drill',name:'Tempest Drill',intro:'Set up elemental reactions against a determined opponent.',teach:'Status effects, Charged and elemental reactions',player:'frozen-watch',rival:'starter',tips:['Inspect effects on cards to learn their stacks and durations.','Look for Wind or Water attacks against Charged targets.','Use the attack forecast and preserve mana for follow-up attacks.'],hand:['kiara','skill-frost','skill-tempest-cascade','site-water'],rivalHand:['river','skill-fading-tide','site-water','skill-radiance'],limit:28},
  {id:'ice-prince',name:'The Ice Prince',intro:'Win an advanced Agency field exercise.',teach:'Awakening, constructs and intelligent ability use',player:'frozen-watch',rival:'frozen-watch',tips:['Read the awakening requirements before attaching it.','Use constructs and their effects as described on the cards.','Look at the Actions panel for legal attacks and abilities.'],hand:['awakening-ice-prince','skill-frost','site-mirror','charlotte'],rivalHand:['awakening-ice-prince','skill-frost','site-mirror','charlotte'],limit:30}
 ]},
 {name:'The Volcanic Lair',description:'Face the Fire Increaser forces and their flame master.',color:'#ee967c',missions:[
  {id:'foundry',name:'Foundry Infiltration',intro:'Break through a fire-focused defense.',teach:'Managing damage over time and district pressure',rival:'fire',tips:['Inspect Burn and other effects; their duration matters.','Protect your mana-producing locations and watch enemy DP.','Do not spend every resource during your attack phase.'],hand:['site-water','skill-fading-tide','river','skill-radiance'],rivalLeader:'ellie',rivalHand:['site-forge','skill-inferno','skill-ember-mark','marin'],limit:28},
  {id:'inferno',name:'Trial by Inferno',intro:'The fire deck presses harder with weapons and spells.',teach:'Mage spells, removal and long-term resource management',player:'frozen-watch',rival:'fire',tips:['Mage spells resolve once; Sage spells remain on the field.','Use disruption when an opposing attacker becomes dangerous.','Balance lethal pressure against the need to block.'],hand:['skill-frost','mage-soul-sever','sage-zero-hour','site-water','weapon-staff'],swap:['site-reclamation','sage-zero-hour'],rivalLeader:'marin',rivalHand:['mage-cinder-rain','weapon-breaker','site-fire','skill-ascending-flame'],limit:30},
  {id:'flame-master',name:'The Flame Master',intro:'Face Pyrus in a full-strength duel at his stronghold.',teach:'A complete tactical exam',rival:'fire',tips:['Watch all three victory conditions, not only leader HP.','Build mana early, then coordinate your strongest attacks.','Review the battle log and replay after a defeat to refine your strategy.'],hand:['site-training','site-water','skill-radiance','weapon-lucis'],rivalHand:['skill-inferno','skill-dawnfire','site-forge','mage-cinder-rain'],limit:32}
 ]}
];
export const missions=chapters.flatMap((chapter,i)=>chapter.missions.map(m=>({...m,chapter:i})));
export const missionFor=id=>missions.find(m=>m.id===id);
const firePairs=['ellie','marin','lucy','carla','site-fire','site-forge','site-wind','site-canopy','skill-inferno','skill-ascending-flame','skill-ember-mark','skill-shatter','skill-dawnfire','skill-gale','skill-second-wind','weapon-breaker','weapon-axe','weapon-staff','mage-cinder-rain'];
function config(id,name,leader){
 const deck=id==='fire'?{id:'fire-campaign',name:'Volcanic Lair',leader:'pyrus',district:'cinderhold',deck:['pyrus',...firePairs.flatMap(id=>[id,id])]}:deckPresets.find(d=>d.id===id);
 if(!deck)throw Error('Campaign deck is unavailable.');
 leader=leader||deck.leader;
 const error=validateDeck(deck.deck,leader);if(error||catalog[deck.district]?.type!=='district')throw Error(error||'Campaign district unavailable.');
 return {...structuredClone(deck),deckId:deck.id,deckName:deck.name,leader,name:name||catalog[leader].name};
}
export function campaignLaunch(id){
 const m=missionFor(id);if(!m)throw Error('Unknown campaign mission.');
 const player=config(m.player||'starter','You');
 if(m.swap&&!player.deck.includes(m.swap[1])){let i=player.deck.indexOf(m.swap[0]);if(i<0)i=player.deck.findIndex(id=>id!==player.leader&&!m.hand.includes(id));if(i<0)throw Error('Campaign teaching card cannot be included.');player.deck[i]=m.swap[1];const error=validateDeck(player.deck,player.leader);if(error)throw Error(error);}
 return {configs:[player,config(m.rival||'frozen-watch',null,m.rivalLeader)],options:{ai:true,mulligan:false,startingPlayer:1,aiDifficulty:'tactician',campaign:{id,mode:'challenge'}}};
}
// Rearrange only cards which are actually part of the deck; no duplicated cards.
function opening(p,ids){
 const pool=[...p.hand,...p.deck],hand=[];
 for(const id of ids){const i=pool.indexOf(id);if(i>=0)hand.push(...pool.splice(i,1));}
 hand.push(...pool.splice(0,7-hand.length));p.hand=hand;p.deck=pool;
}
export function prepareCampaign(game,{id,mode}){
 const m=missionFor(id);if(!m)throw Error('Unknown campaign mission.');
 const [p,q]=game.players;
 opening(q,m.rivalHand||[]);
 // Retain the legacy setup only for an in-flight launch from an older page.
 if(mode==='story'){
  opening(p,m.hand);
  if(m.chapter===0){p.mana.colorless=(p.mana.colorless||0)+3;p.mana.light=(p.mana.light||0)+1;q.district.hp=Math.min(q.district.hp,id==='first-lesson'?10:17);if(id==='first-lesson')q.characters[0].hp=Math.min(q.characters[0].hp,5);}
  else if(m.chapter===1){p.mana.colorless=(p.mana.colorless||0)+2;}
 }else{
  // Hard mode: the rival goes first, at full printed HP and with an extra opening resource.
  q.mana.colorless=(q.mana.colorless||0)+2+m.chapter;
 }
 recordLog(game,'Campaign',m.name+' · '+(mode==='challenge'?'Challenge':'Story')+' scenario. Win by any normal victory condition.');
}
const key=scope=>'ml-tcg-campaign-v1:'+scope;
export function readCampaign(storage,scope){
 try{const raw=JSON.parse(storage?.getItem(key(scope))||'{}');return Object.fromEntries(missions.map(m=>[m.id,Object.fromEntries(['story','challenge'].flatMap(mode=>{const v=raw?.[m.id]?.[mode];return Number.isInteger(v?.turns)&&v.turns>0?[[mode,{turns:v.turns}]]:[];}))]));}catch{return {};}
}
export function unlocked(progress,index){return index===0||!!(progress[missions[index-1].id]?.story||progress[missions[index-1].id]?.challenge);}
export function medals(progress,m){const r=progress[m.id]||{};return Number(!!r.challenge)+Number(!!r.challenge&&r.challenge.turns<=m.limit);}
export function recordCampaign(storage,scope,game,option){
 if(game.winner!==0||!missionFor(option?.id)||!['story','challenge'].includes(option.mode))return null;
 const progress=readCampaign(storage,scope),r=progress[option.id]||{},old=r[option.mode];
 if(!old||game.turn<old.turns)r[option.mode]={turns:game.turn};
 progress[option.id]=r;
 try{if(!storage)throw Error();storage.setItem(key(scope),JSON.stringify(progress));return {saved:true,medals:medals(progress,missionFor(option.id))};}catch{return {saved:false,medals:medals(progress,missionFor(option.id))};}
}
export function missionBrief(option){
 const m=missionFor(option?.id),box=el('div','tcg-campaign-brief');if(!m)return box;
 box.append(el('p','tcg-eyebrow',chapters[m.chapter].name),el('h3','',m.name),el('p','',m.intro),el('p','','Objective: win by any normal victory condition.'),el('strong','',m.teach));
 const list=el('ul');for(const tip of m.tips)list.append(el('li','',tip));box.append(list);
 box.append(el('p','tcg-muted',option.mode==='challenge'?'Tactician AI starts first with ' + (2+m.chapter) + ' bonus Colorless mana. Earn the speed medal by winning within '+m.limit+' total turns.':'Guided opening hand. Introductory missions provide bonus resources; later missions use stronger AI.'));
 return box;
}
export function campaignScreen({storage,scope,start,back,resume,guide,practice}){
 const progress=readCampaign(storage,scope),root=el('section','tcg-campaign'),top=el('header','tcg-campaign-header'),completed=missions.filter(m=>medals(progress,m)>0).length,score=missions.reduce((n,m)=>n+medals(progress,m),0);
 top.append(button('← Modes',back,'tcg-text-button'),el('p','tcg-eyebrow','SOLO CHALLENGE CAMPAIGN'),el('h2','','Path of the Legends'),el('p','','Three chapters. Learn the rules, master your deck, and face the flame master.'),el('strong','',completed+' / '+missions.length+' missions · '+score+' / '+missions.length*2+' medals'));
 const bar=el('progress');bar.max=missions.length*2;bar.value=score;bar.setAttribute('aria-label','Campaign medals');top.append(bar,el('p','tcg-muted','Progress is saved on this device for your active profile. Win a challenge to unlock the next mission.'));const help=el('div','tcg-campaign-actions');if(guide)help.append(button('How to Play',guide));if(practice)help.append(button('Practice Boards',practice));top.append(el('p','tcg-muted','Medals: win the challenge and complete it within the turn target.'),help);root.append(top);
 if(resume)root.append(resume);
 for(const [chapterIndex,chapter] of chapters.entries()){
  const section=el('section','tcg-campaign-chapter'),heading=el('header');heading.style.setProperty('--chapter-color',chapter.color);heading.append(el('span','tcg-eyebrow','CHAPTER '+(chapterIndex+1)),el('h3','',chapter.name),el('p','tcg-muted',chapter.description));section.append(heading);
  const grid=el('div','tcg-campaign-grid');
  for(const m of missions.filter(m=>m.chapter===chapterIndex)){
   const index=missions.indexOf(m),isUnlocked=unlocked(progress,index),r=progress[m.id]||{},tile=el('article','tcg-campaign-mission'+(isUnlocked?'':' is-locked'));
   tile.append(el('span','tcg-campaign-medals',medals(progress,m)+' / 2 medals'),el('h4','',m.name),el('p','',m.intro),el('p','tcg-muted',m.teach));
   const status=el('p','tcg-campaign-status',isUnlocked?(r.challenge?'Best: '+r.challenge.turns+' turns':'Not cleared')+' · Target: '+m.limit+' turns':'Locked · Clear the previous mission');
   const actions=el('div','tcg-campaign-actions'),b=button(r.challenge?'Retry Challenge':'Challenge',()=>start(m.id),'tcg-primary');b.disabled=!isUnlocked;actions.append(b);
   tile.append(status,actions);grid.append(tile);
  }section.append(grid);root.append(section);
 }return root;
}
