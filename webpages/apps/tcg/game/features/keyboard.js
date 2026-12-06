// One delegated listener; selection never commits a card action.
export function arrowCardIndex(index, length, key) {
  if (!length) return -1;
  if (key === 'Home') return 0;
  if (key === 'End') return length - 1;
  if (index < 0) return key === 'ArrowLeft' ? length - 1 : 0;
  return (index + (key === 'ArrowLeft' ? -1 : 1) + length) % length;
}
export function installCardKeyboard(
  root,
  {enabled = () => true, onInspect = () => {}} = {},
) {
  const handler = (event) => {
    if (
      !enabled() ||
      event.altKey ||
      event.metaKey ||
      event.ctrlKey ||
      event.target.closest('input,textarea,select,[contenteditable="true"]')
    )
      return;
    if (
      ![
        'ArrowLeft',
        'ArrowRight',
        'ArrowUp',
        'ArrowDown',
        'Home',
        'End',
      ].includes(event.key)
    )
      return;
    const dialog = [...document.querySelectorAll('dialog[open]')].at(-1);
    if (dialog && !dialog.classList.contains('tcg-card-inspection')) return;
    if (!dialog && !root.contains(event.target)) return;
    const visible = (selector) =>
      [...root.querySelectorAll(selector)].filter(
        (c) => !c.closest('[hidden]') && c.getBoundingClientRect().width > 0,
      );
    const groups = [
      visible('.tcg-board-active .tcg-free-field>.tcg-card'),
      visible('.tcg-dock .tcg-area:not([hidden]) .tcg-card-row>.tcg-card'),
    ].filter((g) => g.length);
    if (!groups.length) return;
    const selected = dialog
      ? groups
          .flat()
          .find((c) => c.dataset.keyboardId === dialog.dataset.cardOrigin)
      : document.activeElement;
    if (dialog && !selected) return;
    let group = groups.findIndex((g) => g.includes(selected));
    if (group < 0) group = groups.length - 1;
    const index = groups[group].indexOf(selected);
    if (event.key === 'ArrowUp' || event.key === 'ArrowDown')
      group =
        (group + (event.key === 'ArrowUp' ? -1 : 1) + groups.length) %
        groups.length;
    const cards = groups[group],
      next =
        event.key === 'ArrowUp' || event.key === 'ArrowDown'
          ? Math.min(Math.max(0, index), cards.length - 1)
          : arrowCardIndex(index, cards.length, event.key);
    event.preventDefault();
    root
      .querySelectorAll('.tcg-keyboard-active')
      .forEach((c) => c.classList.remove('tcg-keyboard-active'));
    const card = cards[next];
    card.classList.add('tcg-keyboard-active');
    if (dialog) onInspect(card);
    else card.focus({preventScroll: true});
  };
  document.addEventListener('keydown', handler);
  return () => document.removeEventListener('keydown', handler);
}
