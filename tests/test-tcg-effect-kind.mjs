import test from 'node:test';import assert from 'node:assert/strict';
import {effectKind} from '../webpages/apps/tcg/shared/effect-kind.js';
import {statusCodex} from '../webpages/apps/tcg/shared/status-codex.js';
test('every codex status gets the matching Buff or Debuff display category',()=>{for(const d of Object.values(statusCodex)){const kind=d.kind==='buff'?'Buff':'Debuff';assert.equal(effectKind('['+d.name+']'),kind);}});
test('mana and sub-elements remain element labels',()=>{for(const label of ['[Water]','[Light]','[Glass]','[True Light]','[Lightning]','[Ice]'])assert.equal(effectKind(label),'');});
test('element modifiers and custom live effects use their actual sign',()=>{assert.equal(effectKind('[Water Boost]'),'Buff');assert.equal(effectKind('[Fire Vulnerable]'),'Debuff');assert.equal(effectKind('[Resistance]'),'Buff');assert.equal(effectKind('[Weakened]'),'Debuff');assert.equal(effectKind('[Icy Defense]',{modifiers:[{label:'Icy Defense',kind:'stats',stats:{def:2}}]}),'Buff');assert.equal(effectKind('[Ability Cost]',{modifiers:[{label:'Ability Cost',kind:'stats',stats:{atk:-1}}]}),'Debuff');});
