import {movable,clearPlacements,releasePlacements,announce} from './table-motion.js';
import {fanHand,releaseHands} from './hand-fan.js';
import {cardFace,fitCard,releaseCardSizing} from './card-face.js';
import {formatText,appendCardRules,appendIdentity} from './formatter.js';
import {cardAbilities,attachmentAbility,triggerLabel,abilityText} from './abilities.js';
import {cards,districts,catalog,defaultDeck} from './cards.js';
import {createGame,validateDeck,definition,dp,stats,pay,play,equip,attack,defend,legalTargets,endTurn,activateAbility,abilityState,attachmentChoices} from './engine.js';
const app=document.querySelector('#tcg-app'),root=document.querySelector('#tcg-root');let game=null,view='play',error='',turnControlsOpen=false;
const node=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
const button=(label,fn,cls='')=>{const b=node('button',cls,label);b.type='button';b.onclick=fn;return b;};
const cost=d=>Object.entries(d.cost||{}).map(([k,v])=>v+' '+k).join(' · ')||'Free';
const execute=fn=>{let notice='';try{error='';fn();notice=game?.log.at(-1);}catch(e){error=e.message;}render();announce(notice);};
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
  const section=effectSection(ability,source===host?'':definition(source).name),state=abilityState(game,source,ability);let target=null;
  if(['ally','self-and-ally'].includes(ability.target)){target=select([...(ability.target==='self-and-ally'?[['','No additional ally']]:[]),...player.characters.filter(c=>c!==host).map(c=>[c.uid,definition(c).name])],'Choose an ally');section.append(actionField('Choose Ally',target));}
  const activate=button('Activate · '+cost(ability),()=>execute(()=>activateAbility(game,source.uid,ability.id,{targetUid:target?.value||''})));activate.disabled=!state.enabled||ability.target==='ally'&&!target?.options.length;activate.title=state.reason;section.append(activate);actions.append(section);
 }
}
let zoomDialog=null;
function closeZoom(){if(zoomDialog){zoomDialog.close();zoomDialog=null;}}
function popup(title,content,{showTitle=true}={}){closeZoom();const dialog=node('dialog','tcg-zoom');zoomDialog=dialog;dialog.setAttribute('aria-label',title);
 const heading=node('header','tcg-modal-heading');if(showTitle)heading.append(node('h2','',title));else dialog.classList.add('tcg-card-inspection');heading.append(button('Close ×',()=>dialog.close()));dialog.append(heading,content);document.body.append(dialog);
 dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close();});dialog.addEventListener('close',()=>{dialog.remove();if(zoomDialog===dialog)zoomDialog=null;},{once:true});dialog.showModal();return dialog;
}
function inspect(card){
 const image=card.cloneNode(true);image.removeAttribute('role');image.removeAttribute('tabindex');image.removeAttribute('aria-label');image.classList.remove('tcg-movable','tcg-dragging','tcg-resting','tcg-field-card');image.removeAttribute('style');image.classList.add('tcg-card-enlarged');fitCard(image);
 image.querySelectorAll('button,select,.tcg-card-actions').forEach(n=>n.remove());
 const layout=node('div','tcg-inspect-layout'),actions=node('aside','tcg-inspect-actions');layout.append(image,actions);
 actions.append(node('p','tcg-eyebrow','CARD DETAILS'),node('h3','',card.querySelector('h3').textContent));const costText=card.dataset.manaCost;if(costText){const costLine=node('p','tcg-detail-cost');formatText(costLine,costText);actions.append(costLine);}const identity=node('p','tcg-detail-identity');appendIdentity(identity,catalog[card.dataset.definitionId]);actions.append(identity);const live=image.querySelector('.tcg-live-stats');if(live){live.classList.add('tcg-inspection-stats');actions.append(live);}const rulesText=node('div','tcg-detail-rules');appendCardRules(rulesText,catalog[card.dataset.definitionId]);actions.append(rulesText);
 for(const detail of card.querySelectorAll('.tcg-attached,.tcg-badge'))actions.append(node('p','tcg-muted',detail.textContent));
 const moves=[...card.children].filter(n=>n.matches('button,select,.tcg-card-actions'));
 if(moves.length){const controls=node('div','tcg-inspect-controls');controls.append(...moves);actions.append(controls);}
 if(!moves.length)actions.append(node('p','tcg-muted','This card has no available actions in this view.'));
 const dialog=popup(card.querySelector('h3').textContent,layout,{showTitle:false});
 dialog.addEventListener('close',()=>{for(const n of moves)card.append(n);},{once:true});
}
function cardView(d,instance=null,player=null){
 const c=node('article','tcg-card affinity-'+d.affinity+(instance?.leader?' tcg-leader-aura':'')+(d.type==='district'&&instance?.hp!==0?' tcg-district-aura':''));c.tabIndex=0;c.setAttribute('role','button');c.setAttribute('aria-label','Inspect '+d.name);c.title='Inspect '+d.name;c.dataset.definitionId=d.id;
 const costParts=Object.entries(d.cost||{}).filter(([,amount])=>amount>0).map(([affinity,amount])=>amount+' '+('['+affinity[0].toUpperCase()+affinity.slice(1)+']'));
 c.dataset.manaCost=(d.type==='equipment'?'Mana Equip Cost: ':'Mana Cast Cost: ')+(costParts.join(' + ')||'0 (Free)');
 c.append(node('h3','tcg-card-meta',d.name),node('p','tcg-card-text tcg-card-meta',d.text),cardFace(d));fitCard(c);
 if(instance&&player){const live=node('div','tcg-live-stats');live.setAttribute('aria-label','Current combat statistics');const current=stats(player,instance);
 for(const [label,value,base]of [['HP',instance.hp,d.hp],...(d.type==='character'?[['ATK',current.atk,d.atk],['DEF',current.def,d.def],['INT',current.int,d.int]]:[['DEF',current.def,d.def]])]){if(value===undefined)continue;const item=node('span','live-'+label.toLowerCase());item.setAttribute('aria-label',label+' '+value);item.title=label+' '+value;item.append(node('small','',label),node('strong','',String(value)));if(label!=='HP'&&value!==base)item.append(node('em',value>base?'live-positive':'live-negative',(value>base?'+':'')+(value-base)));live.append(item);}c.append(live);
 }
 c.addEventListener('click',e=>{if(!e.target.closest('button,select'))inspect(c);});c.addEventListener('keydown',e=>{if(e.target===c&&['Enter',' '].includes(e.key)){e.preventDefault();inspect(c);}});return c;
}
function rules(){const box=node('details','tcg-rules');box.append(node('summary','','How to play & prototype rulings'));const p=node('div');
 const lines=[
 'Two players share one device. Pass the device only on the covered handoff screen. This is local play, not online multiplayer.',
 'Choose exactly 40 cards including your leader and starting district, with up to two of each. Select 39 cards including your leader; the chosen district is the 40th card. Place leader and district in play, leaving 38 cards, then draw seven. Your draw pile begins with 31 cards. Player 1 skips their first draw; later turns draw one card. An empty deck simply skips the draw.',
 'Win with 12 active location DP, or by defeating BOTH the opposing leader and district. DP is the current total, not income accumulated each turn. A defeated leader does not return.',
 'At turn start, the living district produces 3 colorless mana. Active and destroyed locations produce their printed colored mana. New locations begin producing next turn. Unspent mana expires at turn end. A destroyed district stops producing mana and its governing effect ends.',
 'Specific colored costs require that color. Colorless costs can use any mana; colorless mana is spent first, then light, shadow, fire, water, wind, earth. Equipment enters the armory free; its printed cost is paid when attaching it.',
 'Channeling rests a character instead of attacking. Rested characters normally cannot block. Avery may block once while resting, reduces damage by 2, and contributes 1 DP. His summon blessing lasts until the turn ends. Mana still expires at turn end; block-draw requires an available light mana.',
 'Characters can attack on the turn they enter play. Each character attacks once per turn: use an attached attack skill or an attack explicitly printed on the character. Characters and leaders have no default attack. Damage is attack power minus DEF, with a minimum of zero. INT activates the skill conditions printed on cards.',
 'The defender selects the recipient. Characters must take attacks before locations, and locations before the district. While the leader survives, the district can take an attack instead. Special bypass rules are limited to those printed on cards.',
 'One weapon and one artifact per character. Skills have no attachment limit in this prototype. Defeated characters discard their skills and return equipment to the armory. Destroyed locations retain their mana production beneath the district but lose DP.',
 'Card values, district effects, locations, and ability adaptations are sample balance data for this prototype. No account progress or existing game inventory is changed. Restarting or reloading discards the match.'
 ];for(const line of lines)p.append(node('p','',line));box.append(p);return box;}
