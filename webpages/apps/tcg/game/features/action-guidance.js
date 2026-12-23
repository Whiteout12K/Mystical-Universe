import {isAttackSkill} from '../../shared/spells.js';
import {statusPrevents} from '../../shared/status-codex.js';
import {catalog} from '../../shared/cards.js';
import {statusText} from '../../shared/effect-text.js';
import {cardAbilities} from '../../shared/abilities.js';
import {shieldValue} from '../../shared/modifiers.js';
import {canAttachSkill} from '../../shared/mana-identity.js';
import {paymentPlan, preferredPayment} from '../../shared/mana-payment.js';
import {
  definition,
  abilityState,
  summonCandidates,
  reactionDetails,
  stats,
  statusLabels,
} from '../online/engine-bridge.js';
import {attack,characterAttacks,targetedAttackTargets,simulationCopy,legalTargets,defenseOptions,attackImpactPreview} from '../engine.js';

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
  const own = game.players[game.active];
  const unit = [...own.characters,...own.locations].find(c=>c.uid===uid);
  const definitionOfAttack = characterAttacks(unit).find(o=>o.id===attackId)?.d;
  const targeted = !!definitionOfAttack?.targeted;
  const simulate = targetUid=>{
    const copy=simulationCopy(game);
    attack(copy,uid,attackId,{...options,targetCount,targetUid,resolveTarget:false});
    return copy;
  };
  const onHit = pending=>(pending?.onHit||[]).map(({effect})=>effect.type==='status'?statusText(effect):effect.type==='leader-heal'?'Restore '+effect.amount+' HP to your leader.':'').filter(Boolean);
  const rowFor = (copy,c)=>{
    const owner=copy.players.find(p=>[p.district,...p.characters,...p.locations].includes(c));
    const {damage,shieldSpent}=attackImpactPreview(copy,c);
    return {uid:c.uid,name:definition(c).name,hp:c.hp,def:stats(owner,c).def,shield:shieldValue(c),
      statuses:statusLabels(c,{includeShield:false,includeStats:false}),damage,shieldSpent,lethal:damage>=c.hp,
      reaction:copy.pending.affinity==='water'&&(c.statuses||[]).some(s=>s.id==='charged'&&s.amount>=5)?'[Charged] discharges for +5 damage.':''};
  };
  if(targeted){
    const choices=targetedAttackTargets(game,unit,definitionOfAttack);
    if(!choices.length)throw Error('There is no eligible enemy character or location to target.');
    const targets=options.targetUid?choices.filter(c=>c.uid===options.targetUid):choices;
    if(!targets.length)throw Error('Choose an eligible enemy character or location to target.');
    const rows=[];
    let firstPending=null;
    for(const choice of targets){
      const copy=simulate(choice.uid),pending=copy.pending,recipient=legalTargets(copy)[0];
      firstPending??=pending;
      rows.push(recipient?{...rowFor(copy,recipient),onHit:onHit(pending)}:{uid:choice.uid,name:definition(choice).name,hp:choice.hp,damage:0,lethal:false,interrupted:true});
    }
    return {targeted,power:firstPending?.power||0,variable:firstPending?.damageFormula?.of==='target',
      rows,notice:'Choose an enemy card to hit immediately. No blocker is chosen.'+
      (firstPending?.needsRoll?' The critical die rolls automatically. Estimated damage is before the roll.':'')};
  }
  const copy=simulate(),pending=copy.pending;
  if(!pending)return {power:0,rows:[],notice:'An attack trigger ends the battle before blocking.'};
  const rows=pending.areaTargets
    ?(pending.pattern==='random-enemies'?copy.players[1-copy.active].characters:legalTargets(copy)).map(c=>rowFor(copy,c))
    :defenseOptions(copy).map(({card,cost,forced})=>({...rowFor(copy,card),blockCost:cost,forced}));
  return {power:pending.power,targeted,onHit:onHit(pending),variable:pending.damageFormula?.of==='target',
    rows,notice:(pending.needsRoll?'Crit adds dice result after declaration. ':'')+
    (pending.pattern==='random-enemies'?'These are possible targets; distinct recipients are randomized on declaration.':
      pending.areaTargets?'Every marked card is hit; no blockers are chosen.':
      'The defender chooses '+pending.remaining+' distinct recipient'+(pending.remaining===1?'':'s')+'.')+
    (definition(unit).type==='character'?' Attacking rests this character.':'')+' Optional reactions may change these estimates.'};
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
