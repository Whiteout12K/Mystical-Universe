import {elementEffectTypes} from '../shared/element-effects.js';
import {
  targetOptions,
  triggerOptions,
  comparisons,
  subjects,
} from '../shared/rules.js';
import {effectDefinitions} from '../shared/effects.js';
const unitTargets = new Set([
  'ally',
  'self-or-ally',
  'self-and-ally',
  'all-allies',
  'enemy-character',
  'enemy',
  'all-enemies',
  'all-locations',
  'all-enemy-locations',
  'all-field',
  'event-target',
  'self',
  'leader',
  'district',
]);
export function effectDiagnostics(entry) {
  const issues = [],
    report = (level, index, message) =>
      issues.push({
        level,
        abilityId: entry.game.abilities[index]?.id,
        index,
        message,
      });
  for (const [index, a] of (entry.game.abilities || []).entries()) {
    if (!triggerOptions.includes(a.trigger))
      report('error', index, 'Choose a supported trigger.');
    if (a.target && !targetOptions.includes(a.target))
      report('error', index, 'Choose a supported target.');
    if (
      a.target === 'event-target' &&
      ['activated', 'on-summon', 'on-play'].includes(a.trigger)
    )
      report(
        'error',
        index,
        'Event Target requires a triggered event. Choose a normal target.',
      );
    if (a.condition?.all?.length === 0 || a.condition?.any?.length === 0)
      report('warning', index, 'This condition group is empty.');
    const checkCondition = (c) => {
      if (!c || typeof c !== 'object') return;
      if (
        c.left !== undefined &&
        c.operator &&
        !Object.hasOwn(comparisons, c.operator)
      )
        report('error', index, 'Unknown comparison operator.');
      if (c.subject && !subjects.includes(c.subject))
        report('error', index, 'Unknown condition subject.');
      if (
        c.left?.min !== undefined &&
        c.left?.max !== undefined &&
        c.left.min > c.left.max
      )
        report(
          'error',
          index,
          'The condition formula minimum exceeds its maximum.',
        );
      for (const list of [c.all, c.any])
        for (const child of list || []) checkCondition(child);
      checkCondition(c.not);
    };
    checkCondition(a.condition);
    if (!a.effects?.length) report('error', index, 'Add at least one effect.');
    for (const e of a.effects || []) {
      if (!Object.hasOwn(effectDefinitions, e.type))
        report('error', index, 'Unsupported effect: ' + e.type);
      if (
        ['buff', 'shield', ...elementEffectTypes].includes(e.type) &&
        e.duration === undefined
      )
        report(
          'warning',
          index,
          e.type +
            ' uses its default duration. Choose one explicitly for clarity.',
        );
      if (
        e.duration &&
        typeof e.duration === 'object' &&
        (!Number.isInteger(e.duration.turns) || e.duration.turns < 1)
      )
        report(
          'error',
          index,
          'Timed effects need a positive number of turns.',
        );
      if (
        e.type === 'return-hand' &&
        ['leader', 'district'].includes(e.target || a.target)
      )
        report('error', index, 'Leaders and districts cannot return to hand.');
      if (e.type === 'reduce-damage' && a.trigger !== 'on-incoming-attack')
        report(
          'warning',
          index,
          'Damage reduction needs an incoming attack to change.',
        );
      if (
        [
          'heal',
          'damage',
          'buff',
          'status',
          'shield',
          'ready',
          'return-hand',
        ].includes(e.type) &&
        !unitTargets.has(e.target || a.target || 'self')
      )
        report('error', index, 'This effect needs a field-card target.');
      if (
        (e.type === 'search' || e.type === 'recover') &&
        e.destination === 'field' &&
        e.filter?.type &&
        !['character', 'location'].includes(e.filter.type)
      )
        report(
          'error',
          index,
          'Only characters or locations can be searched directly onto the field.',
        );
      if (typeof e.amount === 'number' && e.amount === 0)
        report('warning', index, 'This effect has zero strength.');
    }
    if (a.exhaust && entry.game.type === 'location')
      report(
        'warning',
        index,
        'Rest costs are intended for characters or their attachments.',
      );
  }
  return issues;
}
