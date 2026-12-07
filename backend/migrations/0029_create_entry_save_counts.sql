CREATE TABLE IF NOT EXISTS entry_save_counts (
    source TEXT PRIMARY KEY CHECK (source IN ('quick_mood_log', 'full_form')),
    count  BIGINT NOT NULL CHECK (count >= 0)
);
