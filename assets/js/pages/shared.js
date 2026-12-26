// Shared helpers for classic page scripts. Keep local aliases so existing
// inline event handlers and page-specific input semantics remain unchanged.
const MLPage = (() => {
  const entities = {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#039;'};
  const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g, char => entities[char]);
  const assetPath = value => {
    const path = String(value ?? '').trim();
    return !path || /^(https?:|data:|blob:)/.test(path) || path.startsWith('/') ? path : '/' + path;
  };
  const characterInfo = (database, id) => {
    const key = 'c' + id, characters = database.characters;
    return database[key] || characters?.[key] || (Array.isArray(characters) ? characters[id - 1] : {}) || {};
  };
  const number = (value, fallback = 0) => {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : fallback;
  };
  return {escapeHTML, assetPath, characterInfo, number};
})();
