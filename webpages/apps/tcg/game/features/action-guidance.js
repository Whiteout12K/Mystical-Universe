import {isAttackSkill} from '../../shared/spells.js';
import {statusPrevents} from '../../shared/status-codex.js';
import {catalog} from '../../shared/cards.js';
import {statusText} from '../../shared/effect-text.js';
import {cardAbilities} from '../../shared/abilities.js';
import {canAttachSkill} from '../../shared/mana-identity.js';
import {paymentPlan, preferredPayment} from '../../shared/mana-payment.js';
import {
  definition,
  abilityState,
  summonCandidates,
  attack,
  characterAttacks,
  targetedAttackTargets,
  simulationCopy,
  legalTargets,
  damagePreview,
  reactionDetails,
  stats,
  statusLabels,
} from '../online/engine-bridge.js';

export function handAvailability(game, index, owner = game.active) {
  if(game.online)return game.online.hands[index]||{enabled:false,reason:'Card unavailable.'};
  const player = game.players[owner],
    d = catalog[player.hand[index]];
  if (!d) return {enabled: false, reason: 'Card unavailable.'};
  if (
    game.winner !== null ||
    game.phase === 'opening' ||
    owner !== game.active ||
    game.pending ||
    (game.responseOwner !== undefined && game.responseOwner !== null)
  )
    return {enabled: false, reason: 'Wait for your next action window.'};
  if (d.type === 'location' && player.locationPlayedTurn === game.turn)
    return {enabled: false, reason: 'One location may be played each turn.'};
  if (d.type !== 'equipment' && !paymentPlan(player.mana, d.cost || {}))
    return {enabled: false, reason: 'Not enough matching mana.'};
  if (
    isAttackSkill(d) &&
    !player.characters.some((c) => canAttachSkill(d, definition(c)))
  )
    return {
      enabled: false,
      reason: 'No character has the required element identity.',
    };
  if(d.awakening&&(player.awakeningsUsed||[]).includes(d.awakening.characterId))return {enabled:false,reason:'This character has already awakened this match.'};
  if (d.summonRequirement && !summonCandidates(game, d.id).length)
    return {
      enabled: false,
      reason: 'No character meets the summon sacrifice requirement.',
    };
  return {
    enabled: true,
    reason:
      d.type === 'equipment'
        ? 'Ready to place in the armory.'
        : 'Ready to play.',
  };
}
export function fieldAvailability(game, unit) {
  const abilities = cardAbilities(definition(unit));
  const active = abilities.filter((a) =>
    ['activated', 'on-summon', 'on-play'].includes(a.trigger),
  );
  const enabled = active.filter((a) => abilityState(game, unit, a).enabled);
  const reactions = (game.pendingReactions || []).filter(
    (r) =>
      r.sourceUid === unit.uid && reactionDetails(game, r.id)?.state.enabled,
  );
  const p = game.players[game.active],
    attacks =
      p.characters.includes(unit) &&
      !unit.rested &&
      !unit.attacked &&
      !statusPrevents(unit,'attack') &&
      ((definition(unit).attacks || []).length || (unit.skills || []).length);
  return {
    enabled: !!(
      enabled.length ||
      reactions.length ||
      (attacks && !game.pending)
    ),
    reason:
      enabled.length +
      ' available abilities' +
      (reactions.length ? ' · ' + reactions.length + ' reactions' : '') +
      (attacks ? ' · Can attack' : ''),
  };
}
export function suggestedPayment(player, cost, settings) {
  const reserve = player.hand.map((id) => catalog[id]?.cost).filter(Boolean);
  for (const color of settings.preserveMana || [])
    reserve.push({[color]: 1000});
  return settings.smartMana
    ? preferredPayment(player.mana, cost, reserve)
    : paymentPlan(player.mana, cost)?.payment;
}
export function attackForecast(game, uid, attackId, targetCount = 1, options = {}) {
  const copy = simulationCopy(game);
  // Targeted attacks: forecast every card the attacker may pick (any one works for the preview).
  const own = copy.players[copy.active], unit = own.characters.find((c) => c.uid === uid) || own.locations.find((c) => c.uid === uid);
  const targeted = !!characterAttacks(unit).find((o) => o.id === attackId)?.d.targeted;
  const choices = targeted ? targetedAttackTargets(copy) : [];
  attack(copy, uid, attackId, {...options,targetCount,resolveTarget:false,...(targeted?{targetUid:options.targetUid||choices[0]?.uid||''}:{})});
  const pending = copy.pending;
  if (!pending)
    return {
      power: 0,
      rows: [],
      notice: 'An attack trigger ends the battle before blocking.',
    };
  const rows = (targeted?choices:pending.pattern==='random-enemies'?copy.players[1-copy.active].characters:legalTargets(copy)).map((c) => ({
    uid: c.uid,
    name: definition(c).name,
    hp: c.hp,
    def:stats(copy.players.find(p=>[p.district,...p.characters,...p.locations].includes(c))||copy.players[1-copy.active],c).def,
    shield:(c.modifiers||[]).filter(m=>m.kind==='shield').reduce((n,m)=>n+m.amount,0),
    statuses:statusLabels(c,{includeShield:false,includeStats:false}),
    damage: damagePreview(copy, c),
    lethal: damagePreview(copy, c) >= c.hp,
    reaction:
      pending.affinity === 'water' &&
      (c.statuses || []).some((s) => s.id === 'charged' && s.amount >= 5)
        ? '[Charged] discharges for +5 damage.'
        : '',
  }));
  return {
    power: pending.power,
    targeted,
    onHit:(pending.onHit||[]).map(({effect})=>effect.type==='status'?statusText(effect):effect.type==='leader-heal'?'Restore '+effect.amount+' HP to your leader.':'').filter(Boolean),
    variable:pending.damageFormula?.of==='target',
    rows,
    notice: (pending.needsRoll?'Crit adds dice result after declaration. ':'')+(pending.pattern==='random-enemies'?'These are possible targets; distinct recipients are randomized on declaration. ':pending.areaTargets?'Every marked card is hit; no blockers are chosen. ':'' )+
      (targeted?'You choose a non-leader recipient; it cannot be redirected':pending.areaTargets?'The area pattern determines recipients.':'The defender chooses '+pending.remaining+' distinct recipient'+(pending.remaining===1?'':'s')) +
      '. Attacking rests this character; it cannot block unless its rules allow it. Optional reactions may change these estimates.',
  };
}
export function pendingEffects(game) {
  const rows = [];
  for (const ticket of game.pendingReactions || []) {
    const details = reactionDetails(game, ticket.id);
    if (details)
      rows.push({
        kind: 'choice',
        uid: details.entry.host.uid,
        text: definition(details.entry.source)?.name || 'Optional reaction',
        description:
          details.state.reason || 'Choose to pay or skip this reaction.',
        enabled: details.state.enabled,
      });
  }
  for (const p of game.players)
    for (const c of [p.district, ...p.characters, ...p.locations, ...(p.spells||[])]) {
      for (const mod of c.modifiers || []) {
        const end = mod.expires;
        rows.push({
          kind: 'duration',
          uid: c.uid,
          text: definition(c).name,
          description:
            (Object.entries(mod.stats || {})
              .map(([k, v]) => (v >= 0 ? '+' : '') + v + ' ' + k.toUpperCase())
              .join(', ') ||
              mod.kind ||
              'Temporary effect') +
            ' · ' +
            (end === 'never'
              ? 'Permanent'
              : (mod.remainingTurns ? mod.remainingTurns + ' turns · ' : '') +
                (end === 'start' ? 'Start of ' : 'End of ') +
                (game.players[mod.owner]?.name || 'owner') +
                '’s turn'),
        });
      }
      for (const status of c.statuses || [])
        rows.push({
          kind: 'status',
          uid: c.uid,
          text: definition(c).name,
          description:
            '[' +
            status.id +
            '] ' +
            (status.amount || '') +
            (status.id === 'charged'
              ? ' · Persists until its discharge rule resolves'
              : status.turns
                ? ' · ' + status.turns + ' owner turn(s) remaining'
                : ' · Until its rule resolves'),
        });
    }
  return rows;
}
