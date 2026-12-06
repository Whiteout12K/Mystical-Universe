import {describeMove,moveHoldMs} from './move-cues.js?v=move-flow-2';
import {decisionOwner,automatedPlayer} from './automation.js';
import {manaColors,paymentPlan} from '../shared/mana-payment.js';
import {chooseAIAction,applyAIAction} from './ai.js?v=move-flow-2';
import {animateField,releaseFieldMotion,stageFieldCard} from './field-motion.js?v=move-flow-2';
import {deckProfile} from './deck-profile.js';
import {savedDeckSection} from './saved-decks.js?v=art-notice-1';
import {cardImage,releaseCardImages,prepareCardImages} from '../shared/card-image.js?v=move-flow-2';
import {canAttachSkill,manaIdentity,skillIdentityText} from '../shared/mana-identity.js';
import {fanPose} from './card-layout.js';
import {movable,clearPlacements,releasePlacements,flushPlacements,announce} from './table-motion.js?v=move-flow-2';
import {fanHand,releaseHands} from './hand-fan.js';
import {fitCard,unfitCard,releaseCardSizing} from '../shared/card-face.js?v=card-numbers-1';
import {hydrateCardArt} from '../shared/card-art.js';
import {confirmTurn} from './turn-confirm.js?v=deck-menu-1';
import {animateDraws,releaseDrawMotion} from './draw-motion.js?v=battle-1';
import {showPassiveTriggers,releasePassiveMotion} from './passive-motion.js';
import {logTurns} from './battle-log.js';
import {formatText,appendCardRules,appendIdentity} from '../shared/formatter.js';
import {shieldValue} from '../shared/modifiers.js';
import {cardAbilities,attachmentAbility,triggerLabel,abilityText,manaCostParts} from '../shared/abilities.js';
import {cards,districts,catalog} from '../shared/cards.js';
import {cardFilters} from './deck-menu.js?v=deck-roles-1';
import {matchingCards,availableDecks} from './deck-tools.js?v=deck-menu-1';
import {releaseStatusHUD,pinStatus} from './status-hud.js';
import {mountAttachments,mountStatus,attachmentDetails} from './attachments.js?v=move-flow-2';
import {createGame,validateDeck,definition,dp,stats,attackPower,pay,play,equip,attack,defend,legalTargets,endTurn,activateAbility,abilityState,attachmentChoices,resolveOpening,abilityTargets,abilityChoices,summonCandidates,damagePreview,statusLabels} from './engine.js';
const app=document.querySelector('#tcg-app'),root=document.querySelector('#tcg-root');let game=null,view='play',error='',turnControlsOpen=false;
const actionFactories=new WeakMap(),cardInstances=new WeakMap(),cardDefinitions=new WeakMap();
let resetEndTurn=()=>{};
document.addEventListener('visibilitychange',()=>{if(document.hidden)resetEndTurn();});
const node=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
const formattedNode=(tag,cls,text)=>{const n=node(tag,cls);formatText(n,text);return n;};
const button=(label,fn,cls='')=>{const b=node('button',cls,label);b.type='button';b.onclick=fn;return b;};
function actionButton(label,fn,definition={},cls=''){const b=button(label,()=>definition.cost?.colorless?choosePayment(definition.cost,fn):fn(null),cls),parts=manaCostParts(definition.cost);if(parts.length){const price=node('span','tcg-button-cost');formatText(price,parts.join(' + '));b.append(document.createTextNode(' · '),price);}return b;}
const execute=fn=>{if(matchOptions.ai&&(game.active!==0||game.pending||game.phase==='opening'))return;lastMove=null;let notice='';try{error='';fn();const entry=game?.log.at(-1);notice=entry?.type==='Ability'?(catalog[entry.cardId]?.name||'Effect')+' — '+triggerLabel(entry.trigger)+'.':entry?.message;}catch(e){error=e.message;}render();announce(notice);};
function select(options,label){const s=node('select');s.setAttribute('aria-label',label);for(const [value,text]of options){const o=node('option','',text);o.value=value;s.append(o);}return s;}
function actionSection(title,...controls){const section=node('fieldset','tcg-action-section');section.append(node('legend','',title),...controls);return section;}
function actionField(label,control){const field=node('label','tcg-action-field');field.append(node('span','',label),control);return field;}
function effectSection(ability,sourceName=''){
 const section=actionSection(triggerLabel(ability.trigger)),description=node('p','tcg-ability-description');
 if(sourceName)section.append(node('p','tcg-ability-source',sourceName));
 formatText(description,abilityText(ability));section.append(description);return section;
}
function appendAbilities(actions,player,source,host=source){
 for(const ability of cardAbilities(definition(source))){
  // Attachments are activated from the card being attached, never its recipient.
  if(attachmentAbility(ability))continue;
  const section=effectSection(ability,source===host?'':definition(source).name),state=abilityState(game,source,ability),selectors={};let target=null;
  section.dataset.abilityId=ability.id;section.dataset.sourceUid=source.uid;
  if(['ally','self-and-ally','self-or-ally','enemy-character','enemy'].includes(ability.target)){
   target=select([...(ability.target==='self-and-ally'?[['','No additional ally']]:[]),...abilityTargets(game,source.uid,ability).map(c=>[c.uid,definition(c).name+(c.leader?' · Leader':'')])],'Choose a target');section.append(actionField(ability.target.startsWith('enemy')?'Choose Opponent':'Choose Ally',target));
  }
  for(const descriptor of abilityChoices(game,source.uid,ability)){selectors[descriptor.key]=select(descriptor.options,descriptor.label);section.append(actionField(descriptor.label,selectors[descriptor.key]));}
  const activate=actionButton(ability.exhaust?(cardAbilities(definition(source)).filter(a=>a.exhaust).length>1?ability.name||'Rest':'Rest'):'Activate',payment=>execute(()=>activateAbility(game,source.uid,ability.id,{payment,targetUid:target?.value||'',choices:Object.fromEntries(Object.entries(selectors).map(([key,value])=>[key,value.value]))})),ability);
  activate.disabled=!state.enabled;activate.title=state.reason;section.append(activate);actions.append(section);
 }
}
let zoomDialog=null,libraryDialog=null;
function closeZoom(){for(const dialog of [...document.querySelectorAll('dialog.tcg-zoom[open]')].reverse())dialog.close();zoomDialog=libraryDialog=null;}
function popup(title,content,{showTitle=true,parent=null,closeOnly=false}={}){cancelAI();resetEndTurn();if(!parent)closeZoom();const dialog=node('dialog','tcg-zoom');zoomDialog=dialog;dialog.setAttribute('aria-label',title);
 const heading=node('header','tcg-modal-heading');if(showTitle)heading.append(node('h2','',title));else dialog.classList.add('tcg-card-inspection');heading.append(button('Close ×',()=>dialog.close()));dialog.append(heading,content);document.body.append(dialog);
 dialog.addEventListener('click',e=>{if(e.target===dialog&&!closeOnly)dialog.close();});dialog.addEventListener('cancel',e=>{if(closeOnly)e.preventDefault();});dialog.addEventListener('close',()=>{releaseCardImages(dialog);for(const card of dialog.querySelectorAll('.tcg-card,.tcg-discard-slot,.tcg-mini-face'))unfitCard(card);dialog.remove();if(zoomDialog===dialog)zoomDialog=parent?.isConnected?parent:null;if(libraryDialog===dialog)libraryDialog=null;scheduleAI();},{once:true});dialog.showModal();return dialog;
}
function choosePayment(cost,commit){
 const owner=game.pending?1-game.active:game.active,p=game.players[owner],initial=paymentPlan(p.mana,cost);
 if(!initial){error='Not enough mana.';render();return;}
 const content=node('div','tcg-payment'),inputs=new Map(),status=node('p','tcg-muted'),payButton=button('Pay & Continue',()=>{},'tcg-primary');
 content.append(formattedNode('p','tcg-payment-cost','Cost: '+manaCostParts(cost).join(' + ')),node('p','tcg-muted','Choose which mana to spend. Required elements are reserved; any color can pay the Colorless cost.'));
 const selected=()=>Object.fromEntries([...inputs].map(([color,input])=>[color,Number(input.value)]));
 function update(){const chosen=selected(),plan=paymentPlan(p.mana,cost,chosen),spent=Object.values(chosen).reduce((n,v)=>n+v,0),total=Object.values(cost).reduce((n,v)=>n+v,0);payButton.disabled=!plan;status.textContent=spent+' / '+total+' mana selected'+(plan?' · Ready to pay':' · Choose the exact cost');}
 for(const color of manaColors){if(!(p.mana[color]>0)&&!cost[color])continue;const row=node('label','tcg-payment-row'),input=node('input');input.type='number';input.step='1';input.min=String(color==='colorless'?0:cost[color]||0);input.max=String(p.mana[color]||0);input.value=String(initial.payment[color]||0);input.setAttribute('aria-label',color+' mana to spend');input.oninput=update;inputs.set(color,input);row.append(formattedNode('span','','['+color+']'),node('small','',String(p.mana[color]||0)+' available'),input);content.append(row);}
 content.append(status,payButton);const dialog=popup('Choose Mana',content,{parent:zoomDialog,closeOnly:true});
 payButton.onclick=()=>{const payment=selected();if(!paymentPlan(p.mana,cost,payment)){update();return;}commit(payment);if(dialog.isConnected)dialog.close();};update();
}
function inspect(card,{back=null,parent=null,extraActions=null}={}){
 const image=card.cloneNode(true);image.removeAttribute('role');image.removeAttribute('tabindex');image.removeAttribute('aria-label');image.querySelectorAll('.tcg-field-delta').forEach(n=>n.remove());image.classList.remove('tcg-move-source','tcg-move-target','tcg-movable','tcg-dragging','tcg-resting','tcg-field-card','tcg-passive-triggered');image.removeAttribute('style');image.classList.add('tcg-card-enlarged');fitCard(image);
 hydrateCardArt(image,{quality:'full'});
 image.querySelectorAll('button,select,.tcg-card-actions,.tcg-passive-flash,.tcg-equipment-underlay,.tcg-field-status,.tcg-skill-strip').forEach(n=>n.remove());
 const layout=node('div','tcg-inspect-layout'),actions=node('aside','tcg-inspect-actions');layout.append(image,actions);
 const d=cardDefinitions.get(card)||catalog[card.dataset.definitionId];image.querySelector('.maker-shell')?.replaceWith(cardImage(d,{immediate:true,quality:'full'}));if(back)actions.append(button('← Back',back,'tcg-inspection-back'));actions.append(node('p','tcg-eyebrow','CARD DETAILS'),node('h3','',d.name));if(extraActions)actions.append(extraActions(d));const costText=card.dataset.manaCost;if(costText){const costLine=node('p','tcg-detail-cost');formatText(costLine,costText);actions.append(costLine);}const identity=node('p','tcg-detail-identity');appendIdentity(identity,d);actions.append(identity);if(d.type==='character'){const elements=manaIdentity(d);actions.append(formattedNode('p','tcg-identity-note','Element identity: '+(elements.length?elements.map(e=>'['+e+']').join(' + '):'Colorless')));}else if(d.type==='skill')actions.append(formattedNode('p','tcg-identity-note',skillIdentityText(d)));const live=image.querySelector('.tcg-live-stats');if(live){live.classList.add('tcg-inspection-stats');actions.append(live);}const rulesText=node('div','tcg-detail-rules'),slots=appendCardRules(rulesText,d);actions.append(rulesText);
 const instance=cardInstances.get(card);let attachmentSlots=new Map();if(instance){const holder=node('div');mountStatus(holder,instance,game,false);const effects=holder.firstElementChild;if(effects){effects.classList.add('tcg-expanded-effects');if(live)live.after(effects);else identity.after(effects);}}if(instance&&d.type==='character'){const details=attachmentDetails(instance,{inspectItem:inspectAttachment,back:()=>inspect(card,{back})});actions.append(details.element);attachmentSlots=details.slots;}
 const controls=actionFactories.get(card)?.(),moves=[...card.children].filter(n=>n.matches('button,select,.tcg-card-actions'));let hasActions=!!extraActions||!!controls?.children.length||!!moves.length;
 if(controls){for(const section of [...controls.children]){const slot=(section.dataset.sourceUid===card.dataset.cardUid?slots:attachmentSlots.get(section.dataset.sourceUid))?.get(section.dataset.abilityId);if(!slot)continue;const legend=section.querySelector('legend');section.setAttribute('aria-label',legend?.textContent||'Activate effect');legend?.remove();section.querySelector('.tcg-ability-description')?.remove();section.querySelector('.tcg-ability-source')?.remove();section.classList.add('tcg-inline-controls');slot.append(section);}
  if(controls.children.length){const remainder=node('div','tcg-inspect-controls');remainder.append(controls);actions.append(remainder);}}
 if(moves.length){const other=node('div','tcg-inspect-controls');other.append(...moves);actions.append(other);}
 if(!hasActions)actions.append(node('p','tcg-muted','This card has no available actions in this view.'));
 const dialog=popup(d.name,layout,{showTitle:false,parent});
 dialog.addEventListener('close',()=>{unfitCard(image);for(const n of moves)card.append(n);},{once:true});
}
function inspectAttachment(item,back){inspect(cardView(definition(item)),{back});}
function cardView(d,instance=null,player=null,{onInspect=null,fit=true}={}){
 const c=node('article','tcg-card affinity-'+d.affinity+(instance?.leader?' tcg-leader-aura':'')+(d.type==='district'&&instance?.hp!==0?' tcg-district-aura':''));c.tabIndex=0;c.setAttribute('role','button');c.setAttribute('aria-label','Inspect '+d.name);c.title='Inspect '+d.name;c.dataset.definitionId=d.id;cardDefinitions.set(c,d);
 if(instance){c.dataset.cardUid=instance.uid;cardInstances.set(c,instance);}
 const costParts=Object.entries(d.cost||{}).filter(([,amount])=>amount>0).map(([affinity,amount])=>amount+' '+('['+affinity[0].toUpperCase()+affinity.slice(1)+']'));
 c.dataset.manaCost=(d.type==='equipment'?'Mana Equip Cost: ':'Mana Cast Cost: ')+(costParts.join(' + ')||'0');
 if(d.minion){c.classList.add('tcg-facedown-unit');const label=node('span','tcg-field-status');label.append(node('span','is-minion-kind',d.atk>0?'Facedown Minion · Ally':'Facedown Construct · Blocker'));c.append(cardBack(),label);}else{c.append(cardImage(d));if(fit)fitCard(c);}
 if(instance&&player){const live=node('div','tcg-live-stats');live.setAttribute('aria-label','Current combat statistics');const current=stats(player,instance);
 for(const [label,value,base]of [['HP',instance.hp,d.hp],...(d.type==='character'?[['ATK',current.atk,d.atk],['DEF',current.def,d.def],['INT',current.int,d.int]]:[['DEF',current.def,d.def]])]){if(value===undefined)continue;const item=node('span','live-'+label.toLowerCase());item.setAttribute('aria-label',label+' '+value);item.title=label+' '+value;item.append(node('small','',label),node('strong','',String(value)));if(label==='HP'&&shieldValue(instance)){const shield=node('em','tcg-health-shield','+'+shieldValue(instance));shield.setAttribute('aria-label',shieldValue(instance)+' Shield');item.append(shield);}if(label!=='HP'&&value!==base)item.append(node('em',value>base?'live-positive':'live-negative',(value>base?'+':'')+(value-base)));live.append(item);}c.append(live);
 }
 c.addEventListener('tcg-inspect',()=>onInspect?onInspect(c):inspect(c));
 c.addEventListener('click',e=>{if(!e.target.closest('button,select'))onInspect?onInspect(c):inspect(c);});c.addEventListener('keydown',e=>{if(e.target===c&&['Enter',' '].includes(e.key)){e.preventDefault();onInspect?onInspect(c):inspect(c);}});return c;
}
function rules(){const box=node('details','tcg-rules');box.append(node('summary','','How to play & prototype rulings'));const p=node('div');
 const lines=[
 'Local multiplayer shares one device: pass it only on the covered handoff screen. VS AI runs a local computer-controlled opponent using the same cards, mana costs and rules. Your hand stays private and your field stays at the bottom.',
 'Play at most one Location from hand each turn. Choose exactly 40 cards including your leader and starting district, with up to two of each. Select 39 cards including your leader; the chosen district is the 40th card. Place leader and district in play, leaving 38 cards, then draw seven. Your draw pile begins with 31 cards. The starting player skips their first automatic draw. Starting with the second player’s first turn, draw one card at the start of every turn. An empty deck simply skips the draw.',
 'Win with 12 active DP, or by defeating either the opposing leader or the opposing district. DP is the current total, not income accumulated each turn. A defeated leader does not return.',
 'At turn start, the living district produces 3 colorless mana. Active and destroyed locations produce their printed colored mana. New locations begin producing next turn. Unspent mana expires at the beginning of its owner’s next turn, before mana generation, effects, and the draw. A destroyed district stops producing mana and its governing effect ends.',
 'Required elements must be paid with matching mana. For Colorless costs, choose the colors and amounts in Choose Mana before paying. Equipment enters the armory free; its printed cost is paid when attaching it. Auto chooses moves and payments for you; against AI it stays on between turns until you stop it.',
 'Channeling rests a character instead of attacking. Avery creates Light mana and heals himself and an ally; while resting, each allied attack spends one Light to draw a card. Kaden builds sturdy facedown constructs with no ATK. Charged persists up to five stacks: a Water attack against a fully Charged recipient deals five bonus damage and clears those stacks. Mana remains available until its owner’s next turn.',
 'Characters can attack on the turn they enter play. Each character attacks once per turn: use an attached attack skill or an attack explicitly printed on the character. Characters and leaders have no default attack. Damage is attack minus DEF, with a minimum of zero. INT activates the skill conditions printed on cards.',
 'The defender freely chooses any surviving character, location, or district to receive each attack, including resting characters. There is no target priority.',
 'A skill may attach only to a character whose mana cost contains every colored element required by that skill. Free attachments follow the same rule. Colorless mana grants no colored identity. One weapon and one artifact per character. Skills have no attachment limit in this prototype. Defeated characters discard their skills and return equipment to the armory. Destroyed locations go to their owner’s discard pile and retain their mana production, but lose DP. Both discard piles are public, with the newest card face up.',
 'If Opening Redraw is enabled, each player may replace any number of opening cards once. Replacements are drawn before returned cards are shuffled back. The starting player still skips their first turn draw.',
 'Card values, district effects, locations, and ability adaptations are sample balance data for this prototype. No account progress or existing game inventory is changed. Restarting or reloading discards the match.'
 ];for(const line of lines)p.append(formattedNode('p','',line));box.append(p);return box;}
