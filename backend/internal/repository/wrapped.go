package repository

import (
	"context"
	"encoding/json"
	"fmt"
	"time"

	"moodshare/internal/models"
	"moodshare/internal/wrapped"

	"github.com/jackc/pgx/v5"
)

// GetWrapped loads at most five aggregate queries regardless of the size of the diary.
func (r Entries) GetWrapped(ctx context.Context, userID string, year, maxYear, compareYear int, loc *time.Location) (wrapped.Data, error) {
	data := wrapped.Data{Year: year}
	start := time.Date(year, time.January, 1, 0, 0, 0, 0, loc)
	end := start.AddDate(1, 0, 0)
	from, to := start.Format(time.DateOnly), end.Format(time.DateOnly)

	rows, err := r.Pool.Query(ctx, wrappedYearsSQL, userID, fmt.Sprintf("%04d-01-01", wrapped.MinYear), fmt.Sprintf("%04d-01-01", maxYear+1))
	if err != nil {
		return data, err
	}
	data.Years, err = pgx.CollectRows(rows, func(row pgx.CollectableRow) (models.WrappedYear, error) {
		var summary models.WrappedYear
		err := row.Scan(&summary.Year, &summary.EntryCount, &summary.AvgMood)
		return summary, err
	})
	if err != nil {
		return data, err
	}
	for _, candidate := range data.Years {
		if candidate.Year == year {
			data.Numbers.EntryCount = candidate.EntryCount
		}
		if candidate.Year < year && (compareYear == 0 || candidate.Year == compareYear) && data.Previous == nil {
			data.Previous = &candidate
		}
	}
	if data.Numbers.EntryCount < wrapped.MiniMinimum {
		return data, nil
	}
	n := &data.Numbers
	i := &data.Intro
	var photoMemoriesJSON string
	err = r.Pool.QueryRow(ctx, wrappedCoreSQL, userID, from, to, loc.String(), wrapped.DifficultTags()).Scan(
		&n.EntryCount, &n.AvgMood, &data.MoodDeviation, &n.WordCount, &n.PhotoCount, &n.AudioCount, &n.AudioSeconds,
		&data.MoodCounts, &data.PreferenceCounts, &data.HiddenEntries, &data.VisibleEntries, &data.CustomEntries,
		&data.MorningEntries, &data.NightEntries, &data.DifficultDays, &data.FriendCount,
		&i.Date, &i.Mood, &i.Tags, &i.Excerpt, &i.PhotoURL, &photoMemoriesJSON,
	)
	if err != nil || n.EntryCount < wrapped.MiniMinimum {
		return data, err
	}
	if photoMemoriesJSON != "" {
		if err := json.Unmarshal([]byte(photoMemoriesJSON), &data.PhotoMemories); err != nil {
			return data, err
		}
	}

	rows, err = r.Pool.Query(ctx, wrappedCalendarSQL, userID, from, to)
	if err != nil {
		return data, err
	}
	if err := scanWrappedCalendar(rows, &data, start); err != nil {
		return data, err
	}

	var previousFrom, previousTo string
	if data.Previous != nil && n.EntryCount >= wrapped.FullMinimum {
		previousFrom = fmt.Sprintf("%04d-01-01", data.Previous.Year)
		previousTo = fmt.Sprintf("%04d-01-01", data.Previous.Year+1)
	}
	rows, err = r.Pool.Query(ctx, wrappedTagsSQL, userID, from, to, previousFrom, previousTo)
	if err != nil {
		return data, err
	}
	data.Tags, err = pgx.CollectRows(rows, pgx.RowToStructByPos[wrapped.TagAggregate])
	if err != nil || n.EntryCount < wrapped.FullMinimum {
		return data, err
	}

	rows, err = r.Pool.Query(ctx, wrappedSocialSQL, userID, from, to, start, end)
	if err != nil {
		return data, err
	}
	data.Social, err = scanWrappedSocial(rows)
	return data, err
}

const wrappedYearsSQL = `
	SELECT EXTRACT(YEAR FROM e.date)::int, COUNT(*)::int, AVG(e.mood)::double precision
	FROM entries e JOIN users u ON u.id = e.user_id AND u.deleted_at IS NULL
	WHERE e.user_id = $1 AND e.date >= $2::date AND e.date < $3::date
	GROUP BY 1
	ORDER BY 1 DESC
`

