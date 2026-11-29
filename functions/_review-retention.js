const tables=new Set(['wiki_edits','skill_edits']);
export const publishedRetentionMs=24*60*60*1000;
function tableName(table){if(!tables.has(table))throw Error('Unknown review queue.');return table;}
export async function ensureReviewRetention(db,table){
 tableName(table);
 const columns=await db.prepare('PRAGMA table_info('+table+')').all();
 if(!columns.results.some(column=>column.name==='published_at')){
  try{await db.prepare('ALTER TABLE '+table+' ADD COLUMN published_at INTEGER').run();}
  catch(error){if(!String(error.message).includes('duplicate column'))throw error;}
 }
 await db.prepare('CREATE INDEX IF NOT EXISTS '+table+'_published ON '+table+'(status,published_at)').run();
}
export async function prunePublishedReviews(db,table,now=Date.now()){
 tableName(table);
 // Legacy rows have no publication timestamp; use their original submission date.
 await db.prepare("DELETE FROM "+table+" WHERE status='rejected' OR (status='published' AND COALESCE(published_at,created_at) < ?)").bind(now-publishedRetentionMs).run();
}
