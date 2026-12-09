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
