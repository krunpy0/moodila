CREATE INDEX IF NOT EXISTS likes_user_created_idx ON likes (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS comments_user_created_idx ON comments (user_id, created_at DESC);
