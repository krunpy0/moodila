package wrapped

import (
	"encoding/json"
	"strings"
	"testing"

	"moodshare/internal/models"
)

func TestWrappedModes(t *testing.T) {
	for count, want := range map[int]string{0: "insufficient_data", 4: "insufficient_data", 5: "mini", 14: "mini", 15: "full"} {
		got := Build(Data{Year: 2024, Numbers: models.WrappedNumbers{EntryCount: count, AvgMood: 4}})
		if got.Mode != want || got.Numbers.DaysInYear != 366 || got.EntriesUntilUnlock != max(0, 5-count) {
			t.Errorf("count %d: %+v", count, got)
		}
		if (got.IntroDay != nil) != (count >= 5) || (got.Streak != nil) != (count >= 15) {
			t.Errorf("count %d: wrong cards for %s", count, got.Mode)
		}
	}
}

func TestWrappedSensitiveTagsAndQuiz(t *testing.T) {
	data := Data{
		Year: 2024, Numbers: models.WrappedNumbers{EntryCount: 15, AvgMood: 4},
		DifficultDays: 8,
		Intro:         models.WrappedIntro{Tags: []string{" Calm ", " SUICIDAL ", " Tired "}},
		Months:        []models.WrappedMonth{{Month: 1, EntryCount: 15}},
		Previous:      &models.WrappedYear{Year: 2023, EntryCount: 5, AvgMood: 3},
	}
	for tag, count := range map[string]int{"Calm": 5, "Music": 3, "Rest": 2, "Friends": 1, "Suicidal": 14, "СУИЦИДАЛЬНО": 15, "Тревога": 9} {
		moodSum := count * 4
		if tag == "Тревога" {
			moodSum = count * 5 // even with high avg_mood, difficult tag must not become Booster
		}
		data.Tags = append(data.Tags, TagAggregate{Year: 2024, Month: 1, Tag: tag, EntryCount: count, MoodSum: moodSum})
	}
	data.Tags = append(data.Tags, TagAggregate{Year: 2023, Tag: "Suicidal", EntryCount: 5, MoodSum: 15})
	got := Build(data)
	if !got.GentleTone || !got.Quiz.Available || len(got.Quiz.Options) != 4 || got.Quiz.CorrectAnswer != "Calm" {
		t.Fatalf("gentle tone or quiz: %+v", got)
	}
	if len(got.IntroDay.Tags) != 2 || got.IntroDay.Tags[0] != " Calm " || got.IntroDay.Tags[1] != " Tired " {
		t.Fatalf("intro tags should keep non-blocked difficult tags: %+v", got.IntroDay.Tags)
	}
	if got.Tags.Top[0].Tag != "Тревога" || got.Tags.Booster == nil || got.Tags.Booster.Tag == "Тревога" {
		t.Fatalf("top should keep difficult tags, booster should exclude them: %+v", got.Tags)
	}
	if got.Book.Params["tag"] != "Calm" {
		t.Fatalf("book should exclude difficult tags: %+v", got.Book)
	}
	if got.Receipt[0].TopTag != "Тревога" || got.TimeMachine.Current.TopTag != "Тревога" || got.TimeMachine.Previous.TopTag != "" || got.Social.Available {
		t.Fatalf("wrong monthly, historical or social data: %+v", got)
	}
	payload, err := json.Marshal(got)
	if err != nil {
		t.Fatal(err)
	}
	for _, tag := range []string{"suicidal", "суицидально"} {
		if strings.Contains(strings.ToLower(string(payload)), tag) {
			t.Fatalf("blocked tag %q reached API", tag)
		}
	}
	// Equal top counts make a tag question ambiguous.
	tied := []models.WrappedTag{{Tag: "A", EntryCount: 4}, {Tag: "B", EntryCount: 4}, {Tag: "C", EntryCount: 2}, {Tag: "D", EntryCount: 1}}
	if got := quiz(2024, tied, nil); got.Available {
		t.Fatalf("ambiguous quiz: %+v", got)
	}
}

