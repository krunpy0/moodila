// Package wrapped turns a user's annual aggregates into Wrapped cards.
package wrapped

import (
	"cmp"
	"math"
	"math/rand/v2"
	"slices"
	"strings"
	"time"

	"moodshare/internal/models"
)

const (
	MinYear     = 2026
	MiniMinimum = 5
	FullMinimum = 15
)

var blockedTags = []string{
	"suicidal", "суицидально", "суицидальные мысли",
}

var difficultTags = []string{
	"suicidal", "суицидально", "суицидальные мысли",
	"anxious", "тревога", "overwhelmed", "перегрузка", "lonely", "одиночество",
	"drained", "опустошение", "tired", "усталость", "angry", "злость",
	"frustrated", "раздражение", "emotional", "эмоционально", "dirty", "грязно",
}

func DifficultTags() []string { return slices.Clone(difficultTags) }

type Data struct {
	Year             int
	Years            []models.WrappedYear
	Previous         *models.WrappedYear
	Intro            models.WrappedIntro
	Numbers          models.WrappedNumbers
	MoodCounts       [5]int
	MoodDeviation    float64
	DifficultDays    int
	MorningEntries   int
	NightEntries     int
	HiddenEntries    int
	VisibleEntries   int
	CustomEntries    int
	FriendCount      int
	PreferenceCounts [5]int // listen, advice, reach_out, no_discussion, distract_me
	Streak           models.WrappedStreak
	Months           []models.WrappedMonth
	Weekdays         []models.WrappedDay
	Tags             []TagAggregate
	PhotoMemories    []models.WrappedPhotoMemory
	Social           models.WrappedSocial
}

type TagAggregate struct {
	Year, Month         int
	Tag                 string
	EntryCount, MoodSum int
}

func Build(data Data) models.WrappedResponse {
	numbers := data.Numbers
	numbers.DaysInYear = time.Date(data.Year, time.December, 31, 0, 0, 0, 0, time.UTC).YearDay()
	numbers.YearPercent = round(100 * float64(numbers.EntryCount) / float64(numbers.DaysInYear))
	response := models.WrappedResponse{
		Year: data.Year, Mode: "insufficient_data",
		EntriesUntilUnlock: max(0, MiniMinimum-numbers.EntryCount),
		AvailableYears:     make([]int, 0, len(data.Years)),
		Numbers: models.WrappedNumbers{
			EntryCount: numbers.EntryCount, DaysInYear: numbers.DaysInYear, YearPercent: numbers.YearPercent,
		},
	}
	for _, year := range data.Years {
		response.AvailableYears = append(response.AvailableYears, year.Year)
	}
	if numbers.EntryCount < MiniMinimum {
		return response
	}

	n := numbers.EntryCount
	response.Mode = "mini"
	response.GentleTone = numbers.AvgMood < 2.5 || data.DifficultDays*2 > n
	numbers.AvgMood = round(numbers.AvgMood)
	bestCount := 0
	for i, count := range data.MoodCounts {
		numbers.Distribution = append(numbers.Distribution, models.MoodDistribution{
			Mood: i + 1, Count: count, Percentage: round(100 * float64(count) / float64(n)),
		})
		if count > bestCount {
			numbers.DominantMood, bestCount = i+1, count
		}
	}
	response.Numbers = numbers
	data.Intro.Tags = slices.DeleteFunc(slices.Clone(data.Intro.Tags), blockedTag)
	if data.Intro.Tags == nil {
		data.Intro.Tags = []string{}
	}
	response.IntroDay = &data.Intro

	var monthTags [12][]TagAggregate
	var currentTags, previousTags []TagAggregate
	for _, tag := range data.Tags {
		if blockedTag(tag.Tag) {
			continue
		}
		if tag.Year == data.Year {
			currentTags = append(currentTags, tag)
			monthTags[tag.Month-1] = append(monthTags[tag.Month-1], tag)
		} else {
			previousTags = append(previousTags, tag)
		}
	}
	ranked := rankTags(currentTags)
	nonDifficult := slices.DeleteFunc(slices.Clone(ranked), func(tag models.WrappedTag) bool {
		return difficultTag(tag.Tag)
	})
	response.Tags = buildTags(ranked, nonDifficult, data.Weekdays)
	response.Archetype = archetype(data)
	response.Book = book(numbers, data.Year, nonDifficult)
	if n < FullMinimum {
		return response
	}

	response.Mode = "full"
	months := slices.Clone(data.Months)
	active := 0
	for i := range months {
		months[i].TopTag = topTag(rankTags(monthTags[i]))
		if months[i].EntryCount > months[active].EntryCount {
			active = i
		}
	}
	if len(months) > 0 {
		data.Streak.ActiveMonth = months[active]
	}
	response.Streak = &data.Streak
	response.Receipt = months
	response.Quiz = quiz(data.Year, nonDifficult, data.Months)
	response.Evolution = evolution(months, currentTags)
	response.PhotoMemories = photoMemories(data.PhotoMemories, data.Intro.Date)
	response.OpennessStatus = openness(data)
	response.Social = data.Social
	if data.Previous != nil {
		previous := *data.Previous
		avgDelta := round(data.Numbers.AvgMood - previous.AvgMood)
		previous.TopTag = topTag(rankTags(previousTags))
		previous.AvgMood = round(previous.AvgMood)
		response.TimeMachine = models.WrappedTimeMachine{
			Available: true, Previous: &previous,
			Current:         &models.WrappedYear{Year: data.Year, EntryCount: n, AvgMood: numbers.AvgMood, TopTag: topTag(ranked)},
			EntryCountDelta: n - previous.EntryCount, AvgMoodDelta: avgDelta,
		}
	}
	return response
}