let releaseDeckMenu=()=>{};
let setupDraft=null,matchConfigs=null,matchOptions={mulligan:false,startingPlayer:0};
let aiTimer=0,automationRevision=0,lastMove=null,autoPlayers=new Set(),automationStates=new Map();
function cancelAI(){clearTimeout(aiTimer);aiTimer=0;automationRevision++;}
function aiNeedsAction(){return automatedPlayer(game,{ai:matchOptions.ai,autoPlayers})!==null;}
function autoControl(owner=matchOptions.ai?0:decisionOwner(game)){
 const enabled=autoPlayers.has(owner),b=button(enabled?'Auto: On · Stop':'Auto',()=>{if(autoPlayers.has(owner))autoPlayers.delete(owner);else autoPlayers.add(owner);render();},'tcg-auto');
 b.setAttribute('aria-pressed',String(enabled));b.title=matchOptions.ai?'Play your moves automatically across turns until stopped':'Play this turn automatically';return b;
}

function scheduleAI(){
 cancelAI();if(view==='covered'||!aiNeedsAction()||zoomDialog?.open)return;const current=game,ticket=automationRevision;
 aiTimer=setTimeout(async()=>{
  aiTimer=0;if(game!==current||!aiNeedsAction())return;
  const owner=decisionOwner(game);let state=automationStates.get(owner);
  if(!state||state.turn!==game.turn){state={turn:game.turn,steps:0,used:new Set()};automationStates.set(owner,state);}
  try{
   const action=state.steps>=64&&!game.pending&&game.phase!=='opening'?{kind:'end'}:chooseAIAction(game,{used:state.used});
   if(!action)throw Error('No legal automatic action is available.');
   const cue=describeMove(game,action,owner),faces=[...(action.previewFaces||[])];
   if(action.kind==='play')faces.push(catalog[game.players[owner].hand[action.index]]);
   if(action.kind==='ability')for(const id of Object.values(action.options?.choices||{}))if(catalog[id])faces.push(catalog[id]);
   if(faces.length)await prepareCardImages(faces.filter(d=>!d.minion));
   if(game!==current||automationRevision!==ticket||!aiNeedsAction())return;
   const previous=game.active;lastMove=cue;applyAIAction(game,action);if(action.key)state.used.add(action.key);state.steps++;
   if(!matchOptions.ai&&game.winner===null){
    if(action.kind==='end'){autoPlayers.delete(owner);handoff(game.active,'Your mana has refreshed.','play',previous);return;}
    if(game.pending){handoff(1-game.active,'Choose an attack recipient.','defend');return;}
    if(owner!==game.active){autoPlayers.delete(owner);handoff(game.active,'Attack resolved. Resume your turn.','play');return;}
   }
   view=game.pending&&(!matchOptions.ai||game.active===1)?'defend':'play';render();
   if(previous===1&&game.active===0&&!game.pending)announce(autoPlayers.has(0)?'Your turn · Auto is on':'Your turn');
  }catch(e){autoPlayers.delete(owner);error='Automatic play paused. Retry or continue manually.';view='play';render();cancelAI();const retry=button('Retry Auto',()=>{error='';render();});app.append(retry);}
 },game.phase==='opening'?350:game.turn===1&&!automationStates.get(decisionOwner(game))?3000:moveHoldMs);
}

