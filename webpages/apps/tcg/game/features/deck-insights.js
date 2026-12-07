import {isAttackSkill} from '../../shared/spells.js';
import {catalog} from '../../shared/cards.js';
import {cardAbilities} from '../../shared/abilities.js';
import {manaIdentity, canAttachSkill} from '../../shared/mana-identity.js';
import {deckAnalysis} from '../deck-tools.js';
import {deckCompletionError} from '../deck-selection.js';
export function inspectDeck(draft) {
  const base = deckAnalysis(draft.deck, draft.leader, draft.district),
    errors = [],
    warnings = [];
  const roleError = deckCompletionError(draft);
  if (roleError) errors.push(roleError);
  const counts = new Map();
  for (const id of draft.deck) counts.set(id, (counts.get(id) || 0) + 1);
  for (const [id, n] of counts)
    if (n > 2) errors.push((catalog[id]?.name || id) + ' exceeds two copies.');
  const characters = [...counts.keys()]
    .map((id) => catalog[id])
    .filter((c) => c?.type === 'character');
  for (const id of counts.keys()) {
    const c = catalog[id];
    if (isAttackSkill(c) && !characters.some((d) => canAttachSkill(c, d)))
      warnings.push(c.name + ' cannot attach to any character in this deck.');
  }
  const production = {...(catalog[draft.district]?.production || {})};
  for (const id of draft.deck)
    for (const [color, n] of Object.entries(catalog[id]?.production || {}))
      production[color] = (production[color] || 0) + n;
  for (const color of Object.keys(base.affinities))
    if (!production[color])
      warnings.push(
        'No printed ' +
          color +
          ' production. Check your mana-creating effects.',
      );
  const effects = draft.deck.flatMap((id) =>
    cardAbilities(catalog[id] || {}).flatMap((a) => a.effects || []),
  );
  return {
    ...base,
    errors: [...new Set(errors)],
    warnings,
    production,
    draw: effects.filter((e) => e.type === 'draw').length,
    search: effects.filter((e) => e.type === 'search').length,
    discard: effects.filter((e) => e.type === 'discard').length,
  };
}
export function deckSuggestions(draft, limit = 6) {
  const leader = catalog[draft.leader],
    characters = draft.deck
      .map((id) => catalog[id])
      .filter((c) => c?.type === 'character'),
    identity = new Set(characters.flatMap(manaIdentity)),
    tags = new Set(leader?.characterTags || []),
    counts = new Map();
  for (const id of draft.deck) counts.set(id, (counts.get(id) || 0) + 1);
  return Object.values(catalog)
    .filter(
      (c) =>
        !c.minion &&
        c.type !== 'district' &&
        (counts.get(c.id) || 0) < 2 &&
        (!c.type ||
          !isAttackSkill(c) ||
          characters.some((d) => canAttachSkill(c, d))),
    )
    .map((card) => {
      const reasons = [],
        elements = Object.keys(card.cost || {}).filter(
          (c) => c !== 'colorless',
        ),
        shared = elements.filter((c) => identity.has(c));
      let score = 0;
      if (card.characterTags?.some((t) => tags.has(t))) {
        score += 6;
        reasons.push('Related to your leader');
      }
      if (shared.length) {
        score += shared.length * 2;
        reasons.push('Uses your deck’s elements');
      }
      if (card.type === 'skill' && leader && canAttachSkill(card, leader)) {
        score += 4;
        reasons.push('Attaches to your leader');
      }
      if (Object.keys(card.production || {}).some((c) => identity.has(c))) {
        score += 3;
        reasons.push('Supports your mana');
      }
      const effects = cardAbilities(card).flatMap((a) => a.effects || []);
      if (effects.some((e) => ['draw', 'search'].includes(e.type))) {
        score += 2;
        reasons.push('Adds draw or search');
      }
      if (elements.some((c) => !identity.has(c))) score -= 5;
      return {card, score, reason: reasons.join(' · ')};
    })
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score || a.card.name.localeCompare(b.card.name))
    .slice(0, limit);
}