function setup(){closeZoom();releaseHands();releaseCardSizing();releasePlacements();document.body.classList.remove('tcg-match');app.className='';app.replaceChildren();app.append(node('p','tcg-intro','A private, pass-and-play duel for two people. Customize both decks, choose your leaders, then pass the device between turns.'));
 const form=node('form','tcg-setup'),configs=[];
 for(let i=0;i<2;i++){
  const panel=node('section','tcg-setup-player');panel.append(node('h2','','Player '+(i+1)));
  const name=node('input');name.value='Player '+(i+1);name.maxLength=28;name.setAttribute('aria-label','Player '+(i+1)+' name');
  const leader=select(cards.filter(c=>c.type==='character').map(c=>[c.id,c.name]),'Player '+(i+1)+' leader');leader.value=i?'kaden':'avery';
  const district=select(districts.map(c=>[c.id,c.name]),'Player '+(i+1)+' district');district.value=i?'agency':'regnum';
  const preview=node('div','tcg-setup-preview');const paint=()=>preview.replaceChildren(cardView(catalog[leader.value]),cardView(catalog[district.value]));leader.onchange=paint;district.onchange=paint;paint();
  for(const [label,input]of [['Name',name],['Leader',leader],['Starting district',district]]){const field=node('label','tcg-field',label);field.append(input);panel.append(field);}
  const deck=node('details','tcg-deck-editor'),summary=node('summary','','Deck · 40 / 40 cards (includes district)'),counts=new Map();deck.append(summary,node('p','','40 total = 39 selected cards (including your leader) + 1 starting district. After setup: 38 cards, then draw 7, leaving 31. Maximum 2 copies per card.'));
  for(const d of cards){const row=node('label','tcg-deck-row');row.append(node('span','',d.name+' · '+d.type));const amount=select([['0','0'],['1','1'],['2','2']],d.name+' copies for Player '+(i+1));amount.value=String(defaultDeck().filter(id=>id===d.id).length);counts.set(d.id,amount);amount.onchange=()=>summary.textContent='Deck · '+(1+[...counts.values()].reduce((n,s)=>n+Number(s.value),0))+' / 40 cards (includes district)';row.append(amount);deck.append(row);}
  panel.append(deck,preview);form.append(panel);configs.push(()=>({name:name.value,leader:leader.value,district:district.value,deck:[...counts].flatMap(([id,s])=>Array(Number(s.value)).fill(id))}));
 }
 const footer=node('div','tcg-setup-footer'),status=node('p','tcg-error');status.setAttribute('role','alert');const start=node('button','tcg-primary','Begin duel');start.type='submit';footer.append(status,start);form.append(footer);
 form.onsubmit=e=>{e.preventDefault();try{const configsValue=configs.map(f=>f());for(const c of configsValue){const message=validateDeck(c.deck,c.leader);if(message)throw Error(c.name+': '+message);}clearPlacements();game=createGame(configsValue);handoff(game.active,'Your first turn awaits.','play');}catch(e){status.textContent=e.message;}};
 app.append(form,rules());
}
function handoff(player,message,next){
 closeZoom();releaseHands();releaseCardSizing();releasePlacements();turnControlsOpen=false;document.body.classList.add('tcg-match');view='covered';app.className='tcg-covered';app.replaceChildren();root.classList.add('tcg-private');
 const cover=node('section','tcg-handoff');cover.setAttribute('aria-label','Private player handoff');cover.append(node('span','tcg-handoff-sigil','◇'),node('p','tcg-eyebrow','PASS THE DEVICE'),node('h2','',game.players[player].name),node('p','',message),node('p','tcg-muted','The board and both hands are concealed. Reveal only when the other player has looked away.'));
 const reveal=button('I’m '+game.players[player].name+' · Reveal',()=>{root.classList.remove('tcg-private');view=next;render();},'tcg-primary');cover.append(reveal);app.append(cover);reveal.focus({preventScroll:true});
}
function area(title,items,renderer){const section=node('section','tcg-area');section.append(node('h3','tcg-area-title',title));const row=node('div','tcg-card-row');if(!items.length)row.append(node('p','tcg-empty','None in play'));for(const item of items)row.append(renderer(item));section.append(row);return section;}
function cardBack(){const back=node('span','tcg-card-back');back.setAttribute('aria-hidden','true');return back;}
function opponentHand(count){
 const hand=node('div','tcg-opponent-hand'),fan=node('span','tcg-concealed-fan');hand.setAttribute('aria-label','Opponent hand: '+count+' cards, facedown');fan.setAttribute('aria-hidden','true');fan.style.setProperty('--back-step',Math.min(14,150/Math.max(1,count-1))+'px');
 for(let i=0;i<count;i++)fan.append(cardBack());hand.append(fan,node('span','tcg-hand-count',count+' cards'));return hand;
}
function showDiscard(player){
 const content=node('div','tcg-discard-browser');
 if(!player.discard.length)content.append(node('p','tcg-muted','No discarded cards yet. Defeated characters and their attached skills go here.'));
 else for(const id of [...player.discard].reverse())content.append(cardView(catalog[id]));
 popup('Discard · '+player.discard.length,content);
}
function pileLabel(title,count){const label=node('span','tcg-pile-label');label.append(node('span','',title),node('strong','',String(count)));return label;}
function piles(player){
 const tray=node('aside','tcg-piles');tray.setAttribute('aria-label',player.name+' deck and discard');
 const deck=button('',()=>{const content=node('div','tcg-pile-info');content.append(node('p','',player.deck.length+' cards remain in this draw pile.'),node('p','tcg-muted','One card is drawn automatically at the start of this player’s turn, after the opening turn. Card effects can also draw cards. The deck order stays hidden.'));popup('Draw Pile',content);},'tcg-pile tcg-deck-pile');
 deck.setAttribute('aria-label',player.name+' draw pile: '+player.deck.length+' cards');deck.append(cardBack(),pileLabel('Deck',player.deck.length));
 if(!player.deck.length)deck.classList.add('tcg-pile-empty');
 const discard=button('',()=>showDiscard(player),'tcg-pile tcg-discard-pile');discard.setAttribute('aria-label',player.name+' discard: '+player.discard.length+' cards. View discard');
 const slot=node('span','tcg-discard-slot');
 if(player.discard.length){slot.append(cardFace(catalog[player.discard.at(-1)]));fitCard(slot);}else slot.append(node('span','tcg-discard-mark','◇'));
 discard.append(slot,pileLabel('Discard',player.discard.length));tray.append(deck,discard);return tray;
}
function board(player,interactive){const section=node('section','tcg-board '+(interactive?'tcg-board-active':'tcg-board-opponent'));section.setAttribute('aria-label',player.name+' field');const points=node('strong','tcg-dp',dp(player)+' DP');points.setAttribute('aria-label',player.name+': '+dp(player)+' district points');section.append(points);if(!interactive)section.append(opponentHand(player.hand.length));
 section.append(area('District & locations',[player.district,...player.locations],c=>{const card=cardView(definition(c),c,player);if(!c.hp)card.classList.add('tcg-defeated');if(interactive&&c.hp){const actions=node('div','tcg-card-actions');appendAbilities(actions,player,c);if(actions.children.length)card.append(actions);}card.dataset.cardUid=c.uid;return card;}));
 if(player.ruins.length)section.append(node('p','tcg-ruins','Beneath district · retained mana: '+player.ruins.map(c=>definition(c).name).join(', ')));
 section.append(area('Characters',player.characters,c=>{
  const d=definition(c),card=cardView(d,c,player);
  if(c.rested)card.classList.add('tcg-resting');if(c.attacked)card.append(node('span','tcg-badge','Attack used this turn'));
  if(c.skills.length)card.append(node('p','tcg-attached','Skills: '+c.skills.map(s=>definition(s).name).join(', ')));
  if(c.equipment.length)card.append(node('p','tcg-attached','Equipment: '+c.equipment.map(e=>definition(e).name).join(', ')));
  if(interactive){const actions=node('div','tcg-card-actions');for(const printed of d.attacks||[]){const hit=button('Attack',()=>{try{attack(game,c.uid,'card:'+printed.id);handoff(1-game.active,'Choose a recipient for '+printed.name+'.','defend');}catch(e){error=e.message;render();}});hit.disabled=c.attacked;actions.append(actionSection('Attack',node('p','tcg-ability-source',printed.name),hit));}
   appendAbilities(actions,player,c);
   for(const item of [...c.skills,...c.equipment])appendAbilities(actions,player,item,c);
   for(const s of c.skills){const hit=button('Attack',()=>{try{attack(game,c.uid,s.uid);handoff(1-game.active,'Choose a recipient for '+definition(s).name+'.','defend');}catch(e){error=e.message;render();}});hit.disabled=c.attacked;actions.append(actionSection('Attack',node('p','tcg-ability-source',definition(s).name),hit));}if(actions.children.length)card.append(actions);
  }card.dataset.cardUid=c.uid;return card;
 }));
 const field=node('div','tcg-free-field');field.setAttribute('aria-label',player.name+' battlefield');
 const fieldCards=[...section.querySelectorAll('.tcg-card')];
 for(const [i,card]of fieldCards.entries()){field.append(card);movable(card,card.dataset.cardUid,{index:i,total:fieldCards.length,enabled:interactive});}
 for(const area of [...section.querySelectorAll('.tcg-area')])area.remove();section.append(field,piles(player));for(const corner of ['tl','tr','bl','br']){const ornament=node('span','tcg-field-embroidery '+corner);ornament.setAttribute('aria-hidden','true');section.append(ornament);}return section;}