function enterMenu(className){
 releaseDeckMenu();releaseDeckMenu=()=>{};
 cancelAI();resetEndTurn();releaseFieldMotion();releaseDrawMotion();releasePassiveMotion();closeZoom();releaseHands();releaseCardSizing();releaseCardImages(document);releasePlacements();releaseStatusHUD();
 document.body.classList.remove('tcg-match');document.body.classList.add('tcg-menu');root.classList.remove('tcg-private');app.className=className;app.replaceChildren();
}
function menuReturnButton(){const back=button('Go Back to Menu',()=>{});const reset=confirmTurn(back,()=>{game=null;modes();},{confirmation:'Confirm Go Back to Menu'});back.addEventListener('click',()=>back.closest('dialog')?.addEventListener('close',reset,{once:true}),{once:true});return back;}
function modes(){
 enterMenu('tcg-mode-screen');
 const heading=node('div','tcg-menu-heading');heading.append(node('p','tcg-eyebrow','PLAY'),node('h2','','Choose Your Mode'),node('p','tcg-muted','Your next duel starts here.'));
 const choices=node('div','tcg-mode-choices');
 for(const ai of [false,true]){
  const tile=button('',()=>setup(ai),'tcg-mode-choice');
  const emblem=node('span','tcg-mode-emblem');emblem.setAttribute('aria-hidden','true');emblem.append(cardBack(),cardBack(),node('span','tcg-mode-symbol',ai?'◇':'VS'));
  const copy=node('span','tcg-mode-copy');copy.append(node('span','tcg-mode-status',ai?'SOLO PLAY':'LOCAL MULTIPLAYER'),node('strong','',ai?'VS AI':'2 Player VS'),node('span','tcg-mode-description',ai?'Challenge a local AI opponent. No account required.':'Share a screen. Take turns. Keep your hand hidden.'));
  tile.append(emblem,copy,node('span','tcg-mode-arrow','Play →'));choices.append(tile);
 }
 const foot=node('div','tcg-mode-footer');foot.append(node('span','','40-Card Decks'),node('span','','12 DP to Win'),button('Card Library',()=>showLibrary(),'tcg-text-button'),button('How to Play',()=>popup('How to Play',rules()),'tcg-text-button'));
 const decks=savedDeckSection({storage:deckProfile,cardView,inspect,popup,releaseCardImages,unfitCard});
 releaseDeckMenu=decks.dispose;app.append(heading,choices,decks.element,foot);deckProfile.initialize();
}
function setup(ai=false){
 enterMenu('tcg-setup-screen');
 const heading=node('div','tcg-setup-heading'),intro=node('div');intro.append(node('p','tcg-eyebrow',ai?'VS AI':'2 PLAYER VS'),node('h2','','Prepare Your Duel'));
 const back=button('← Modes',()=>{setupDraft=configs.map(read=>read());modes();},'tcg-text-button');heading.append(back,intro,node('span','tcg-local-badge',ai?'Local AI':'Shared Screen'));app.append(heading);
 const form=node('form','tcg-setup'),configs=[],panels=[],tabs=[];
 const switcher=node('div','tcg-player-switcher');switcher.setAttribute('role','group');switcher.setAttribute('aria-label','Player setup');
 const choosePlayer=index=>{panels.forEach((panel,i)=>panel.classList.toggle('is-active',i===index));tabs.forEach((tab,i)=>tab.setAttribute('aria-pressed',String(i===index)));};
 if(!ai)form.append(switcher);
 for(let i=0;i<2;i++){
  const draft=setupDraft?.[i],panel=node('section','tcg-setup-player'+(i===0?' is-active':'')+(ai&&i===1?' tcg-ai-setup':'')),title=node('h3','',ai&&i===1?'AI Opponent':'Player '+(i+1));title.id='tcg-player-title-'+i;panel.id='tcg-player-setup-'+i;panel.setAttribute('aria-labelledby',title.id);
  const tab=button('Player '+(i+1),()=>choosePlayer(i));tab.setAttribute('aria-controls',panel.id);tab.setAttribute('aria-pressed',String(i===0));tabs.push(tab);switcher.append(tab);panels.push(panel);
  const panelHeading=node('div','tcg-player-heading');panelHeading.append(node('span','tcg-player-number',String(i+1).padStart(2,'0')),title);panel.append(panelHeading);
  const name=node('input');name.value=ai&&i===1?'Arcane Rival':draft?.name||'Player '+(i+1);name.maxLength=28;name.setAttribute('aria-label','Player '+(i+1)+' name');name.autocomplete='off';
  const picker=select([],'Player '+(i+1)+' deck'),preview=node('div','tcg-setup-preview'),summary=node('p','tcg-selected-deck-summary');
  let options=[],chosen=null;
  const paint=()=>{
   chosen=options.find(deck=>deck.id===picker.value)||options[0];if(!chosen)return;
   releaseCardImages(preview);for(const card of preview.children)unfitCard(card);
   preview.replaceChildren(cardView(catalog[chosen.leader]),cardView(catalog[chosen.district]));
   summary.textContent='40 cards · '+catalog[chosen.leader].name+' · '+catalog[chosen.district].name;
  };
  const fill=()=>{
   options=availableDecks(deckProfile);const previous=picker.value||draft?.deckId;
   picker.replaceChildren(...options.map(deck=>new Option(deck.name+(deck.preset?' · Preset':''),deck.id)));
   picker.value=options.some(deck=>deck.id===previous)?previous:options.find(deck=>deck.leader===(draft?.leader||(i?'kaden':'avery')))?.id||options[0]?.id;
   paint();
  };
  const fields=node('div','tcg-setup-fields');
  for(const [label,input]of [['Name',name],['Deck',picker]]){const field=node('label','tcg-field',label);field.append(input);fields.append(field);}
  picker.onchange=paint;fill();deckProfile.initialize().then(()=>{if(panel.isConnected)fill();});
  panel.append(fields,summary,preview);form.append(panel);
  configs.push(()=>({name:name.value,deckId:chosen.id,leader:chosen.leader,district:chosen.district,deck:[...chosen.deck]}));
 }
 const opening=node('input');opening.type='checkbox';opening.checked=matchOptions.mulligan;const openingLabel=node('label','tcg-opening-option');openingLabel.append(opening,node('span','','Opening Redraw'),node('small','','Each player may replace cards once.'));form.append(openingLabel);
 const footer=node('div','tcg-setup-footer'),status=node('p','tcg-error');status.setAttribute('role','alert');const start=node('button','tcg-primary','Begin Duel →');start.type='submit';footer.append(node('span','tcg-muted','Build and edit decks in Saved Decks on the mode menu.'),start);form.append(status,footer);
 form.onsubmit=e=>{e.preventDefault();try{const configsValue=configs.map(f=>f());for(const [i,c]of configsValue.entries()){const message=validateDeck(c.deck,c.leader);if(message){choosePlayer(i);throw Error(c.name+': '+message);}}setupDraft=configsValue;openDuelTab(configsValue,{mulligan:opening.checked,startingPlayer:0,ai});status.textContent='';}catch(e){status.textContent=e.message;}};
 app.append(form);
}
function openDuelTab(configs,options){
 const token=crypto.randomUUID(),key='tcg-duel-launch:'+token,url=new URL(location.href);url.searchParams.set('duel',token);
 const matchTab=window.open('about:blank','_blank');
 if(!matchTab)throw Error('Allow pop-ups for this site to open your duel in a new tab.');
 try{
  matchTab.sessionStorage.setItem(key,JSON.stringify({configs,options}));
  matchTab.opener=null;matchTab.location.replace(url.href);
 }catch(error){matchTab.close();throw Error('Unable to open the duel tab. Please try again.');}
}
function restoreDuelLaunch(){
 const url=new URL(location.href),token=url.searchParams.get('duel');if(!token)return false;
 const key='tcg-duel-launch:'+token,payload=sessionStorage.getItem(key);sessionStorage.removeItem(key);url.searchParams.delete('duel');history.replaceState(null,'',url.href);
 if(!payload)return false;
 try{const {configs,options}=JSON.parse(payload);beginDuel(configs,options);return true;}catch(error){game=null;return false;}
}
function beginDuel(configs,options){
 cancelAI();lastMove=null;autoPlayers=new Set();automationStates=new Map();matchConfigs=structuredClone(configs);matchOptions={...options};error='';clearPlacements();game=createGame(matchConfigs,Math.random,matchOptions);
 handoff(game.phase==='opening'?game.openingPlayer:game.active,game.phase==='opening'?'Review your opening hand privately.':'Your first turn awaits.',game.phase==='opening'?'opening':'play');
}
function openingHand(){
 app.className='tcg-opening-screen';const player=game.players[game.openingPlayer],selected=new Set(),grid=node('div','tcg-opening-cards'),finish=button('Keep Hand',()=>{
  resolveOpening(game,[...selected]);if(game.phase==='opening')handoff(game.openingPlayer,'Review your opening hand privately.','opening');else handoff(game.active,'Opening hands are settled. Your first turn awaits.','play');
 },'tcg-primary');
 app.append(node('p','tcg-eyebrow',player.name),node('h2','','Your Opening Hand'),node('p','tcg-muted','Choose any cards to replace once, or keep all seven. Returned cards are shuffled back after replacements are drawn.'));
 for(const [index,id]of player.hand.entries()){
  const c=cardView(catalog[id],null,null,{onInspect:card=>{if(selected.has(index))selected.delete(index);else selected.add(index);card.classList.toggle('is-selected',selected.has(index));card.setAttribute('aria-pressed',String(selected.has(index)));finish.textContent=selected.size?'Replace '+selected.size+' Card'+(selected.size===1?'':'s'):'Keep Hand';}});c.setAttribute('aria-pressed','false');c.setAttribute('aria-label','Replace '+catalog[id].name);grid.append(c);
 }
 app.append(grid,finish);
}
function showLibrary(state={}){
 const content=node('div','tcg-library'),list=node('div','tcg-library-grid'),count=node('p','tcg-muted');
 const filters=cardFilters(value=>{state=value;paint();},state);
 function paint(){releaseCardImages(list);for(const card of list.children)unfitCard(card);list.replaceChildren();const matches=matchingCards(Object.values(catalog),state);count.textContent=matches.length+' Cards';for(const d of matches)list.append(cardView(d,null,null,{fit:false,onInspect:card=>inspect(card,{parent:libraryDialog,back:()=>zoomDialog?.close()})}));if(!matches.length)list.append(node('p','tcg-muted','No cards match your filters.'));}
 content.append(filters.bar,count,list);paint();libraryDialog=popup('Card Library',content,{closeOnly:true});
}
function handoff(player,message,next,previousPlayer=null){
 if(matchOptions.ai){view=next==='defend'&&player===0?'defend':'play';render();return;}
 cancelAI();resetEndTurn();releaseFieldMotion();releaseDrawMotion();releasePassiveMotion();closeZoom();releaseHands();releaseCardSizing();releaseCardImages(document);releasePlacements();releaseStatusHUD();turnControlsOpen=false;document.body.classList.remove('tcg-menu');document.body.classList.add('tcg-match');view='covered';app.className='tcg-covered';app.replaceChildren();root.classList.add('tcg-private');
 const cover=node('section','tcg-handoff');cover.setAttribute('aria-label','Private player handoff');
 const recipient=game.players[player].name;
 if(previousPlayer!==null)cover.append(node('p','tcg-handoff-ended','Turn complete'));
 cover.append(node('p','tcg-eyebrow','PASS THE DEVICE TO'),node('h2','tcg-handoff-player',recipient),node('p','tcg-handoff-phase',next==='opening'?'Review your opening hand':next==='defend'?'Your response · Choose a target':previousPlayer!==null?'Your turn · Turn '+game.turn:game.pending?'Respond to the attack':'Continue your turn'),node('p','',message),node('p','tcg-muted','Both hands are hidden. Pass the device now, then let the named player reveal.'));
 const label=next==='opening'?'Reveal My Hand':next==='defend'?'Choose a Target':'Start My Turn';
 const reveal=button('Preparing cards…',()=>{root.classList.remove('tcg-private');view=next;render();},'tcg-primary');reveal.disabled=true;cover.append(reveal);app.append(cover);
 const visible=[...game.players.flatMap(p=>[p.district,...p.characters,...p.locations,...p.armory]),...game.players[player].characters.flatMap(c=>[...c.skills,...c.equipment])];
 const definitions=[...visible.map(definition),...game.players[player].hand.map(id=>catalog[id])];
 prepareCardImages(definitions).then(()=>{if(!reveal.isConnected)return;reveal.disabled=false;reveal.textContent=label;reveal.focus({preventScroll:true});});
}
function area(title,items,renderer){const section=node('section','tcg-area');section.append(node('h3','tcg-area-title',title));const row=node('div','tcg-card-row');if(!items.length)row.append(node('p','tcg-empty','None in play'));for(const item of items)row.append(renderer(item));section.append(row);return section;}
function cardBack(){const back=node('span','tcg-card-back');back.setAttribute('aria-hidden','true');return back;}
function showBattleLog(){
 const content=node('div','tcg-battle-log');content.append(node('p','tcg-muted','Latest turn first · Actions in play order'));
 for(const turn of logTurns(game.log)){
  const section=node('section','tcg-log-turn'),heading=node('h3','',turn.turn?'Turn '+turn.turn+' · '+game.players[turn.active].name:'Opening Hands'),list=node('ol','tcg-log');
  heading.id='tcg-log-turn-'+turn.turn;section.setAttribute('aria-labelledby',heading.id);
  for(const entry of turn.entries){const line=node('li','tcg-log-entry');line.dataset.eventType=entry.type;line.style.setProperty('--log-depth',Math.min(entry.depth||0,4));if(entry.depth)line.classList.add('is-reaction');formatText(line,entry.message);list.append(line);}
  section.append(heading,list);content.append(section);
 }
 popup('Battle Log',content);
}
function showMana(player){
 const content=node('div','tcg-mana-inspection');
 for(const color of ['colorless','light','shadow','fire','water','wind','earth']){const row=node('div',(player.mana[color]||0)>0?'has-mana':'is-empty'),image=node('img');image.src=color==='colorless'?'/webpages/apps/tcg/shared/mana-colorless.svg':'/images/mlg-assets/Characters/c-roles/'+color+'.svg';image.alt='';row.append(image,node('span','',color[0].toUpperCase()+color.slice(1)),node('strong','',String(player.mana[color]||0)));content.append(row);}
 content.append(node('p','tcg-muted','Expires at the start of '+player.name+'’s next turn.'));popup(player.name+' · Mana',content);
}
function opponentHand(count,player){
 const hand=node('div','tcg-opponent-hand'),fan=node('span','tcg-concealed-fan');hand.setAttribute('aria-label','Opponent hand: '+count+' cards, facedown');fan.setAttribute('aria-hidden','true');fan.style.setProperty('--back-step',Math.min(14,150/Math.max(1,count-1))+'px');
 const step=Math.min(14,150/Math.max(1,count-1));fan.style.setProperty('--back-width',(30+step*Math.max(0,count-1))+'px');
 for(let i=0;i<count;i++){const back=cardBack(),pose=fanPose(i,count);back.style.setProperty('--back-x',((i-(count-1)/2)*step)+'px');back.style.setProperty('--back-angle',pose.angle+'deg');back.style.setProperty('--back-y',(pose.drop*6)+'px');fan.append(back);}const mana=button('',()=>showMana(player),'tcg-opponent-mana');mana.setAttribute('aria-label','View '+player.name+' Mana');mana.title='View Opponent Mana';const icon=node('img');icon.src='/webpages/apps/tcg/shared/mana-colorless.svg';icon.alt='';mana.append(icon);hand.append(mana,fan,node('span','tcg-hand-count',count+' cards'));return hand;
}
function showDiscard(player){
 const content=node('div','tcg-discard-content'),cards=node('div','tcg-discard-browser');content.append(node('p','tcg-muted','Public to both players · Newest first'));
 if(!player.discard.length)cards.append(node('p','tcg-muted','No discarded cards yet.'));
 else for(const id of [...player.discard].reverse())cards.append(cardView(catalog[id],null,null,{onInspect:card=>inspect(card,{back:()=>showDiscard(player)})}));
 content.append(cards);popup(player.name+' · Discard · '+player.discard.length,content);
}
function pileLabel(title,count){const label=node('span','tcg-pile-label');label.append(node('span','',title),node('strong','',String(count)));return label;}
function piles(player){
 const tray=node('aside','tcg-piles');tray.setAttribute('aria-label',player.name+' deck and discard');
 const deck=button('',()=>{const content=node('div','tcg-pile-info');content.append(node('p','',player.deck.length+' cards remain in this draw pile.'),node('p','tcg-muted','One card is drawn automatically at the start of each turn, except the starting player’s very first turn. Card effects can also draw cards. The deck order stays hidden.'));popup('Draw Pile',content);},'tcg-pile tcg-deck-pile');
 deck.setAttribute('aria-label',player.name+' draw pile: '+player.deck.length+' cards');deck.append(cardBack(),pileLabel('Deck',player.deck.length));
 if(!player.deck.length)deck.classList.add('tcg-pile-empty');
 tray.append(deck,discardPile(player));return tray;
}
function discardPile(player,{showOwner=false}={}){
 const discard=button('',()=>showDiscard(player),'tcg-pile tcg-discard-pile');discard.setAttribute('aria-label',player.name+' discard: '+player.discard.length+' cards. View discard');
 const slot=node('span','tcg-discard-slot');
 if(player.discard.length){slot.append(cardImage(catalog[player.discard.at(-1)]));fitCard(slot);}else slot.append(node('span','tcg-discard-mark','◇'));
 if(showOwner)discard.append(node('span','tcg-pile-owner',player.name));discard.append(slot,pileLabel('Discard',player.discard.length));return discard;
}
function publicDiscardLinks(){const links=node('div','tcg-public-discards');for(const player of game.players)links.append(button(player.name+' Discard · '+player.discard.length,()=>showDiscard(player)));return links;}