const wrappedFriendsCTE = `
	friends AS (
		SELECT u.id, u.username, COALESCE(u.display_name, '') AS display_name, u.avatar_url, f.accepted_at
		FROM (
			SELECT addressee_id AS friend_id, updated_at AS accepted_at
			FROM friendships WHERE requester_id = $1 AND status = 'accepted'
			UNION ALL
			SELECT requester_id, updated_at
			FROM friendships WHERE addressee_id = $1 AND status = 'accepted'
		) f
		JOIN users u ON u.id = f.friend_id AND u.deleted_at IS NULL
		WHERE NOT EXISTS (SELECT 1 FROM user_blocks WHERE blocker_id = $1 AND blocked_id = f.friend_id)
		  AND NOT EXISTS (SELECT 1 FROM user_blocks WHERE blocker_id = f.friend_id AND blocked_id = $1)
	)
`

const wrappedCoreSQL = `WITH ` + wrappedFriendsCTE + `,
	year_entries AS (
		SELECT e.*, EXTRACT(HOUR FROM e.created_at AT TIME ZONE $4)::int AS local_hour
		FROM entries e JOIN users u ON u.id = e.user_id AND u.deleted_at IS NULL
		WHERE e.user_id = $1 AND e.date >= $2::date AND e.date < $3::date
	),
	totals AS (
		SELECT COUNT(*)::int AS entry_count, COALESCE(AVG(e.mood), 0)::double precision AS avg_mood,
			COALESCE(STDDEV_POP(e.mood), 0)::double precision AS deviation,
			COALESCE(SUM(regexp_count(e.text, '[^[:space:]]+')), 0)::int AS words,
			COUNT(*) FILTER (WHERE NULLIF(BTRIM(e.photo_url), '') IS NOT NULL)::int AS photos,
			COUNT(*) FILTER (WHERE NULLIF(BTRIM(e.audio_url), '') IS NOT NULL)::int AS audio,
			COALESCE(SUM(e.audio_duration) FILTER (WHERE NULLIF(BTRIM(e.audio_url), '') IS NOT NULL), 0)::int AS seconds,
			ARRAY[
				COUNT(*) FILTER (WHERE e.mood = 1), COUNT(*) FILTER (WHERE e.mood = 2),
				COUNT(*) FILTER (WHERE e.mood = 3), COUNT(*) FILTER (WHERE e.mood = 4),
				COUNT(*) FILTER (WHERE e.mood = 5)
			]::int[] AS moods,
			ARRAY[
				COUNT(*) FILTER (WHERE e.support_preference = 'listen'),
				COUNT(*) FILTER (WHERE e.support_preference = 'advice'),
				COUNT(*) FILTER (WHERE e.support_preference = 'reach_out'),
				COUNT(*) FILTER (WHERE e.support_preference = 'no_discussion'),
				COUNT(*) FILTER (WHERE e.support_preference = 'distract_me')
			]::int[] AS preferences,
			COUNT(*) FILTER (WHERE e.is_hidden)::int AS hidden,
			COUNT(*) FILTER (WHERE NOT e.is_hidden AND EXISTS (
				SELECT 1 FROM friends f
				LEFT JOIN entry_friend_visibility ev ON ev.entry_id = e.id AND ev.friend_id = f.id
				LEFT JOIN user_friend_visibility uv ON uv.user_id = e.user_id AND uv.friend_id = f.id
				WHERE NOT COALESCE(ev.is_hidden, uv.hide_by_default, false)
			))::int AS visible,
			COUNT(*) FILTER (WHERE NOT e.is_hidden AND EXISTS (
				SELECT 1 FROM entry_friend_visibility ev JOIN friends f ON f.id = ev.friend_id
				WHERE ev.entry_id = e.id
			))::int AS custom,
			COUNT(*) FILTER (WHERE e.local_hour < 11)::int AS mornings,
			COUNT(*) FILTER (WHERE e.local_hour >= 22)::int AS nights,
			COUNT(*) FILTER (WHERE EXISTS (
				SELECT 1 FROM unnest(e.tags) AS tag WHERE LOWER(BTRIM(tag)) = ANY($5::text[])
			))::int AS difficult
		FROM year_entries e
	),
	bright_photos AS (
		SELECT
			e.date, e.mood, e.tags, e.photo_url,
			CASE WHEN e.date = (SELECT MIN(date) FROM year_entries) THEN 1 ELSE 0 END AS is_intro,
			ROW_NUMBER() OVER (
				PARTITION BY (EXTRACT(MONTH FROM e.date)::int % 12) / 3
				ORDER BY CASE WHEN e.date = (SELECT MIN(date) FROM year_entries) THEN 1 ELSE 0 END, e.mood DESC, e.date ASC
			) AS season_rank,
			ROW_NUMBER() OVER (
				PARTITION BY EXTRACT(MONTH FROM e.date)::int
				ORDER BY CASE WHEN e.date = (SELECT MIN(date) FROM year_entries) THEN 1 ELSE 0 END, e.mood DESC, e.date ASC
			) AS month_rank
		FROM year_entries e
		WHERE NULLIF(BTRIM(e.photo_url), '') IS NOT NULL
		  AND e.mood >= 4
		  AND NOT EXISTS (
			SELECT 1 FROM unnest(e.tags) AS tag WHERE LOWER(BTRIM(tag)) = ANY($5::text[])
		  )
	),
	selected_photos AS (
		SELECT date, mood, tags, photo_url
		FROM bright_photos
		ORDER BY season_rank ASC, month_rank ASC, is_intro ASC, mood DESC, date ASC
		LIMIT 4
	)
	SELECT totals.*, (SELECT COUNT(*)::int FROM friends),
		COALESCE(TO_CHAR(intro.date, 'YYYY-MM-DD'), ''), COALESCE(intro.mood, 0),
		COALESCE(intro.tags, '{}'::text[]),
		COALESCE(LEFT(BTRIM(intro.text), 160), ''), intro.photo_url,
		COALESCE((
			SELECT json_agg(
				json_build_object(
					'date', TO_CHAR(p.date, 'YYYY-MM-DD'),
					'mood', p.mood,
					'photo_url', p.photo_url,
					'tags', COALESCE(p.tags, '{}'::text[])
				)
				ORDER BY p.date ASC
			)::text
			FROM selected_photos p
		), '[]')
	FROM totals
	LEFT JOIN LATERAL (SELECT date, mood, tags, text, photo_url FROM year_entries ORDER BY date LIMIT 1) intro ON true
`