func round(n float64) float64 {
	return math.Round(n*10) / 10
}

func blockedTag(tag string) bool {
	return slices.Contains(blockedTags, strings.ToLower(strings.TrimSpace(tag)))
}

func difficultTag(tag string) bool {
	return slices.Contains(difficultTags, strings.ToLower(strings.TrimSpace(tag)))
}

func rankTags(rows []TagAggregate) []models.WrappedTag {
	byTag := make(map[string]TagAggregate)
	for _, row := range rows {
		key := strings.ToLower(row.Tag)
		tag := byTag[key]
		if tag.Tag == "" || row.Tag < tag.Tag {
			tag.Tag = row.Tag
		}
		tag.EntryCount += row.EntryCount
		tag.MoodSum += row.MoodSum
		byTag[key] = tag
	}
	tags := make([]models.WrappedTag, 0, len(byTag))
	for _, tag := range byTag {
		tags = append(tags, models.WrappedTag{
			Tag: tag.Tag, EntryCount: tag.EntryCount, AvgMood: float64(tag.MoodSum) / float64(tag.EntryCount),
		})
	}
	slices.SortFunc(tags, func(a, b models.WrappedTag) int {
		return cmp.Or(cmp.Compare(b.EntryCount, a.EntryCount), cmp.Compare(strings.ToLower(a.Tag), strings.ToLower(b.Tag)))
	})
	return tags
}

func topTag(tags []models.WrappedTag) string {
	if len(tags) == 0 {
		return ""
	}
	return tags[0].Tag
}

func buildTags(ranked, nonDifficult []models.WrappedTag, weekdays []models.WrappedDay) *models.WrappedTags {
	tags := &models.WrappedTags{Top: slices.Clone(ranked[:min(5, len(ranked))])}
	for _, tag := range nonDifficult {
		if tag.EntryCount >= 3 && (tags.Booster == nil || tag.AvgMood > tags.Booster.AvgMood) {
			tags.Booster = &tag
		}
	}
	for _, day := range weekdays {
		if tags.BestDay == nil || day.AvgMood > tags.BestDay.AvgMood ||
			(day.AvgMood == tags.BestDay.AvgMood && day.EntryCount > tags.BestDay.EntryCount) {
			tags.BestDay = &day
		}
	}
	for i := range tags.Top {
		tags.Top[i].AvgMood = round(tags.Top[i].AvgMood)
	}
	if tags.Booster != nil {
		tags.Booster.AvgMood = round(tags.Booster.AvgMood)
	}
	if tags.BestDay != nil {
		tags.BestDay.AvgMood = round(tags.BestDay.AvgMood)
	}
	return tags
}

