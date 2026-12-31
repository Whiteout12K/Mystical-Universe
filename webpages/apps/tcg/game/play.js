import {discardCostText} from '../shared/ability-costs.js';
import {applyCardLibrary,cardLibraryRevision} from '../shared/card-library.js';
import {renderEffectDescription} from '../shared/effect-description.js';
import {nameCase,bracketCase} from '../shared/name-case.js';
import {setEffectContext} from '../shared/effect-glossary.js';
import {additionalCostText} from '../shared/additional-costs.js';
import {awakeningState} from '../shared/awakening-state.js';
import {resonanceBonus} from '../shared/advanced-elements.js';
import {createCardBack as cardBack} from '../shared/card-back.js';
import {feedbackView} from './features/match-feedback.js';
import {effectDetails,bindEffectGlossary} from './effect-details.js';
import {mountMatchControls,controlIcon} from './interface-controls.js';
import {isSpell,isAttackSkill,skillHasAttack} from '../shared/spells.js';
import {hasStatus,statusPrevents} from '../shared/status-codex.js';
import {attackPhaseText} from './battle-feedback.js';
import {setOnlineEngine} from './online/engine-bridge.js';
import {OnlineClient,roomAPI,rememberRoom,rememberedRoom} from './online/client.js';
import {onlineDeckForm} from './online/deck-form.js';
import {normalizeRoomCode,supportedRoomCode,displayRoomCode} from './online/protocol.js';
import {el as node,button} from '../shared/dom.js';
import {elements} from '../shared/elements.js';
let online=null,onlineView=null,onlineRevision=-1,onlineStatus='Connecting…';
import {defaultChoice,choicesReady,needsManaChoice} from './features/action-flow.js';
import {inspectDeck} from './features/deck-insights.js';
import {readSettings,writeSettings,aiLevels} from './features/settings.js';
import {handAvailability,fieldAvailability,suggestedPayment,attackForecast} from './features/action-guidance.js';
import {installCardKeyboard} from './features/keyboard.js';
import {createMatchSession} from './features/match-session.js';
import {recordBalance} from './features/balance.js';
import {practiceConfigs,preparePractice,practiceScenarios} from './features/practice.js';
import {campaignLaunch,campaignScreen,missionBrief,missionFor,prepareCampaign,recordCampaign,lessonProgress,updateCampaign} from './features/campaign.js';
import {replayViewer} from './features/replay.js';
import {featurePanels} from './features/panels.js';
import {explainAIAction} from './features/ai-explanations.js';
import {listenForDuelReturn,returnFromDuel,safeLobbyURL,lobbyPath} from './navigation.js';
import {eventText} from './event-text.js';
import {describeMove,moveHoldMs} from './move-cues.js';
import {decisionOwner,automatedPlayer} from './automation.js';
import {manaColors,paymentPlan} from '../shared/mana-payment.js';
import {chooseAIAction,applyAIAction,wrapUpAction} from './ai.js';
import {animateField,releaseFieldMotion,fieldDepartures} from './field-motion.js';
import {deckProfile} from './deck-profile.js';
import {savedDeckSection} from './saved-decks.js';
import {cardImage,releaseCardImages} from '../shared/card-image.js';
import {canAttachSkill,manaIdentity,skillIdentityText} from '../shared/mana-identity.js';
import {fanPose} from './card-layout.js';
import {movable,unmount,clearPlacements,releasePlacements,flushPlacements,arrangeField,announce} from './table-motion.js';
import {fanHand,releaseHands} from './hand-fan.js';
import {fitCard,unfitCard,releaseCardSizing,refitCards,unfitCards,cardFace} from '../shared/card-face.js';
import {confirmTurn} from './turn-confirm.js';
import {animateDraws,releaseDrawMotion} from './draw-motion.js';
import {showPassiveTriggers,releasePassiveMotion} from './passive-motion.js';
import {logTurns} from './battle-log.js';
import {logCardState} from './log-card-state.js';
import {effectText} from '../shared/effect-text.js';
import {howToPlay} from './how-to-play.js';
import {formatText,appendCardRules,appendIdentity,formatParagraphs,appendReactionRules,clearFormatCache} from '../shared/formatter.js';
import {shieldValue,modifierStats} from '../shared/modifiers.js';
import {cardAbilities,attachmentAbility,triggerLabel,abilityText,manaCostParts} from '../shared/abilities.js';
import {cards,districts,catalog,deckPresets} from '../shared/cards.js';
import {cardFilters} from './deck-menu.js';
import {matchingCards,availableDecks} from './deck-tools.js';
import {releaseStatusHUD,pinStatus,pinPoints,scheduleStatusHUD,repinStatus,unpinStatus} from './status-hud.js';
import {mountAttachments,mountStatus,attachmentDetails} from './attachments.js';
import {characterAttacks,targetedAttackTargets,statBreakdown,attackElement,createGame,restoreGame,validateDeck,definition,dp,stats,attackPower,pay,reactionDetails,refreshReactions,activateReaction as engineActivateReaction,play as enginePlay,equip as engineEquip,attack as engineAttack,defend,rollCritical,resolveAreaAttack,discardSpell as engineDiscardSpell,legalTargets,defenseOptions,blockCost,endTurn,activateAbility as engineActivateAbility,abilityState,attachmentChoices,resolveOpening,abilityTargets,abilityChoices,summonCandidates,damagePreview,attackImpactPreview,statusLabels} from './online/engine-bridge.js';
const app=document.querySelector('#tcg-app'),root=document.querySelector('#tcg-root'),embeddedLobby=!!document.querySelector('[data-tcg-play]');let duelToken='',duelReturnTo=lobbyPath;let game=null,view='play',error='';
const actionFactories=new WeakMap(),cardInstances=new WeakMap(),cardDefinitions=new WeakMap();
// Keep the mobile arrow attached to the tray controls as their height changes.

let resetEndTurn=()=>{},keyboardCardSerial=0;
document.addEventListener('visibilitychange',()=>{if(document.hidden)resetEndTurn();});

const formattedNode=(tag,cls,text)=>{const n=node(tag,cls);formatText(n,text);return n;};

