package db

import "testing"

func TestParsePoolConfig(t *testing.T) {
	const baseDSN = "postgres://user:pass@localhost:5432/moodila?sslmode=disable"

	t.Run("defaults to 15 max and 2 min conns", func(t *testing.T) {
		t.Setenv("DATABASE_MAX_CONNS", "")
		t.Setenv("DATABASE_MIN_CONNS", "")

		cfg, err := parsePoolConfig(baseDSN)
		if err != nil {
			t.Fatalf("parsePoolConfig: %v", err)
		}
		if cfg.MaxConns != 15 {
			t.Fatalf("expected default MaxConns=15, got %d", cfg.MaxConns)
		}
		if cfg.MinConns != 2 {
			t.Fatalf("expected default MinConns=2, got %d", cfg.MinConns)
		}
	})

	t.Run("respects pool_max_conns=4 in DSN", func(t *testing.T) {
		t.Setenv("DATABASE_MAX_CONNS", "")
		t.Setenv("DATABASE_MIN_CONNS", "")

		cfg, err := parsePoolConfig(baseDSN + "&pool_max_conns=4")
		if err != nil {
			t.Fatalf("parsePoolConfig: %v", err)
		}
		if cfg.MaxConns != 4 {
			t.Fatalf("expected MaxConns=4 from DSN, got %d", cfg.MaxConns)
		}
		if cfg.MinConns != 2 {
			t.Fatalf("expected MinConns=2, got %d", cfg.MinConns)
		}
	})

	t.Run("clamps minConns to maxConns when pool_max_conns=1", func(t *testing.T) {
		t.Setenv("DATABASE_MAX_CONNS", "")
		t.Setenv("DATABASE_MIN_CONNS", "")

		cfg, err := parsePoolConfig(baseDSN + "&pool_max_conns=1")
		if err != nil {
			t.Fatalf("parsePoolConfig: %v", err)
		}
		if cfg.MaxConns != 1 {
			t.Fatalf("expected MaxConns=1, got %d", cfg.MaxConns)
		}
		if cfg.MinConns != 1 {
			t.Fatalf("expected MinConns clamped to 1, got %d", cfg.MinConns)
		}
	})

	t.Run("DATABASE_MAX_CONNS and DATABASE_MIN_CONNS override DSN and defaults", func(t *testing.T) {
		t.Setenv("DATABASE_MAX_CONNS", "24")
		t.Setenv("DATABASE_MIN_CONNS", "6")

		cfg, err := parsePoolConfig(baseDSN + "&pool_max_conns=4")
		if err != nil {
			t.Fatalf("parsePoolConfig: %v", err)
		}
		if cfg.MaxConns != 24 {
			t.Fatalf("expected MaxConns=24 from env, got %d", cfg.MaxConns)
		}
		if cfg.MinConns != 6 {
			t.Fatalf("expected MinConns=6 from env, got %d", cfg.MinConns)
		}
	})
}