const wrappedCalendarSQL = `
	WITH year_entries AS (
		SELECT date, mood, date - ROW_NUMBER() OVER (ORDER BY date)::int AS streak_group
		FROM entries WHERE user_id = $1 AND date >= $2::date AND date < $3::date
	),
	streak AS (
		SELECT COUNT(*)::int AS days, TO_CHAR(MIN(date), 'YYYY-MM-DD') AS start_date,
			TO_CHAR(MAX(date), 'YYYY-MM-DD') AS end_date
		FROM year_entries GROUP BY streak_group ORDER BY days DESC, MIN(date) LIMIT 1
	)
	SELECT 'month', EXTRACT(MONTH FROM date)::int, COUNT(*)::int, AVG(mood)::double precision, '', ''
	FROM year_entries GROUP BY 2
	UNION ALL
	SELECT 'weekday', EXTRACT(ISODOW FROM date)::int, COUNT(*)::int, AVG(mood)::double precision, '', ''
	FROM year_entries GROUP BY 2
	UNION ALL
	SELECT 'streak', 0, days, 0, start_date, end_date FROM streak
	ORDER BY 1, 2
`

func scanWrappedCalendar(rows pgx.Rows, data *wrapped.Data, start time.Time) error {
	defer rows.Close()
	data.Months = make([]models.WrappedMonth, 12)
	for i := range data.Months {
		month := start.AddDate(0, i, 0)
		data.Months[i] = models.WrappedMonth{Month: i + 1, Days: month.AddDate(0, 1, -1).Day()}
	}
	for rows.Next() {
		var kind, from, to string
		var index, count int
		var avg float64
		if err := rows.Scan(&kind, &index, &count, &avg, &from, &to); err != nil {
			return err
		}
		switch kind {
		case "month":
			data.Months[index-1].EntryCount = count
			data.Months[index-1].AvgMood = &avg
		case "weekday":
			data.Weekdays = append(data.Weekdays, models.WrappedDay{Day: index, EntryCount: count, AvgMood: avg})
		case "streak":
			data.Streak = models.WrappedStreak{Days: count, StartDate: from, EndDate: to}
		}
	}
	return rows.Err()
}

const wrappedTagsSQL = `
	SELECT EXTRACT(YEAR FROM e.date)::int,
		CASE WHEN e.date >= $2::date THEN EXTRACT(MONTH FROM e.date)::int ELSE 0 END,
		MIN(t.tag), COUNT(*)::int, SUM(e.mood)::int
	FROM entries e
	CROSS JOIN LATERAL (
		SELECT LOWER(BTRIM(tag)) AS key, MIN(BTRIM(tag)) AS tag
		FROM UNNEST(e.tags) AS tag
		WHERE BTRIM(tag) <> ''
		GROUP BY 1
	) t
	WHERE e.user_id = $1 AND (
		(e.date >= $2::date AND e.date < $3::date) OR
		(e.date >= NULLIF($4, '')::date AND e.date < NULLIF($5, '')::date)
	)
	GROUP BY 1, 2, t.key
`
