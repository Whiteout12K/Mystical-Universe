// Device-local preferences. Keep all feature defaults and bounds here.
export const featureDefaults = Object.freeze({
  confirmBlocks: true,
  smartMana: true,
  quickPay: true,
  preserveMana: [],
  handLock: true,
  keyboardCards: true,
  autosave: true,
  aiDifficulty: 'standard',
  explainAI: false,
  trackBalance: true,
});
export const aiLevels = Object.freeze({
  practice: {label: 'Practice', lookahead: false, limit: 8, branches: 0},
  standard: {label: 'Standard', lookahead: true, limit: 24, branches: 4},
  tactician: {label: 'Tactician', lookahead: true, limit: 40, branches: 6},
});
export const featureLimits = Object.freeze({
  replayFrames: 100,
  balanceMatches: 100,
  saveDebounceMs: 180,
  saveMaxBytes: 4500000,
});
const key = 'ml-tcg-settings-v1',
  colors = ['light', 'shadow', 'fire', 'water', 'wind', 'earth'];
export function normalizeSettings(input = {}) {
  if (!input || typeof input !== 'object') input = {};
  const result = {...featureDefaults};
  for (const k of Object.keys(result))
    if (typeof result[k] === 'boolean' && typeof input[k] === 'boolean')
      result[k] = input[k];
  if (
    typeof input.confirmBlocks !== 'boolean' &&
    typeof input.confirmActions === 'boolean'
  )
    result.confirmBlocks = input.confirmActions;
  result.aiDifficulty = Object.hasOwn(aiLevels, input.aiDifficulty)
    ? input.aiDifficulty
    : 'standard';
  result.preserveMana = [
    ...new Set(
      (Array.isArray(input.preserveMana) ? input.preserveMana : []).filter(
        (c) => colors.includes(c),
      ),
    ),
  ];
  return result;
}
export function readSettings(storage) {
  try {
    return normalizeSettings(
      JSON.parse((storage ?? globalThis.localStorage)?.getItem(key) || '{}'),
    );
  } catch {
    return normalizeSettings();
  }
}
export function writeSettings(value, storage) {
  const result = normalizeSettings(value);
  try {
    (storage ?? globalThis.localStorage)?.setItem(key, JSON.stringify(result));
    return {value: result, saved: true};
  } catch {
    return {value: result, saved: false};
  }
}