function board(player,interactive,{own=interactive}={}){const section=node('section','tcg-board '+(own?'tcg-board-active':'tcg-board-opponent'));section.setAttribute('aria-label',player.name+' field');const points=formattedNode('strong','tcg-dp',dp(player)+' DP');points.setAttribute('aria-label',player.name+': '+dp(player)+' district points');section.append(points);if(!own)section.append(opponentHand(player.hand.length,player));
 section.append(area('District & locations',[player.district,...player.locations],c=>{const card=cardView(definition(c),c,player);if(!c.hp)card.classList.add('tcg-defeated');mountStatus(card,c,game,interactive);if(interactive&&c.hp&&cardAbilities(definition(c)).length)actionFactories.set(card,()=>{const actions=node('div','tcg-card-actions');appendAbilities(actions,player,c);return actions;});card.dataset.cardUid=c.uid;return card;}));
 if(player.ruins.length)section.append(node('p','tcg-ruins','Retained mana sources: '+player.ruins.map(c=>definition(c).name).join(', ')));
 section.append(area('Characters',player.characters,c=>{
  const d=definition(c),card=cardView(d,c,player);
  if(c.rested)card.classList.add('tcg-resting');mountStatus(card,c,game,interactive);mountAttachments(card,c,{inspectItem:inspectAttachment,inspectCharacter:()=>inspect(card)});
  if(interactive)actionFactories.set(card,()=>{const actions=node('div','tcg-card-actions');for(const printed of d.attacks||[]){
    const count=printed.maxTargets>1?select(Array.from({length:printed.maxTargets},(_,i)=>[String(i+1),String(i+1)]),'Number of recipients'):null;if(count)count.value=String(printed.maxTargets);
    const hit=button('Attack - '+attackPower(player,c,printed)+' dmg',()=>{try{attack(game,c.uid,'card:'+printed.id,{targetCount:Number(count?.value||1)});handoff(1-game.active,'Choose a recipient for '+printed.name+'.','defend');}catch(e){error=e.message;render();}});hit.disabled=c.attacked||(c.statuses||[]).some(s=>s.id==='frozen');
    const section=actionSection('Attack',node('p','tcg-ability-source',printed.name),...(count?[actionField('Recipients',count)]:[]),hit);hit.classList.add('tcg-attack-button');section.dataset.sourceUid=c.uid;section.dataset.abilityId='@printed-'+printed.id;actions.append(section);
   }
   appendAbilities(actions,player,c);
   for(const item of [...c.skills,...c.equipment])appendAbilities(actions,player,item,c);
   for(const s of c.skills){const count=definition(s).maxTargets>1?select(Array.from({length:definition(s).maxTargets},(_,i)=>[String(i+1),String(i+1)]),'Number of skill recipients'):null;if(count)count.value=String(definition(s).maxTargets);const hit=button('Attack - '+attackPower(player,c,definition(s))+' dmg',()=>{try{attack(game,c.uid,s.uid,{targetCount:Number(count?.value||1)});handoff(1-game.active,'Choose a recipient for '+definition(s).name+'.','defend');}catch(e){error=e.message;render();}});hit.disabled=c.attacked||(c.statuses||[]).some(s=>s.id==='frozen');const section=actionSection('Attack',node('p','tcg-ability-source',definition(s).name),...(count?[actionField('Recipients',count)]:[]),hit);hit.classList.add('tcg-attack-button');section.dataset.sourceUid=s.uid;section.dataset.abilityId='@attack';actions.append(section);}return actions;
  });card.dataset.cardUid=c.uid;return card;
 }));
 const field=node('div','tcg-free-field');field.setAttribute('aria-label',player.name+' battlefield');
 const fieldCards=[...section.querySelectorAll('.tcg-card')];
 for(const [i,card]of fieldCards.entries()){stageFieldCard(game,card,card.dataset.cardUid);field.append(card);movable(card,card.dataset.cardUid,{index:i,total:fieldCards.length,enabled:interactive,invertY:!interactive});}
 for(const area of [...section.querySelectorAll('.tcg-area')])area.remove();section.append(field,piles(player));for(const card of fieldCards){const label=card.querySelector(':scope>.tcg-field-status');if(label)pinStatus(card,label);}for(const corner of ['tl','tr','bl','br']){const ornament=node('span','tcg-field-embroidery '+corner);ornament.setAttribute('aria-hidden','true');section.append(ornament);}return section;}