function render(){if(!game){setup();return;}if(view==='covered')return;closeZoom();releaseHands();releaseCardSizing();releasePlacements();document.body.classList.add('tcg-match');app.className='tcg-table';app.replaceChildren();
 if(game.winner!==null){app.className='tcg-covered';const win=node('section','tcg-handoff');win.append(node('p','tcg-eyebrow','DUEL COMPLETE'),node('h2','',game.players[game.winner].name+' wins!'),node('p','',game.log.at(-1)),button('New duel',()=>{game=null;setup();},'tcg-primary'));app.append(win);return;}
 if(view==='defend'){app.className='tcg-defense';
  const defender=game.players[1-game.active],p=game.pending;app.append(node('h2','',defender.name+' · Choose a defender'),node('p','',p.name+' uses '+p.skill+' · '+p.power+' attack power'+(p.pierce?' · Ignores DEF':'')));
  app.append(area('Legal targets',legalTargets(game),c=>{const card=cardView(definition(c),c,defender),damage=Math.max(0,p.power-(p.pierce?0:stats(defender,c).def)-(definition(c).guard||0)-(c.rested&&!c.blocked?definition(c).restBlock||0:0));card.append(button('Receive '+damage+' damage',()=>{defend(game,c.uid);if(game.winner!==null){view='play';render();}else handoff(game.active,'Attack resolved. Resume your turn.','play');},'tcg-primary'));if(definition(c).type==='character'&&defender.characters.some(a=>a.uid!==c.uid&&a.rested&&definition(a).allyBlockDraw)&&pay(defender.mana,{light:1},false))card.append(button('Block & draw · 1 light',()=>{defend(game,c.uid,{drawOnBlock:true});if(game.winner!==null){view='play';render();}else handoff(game.active,'Attack resolved. Resume your turn.','play');}));return card;}));return;
 }
 const p=game.players[game.active],toolbar=node('div','tcg-toolbar');toolbar.append(node('div','',p.name+' · Turn '+game.turn));app.append(toolbar);
 const turnPanel=node('div','tcg-turn-panel'+(turnControlsOpen?' is-open':'')),turnActions=node('div','tcg-turn-actions');turnActions.id='tcg-turn-actions';
 const turnToggle=button('‹',()=>{turnControlsOpen=!turnControlsOpen;turnPanel.classList.toggle('is-open',turnControlsOpen);turnToggle.setAttribute('aria-expanded',String(turnControlsOpen));turnToggle.setAttribute('aria-label',turnControlsOpen?'Hide turn controls':'Show turn controls');},'tcg-turn-toggle');turnToggle.setAttribute('aria-controls',turnActions.id);turnToggle.setAttribute('aria-expanded',String(turnControlsOpen));turnToggle.setAttribute('aria-label',turnControlsOpen?'Hide turn controls':'Show turn controls');
 turnActions.append(button('End Turn →',()=>{endTurn(game);if(game.winner!==null)render();else handoff(game.active,'Your mana has refreshed. Your hand is private.','play');},'tcg-primary'),button('Menu',()=>{const menu=node('div','tcg-game-menu');menu.append(button('Rules',()=>popup('How to play',rules())),button('Battle log',()=>{const list=node('ol','tcg-log');for(const entry of game.log)list.append(node('li','',entry));popup('Battle log',list);}),button('Restart duel',()=>{if(confirm('Discard this match and return to deck setup?')){game=null;setup();}}));popup('Duel menu',menu);}));turnPanel.append(turnToggle,turnActions);
 turnPanel.addEventListener('keydown',e=>{if(e.key==='Escape'&&turnControlsOpen){e.preventDefault();turnControlsOpen=false;turnPanel.classList.remove('is-open');turnToggle.setAttribute('aria-expanded','false');turnToggle.setAttribute('aria-label','Show turn controls');turnToggle.focus({preventScroll:true});}});
 const mana=node('aside','tcg-mana');mana.setAttribute('aria-label','Available mana');mana.append(node('span','','MANA'));for(const color of ['colorless','light','shadow','fire','water','wind','earth']){const orb=node('span','mana-'+color);orb.title=color+' mana';orb.setAttribute('aria-label',(p.mana[color]||0)+' '+color+' mana');orb.append(node('strong','',String(p.mana[color]||0)));const image=node('img');image.src=color==='colorless'?'/webpages/apps/tcg/mana-colorless.svg':'/images/mlg-assets/Characters/c-roles/'+color+'.svg';image.alt=color;orb.append(image);mana.append(orb);}app.append(mana);
 if(error){const message=node('p','tcg-error',error);message.setAttribute('role','alert');app.append(message);}
 app.append(board(game.players[1-game.active],false),board(p,true));
 const armory=area('Armory',p.armory,item=>{const d=definition(item),card=cardView(d);const target=select(p.characters.map(c=>[c.uid,definition(c).name]),'Equip '+d.name+' to');const actions=node('div','tcg-card-actions');actions.append(actionSection('Equip '+d.subtype,actionField('Equip to',target),button('Equip · '+cost(d),()=>execute(()=>equip(game,item.uid,target.value)))));card.append(actions);return card;});
 const hand=area('Your private hand',[],()=>{});hand.querySelector('.tcg-card-row').replaceChildren();
 p.hand.forEach((id,index)=>{const d=catalog[id],card=cardView(d),target=d.type==='skill'?select(p.characters.map(c=>[c.uid,definition(c).name]),'Attach '+d.name+' to'):null;const cast=button(d.type==='equipment'?'Place in armory · Free':'Play · '+cost(d),()=>execute(()=>play(game,index,target?.value)));cast.disabled=d.type!=='equipment'&&!pay(p.mana,d.cost,false)||d.type==='skill'&&!p.characters.length;const actions=node('div','tcg-card-actions');actions.append(actionSection(d.type==='skill'?'Attach Skill':d.type==='equipment'?'Store Equipment':'Play Card',...(target?[actionField('Attach to',target)]:[]),cast));
  for(const {source,host,ability}of attachmentChoices(game,d)){const section=effectSection(ability,definition(host).name);section.append(button('Activate · '+cost(ability),()=>execute(()=>activateAbility(game,source.uid,ability.id,{handIndex:index}))));actions.append(section);}
  card.append(actions);hand.querySelector('.tcg-card-row').append(card);});
 const dock=node('section','tcg-dock'),tabs=node('div','tcg-dock-tabs');
 const handTab=button('Hand · '+p.hand.length,()=>{hand.hidden=false;armory.hidden=true;handTab.setAttribute('aria-pressed','true');armoryTab.setAttribute('aria-pressed','false');});
 const armoryTab=button('Armory · '+p.armory.length,()=>{hand.hidden=true;armory.hidden=false;handTab.setAttribute('aria-pressed','false');armoryTab.setAttribute('aria-pressed','true');});
 handTab.setAttribute('aria-pressed','true');armoryTab.setAttribute('aria-pressed','false');armory.hidden=true;tabs.setAttribute('aria-label','Card tray');tabs.append(handTab,armoryTab);const sideControls=node('aside','tcg-side-controls');sideControls.setAttribute('aria-label','Hand and turn controls');sideControls.append(tabs,turnPanel);dock.append(sideControls,hand,armory);app.append(dock);
 for(const tray of [hand,armory])fanHand(tray.querySelector('.tcg-card-row'));
}
setup();
