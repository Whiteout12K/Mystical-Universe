import {aiLevels, writeSettings} from './settings.js';
import {readBalance, balanceSummary, balanceKey} from './balance.js';
import {practiceScenarios} from './practice.js';
import {catalog} from '../../shared/cards.js';
import {pendingEffects} from './action-guidance.js';

export function featurePanels({
  node,
  button,
  popup,
  formatText,
  storage,
  scope,
  getSettings,
  setSettings,
  game,
  inspectUid,
  practice,
  replay,
}) {
  const text = (tag, cls, value) => {
    const n = node(tag, cls);
    formatText(n, value);
    return n;
  };
  function settings() {
    const content = node('div', 'tcg-feature-settings'),
      status = node('p', 'tcg-muted'),
      value = structuredClone(getSettings());
    const save = () => {
      const result = writeSettings(value, storage);
      setSettings(result.value);
      status.textContent = result.saved
        ? 'Saved on this device.'
        : 'Applied for this tab · browser storage unavailable.';
    };
    for (const [key, label, help] of [
      [
        'confirmBlocks',
        'Confirm blocking choices',
        'Review damage before committing a blocker. Card plays resolve from the mana screen.',
      ],
      [
        'smartMana',
        'Suggest efficient mana payments',
        'Preserve elements needed by other cards in your hand.',
      ],
      [
        'quickPay',
        'Pay automatically',
        'Spend the suggested mana right away instead of opening Choose Mana. A message says what was paid. You still choose cards used as costs.',
      ],
      [
        'handLock',
        'Keep a mobile hand card selected',
        'Sliding raises a card; releasing opens it. It stays raised until you choose another or dismiss selection.',
      ],
      [
        'keyboardCards',
        'Keyboard shortcuts',
        'Left/Right: cards · Up/Down: field and hand · Enter: inspect · Home/End: first/last · E twice: end turn · Ctrl/Cmd+Z: undo your last move (solo).',
      ],
      [
        'autosave',
        'Save unfinished matches on this device',
        'Resume after refreshing or returning to the site. This is a local save, not remote multiplayer synchronization.',
      ],
      [
        'explainAI',
        'Explain automatic moves',
        'Show a short strategic reason with the normal move announcement.',
      ],
      [
        'trackBalance',
        'Keep local balance results',
        'Track up to 100 completed matches. Practice games are excluded. Nothing is uploaded.',
      ],
    ]) {
      const row = node('label', 'tcg-setting-row'),
        input = node('input');
      input.type = 'checkbox';
      input.checked = value[key];
      input.onchange = () => {
        value[key] = input.checked;
        save();
      };
      const copy = node('span');
      copy.append(node('strong', '', label), node('small', '', help));
      row.append(input, copy);
      content.append(row);
    }
    const difficulty = node('select');
    difficulty.setAttribute('aria-label', 'AI difficulty');
    for (const [key, level] of Object.entries(aiLevels)) {
      const option = node('option', '', level.label);
      option.value = key;
      difficulty.append(option);
    }
    difficulty.value = value.aiDifficulty;
    difficulty.onchange = () => {
      value.aiDifficulty = difficulty.value;
      save();
    };
    const field = node('label', 'tcg-setting-row');
    field.append(node('span', '', 'AI difficulty'), difficulty);
    content.append(field);
    const preserve = node('fieldset', 'tcg-preserve-mana');
    preserve.append(node('legend', '', 'Prefer to preserve mana'));
    for (const color of ['light', 'shadow', 'fire', 'water', 'wind', 'earth']) {
      const row = node('label'),
        input = node('input');
      input.type = 'checkbox';
      input.checked = value.preserveMana.includes(color);
      input.onchange = () => {
        value.preserveMana = value.preserveMana.filter((c) => c !== color);
        if (input.checked) value.preserveMana.push(color);
        save();
      };
      row.append(input, text('span', '', '[' + color + ']'));
      preserve.append(row);
    }
    content.append(preserve, status);
    popup('Game Settings', content, {closeOnly: true});
  }
  function balance() {
    const rows = readBalance(storage, scope),
      summary = balanceSummary(rows),
      content = node('div', 'tcg-balance');
    content.append(
      node(
        'p',
        '',
        summary.matches +
          ' completed matches · ' +
          summary.averageTurns +
          ' average turns · ' +
          summary.longMatches +
          ' matches lasting 30+ turns · ' +
          summary.stalled +
          ' with 6+ consecutive turns without HP damage',
      ),
      node(
        'p',
        'tcg-muted',
        'Local observations, not proof of balance. Results include both player seats and distinguish saved deck IDs. Practice games are excluded.',
      ),
    );
    const table = node('table', 'tcg-feature-table'),
      head = node('tr');
    for (const title of ['Deck', 'Games', 'Wins', 'Win rate'])
      head.append(node('th', '', title));
    table.append(head);
    for (const d of summary.decks) {
      const row = node('tr');
      for (const v of [
        d.name,
        d.played,
        d.wins,
        Math.round((d.wins / d.played) * 100) + '%',
      ])
        row.append(node('td', '', String(v)));
      table.append(row);
    }
    content.append(table, node('h3', '', 'Frequently unused cards'));
    if (!rows.length)
      content.append(
        node('p', 'tcg-muted', 'Finish a match to begin collecting results.'),
      );
    for (const card of summary.unused)
      content.append(
        node(
          'p',
          '',
          (catalog[card.id]?.name || card.id) +
            ' · ' +
            card.unused +
            ' / ' +
            card.included +
            ' copies left in hand or deck',
        ),
      );
    content.append(
      button('Export Balance Data', () =>
        downloadJSON(rows, 'mystical-legends-balance.json'),
      ),
      button('Clear Local Results', () => {
        const confirm = node('div');
        confirm.append(
          node(
            'p',
            '',
            'Delete the locally recorded balance results? Saved decks and matches stay available.',
          ),
          button('Confirm Clear Results', () => {
            try {
              storage?.removeItem(balanceKey(scope));
              document.querySelector('dialog[open]:last-of-type')?.close();
              content.querySelectorAll('table,p').forEach((n) => n.remove());
              content.prepend(node('p', '', 'Local balance results cleared.'));
            } catch {}
          }),
        );
        popup('Clear Balance Results', confirm, {
          parent: content.closest('dialog'),
          closeOnly: true,
        });
      }),
    );
    popup('Balance Notebook', content, {closeOnly: true});
  }
  function practiceMenu() {
    const content = node('div', 'tcg-practice-menu');
    for (const scenario of practiceScenarios) {
      const row = node('section', 'tcg-practice-choice');
      row.append(
        node('h3', '', scenario.name),
        node('p', '', scenario.description),
        button('Practice ' + scenario.name, () => practice(scenario.id)),
      );
      content.append(row);
    }
    popup('Practice Scenarios', content, {closeOnly: true});
  }
  function effects() {
    const current = game();
    if (!current) return;
    const content = node('div', 'tcg-effect-tracker');
    const paint = () => {
      content.replaceChildren();
      const rows = pendingEffects(current);
      if (!rows.length)
        content.append(
          node(
            'p',
            'tcg-muted',
            'No pending reactions, statuses, or timed effects.',
          ),
        );
      for (const row of rows) {
        const item = node('section', 'tcg-pending-effect');
        item.append(
          text('strong', '', row.text),
          text('p', '', row.description),
        );
        if (row.uid)
          item.append(
            button('Inspect Card', () =>
              inspectUid(row.uid, content.closest('dialog')),
            ),
          );
        content.append(item);
      }
    };
    paint();
    popup('Effects & Durations', content, {closeOnly: true});
  }
  return {settings, balance, practiceMenu, effects, replay};
}
export function downloadJSON(value, name) {
  const url = URL.createObjectURL(
      new Blob([JSON.stringify(value, null, 2)], {type: 'application/json'}),
    ),
    link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
