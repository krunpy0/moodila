package repository

import (
	"cmp"
	"slices"

	"moodshare/internal/models"

	"github.com/jackc/pgx/v5"
)

const wrappedSocialSQL = `WITH ` + wrappedFriendsCTE + `,
	own_entries AS (
		SELECT e.id,
			(e.mood <= 2 OR e.support_preference IN ('listen', 'reach_out')) AS is_tough
		FROM entries e
		JOIN users u ON u.id = e.user_id AND u.deleted_at IS NULL
		WHERE e.user_id = $1 AND e.date >= $2::date AND e.date < $3::date
	),
	given AS (
		SELECT f.id AS user_id, i.kind, i.reaction, COUNT(*)::int AS count
		FROM (
			SELECT entry_id, 'given_reaction' AS kind, reaction FROM likes WHERE user_id = $1 AND created_at >= $4 AND created_at < $5
			UNION ALL
			SELECT entry_id, 'given_comment', '' FROM comments WHERE user_id = $1 AND created_at >= $4 AND created_at < $5
		) i
		JOIN entries e ON e.id = i.entry_id AND NOT e.is_hidden
		JOIN friends f ON f.id = e.user_id
		LEFT JOIN entry_friend_visibility ev ON ev.entry_id = e.id AND ev.friend_id = $1
		LEFT JOIN user_friend_visibility uv ON uv.user_id = e.user_id AND uv.friend_id = $1
		WHERE NOT COALESCE(ev.is_hidden, uv.hide_by_default, false)
		GROUP BY 1, 2, 3
	),
	received AS (
		SELECT i.user_id, i.kind, i.reaction, i.is_tough, COUNT(*)::int AS count
		FROM (
			SELECT l.user_id, 'reaction' AS kind, l.reaction, e.is_tough FROM own_entries e JOIN likes l ON l.entry_id = e.id
			WHERE l.created_at >= $4 AND l.created_at < $5
			UNION ALL
			SELECT c.user_id, 'comment', '', e.is_tough FROM own_entries e JOIN comments c ON c.entry_id = e.id
			WHERE c.created_at >= $4 AND c.created_at < $5
		) i
		JOIN friends f ON f.id = i.user_id
		GROUP BY 1, 2, 3, 4
	)
	SELECT f.id::text, f.username, f.display_name, f.avatar_url,
		CASE WHEN r.is_tough THEN 'tough_' || r.kind ELSE r.kind END, r.reaction, r.count
	FROM received r JOIN friends f ON f.id = r.user_id
	UNION ALL
	SELECT f.id::text, f.username, f.display_name, f.avatar_url, g.kind, g.reaction, g.count
	FROM given g JOIN friends f ON f.id = g.user_id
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
	toughFriends := map[string]*models.WrappedFriend{}
	givenFriends := map[string]*models.WrappedFriend{}
	getFriend := func(pool map[string]*models.WrappedFriend, base models.WrappedFriend) *models.WrappedFriend {
		peer := pool[base.ID]
		if peer == nil {
			copyFriend := base
			peer = &copyFriend
			pool[base.ID] = peer
		}
		return peer
	}
	for rows.Next() {
		var friend models.WrappedFriend
		var kind, reaction string
		var count int
		if err := rows.Scan(&friend.ID, &friend.Username, &friend.DisplayName, &friend.AvatarURL, &kind, &reaction, &count); err != nil {
			return social, err
		}
		switch kind {
		case "new_friends":
			social.NewFriends = count
		case "given_comment":
			given.Comments += count
			if friend.ID != "" {
				getFriend(givenFriends, friend).Comments += count
			}
		case "given_reaction":
			givenReactions[reaction] += count
			given.Reactions += count
			if friend.ID != "" {
				getFriend(givenFriends, friend).Reactions += count
			}
		case "comment", "tough_comment":
			getFriend(friends, friend).Comments += count
			received.Comments += count
			if kind == "tough_comment" {
				getFriend(toughFriends, friend).Comments += count
			}
		case "reaction", "tough_reaction":
			getFriend(friends, friend).Reactions += count
			receivedReactions[reaction] += count
			received.Reactions += count
			if kind == "tough_reaction" {
				getFriend(toughFriends, friend).Reactions += count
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
	social.SteadyAnchor = pickTopCombinedFriend(toughFriends)
	social.TopRecipient = pickTopCombinedFriend(givenFriends)
	return social, nil
}

func pickTopCombinedFriend(friends map[string]*models.WrappedFriend) *models.WrappedFriend {
	var best *models.WrappedFriend
	for _, friend := range friends {
		total := friend.Reactions + friend.Comments
		if total == 0 {
			continue
		}
		if best == nil {
			best = friend
			continue
		}
		bestTotal := best.Reactions + best.Comments
		if total > bestTotal ||
			(total == bestTotal && friend.Comments > best.Comments) ||
			(total == bestTotal && friend.Comments == best.Comments && friend.ID < best.ID) {
			best = friend
		}
	}
	return best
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
