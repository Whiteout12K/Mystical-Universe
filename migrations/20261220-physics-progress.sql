CREATE TABLE IF NOT EXISTS physics_progress (
 user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 question_id TEXT NOT NULL,
 payload TEXT NOT NULL,
 updated INTEGER NOT NULL,
 PRIMARY KEY(user_id,question_id)
);
