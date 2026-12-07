// Run from the repository root: node scripts/tcg-balance-audit.mjs [result.json].
// Fixed seeds provide regression evidence, not a human-play win-rate estimate.
import {writeFile} from 'node:fs/promises';
import {deckPresets} from '../webpages/apps/tcg/shared/cards.js';
import {createGame, reactionDetails} from '../webpages/apps/tcg/game/engine.js';
import {chooseAIAction, applyAIAction} from '../webpages/apps/tcg/game/ai.js';
import {decisionOwner} from '../webpages/apps/tcg/game/automation.js';

const records = [];
for (let seed = 1; seed <= 12; seed++) {
  for (const startingPlayer of [0, 1]) {
    let state = seed * 1009;
    const random = () => {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      return state / 4294967296;
    };
    const game = createGame(deckPresets, random, {startingPlayer});
    const used = new Map();
    const failures = [];
    let actions = 0;
    while (game.winner === null && game.turn < 36 && actions < 600) {
      actions++;
      // Refresh optional paid reactions as the active-play controller does.
      const reactions = (game.pendingReactions || [])
        .map(reaction => reactionDetails(game, reaction.id)).filter(Boolean);
      game.pendingReactions = reactions.map(reaction => reaction.ticket);
      game.responseOwner = reactions.find(reaction => reaction.state.enabled)?.ticket.owner ?? null;
      const key = game.turn + ':' + decisionOwner(game);
      if (!used.has(key)) used.set(key, new Set());
      const action = chooseAIAction(game, {used: used.get(key), difficulty: 'standard'});
      try {
        applyAIAction(game, action);
        if (action.key) used.get(key).add(action.key);
      } catch (error) {
        failures.push(error.message);
        break;
      }
    }
    records.push({seed, startingPlayer, winner: game.winner, turn: game.turn,
      actions, failures, ending: game.log.at(-1)?.message});
  }
}
const result = {
  games: records.length,
  wins: deckPresets.map((deck, index) => ({
    deck: deck.name, wins: records.filter(record => record.winner === index).length,
  })),
  unfinished: records.filter(record => record.winner === null).length,
  meanTurns: records.reduce((total, record) => total + record.turn, 0) / records.length,
  records,
};
console.log(JSON.stringify(result));
if (process.argv[2]) await writeFile(process.argv[2], JSON.stringify(result, null, 2) + '\n');
if (result.unfinished || records.some(record => record.failures.length)) process.exitCode = 1;
