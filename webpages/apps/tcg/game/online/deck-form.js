import {availableDecks} from '../deck-tools.js';
import {validateOnlineDeck,importDeckCode,exportDeckCode} from '../../shared/deck-code.js';
import {readGuestPreferences,writeGuestPreferences} from './client.js';
export function onlineDeckForm({node,button,storage,defaultName='',onChange=()=>{}}){
 const preferences=readGuestPreferences(),element=node('div','tcg-online-deck-form'),name=node('input'),picker=node('select'),summary=node('p','tcg-muted'),importBox=node('details'),code=node('textarea'),file=node('input'),status=node('p','tcg-tool-notice');let choices=availableDecks(storage);
 if(preferences.deck)try{const saved=validateOnlineDeck(preferences.deck);if(!choices.some(d=>d.id===saved.id))choices.push(saved);}catch{}
 name.value=defaultName||preferences.name||'';name.maxLength=28;name.required=true;picker.required=true;name.placeholder='Your name';name.autocomplete='nickname';name.setAttribute('aria-label','Online player name');picker.setAttribute('aria-label','Online deck');
 const field=(label,control)=>{const row=node('label','tcg-field');row.append(node('span','',label),control);return row;};
 const selected=()=>choices.find(d=>d.id===picker.value)||choices[0];
 function update(){const d=selected();summary.textContent=d?d.name+' · 40 cards · Choose Ready in the room when you are set.':'';onChange();}
 function fill(id){picker.replaceChildren(...choices.map(d=>new Option(d.name,d.id)));picker.value=id||preferences.deck?.id||choices[0]?.id;update();}fill();picker.onchange=update;name.oninput=onChange;
 code.rows=3;code.maxLength=16384;code.placeholder='Paste an MLD1 deck code or deck JSON';code.setAttribute('aria-label','Import online deck');file.type='file';file.accept='.json,.txt,application/json,text/plain';file.setAttribute('aria-label','Import deck file');
 const accept=text=>{try{const d=importDeckCode(text);d.id='imported-'+crypto.randomUUID();choices.push(d);fill(d.id);status.textContent='Imported '+d.name+'.';}catch(e){status.textContent=e.message;}};
 file.onchange=async()=>{const item=file.files[0];if(!item)return;if(item.size>16384){status.textContent='Deck import is too large.';return;}accept(await item.text());};
 importBox.append(node('summary','','Import or share a deck'),code,button('Use Imported Deck',()=>accept(code.value)),file,button('Copy Selected Deck Code',async()=>{try{await navigator.clipboard.writeText(exportDeckCode(selected()));status.textContent='Deck code copied.';}catch{code.value=exportDeckCode(selected());status.textContent='Copy the code from the text box.';}}));element.append(field('Player name · required',name),field('Deck · required',picker),summary,importBox,status);
 return{element,readiness(){const missing=[];if(!name.value.trim())missing.push('enter your player name');try{validateOnlineDeck(selected());}catch{missing.push('choose a valid 40-card deck');}return missing;},read(){const trimmed=name.value.trim();if(!trimmed)throw Error('Enter your player name.');const deck=validateOnlineDeck(selected());writeGuestPreferences({name:trimmed,deck});return{name:trimmed,deck,presetId:selected()?.preset?deck.id:null};},setName(value){if(!name.value)name.value=value;onChange();}};
}