function plannedPayment(player,cost){
 return paymentPlan(player.mana,cost,suggestedPayment(player,cost,settings));
}
function manaPreview(pool,plan){
 if(!plan)return 'Not enough mana';
 return manaColors.filter(color=>plan.payment[color]>0).map(color=>
  pool[color]+' ['+nameCase(color)+'] → '+plan.remaining[color]+' left').join(' · ');
}
function costPreview(control,cost,owner=game.active){
 control.querySelector(':scope > .tcg-mana-preview')?.remove();
 if(!needsManaChoice(cost)){control.removeAttribute('aria-description');return;}
 const player=game.players[owner],text=manaPreview(player.mana,plannedPayment(player,cost));
 control.setAttribute('aria-description',text);
 const balance=formattedNode('span','tcg-mana-preview',text);balance.setAttribute('aria-hidden','true');
 control.append(balance);
}
function blockLabel(option){return option.forced?'Take hit':option.cost?'Block · '+option.cost+' [Colorless]':'Block · Free';}
const blockShieldSpent=option=>online?option.shieldSpent||0:attackImpactPreview(game,option.card).shieldSpent;
function reviewBlock(option,commit){
 const unit=option.card,damage=damagePreview(game,unit),shieldSpent=blockShieldSpent(option),content=node('div','tcg-action-review');
 const confirm=button(option.forced?'Take Hit':'Confirm Block',commit,'tcg-primary');
 costPreview(confirm,{colorless:option.cost},1-game.active);
 content.append(formattedNode('h3','',definition(unit).name),formattedNode('p','',unit.hp+' HP → '+Math.max(0,unit.hp-damage)+' HP after this hit'),
  formattedNode('p','tcg-muted',option.forced?'This card receives the hit.':blockLabel(option)),
  ...(shieldSpent?[formattedNode('p','tcg-muted','Shield absorbs '+shieldSpent+' damage.')]:[]),
  ...(!option.forced&&unit.hp>damage?[formattedNode('p','tcg-muted','This card’s next block this turn costs '+(option.cost+1)+' [Colorless].')]:[]),
  button('← Back',()=>dialog.close(),'tcg-small-action'),confirm);
 const dialog=popup(option.forced?'Incoming Hit':'Choose Blocker',content,{parent:zoomDialog,closeOnly:true});
}
function actionButton(label,fn,definition={},cls='',owner=game.active){
 const b=button(label,()=>{
  if(b.beforeAction&&!b.beforeAction())return;
  if(needsManaChoice(definition.cost))choosePayment(definition.cost,fn,owner,{context:b,label,extraCostText:[additionalCostText(definition),discardCostText(definition)].filter(Boolean).join(' · ')});
  else fn(null);
 },cls),parts=manaCostParts(definition.cost);
 if(parts.length){const price=node('span','tcg-button-cost');formatText(price,parts.join(' + '));b.append(document.createTextNode(' · '),price);}
 costPreview(b,definition.cost,owner);return b;
}
function targetedAttackFeedback(after){
 const declaration=game.log.findLast(e=>e.id>after&&e.type==='Attack'&&e.targetUid);
 if(!declaration)return null;
 const {sourceUid,targetUid}=declaration;
 const damage=game.log.findLast(e=>e.id>declaration.id&&e.type==='Damage'&&e.sourceUid===targetUid);
 const crit=game.log.find(e=>e.id>declaration.id&&e.type==='Crit'&&e.sourceUid===sourceUid);
 return {sourceUid,targetUid,text:[crit?.message,damage?.message||declaration.message].filter(Boolean).join(' ')};
}
async function previewAttack(uid,attackId,count=1,overcharge=false,parent=zoomDialog){
 const revision=online?.room?.revision,match=game;
 const attacker=findUnit(uid)?.card,attackData=characterAttacks(attacker).find(o=>o.id===attackId)?.d;
 const current=()=>game===match&&(!online||online.room?.revision===revision)&&(!parent||parent.open);
 if(!attackData)return;
 try{
  const forecast=online?await online.preview(uid,attackId,count,{overcharge},revision):attackForecast(game,uid,attackId,count,{overcharge});
  if(!current())return;
  const {targeted}=forecast,element=attackElement(attacker,attackData);
  const content=node('div','tcg-attack-preview'),targets=node('div',targeted?'tcg-library-grid tcg-card-picker-grid':'tcg-forecast-targets');
  content.append(formattedNode('h3','',attackData.name+' · '+(forecast.variable?'Target-based damage':forecast.power+' '+(element?element+' ':'')+'ATK')),node('p','tcg-muted',forecast.notice));
  if(forecast.onHit?.length)content.append(formattedNode('p','tcg-forecast-on-hit','After dealing damage: '+forecast.onHit.join(' ')));
  content.append(targets);
  let dialog;
  const cost={...(attackData.attackCost||{})};
  if(attackData.overcharge){
   const chargedCost={...cost};
   for(const [key,value] of Object.entries(attackData.overcharge.cost))chargedCost[key]=(chargedCost[key]||0)+value;
   const toggle=button(overcharge?'Overcharge On · Disable':'Overcharge Off · Enable',()=>{dialog.close();previewAttack(uid,attackId,count,!overcharge,parent);});
   toggle.disabled=!overcharge&&!pay(game.players[game.active].mana,chargedCost,false);
   content.prepend(actionSection('Overcharge',formattedNode('p','',manaCostParts(attackData.overcharge.cost).join(' + ')+' extra mana · +'+attackData.overcharge.bonus+' damage'),toggle));
   if(overcharge)Object.assign(cost,chargedCost);
  }
  if(needsManaChoice(cost))content.insertBefore(formattedNode('p','tcg-muted','Attack cost · '+manaCostParts(cost).join(' + ')),targets);
  const commit=(payment,targetUid)=>{
   if(!current()||!dialog.open)return;
   dialog.close();
   try{
    error='';
    const before=game.logSerial;
    attack(game,uid,attackId,{targetCount:count,overcharge,payment,targetUid,revision});
    if(online){closeZoom();return;}
    if(targetUid)lastMove=targetedAttackFeedback(before);
    refreshResponses();
    const pending=game.pending;
    const phase=pending&&!pending.needsRoll?'defend':'play';
    const next=pending&&!pending.needsRoll?1-game.active:game.active;
    if(game.winner!==null||(!pending&&decisionOwner(game)===revealedOwner)){view='play';render();return;}
    handoff(next,pending?.needsRoll?'Roll the critical die.':pending?'Respond to the attack.':'Attack resolved. Resume your turn.',phase);
   }catch(e){error=e.message;render();}
  };
  const declare=(targetUid='',targetName='')=>{
   if(needsManaChoice(cost))choosePayment(cost,payment=>commit(payment,targetUid),game.active,{label:targetName?'Hit '+targetName:overcharge?'Attack + Overcharge':'Attack'});
   else commit(null,targetUid);
  };
  for(const row of forecast.rows){
   const unit=findUnit(row.uid);
   const line=node('section','tcg-forecast-row'+(targeted?' tcg-picker-option':''));
   line.dataset.uid=row.uid;
   line.append(formattedNode('strong','',row.name));
   const pick=()=>declare(row.uid,row.name);
   if(targeted&&unit){
    const face=cardView(definition(unit.card),unit.card,unit.player,{onInspect:pick});
    face.setAttribute('aria-label','Select '+row.name+' as attack target');
    mountStatus(face,unit.card,game,false);
    line.append(face);
   }
   const result=row.interrupted?'A trigger interrupts the hit':row.lethal?'Would be defeated':Math.max(0,row.hp-row.damage)+' HP remaining';
   line.append(node('span','',row.damage+' damage · '+result+(row.shieldSpent?' · '+row.shieldSpent+' absorbed by Shield':'')));
   if(row.def!==undefined)line.append(formattedNode('p','tcg-forecast-defenses',row.def+' DEF · '+row.shield+' Shield · '+row.hp+' current HP'));
   if(row.statuses?.length)line.append(formattedNode('p','tcg-forecast-statuses',row.statuses.join(' · ')));
   if(row.blockCost!==undefined)line.append(formattedNode('p','tcg-muted',blockLabel({cost:row.blockCost,forced:row.forced})));
   if(row.onHit?.length)line.append(formattedNode('p','tcg-forecast-statuses','After dealing damage: '+row.onHit.join(' ')));
   if(row.reaction)line.append(formattedNode('p','',row.reaction));
   if(unit)line.append(button('View '+row.name,()=>inspect(cardView(definition(unit.card),unit.card,unit.player),{parent:dialog}),'tcg-small-action'));
   if(targeted){const hit=button('Hit '+row.name,pick,'tcg-primary');costPreview(hit,cost);line.append(hit);}
   targets.append(line);
  }
  const footer=node('div','tcg-attack-preview-actions');
  footer.append(button('← Back',()=>dialog.close()));
  if(!targeted){const declareButton=button('Declare Attack',()=>declare(),'tcg-primary');costPreview(declareButton,cost);footer.append(declareButton);}
  content.append(footer);
  dialog=popup(targeted?'Choose Attack Target':'Attack Preview',content,{parent,closeOnly:true});
 }catch(e){if(current()){error=e.message;render();}}
}
// ── Undo (solo games against the computer) ──
// Each of your moves saves the game first. Undo is cleared when the computer acts, the turn
// changes, or a move reveals hidden cards or rolls dice, so it can't peek at or re-roll anything.
let undoStack=[];
const undoAllowed=()=>!online&&!!matchOptions.ai&&!!game&&game.winner===null&&game.active===0&&game.phase!=='opening';
const hidden=g=>JSON.stringify(g.players.map(p=>p.deck))+':'+g.log.filter(l=>/roll/i.test(l.message||'')).length;
function undoable(fn){return (g,...args)=>{
 if(g!==game||!undoAllowed())return fn(g,...args);
 const before=JSON.stringify(g),secret=hidden(g),result=fn(g,...args);
 if(hidden(g)!==secret)undoStack=[];else{undoStack.push(before);if(undoStack.length>20)undoStack.shift();}
 return result;
};}
const play=undoable(enginePlay),equip=undoable(engineEquip),attack=undoable(engineAttack),activateAbility=undoable(engineActivateAbility),activateReaction=undoable(engineActivateReaction),discardSpell=undoable(engineDiscardSpell);
function undoMove(){
 if(!undoStack.length||!undoAllowed())return;
 const snapshot=JSON.parse(undoStack.pop());for(const key of Object.keys(game))delete game[key];Object.assign(game,snapshot);
 lastMove=null;error='';render();announce('Move undone.');
}
function undoControl(){const b=button('↶ Undo',undoMove,'tcg-undo-button');b.disabled=!undoStack.length||!undoAllowed();b.title=b.disabled?'Nothing to undo since the computer’s last move.':'Take back your last move.';return b;}
const execute=fn=>{if(matchOptions.ai&&(game.active!==0||game.pending||game.phase==='opening'))return;lastMove=null;let notice='';try{error='';fn();const entry=game?.log.at(-1);notice=entry?.message;}catch(e){error=e.message;}if(online&&!error){closeZoom();return;}if(notice)lastMove={text:notice};render();};
function select(options,label){const s=node('select');s.setAttribute('aria-label',label);for(const [value,text]of options){const o=node('option','',text);o.value=value;s.append(o);}return s;}
function actionSection(title,...controls){const section=node('fieldset','tcg-action-section');section.append(node('legend','',title),...controls);return section;}
function actionField(label,control){const field=node('label','tcg-action-field');field.append(node('span','',label),control);return field;}
function effectSection(ability,sourceName=''){
 const section=actionSection(triggerLabel(ability.trigger)),description=node('p','tcg-ability-description');
 if(sourceName)section.append(node('p','tcg-ability-source',sourceName));
 formatText(description,abilityText(ability));section.append(description);return section;
}
function* liveUnits(){
 for(const player of game.players)for(const host of [player.district,...player.characters,...player.locations,...(player.spells||[]),...player.armory]){
  yield {card:host,player};
  for(const card of [...(host.skills||[]),...(host.equipment||[])])yield {card,player};
 }
}
function findUnit(value){for(const entry of liveUnits())if(entry.card.uid===value)return entry;return null;}
function chooseButton(label,fn){const b=button('Choose',fn);b.setAttribute('aria-label','Choose '+label);return b;}
function cardChoice(options,label,{requireExplicit=false,costVerb=label.includes('discard-in-play')?'Sacrifice':''}={}){
 const initial=defaultChoice(options,{requireExplicit}),control=button(initial.text||label,()=>open()),undo=button('Undo',()=>control.undoChoice?.(),'tcg-small-action tcg-choice-undo');
 control.className='tcg-card-choice';control.setAttribute('aria-label',label);control.setAttribute('aria-haspopup','dialog');control.options=options.map(([value,text])=>({value,text}));control.value=initial.value;control.confirmed=initial.confirmed;
 undo.setAttribute('aria-label','Undo Selection');undo.disabled=true;undo.hidden=true;
 queueMicrotask(()=>{if(control.parentNode)control.after(undo);});
 function choose(value){
  const previous={value:control.value,confirmed:control.confirmed,text:control.textContent};
  if(value!==control.value||!control.confirmed){control.undoChoice=()=>{control.value=previous.value;control.confirmed=previous.confirmed;control.textContent=previous.text;control.undoChoice=null;undo.disabled=true;undo.hidden=true;control.onchange?.();};undo.disabled=false;undo.hidden=false;}
  const selected=options.find(([id])=>id===value)?.[1];
  control.value=value;control.confirmed=true;control.textContent=selected&&costVerb?costVerb+' '+selected:selected||label;control.classList.remove('is-choice-required');control.onchange?.();
 }
 function open(){
  const content=node('div','tcg-card-picker'),grid=node('div','tcg-library-grid tcg-card-picker-grid');
  const search=node('input','tcg-target-search'),count=node('p','tcg-muted');
  let dialog;
  search.type='search';search.placeholder='Find an eligible card';search.setAttribute('aria-label','Search eligible targets');
  count.setAttribute('role','status');
  const hand=game.players[revealedOwner??game.active].hand;
  const live=new Map([...liveUnits()].map(entry=>[entry.card.uid,entry]));
  const entries=options.map(([value,text])=>{
   const unit=live.get(value.startsWith('armory:')?value.slice(7):value.split('|')[0]);
   const handIndex=value.startsWith('hand:')?Number(value.slice(5)):label.startsWith('Discard')?Number(value):-1;
   const card=unit?definition(unit.card):handIndex>=0?catalog[hand[handIndex]]:catalog[value];
   return {value,text,unit,card,searchText:[text,card?.name,unit?.player.name].filter(Boolean).join(' ').toLowerCase()};
  });
  function tileFor({value,text,unit,card}){
   const tile=node('div','tcg-picker-option'),selected=control.confirmed&&value===control.value;
   tile.classList.toggle('is-selected',selected);
   const finish=()=>{choose(value);dialog.close();};
   const pick=chooseButton(text,finish);
   pick.setAttribute('aria-pressed',String(selected));
   tile.append(formattedNode('strong','tcg-picker-label',text));
   if(card){
    const preview=cardView(card,unit?.card,unit?.player,{onInspect:finish});
    preview.setAttribute('aria-label','Select '+text);preview.title='Select '+text;
    if(unit){
     mountStatus(preview,unit.card,game,false);
     mountAttachments(preview,unit.card,{inspectItem:inspectAttachment,inspectCharacter:finish});
    }
    tile.append(preview);
    if(unit?.card.hp!==undefined){
     const current=stats(unit.player,unit.card);
     const combat=card.type==='character'?' · '+current.atk+' ATK · '+current.def+' DEF':'';
     tile.append(formattedNode('p','tcg-target-context',unit.player.name+' · '+unit.card.hp+' HP'+combat));
    }
    const details=button('Details',()=>inspect(preview,{parent:dialog}),'tcg-small-action');
    details.setAttribute('aria-label','Details for '+text);
    const tools=node('div','tcg-picker-tools');tools.append(pick,details);tile.append(tools);
   }else tile.append(pick);
   return tile;
  }
  const empty=node('p','tcg-muted','No matching choices.');
  const pageSize=12,more=button('Show More Cards',showMore,'tcg-picker-more');
  let matches=[];
  function showMore(){
   const shown=grid.childElementCount;
   grid.append(...matches.slice(shown,shown+pageSize).map(tileFor));
   const visible=grid.childElementCount;
   more.hidden=visible>=matches.length;
   count.textContent=matches.length>visible?'Showing '+visible+' of '+matches.length+' eligible cards':matches.length+' eligible choice'+(matches.length===1?'':'s');
   empty.hidden=matches.length>0;
  }
  function filter(){
   const term=search.value.trim().toLowerCase();
   matches=entries.filter(({searchText})=>searchText.includes(term));
   releaseCardImages(grid);unfitCards(grid);grid.replaceChildren();showMore();
  }
  search.oninput=filter;
  if(entries.length>6)content.append(search);
  content.append(count,grid,more,empty);filter();
  dialog=popup(label,content,{parent:zoomDialog,closeOnly:true});
 }
 return control;
}
function ensureChoices(controls){
 if(choicesReady(controls))return true;
 const first=controls.find(control=>control&&(!control.confirmed||!control.options.some(option=>option.value===control.value)));
 first.classList.add('is-choice-required');first.focus({preventScroll:true});first.click();
 return false;
}
function refreshResponses(){
 if(game&&!online)refreshReactions(game);
}
// "Player 1 can take an action": each optional reaction gets a button named for what it does
// ("Draw 1 card · 1 [Light]"). One with no choices resolves from here; one that needs a target or
// choice opens its card, where those are picked.
function reactionActionLabel(ability){const text=(ability.effects||[]).map(e=>effectText(e,ability.target)).join(' ').trim().replace(/\.$/,'');return text&&text.length<=44&&!text.includes('. ')?text:ability.name||'Use reaction';}
function optionalActions(owner){
 const box=node('div','tcg-optional-actions'),local=online?owner===onlineView.seat:!matchOptions.ai||owner===0,seen=new Set(),rows=[];
 for(const ticket of game.pendingReactions||[]){if(ticket.owner!==owner||seen.has(ticket.sourceUid+':'+ticket.abilityId))continue;seen.add(ticket.sourceUid+':'+ticket.abilityId);const details=reactionDetails(game,ticket.id);if(!details?.state.enabled)continue;rows.push(details);}
 box.append(formattedNode('h2','tcg-announcement-heading',game.players[owner].name+' can take '+(rows.length===1?'an action':rows.length+' actions')+'.'));
 for(const {ticket,entry,ability,targets,choices}of rows){
  const row=node('div','tcg-optional-action');row.append(node('span','tcg-optional-action-source',definition(entry.source).name+(ability.name?' · '+ability.name:'')));
  if(local){const label=reactionActionLabel(ability),needsPick=choices.length||ability.target==='self-and-ally'&&targets.length>0||['character','ally','self-or-ally','enemy-character','enemy','event-target'].includes(ability.target)&&targets.length>1;
   const act=needsPick?button(label+' …',()=>{const unit=findUnit(entry.source.uid)||findUnit(entry.host?.uid);if(unit){
    const face=cardView(definition(unit.card),unit.card,unit.player);
    actionFactories.set(face,()=>{const controls=node('div','tcg-card-actions');appendReactions(controls,unit.card);return controls;});
    inspect(face);
   }},'tcg-primary'):actionButton(label,payment=>{try{activateReaction(game,ticket.id,{payment,targetUid:targets.length===1?targets[0].uid:'',choices:{}});error='';render();}catch(e){error=e.message;render();}},ability,'tcg-primary',owner);
   const text=act.firstChild;if(text?.nodeType===3){const formatted=node('span');formatText(formatted,text.data);text.replaceWith(formatted);}row.append(act);}
  box.append(row);
 }
 if(local)box.append(button('Skip',()=>{if(online){online.command({kind:'skip-reactions'}).catch(onlineError);return;}game.pendingReactions=game.pendingReactions.filter(r=>r.owner!==owner);game.responseOwner=null;render();},'tcg-small-action'));
 return box;
}
function appendReactions(actions,source){
 const tickets=(game.pendingReactions||[]).filter(r=>r.sourceUid===source.uid),seen=new Set();
 for(const ticket of tickets){if(seen.has(ticket.abilityId))continue;seen.add(ticket.abilityId);const details=reactionDetails(game,ticket.id);if(!details)continue;const {ability,state,targets,choices}=details,section=effectSection(ability),controls=[],values={};let target=null;section.dataset.sourceUid=source.uid;section.dataset.abilityId=ability.id;section.dataset.commandName=ability.name||'Reaction';
  if(['character','ally','self-and-ally','self-or-ally','enemy-character','enemy','event-target'].includes(ability.target)){
   const choices=targets.map(c=>[c.uid,definition(c).name+' · '+c.hp+' HP']);
   if(ability.target==='self-and-ally')choices.unshift(['','No additional ally']);
   target=cardChoice(choices,'Choose Reaction Target');controls.push(target);section.append(target);
  }
  for(const choice of choices){values[choice.key]=cardChoice(choice.options,choice.label,{requireExplicit:choice.key==='attach'||choice.key.startsWith('cost:')||choice.key.startsWith('discard:')||choice.label==='Discard From Hand'});controls.push(values[choice.key]);section.append(values[choice.key]);}
  const activate=actionButton('Pay & Resolve · '+tickets.filter(r=>r.abilityId===ticket.abilityId).length+' available',payment=>{try{activateReaction(game,ticket.id,{payment,targetUid:target?.value||'',choices:Object.fromEntries(Object.entries(values).map(([key,c])=>[key,c.value]))});error='';render();}catch(e){error=e.message;render();}},ability,'',ticket.owner);activate.beforeAction=()=>ensureChoices(controls);activate.disabled=!state.enabled;activate.title=state.reason;if(state.reason){section.classList.add('is-unavailable');section.append(node('p','tcg-unavailable-reason',state.reason));}section.append(activate);actions.append(section);
 }
}
const canRespondToHit=seat=>!!game.pending&&!game.pending.needsRoll&&game.responseOwner===null&&seat===1-game.active;
const canChooseBlocker=seat=>canRespondToHit(seat)&&!game.pending.areaTargets;
function resolveDefense(uid,{confirmed=false}={}){
 if(!canChooseBlocker(revealedOwner))return;
 const option=defenseOptions(game).find(({card})=>card.uid===uid);
 if(!option)return;
 if(settings.confirmBlocks&&!confirmed){reviewBlock(option,()=>resolveDefense(uid,{confirmed:true}));return;}
 const commit=blockPayment=>{
  try{
   error='';
   const damage=damagePreview(game,option.card);
   defend(game,uid,{blockPayment});
   if(online){closeZoom();return;}
   lastMove={text:definition(option.card).name+(option.forced?' takes the hit':' blocks')+' · '+damage+' damage',sourceUid:uid};
   if(game.winner!==null){view='play';render();}
   else if(game.pending){view='defend';render();}
   else handoff(game.active,'Attack resolved. Resume your turn.','play');
  }catch(e){error=e.message;render();}
 };
 if(option.cost)choosePayment({colorless:option.cost},commit,1-game.active,{label:'Block with '+definition(option.card).name});
 else commit(null);
}
function effectDescription(label,text,unit=null){return renderEffectDescription(node('p'),label,text,unit);}
function showEffect(unit,label,parent){const context=[definition(unit),...(unit.skills||[]).map(definition),...(unit.equipment||[]).map(definition),...(unit.statuses||[]).map(s=>catalog[s.sourceId])];popup(label,effectDescription(label,effectDetails(unit,label),unit),{parent,closeOnly:true,context});}
// End Turn is allowed for the seat on this screen when it is that seat's turn, nothing is
// pending, and no Mage spell still needs resolving. The button and the E shortcut share these.
function canEndTurn(){
 if(!game||game.winner!==null)return false;
 const {ownIndex,canAct}=seats(),p=game.players[ownIndex];
 return canAct&&!(p.spells||[]).some(s=>definition(s).spellMode==='mage');
}
function passTurn(){const previousPlayer=game.active;endTurn(game);if(game.endRequested){render();return;}if(game.winner!==null)render();else handoff(game.active,'Your mana has refreshed. Your hand is private.','play',previousPlayer);}
function endTurnControl(){
 const control=button('End Turn',()=>{},'tcg-primary tcg-end-turn');control.dataset.endTurn='';resetEndTurn=confirmTurn(control,passTurn,{confirmation:'End Turn'});
 control.disabled=!canEndTurn();return control;
}
// Keyboard: E arms End Turn and a second E within five seconds passes it, like the two-click button.
let endTurnArmedUntil=0;
function endTurnShortcut(event){
 if(event.key.toLowerCase()!=='e'||event.repeat||event.altKey||event.metaKey||event.ctrlKey||!settings.keyboardCards)return;
 if(event.target.closest?.('input,textarea,select,[contenteditable="true"]')||document.querySelector('dialog[open]')||view!=='play'||!canEndTurn())return;
 event.preventDefault();
 // Use the on-screen button when it exists, so the key shows the same orange armed state.
 const control=document.querySelector('[data-end-turn]:not(:disabled)');if(control&&control.isConnected){control.click();return;}
 if(Date.now()<endTurnArmedUntil){endTurnArmedUntil=0;passTurn();return;}
 endTurnArmedUntil=Date.now()+5000;announce('Press E again to end your turn.');
}
function pauseControl(){
 const control=button('',showPause,'tcg-pause-toggle');control.setAttribute('aria-label','Pause menu · Turn '+game.turn+' · '+game.players[game.active].name);control.title=game.players[game.active].name+' · Turn '+game.turn;control.append(controlIcon('pause'));return control;
}
function showPause(){
 const menu=node('div','tcg-game-menu'),connection=node('p','tcg-muted'),saved=node('p','tcg-muted');connection.dataset.connection='';saved.dataset.saveStatus='';
 connection.textContent=online?onlineStatus+' · '+(onlineView.players[1-onlineView.seat]?.connected?'Opponent connected':'Waiting for opponent to reconnect'):navigator.onLine?'Connected · Match runs on this device':'Offline · Match continues on this device';
 saved.textContent=online?'Room '+displayRoomCode(online.code)+' · Saved online':settings.autosave?(saveStatus||'Saved on this device'):'Autosave off';
 if(!online&&matchOptions.campaign)menu.append(button('Mission Guide',()=>popup('Mission briefing',missionBrief(matchOptions.campaign))));
 menu.append(node('p','tcg-pause-turn',game.players[game.active].name+' · Turn '+game.turn),button('Board State',()=>showBoard(game.players[online?onlineView.seat:matchOptions.ai?0:game.active])),button('Battle Log',showBattleLog,'tcg-log-button'),button('Replay',showReplay),button('Balance Notebook',()=>panels.balance()),button('Rules',()=>popup('How to play',rules())),connection,saved,menuReturnButton());popup('Pause',menu);
}
// "What to do now" at the top of Board State, written for new players. It reads the live
// game, so its counts always match the hand, the red swords and the abilities on the field.
let boardGuideOpen=null;
// What the player can still do this turn, shown on request in Board State.
function turnCounts(viewer){
 const me=game.players[viewer],units=[...me.characters,...me.locations];
 return {playable:me.hand.filter((_,i)=>handAvailability(game,i,viewer).enabled).length,ready:units.filter(u=>readyToAttack(me,u)).length,
  usable:[me.district,...units,...(me.spells||[])].filter(u=>u&&[u,...(u.skills||[]),...(u.equipment||[])].some(source=>cardAbilities(definition(source)).some(a=>['activated','on-summon','on-play'].includes(a.trigger)&&abilityState(game,source,a).enabled))).length};
}
function boardGuide(viewer,blockerMode){
 const box=node('details','tcg-board-guide'),summary=node('summary'),list=node('ul');
 const me=game.players[viewer],foe=game.players[1-viewer],myTurn=game.active===viewer;let title,lines=[];
 const count=(n,one,many=one+'s')=>n+' '+(n===1?one:many);
 if(game.winner!==null)title=game.players[game.winner].name+' wins the game.';
 else if(blockerMode&&game.pending){const n=game.pending.remaining||1;title='Block the attack';lines=['Pick '+count(n,'card')+' below with **Block with this**. That card takes the hit.','Each card shows the damage it would take after its DEF. Greyed-out cards cannot block this attack.'];}
 else if(game.pending)title=myTurn?'Your attack is under way':'Waiting for '+foe.name+' to respond';
 else if(!myTurn){title='Waiting for '+foe.name;lines=['It is '+foe.name+'’s turn. You can look at both boards with the names above.','When they attack, you choose which of your cards block.'];}
 else{
  const {playable,ready,usable}=turnCounts(viewer);
  const mana=manaColors.filter(c=>me.mana[c]>0).map(c=>me.mana[c]+' ['+nameCase(c)+']');
  title='Your turn · Turn '+game.turn;
  lines=['**Mana:** '+(mana.length?mana.join(' + '):'none left this turn')+'.',
   '**1. Play cards.** '+(playable?count(playable,'card')+' in your hand can be played now. Tap one, then press **Play** (or Attach, Cast).':'No card in your hand can be played right now.'),
   '**2. Attack.** '+(ready?count(ready,'card')+' can attack (red sword). Tap it on the field and pick an attack.':'Nothing can attack right now.'),
   '**3. Use abilities.** '+(usable?count(usable,'card')+' on your field '+(usable===1?'has':'have')+' an ability you can use. Open it with **View card**.':'No ability can be used right now.'),
   '**4. End Turn** when you are done (tap it twice).'];
 }
 const lesson=viewer===0?lessonProgress(game):[];if(lesson.length){const next=lesson.find(s=>!s.done);lines=[...lesson.map((s,i)=>(s.done?'✓ ':'**'+(i+1)+'. ')+s.label+(s.done?'':'**')+(s===next?' — '+s.hint:'')),...(myTurn&&!game.pending?lines.slice(0,1):lines)];title=missionFor(game.campaignTraining.id).name+' · '+lesson.filter(s=>s.done).length+'/'+lesson.length+' objectives';}
 summary.append(formattedNode('span','tcg-board-guide-title',title),node('span','tcg-board-guide-toggle','What to do'));
 for(const line of lines)list.append(formattedNode('li','',line.replace(/\*\*(.+?)\*\*/g,'<b>$1</b>')));
 box.append(summary);if(lines.length)box.append(list);
 // Open by default; the player's own choice to fold it is remembered for this match.
 box.open=boardGuideOpen??true;box.addEventListener('toggle',()=>{boardGuideOpen=box.open;});
 return box;
}
function boardCardFrame(preview,unit,onInspect){
 const frame=node('div','tcg-board-card-frame');
 if(unit){
  mountStatus(preview,unit,game,false);
  const status=preview.querySelector(':scope>.tcg-field-status');
  if(status){const slot=node('div','tcg-board-status-slot');slot.append(status);frame.append(slot);}
  mountAttachments(preview,unit,{inspectItem:inspectAttachment,inspectCharacter:onInspect});
 }
 frame.append(preview);
 return frame;
}
function reserveBoardStack(grid,units){
 const depth=Math.max(0,...units.map(unit=>Math.min(5,(unit.equipment?.length||0)+(unit.skills?.length||0))));
 grid.style.setProperty('--board-stack-space',depth*14+8+'px');
}
function showBoard(player=game.players[0]){
 const content=node('div','tcg-board-overview'),tabs=node('div','tcg-board-tabs'),grid=node('div','tcg-library-grid tcg-board-grid');let dialog,selected=game.players.indexOf(player);const blockerMode=canChooseBlocker(revealedOwner);
 const buttons=game.players.map((owner,index)=>button(owner.name+' · '+dp(owner)+' DP',()=>{selected=index;paint();},'tcg-board-tab'));tabs.append(...buttons);tabs.setAttribute('aria-label','Show a player’s field');
 const viewer=online?onlineView.seat:matchOptions.ai?0:game.active,note=boardGuide(viewer,blockerMode);
 function paint(){
  releaseCardImages(grid);for(const card of grid.querySelectorAll('.tcg-card'))unfitCard(card);grid.replaceChildren();buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===selected)));
  const owner=game.players[selected],legal=new Map(blockerMode&&selected===1-game.active?defenseOptions(game).map(o=>[o.card.uid,o]):[]);
  const units=[owner.district,...owner.characters,...owner.locations,...(owner.spells||[])];
  // Skills and equipment both peek out under a card (up to five, 14px each); reserve that room so nothing covers the Choose button.
  reserveBoardStack(grid,units);
  for(const unit of units){
   const cell=node('section','tcg-board-overview-card'),source=app.querySelector('[data-card-uid="'+unit.uid+'"]'),preview=cardView(definition(unit),unit,owner,{onInspect:c=>inspect(source||c,{parent:dialog,back:()=>zoomDialog?.close()})});
   cell.append(boardCardFrame(preview,unit,()=>inspect(source||preview,{parent:dialog})));
   const option=legal.get(unit.uid),choose=button('',()=>option?resolveDefense(unit.uid):inspect(source||preview,{parent:dialog}));
   if(option){
    const damage=damagePreview(game,unit),absorbed=blockShieldSpent(option);
    cell.append(formattedNode('p','tcg-target-context',damage+' damage · '+(damage>=unit.hp?'would be defeated':(unit.hp-damage)+' HP after hit')+(absorbed?' · '+absorbed+' absorbed by Shield':'')));
    choose.classList.add('tcg-primary');formatText(choose,blockLabel(option));costPreview(choose,{colorless:option.cost},selected);
   }else{
    choose.disabled=blockerMode;
    const price=blockCost(game,unit);
    formatText(choose,!blockerMode?'View card':price&&!pay(owner.mana,{colorless:price},false)?'Can’t pay '+price+' [Colorless]':'Can’t block');
   }
   cell.append(choose);grid.append(cell);
  }
 }
 // While blockers are being chosen: how many, and how much damage is coming.
 const pending=game.pending;
 const blockNote=blockerMode&&pending?formattedNode('p','tcg-blocker-note',pending.power+' '+attackElement(null,pending)+' ATK incoming from '+pending.name+'’s '+pending.skill+
  '. Each card’s first block this turn is free. Repeat blocks with that card cost 1, then 2, then more [Colorless].'):null;
 const controls=node('div','tcg-board-state-actions'),mainRow=node('div','tcg-board-state-row'),field=node('div'),actionsPanel=node('div');
 const {ownIndex,canAct}=seats();
 actionsPanel.id='tcg-battlefield-actions';actionsPanel.hidden=true;actionsPanel.setAttribute('role','region');actionsPanel.setAttribute('aria-label','Available actions');
 const actions=button('Actions',()=>{
  if(!actionsPanel.firstChild)actionsPanel.append(availableActions(game.players[ownIndex],ownIndex,dialog));
  const showActions=actionsPanel.hidden;
  field.hidden=showActions;
  actionsPanel.hidden=!showActions;
  actions.setAttribute('aria-expanded',String(showActions));
 },'tcg-board-actions-toggle');
 actions.disabled=!canAct;actions.setAttribute('aria-controls',actionsPanel.id);actions.setAttribute('aria-expanded','false');
 mainRow.append(actions,endTurnControl());controls.append(mainRow);
 if(!online){
  const secondRow=node('div','tcg-board-state-row');
  if(matchOptions.ai)secondRow.append(undoControl());
  secondRow.append(autoControl());controls.append(secondRow);
 }
 field.append(tabs,...(blockNote?[blockNote]:[]),grid);
 content.tabIndex=-1;content.autofocus=true;content.append(note,controls,field,actionsPanel,node('p','tcg-dismiss-hint','Tap outside the battlefield to return.'));
 dialog=popup('Battlefield',content);dialog.addEventListener('close',()=>resetEndTurn(),{once:true});paint();
}