func template(key string, params map[string]any) models.WrappedTemplate {
	if params == nil {
		params = map[string]any{}
	}
	return models.WrappedTemplate{TemplateKey: "wrapped." + key, Params: params}
}

func archetype(data Data) *models.WrappedArchetype {
	n := data.Numbers.EntryCount
	key := "steady_explorer"
	switch {
	case data.MoodDeviation >= 1.1:
		key = "roller_coaster"
	case data.NightEntries*2 > n:
		key = "night_chronicler"
	case data.MorningEntries*2 > n:
		key = "morning_writer"
	case data.Numbers.AudioCount*4 >= n && data.Numbers.AudioCount >= data.Numbers.PhotoCount:
		key = "voice_of_the_moment"
	case data.Numbers.PhotoCount*4 >= n:
		key = "visual_archivist"
	case data.Numbers.WordCount >= n*75:
		key = "deep_writer"
	case data.Numbers.AvgMood >= 3.5 && data.MoodDeviation <= 0.7:
		key = "quiet_harbor"
	}
	role := "meaning_seeker"
	if data.Streak.Days >= 7 || (data.Numbers.PhotoCount+data.Numbers.AudioCount)*2 >= n {
		role = "archivist"
	}
	return &models.WrappedArchetype{
		WrappedTemplate: template("archetype."+key, map[string]any{"days": n}),
		Role:            template("archetype.role."+role, nil),
	}
}

func openness(data Data) *models.WrappedTemplate {
	n := data.Numbers.EntryCount
	favorite := ""
	best := 0
	for i, preference := range []string{"listen", "advice", "reach_out", "no_discussion", "distract_me"} {
		if data.PreferenceCounts[i] > best {
			favorite, best = preference, data.PreferenceCounts[i]
		}
	}
	key := "self_reliant"
	switch {
	case data.HiddenEntries*2 >= n || (data.FriendCount > 0 && data.VisibleEntries*2 < n):
		key = "secret_diary"
	case favorite == "listen" && best*3 >= n:
		key = "just_listen"
	case favorite == "no_discussion" && best*3 >= n:
		key = "self_reliant"
	case data.CustomEntries*5 >= n:
		key = "circle_of_trust"
	case data.VisibleEntries*5 >= n*4 || (data.Social.Available && data.VisibleEntries*2 >= n):
		key = "open_book"
	}
	result := template("openness."+key, map[string]any{
		"visible_percent":    round(100 * float64(data.VisibleEntries) / float64(n)),
		"hidden_percent":     round(100 * float64(data.HiddenEntries) / float64(n)),
		"support_preference": favorite,
	})
	return &result
}

func book(numbers models.WrappedNumbers, year int, tags []models.WrappedTag) *models.WrappedBook {
	title := "mood"
	params := map[string]any{"year": year, "days": numbers.EntryCount, "mood": numbers.DominantMood}
	if len(tags) > 0 {
		title = "tag"
		params["tag"] = tags[0].Tag
	}
	format := "journal"
	switch {
	case numbers.AudioCount*4 >= numbers.EntryCount && numbers.AudioCount >= numbers.PhotoCount:
		format = "voice"
	case numbers.PhotoCount*4 >= numbers.EntryCount:
		format = "photo"
	case numbers.WordCount >= numbers.EntryCount*75:
		format = "prose"
	}
	return &models.WrappedBook{
		WrappedTemplate: template("book.title."+title, params),
		Subtitle: template("book.subtitle."+format, map[string]any{
			"words": numbers.WordCount, "mood": numbers.DominantMood, "audio_seconds": numbers.AudioSeconds,
		}),
		Pages: numbers.EntryCount, Words: numbers.WordCount,
	}
}

