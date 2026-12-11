import {catalog} from '../../shared/cards.js';
import {damagePreview} from '../engine.js';
export function explainAIAction(game, action, owner) {
  const player = game.players[owner];
  if (action.kind === 'play') {
    const d = catalog[player.hand[action.index]];
    return d?.type === 'location'
      ? 'Build mana production and district points.'
      : d?.type === 'skill'
        ? 'Give a compatible character another attack option.'
        : d?.type === 'equipment'
          ? 'Prepare equipment for a later attachment.'
          : 'Expand the field and improve board presence.';
  }
  if (action.kind === 'equip')
    return 'Increase a character’s effective combat stats.';
  if (action.kind === 'attack')
    return action.targetUid
      ? 'Pick off a chosen support or location the defender cannot protect.'
      : 'Convert a ready attack into pressure against the current defenses.';
  if (action.kind === 'defend') {
    const c =
      [...player.characters, ...player.locations].find((c) => c.uid === action.uid) || player.district;
    return damagePreview(game, c) < c.hp
      ? 'Choose a recipient that survives the estimated damage.'
      : 'Choose the least costly legal recipient for this attack.';
  }
  if (action.kind === 'reaction')
    return 'Use an available reaction when its estimated benefit exceeds its cost.';
  if (action.kind === 'ability')
    return 'Use a legal effect that improves the current position or enables a follow-up.';
  if (action.kind === 'roll-crit') return 'Roll the critical die once for this attack.';
  if (action.kind === 'resolve-area') return 'Resolve all marked recipients without choosing blockers.';
  if (action.kind === 'discard-spell') return 'Discard a spell with no useful legal resolution.';
  if (action.kind === 'end')
    return 'No evaluated continuation improves the position enough to commit resources.';
  return 'Keep the opening hand and begin the planned setup.';
}