function render(){if(!game){modes();return;}if(view==='covered')return;cancelAI();resetEndTurn();releaseFieldMotion();releaseDrawMotion();releasePassiveMotion();closeZoom();releaseHands();releaseCardSizing();releaseCardImages(document);releasePlacements();releaseStatusHUD();document.body.classList.remove('tcg-menu');document.body.classList.add('tcg-match');app.className='tcg-table';app.replaceChildren();
 if(game.phase==='opening'){if(aiNeedsAction()){app.className='tcg-covered';const cover=node('section','tcg-handoff');cover.append(node('h2','','Opponent is choosing an opening hand…'));app.append(cover);scheduleAI();}else openingHand();return;}
 if(game.winner!==null){app.className='tcg-covered';const win=node('section','tcg-handoff');win.append(node('p','tcg-eyebrow','DUEL COMPLETE'),node('h2','',game.players[game.winner].name+' wins!'),node('p','',game.log.at(-1)?.message),button('Rematch · Switch First Player',()=>beginDuel(matchConfigs,{...matchOptions,startingPlayer:1-game.startingPlayer}),'tcg-primary'),button('Battle Log',showBattleLog),button('New duel',()=>{game=null;modes();},'tcg-primary'));const discards=node('div','tcg-result-discards');for(const player of game.players)discards.append(discardPile(player,{showOwner:true}));win.append(discards);app.append(win);return;}
 if(view==='defend'){app.className='tcg-defense';app.append(autoControl(1-game.active));
  const defender=game.players[1-game.active],p=game.pending;app.append(node('h2','',defender.name+' · Choose an attack recipient'),formattedNode('p','tcg-incoming-attack',p.name+' uses '+p.skill+' · '+p.power+' damage before defense'+(p.remaining>1?' · '+p.remaining+' recipients remaining':'')+(p.pierce?' · Ignores DEF':'')));
  app.append(node('p','tcg-muted','Choose any surviving character, location, or district to receive this attack.'),publicDiscardLinks(),area('Available targets',legalTargets(game),c=>{const card=cardView(definition(c),c,defender),damage=damagePreview(game,c);card.append(button('Receive '+damage+' damage',()=>{defend(game,c.uid);if(game.winner!==null){view='play';render();}else if(game.pending){view='defend';render();}else handoff(game.active,'Attack resolved. Resume your turn.','play');},'tcg-primary'));if(definition(c).type==='character'&&defender.characters.some(a=>a.uid!==c.uid&&a.rested&&definition(a).allyBlockDraw)&&pay(defender.mana,{light:1},false))card.append(actionButton('Block & Draw',payment=>{defend(game,c.uid,{drawOnBlock:true,payment});if(game.winner!==null){view='play';render();}else if(game.pending){view='defend';render();}else handoff(game.active,'Attack resolved. Resume your turn.','play');},{cost:{light:1}}));return card;}));if(aiNeedsAction())scheduleAI();showPassiveTriggers(game,app);return;
 }
 const ownIndex=matchOptions.ai?0:game.active,p=game.players[ownIndex],canAct=ownIndex===game.active&&!game.pending,toolbar=node('div','tcg-toolbar');toolbar.append(node('div','',game.players[game.active].name+' · Turn '+game.turn));app.append(toolbar);
 const turnPanel=node('div','tcg-turn-panel'+(turnControlsOpen?' is-open':'')),turnActions=node('div','tcg-turn-actions');turnActions.id='tcg-turn-actions';
 const turnToggle=button('‹',()=>{resetEndTurn();turnControlsOpen=!turnControlsOpen;turnPanel.classList.toggle('is-open',turnControlsOpen);turnToggle.setAttribute('aria-expanded',String(turnControlsOpen));turnToggle.setAttribute('aria-label',turnControlsOpen?'Hide turn controls':'Show turn controls');},'tcg-turn-toggle');turnToggle.setAttribute('aria-controls',turnActions.id);turnToggle.setAttribute('aria-expanded',String(turnControlsOpen));turnToggle.setAttribute('aria-label',turnControlsOpen?'Hide turn controls':'Show turn controls');
 const endButton=button('End Turn →',()=>{},'tcg-primary');resetEndTurn=confirmTurn(endButton,()=>{const previousPlayer=game.active;endTurn(game);if(game.winner!==null)render();else handoff(game.active,'Your mana has refreshed. Your hand is private.','play',previousPlayer);},{confirmation:'Confirm End Turn →'});
 endButton.disabled=!canAct;turnActions.append(endButton,button('Menu',()=>{const menu=node('div','tcg-game-menu');menu.append(button('Rules',()=>popup('How to play',rules())),button('Battle Log',showBattleLog),menuReturnButton());popup('Duel menu',menu);}));turnPanel.append(turnToggle,turnActions);app.append(turnPanel);
 turnPanel.addEventListener('keydown',e=>{if(e.key==='Escape'&&turnControlsOpen){e.preventDefault();resetEndTurn();turnControlsOpen=false;turnPanel.classList.remove('is-open');turnToggle.setAttribute('aria-expanded','false');turnToggle.setAttribute('aria-label','Show turn controls');turnToggle.focus({preventScroll:true});}});
 const mana=node('aside','tcg-mana');mana.setAttribute('aria-label','Available mana');mana.append(node('span','','MANA'));for(const color of ['colorless','light','shadow','fire','water','wind','earth']){const orb=node('span','mana-'+color);orb.classList.add((p.mana[color]||0)>0?'has-mana':'is-empty');orb.title=color+' mana';orb.setAttribute('aria-label',(p.mana[color]||0)+' '+color+' mana');orb.append(node('strong','',String(p.mana[color]||0)));const image=node('img');image.src=color==='colorless'?'/webpages/apps/tcg/shared/mana-colorless.svg':'/images/mlg-assets/Characters/c-roles/'+color+'.svg';image.alt=color;orb.append(image);mana.append(orb);}app.append(mana);
 if(error){const message=node('p','tcg-error',error);message.setAttribute('role','alert');app.append(message);}
 app.append(board(game.players[1-ownIndex],false),board(p,canAct,{own:true}));
 const armory=area('Armory',p.armory,item=>{const d=definition(item),card=cardView(d);actionFactories.set(card,()=>{if(!canAct)return node('div');const target=select(p.characters.map(c=>[c.uid,definition(c).name]),'Equip '+d.name+' to'),actions=node('div','tcg-card-actions');actions.append(actionSection('Equip '+d.subtype,actionField('Equip to',target),actionButton('Equip',payment=>execute(()=>equip(game,item.uid,target.value,{payment})),d)));return actions;});return card;});
 const hand=area('Your private hand',[],()=>{});hand.querySelector('.tcg-card-row').replaceChildren();
 p.hand.forEach((id,index)=>{const d=catalog[id],card=cardView(d);actionFactories.set(card,()=>{
  if(!canAct)return node('div');
  const target=d.type==='skill'?select(p.characters.filter(c=>canAttachSkill(d,definition(c))).map(c=>[c.uid,definition(c).name]),'Attach '+d.name+' to'):null,sacrifice=d.summonRequirement?select(summonCandidates(game,id).map(c=>[c.uid,definition(c).name+' · '+stats(p,c).atk+' ATK'+(c.leader?' · Leader':'')]),'Summon sacrifice'):null;
  const cast=actionButton(d.type==='equipment'?'Place in Armory':d.type==='skill'?'Attach':'Play',payment=>execute(()=>play(game,index,target?.value,{payment,sacrificeUid:sacrifice?.value||''})),d.type==='equipment'?{}:d);
  cast.disabled=d.type==='location'&&p.locationPlayedTurn===game.turn||d.type!=='equipment'&&!pay(p.mana,d.cost,false)||d.type==='skill'&&!target.options.length||!!sacrifice&&!sacrifice.options.length;
  const actions=node('div','tcg-card-actions'),section=actionSection(d.type==='skill'?'Attach Skill':d.type==='equipment'?'Store Equipment':'Play Card',...(target?[actionField('Attach to',target)]:[]),...(sacrifice?[actionField('Discard Character to Summon',sacrifice)]:[]));
  if(sacrifice){const note=node('p','tcg-summon-warning');const update=()=>note.textContent=p.characters.find(c=>c.uid===sacrifice.value)?.leader?'Sacrificing your leader loses the match.':'';sacrifice.onchange=update;update();section.append(note);}if(d.type==='skill')section.append(formattedNode('p','tcg-identity-note',skillIdentityText(d)+(target.options.length?'':' No matching character is in play.')));section.append(cast);actions.append(section);
  for(const {source,host,ability}of attachmentChoices(game,d)){const free=effectSection(ability,definition(host).name);free.append(actionButton('Activate',payment=>execute(()=>activateAbility(game,source.uid,ability.id,{handIndex:index,payment})),ability));actions.append(free);}return actions;
 });hand.querySelector('.tcg-card-row').append(card);});
 const dock=node('section','tcg-dock'),tabs=node('div','tcg-dock-tabs');
 const handTab=button('Hand · '+p.hand.length,()=>{hand.hidden=false;armory.hidden=true;handTab.setAttribute('aria-pressed','true');armoryTab.setAttribute('aria-pressed','false');animateDraws(p,hand.querySelector('.tcg-card-row'),app.querySelector('.tcg-board-active .tcg-deck-pile'));});
 const armoryTab=button('Armory · '+p.armory.length,()=>{hand.hidden=true;armory.hidden=false;handTab.setAttribute('aria-pressed','false');armoryTab.setAttribute('aria-pressed','true');});
 handTab.setAttribute('aria-pressed','true');armoryTab.setAttribute('aria-pressed','false');armory.hidden=true;tabs.setAttribute('aria-label','Card tray');tabs.append(handTab,armoryTab);const sideControls=node('aside','tcg-side-controls');sideControls.setAttribute('aria-label','Card tray controls');sideControls.append(tabs,autoControl());dock.append(sideControls,hand,armory);app.append(dock);
 for(const tray of [hand,armory])fanHand(tray.querySelector('.tcg-card-row'));
 animateDraws(p,hand.querySelector('.tcg-card-row'),app.querySelector('.tcg-board-active .tcg-deck-pile'));
 animateDraws(game.players[1-ownIndex],app.querySelector('.tcg-concealed-fan'),app.querySelector('.tcg-board-opponent .tcg-deck-pile'),{concealed:true});
 flushPlacements();animateField(game,app);
 if(lastMove){const note=node('p','tcg-move-explanation',lastMove.text);note.setAttribute('role','status');app.append(note);for(const card of app.querySelectorAll('.tcg-free-field>[data-card-uid]')){if(card.dataset.cardUid===lastMove.sourceUid)card.classList.add('tcg-move-source');if(card.dataset.cardUid===lastMove.targetUid)card.classList.add('tcg-move-target');}}
 if(aiNeedsAction()){const notice=node('p','tcg-ai-notice',decisionOwner(game)===0?'Auto is playing your moves…':game.pending?'Opponent is choosing a defender…':'Opponent is considering the next move…');notice.setAttribute('role','status');app.append(notice);scheduleAI();}
 showPassiveTriggers(game,app);
}
if(!restoreDuelLaunch())modes();
