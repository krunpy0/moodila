package repository

import (
	"cmp"
	"slices"

	"moodshare/internal/models"

	"github.com/jackc/pgx/v5"
)

const wrappedSocialSQL = `WITH ` + wrappedFriendsCTE + `,
	own_entries AS (
		SELECT e.id FROM entries e
		JOIN users u ON u.id = e.user_id AND u.deleted_at IS NULL
		WHERE e.user_id = $1 AND e.date >= $2::date AND e.date < $3::date
	),
	given AS (
		SELECT i.kind, i.reaction, COUNT(*)::int AS count
		FROM (
			SELECT entry_id, 'reaction' AS kind, reaction FROM likes WHERE user_id = $1 AND created_at >= $4 AND created_at < $5
			UNION ALL
			SELECT entry_id, 'comment', '' FROM comments WHERE user_id = $1 AND created_at >= $4 AND created_at < $5
		) i
		JOIN entries e ON e.id = i.entry_id AND NOT e.is_hidden
		JOIN friends f ON f.id = e.user_id
		LEFT JOIN entry_friend_visibility ev ON ev.entry_id = e.id AND ev.friend_id = $1
		LEFT JOIN user_friend_visibility uv ON uv.user_id = e.user_id AND uv.friend_id = $1
		WHERE NOT COALESCE(ev.is_hidden, uv.hide_by_default, false)
		GROUP BY 1, 2
	),
	received AS (
		SELECT i.user_id, i.kind, i.reaction, COUNT(*)::int AS count
		FROM (
			SELECT l.user_id, 'reaction' AS kind, l.reaction FROM own_entries e JOIN likes l ON l.entry_id = e.id
			WHERE l.created_at >= $4 AND l.created_at < $5
			UNION ALL
			SELECT c.user_id, 'comment', '' FROM own_entries e JOIN comments c ON c.entry_id = e.id
			WHERE c.created_at >= $4 AND c.created_at < $5
		) i
		JOIN friends f ON f.id = i.user_id
		GROUP BY 1, 2, 3
	)
	SELECT f.id::text, f.username, f.display_name, f.avatar_url, r.kind, r.reaction, r.count
	FROM received r JOIN friends f ON f.id = r.user_id
	UNION ALL
	SELECT '', '', '', NULL, g.kind, g.reaction, g.count FROM given g
	UNION ALL
	SELECT '', '', '', NULL, 'new_friends', '', COUNT(*)::int FROM friends
	WHERE accepted_at >= $4 AND accepted_at < $5
`

func scanWrappedSocial(rows pgx.Rows) (models.WrappedSocial, error) {
	defer rows.Close()
	social := models.WrappedSocial{}
	received, given := &models.WrappedSupport{}, &models.WrappedSupport{}
	receivedReactions, givenReactions := map[string]int{}, map[string]int{}
	friends := map[string]*models.WrappedFriend{}
	for rows.Next() {
		var friend models.WrappedFriend
		var kind, reaction string
		var count int
		if err := rows.Scan(&friend.ID, &friend.Username, &friend.DisplayName, &friend.AvatarURL, &kind, &reaction, &count); err != nil {
			return social, err
		}
		switch {
		case kind == "new_friends":
			social.NewFriends = count
		case friend.ID == "":
			if kind == "comment" {
				given.Comments += count
			} else {
				givenReactions[reaction] += count
				given.Reactions += count
			}
		default:
			peer := friends[friend.ID]
			if peer == nil {
				peer = &friend
				friends[friend.ID] = peer
			}
			if kind == "comment" {
				peer.Comments += count
				received.Comments += count
			} else {
				peer.Reactions += count
				receivedReactions[reaction] += count
				received.Reactions += count
			}
		}
	}
	if err := rows.Err(); err != nil {
		return social, err
	}
	if received.Reactions+received.Comments+given.Reactions+given.Comments == 0 {
		return models.WrappedSocial{}, nil
	}
	social.Available, social.Received, social.Given = true, received, given
	received.Breakdown = wrappedReactionBreakdown(receivedReactions)
	given.Breakdown = wrappedReactionBreakdown(givenReactions)
	if len(given.Breakdown) > 0 {
		social.SignatureReaction = &given.Breakdown[0]
	}
	for _, friend := range friends {
		top := social.TopSupporter
		if friend.Reactions > 0 && (top == nil || friend.Reactions > top.Reactions ||
			(friend.Reactions == top.Reactions && friend.ID < top.ID)) {
			social.TopSupporter = friend
		}
		top = social.TopCommenter
		if friend.Comments > 0 && (top == nil || friend.Comments > top.Comments ||
			(friend.Comments == top.Comments && friend.ID < top.ID)) {
			social.TopCommenter = friend
		}
	}
	return social, nil
}

func wrappedReactionBreakdown(counts map[string]int) []models.WrappedReaction {
	result := make([]models.WrappedReaction, 0, len(counts))
	for reaction, count := range counts {
		switch reaction {
		case "❤️", "🫂", "👏", "💡", "😁", "🔥":
			result = append(result, models.WrappedReaction{Reaction: reaction, Count: count})
		}
	}
	slices.SortFunc(result, func(a, b models.WrappedReaction) int {
		return cmp.Or(cmp.Compare(b.Count, a.Count), cmp.Compare(a.Reaction, b.Reaction))
	})
	return result
}
