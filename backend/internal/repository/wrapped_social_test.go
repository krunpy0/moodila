package repository

import (
	"testing"

	"moodshare/internal/models"
)

func TestPickTopCombinedFriend(t *testing.T) {
	if got := pickTopCombinedFriend(nil); got != nil {
		t.Fatalf("expected nil for empty map, got %+v", got)
	}
	if got := pickTopCombinedFriend(map[string]*models.WrappedFriend{
		"a": {ID: "a"},
	}); got != nil {
		t.Fatalf("expected nil for zero interactions, got %+v", got)
	}

	// Higher total wins.
	got := pickTopCombinedFriend(map[string]*models.WrappedFriend{
		"a": {ID: "a", Reactions: 2, Comments: 1},
		"b": {ID: "b", Reactions: 3, Comments: 2},
	})
	if got == nil || got.ID != "b" {
		t.Fatalf("expected b, got %+v", got)
	}

	// Tied total prefers higher comment count.
	got = pickTopCombinedFriend(map[string]*models.WrappedFriend{
		"a": {ID: "a", Reactions: 3, Comments: 1},
		"b": {ID: "b", Reactions: 2, Comments: 2},
	})
	if got == nil || got.ID != "b" {
		t.Fatalf("expected b on comment tie-break, got %+v", got)
	}

	// Fully tied prefers lexicographically smaller ID for determinism.
	got = pickTopCombinedFriend(map[string]*models.WrappedFriend{
		"b": {ID: "b", Reactions: 2, Comments: 2},
		"a": {ID: "a", Reactions: 2, Comments: 2},
	})
	if got == nil || got.ID != "a" {
		t.Fatalf("expected a on id tie-break, got %+v", got)
	}
}
