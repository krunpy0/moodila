package models

import "time"

type FriendInvite struct {
	ID        string    `json:"id"`
	CreatedAt time.Time `json:"created_at"`
	ExpiresAt time.Time `json:"expires_at"`
}

type CreatedFriendInvite struct {
	Invite FriendInvite `json:"invite"`
	Token  string       `json:"token"`
}

type FriendInviteOwner struct {
	ID          string  `json:"id"`
	Username    string  `json:"username"`
	DisplayName string  `json:"display_name"`
	AvatarURL   *string `json:"avatar_url"`
}

type FriendInviteInspection struct {
	Status       string             `json:"status"`
	Owner        *FriendInviteOwner `json:"owner,omitempty"`
	FriendshipID *string            `json:"friendship_id,omitempty"`
	ExpiresAt    *time.Time         `json:"expires_at,omitempty"`
}

type RedeemFriendInviteResult struct {
	Friendship     Friendship `json:"friendship"`
	CreatedNow     bool       `json:"-"`
	NotificationID string     `json:"-"`
}
