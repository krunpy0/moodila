package repository

import (
	"context"
	"fmt"

	"moodshare/internal/models"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

type dbQuerier interface {
	QueryRow(ctx context.Context, sql string, args ...any) pgx.Row
}

type PushSender interface {
	SendToUser(ctx context.Context, userID string, payload models.PushPayload) error
	SendToUsers(ctx context.Context, userIDs []string, payload models.PushPayload) error
}

type Notifications struct {
	Pool       *pgxpool.Pool
	PushSender PushSender
}

func insertNotification(ctx context.Context, q dbQuerier, userID, actorID, notifType string, entityID, content *string) (string, bool, error) {
	isInserted := true
	var insertedID string
	if notifType == "like" {
		err := q.QueryRow(ctx, `
			INSERT INTO notifications (user_id, actor_id, type, entity_id, content)
			VALUES ($1, $2, $3, $4, $5)
			ON CONFLICT (user_id, actor_id, entity_id) WHERE type = 'like'
			DO UPDATE SET content = EXCLUDED.content, created_at = now(), is_read = false
			RETURNING id, (xmax = 0)`,
			userID, actorID, notifType, entityID, content,
		).Scan(&insertedID, &isInserted)
		if err != nil {
			return "", false, err
		}
		return insertedID, isInserted, nil
	}

	err := q.QueryRow(ctx, `
		INSERT INTO notifications (user_id, actor_id, type, entity_id, content)
		VALUES ($1, $2, $3, $4, $5)
		RETURNING id`,
		userID, actorID, notifType, entityID, content,
	).Scan(&insertedID)
	if err != nil {
		return "", false, err
	}
	return insertedID, true, nil
}

// CreateInTx inserts an in-app notification row within an existing transaction.
func (r Notifications) CreateInTx(ctx context.Context, tx pgx.Tx, userID, actorID, notifType string, entityID, content *string) (string, bool, error) {
	if userID == actorID {
		return "", false, nil
	}
	return insertNotification(ctx, tx, userID, actorID, notifType, entityID, content)
}

func (r Notifications) Create(ctx context.Context, userID, actorID, notifType string, entityID, content *string) error {
	if r.Pool == nil {
		return nil
	}
	// Don't notify self
	if userID == actorID {
		return nil
	}

	insertedID, isInserted, err := insertNotification(ctx, r.Pool, userID, actorID, notifType, entityID, content)
	if err != nil {
		return err
	}

	r.SendPushForNotification(ctx, userID, actorID, notifType, insertedID, entityID, content, isInserted)
	return nil
}

// SendPushForNotification dispatches the Web Push payload for an already-persisted notification.
func (r Notifications) SendPushForNotification(ctx context.Context, userID, actorID, notifType, insertedID string, entityID, content *string, isInserted bool) {
	if r.Pool == nil || r.PushSender == nil || userID == actorID {
		return
	}
	// Suppress push notification spam if reaction emoji was simply changed or updated
	if notifType == "like" && !isInserted {
		return
	}

		var actorName string
		var notifyReactions, notifyComments, notifyFriendRequests bool
		var recipientLocale string = "ru"
		notifyReactions = true
		notifyComments = true
		notifyFriendRequests = true

		err := r.Pool.QueryRow(ctx, `
			SELECT COALESCE(NULLIF(u.display_name, ''), u.username),
			       COALESCE(ns.notify_reactions, true),
			       COALESCE(ns.notify_comments, true),
			       COALESCE(ns.notify_friend_requests, true),
			       COALESCE(
			           (SELECT ps.locale FROM push_subscriptions ps WHERE ps.user_id = $2 ORDER BY ps.updated_at DESC LIMIT 1),
			           ns.locale,
			           'ru'
			       )
			FROM users u
			LEFT JOIN notification_settings ns ON ns.user_id = $2
			WHERE u.id = $1`,
			actorID, userID,
		).Scan(&actorName, &notifyReactions, &notifyComments, &notifyFriendRequests, &recipientLocale)
		if err != nil && actorName == "" {
			_ = r.Pool.QueryRow(ctx, `SELECT COALESCE(NULLIF(display_name, ''), username) FROM users WHERE id = $1`, actorID).Scan(&actorName)
		}
		if recipientLocale != "en" && recipientLocale != "ru" {
			recipientLocale = "ru"
		}
		if actorName == "" {
			if recipientLocale == "en" {
				actorName = "A friend"
			} else {
				actorName = "Друг"
			}
		}

		shouldPush := true
		switch notifType {
		case "like":
			shouldPush = notifyReactions
		case "comment":
			shouldPush = notifyComments
		case "friend_request", "friend_accept":
			shouldPush = notifyFriendRequests
		}

		if shouldPush {
			payload := models.PushPayload{
				Title:          "Moodila",
				URL:            "/feed",
				NotificationID: insertedID,
				Locale:         recipientLocale,
			}
			if entityID != nil {
				payload.EntryID = *entityID
			}

			cnt := ""
			if content != nil {
				cnt = *content
			}

			if recipientLocale == "en" {
				payload.MarkReadTitle = "Mark read"
				switch notifType {
				case "like":
					if cnt != "" {
						payload.Body = actorName + " reacted " + cnt
					} else {
						payload.Body = actorName + " liked your entry"
					}
					payload.Tag = "reaction"
					payload.URL = "/feed"
				case "comment":
					if cnt != "" {
						payload.Body = actorName + " commented: " + cnt
					} else {
						payload.Body = actorName + " commented on your entry"
					}
					payload.Tag = "comment"
					payload.URL = "/feed"
				case "friend_request":
					payload.Body = actorName + " sent you a friend request"
					payload.Tag = "friend_request"
					payload.URL = "/friends"
				case "friend_accept":
					payload.Body = actorName + " accepted your friend request"
					payload.Tag = "friend_accept"
					payload.URL = "/friends"
				default:
					payload.Body = actorName + " sent you a notification"
				}
			} else {
				payload.MarkReadTitle = "Прочитать"
				switch notifType {
				case "like":
					if cnt != "" {
						payload.Body = actorName + " поставил(а) реакцию " + cnt
					} else {
						payload.Body = actorName + " оценил(а) вашу запись"
					}
					payload.Tag = "reaction"
					payload.URL = "/feed"
				case "comment":
					if cnt != "" {
						payload.Body = actorName + " оставил(а) комментарий: " + cnt
					} else {
						payload.Body = actorName + " оставил(а) комментарий к вашей записи"
					}
					payload.Tag = "comment"
					payload.URL = "/feed"
				case "friend_request":
					payload.Body = actorName + " отправил(а) вам заявку в друзья"
					payload.Tag = "friend_request"
					payload.URL = "/friends"
				case "friend_accept":
					payload.Body = actorName + " принял(а) вашу заявку в друзья"
					payload.Tag = "friend_accept"
					payload.URL = "/friends"
				default:
					payload.Body = actorName + " отправил(а) вам уведомление"
				}
			}

		_ = r.PushSender.SendToUser(ctx, userID, payload)
	}
}

func (r Notifications) NotifyNewPost(ctx context.Context, authorID string, entry models.Entry) error {
	if r.Pool == nil {
		return nil
	}

	var authorName string
	err := r.Pool.QueryRow(ctx, `SELECT COALESCE(NULLIF(display_name, ''), username) FROM users WHERE id = $1`, authorID).Scan(&authorName)
	if err != nil {
		return err
	}

	rows, err := r.Pool.Query(ctx, `
		SELECT f_user.id,
		       EXISTS (SELECT 1 FROM push_subscriptions ps WHERE ps.user_id = f_user.id) AS has_push,
		       COALESCE(
		           (SELECT ps.locale FROM push_subscriptions ps WHERE ps.user_id = f_user.id ORDER BY ps.updated_at DESC LIMIT 1),
		           ns.locale,
		           'ru'
		       ) AS locale
		FROM (
			SELECT addressee_id AS friend_id
			FROM friendships
			WHERE requester_id = $1 AND status = 'accepted'
			UNION ALL
			SELECT requester_id AS friend_id
			FROM friendships
			WHERE addressee_id = $1 AND status = 'accepted'
		) friends
		JOIN users f_user ON f_user.id = friends.friend_id
		LEFT JOIN entry_friend_visibility efv ON efv.entry_id = $2 AND efv.friend_id = f_user.id
		LEFT JOIN user_friend_visibility ufv ON ufv.user_id = $1 AND ufv.friend_id = f_user.id
		LEFT JOIN notification_settings ns ON ns.user_id = f_user.id
		WHERE f_user.deleted_at IS NULL
		  AND COALESCE(efv.is_hidden, ufv.hide_by_default, false) = false
		  AND COALESCE(ns.notify_new_posts, true) = true
	`, authorID, entry.ID)
	if err != nil {
		return err
	}
	defer rows.Close()

	var friendIDs []string
	var pushFriendIDsRu []string
	var pushFriendIDsEn []string
	for rows.Next() {
		var fID string
		var hasPush bool
		var loc string
		if err := rows.Scan(&fID, &hasPush, &loc); err == nil {
			friendIDs = append(friendIDs, fID)
			if hasPush {
				if loc == "en" {
					pushFriendIDsEn = append(pushFriendIDsEn, fID)
				} else {
					pushFriendIDsRu = append(pushFriendIDsRu, fID)
				}
			}
		}
	}

	if len(friendIDs) == 0 {
		return nil
	}

	// 1. Batch insert in-app notifications for eligible friends
	var snippet *string
	if entry.Text != "" {
		runes := []rune(entry.Text)
		if len(runes) > 80 {
			snip := string(runes[:80]) + "…"
			snippet = &snip
		} else {
			snippet = &entry.Text
		}
	}
	_, _ = r.Pool.Exec(ctx, `
		INSERT INTO notifications (user_id, actor_id, type, entity_id, content)
		SELECT unnest($1::uuid[]), $2, 'new_post', $3, $4
		ON CONFLICT DO NOTHING`,
		friendIDs, authorID, entry.ID, snippet,
	)

	// 2. Send push notifications to friends who have active push subscriptions
	if r.PushSender != nil && (len(pushFriendIDsRu) > 0 || len(pushFriendIDsEn) > 0) {
		var recentCount int
		_ = r.Pool.QueryRow(ctx, `
			SELECT COUNT(*)
			FROM entries
			WHERE user_id = $1
			  AND is_hidden = false
			  AND created_at >= NOW() - INTERVAL '2 hours'
		`, authorID).Scan(&recentCount)
		if recentCount <= 0 {
			recentCount = 1
		}

		if len(pushFriendIDsRu) > 0 {
			authorNameRu := authorName
			if authorNameRu == "" {
				authorNameRu = "Друг"
			}
			bodyRu := authorNameRu + " поделился(ась) новой записью"
			if recentCount > 1 {
				bodyRu = fmt.Sprintf("%s опубликовал(а) %s", authorNameRu, formatPostsCountRu(recentCount))
			}
			payloadRu := models.PushPayload{
				Title:         "Moodila",
				Body:          bodyRu,
				Tag:           "new_post_" + authorID,
				URL:           "/feed",
				EntryID:       entry.ID,
				Locale:        "ru",
				MarkReadTitle: "Прочитать",
			}
			_ = r.PushSender.SendToUsers(ctx, pushFriendIDsRu, payloadRu)
		}

		if len(pushFriendIDsEn) > 0 {
			authorNameEn := authorName
			if authorNameEn == "" {
				authorNameEn = "A friend"
			}
			bodyEn := authorNameEn + " shared a new entry"
			if recentCount > 1 {
				bodyEn = fmt.Sprintf("%s published %s", authorNameEn, formatPostsCountEn(recentCount))
			}
			payloadEn := models.PushPayload{
				Title:         "Moodila",
				Body:          bodyEn,
				Tag:           "new_post_" + authorID,
				URL:           "/feed",
				EntryID:       entry.ID,
				Locale:        "en",
				MarkReadTitle: "Mark read",
			}
			_ = r.PushSender.SendToUsers(ctx, pushFriendIDsEn, payloadEn)
		}
	}

	return nil
}

func formatPostsCountEn(count int) string {
	if count == 1 {
		return "1 new entry"
	}
	return fmt.Sprintf("%d new entries", count)
}

func formatPostsCountRu(count int) string {
	rem10 := count % 10
	rem100 := count % 100
	if rem100 >= 11 && rem100 <= 14 {
		return fmt.Sprintf("%d новых записей", count)
	}
	if rem10 == 1 {
		return fmt.Sprintf("%d новую запись", count)
	}
	if rem10 >= 2 && rem10 <= 4 {
		return fmt.Sprintf("%d новые записи", count)
	}
	return fmt.Sprintf("%d новых записей", count)
}

func (r Notifications) List(ctx context.Context, userID string, limit int) ([]models.Notification, error) {
	if r.Pool == nil {
		return []models.Notification{}, nil
	}
	if limit <= 0 || limit > 50 {
		limit = 30
	}
	rows, err := r.Pool.Query(ctx, `
		SELECT n.id, n.user_id, n.actor_id, n.type, n.entity_id, n.content, n.is_read, n.created_at,
		       u.username, u.display_name, u.avatar_url
		FROM notifications n
		JOIN users u ON u.id = n.actor_id
		WHERE n.user_id = $1
		ORDER BY n.created_at DESC
		LIMIT $2`,
		userID, limit,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	list := make([]models.Notification, 0)
	for rows.Next() {
		var item models.Notification
		if err := rows.Scan(
			&item.ID, &item.UserID, &item.ActorID, &item.Type, &item.EntityID, &item.Content, &item.IsRead, &item.CreatedAt,
			&item.ActorUsername, &item.ActorDisplayName, &item.ActorAvatarURL,
		); err != nil {
			return nil, err
		}
		list = append(list, item)
	}
	return list, rows.Err()
}

func (r Notifications) UnreadCount(ctx context.Context, userID string) (int, error) {
	if r.Pool == nil {
		return 0, nil
	}
	var count int
	err := r.Pool.QueryRow(ctx, `
		SELECT COUNT(*)
		FROM notifications
		WHERE user_id = $1 AND is_read = false`,
		userID,
	).Scan(&count)
	return count, err
}

func (r Notifications) MarkAsRead(ctx context.Context, userID string, ids []string) ([]string, error) {
	if r.Pool == nil {
		return []string{}, nil
	}
	if len(ids) == 0 {
		rows, err := r.Pool.Query(ctx, `
			UPDATE notifications
			SET is_read = true
			WHERE user_id = $1 AND is_read = false
			RETURNING id`,
			userID,
		)
		if err != nil {
			return nil, err
		}
		defer rows.Close()
		markedIDs := make([]string, 0)
		for rows.Next() {
			var mid string
			if err := rows.Scan(&mid); err == nil {
				markedIDs = append(markedIDs, mid)
			}
		}
		return markedIDs, rows.Err()
	}

	rows, err := r.Pool.Query(ctx, `
		UPDATE notifications
		SET is_read = true
		WHERE user_id = $1 AND id = ANY($2::uuid[]) AND is_read = false
		RETURNING id`,
		userID, ids,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	markedIDs := make([]string, 0)
	for rows.Next() {
		var mid string
		if err := rows.Scan(&mid); err == nil {
			markedIDs = append(markedIDs, mid)
		}
	}
	return markedIDs, rows.Err()
}

func (r Notifications) MarkEntriesAsRead(ctx context.Context, userID string, entryIDs []string) ([]string, error) {
	if r.Pool == nil || len(entryIDs) == 0 {
		return []string{}, nil
	}

	rows, err := r.Pool.Query(ctx, `
		UPDATE notifications
		SET is_read = true
		WHERE user_id = $1
		  AND type = 'new_post'
		  AND entity_id = ANY($2::uuid[])
		  AND is_read = false
		RETURNING id`,
		userID, entryIDs,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	markedIDs := make([]string, 0)
	for rows.Next() {
		var mid string
		if err := rows.Scan(&mid); err == nil {
			markedIDs = append(markedIDs, mid)
		}
	}
	return markedIDs, rows.Err()
}

// DeleteOlderThanBatch deletes up to batchSize notifications older than the given number of days.
func (r Notifications) DeleteOlderThanBatch(ctx context.Context, days int, batchSize int) (int64, error) {
	if r.Pool == nil {
		return 0, nil
	}
	if days <= 0 {
		days = 30
	}
	if batchSize <= 0 {
		batchSize = 5000
	}

	tag, err := r.Pool.Exec(ctx, `
		WITH to_delete AS (
			SELECT id FROM notifications
			WHERE created_at < NOW() - ($1 * INTERVAL '1 day')
			LIMIT $2
		)
		DELETE FROM notifications
		WHERE id IN (SELECT id FROM to_delete)`,
		days, batchSize,
	)
	if err != nil {
		return 0, err
	}
	return tag.RowsAffected(), nil
}

// PurgeOld deletes all notifications older than days in batches of batchSize.
func (r Notifications) PurgeOld(ctx context.Context, days int, batchSize int) (int64, error) {
	if r.Pool == nil {
		return 0, nil
	}
	var total int64
	for {
		deleted, err := r.DeleteOlderThanBatch(ctx, days, batchSize)
		if err != nil {
			return total, err
		}
		total += deleted
		if deleted == 0 {
			break
		}
	}
	return total, nil
}

