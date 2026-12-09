import {eventText} from '../event-text.js';
import {definition} from '../engine.js';
import {mountStatus} from '../attachments.js';
// Read-only public snapshots: private hand/deck contents are never displayed.
export function replayViewer(
  frames,
  {node, button, cardView, inspect, popup, releaseCardImages, unfitCard},
) {
  const content = node('div', 'tcg-replay'),
    controls = node('div', 'tcg-feature-controls'),
    board = node('div', 'tcg-replay-board'),
    label = node('p'),
    slider = node('input'),
    counter = node('strong');
  let index = 0,
    dialog;
  slider.type = 'range';
  slider.min = '0';
  slider.max = String(Math.max(0, frames.length - 1));
  slider.value = '0';
  slider.setAttribute('aria-label', 'Replay action');
  const clean = () => {
    releaseCardImages(board);
    board.querySelectorAll('.tcg-card').forEach(unfitCard);
  };
  function paint() {
    clean();
    board.replaceChildren();
    const frame = frames[index];
    if (!frame) {
      label.textContent = 'No recorded actions yet.';
      return;
    }
    slider.value = String(index);
    counter.textContent = index + 1 + ' / ' + frames.length;
    label.replaceChildren();eventText(label,'Turn ' + frame.turn + ' · ' + frame.label,{players:frame.players,onCard:d=>inspect(cardView(d),{parent:dialog})});
    previous.disabled = index === 0;
    next.disabled = index === frames.length - 1;
    for (const [owner, p] of [...frame.players.entries()].reverse()) {
      const section = node('section','tcg-replay-field'),
        grid = node('div', 'tcg-replay-cards');
      section.append(
        node('h3', '', p.name + (frame.active === owner ? ' · Active' : '')),
        node(
          'p',
          'tcg-muted',
          'Hand ' +
            p.handCount +
            ' · Deck ' +
            p.deckCount +
            ' · Discard ' +
            p.discardCount + ' · Mana ' + Object.entries(p.mana||{}).filter(([,n])=>n).map(([color,n])=>n+' ['+color+']').join(' + '),
        ),
      );
      for (const c of [
        p.district,
        ...p.characters,
        ...p.locations,
        ...(p.spells||[]),
        ...p.armory,
      ]) {
        if (!definition(c)) continue;
        const cell = node('div', 'tcg-replay-card'),
          card = cardView(definition(c), c, p, {
            fit: true,
            onInspect: (c) => inspect(c, {parent: dialog}),
          });
        mountStatus(card,c,{...frame,pendingReactions:[]},false);
        const status=card.querySelector(':scope>.tcg-field-status');if(status)cell.append(status);
        cell.append(
          card,
          node('p', '', c.hp + ' HP' + (c.rested ? ' · Resting' : ' · Ready')),
        );
        if(c.skills?.length||c.equipment?.length){const attached=node('div','tcg-replay-attachments');for(const item of [...c.skills||[],...c.equipment||[]])attached.append(button(definition(item).name,()=>inspect(cardView(definition(item)),{parent:dialog}),'tcg-small-action'));cell.append(attached);}
        grid.append(cell);
      }
      section.append(grid);
      board.append(section);
    }
  }
  const previous = button('← Previous', () => {
      index = Math.max(0, index - 1);
      paint();
    }),
    next = button('Next →', () => {
      index = Math.min(frames.length - 1, index + 1);
      paint();
    });
  slider.oninput = () => {
    index = Number(slider.value);
    paint();
  };
  controls.append(previous, counter, next, slider);
  content.append(
    node(
      'p',
      'tcg-muted',
      'Public board snapshots after each resolved action. Open any card to inspect it. Older actions may be trimmed in very long matches.',
    ),
    controls,
    label,
    board,
  );
  dialog = popup('Battle Replay', content, {closeOnly: true});
  dialog.classList.add('tcg-replay-view');
  paint();
  dialog.addEventListener('close', clean, {once: true});
  return dialog;
}
