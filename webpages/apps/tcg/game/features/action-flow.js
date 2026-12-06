// Target menus open only when requested. Payment is the final commit screen.
export function defaultChoice(options, {requireExplicit = false} = {}) {
  return {
    value: requireExplicit ? '' : options[0]?.[0] || '',
    confirmed: !requireExplicit && options.length > 0,
    text: requireExplicit ? '' : options[0]?.[1] || '',
  };
}
export function choicesReady(controls) {
  return controls
    .filter(Boolean)
    .every(
      (control) =>
        control.confirmed &&
        control.options.some((option) => option.value === control.value),
    );
}
export function needsManaChoice(cost = {}) {
  return Object.values(cost).some((amount) => amount > 0);
}
