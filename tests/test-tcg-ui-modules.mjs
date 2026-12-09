import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
test('browser entry modules parse in explicit ESM mode',()=>{
 for(const file of ['game/play.js','game/interface-controls.js','game/effect-details.js','game/attachments.js','game/features/match-feedback.js','public-gallery.js','shared/card-back.js','editor/app.js','editor/fields.js','editor/identity-fields.js','shared/identity-tags.js','shared/additional-costs.js','shared/constructs.js','shared/awakening-state.js','shared/attachment-options.js']){
  const source=readFileSync(new URL('../webpages/apps/tcg/'+file,import.meta.url),'utf8');
  const result=spawnSync(process.execPath,['--input-type=module','--check'],{input:source,encoding:'utf8'});
  assert.equal(result.status,0,file+': '+result.stderr);
 }
});

import {effectDetails} from '../webpages/apps/tcg/game/effect-details.js';
import {statusLabels} from '../webpages/apps/tcg/shared/modifiers.js';
test('contextual explanations use actual status stacks and elemental modifier amounts',()=>{
 const unit={statuses:[{id:'attack-up',amount:3,turns:2}],modifiers:[{kind:'element',affinity:'water',amount:-2}]};
 const labels=statusLabels(unit,{includeShield:false,includeStats:false});
 assert.match(effectDetails(unit,labels[0]),/3/);assert.match(effectDetails(unit,labels[0]),/2 affected/);
 assert.match(effectDetails(unit,labels[1]),/Water.*2 less/);
});

import {abilitySequenceText} from '../webpages/apps/tcg/shared/abilities.js';
import {effectSummary} from '../webpages/apps/tcg/shared/effect-summary.js';
test('a triggered sequence keeps its cost and outcomes in one sentence without damaging decimals',()=>{
 const ability={trigger:'on-attack',triggerScope:'ally',cost:{light:1},effects:[{type:'draw',amount:1},{type:'heal',amount:2}]};
 const text=abilitySequenceText(ability);assert.equal((text.match(/\./g)||[]).length,1);assert.match(text,/Pay 1 \[Light\].*Draw 1 card.*Heal self 2 HP/);
 assert.match(effectSummary(ability).text,/On attack.*ally events/i);
 assert.match(abilitySequenceText({text:'Gain 1.5 ATK. Draw 1 card.'}),/1\.5 ATK; Draw 1 card\.$/);
});
