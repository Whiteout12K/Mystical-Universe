import {catalog, deckPresets} from '../../shared/cards.js';
import {attack} from '../engine.js';
export const practiceScenarios = [
  {
    id: 'blocking',
    name: 'Blocking & Resting',
    description:
      'Compare ready defenders with a rested character. Preview an incoming attack and protect your leader.',
  },
  {
    id: 'reactions',
    name: 'Charged Reaction',
    description:
      'Kiara has built five Charged stacks. Preview how a Water attack changes the damage.',
  },
  {
    id: 'constructs',
    name: 'Construct Defense',
    description:
      'Manage a crowded board of facedown constructs, inspect their stats, and choose blockers.',
  },
];
export function practiceConfigs() {
  return deckPresets.slice(0, 2).map((d, i) => ({
    ...structuredClone(d),
    deckId: d.id,
    deckName: d.name,
    name: i ? 'Practice Rival' : 'You',
  }));
}
export function preparePractice(game, id) {
  if (!practiceScenarios.some((s) => s.id === id))
    throw Error('Unknown practice scenario.');
  const [p, q] = game.players;
  game.active = 0;
  p.mana = {colorless: 6, light: 3, water: 4, fire: 2, wind: 3, shadow: 3};
  q.mana = {colorless: 3, water: 3, wind: 3, shadow: 3};
  const unit = (id, uid) => ({
    uid: 'practice-' + uid,
    id,
    hp: catalog[id].hp,
    leader: false,
    attacked: false,
    rested: false,
    blocked: false,
    tempAtk: 0,
    tempHp: 0,
    tempStats: {},
    summonWindow: true,
    abilityUses: {},
    skills: [],
    equipment: [],
    modifiers: [],
    statuses: [],
  });
  p.characters[0].skills.push(unit('skill-frost', 'water-skill'));
  p.characters[0].skills[0].hp = undefined;
  if (id === 'blocking') {
    p.characters.push(unit('raymond', 'ready'), unit('lucy', 'resting'));
    p.characters.at(-1).rested = true;
    q.characters[0].skills.push(unit('skill-frost', 'incoming-water'));
    game.active = 1;
    attack(game, q.characters[0].uid, q.characters[0].skills[0].uid, {
      targetCount: 1,
    });
  }
  if (id === 'reactions') {
    q.characters[0].statuses = [
      {
        id: 'charged',
        amount: 5,
        turns: 1,
        sourceId: 'kiara',
        sourceUid: 'practice-kiara',
      },
    ];
    p.hand = ['kiara', 'skill-frost', ...p.hand.slice(0, 5)];
  }
  if (id === 'constructs')
    for (let i = 0; i < 4; i++)
      q.characters.push({
        ...unit('kaden', 'construct-' + i),
        id: 'body-minion',
        hp: 5,
        minion: {hp: 5, def: 2, atk: 0},
        materialId: q.deck.pop(),
      });
  game.log.push({
    id: game.log.length + 1,
    type: 'Practice',
    turn: game.turn,
    active: game.active,
    player: 0,
    message: 'Practice · ' + practiceScenarios.find((s) => s.id === id).name,
  });
  return game;
}
