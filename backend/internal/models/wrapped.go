package models

type WrappedResponse struct {
	Year               int                `json:"year"`
	Mode               string             `json:"mode"`
	AvailableYears     []int              `json:"available_years"`
	GentleTone         bool               `json:"gentle_tone"`
	EntriesUntilUnlock int                `json:"entries_until_unlock"`
	IntroDay           *WrappedIntro      `json:"intro_day,omitempty"`
	Numbers            WrappedNumbers     `json:"numbers"`
	Streak             *WrappedStreak     `json:"streak,omitempty"`
	Quiz               WrappedQuiz        `json:"quiz"`
	Evolution          WrappedEvolution     `json:"evolution"`
	PhotoMemories      WrappedPhotoMemories `json:"photo_memories"`
	Tags               *WrappedTags         `json:"tags,omitempty"`
	Archetype          *WrappedArchetype  `json:"archetype,omitempty"`
	OpennessStatus     *WrappedTemplate   `json:"openness_status,omitempty"`
	Social             WrappedSocial      `json:"social"`
	Book               *WrappedBook       `json:"book,omitempty"`
	Receipt            []WrappedMonth     `json:"receipt,omitempty"`
	TimeMachine        WrappedTimeMachine `json:"time_machine"`
}

type WrappedIntro struct {
	Date     string   `json:"date"`
	Mood     int      `json:"mood"`
	Tags     []string `json:"tags"`
	Excerpt  string   `json:"excerpt,omitempty"`
	PhotoURL *string  `json:"photo_url,omitempty"`
}

type WrappedNumbers struct {
	EntryCount   int                `json:"entry_count"`
	DaysInYear   int                `json:"days_in_year"`
	YearPercent  float64            `json:"year_percent"`
	AvgMood      float64            `json:"avg_mood,omitempty"`
	DominantMood int                `json:"dominant_mood,omitempty"`
	Distribution []MoodDistribution `json:"mood_distribution,omitempty"`
	WordCount    int                `json:"word_count,omitempty"`
	PhotoCount   int                `json:"photo_count,omitempty"`
	AudioCount   int                `json:"audio_count,omitempty"`
	AudioSeconds int                `json:"audio_seconds,omitempty"`
}

type WrappedStreak struct {
	Days        int          `json:"days"`
	StartDate   string       `json:"start_date"`
	EndDate     string       `json:"end_date"`
	ActiveMonth WrappedMonth `json:"active_month"`
}

type WrappedQuiz struct {
	Available     bool     `json:"available"`
	TemplateKey   string   `json:"template_key,omitempty"`
	Options       []string `json:"options,omitempty"`
	CorrectAnswer string   `json:"correct_answer,omitempty"`
}

type WrappedEvolution struct {
	Available bool            `json:"available"`
	Seasons   []WrappedSeason `json:"seasons,omitempty"`
}

type WrappedSeason struct {
	Season     string  `json:"season"`
	EntryCount int     `json:"entry_count"`
	AvgMood    float64 `json:"avg_mood"`
	TopTag     string  `json:"top_tag,omitempty"`
	WrappedTemplate
}

type WrappedPhotoMemories struct {
	Available bool                 `json:"available"`
	Items     []WrappedPhotoMemory `json:"items,omitempty"`
}

type WrappedPhotoMemory struct {
	Date     string   `json:"date"`
	Mood     int      `json:"mood"`
	PhotoURL *string  `json:"photo_url"`
	Tags     []string `json:"tags"`
}

type WrappedTags struct {
	Top     []WrappedTag `json:"top"`
	Booster *WrappedTag  `json:"booster,omitempty"`
	BestDay *WrappedDay  `json:"best_day,omitempty"`
}

type WrappedTag struct {
	Tag        string  `json:"tag"`
	EntryCount int     `json:"entry_count"`
	AvgMood    float64 `json:"avg_mood"`
}

type WrappedDay struct {
	Day        int     `json:"day"` // ISO weekday, Monday = 1.
	EntryCount int     `json:"entry_count"`
	AvgMood    float64 `json:"avg_mood"`
}

type WrappedTemplate struct {
	TemplateKey string         `json:"template_key"`
	Params      map[string]any `json:"params"`
}

type WrappedArchetype struct {
	WrappedTemplate
	Role WrappedTemplate `json:"role"`
}

type WrappedSocial struct {
	Available         bool             `json:"available"`
	TopSupporter      *WrappedFriend   `json:"top_supporter,omitempty"`
	TopCommenter      *WrappedFriend   `json:"top_commenter,omitempty"`
	SteadyAnchor      *WrappedFriend   `json:"steady_anchor,omitempty"`
	TopRecipient      *WrappedFriend   `json:"top_recipient,omitempty"`
	SignatureReaction *WrappedReaction `json:"signature_reaction,omitempty"`
	Received          *WrappedSupport  `json:"received,omitempty"`
	Given             *WrappedSupport  `json:"given,omitempty"`
	NewFriends        int              `json:"new_friends,omitempty"`
}

type WrappedFriend struct {
	ID          string  `json:"id"`
	Username    string  `json:"username"`
	DisplayName string  `json:"display_name"`
	AvatarURL   *string `json:"avatar_url,omitempty"`
	Reactions   int     `json:"reactions"`
	Comments    int     `json:"comments"`
}

type WrappedSupport struct {
	Reactions int               `json:"reactions"`
	Comments  int               `json:"comments"`
	Breakdown []WrappedReaction `json:"reaction_breakdown"`
}

type WrappedReaction struct {
	Reaction string `json:"reaction"`
	Count    int    `json:"count"`
}

type WrappedBook struct {
	WrappedTemplate
	Subtitle WrappedTemplate `json:"subtitle"`
	Pages    int             `json:"pages"`
	Words    int             `json:"words"`
}

type WrappedMonth struct {
	Month      int      `json:"month"`
	Days       int      `json:"days"`
	EntryCount int      `json:"entry_count"`
	AvgMood    *float64 `json:"avg_mood"`
	TopTag     string   `json:"top_tag,omitempty"`
}

type WrappedTimeMachine struct {
	Available       bool         `json:"available"`
	Current         *WrappedYear `json:"current,omitempty"`
	Previous        *WrappedYear `json:"previous,omitempty"`
	EntryCountDelta int          `json:"entry_count_delta"`
	AvgMoodDelta    float64      `json:"avg_mood_delta"`
}

type WrappedYear struct {
	Year       int     `json:"year"`
	EntryCount int     `json:"entry_count"`
	AvgMood    float64 `json:"avg_mood"`
	TopTag     string  `json:"top_tag,omitempty"`
}
