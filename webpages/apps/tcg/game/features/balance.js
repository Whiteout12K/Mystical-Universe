import {featureLimits} from './settings.js';
export const balanceKey = (scope) => 'ml-tcg-balance-v1:' + scope;
export function matchResult(record) {
  const g = record.game;
  if (g.winner === null) return null;
  const damagingTurns = new Set(
    g.log
      .filter(
        (e) =>
          e.type === 'Damage' &&
          Number(/: (\d+) damage;/.exec(e.message)?.[1]) > 0,
      )
      .map((e) => e.turn),
  );
  let quiet = 0,
    longestQuietTurns = 0;
  for (let turn = 1; turn <= g.turn; turn++) {
    quiet = damagingTurns.has(turn) ? 0 : quiet + 1;
    longestQuietTurns = Math.max(longestQuietTurns, quiet);
  }
  return {
    id: record.id,
    at: Date.now(),
    duration: Math.max(0, Date.now() - record.startedAt),
    turns: g.turn,
    longestQuietTurns,
    winner: g.winner,
    practice: !!record.options.practice,
    ai: !!record.options.ai,
    difficulty: record.options.aiDifficulty || 'standard',
    decks: record.configs.map((c) => ({
      id: c.deckId || c.leader,
      name: c.deckName || c.deckId || c.leader,
      leader: c.leader,
      cards: [...c.deck, c.district],
    })),
    unused: g.players.map((p) => [...p.hand, ...p.deck]),
    played: g.log
      .filter((e) => ['Play', 'Equip', 'Ability', 'Attack'].includes(e.type))
      .map((e) => e.cardId)
      .filter(Boolean),
    discarded: g.players.map((p) => [...p.discard]),
  };
}
export function readBalance(storage, scope) {
  try {
    const data = JSON.parse(storage?.getItem(balanceKey(scope)) || '[]');
    return Array.isArray(data)
      ? data
          .filter(
            (r) =>
              r &&
              typeof r.id === 'string' &&
              Array.isArray(r.decks) &&
              r.decks.length === 2 &&
              r.decks.every(
                (d) =>
                  d && typeof d.name === 'string' && Array.isArray(d.cards),
              ) &&
              Array.isArray(r.unused) &&
              r.unused.every(Array.isArray) &&
              Number.isFinite(r.turns),
          )
          .slice(-featureLimits.balanceMatches)
      : [];
  } catch {
    return [];
  }
}
export function recordBalance(storage, scope, record) {
  const result = matchResult(record);
  if (!storage || !result || result.practice) return false;
  try {
    const rows = readBalance(storage, scope);
    if (rows.some((r) => r.id === result.id)) return false;
    rows.push(result);
    storage?.setItem(
      balanceKey(scope),
      JSON.stringify(rows.slice(-featureLimits.balanceMatches)),
    );
    return true;
  } catch {
    return false;
  }
}
export function balanceSummary(rows) {
  const decks = new Map(),
    cards = new Map();
  for (const row of rows)
    row.decks.forEach((deck, index) => {
      const key = deck.id + '|' + deck.leader;
      if (!decks.has(key))
        decks.set(key, {name: deck.name, played: 0, wins: 0});
      const item = decks.get(key);
      item.played++;
      if (row.winner === index) item.wins++;
      const unused = new Map();
      for (const id of row.unused?.[index] || [])
        unused.set(id, (unused.get(id) || 0) + 1);
      for (const id of deck.cards) {
        if (!cards.has(id)) cards.set(id, {id, included: 0, unused: 0});
        const c = cards.get(id);
        c.included++;
        if (unused.get(id)) {
          c.unused++;
          unused.set(id, unused.get(id) - 1);
        }
      }
    });
  return {
    matches: rows.length,
    averageTurns: rows.length
      ? Math.round((rows.reduce((n, r) => n + r.turns, 0) / rows.length) * 10) /
        10
      : 0,
    longMatches: rows.filter((r) => r.turns >= 30).length,
    stalled: rows.filter((r) => r.longestQuietTurns >= 6).length,
    decks: [...decks.values()],
    unused: [...cards.values()]
      .filter((c) => c.included >= 2)
      .sort((a, b) => b.unused / b.included - a.unused / a.included)
      .slice(0, 10),
  };
}