function appendArmoryEquip(actions,player,host){
 const eligible=player.armory.filter(item=>!host.equipment.some(e=>definition(e).subtype===definition(item).subtype));if(!eligible.length)return;
 const choice=cardChoice(eligible.map(item=>[item.uid,definition(item).name]),'Choose Equipment from Armory',{requireExplicit:true});
 const equipButton=button('Pay & Equip',()=>{if(!ensureChoices([choice]))return;const item=player.armory.find(c=>c.uid===choice.value);if(!item)return;const d=definition(item),commit=payment=>execute(()=>equip(game,item.uid,host.uid,{payment}));if(needsManaChoice(d.cost))choosePayment(d.cost,commit,game.active,{label:'Equip',context:equipButton});else commit(null);});
 choice.onchange=()=>{const item=player.armory.find(c=>c.uid===choice.value);costPreview(equipButton,item?definition(item).cost:{});};
 actions.append(actionSection('Equip from Armory',choice,equipButton));
}
// One short line under an ability's controls: what it costs, how often, and when it works.
// New players see at a glance what the button does and whether resting matters.
function abilityFacts(ability,host){
 const facts=[],mana=manaCostParts(ability.cost||{}),extra=[additionalCostText(ability),discardCostText(ability)].filter(Boolean),limit=ability.limit||(['on-summon','on-play'].includes(ability.trigger)?'summon':'turn'),character=definition(host).type==='character';
 if(mana.length||extra.length)facts.push('Costs '+[...mana,...extra].join(' + '));
 if(ability.exhaust)facts.push('Rests '+definition(host).name);
 if(limit==='turn')facts.push('Once per turn');else if(limit==='summon')facts.push('Only right after it is played');else if(limit!=='none')facts.push('Once per match');
 if(ability.resting==='only')facts.push('Only while resting');else if(ability.resting==='never')facts.push('Not while resting');else if(character&&!ability.exhaust&&limit!=='summon')facts.push('Works while resting');
 return formattedNode('p','tcg-ability-facts',facts.join(' · '));
}
function appendAbilities(actions,player,source,host=source){
 for(const ability of cardAbilities(definition(source))){
  if(!['activated','on-summon','on-play'].includes(ability.trigger))continue;
  const section=effectSection(ability,source===host?'':definition(source).name),state=abilityState(game,source,ability),selectors={};let target=null;
  section.dataset.commandName=ability.name||triggerLabel(ability.trigger);section.dataset.abilityId=ability.id;section.dataset.sourceUid=source.uid;section.append(abilityFacts(ability,host));
  if(['character','ally','self-and-ally','self-or-ally','enemy-character','enemy'].includes(ability.target)){
   target=cardChoice([...(ability.target==='self-and-ally'?[['','No additional ally']]:[]),...abilityTargets(game,source.uid,ability).map(c=>[c.uid,definition(c).name+(c.leader?' · Leader':'')])],'Choose a target');section.append(actionField(ability.target.startsWith('enemy')?'Choose an opponent':ability.target==='self-and-ally'?'Also choose an ally (optional)':'Choose an ally',target));
  }
  for(const descriptor of abilityChoices(game,source.uid,ability)){selectors[descriptor.key]=cardChoice(descriptor.options,descriptor.label,{requireExplicit:descriptor.key==='attach'||descriptor.key.startsWith('cost:')||descriptor.key.startsWith('discard:')||descriptor.label==='Discard From Hand'});section.append(actionField(descriptor.label,selectors[descriptor.key]));}
  const activate=actionButton(definition(source).spellMode==='mage'?'Resolve Mage':ability.exhaust?(ability.name?'Rest: '+ability.name:'Rest'):ability.name?'Use '+ability.name:'Activate',payment=>execute(()=>activateAbility(game,source.uid,ability.id,{payment,targetUid:target?.value||'',choices:Object.fromEntries(Object.entries(selectors).map(([key,value])=>[key,value.value]))})),ability);
  activate.beforeAction=()=>ensureChoices([target,...Object.values(selectors)]);activate.disabled=!state.enabled;activate.title=state.reason;if(state.reason){section.classList.add('is-unavailable');section.append(node('p','tcg-unavailable-reason',state.reason));}section.append(activate);actions.append(section);
 }
 appendReactions(actions,source);
}
let zoomDialog=null,libraryDialog=null;
function closeZoom(){for(const dialog of [...document.querySelectorAll('dialog.tcg-zoom[open]')].reverse())dialog.close();zoomDialog=libraryDialog=null;}
function popup(title,content,{showTitle=true,parent=null,closeOnly=false,context=null}={}){cancelAI();resetEndTurn();endTurnArmedUntil=0;if(!parent)closeZoom();const dialog=node('dialog','tcg-zoom');zoomDialog=dialog;dialog.setAttribute('aria-label',title);
 if(content.matches?.('p,.tcg-rules'))dialog.classList.add('tcg-prose-dialog');
 const heading=node('header','tcg-modal-heading');if(showTitle)heading.append(node('h2','',bracketCase(title)),button('Close ×',()=>dialog.close()));else dialog.classList.add('tcg-card-inspection');dialog.append(heading,content);document.body.append(dialog);
 if(context)setEffectContext(dialog,context);
 dialog.addEventListener('click',e=>{if(e.target===dialog&&!closeOnly)dialog.close();});dialog.addEventListener('cancel',e=>{if(closeOnly)e.preventDefault();});dialog.addEventListener('close',()=>{releaseCardImages(dialog);for(const card of dialog.querySelectorAll('.tcg-card,.tcg-discard-slot,.tcg-mini-face'))unfitCard(card);dialog.remove();if(zoomDialog===dialog)zoomDialog=parent?.isConnected?parent:null;if(libraryDialog===dialog)libraryDialog=null;scheduleAI();},{once:true});formatParagraphs(dialog);bindEffectGlossary(dialog,(name,text,detail)=>popup(name,effectDescription(name,text),{parent:dialog,closeOnly:true,context:detail.context}),{exclude:context?title:""});dialog.showModal();return dialog;
}
function choosePayment(cost,commit,owner=game.pending?1-game.active:game.active,{context=null,label='Activate',extraCostText=''}={}){
 const p=game.players[owner],initial=plannedPayment(p,cost);
 if(!initial){error='Not enough mana.';render();return;}
 if(settings.quickPay){commit(initial.payment);if(!online&&!error)announce('Paid '+manaCostParts(initial.payment).join(' + ')+'.');return;}
 let lastPayment=null;const paymentHistory=[];
 const content=node('div','tcg-payment'),inputs=new Map(),status=node('p','tcg-muted'),payButton=button('Pay & '+label.replace(/^Pay\s*&\s*/, ''),()=>{},'tcg-primary');
 if(extraCostText)content.append(formattedNode('p','tcg-payment-additional-costs','Also pay: '+extraCostText+'.'));
 const selectedTargets=[...(context?.closest('.tcg-action-section')?.querySelectorAll('.tcg-card-choice')||[])].map(c=>c.textContent);if(selectedTargets.length)content.append(node('p','tcg-payment-targets',selectedTargets.join(' · ')));
 content.append(formattedNode('p','tcg-payment-cost','Cost: '+manaCostParts(cost).join(' + ')),node('p','tcg-muted','Choose your payment. Any element can cover Colorless costs.'));
 const selected=()=>Object.fromEntries([...inputs].map(([color,input])=>[color,Number(input.value)]));
 function update(){const chosen=selected(),plan=paymentPlan(p.mana,cost,chosen),spent=Object.values(chosen).reduce((n,v)=>n+v,0),total=Object.values(cost).reduce((n,v)=>n+v,0);payButton.disabled=!plan;undoPayment.hidden=!paymentHistory.length;status.replaceChildren();formatText(status,plan?manaPreview(p.mana,plan):spent+' / '+total+' mana selected · Choose the exact cost');for(const [color,input]of inputs){const remaining=input.closest('.tcg-payment-row').querySelector('[data-remaining]');if(remaining)remaining.textContent=Math.max(0,(p.mana[color]||0)-Number(input.value))+' remaining';}lastPayment=chosen;}
 for(const color of manaColors){if(!(p.mana[color]>0)&&!cost[color])continue;const row=node('label','tcg-payment-row'),input=node('input');input.type='number';input.step='1';input.min=String(color==='colorless'?0:cost[color]||0);input.max=String(p.mana[color]||0);input.value=String(initial.payment[color]||0);input.setAttribute('aria-label',color+' mana to spend');input.oninput=()=>{if(lastPayment)paymentHistory.push(lastPayment);update();};inputs.set(color,input);const remaining=node('small');remaining.dataset.remaining='';row.dataset.element=color;const minus=button('−',()=>{paymentHistory.push(selected());input.value=String(Math.max(Number(input.min),Number(input.value)-1));update();},'tcg-mana-step'),plus=button('+',()=>{paymentHistory.push(selected());input.value=String(Math.min(Number(input.max),Number(input.value)+1));update();},'tcg-mana-step');minus.setAttribute('aria-label','Spend less '+color+' mana');plus.setAttribute('aria-label','Spend more '+color+' mana');const amount=node('span','tcg-payment-adjust');amount.append(minus,input,plus);row.append(formattedNode('span','','['+nameCase(color)+']'),node('small','',String(p.mana[color]||0)+' available'),amount,remaining);content.append(row);}
 const undoPayment=button('Undo',()=>{const previous=paymentHistory.pop();if(previous){for(const [color,input]of inputs)input.value=String(previous[color]||0);update();}},'tcg-small-action');undoPayment.setAttribute('aria-label','Undo Mana Selection');const shortcuts=node('div','tcg-payment-shortcuts');shortcuts.append(button('Suggested',()=>{paymentHistory.push(selected());for(const [color,input]of inputs)input.value=String(initial.payment[color]||0);update();},'tcg-small-action'),button('Minimum',()=>{paymentHistory.push(selected());for(const input of inputs.values())input.value=input.min;update();},'tcg-small-action'));content.append(shortcuts,undoPayment,button('← Back',()=>dialog.close(),'tcg-small-action'),status,payButton);const dialog=popup('Choose Mana',content,{parent:zoomDialog,closeOnly:true});
 payButton.onclick=()=>{const payment=selected();if(!paymentPlan(p.mana,cost,payment)){update();return;}dialog.close();commit(payment);};update();
}
// The expanded card view shows one pill per changed stat; tapping it lists every source.
function statChanges(player,instance){
 const totals=new Map();for(const x of statBreakdown(player,instance))if(x.source!=='Printed'&&x.amount)totals.set(x.stat,(totals.get(x.stat)||0)+x.amount);
 return ['hp','atk','def','int'].filter(k=>totals.has(k)).map(stat=>({stat,amount:totals.get(stat)}));
}
function showStatSources(player,instance,key,parent=null){
 const label=key.toUpperCase(),merged=new Map();for(const x of statBreakdown(player,instance))if(x.stat===key&&x.amount)merged.set(x.source,(merged.get(x.source)||0)+x.amount);
 const total=[...merged.values()].reduce((a,b)=>a+b,0),shown=key==='hp'?'Max HP '+total+' · current '+instance.hp:label+' '+stats(player,instance)[key];
 const list=node('div','tcg-stat-sources');list.append(formattedNode('p','tcg-stat-source-total',definition(instance).name+' · '+shown));
 for(const [source,amount]of merged){const row=node('p','tcg-stat-source-line');row.append(node('strong',amount<0?'live-negative':source==='Printed'?'':'live-positive',source==='Printed'?String(amount):(amount<0?'−':'+')+Math.abs(amount)));formatText(row.appendChild(node('span')),source);list.append(row);}
 popup(label+' sources',list,{parent});
}
function inspect(card,{back=null,parent=null,extraActions=null,preferAction=null}={}){
 const image=card.cloneNode(true);image.removeAttribute('role');image.removeAttribute('tabindex');image.removeAttribute('aria-label');image.querySelectorAll('.tcg-field-delta').forEach(n=>n.remove());image.classList.remove('tcg-move-source','tcg-move-target','tcg-movable','tcg-dragging','tcg-resting','tcg-field-card','tcg-passive-triggered');image.removeAttribute('style');image.classList.add('tcg-card-enlarged');fitCard(image);
 image.querySelectorAll('button,select,.tcg-card-actions,.tcg-passive-flash,.tcg-equipment-underlay,.tcg-field-status,.tcg-skill-strip,.tcg-awakening-indicator').forEach(n=>n.remove());
 const layout=node('div','tcg-inspect-layout'),actions=node('aside','tcg-inspect-actions');layout.append(image,actions);
 const d=cardDefinitions.get(card)||catalog[card.dataset.definitionId];
 image.querySelector('.maker-shell')?.replaceWith(cardImage(d,{immediate:true,quality:'full'}));
 actions.append(node('h3','',d.name));
 if(extraActions)actions.append(extraActions(d));
 const live=image.querySelector('.tcg-live-stats');
 if(live){live.classList.add('tcg-inspection-stats');actions.append(live);}
 const meta=node('section','tcg-detail-meta');
 meta.setAttribute('aria-label','Details');
 meta.append(node('h4','tcg-detail-section','Details'));
 const costText=card.dataset.manaCost;
 if(costText)meta.append(formattedNode('p','tcg-detail-cost',costText));
 const identity=node('p','tcg-detail-identity');appendIdentity(identity,d);
 if(identity.textContent.trim())meta.append(identity);
 if(d.type==='character'){
  const elements=manaIdentity(d);
  meta.append(formattedNode('p','tcg-identity-note','Element: '+(elements.length?elements.map(e=>'['+e+']').join(' + '):'Colorless')));
 }else if(d.type==='skill')meta.append(formattedNode('p','tcg-identity-note',skillIdentityText(d)));
 actions.append(meta);
 const rulesText=node('div','tcg-detail-rules');
 appendCardRules(rulesText,d);if(d.minion)appendReactionRules(rulesText,d);
 if(rulesText.childElementCount)actions.append(node('h4','tcg-detail-section','Abilities'));
 actions.append(rulesText);
 const instance=cardInstances.get(card);setEffectContext(actions,[d,...(instance?.skills||[]).map(definition),...(instance?.equipment||[]).map(definition)]);if(instance&&d.type==='character'){const player=findUnit(instance.uid)?.player;if(player){const state=awakeningState(player,instance,catalog,{showHand:player===game.players[revealedOwner]});if(state){const badge=node('p','tcg-awakening-summary is-'+state.state,'✦ Awakening · '+state.label);badge.title=state.description;const summary=node('section','tcg-awakening-area');summary.append(node('p','tcg-awakening-description',state.description),badge);actions.append(summary);}}}
 if(instance){const holder=node('div');const owner=findUnit(instance.uid)?.player;mountStatus(holder,instance,game,false,label=>showEffect(instance,label,zoomDialog),owner?{statChanges:statChanges(owner,instance),onStat:stat=>showStatSources(owner,instance,stat,zoomDialog)}:{});const effects=holder.firstElementChild;if(effects){effects.classList.add('tcg-expanded-effects');meta.before(effects);}}if(instance&&d.type==='character'){const details=attachmentDetails(instance,{inspectItem:inspectAttachment,back:()=>inspect(card,{back})});actions.append(details.element);}
 const controls=actionFactories.get(card)?.();
 const commandSections=controls?[...controls.children].filter(child=>child.matches('fieldset,button,select')):[];
 const moves=[...card.children].filter(n=>n.matches('button,select,.tcg-card-actions'));
 const commands=node('section','tcg-inspection-commands');
 if(commandSections.length){
  const options=commandSections,choices=node('div','tcg-command-options'),panel=node('div','tcg-command-panel');
  const buttons=options.map(section=>{
   const legend=section.querySelector(':scope > legend');
   const action=section.matches('button')?section:[...section.children].filter(child=>child.matches('button')).at(-1);
   const label=section.dataset.commandName||legend?.textContent||action?.textContent||'Action';
   if(legend){
    const heading=node('h5','tcg-command-heading',legend.textContent);
    const box=node('div','tcg-command-copy tcg-detail-rules');
    legend.remove();
    section.setAttribute('aria-label',label);
    box.append(heading,...section.children);
    section.append(box);
   }
   const pick=button(label,()=>open(section,pick),'tcg-command-choice');
   if(section.classList.contains('tcg-attack-action'))pick.classList.add('tcg-command-attack');
   if(action){action.classList.add('tcg-confirm-card-action');pick.classList.toggle('is-unavailable',action.disabled);}
   return pick;
  });
  function open(section,pick){
   for(const option of options)option.hidden=option!==section;
   for(const choice of buttons)choice.setAttribute('aria-pressed',String(choice===pick));
  }
  if(buttons.length>1)commands.append(choices);choices.append(...buttons);
  panel.append(controls);commands.append(panel);
  const preferred=preferAction?options.findIndex((option,index)=>preferAction(option)&&!buttons[index].classList.contains('is-unavailable')):-1;
  const first=preferred>=0?preferred:buttons.findIndex(choice=>!choice.classList.contains('is-unavailable'));
  open(options[Math.max(0,first)],buttons[Math.max(0,first)]);
 }
 if(moves.length)commands.append(...moves);
 if(commands.children.length){
  commands.setAttribute('aria-label','Card actions');
  commands.prepend(node('h4','tcg-detail-section','Card Actions'));
  meta.before(commands);
 }
 const dialog=popup(d.name,layout,{showTitle:false,parent});dialog.dataset.cardOrigin=card.dataset.keyboardId||'';
 image.addEventListener('click',()=>image.classList.toggle('is-full'));
 const close=button('Close',()=>dialog.close(),'tcg-card-inspection-close');dialog.firstElementChild.append(close);close.focus({preventScroll:true});
 dialog.addEventListener('close',()=>{unfitCard(image);for(const n of moves)card.append(n);},{once:true});
}
function inspectAttachment(item,back){
 const found=findUnit(item.uid),player=found?.player,host=player&&[player.district,...player.characters,...player.locations,...(player.spells||[])].find(c=>[...(c.skills||[]),...(c.equipment||[])].some(s=>s.uid===item.uid)),face=cardView(definition(item),item,player);
 if(host&&player===game.players[revealedOwner])actionFactories.set(face,()=>{const actions=node('div','tcg-card-actions');appendAbilities(actions,player,item,host);if(game.active===game.players.indexOf(player)&&!game.pending)for(const option of characterAttacks(host).filter(o=>o.source===item))actions.append(attackSection(player,host,option));return actions;});
 inspect(face,{back,parent:zoomDialog});
}
// A card that can still attack this turn shows a red sword under its side stats: its owner's
// turn, no attack under way, unused and awake, not prevented, and at least one attack it can pay for.
function readyToAttack(player,unit){
 if(!game||game.winner!==null||game.phase==='opening'||game.pending||game.responseOwner!==null||game.players[game.active]!==player||unit.attacked||unit.rested||unit.hp<=0||statusPrevents(unit,'attack'))return false;
 const type=definition(unit).type;if(type!=='character'&&type!=='location')return false;
 return characterAttacks(unit).some(({id,d})=>canUseAttack(player,unit,id,d));
}
const canUseAttack=(player,unit,id,d)=>(!d.attackCost||pay(player.mana,d.attackCost,false))&&(!d.targeted||targetedAttackTargets(game,unit,d,id).length>0);
function readySword(){const box=node('span','tcg-ready-attack');box.title='Can attack this turn';box.setAttribute('aria-label','Can attack this turn');box.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 3v3.2l-9.6 9.6-3-3L18 3.2Z"/><path d="m5.6 12.4 6 6-1.4 1.4-1.6-1.6-2.9 2.9a1.2 1.2 0 0 1-1.7-1.7l2.9-2.9-1.6-1.6Z"/></svg>';return box;}
function cardView(d,instance=null,player=null,{onInspect=null,fit=true}={}){
 const c=node('article','tcg-card affinity-'+d.affinity+(instance?.leader?' tcg-leader-aura':'')+(d.type==='district'&&instance?.hp!==0?' tcg-district-aura':''));c.tabIndex=0;c.setAttribute('role','button');c.setAttribute('aria-label','Inspect '+d.name);c.title='Inspect '+d.name;c.dataset.definitionId=d.id;c.dataset.keyboardId='card-view-'+(++keyboardCardSerial);cardDefinitions.set(c,d);
 if(instance){c.dataset.cardUid=instance.uid;cardInstances.set(c,instance);}
 const costParts=Object.entries(d.cost||{}).filter(([,amount])=>amount>0).map(([affinity,amount])=>amount+' '+('['+affinity[0].toUpperCase()+affinity.slice(1)+']'));
 c.dataset.manaCost=(d.type==='equipment'?'Mana Equip Cost: ':'Mana Cast Cost: ')+(costParts.join(' + ')||'0');
 if(d.minion){c.classList.add('tcg-facedown-unit');const label=node('span','tcg-field-status');label.append(node('span','is-minion-kind',d.name));c.append(cardBack(),label);}else{c.append(cardImage(d));if(fit)fitCard(c);}
 if(instance&&player&&['character','district','location'].includes(d.type)){const live=node('div','tcg-live-stats');live.setAttribute('aria-label','Current combat statistics');const current=stats(player,instance);
 const hpPool=(d.hp||1)+(instance.tempHp||0)+(modifierStats(instance).hp||0);
 for(const [label,value,base]of [['HP',instance.hp,d.hp],...(d.type==='character'?[['ATK',current.atk,d.atk],['DEF',current.def,d.def],['INT',current.int,d.int]]:[['DEF',current.def,d.def]])]){if(value===undefined)continue;const item=node('span','live-'+label.toLowerCase());item.setAttribute('aria-label',label+' '+value);item.title=label+' '+value;const pooled=label==='HP'&&hpPool!==(d.hp||1),amount=node('strong',pooled?'is-pooled':'');if(pooled)amount.append(node('span','hp-now',String(value)),node('span','hp-sep','/'),node('span','hp-max',String(hpPool)));else amount.textContent=String(value);item.append(node('small','',label),amount);const guard=label==='HP'?shieldValue(instance):0;if(guard){item.classList.add('has-shield');item.setAttribute('aria-label','HP '+value+(pooled?' of '+hpPool:'')+', Shield '+guard);item.title='HP '+value+(pooled?' / '+hpPool:'')+' · Shield '+guard;const shield=node('em','tcg-health-shield','+'+guard);shield.setAttribute('aria-hidden','true');item.append(shield);}if(label!=='HP'&&value!==base)item.append(node('em',value>base?'live-positive':'live-negative',(value>base?'+':'')+(value-base)));live.append(item);}if(readyToAttack(player,instance))live.append(readySword());c.append(live);
 }

 if(instance&&player&&d.type==='character'){const state=awakeningState(player,instance,catalog,{showHand:player===game.players[revealedOwner]});if(state){c.dataset.awakeningState=state.state;c.dataset.awakeningLabel=state.label;c.dataset.awakeningDescription=state.description;}}
 const open=()=>{
  if(onInspect){onInspect(c);return;}
  if(instance&&app.classList.contains('tcg-choosing-blocker')&&c.classList.contains('is-eligible-blocker')&&canChooseBlocker(revealedOwner)){
   resolveDefense(instance.uid);return;
  }
  inspect(c);
 };
 c.addEventListener('tcg-inspect',open);
 c.addEventListener('click',e=>{if(!e.target.closest('button,select'))open();});c.addEventListener('keydown',e=>{if(e.target===c&&['Enter',' '].includes(e.key)){e.preventDefault();open();}});return c;
}
// How to Play (menu): sections from game/how-to-play.js, the first one open.
function rules(){const box=node('div','tcg-rules tcg-how-to-play');
 howToPlay.forEach((section,index)=>{const part=node('details','tcg-how-section');part.open=index===0;part.append(node('summary','',section.title));const body=node('div');for(const line of section.paragraphs){if(line.startsWith('• ')){const list=node('ul');for(const item of line.split(/\s*•\s*/).filter(Boolean))list.append(formattedNode('li','',item));body.append(list);}else body.append(formattedNode('p','',line));}part.append(body);box.append(part);});
 return box;}
let releaseDeckMenu=()=>{};
let settings=readSettings(),featureStorage=null,featureScope='guest',session=null,panels=null,saveStatus='';
function initializeFeatures(){
 try{featureStorage=localStorage;}catch{}
 featureScope=deckProfile.account?(deckProfile.account.mode||'profile')+':'+deckProfile.account.id:'guest';
 session=createMatchSession({storage:featureStorage,scope:featureScope,onStatus:message=>{saveStatus=message;document.querySelectorAll('[data-save-status]').forEach(n=>n.textContent=message);}});
 panels=featurePanels({node,button,popup,formatText,storage:featureStorage,scope:featureScope,getSettings:()=>settings,setSettings:value=>{settings=value;if(matchOptions&&!matchOptions.campaign)matchOptions.aiDifficulty=value.aiDifficulty;if(!value.handLock)document.querySelectorAll('.tcg-hand-raised').forEach(c=>c.classList.remove('tcg-hand-raised'));},game:()=>game,inspectUid:(uid,parent)=>{const card=app.querySelector('[data-card-uid="'+uid+'"]');if(card)inspect(card,{parent});},practice:id=>openDuelTab(practiceConfigs(),{ai:true,mulligan:false,startingPlayer:0,practice:id,aiDifficulty:'practice'}),replay:showReplay});
 installCardKeyboard(root,{enabled:()=>settings.keyboardCards&&!!game,onInspect:card=>inspect(card)});addEventListener('keydown',endTurnShortcut);addEventListener('keydown',e=>{if(!(e.ctrlKey||e.metaKey)||e.key.toLowerCase()!=='z'||e.shiftKey||!settings.keyboardCards||e.target.closest?.('input,textarea,select,[contenteditable="true"]')||document.querySelector('dialog[open]')||!undoStack.length||!undoAllowed())return;e.preventDefault();undoMove();});
 const save=()=>{if(game&&!online){session.capture(game,{persist:settings.autosave});session.flush();}};
 window.addEventListener('pagehide',save);document.addEventListener('visibilitychange',()=>{if(document.hidden)save();});
 const connection=()=>{if(!game||online)return;const n=document.querySelector('[data-connection]');if(n)n.textContent=navigator.onLine?'Connected · Match runs on this device':'Offline · Match continues on this device';};window.addEventListener('online',connection);window.addEventListener('offline',connection);
}
function captureMatch(){if(online||!game||!session?.record)return;updateCampaign(game,matchOptions.campaign);session.capture(game,{persist:settings.autosave});if(game.winner!==null&&matchOptions.campaign){campaignResult=recordCampaign(featureStorage,featureScope,game,matchOptions.campaign);}else if(game.winner!==null&&settings.trackBalance)recordBalance(featureStorage,featureScope,session.record);}
async function showReplay(){try{replayViewer(online?await online.frames():session?.record?.frames||[],{node,button,cardView,inspect,popup,releaseCardImages,unfitCard});}catch(e){onlineError(e);}}
function resumeMatch(record){openDuelTab(record.configs,record.options,{resume:record});}
let campaignResult=null;
let setupDraft=null,matchConfigs=null,matchOptions={mulligan:false,startingPlayer:0};
let revealedOwner=null,deferredHandoff=null,aiTimer=0,automationRevision=0,lastMove=null,autoPlayers=new Set(),automationStates=new Map();
let aiWorker=null,stopAIRequest=null,workerUnavailable=false;
function cancelAI(){clearTimeout(aiTimer);aiTimer=0;automationRevision++;stopAIRequest?.();}
async function chooseMatchAction(current,options){
 if(workerUnavailable||typeof Worker==='undefined')return chooseAIAction(current,options);
 try{
  aiWorker??=new Worker(new URL('./ai-worker.js',import.meta.url),{type:'module'});
  return await new Promise((resolve,reject)=>{
   const worker=aiWorker;
   const finish=()=>{
    worker.removeEventListener('message',receive);worker.removeEventListener('error',fail);stopAIRequest=null;
   };
   const fail=()=>{finish();reject(Error('The computer player could not start.'));};
   const receive=({data})=>{finish();if(data.error)reject(Error(data.error));else resolve(data.action);};
   stopAIRequest=()=>{finish();worker.terminate();aiWorker=null;resolve(null);};
   worker.addEventListener('message',receive);worker.addEventListener('error',fail);
   try{worker.postMessage({game:{...current,log:current.log.slice(-20),triggerEvents:[]},options});}catch{fail();}
  });
 }catch{
  aiWorker?.terminate();aiWorker=null;workerUnavailable=true;
  return chooseAIAction(current,options);
 }
}
function aiNeedsAction(){return !online&&automatedPlayer(game,{ai:matchOptions.ai,autoPlayers})!==null;}
function autoControl(owner=matchOptions.ai?0:decisionOwner(game)){
 const enabled=autoPlayers.has(owner),b=button(enabled?'Auto: On · Stop':'Auto',()=>{if(autoPlayers.has(owner))autoPlayers.delete(owner);else autoPlayers.add(owner);render();},'tcg-auto');
 b.setAttribute('aria-pressed',String(enabled));b.title=matchOptions.ai?'Play your moves automatically across turns until stopped':'Play this turn automatically';return b;
}

function scheduleAI(){
 cancelAI();if(view==='covered'||!aiNeedsAction()||zoomDialog?.open)return;const current=game,ticket=automationRevision;
 // Think during the presentation interval, rather than waiting before starting the worker.
 const readyAt=performance.now()+moveHoldMs;
 aiTimer=setTimeout(async()=>{
  aiTimer=0;if(game!==current||!aiNeedsAction())return;
  const owner=decisionOwner(game);let state=automationStates.get(owner);
  if(!state||state.turn!==game.turn){state={turn:game.turn,steps:0,used:new Set()};automationStates.set(owner,state);}
  const stillCurrent=()=>game===current&&automationRevision===ticket&&aiNeedsAction()&&!zoomDialog?.open;
  const fail=()=>{if(game!==current||automationRevision!==ticket)return;autoPlayers.delete(owner);error='Automatic play paused. Retry or continue manually.';view='play';render();cancelAI();const retry=button('Retry Auto',()=>{error='';render();});app.append(retry);};
  try{
   const action=state.steps>=64&&!game.pending&&game.phase!=='opening'?wrapUpAction(game):await chooseMatchAction(game,{used:state.used,difficulty:matchOptions.campaign?matchOptions.aiDifficulty:matchOptions.practice?'practice':settings.aiDifficulty});
   if(!stillCurrent())return;
   if(!action)throw Error('No legal automatic action is available.');
   aiTimer=setTimeout(()=>{
    aiTimer=0;if(!stillCurrent())return;
    try{
      const cue=describeMove(game,action,owner);
      const previous=game.active,before=game.logSerial;
      if(settings.explainAI){cue.text=cue.text.replace(/[.\s]*$/,'')+'.';cue.explanation=explainAIAction(game,action,owner).replace(/[.\s]*$/,'')+'.';}
      undoStack=[];applyAIAction(game,action);
      lastMove=action.kind==='attack'&&action.targetUid?{...cue,...targetedAttackFeedback(before)}:cue;
      if(action.key)state.used.add(action.key);state.steps++;
      if(game.endRequested){view='play';render();return;}
      if(!matchOptions.ai&&game.winner===null){
       refreshResponses();if(game.responseOwner!==null&&autoPlayers.has(game.responseOwner)){view='play';render();return;}
       if(action.kind==='end'){autoPlayers.delete(owner);handoff(game.active,'Your mana has refreshed.','play',previous);return;}
       if(game.pending){handoff(game.pending.needsRoll?game.active:1-game.active,game.pending.needsRoll?'Roll the critical die.':'Choose an attack recipient.',game.pending.needsRoll?'play':'defend');return;}
       if(owner!==game.active){autoPlayers.delete(owner);handoff(game.active,'Attack resolved. Resume your turn.','play');return;}
      }
      view=game.pending&&(!matchOptions.ai||game.active===1)?'defend':'play';render();
      if(previous===1&&game.active===0&&!game.pending)announce(autoPlayers.has(0)?'Your turn · Auto is on':'Your turn');
    }catch(e){fail();}
   },Math.max(0,readyAt-performance.now()));
  }catch(e){fail();}
 },0);
}

function clearBattleNotice(){document.querySelector('body>.tcg-status-box')?.remove();}
function enterMenu(className){
 clearBattleNotice();
 releaseDeckMenu();releaseDeckMenu=()=>{};
 cancelAI();resetEndTurn();endTurnArmedUntil=0;releaseFieldMotion();releaseDrawMotion();releasePassiveMotion();closeZoom();releaseHands();releaseCardSizing();releaseCardImages(app);releasePlacements();releaseStatusHUD();
 document.body.classList.remove('tcg-match');document.body.classList.add('tcg-menu');root.classList.remove('tcg-private');app.className=className;app.replaceChildren();
}
function leaveDuel(){online?.close();setOnlineEngine(null);captureMatch();session?.flush();try{sessionStorage.removeItem('ml-tcg-active-duel');}catch{}returnFromDuel({token:duelToken,returnTo:matchOptions.campaign?'/webpages/apps/tcg/?campaign=1#play':duelReturnTo});}
function menuReturnButton(){const back=button('Go Back to Menu',()=>{},'tcg-exit-button');const reset=confirmTurn(back,()=>leaveDuel(),{confirmation:'Confirm Go Back to Menu'});back.addEventListener('click',()=>back.closest('dialog')?.addEventListener('close',reset,{once:true}),{once:true});return back;}
function showCampaign(){
 enterMenu('tcg-setup-screen');
 const saved=session?.read(),resume=saved?.options?.campaign?button(saved.game.winner===null?'Resume Campaign Mission':'View Last Mission Result',()=>resumeMatch(saved),'tcg-primary'):null;
 app.append(campaignScreen({storage:featureStorage,scope:featureScope,resume,guide:()=>popup('How to Play',rules()),practice:()=>panels.practiceMenu(),back:modes,start:id=>{
  try{const launch=campaignLaunch(id);const brief=missionBrief(launch.options.campaign);
   const start=button('Begin Mission',()=>{try{dialog.close();openDuelTab(launch.configs,launch.options);}catch(e){popup('Unable to start',node('p','tcg-error',e.message));}},'tcg-primary');
   brief.append(start);const dialog=popup('Mission briefing',brief,{closeOnly:true});
  }catch(e){popup('Campaign unavailable',node('p','tcg-error',e.message));}
 }}));
}
function modes(){
 enterMenu('tcg-mode-screen');
 const heading=node('div','tcg-menu-heading');heading.append(node('h2','','Choose Your Mode'),node('p','tcg-muted','Learn the basics, practise a full duel, or play with a friend.'));
 const choices=node('div','tcg-mode-choices');choices.setAttribute('aria-label','Game modes');
 const modesList=[
  {title:'Guided Campaign',tag:'START HERE',description:'Short lessons with 10–14-card decks, prepared hands and clear objectives.',action:'Learn to play →',symbol:'✦',open:showCampaign,recommended:true},
  {title:'Play against AI',tag:'SOLO DUEL',description:'A full game with your saved deck. Choose your opponent’s difficulty.',action:'Set up duel →',symbol:'◇',open:()=>setup(true)},
  {title:'Same-device game',tag:'LOCAL MULTIPLAYER',description:'Share one screen with a friend. Your hands stay hidden between turns.',action:'Set up players →',symbol:'VS',open:()=>setup(false)},
  {title:'Online game',tag:'PLAY WITH A FRIEND',description:'Create a room or enter a six-character code. Guests are welcome.',action:'Create or join →',symbol:'↔',open:()=>onlineSetup()}
 ];
 for(const mode of modesList){
  const tile=button('',mode.open,'tcg-mode-choice'+(mode.recommended?' is-recommended':'')),emblem=node('span','tcg-mode-emblem'),copy=node('span','tcg-mode-copy');
  emblem.setAttribute('aria-hidden','true');emblem.append(cardBack(),node('span','tcg-mode-symbol',mode.symbol));
  copy.append(node('span','tcg-mode-status',mode.tag),node('strong','',mode.title),node('span','tcg-mode-description',mode.description));
  tile.append(emblem,copy,node('span','tcg-mode-arrow',mode.action));choices.append(tile);
 }
 if(rememberedRoom())choices.append(button('Rejoin Last Online Room',()=>onlineSetup(rememberedRoom()),'tcg-text-button'));
 const foot=node('div','tcg-mode-footer'),facts=node('div','tcg-mode-facts'),links=node('nav','tcg-mode-links');links.setAttribute('aria-label','Game resources');facts.append(node('span','','Full duels: 40 cards'),node('span','','Campaign: 10–14 cards'));links.append(button('Card Library',()=>showLibrary(),'tcg-text-button'),button('How to Play',()=>popup('How to Play',rules()),'tcg-text-button'),button('Settings',()=>panels.settings(),'tcg-text-button'),button('Practice',()=>panels.practiceMenu(),'tcg-text-button'),button('Balance Notebook',()=>panels.balance(),'tcg-text-button'));foot.append(facts,links);
 const decks=savedDeckSection({storage:deckProfile,cardView,inspect,popup,releaseCardImages,unfitCard});
 releaseDeckMenu=decks.dispose;app.append(heading);const saved=session?.read();if(saved){const resume=node('section','tcg-resume-match');resume.append(node('h3','',saved.game.winner===null?'Continue Your Duel':'Last Completed Duel'),node('p','',saved.game.players.map(p=>p.name).join(' vs ')+' · Turn '+saved.game.turn+' · Saved '+new Date(saved.savedAt).toLocaleString()),button(saved.game.winner===null?'Resume Match':'View Result & Replay',()=>resumeMatch(saved)));app.append(resume);}app.append(choices,decks.element,foot);deckProfile.initialize();formatParagraphs(app);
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
  const picker=select([],'Player '+(i+1)+' deck'),preview=node('div','tcg-setup-preview'),summary=node('p','tcg-selected-deck-summary'),strategy=node('p','tcg-muted tcg-selected-deck-strategy');
  let options=[],chosen=null;
  const paint=()=>{
   chosen=options.find(deck=>deck.id===picker.value)||options[0];if(!chosen)return;
   releaseCardImages(preview);for(const card of preview.children)unfitCard(card);
   preview.replaceChildren(cardView(catalog[chosen.leader]),cardView(catalog[chosen.district]));
   const analysis=inspectDeck(chosen);summary.textContent=analysis.total+' cards · '+catalog[chosen.leader].name+' · '+catalog[chosen.district].name+(analysis.errors.length?' · '+analysis.errors.join(' '):'');
   strategy.textContent=chosen.description||'';strategy.hidden=!strategy.textContent;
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
  panel.append(fields,summary,strategy,preview);form.append(panel);
  configs.push(()=>({name:name.value,deckId:chosen.id,presetId:chosen.preset?chosen.id:null,deckName:chosen.name,leader:chosen.leader,district:chosen.district,deck:[...chosen.deck]}));
 }
 if(ai){const difficulty=select(Object.entries(aiLevels).map(([key,d])=>[key,d.label]),'AI difficulty');difficulty.value=settings.aiDifficulty;difficulty.onchange=()=>{settings=writeSettings({...settings,aiDifficulty:difficulty.value},featureStorage).value;};form.append(actionField('AI difficulty',difficulty));}
 const opening=node('input');opening.type='checkbox';opening.checked=matchOptions.mulligan;const openingLabel=node('label','tcg-opening-option');openingLabel.append(opening,node('span','','Opening Redraw'),node('small','','Each player may replace cards once.'));form.append(openingLabel);
 const footer=node('div','tcg-setup-footer'),status=node('p','tcg-error');status.setAttribute('role','alert');const start=node('button','tcg-primary','Begin Duel →');start.type='submit';footer.append(node('span','tcg-muted','Build and edit decks in Saved Decks on the mode menu.'),start);form.append(status,footer);
 form.onsubmit=e=>{e.preventDefault();try{const configsValue=configs.map(f=>f());for(const [i,c]of configsValue.entries()){const message=inspectDeck(c).errors[0];if(message){choosePlayer(i);throw Error(c.name+': '+message);}}setupDraft=configsValue;openDuelTab(configsValue,{mulligan:opening.checked,startingPlayer:0,ai,aiDifficulty:settings.aiDifficulty});status.textContent='';}catch(e){status.textContent=e.message;}};
 app.append(form);formatParagraphs(app);
}
function openDuelTab(configs,options,{resume=null,replaceConfirmed=false}={}){
 const existing=session?.read();if(!resume&&!replaceConfirmed&&existing?.game.winner===null){const content=node('div');content.append(node('p','','Starting this duel replaces the unfinished match saved on this device. Resume it, or start the new duel.'),button('Resume Saved Match',()=>{dialog.close();resumeMatch(existing);}),button('Start New Duel',()=>{dialog.close();openDuelTab(configs,options,{replaceConfirmed:true});},'tcg-primary'));const dialog=popup('Saved Duel Available',content,{closeOnly:true});return;}

 const token=crypto.randomUUID(),key='tcg-duel-launch:'+token,url=new URL('/webpages/apps/tcg/play.html',location.origin);url.searchParams.set('duel',token);
 const matchTab=window.open('about:blank','_blank');
 if(!matchTab)throw Error('Allow pop-ups for this site to open your duel in a new tab.');
 try{
  matchTab.sessionStorage.setItem(key,JSON.stringify({configs,options,resume,returnTo:location.origin+(options.campaign?'/webpages/apps/tcg/?campaign=1#play':lobbyPath)}));
  listenForDuelReturn(token,()=>{window.focus();game=null;if(options.campaign)showCampaign();else modes();root.scrollIntoView({block:'start'});});
  matchTab.opener=null;matchTab.location.replace(url.href);
 }catch(error){matchTab.close();throw Error('Unable to open the duel tab. Please try again.');}
}
function restoreDuelLaunch(){
 const url=new URL(location.href),token=url.searchParams.get('duel');if(!token)return false;
 const key='tcg-duel-launch:'+token,payload=sessionStorage.getItem(key);sessionStorage.removeItem(key);url.searchParams.delete('duel');history.replaceState(null,'',url.href);
 if(!payload)return false;
 try{const {configs,options,resume,returnTo}=JSON.parse(payload);duelToken=token;duelReturnTo=safeLobbyURL(returnTo,location.origin);beginDuel(configs,options,resume);return true;}catch(error){game=null;return false;}
}
function restoreLiveMatch(){
 if(embeddedLobby)return false;try{const id=sessionStorage.getItem('ml-tcg-active-duel'),saved=session.read();if(!id||saved?.id!==id)return false;beginDuel(saved.configs,saved.options,saved);return true;}catch{return false;}
}
// At the start of a game, prepare every card either player can see this match (both decks,
// hands, fields, armories) while the browser is idle, so their faces and rules text are ready
// before they are first drawn. Cards are read from the card file this page loaded, so each new
// game uses your latest card edits.
function warmMatchCards(){
 const ids=new Set();for(const p of game?.players||[])for(const list of [p.deck,p.hand,p.armory,p.discard])for(const entry of list||[])ids.add(typeof entry==='string'?entry:entry?.id);
 for(const p of game?.players||[])for(const c of [p.district,...p.characters,...p.locations,...(p.spells||[])])if(c)ids.add(c.id);
 const queue=[...ids].filter(id=>catalog[id]),idle=window.requestIdleCallback||(fn=>setTimeout(()=>fn({timeRemaining:()=>8}),30));
 const step=deadline=>{while(queue.length&&deadline.timeRemaining()>2){try{cardFace(catalog[queue.pop()],{hydrate:false});}catch{}}if(queue.length)idle(step);};idle(step);
}
function beginDuel(configs,options,resume=null){
 campaignResult=null;boardGuideOpen=null;cancelAI();deferredHandoff=null;lastMove=null;autoPlayers=new Set();automationStates=new Map();matchConfigs=structuredClone(configs);matchOptions={...options};error='';undoStack=[];clearPlacements();if(resume){game=restoreGame(session.restore(resume));}else{matchConfigs=matchConfigs.map(config=>{
  const preset=deckPresets.find(deck=>deck.id===config.presetId);
  return preset?{...config,deckName:preset.name,leader:preset.leader,district:preset.district,deck:[...preset.deck]}:config;
 });game=createGame(matchConfigs,Math.random,matchOptions);if(options.practice)preparePractice(game,options.practice);if(options.campaign)prepareCampaign(game,options.campaign);session.begin(matchConfigs,matchOptions);}captureMatch();session.flush();try{sessionStorage.setItem('ml-tcg-active-duel',session.record.id);}catch{}warmMatchCards();
 if(resume?.game.winner!==null&&resume){view='play';render();return;}
 handoff(game.phase==='opening'?game.openingPlayer:decisionOwner(game),game.phase==='opening'?'Review your opening hand privately.':'Your first turn awaits.',game.phase==='opening'?'opening':game.pending&&!game.pending.needsRoll?'defend':'play');
 if(!resume&&options.campaign?.mode==='guided'){boardGuideOpen=true;showBoard(game.players[0]);}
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
 clearBattleNotice();
 if(online){view=game.pending&&onlineView.seat!==game.active?'defend':'play';render();return;}
 captureMatch();refreshResponses();if(!matchOptions.ai&&game.responseOwner!==null&&!autoPlayers.has(game.responseOwner)){deferredHandoff=[player,message,next,previousPlayer];if(game.responseOwner===revealedOwner){view='play';render();return;}player=game.responseOwner;message=game.players[game.responseOwner].name+' can take an action.';next=game.pending?'defend':'play';}
 if(matchOptions.ai){view=next==='defend'&&player===0?'defend':'play';render();return;}
 cancelAI();resetEndTurn();endTurnArmedUntil=0;releaseFieldMotion();releaseDrawMotion();releasePassiveMotion();closeZoom();releaseHands();releaseCardSizing();releaseCardImages(app);releasePlacements();releaseStatusHUD();document.body.classList.remove('tcg-menu');document.body.classList.add('tcg-match');view='covered';app.className='tcg-covered';app.replaceChildren();root.classList.add('tcg-private');
 const cover=node('section','tcg-handoff');cover.setAttribute('aria-label','Private player handoff');
 const recipient=game.players[player].name;
 if(previousPlayer!==null)cover.append(node('p','tcg-handoff-ended','Turn complete'));
 cover.append(node('p','tcg-eyebrow','PASS THE DEVICE TO'),node('h2','tcg-handoff-player',recipient),node('p','tcg-handoff-phase',next==='opening'?'Review your opening hand':next==='defend'?'Your response · Choose a target':previousPlayer!==null?'Your turn · Turn '+game.turn:game.pending?'Respond to the attack':'Continue your turn'),node('p','',message),node('p','tcg-muted','Both hands are hidden. Pass the device now, then let the named player reveal.'));
 const label=next==='opening'?'Reveal My Hand':next==='defend'?'Choose a Target':'Start My Turn';
 const reveal=button(label,()=>{
  root.classList.remove('tcg-private');view=next;render();
  if(next==='defend'&&canChooseBlocker(player))showBoard(game.players[player]);
 },'tcg-primary');
 cover.append(reveal);app.append(cover);reveal.focus({preventScroll:true});
}
function area(title,items,renderer){const section=node('section','tcg-area');section.append(node('h3','tcg-area-title',title));const row=node('div','tcg-card-row');if(!items.length)row.append(node('p','tcg-empty','None in play'));for(const item of items)row.append(renderer(item));section.append(row);return section;}

function availableActions(player,owner,dialog){
 const content=node('div','tcg-available-actions'),tabs=node('div','tcg-board-tabs'),grid=node('div','tcg-library-grid tcg-board-grid tcg-actions-grid');
 const sources=new Map([...app.querySelectorAll('.tcg-board-active .tcg-card[data-card-uid]')].map(card=>[card.dataset.cardUid,card]));
 const units=[...player.characters,...player.locations];
 const handCards=[...app.querySelectorAll('.tcg-private-hand .tcg-card-row > .tcg-card')];
 const playItems=player.hand.flatMap((id,index)=>{
  if(!handAvailability(game,index,owner).enabled)return [];
  const d=catalog[id],source=handCards[index],simple=!d.summonRequirement&&!isAttackSkill(d);
  const label=isSpell(d)?'Cast':d.type==='equipment'?'Store':'Play';
  return [{d,source,label:simple?label:'Choose & Play',commit:simple?()=>{
   const playCard=payment=>execute(()=>play(game,index,'',{payment}));
   if(d.type!=='equipment'&&needsManaChoice(d.cost))choosePayment(d.cost,playCard,owner,{label:label+' '+d.name});
   else playCard(null);
  }:null}];
 });
 const attackItems=units.flatMap(unit=>{
  if(!readyToAttack(player,unit))return [];
  const attacks=characterAttacks(unit).filter(({id,d})=>canUseAttack(player,unit,id,d));
  const single=attacks.length===1&&!(attacks[0].d.maxTargets>1&&!attacks[0].d.targeted);
  return [{d:definition(unit),unit,source:sources.get(unit.uid),label:single?'Attack':'Choose Attack',
   preferAction:section=>section.classList.contains('tcg-attack-action'),commit:single?()=>previewAttack(unit.uid,attacks[0].id):null}];
 });
 const abilityItems=[player.district,...units,...(player.spells||[])].flatMap(unit=>{
  const active=[unit,...unit.skills||[],...unit.equipment||[]].flatMap(source=>cardAbilities(definition(source))
   .filter(a=>['activated','on-summon','on-play'].includes(a.trigger)&&abilityState(game,source,a).enabled)
   .map(a=>[source.uid,a.id]));
  return active.length?[{d:definition(unit),unit,source:sources.get(unit.uid),label:'Choose Ability',
   preferAction:section=>active.some(([uid,id])=>section.dataset.sourceUid===uid&&section.dataset.abilityId===id)}]:[];
 });
 const groups=[['Play',playItems],['Attack',attackItems],['Abilities',abilityItems]];
 const controls=groups.map(([label,items])=>button(label+' · '+items.length,()=>paint(items),'tcg-board-tab'));
 function paint(items){
  releaseCardImages(grid);unfitCards(grid);grid.replaceChildren();
  controls.forEach((control,index)=>control.setAttribute('aria-pressed',String(items===groups[index][1])));
  if(!items.length){reserveBoardStack(grid,[]);const spacer=node('div','tcg-action-empty-slot');spacer.setAttribute('aria-hidden','true');grid.append(spacer,node('p','tcg-muted tcg-actions-empty','No cards available for this action.'));return;}
  reserveBoardStack(grid,items.map(item=>item.unit).filter(Boolean));
  for(const {d,unit,source,label,commit,preferAction} of items){
   if(!source)continue;
   const tile=node('section','tcg-board-overview-card');
   const details=()=>inspect(source,{parent:dialog,preferAction});
   const face=cardView(d,unit,unit?player:null,{onInspect:details});
   const action=button(label,commit||details,'tcg-primary');action.setAttribute('aria-label',label+' '+d.name);
   if(items===playItems&&d.type!=='equipment')costPreview(action,d.cost,owner);
   tile.append(boardCardFrame(face,unit,details),action);grid.append(tile);
  }
 }
 tabs.setAttribute('aria-label','Action type');
 tabs.append(...controls);content.append(tabs,grid);
 paint(groups.find(([,items])=>items.length)?.[1]||playItems);
 return content;
}

async function showBattleLog(){
 let entries,frames;try{entries=online?await online.log():game.log;frames=online?await online.frames():session?.record?.frames||[];}catch(e){onlineError(e);return;}
 const content=node('div','tcg-battle-log'),exportButton=button('Export Battle Log',()=>{});let dialog;
 content.append(exportButton,button('Replay Actions',showReplay),node('p','tcg-muted','Latest turn first · Actions in play order · Click a card name for details'));
 for(const turn of logTurns(entries)){
  const section=node('section','tcg-log-turn'),heading=node('h3'),list=node('ol','tcg-log');eventText(heading,turn.turn?'Turn '+turn.turn+' · '+game.players[turn.active].name:'Opening Hands',{players:game.players});
  for(const entry of turn.entries){const line=node('li','tcg-log-entry');line.dataset.eventType=entry.type;line.style.setProperty('--log-depth',Math.min(entry.depth||0,4));if(entry.depth)line.classList.add('is-reaction');eventText(line,entry.message,{players:game.players,onCard:d=>{const state=logCardState(d,entry,entries.indexOf(entry),frames,game);inspect(cardView(d,state?.card,state?.player),{parent:dialog,back:()=>zoomDialog?.close()});}});list.append(line);}section.append(heading,list);content.append(section);
 }
 exportButton.onclick=()=>{
  const copy=content.cloneNode(true);copy.querySelectorAll(':scope>button').forEach(n=>n.remove());let css='';for(const sheet of document.styleSheets)if(/formatter\.css/.test(sheet.href||''))try{css+=[...sheet.cssRules].map(r=>r.cssText).join('\n');}catch{}
  const html='<!doctype html><html><head><meta charset="utf-8"><title>Battle Log</title><style>body{background:#241c28;color:#eee3cd;font:14px/1.4 Arial,sans-serif;max-width:1000px;margin:30px auto;padding:20px}.tcg-log{list-style:none;padding:0}.tcg-log-entry{margin:1px 0 1px calc(var(--log-depth,0)*16px);padding:1px 0}.is-reaction{border-left:2px solid #bfa16b55;padding-left:12px}.tcg-log-card{font:inherit;border:0;background:none;padding:0}h3{color:#efd49b}'+css+'</style></head><body>'+copy.outerHTML+'</body></html>';
  const url=URL.createObjectURL(new Blob([html],{type:'text/html;charset=utf-8'})),link=document.createElement('a');link.href=url;link.download='mystical-legends-battle-log.html';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
 };dialog=popup('Battle Log',content);
}

function showMana(player){
 const content=node('div','tcg-mana-inspection');
 for(const color of elements){const row=node('div',(player.mana[color]||0)>0?'has-mana':'is-empty'),image=node('img');image.src=color==='colorless'?'/webpages/apps/tcg/shared/mana-colorless.svg':'/images/mlg-assets/Characters/c-roles/'+color+'.svg';image.alt='';row.append(image,node('span','',color[0].toUpperCase()+color.slice(1)),node('strong','',String(player.mana[color]||0)));content.append(row);}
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
 const deck=node('div','tcg-pile tcg-deck-pile');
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

// Board reuse, decided automatically: every redraw builds each side off-screen and compares it
// with the side on screen. An identical side is kept as it is; when only some field cards
// changed, just those cards are swapped in; anything else replaces the side. Nothing lists what
// a board shows, so card or effect changes need no code.
const boardMemory=new WeakMap();
function seats(){const ownIndex=online?onlineView.seat:matchOptions.ai?0:game.responseOwner??(game.pending&&view==='defend'?1-game.active:game.active);return{ownIndex,canAct:online?game.online.canAct:ownIndex===game.active&&!game.pending&&game.responseOwner===null};}
const isFieldCard=node=>node.parentElement?.classList.contains('tcg-free-field')&&node.dataset?.cardUid;
// The board's markup with each field card left as a placeholder (the "skeleton"), plus one
// fingerprint per field card. Mounting details (drag layer, entrance fade, keyboard serials) are
// ignored, and attributes are compared in sorted order.
function boardFingerprint(section){
 const cards=new Map();let parts=[];
 const walk=node=>{
  if(node.nodeType===3){parts.push(node.data);return;}if(node.nodeType!==1)return;
  if(node!==section&&isFieldCard(node)){const outer=parts;parts=[];walk2(node);cards.set(node.dataset.cardUid,parts.join('\u0001'));parts=outer;parts.push('<card '+node.dataset.cardUid+'>');return;}
  walk2(node);
 },walk2=node=>{
  const attrs=[];for(const a of node.attributes){if(a.name==='data-keyboard-id')continue;const value=a.name==='style'?a.value.replace(/(?:z-index|opacity): [^;]*;? ?/g,'').trim():a.value;if(a.name==='style'&&!value)continue;attrs.push(a.name+'='+value);}
  parts.push('<'+node.tagName+' '+attrs.sort().join(' ')+'>');for(const child of node.childNodes)walk(child);parts.push('</>');
 };
 walk(section);return{skeleton:parts.join('\u0001'),cards};
}
const fieldCardsOf=section=>new Map([...section.querySelectorAll('.tcg-free-field>[data-card-uid]')].map(c=>[c.dataset.cardUid,c]));
function keptBoards(){return !game||game.phase==='opening'||game.winner!==null||view==='covered'?new Set():new Set(app.querySelectorAll(':scope>.tcg-board'));}
function placeBoard(player,interactive,options){
 const role=options.own?'own':'opponent',fresh=board(player,interactive,options),{skeleton,cards}=boardFingerprint(fresh),memo={role,skeleton,cards,objects:[game,player,...(player.spells||[])]};
 const old=[...app.querySelectorAll(':scope>.tcg-board')].find(el=>boardMemory.get(el)?.role===role),previous=old&&boardMemory.get(old);
 if(previous&&previous.skeleton===skeleton&&previous.objects.length===memo.objects.length&&previous.objects.every((x,i)=>x===memo.objects[i])){
  // Same layout around the cards: keep the on-screen side, and swap in only the field cards whose
  // markup or game object changed. Kept cards get the fresh build's lazy menus.
  const oldCards=fieldCardsOf(old),freshCards=fieldCardsOf(fresh);
  for(const [uid,freshCard]of freshCards){
   const oldCard=oldCards.get(uid);if(!oldCard)continue;
   if(previous.cards.get(uid)===cards.get(uid)&&cardInstances.get(oldCard)===cardInstances.get(freshCard)){
    for(const card of [freshCard,...freshCard.querySelectorAll('[data-card-uid]')]){const target=card===freshCard?oldCard:[...oldCard.querySelectorAll('[data-card-uid="'+CSS.escape(card.dataset.cardUid)+'"]')].find(t=>t.tagName===card.tagName&&t.className===card.className);if(target)for(const map of [actionFactories,cardInstances,cardDefinitions])if(map.has(card))map.set(target,map.get(card));}
   }else{unmount(oldCard);unfitCards(oldCard);unpinStatus(oldCard);releaseCardImages(oldCard);oldCard.replaceWith(freshCard);}
  }
  discardBoard(fresh);boardMemory.set(old,memo);rewireBoard(old);return old;
 }
 if(old){releaseCardImages(old);old.remove();}
 boardMemory.set(fresh,memo);return fresh;
}
function discardBoard(section){for(const card of section.querySelectorAll('.tcg-field-card'))unmount(card);unfitCards(section);unpinStatus(section);releaseCardImages(section);}
function rewireBoard(section){
 refitCards(section);repinStatus(section);
 for(const field of section.querySelectorAll('.tcg-free-field')){const cards=[...field.querySelectorAll(':scope>.tcg-field-card')];cards.forEach((card,i)=>movable(card,card.dataset.cardUid,{index:i,total:cards.length}));}
 for(const card of section.querySelectorAll('.tcg-move-source,.tcg-move-target'))card.classList.remove('tcg-move-source','tcg-move-target');
}
function board(player,interactive,{own=interactive,ownIndex=game.players.indexOf(player),canAct=interactive}={}){const section=node('section','tcg-board '+(own?'tcg-board-active':'tcg-board-opponent'));section.setAttribute('aria-label',player.name+' field');const points=formattedNode('strong','tcg-dp',dp(player)+' DP');points.setAttribute('aria-label',player.name+': '+dp(player)+' district points');section.append(points,sharedSpells(canAct,ownIndex,player));pinPoints(points);if(!own)section.append(opponentHand(player.hand.length,player));else{const lesson=lessonProgress(game),label=lesson.length?'Lesson '+lesson.filter(s=>s.done).length+'/'+lesson.length:'Board State',openBoard=button(label,()=>showBoard(player),'tcg-board-browser');openBoard.title=lesson.length?'Board State & lesson guide':'View Board State';section.append(openBoard);}
 section.append(area('District & locations',[player.district,...player.locations],c=>{const card=cardView(definition(c),c,player);if(!c.hp)card.classList.add('tcg-defeated');mountStatus(card,c,game,interactive);const locationAttacks=definition(c).type==='location'?characterAttacks(c):[];if(interactive&&c.hp&&(cardAbilities(definition(c)).length||locationAttacks.length))actionFactories.set(card,()=>{const actions=node('div','tcg-card-actions');if(game.active===game.players.indexOf(player)&&!game.pending)for(const option of locationAttacks)actions.append(attackSection(player,c,option));appendAbilities(actions,player,c);return actions;});card.dataset.cardUid=c.uid;return card;}));
 if(player.ruins.length)section.append(node('p','tcg-ruins','Retained mana sources: '+player.ruins.map(c=>definition(c).name).join(', ')));
 section.append(area('Characters',player.characters,c=>{
  const d=definition(c),card=cardView(d,c,player);
  if(c.rested)card.classList.add('tcg-resting');mountStatus(card,c,game,interactive);mountAttachments(card,c,{inspectItem:inspectAttachment,inspectCharacter:()=>inspect(card)});
  if(interactive)actionFactories.set(card,()=>{const actions=node('div','tcg-card-actions');const attacks=characterAttacks(c);for(const option of attacks.filter(o=>o.kind==='printed'))actions.append(attackSection(player,c,option));
   appendAbilities(actions,player,c);
   for(const item of [...c.skills,...c.equipment])appendAbilities(actions,player,item,c);
   // Skill attacks and attacks printed on attached Skills/Equipment (they use this character's stats).
   for(const option of attacks.filter(o=>o.kind!=='printed'))actions.append(attackSection(player,c,option));
   appendArmoryEquip(actions,player,c);
   return actions;
  });card.dataset.cardUid=c.uid;return card;
 }));
 const field=node('div','tcg-free-field');field.setAttribute('aria-label',player.name+' battlefield');
 const fieldCards=[...section.querySelectorAll('.tcg-card:not(.tcg-shared-spell)')];
 if(matchOptions.ai&&!own){const sorted=[...fieldCards].sort((a,b)=>{const rank=c=>{const unit=cardInstances.get(c);return unit?.minion?0:definition(unit).type==='character'?1:definition(unit).type==='location'?2:3;};return rank(a)-rank(b);});arrangeField(sorted.map(c=>c.dataset.cardUid));section.style.setProperty('--ai-card-height',Math.max(76,170-fieldCards.length*5)+'px');}
 for(const [i,card]of fieldCards.entries()){field.append(card);movable(card,card.dataset.cardUid,{index:i,total:fieldCards.length,enabled:interactive,invertY:!own});}
 if(own&&!interactive){
  const options=new Map(canChooseBlocker(ownIndex)?defenseOptions(game).map(o=>[o.card.uid,o]):[]);
  for(const card of fieldCards){
   const unit=cardInstances.get(card),option=options.get(unit?.uid);
   if(option)card.classList.add('is-eligible-blocker');
   actionFactories.set(card,()=>{
    const controls=node('div','tcg-card-actions');
    if(!unit)return controls;
    appendReactions(controls,unit);
    for(const item of [...unit.skills||[],...unit.equipment||[]])appendReactions(controls,item);
    if(option){
     const hit=button('',()=>resolveDefense(unit.uid),'tcg-primary');
     formatText(hit,blockLabel(option)+' · '+damagePreview(game,unit)+' damage');
     costPreview(hit,{colorless:option.cost},ownIndex);controls.append(hit);
    }
    return controls;
   });
  }
 }


 for(const area of [...section.querySelectorAll('.tcg-area')])area.remove();section.append(field,piles(player));for(const card of fieldCards){const label=card.querySelector(':scope>.tcg-field-status');if(label)pinStatus(card,label);}for(const corner of ['tl','tr','bl','br']){const ornament=node('span','tcg-field-embroidery '+corner);ornament.setAttribute('aria-hidden','true');section.append(ornament);}return section;}
// Bootstrap's `legend+*` rule (for floated fieldset legends, unused here) makes the browser restyle
// every card on the table whenever the table gains or loses a child, which a redraw always does.
// The game page drops that one rule; the site header keeps the rest of Bootstrap.
let siblingRuleDropped=false;
function dropSiblingRule(){if(siblingRuleDropped)return;let pending=false;for(const sheet of document.styleSheets){let rules;try{rules=sheet.cssRules;}catch{pending=true;continue;}for(let i=rules.length-1;i>=0;i--)if(rules[i].selectorText&&/(^|,)\s*legend\s*\+\s*\*\s*($|,)/.test(rules[i].selectorText)){sheet.deleteRule(i);siblingRuleDropped=true;}}if(!siblingRuleDropped&&pending)addEventListener('load',dropSiblingRule,{once:true});}
dropSiblingRule();addEventListener('load',dropSiblingRule,{once:true});
// Reset the table's classes without touching the ones that stay (a class change on the table
// restyles every card on it, which was most of a phone redraw).
function tableClass(){for(const cls of [...app.classList])if(cls!=='tcg-table'&&cls!=='tcg-controls-collapsed')app.classList.remove(cls);app.classList.add('tcg-table');}
function render(){clearBattleNotice();if(!game){modes();return;}if(view==='covered')return;refreshResponses();captureMatch();if(deferredHandoff&&game.responseOwner===null){const args=deferredHandoff;deferredHandoff=null;if(args[0]===revealedOwner){view=args[2];render();}else handoff(...args);return;}cancelAI();resetEndTurn();endTurnArmedUntil=0;releaseFieldMotion();const departures=game.winner===null?fieldDepartures(game,app):[];releaseDrawMotion();releasePassiveMotion();closeZoom();releaseHands();releaseCardSizing();const keep=keptBoards();for(const child of app.children)if(!keep.has(child))releaseCardImages(child);releasePlacements();releaseStatusHUD();document.body.classList.remove('tcg-menu');document.body.classList.add('tcg-match');tableClass();for(const child of [...app.children])if(!keep.has(child))child.remove();
 const place=node=>{const first=app.querySelector(':scope>.tcg-board');if(first)app.insertBefore(node,first);else app.append(node);};
 if(game.phase==='opening'){if(aiNeedsAction()){app.className='tcg-covered';const cover=node('section','tcg-handoff');cover.append(node('h2','','Opponent is choosing an opening hand…'));app.append(cover);scheduleAI();}else openingHand();return;}
 if(game.winner!==null){app.className='tcg-covered';const win=node('section','tcg-handoff tcg-match-result'),heading=node('header','tcg-result-heading'),actions=node('nav','tcg-result-actions');heading.append(node('span','tcg-result-sigil','✦'),node('p','tcg-eyebrow','DUEL COMPLETE'),node('h2','',game.players[game.winner].name+' wins!'),node('p','tcg-result-reason',game.log.at(-1)?.message));actions.setAttribute('aria-label','Match results actions');actions.append(button('Battle Log',showBattleLog,'tcg-log-button'),button('Replay Match',showReplay),button('Balance Notebook',()=>panels.balance()),button('Go Back to Menu',()=>leaveDuel(),'tcg-exit-button'));const discards=node('div','tcg-result-discards');for(const player of game.players)discards.append(discardPile(player,{showOwner:true}));if(!online&&matchOptions.campaign){const m=missionFor(matchOptions.campaign.id);heading.append(node('p','tcg-muted',game.winner===0?((campaignResult?.saved?'Mission cleared · ':'Mission cleared (progress could not be saved) · ')+(campaignResult?.medals||0)+' / 2 medals'):'Mission failed · Retry from the campaign map.'),node('p','tcg-muted',m?.name||'Campaign'));actions.append(button('Campaign Map',()=>leaveDuel(),'tcg-primary'));}win.append(heading,actions,feedbackView(game,{node}),discards);app.append(win);return;}
 const {ownIndex,canAct}=seats(),p=game.players[ownIndex],toolbar=node('div','tcg-toolbar');revealedOwner=ownIndex;const turnLabel=node('div','tcg-turn-label');turnLabel.append(node('strong','',game.players[game.active].name),node('span','','Turn '+game.turn));toolbar.append(turnLabel);place(toolbar);
 place(pauseControl());
 const mana=node('aside','tcg-mana');mana.setAttribute('aria-label','Available mana');mana.append(node('span','','MANA'));for(const color of elements){if(!(p.mana[color]>0))continue;const orb=node('span','mana-'+color);orb.classList.add((p.mana[color]||0)>0?'has-mana':'is-empty');orb.title=color+' mana';orb.setAttribute('aria-label',(p.mana[color]||0)+' '+color+' mana');orb.append(node('strong','',String(p.mana[color]||0)));const image=node('img');image.src=color==='colorless'?'/webpages/apps/tcg/shared/mana-colorless.svg':'/images/mlg-assets/Characters/c-roles/'+color+'.svg';image.alt=color;orb.append(image);mana.append(orb);}place(mana);

 {const theirs=placeBoard(game.players[1-ownIndex],false,{own:false,ownIndex,canAct}),mine=placeBoard(p,canAct,{own:true,ownIndex,canAct});if(!theirs.isConnected){if(mine.isConnected)app.insertBefore(theirs,mine);else app.append(theirs);}if(!mine.isConnected)app.append(mine);
 }
 const buildArmory=()=>area('Armory',p.armory,item=>{const d=definition(item),card=cardView(d);actionFactories.set(card,()=>{if(!canAct)return node('div');const target=cardChoice(p.characters.map(c=>[c.uid,definition(c).name+' · '+c.hp+' HP']),'Equip '+d.name+' to'),actions=node('div','tcg-card-actions'),equipButton=actionButton('Equip',payment=>execute(()=>equip(game,item.uid,target.value,{payment})),d);equipButton.beforeAction=()=>ensureChoices([target]);actions.append(actionSection('Equip '+d.subtype,actionField('Equip to',target),equipButton));return actions;});return card;});
 const hand=area('Your private hand',[],()=>{});hand.classList.add('tcg-private-hand');hand.querySelector('.tcg-card-row').replaceChildren();
 p.hand.forEach((id,index)=>{const d=catalog[id],card=cardView(d),available=handAvailability(game,index,ownIndex);card.dataset.actionReason=available.reason;card.title=d.name+' · '+available.reason;card.classList.toggle('tcg-playable',available.enabled);if(!available.enabled)card.dataset.unavailable=available.reason;actionFactories.set(card,()=>{
  if(!canAct)return node('div');
  const target=isAttackSkill(d)?cardChoice(p.characters.filter(c=>canAttachSkill(d,definition(c))).map(c=>[c.uid,definition(c).name]),'Attach '+d.name+' to'):null,sacrifice=d.summonRequirement?cardChoice(summonCandidates(game,id).map(c=>[c.uid,definition(c).name+' · '+stats(p,c).atk+' ATK'+(c.leader?' · Leader':'')]),'Summon sacrifice',{requireExplicit:true,costVerb:'Sacrifice'}):null;
  const cast=actionButton(d.type==='equipment'?'Place in Armory':isSpell(d)?'Cast '+(d.spellMode==='mage'?'Mage':'Sage'):d.type==='skill'?'Attach':'Play',payment=>execute(()=>play(game,index,target?.value,{payment,sacrificeUid:sacrifice?.value||''})),d.type==='equipment'?{}:d);
  cast.beforeAction=()=>ensureChoices([target,sacrifice]);cast.disabled=!available.enabled||d.type==='location'&&p.locationPlayedTurn===game.turn||d.type!=='equipment'&&!pay(p.mana,d.cost,false)||isAttackSkill(d)&&!target.options.length||!!sacrifice&&!sacrifice.options.length;
  const actions=node('div','tcg-card-actions'),section=actionSection(isSpell(d)?'Cast Spell':d.type==='skill'?'Attach Skill':d.type==='equipment'?'Store Equipment':'Play Card',...(target?[actionField('Attach to',target)]:[]),...(sacrifice?[actionField('Discard Character to Summon',sacrifice)]:[]));
  if(sacrifice){const note=node('p','tcg-summon-warning');const update=()=>note.textContent=p.characters.find(c=>c.uid===sacrifice.value)?.leader?'Sacrificing your leader loses the match.':'';sacrifice.onchange=update;update();section.append(note);}if(isAttackSkill(d))section.append(formattedNode('p','tcg-identity-note',skillIdentityText(d)+(target.options.length?'':' No matching character is in play.')));if(!available.enabled)section.append(node('p','tcg-unavailable-reason',available.reason));section.append(cast);actions.append(section);
  for(const {source,host,ability}of attachmentChoices(game,d)){const free=effectSection(ability,definition(host).name),selectors={};for(const choice of abilityChoices(game,source.uid,ability).filter(c=>c.key!=='attach')){selectors[choice.key]=cardChoice(choice.options,choice.label,{requireExplicit:choice.key==='attach'||choice.key.startsWith('cost:')||choice.key.startsWith('discard:')||choice.label==='Discard From Hand'});free.append(selectors[choice.key]);}const use=actionButton('Activate',payment=>execute(()=>activateAbility(game,source.uid,ability.id,{handIndex:index,payment,choices:Object.fromEntries(Object.entries(selectors).map(([key,control])=>[key,control.value]))})),ability);use.beforeAction=()=>ensureChoices(Object.values(selectors));free.append(use);actions.append(free);}return actions;
 });hand.querySelector('.tcg-card-row').append(card);});
 const dock=node('section','tcg-dock'),tabs=node('div','tcg-dock-tabs');
 let armory;
 const handTab=button('Hand · '+p.hand.length,()=>{hand.hidden=false;if(armory)armory.hidden=true;handTab.setAttribute('aria-pressed','true');armoryTab.setAttribute('aria-pressed','false');animateDraws(game,ownIndex,hand.querySelector('.tcg-card-row'),app.querySelector('.tcg-board-active .tcg-deck-pile'));});
 const armoryTab=button('Armory · '+p.armory.length,()=>{
  hand.hidden=true;
  if(!armory){
   armory=buildArmory();dock.append(armory);
   fanHand(armory.querySelector('.tcg-card-row'),{lock:settings.handLock});
  }
  armory.hidden=false;handTab.setAttribute('aria-pressed','false');armoryTab.setAttribute('aria-pressed','true');
 },'tcg-armory-tab');
 handTab.setAttribute('aria-pressed','true');armoryTab.setAttribute('aria-pressed','false');tabs.setAttribute('aria-label','Card tray');tabs.append(handTab,armoryTab);
 const trayControls=node('aside','tcg-tray-controls');trayControls.setAttribute('aria-label','Card tray');trayControls.append(tabs);dock.append(trayControls,hand);app.append(dock);
 fanHand(hand.querySelector('.tcg-card-row'),{lock:settings.handLock});
 animateDraws(game,ownIndex,hand.querySelector('.tcg-card-row'),app.querySelector('.tcg-board-active .tcg-deck-pile'));
 animateDraws(game,1-ownIndex,app.querySelector('.tcg-concealed-fan'),app.querySelector('.tcg-board-opponent .tcg-deck-pile'),{concealed:true});
 flushPlacements();
 const status=node('aside','tcg-status-box');status.setAttribute('role','status');
 if(canAct)for(const spell of p.spells||[])if(definition(spell).spellMode==='mage')status.append(button('Resolve '+definition(spell).name,()=>{const card=[...app.querySelectorAll('.tcg-shared-spell')].find(c=>c.dataset.cardUid===spell.uid);if(card)inspect(card);},'tcg-primary'));
 if(error||lastMove?.text){const text=node('p');eventText(text,error||lastMove.text,{players:game.players});status.append(text);}
 if(lastMove?.explanation){const reason=node('p','tcg-ai-reason');eventText(reason,lastMove.explanation,{players:game.players});status.append(reason);}
 if(game.responseOwner!==null)status.append(optionalActions(game.responseOwner));
 if(game.pending?.needsRoll){status.append(node('h2','tcg-announcement-heading','Critical Roll · dice'),node('p','','Roll once. The result is added to every hit of this attack.'));if(ownIndex===game.active)status.append(button('⚄ Roll Crit',()=>resolveCombatAction(()=>rollCritical(game)),'tcg-dice-button'));}
 if(game.pending?.critRoll)status.append(node('p','tcg-dice-result',['⚀','⚁','⚂','⚃','⚄','⚅'][game.pending.critRoll-1]+' Rolled '+game.pending.critRoll+' · +'+game.pending.critRoll+' damage'));
 if(game.pending?.areaTargets&&!game.pending.needsRoll){status.append(node('p','','Area attack · All marked cards are hit. No blockers are chosen.'));if(canRespondToHit(ownIndex))status.append(button('Resolve Area Attack',()=>resolveCombatAction(()=>resolveAreaAttack(game)),'tcg-primary'));}
 if(game.pending){status.prepend(node('h2','tcg-attack-phase-heading','Attack Phase'),node('p','tcg-attack-phase-step',attackPhaseText(game,ownIndex)));const text=node('p');eventText(text,game.pending.name+' · '+(game.pending.damageFormula?.of==='target'?'Damage depends on the chosen recipient':game.pending.power+' incoming damage before defense'),{players:game.players});status.append(text);if(canChooseBlocker(ownIndex))status.append(button('Choose Blocker',()=>showBoard(p)),button('Choose on Board',()=>{app.classList.toggle('tcg-choosing-blocker');}));}
 if(aiNeedsAction()){status.append(node('p','tcg-muted',decisionOwner(game)===0?'Auto is choosing a move…':'Opponent is choosing a move…'));scheduleAI();}
 if(status.children.length)document.body.append(status);
 if(lastMove)for(const card of app.querySelectorAll('.tcg-free-field>[data-card-uid]')){if(card.dataset.cardUid===lastMove.sourceUid)card.classList.add('tcg-move-source');if(card.dataset.cardUid===lastMove.targetUid)card.classList.add('tcg-move-target');}
 for(const c of app.querySelectorAll('.tcg-board-active .tcg-free-field>.tcg-card')){const unit=cardInstances.get(c);if(unit){const available=fieldAvailability(game,unit);c.classList.toggle('tcg-has-action',available.enabled);c.title=definition(unit).name+' · '+available.reason;}}
 mountMatchControls(app,{button});formatParagraphs(app);animateField(game,app,{onFrame:scheduleStatusHUD,owner:ownIndex,status,departures});showPassiveTriggers(game,app);
}
function onlineConnection(){const text=document.querySelector('[data-connection]');if(text)text.textContent=onlineStatus+(onlineView?.status==='playing'?' · '+(onlineView.players[1-onlineView.seat]?.connected?'Opponent connected':'Waiting for opponent to reconnect'):'');}
function onlineError(e){app.inert=false;error=e.message||String(e);if(game)render();else{let notice=app.querySelector('[data-online-error]');if(!notice){notice=node('p','tcg-tool-notice');notice.dataset.onlineError='';app.append(notice);}notice.textContent=error;}}
function onlineSetup(code=''){
 enterMenu('tcg-setup-screen');const title=node('h2','','Online Duel'),form=onlineDeckForm({node,button,storage:deckProfile,onChange:()=>queueMicrotask(updateReadiness)}),codeInput=node('input'),notice=node('p','tcg-muted');codeInput.value=code;codeInput.placeholder='Room code';codeInput.maxLength=code.length>6?10:6;codeInput.style.textTransform='uppercase';codeInput.autocomplete='off';codeInput.setAttribute('aria-label','Room code');notice.textContent='Share a code with a friend. Your name, selected deck, and room are remembered on this browser. Both players being away for 10 minutes ends the match.';
 async function launch(create){let tab;try{const config=form.read(),roomCode=normalizeRoomCode(codeInput.value);if(!create&&!supportedRoomCode(roomCode))throw Error('Enter a valid 6-character room code.');tab=window.open('about:blank','_blank');if(!tab)throw Error('Allow pop-ups to open your duel in a new tab.');await roomAPI('session');const result=create?await roomAPI('rooms',{method:'POST',body:{}}):await roomAPI('rooms/'+roomCode+'/join',{method:'POST',body:{}});const target=create?result.code:roomCode;rememberRoom(target);tab.sessionStorage.setItem('tcg-online-config:'+target,JSON.stringify(config));tab.opener=null;tab.location.replace('/webpages/apps/tcg/play.html?room='+target);}catch(e){tab?.close();notice.textContent=e.message;}}
 const create=node('section','tcg-room-create'),join=node('section','tcg-room-join'),joinField=node('label','tcg-field'),joinRow=node('div','tcg-room-join-row'),joinButton=button('Join Room',()=>launch(false),'tcg-primary'),createButton=button('Create Room',()=>launch(true),'tcg-primary'),requirements=node('p','tcg-join-requirements');
 requirements.setAttribute('role','status');requirements.id='tcg-join-requirements';joinButton.setAttribute('aria-describedby',requirements.id);codeInput.required=true;codeInput.oninput=updateReadiness;codeInput.onkeydown=e=>{if(e.key==='Enter'&&!joinButton.disabled){e.preventDefault();joinButton.click();}};
 function updateReadiness(){const missing=form.readiness();createButton.disabled=missing.length>0;if(!supportedRoomCode(normalizeRoomCode(codeInput.value)))missing.push('enter the room code');joinButton.disabled=missing.length>0;requirements.textContent=missing.length?'To join: '+missing.join(' · ')+'.':'Name, deck and room code are ready. Join your friend.';requirements.classList.toggle('is-ready',!missing.length);}
 create.append(node('h3','','Or Start a New Room'),node('p','tcg-muted','Uses your name and deck above. A new code is created for you.'),createButton);
 joinField.append(node('span','','Room code · required'),codeInput);joinRow.append(joinField,joinButton);
 join.append(node('h3','','Join a Room'),node('p','tcg-muted','Complete your player name, choose a deck, and enter your friend’s room code below.'),form.element,joinRow,requirements);
 app.append(button('← Back',modes,'tcg-text-button'),title,notice,join,create);updateReadiness();roomAPI('session').then(s=>{form.setName(s.name||'');if(!s.available)notice.textContent='Online rooms are temporarily unavailable. Please try again shortly.';}).catch(e=>notice.textContent=e.message);

}
function waitingRoom(room){
 enterMenu('tcg-setup-screen');const share=new URL(lobbyPath,location.origin);share.searchParams.set('room',room.code);const code=node('strong','tcg-room-code',displayRoomCode(room.code));app.append(node('h2','','Your Online Room'),code,button('Copy Code',async()=>{try{await navigator.clipboard.writeText(room.code);copy.textContent='Code copied: '+room.code;}catch{copy.textContent='Copy this code: '+room.code;}}),button('Copy Invite Link',async()=>{try{await navigator.clipboard.writeText(share.href);copy.textContent='Invite link copied.';}catch{copy.textContent=share.href;}}));const copy=node('p','tcg-muted',share.href);app.append(copy);
 for(const [i,p]of room.players.entries()){const row=node('section','tcg-room-player');row.append(node('strong','',p?p.name+(i===room.seat?' · You':''):'Waiting for a friend…'),node('p','',p?(p.connected?'Connected':'Not connected')+' · '+(p.ready?'Ready':p.deckName||'Choosing a deck'):''));app.append(row);}
 const connection=node('p','tcg-muted',onlineStatus);connection.dataset.connection='';app.append(connection);
 const self=room.players[room.seat],form=onlineDeckForm({node,button,storage:deckProfile,defaultName:self.name==='Guest'?'':self.name}),edit=node('details');edit.open=!self.configured;edit.append(node('summary','','Your Name & Deck'),form.element,button('Save Name & Deck',()=>{try{online.command({kind:'configure',...form.read()}).catch(onlineError);}catch(e){onlineError(e);}},'tcg-primary'));app.append(edit,button(self.ready?'Cancel Ready':'Ready to Play',()=>online.command({kind:'ready',ready:!self.ready}).catch(onlineError),'tcg-primary'));app.lastElementChild.disabled=!self.configured;app.append(node('p','tcg-muted','The match starts when both players are ready. Reopen this link to reconnect. Rooms end after both players are disconnected for 10 minutes, or after 24 hours.'),button('Exit to Website',leaveDuel,'tcg-exit-button'));
}
async function startOnline(code){
 window.addEventListener('pageshow',event=>{if(event.persisted)location.reload();});
 enterMenu('tcg-setup-screen');app.append(node('h2','','Connecting to Your Room…'));let initial=null;try{initial=JSON.parse(sessionStorage.getItem('tcg-online-config:'+code)||'null');sessionStorage.removeItem('tcg-online-config:'+code);}catch{}
 let revision=cardLibraryRevision(),loading=null,newest=null;
 function receive(room){
  newest=room;
  if(!room.cardRevision||room.cardRevision===revision){renderRoom(room);return;}
  if(loading)return;
  app.inert=true;
  loading=roomAPI('rooms/'+code+'/cards').then(({revision:remote,cards})=>{
   if(remote!==newest.cardRevision||cardLibraryRevision(cards)!==remote)throw Error('The room’s card library could not be verified.');
   applyCardLibrary(cards);clearFormatCache();revision=remote;renderRoom(newest);
  }).catch(error=>{
   closeZoom();app.replaceChildren(node('p','tcg-error',error.message),button('Retry Card Sync',()=>receive(newest),'tcg-primary'),button('Exit to Website',leaveDuel));
  }).finally(()=>{loading=null;app.inert=false;});
 }
 function renderRoom(room){
  onlineView=room;rememberRoom(code);const presence=document.querySelector('[data-connection]');if(presence)presence.textContent=onlineStatus+' · '+(room.players[1-room.seat]?.connected?'Opponent connected':'Waiting for opponent to reconnect');if(initial&&room.status==='waiting'){const config=initial;initial=null;queueMicrotask(()=>client.command({kind:'configure',...config}).catch(onlineError));}
  if(room.revision===onlineRevision&&game)return;onlineRevision=room.revision;
  if(room.status==='waiting'){waitingRoom(room);return;}
  if(room.status==='ended'&&!room.game?.winner&&room.game?.winner!==0){enterMenu('tcg-setup-screen');app.append(node('h2','','Room Closed'),node('p','',room.endedReason||'This room has ended.'),button('Battle Replay',showReplay),button('Go Back to Menu',leaveDuel,'tcg-exit-button'));return;}
  const previous=game?.active,before=game?.logSerial;
  matchOptions={online:true,ai:false};if(game&&game.online)Object.assign(game,room.game);else game=room.game;
  error='';view=game.pending&&game.active!==room.seat?'defend':'play';
  lastMove=targetedAttackFeedback(before??game.logSerial)||(game.log.at(-1)?{text:game.log.at(-1).message}:null);
  render();if(previous!==undefined&&previous!==game.active)announce(game.players[game.active].name+'’s turn');
 }
 const client=new OnlineClient(code,{onError:onlineError,onStatus:message=>{onlineStatus=message;app.inert=!!loading||client.busy;onlineConnection();},onState:receive});
 online=client;setOnlineEngine({command:(action,revision)=>{const request=client.command(action,revision);app.inert=client.busy;return request.finally(()=>app.inert=client.busy||!!loading);},onError:onlineError});try{await client.start();}catch(e){onlineError(e);}
}

if(embeddedLobby)app.append(node('p','tcg-muted','Preparing your saved decks…'));
await deckProfile.initialize();initializeFeatures();
const requestedRoom=normalizeRoomCode(new URL(location.href).searchParams.get('room')||'');
if(supportedRoomCode(requestedRoom)){if(embeddedLobby)onlineSetup(requestedRoom);else startOnline(requestedRoom);}else if(!restoreDuelLaunch()&&!restoreLiveMatch()){if(embeddedLobby){if(new URLSearchParams(location.search).get('campaign')==='1')showCampaign();else modes();}else location.replace(lobbyPath);}

function sharedSpells(canAct,ownIndex,owner){
 const zone=node('section','tcg-spell-zone');zone.setAttribute('aria-label','Shared spell field');
 for(const [index,p]of game.players.entries())if(p===owner)for(const spell of p.spells||[]){const d=definition(spell),card=cardView(d,spell,p);card.classList.add('tcg-shared-spell');card.dataset.cardUid=spell.uid;card.title=d.name+' · '+(d.spellMode==='mage'?'Resolve Mage':'Shared Sage aura');actionFactories.set(card,()=>{const actions=node('div','tcg-card-actions');actions.append(formattedNode('p','','['+(d.spellMode==='mage'?'Mage':'Sage')+'] · '+p.name));if(canAct&&index===ownIndex){appendAbilities(actions,p,spell,p.characters.find(c=>c.leader));if(d.spellMode==='mage')actions.append(button('Discard Unresolved Spell',()=>execute(()=>discardSpell(game,spell.uid))));}return actions;});zone.append(card);}
 if(!zone.children.length)zone.hidden=true;return zone;
}

function resolveCombatAction(action){try{error='';action();if(online){closeZoom();return;}refreshResponses();handoff(game.pending?1-game.active:game.active,game.pending?'Respond to the attack.':'Attack resolved. Resume play.',game.pending?'defend':'play');}catch(e){error=e.message;render();}}

// One Attack section for any attack a character can use: printed, an attached attack Skill,
// or an attack printed on an attached Skill or Equipment.
function attackSection(player,c,{id,d,source,kind}){
 const count=!d.targeted&&d.maxTargets>1?select(Array.from({length:d.maxTargets},(_,i)=>[String(i+1),String(i+1)]),kind==='skill'?'Number of skill recipients':'Number of recipients'):null;if(count)count.value=String(d.maxTargets);
 const hit=button('',()=>previewAttack(c.uid,id,Number(count?.value||1)));formatText(hit,(d.name?'Attack: '+d.name+' · ':'')+attackButtonLabel(player,c,d).replace(/^Attack · /,''));const noTarget=d.targeted&&!targetedAttackTargets(game,c,d,id).length;hit.disabled=c.attacked||c.rested||statusPrevents(c,'attack')||noTarget||!pay(player.mana,d.attackCost||{},false);if(noTarget)hit.title='No eligible enemy character or location to target.';else if(d.attackCost&&!pay(player.mana,d.attackCost,false))hit.title='Not enough mana for this attack.';hit.classList.add('tcg-attack-button');
 const facts=[manaCostParts(d.attackCost||{}).length?'Costs '+manaCostParts(d.attackCost).join(' + '):'No extra cost',d.targeted?'You pick a non-leader enemy; no blocking':['enemy-board','entire-board'].includes(d.pattern)?'Hits every card in range; no blocking':d.pattern==='random-enemies'?'Hits random enemies':d.maxTargets>1?'Hits up to '+d.maxTargets+' cards; the opponent chooses blockers':'The opponent chooses who blocks',...(definition(c).type==='character'?['Rests '+definition(c).name]:[])];
 const section=actionSection('Attack',node('p','tcg-ability-source',kind==='item'?d.name+' · '+definition(source).name:d.name),formattedNode('p','tcg-ability-facts',facts.join(' · ')),...(count?[actionField('How many cards to hit',count)]:[]),hit);
 section.classList.add('tcg-attack-action');
 costPreview(hit,d.attackCost);section.dataset.commandName=d.name||definition(source).name;section.dataset.sourceUid=source.uid;section.dataset.abilityId=kind==='skill'?'@attack':'@printed-'+d.id;return section;
}
function attackButtonLabel(player,character,attack){const label=attackDamageLabel(player,character,attack),cost=manaCostParts(attack.attackCost||{});return cost.length?label+' · '+cost.join(' + '):label;}
function attackDamageLabel(player,character,attack){return attack.damageFormula?.of==='target'?'Attack · Target '+attack.damageFormula.stat.toUpperCase():attack.damageFormula?.of?.startsWith('opponent')?'Attack · Opponent stat':'Attack · '+(attackPower(player,character,attack)+resonanceBonus(player,attack,game.turn))+' '+(attackElement(character,attack)?attackElement(character,attack)+' ':'')+'dmg';}
