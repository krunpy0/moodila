CREATE TABLE IF NOT EXISTS friend_invites (
    id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id           UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash         VARCHAR(64) NOT NULL UNIQUE,
    token_ciphertext   TEXT NOT NULL,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
    expires_at         TIMESTAMPTZ NOT NULL,
    revoked_at         TIMESTAMPTZ NULL,
    used_at            TIMESTAMPTZ NULL,
    used_by_user_id    UUID NULL REFERENCES users(id) ON DELETE SET NULL,
    used_friendship_id UUID NULL REFERENCES friendships(id) ON DELETE SET NULL,
    redeem_key         VARCHAR(64) NULL
);

CREATE INDEX IF NOT EXISTS idx_friend_invites_owner_active
    ON friend_invites (owner_id, expires_at DESC, created_at DESC)
    WHERE revoked_at IS NULL AND used_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_friend_invites_used_by
    ON friend_invites (used_by_user_id)
    WHERE used_by_user_id IS NOT NULL;
