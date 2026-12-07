import {catalog} from '../../shared/cards.js';
import {featureLimits} from './settings.js';
const version = 1;
export function librarySignature() {
  let h = 2166136261;
  for (const c of JSON.stringify(catalog))
    h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return (h >>> 0).toString(16);
}
const signature = librarySignature();
export function matchStorageKey(scope = 'guest') {
  return 'ml-tcg-match-v1:' + scope;
}
export function replayFrame(game, label) {
  return {
    turn: game.turn,
    active: game.active,
    label: label || game.log.at(-1)?.message || 'Opening board',
    logCount: game.log.length,
    players: structuredClone(
      game.players.map((p) => ({
        name: p.name,
        district: p.district,
        characters: p.characters,
        locations: p.locations,
        spells: p.spells||[],
        globalAuras: p.globalAuras||[],
        exile: p.exile||[],
        armory: p.armory,
        mana: p.mana,
        handCount: p.hand.length,
        deckCount: p.deck.length,
        discardCount: p.discard.length,
      })),
    ),
    pending: structuredClone(game.pending),
  };
}
export function validSession(data) {
  return (
    data?.version === version &&
    data.library === signature &&
    typeof data.id === 'string' &&
    Array.isArray(data.configs) &&
    data.configs.length === 2 &&
    data.configs.every(
      (c) =>
        c &&
        Array.isArray(c.deck) &&
        catalog[c.leader]?.type === 'character' &&
        catalog[c.district]?.type === 'district',
    ) &&
    Array.isArray(data.frames) &&
    Array.isArray(data.game?.players) &&
    data.game.players.length === 2 &&
    Array.isArray(data.game.log) &&
    [0, 1].includes(data.game.active) &&
    [null, 0, 1].includes(data.game.winner) &&
    ['opening', 'play'].includes(data.game.phase) &&
    Number.isInteger(data.game.turn) &&
    data.game.turn >= 0 &&
    data.game.players.every(
      (p) =>
        p &&
        p.district &&
        catalog[p.district.id]?.type === 'district' &&
        [
          'characters',
          'locations',
          'armory',
          'hand',
          'deck',
          'discard',
          'ruins',
        ].every((k) => Array.isArray(p[k])) &&
        [...p.hand, ...p.deck, ...p.discard].every((id) =>
          Object.hasOwn(catalog, id),
        ) &&
        [...p.characters, ...p.locations, ...(p.spells||[]), ...p.armory].every(
          (c) => c?.uid && (c.minion || Object.hasOwn(catalog, c.id)),
        ),
    )
  );
}
export function createMatchSession({
  storage,
  scope = 'guest',
  onStatus = () => {},
} = {}) {
  let record = null,
    timer = 0,
    last = '',
    pending = false;
  const key = matchStorageKey(scope);
  const read = () => {
    try {
      const data = JSON.parse(storage?.getItem(key) || 'null');
      return validSession(data) ? data : null;
    } catch {
      return null;
    }
  };
  function flush() {
    clearTimeout(timer);
    timer = 0;
    if (!record || !pending) return false;
    try {
      const existing = read();
      if (
        existing &&
        ((existing.id !== record.id && existing.startedAt > record.startedAt) ||
          (existing.id === record.id &&
            (existing.revision || 0) !== (record.revision || 0)))
      ) {
        onStatus(
          existing.id === record.id
            ? 'Saved in another tab · Resume from the menu to sync'
            : 'A newer match owns this save · Current progress is not being saved',
        );
        pending = false;
        return false;
      }
      const nextRevision = (record.revision || 0) + 1;
      let text = JSON.stringify({...record, revision: nextRevision});
      while (
        text.length > featureLimits.saveMaxBytes &&
        record.frames.length > 1
      ) {
        record.frames.splice(0, Math.ceil(record.frames.length / 4));
        text = JSON.stringify({...record, revision: nextRevision});
      }
      if (text.length > featureLimits.saveMaxBytes)
        throw Error('Save too large');
      storage?.setItem(key, text);
      record.revision = nextRevision;
      pending = false;
      onStatus(storage ? 'Saved on this device' : 'Storage unavailable');
      return !!storage;
    } catch {
      onStatus('Autosave unavailable · Keep this tab open');
      return false;
    }
  }
  return {
    read,
    get record() {
      return record;
    },
    begin(configs, options, id = crypto.randomUUID()) {
      clearTimeout(timer);
      record = {
        version,
        revision: 0,
        library: signature,
        id,
        startedAt: Date.now(),
        savedAt: Date.now(),
        configs: structuredClone(configs),
        options: structuredClone(options),
        frames: [],
        game: null,
      };
      last = '';
    },
    restore(data) {
      if (!validSession(data))
        throw Error('This save uses a different card library or is damaged.');
      record = structuredClone(data);
      last = record.game.turn + ':' + record.game.log.length;
      return structuredClone(record.game);
    },
    capture(game, {force = false, label, persist = true} = {}) {
      if (!record) return;
      const next =
        game.turn +
        ':' +
        game.log.length +
        ':' +
        game.active +
        ':' +
        game.responseOwner +
        ':' +
        (game.pendingReactions || []).map((r) => r.id).join(',');
      if (next === last && !force) return;
      last = next;
      record.game = structuredClone(game);
      record.savedAt = Date.now();
      if (
        !record.frames.length ||
        record.frames.at(-1).logCount !== game.log.length ||
        label
      )
        record.frames.push(replayFrame(game, label));
      if (record.frames.length > featureLimits.replayFrames)
        record.frames.splice(
          0,
          record.frames.length - featureLimits.replayFrames,
        );
      pending = persist;
      clearTimeout(timer);
      if (persist) timer = setTimeout(flush, featureLimits.saveDebounceMs);
    },
    flush,
    remove() {
      clearTimeout(timer);
      record = null;
      pending = false;
      try {
        storage?.removeItem(key);
      } catch {}
    },
    dispose() {
      flush();
      clearTimeout(timer);
    },
  };
}
