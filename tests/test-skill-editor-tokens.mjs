import test from 'node:test';
import assert from 'node:assert/strict';
import {tokenizeCharacterText,editableTokenPattern} from '../assets/js/skill-editor-tokens.js';
const avery={name:'Avery Obtainia',nickname:'Avery',gender:'male'};
test('pasted names become nickname tokens without replacing partial names or protected text',()=>{
 assert.equal(tokenizeCharacterText('Avery Obtainia and Avery gain power. Averyson remains.',avery,{pronouns:true}),'{{nickname}} and {{nickname}} gain power. Averyson remains.');
 assert.equal(tokenizeCharacterText('{{nickname:c2}} [Avery] https://example.org/Avery/he',avery,{pronouns:true}),'{{nickname:c2}} [Avery] https://example.org/Avery/he');
 assert.equal(tokenizeCharacterText("Avery’s shield is ready.",avery,{pronouns:true}),'{{nickname}}’s shield is ready.');
});
test('gendered pronouns become role tokens while neutral and plural pronouns stay literal',()=>{
 assert.equal(tokenizeCharacterText('He heals him with his skill. She heals herself; the shield is hers.',avery,{pronouns:true}),'{{Subject}} heals {{object}} with {{possessive}} skill. {{Subject}} heals {{reflexive}}; the shield is {{possessive_pronoun}}.');
 const neutral='They heal them with their skills. Theirs, themselves, themself, it, its, itself, you and your.';
 assert.equal(tokenizeCharacterText(neutral,avery,{pronouns:true}),neutral);
 assert.equal(tokenizeCharacterText("He's ready. She’ll heal her allies.",avery,{pronouns:true}),'{{Subject}} is ready. {{Subject}} will heal {{possessive}} allies.');
});
test('her and his are distinguished by grammatical context',()=>{
 assert.equal(tokenizeCharacterText('Heal her. Increase her attack. Give her a shield. This is his.',avery,{pronouns:true}),'Heal {{object}}. Increase {{possessive}} attack. Give {{object}} a shield. This is {{possessive_pronoun}}.');
 assert.equal(tokenizeCharacterText('Gives her [Shield]. Her own defense increases.',avery,{pronouns:true}),'Gives {{object}} [Shield]. {{Possessive}} own defense increases.');
});
test('token fields recognize current and cross-character pronouns without capturing effects',()=>{
 assert.deepEqual([...('{{nickname}} {{Subject:c11:2}} {{possessive_pronoun}} {{effect:shield}}').matchAll(editableTokenPattern)].map(m=>m[1]),['nickname','Subject:c11:2','possessive_pronoun']);
});

test('visual token fields show names and pronouns while cross-character and variant references remain distinct',async()=>{
 const {tokenDisplayText}=await import('../assets/js/skill-editor-tokens.js');
 const roster={c1:{nickname:'Avery',gender:'male'},c5:{nickname:'River',gender:'female'},c11:{nickname:'Subordinates',gender:'neutral',skill_variants:[{nickname:'Tony',gender:'male'},{nickname:'Ellie',gender:'female'}]}};
 assert.equal(tokenDisplayText('nickname',roster,'c1'),'Avery');
 assert.equal(tokenDisplayText('Subject',roster,'c1'),'He');
 assert.equal(tokenDisplayText('possessive',roster,'c5'),'her');
 assert.equal(tokenDisplayText('nickname:c5',roster,'c1'),'River');
 assert.equal(tokenDisplayText('reflexive:c11:1',roster,'c1'),'herself');
 assert.equal(tokenDisplayText('nickname',roster,'c11',1),'Ellie');
 assert.equal(tokenDisplayText('Subject:c11',roster,'c1'),'They');
});

test('authored pronouns stay literal by default',()=>{assert.equal(tokenizeCharacterText('She protects her allies.',avery),'She protects her allies.');});

test('possessive her retains the noun phrase across effect and token boundaries',()=>{
 const text='Boost her [Lightning Element] damage and her {{nickname:c2}} skill. Give her weapon power. Grant her +20% attack. Heal her while moving. Watch her attack.';
 assert.equal(tokenizeCharacterText(text,avery,{pronouns:true}),'Boost {{possessive}} [Lightning Element] damage and {{possessive}} {{nickname:c2}} skill. Give {{possessive}} weapon power. Grant {{object}} +20% attack. Heal {{object}} while moving. Watch {{object}} attack.');
 assert.equal(tokenizeCharacterText('her',avery,{pronouns:true,before:'Increase ',after:' attack.'}),'{{possessive}}');
 assert.equal(tokenizeCharacterText('her',avery,{pronouns:true,before:'Give ',after:' a shield.'}),'{{object}}');
});
test('uppercase grammatical roles survive conversion and gender switching',async()=>{
 const {tokenDisplayText}=await import('../assets/js/skill-editor-tokens.js');
 assert.equal(tokenizeCharacterText('SHE protects HER weapon. Heal HER.',avery,{pronouns:true}),'{{SUBJECT}} protects {{POSSESSIVE}} weapon. Heal {{OBJECT}}.');
 assert.equal(tokenDisplayText('POSSESSIVE',{c1:avery},'c1'),'HIS');
 assert.equal(tokenDisplayText('Object',{c1:avery},'c1'),'Him');
});
test('legacy object tokens before clear possessive nouns are repaired without changing real objects',async()=>{
 const {repairPronounTokens}=await import('../assets/js/skill-editor-tokens.js');
 assert.equal(repairPronounTokens('Increase {{object}} <b>max health</b>. Watch {{object:c2}} attack. Give {{Object:c1b}} a shield. {{OBJECT}} own weapon.'),'Increase {{possessive}} <b>max health</b>. Watch {{object:c2}} attack. Give {{Object:c1b}} a shield. {{POSSESSIVE}} own weapon.');
});

test('causative adjective complements use direct objects instead of possessives',async()=>{
 const {repairPronounTokens,tokenDisplayText}=await import('../assets/js/skill-editor-tokens.js');
 for(const phrase of ['makes her immune to attacks','renders her completely invulnerable','keeps her safe','leaves her unable to move','makes her attack']){
  assert.match(tokenizeCharacterText(phrase,avery,{pronouns:true}),/\{\{object\}\}/,phrase);
 }
 assert.equal(tokenizeCharacterText('makes her weapon immune',avery,{pronouns:true}),'makes {{possessive}} weapon immune');
 assert.equal(tokenizeCharacterText('makes her attacks stronger',avery,{pronouns:true}),'makes {{possessive}} attacks stronger');
 const river='that makes&nbsp;</span><span class="skill-dynamic">{{possessive}}</span><span>&nbsp;immune to non-elemental attacks';
 const fixed=repairPronounTokens(river);assert.match(fixed,/\{\{object\}\}/);assert.equal(repairPronounTokens(fixed),fixed);
 assert.equal(repairPronounTokens('MAKES {{POSSESSIVE:c1b}} fully immune'),'MAKES {{OBJECT:c1b}} fully immune');
 assert.equal(tokenDisplayText('object',{c1:avery},'c1'),'him');
 assert.equal(repairPronounTokens('makes {{possessive}} weapon immune'),'makes {{possessive}} weapon immune');
});