func TestWrappedArchetype(t *testing.T) {
	data := Data{Year: 2024, Numbers: models.WrappedNumbers{EntryCount: 15, AvgMood: 4}, NightEntries: 8, MoodDeviation: 1.1}
	if got := Build(data).Archetype.TemplateKey; got != "wrapped.archetype.roller_coaster" {
		t.Fatal(got)
	}
	data.MoodDeviation = 0.3
	if got := Build(data).Archetype.TemplateKey; got != "wrapped.archetype.night_chronicler" {
		t.Fatal(got)
	}
	data.NightEntries = 7
	if got := Build(data).Archetype.TemplateKey; got != "wrapped.archetype.quiet_harbor" {
		t.Fatal(got)
	}
}

func TestWrappedPhotoMemories(t *testing.T) {
	strPtr := func(s string) *string { return &s }
	base := Data{
		Year:    2024,
		Numbers: models.WrappedNumbers{EntryCount: 15, AvgMood: 4},
		Intro:   models.WrappedIntro{Date: "2024-01-01"},
	}

	// Single photo matching intro_day is omitted to avoid duplicating the Intro slide.
	onlyIntro := base
	onlyIntro.PhotoMemories = []models.WrappedPhotoMemory{
		{Date: "2024-01-01", Mood: 5, PhotoURL: strPtr("u/p1.jpg"), Tags: []string{"Calm"}},
	}
	if got := Build(onlyIntro).PhotoMemories; got.Available || len(got.Items) != 0 {
		t.Fatalf("expected intro-only photo to be omitted: %+v", got)
	}

	// Single photo on a different day is kept.
	singleOther := base
	singleOther.PhotoMemories = []models.WrappedPhotoMemory{
		{Date: "2024-06-15", Mood: 4, PhotoURL: strPtr("u/p2.jpg"), Tags: []string{" Sun ", "sun"}},
	}
	got := Build(singleOther).PhotoMemories
	if !got.Available || len(got.Items) != 1 || len(got.Items[0].Tags) != 1 || got.Items[0].Tags[0] != "Sun" {
		t.Fatalf("single non-intro photo: %+v", got)
	}

	// Difficult/blocked tags, low mood, and blank URLs are filtered; remaining items are sorted chronologically.
	mixed := base
	mixed.PhotoMemories = []models.WrappedPhotoMemory{
		{Date: "2024-10-05", Mood: 5, PhotoURL: strPtr("u/autumn.jpg"), Tags: []string{"Walk"}},
		{Date: "2024-03-10", Mood: 5, PhotoURL: strPtr("u/difficult.jpg"), Tags: []string{"Anxious"}},
		{Date: "2024-04-12", Mood: 3, PhotoURL: strPtr("u/low.jpg"), Tags: []string{"Calm"}},
		{Date: "2024-05-01", Mood: 5, PhotoURL: strPtr("   "), Tags: []string{"Calm"}},
		{Date: "2024-01-01", Mood: 4, PhotoURL: strPtr("u/winter.jpg"), Tags: []string{"Calm"}},
		{Date: "2024-07-20", Mood: 5, PhotoURL: strPtr("u/summer.jpg"), Tags: []string{"Music"}},
	}
	got = Build(mixed).PhotoMemories
	if !got.Available || len(got.Items) != 3 ||
		got.Items[0].Date != "2024-01-01" || got.Items[1].Date != "2024-07-20" || got.Items[2].Date != "2024-10-05" {
		t.Fatalf("filtered and sorted photo memories: %+v", got)
	}

	// Mini mode omits photo memories.
	mini := mixed
	mini.Numbers.EntryCount = 10
	if got := Build(mini).PhotoMemories; got.Available {
		t.Fatalf("mini mode should not include photo memories: %+v", got)
	}
}
