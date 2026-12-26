-- Executed in a transaction by db.Migrate.
ALTER TABLE entries
    DROP CONSTRAINT IF EXISTS entries_support_preference_check,
    ADD CONSTRAINT entries_support_preference_check
        CHECK (support_preference IN ('', 'listen', 'advice', 'reach_out', 'no_discussion', 'distract_me'));
