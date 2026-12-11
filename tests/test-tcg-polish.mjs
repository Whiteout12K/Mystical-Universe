import test from 'node:test';import assert from 'node:assert/strict';
import {catalog,cardDatabase,deckPresets} from '../webpages/apps/tcg/shared/cards.js';
import {canEditCards} from '../webpages/apps/tcg/shared/editor-access.js';
import {retiredCharacters,upgradeSavedDeck} from '../webpages/apps/tcg/shared/card-aliases.js';
import {validateDeck,createGame,play,attack,defend} from '../webpages/apps/tcg/game/engine.js';
import {impactAffinity,impactColors} from '../webpages/apps/tcg/game/damage-feedback.js';
import {fieldChanges} from '../webpages/apps/tcg/game/field-motion.js';
test('one character remains per C-number/form and cards 001 through 006 retain their identity',()=>{
 const tags=new Set();for(const c of Object.values(catalog).filter(c=>c.type==='character'))for(const tag of c.characterTags){const key=tag+':'+(c.print?.character_variant||'base');assert.ok(!tags.has(key),key+' repeated');tags.add(key);}
 for(const [number,id]of ['avery','kiara','pyrus','kaden','ted','river'].entries()){const c=Object.values(cardDatabase.cards).find(c=>c.game.id===id);assert.equal(c.card_number.slice(0,3),String(number+1).padStart(3,'0'));}
 for(const id of Object.keys(retiredCharacters))assert.equal(catalog[id],undefined,id);for(const p of deckPresets)assert.equal(validateDeck(p.deck,p.leader),'');assert.ok(deckPresets[1].deck.includes('atlas'));
});
test('legacy saved character editions upgrade without exceeding copy counts or changing deck size',()=>{
 const record=structuredClone(deckPresets[0]);record.deck[1]='avery-winged';record.deck[2]='avery-regnum';const before=JSON.stringify(record),next=upgradeSavedDeck(record,catalog,deckPresets);assert.equal(next.deck.length,39);assert.equal(validateDeck(next.deck,next.leader),'');assert.ok(next.deck.every(id=>catalog[id]));assert.equal(JSON.stringify(record),before);
});
test('card editor is limited to Avery or offline use, including a denied direct public visit',()=>{
 assert.equal(canEditCards({hostname:'example.org'}),false);assert.equal(canEditCards({hostname:'example.org',account:{username:'Other',authenticated:true,connected:true}}),false);assert.equal(canEditCards({hostname:'example.org',account:{username:'Avery',connected:true}}),true);assert.equal(canEditCards({hostname:'localhost'}),true);assert.equal(canEditCards({hostname:'example.org',online:false}),true);assert.equal(canEditCards({hostname:'example.org',account:{username:'Other',authenticated:true,connected:false}}),true);
});
test('elemental damage feedback uses the attack source and records the actual HP loss',()=>{
 const g=createGame(deckPresets.slice(0,2),()=>.4),p=g.players[0],target=g.players[1].district;p.mana={light:10,colorless:10};p.hand=['skill-radiance'];play(g,0,p.leaderUid);const before=fieldChanges(null,g.players);attack(g,p.leaderUid,p.characters[0].skills[0].uid);defend(g,target.uid);const changes=fieldChanges(before.current,g.players).changes,hit=changes.find(c=>c.uid===target.uid&&c.kind==='damage');assert.equal(hit.affinity,'light');assert.equal(target.lastDamage.affinity,'light');assert.equal(hit.amount,-target.lastDamage.amount);assert.equal(impactAffinity('unknown'),'colorless');assert.ok(impactColors.water);
});

test('gallery categories and printed numbers follow a single continuous order without changing deck references',()=>{
 const rank={character:0,skill:1,location:2,district:2,equipment:3},ordered=Object.values(catalog);
 assert.deepEqual(ordered.map(c=>Number(c.print.card_number.match(/^\d+/)[0])),ordered.map((_,i)=>i+1));
 for(let i=1;i<ordered.length;i++)assert(rank[ordered[i-1].type]<=rank[ordered[i].type]);
 for(const entry of Object.values(cardDatabase.cards))assert.equal(catalog[entry.game.id].print.id,entry.id);
});