func quiz(year int, tags []models.WrappedTag, months []models.WrappedMonth) models.WrappedQuiz {
	key := "wrapped.quiz.top_tag"
	options := make([]string, 0, 4)
	if len(tags) >= 4 && tags[0].EntryCount > tags[1].EntryCount {
		for _, tag := range tags[:4] {
			options = append(options, tag.Tag)
		}
	} else {
		key = "wrapped.quiz.best_month"
		ranked := slices.DeleteFunc(slices.Clone(months), func(m models.WrappedMonth) bool { return m.AvgMood == nil })
		slices.SortStableFunc(ranked, func(a, b models.WrappedMonth) int { return cmp.Compare(*b.AvgMood, *a.AvgMood) })
		if len(ranked) < 4 || *ranked[0].AvgMood == *ranked[1].AvgMood {
			return models.WrappedQuiz{}
		}
		for _, month := range ranked[:4] {
			options = append(options, time.Month(month.Month).String())
		}
	}
	answer := options[0]
	random := rand.New(rand.NewPCG(uint64(year), 31))
	random.Shuffle(len(options), func(i, j int) { options[i], options[j] = options[j], options[i] })
	return models.WrappedQuiz{Available: true, TemplateKey: key, Options: options, CorrectAnswer: answer}
}

func seasonIndex(month int) int { return month % 12 / 3 }

func evolution(months []models.WrappedMonth, tags []TagAggregate) models.WrappedEvolution {
	var seasonTags [4][]TagAggregate
	for _, tag := range tags {
		i := seasonIndex(tag.Month)
		seasonTags[i] = append(seasonTags[i], tag)
	}
	var counts [4]int
	var sums [4]float64
	for _, month := range months {
		if month.AvgMood != nil {
			i := seasonIndex(month.Month)
			counts[i] += month.EntryCount
			sums[i] += *month.AvgMood * float64(month.EntryCount)
		}
	}
	var seasons []models.WrappedSeason
	for i, season := range []string{"winter", "spring", "summer", "autumn"} {
		if counts[i] == 0 {
			continue
		}
		avg := sums[i] / float64(counts[i])
		key := "quiet_focus"
		switch {
		case avg >= 4:
			key = "full_of_energy"
		case avg < 3:
			key = "reset"
		}
		tag := topTag(rankTags(seasonTags[i]))
		seasons = append(seasons, models.WrappedSeason{
			Season: season, EntryCount: counts[i], AvgMood: round(avg), TopTag: tag,
			WrappedTemplate: template("evolution."+season+"."+key, map[string]any{"tag": tag}),
		})
	}
	return models.WrappedEvolution{Available: len(seasons) > 0, Seasons: seasons}
}

func photoMemories(candidates []models.WrappedPhotoMemory, introDate string) models.WrappedPhotoMemories {
	items := make([]models.WrappedPhotoMemory, 0, min(4, len(candidates)))
	for _, item := range candidates {
		if item.PhotoURL == nil || strings.TrimSpace(*item.PhotoURL) == "" || item.Mood < 4 {
			continue
		}
		hasDifficult := false
		cleanTags := make([]string, 0, len(item.Tags))
		seenTags := make(map[string]struct{}, len(item.Tags))
		for _, raw := range item.Tags {
			trimmed := strings.TrimSpace(raw)
			if trimmed == "" {
				continue
			}
			if difficultTag(trimmed) {
				hasDifficult = true
				break
			}
			key := strings.ToLower(trimmed)
			if _, ok := seenTags[key]; ok {
				continue
			}
			seenTags[key] = struct{}{}
			cleanTags = append(cleanTags, trimmed)
		}
		if hasDifficult {
			continue
		}
		photo := *item.PhotoURL
		items = append(items, models.WrappedPhotoMemory{
			Date:     item.Date,
			Mood:     item.Mood,
			PhotoURL: &photo,
			Tags:     cleanTags,
		})
		if len(items) == 4 {
			break
		}
	}
	if len(items) == 0 || (len(items) == 1 && introDate != "" && items[0].Date == introDate) {
		return models.WrappedPhotoMemories{}
	}
	slices.SortFunc(items, func(a, b models.WrappedPhotoMemory) int {
		return cmp.Compare(a.Date, b.Date)
	})
	return models.WrappedPhotoMemories{Available: true, Items: items}
}
