import {advancedElementError} from './advanced-elements.js';
export const attackPatterns=[
 ['single','Single target','The defending player chooses one legal blocker.'],
 ['cleave','Cleave','The defender chooses several distinct recipients.'],
 ['enemy-characters','All enemy characters','Hits every opposing character; no blockers are chosen.'],
 ['enemy-board','Enemy board','Hits every opposing character, location, and district.'],
 ['random-enemies','Random enemy characters','Random distinct enemy characters, up to the recipient count.'],
 ['entire-board','Entire board','Hits both fields, including the attacker, districts and locations.'],
];
export const damageSources=[['atk','Own ATK'],['def','Own DEF'],['int','Own INT'],['hp','Own current HP'],['target:atk','Target ATK'],['target:def','Target DEF'],['target:int','Target INT'],['target:hp','Target current HP'],['scaling','Escalating damage (starts at 1)']];

export function attackDefinitionError(d){
 const elementError=advancedElementError(d);if(elementError)return elementError;
 if(d.pattern&&!attackPatterns.some(([id])=>id===d.pattern))return 'Choose a supported attack pattern.';
 if(d.damageFormula&&d.scaling)return 'Choose a stat formula or escalating damage, not both.';
 if(d.damageFormula&&(!['self','target','leader','opponent-leader','district','opponent-district'].includes(d.damageFormula.of)||!['atk','def','int','hp'].includes(d.damageFormula.stat)))return 'Choose a character/card stat and its owner for damage.';
 if(d.scaling&&(!Number.isInteger(d.scaling.start)||d.scaling.start<0||!Number.isInteger(d.scaling.step)||d.scaling.step<0||!Number.isInteger(d.scaling.max)||d.scaling.max<d.scaling.start))return 'Choose valid escalating damage values.';
 if(d.maxTargets!==undefined&&(!Number.isInteger(d.maxTargets)||d.maxTargets<1||d.maxTargets>24))return 'Choose between 1 and 24 recipients.';
 return '';
}
