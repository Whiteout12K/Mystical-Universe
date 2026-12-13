-- Give every existing player save the default active team: three main characters and one support.
-- Saves that already have an active_team are left unchanged. New accounts get it from createInitialData().
-- Run once per database, e.g.:
--   npx wrangler d1 execute mystical-data --remote --file migrations/20261212-active-team.sql
--   npx wrangler d1 execute mystical-data --local  --file migrations/20261212-active-team.sql
UPDATE users
SET save_data = json_set(save_data, '$.active_team', json('{"main":["c1","c2","c3"],"support":["c5"]}')),
    updated_at = CURRENT_TIMESTAMP
WHERE json_valid(save_data)
  AND json_type(save_data) = 'object'
  AND json_type(save_data, '$.active_team') IS NULL;
