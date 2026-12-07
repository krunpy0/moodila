package repository

import (
	"context"
	"errors"
)

type EntrySaveCounts struct {
	QuickMoodLog int64 `json:"quick_mood_log"`
	FullForm     int64 `json:"full_form"`
}

func (r Entries) CountSave(ctx context.Context, source string) error {
	_, err := r.Pool.Exec(ctx, `
		INSERT INTO entry_save_counts (source, count) VALUES ($1, 1)
		ON CONFLICT (source) DO UPDATE SET count = entry_save_counts.count + 1`, source)
	return err
}

func (r Entries) SaveCounts(ctx context.Context) (EntrySaveCounts, error) {
	var counts EntrySaveCounts
	if r.Pool == nil {
		return counts, errors.New("database pool unavailable")
	}
	err := r.Pool.QueryRow(ctx, `
		SELECT COALESCE(MAX(count) FILTER (WHERE source = 'quick_mood_log'), 0),
		       COALESCE(MAX(count) FILTER (WHERE source = 'full_form'), 0)
		FROM entry_save_counts`).Scan(&counts.QuickMoodLog, &counts.FullForm)
	return counts, err
}
