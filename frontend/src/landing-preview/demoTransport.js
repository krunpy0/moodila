// This transport belongs exclusively to landing-preview.html. It never forwards requests.
export function createDemoFetch({ now = new Date(), language = "en" } = {}) {
  const dateKey = (date) => [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-");
  const today = dateKey(now);
  const entries = new Map();
  const user = { id: "demo-user", username: "alex", display_name: language === "ru" ? "Саша" : "Alex", is_verified: true };
  for (let offset = 0; offset < 20; offset++) {
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() - offset);
    const key = dateKey(date);
    entries.set(key, { id: `demo-${key}`, user_id: user.id, date: key, mood: [4, 3, 5, 4, 2, 4, 5][offset % 7], tags: ["Calm", "Grateful"], text: language === "ru" ? "Долго гуляли, болтали обо всём. Хочется запомнить этот день." : "A long walk and a conversation about everything. A day worth remembering.", is_hidden: false, photo_url: null, audio_url: null, friend_overrides: [] });
  }
  const friends = [
    { id: "demo-friend-1", username: "mira", display_name: language === "ru" ? "Мира" : "Mira", hide_by_default: false },
    { id: "demo-friend-2", username: "leo", display_name: language === "ru" ? "Лёва" : "Leo", hide_by_default: false },
  ];
  const supportPreferences = ["listen", "advice", "", "no_discussion", "reach_out", ""];
  const posts = language === "ru" ? [
    "Сегодня пошла на работу пешком и взяла кофе в кофейне у парка. Обычно утром пролетаю мимо, а тут даже успела допить по дороге.",
    "Наконец встретились с подругой после работы. Несколько недель переносили, а сегодня просидели до закрытия.",
    "Приготовила ужин и включила старый фильм. Первый вечер за неделю, когда никуда не надо бежать.",
    "В автобусе пропустил свою остановку. Шёл обратно и всё ещё прокручивал в голове разговор с работы.",
    "Сегодня нашёл в куртке билет с нашего концерта. Достал наушники и по дороге домой переслушал весь альбом. Если кто помнит тот вечер, напишите.",
    "Поменял струны на гитаре. Пока настраивал, вспомнил песню, которую играл в школе. Пальцы ещё помнят.",
  ] : [
    "Walked to work and got coffee from the little place by the park. I usually rush past it, but today I had time to finish my coffee on the way.",
    "Finally met up with a friend after work. We'd been rescheduling for weeks and ended up staying until they closed.",
    "Made dinner and put on an old movie. First evening all week I didn't have to rush anywhere.",
    "Missed my stop on the bus. Walked back, still replaying a conversation from work in my head.",
    "Found an old concert ticket in my jacket and played the whole album on the way home. If you remember that night, send me a message.",
    "Changed the strings on my guitar. While I was tuning it, I remembered a song I used to play in school. My fingers still know it.",
  ];
  const feed = friends.flatMap((friend, friendIndex) => Array.from({ length: 3 }, (_, index) => {
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() - index);
    const key = dateKey(date);
    const slot = friendIndex * 3 + index;
    const reactions = slot === 0
      ? [{ reaction: "❤️", count: 2 }, { reaction: "👏", count: 1 }]
      : slot === 1
        ? [{ reaction: "🔥", count: 1 }]
        : [];
    const myReactions = slot === 0 ? ["❤️"] : [];
    return {
      id: `demo-feed-${friendIndex}-${key}`, user_id: friend.id, date: key,
      created_at: new Date(date.getTime() - (friendIndex + 1) * 3600000).toISOString(),
      mood: [4, 5, 3][(index + friendIndex) % 3], tags: ["Calm", "Friends"],
      support_preference: supportPreferences[slot],
      text: posts[slot], is_hidden: false, photo_url: null, audio_url: null,
      author: friend,
      reactions,
      my_reactions: myReactions,
      like_count: reactions.reduce((sum, item) => sum + item.count, 0),
      comment_count: slot === 0 ? 1 : 0,
    };
  }));
  const commentsByEntry = new Map([
    [feed[0].id, [{
      id: "demo-comment-1",
      entry_id: feed[0].id,
      user_id: friends[1].id,
      author: friends[1],
      text: language === "ru" ? "Рад, что утро задалось. Заходи вечером на чай!" : "Glad the morning started calm. Drop by for tea later!",
      created_at: new Date(now.getTime() - 1800000).toISOString(),
    }]],
  ]);
  const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
  return async (input, options = {}) => {
    const url = new URL(typeof input === "string" ? input : input.url, "https://demo.invalid");
    const path = url.pathname;
    const method = (options.method || "GET").toUpperCase();
    const body = typeof options.body === "string" ? JSON.parse(options.body) : {};
    if (path === "/app/features" || path === "/features") return json({ active_seasonal_themes: ["sakura"], seasonal_themes: [] });
    if (path === "/auth/session") return json({ user_id: user.id, user });
    if (path === "/users/me") return json({ user, entry_count: entries.size, friends, recent_entries: [...entries.values()].slice(0, 5) });
    if (path === "/feed") return json({ items: feed, next_cursor: null });
    const likeMatch = path.match(/^\/feed\/([^/]+)\/like$/);
    if (likeMatch && method === "POST") {
      const entry = feed.find(item => item.id === decodeURIComponent(likeMatch[1]));
      if (!entry) return json({ error: "No entry" }, 404);
      const reaction = body.reaction || "❤️";
      const had = entry.my_reactions.includes(reaction);
      entry.my_reactions = had ? entry.my_reactions.filter(r => r !== reaction) : [...entry.my_reactions, reaction];
      const existing = entry.reactions.find(r => r.reaction === reaction);
      if (had && existing) {
        existing.count = Math.max(0, existing.count - 1);
        entry.reactions = entry.reactions.filter(r => r.count > 0);
      } else if (!had) {
        if (existing) existing.count += 1;
        else entry.reactions = [...entry.reactions, { reaction, count: 1 }];
      }
      entry.like_count = entry.reactions.reduce((sum, item) => sum + item.count, 0);
      return json({ reactions: entry.reactions, my_reactions: entry.my_reactions, like_count: entry.like_count });
    }
    const commentsMatch = path.match(/^\/feed\/([^/]+)\/comments$/);
    if (commentsMatch) {
      const entryId = decodeURIComponent(commentsMatch[1]);
      const entry = feed.find(item => item.id === entryId);
      if (!entry) return json({ error: "No entry" }, 404);
      if (method === "GET") return json(commentsByEntry.get(entryId) || []);
      if (method === "POST") {
        if (entry.support_preference === "no_discussion") return json({ error: "Comments are closed", code: "comments_closed" }, 403);
        const created = { id: `demo-comment-${Date.now()}`, entry_id: entryId, user_id: user.id, author: user, text: String(body.text || "").trim(), created_at: new Date().toISOString() };
        const list = [...(commentsByEntry.get(entryId) || []), created];
        commentsByEntry.set(entryId, list);
        entry.comment_count = list.length;
        return json(created, 201);
      }
    }
    if (path === "/friends" || path === "/friends/visibility-defaults") return json(friends);
    if (path === "/notifications/unread-count") return json({ unread_count: 0 });
    if (path === "/announcements/active-prompt") return json(null);
    if (["/announcements/inbox", "/announcements/unread", "/notifications", "/friends/pending", "/friends/invites"].includes(path)) return json([]);
    if (path === "/notifications/settings") return json({ locale: language });
    if (path === "/entries/summary") {
      const list = [...entries.values()].filter(entry => entry.date.startsWith(url.searchParams.get("month") || today.slice(0, 7)));
      return json({ entry_count: list.length, dominant_mood: 4, top_tag: "Calm" });
    }
    if (path === "/entries/tags") return json([...new Set([...entries.values()].flatMap(entry => entry.tags))]);
    if (path === "/entries/search") {
      const p = url.searchParams;
      const normalize = text => text.toLowerCase().replaceAll("ё", "е");
      const list = [...entries.values()].filter(entry =>
        normalize(entry.text).includes(normalize(p.get("q") || "")) &&
        (!p.get("from") || entry.date >= p.get("from")) &&
        (!p.get("to") || entry.date <= p.get("to")) &&
        (!p.get("cursor") || entry.date < p.get("cursor")) &&
        (!p.has("mood") || p.getAll("mood").includes(String(entry.mood))) &&
        p.getAll("tag").every(tag => entry.tags.includes(tag)) &&
        (p.get("photo") !== "true" || entry.photo_url) &&
        (p.get("audio") !== "true" || entry.audio_url)
      ).sort((a, b) => b.date.localeCompare(a.date));
      return json({ entries: list.slice(0, 20), next_cursor: list.length > 20 ? list[19].date : "" });
    }
    if (path === "/entries/me") {
      const date = url.searchParams.get("date");
      if (date) return entries.has(date) ? json(entries.get(date)) : json({ error: "No entry" }, 404);
      return json([...entries.values()].filter(entry => entry.date.startsWith(url.searchParams.get("month") || today.slice(0, 7))));
    }
    if (path.startsWith("/entries/friend/")) return json([...entries.values()]);
    if (path === "/entries" && method === "POST") {
      const { save_source: _saveSource, ...entryFields } = body;
      const entry = { ...entries.get(body.date), ...entryFields, id: `demo-${body.date}`, user_id: user.id };
      entries.set(body.date, entry);
      return json(entry);
    }
    if (/^\/entries\/[^/]+\/visibility$/.test(path) && method === "PATCH") {
      const id = decodeURIComponent(path.split("/")[2]);
      const entry = [...entries.values()].find(item => item.id === id);
      if (!entry) return json({ error: "No entry" }, 404);
      entry.is_hidden = Boolean(body.is_hidden);
      return json(entry);
    }
    if (path.startsWith("/entries/") && method === "DELETE") {
      const id = decodeURIComponent(path.split("/")[2]);
      for (const [key, entry] of entries) if (entry.id === id || entry.date === id) entries.delete(key);
      return new Response(null, { status: 204 });
    }
    return json({ error: language === "ru" ? "Это демонстрация. Эта функция доступна в вашем дневнике." : "This is a demo. This feature is available in your own journal." }, 403);
  };
}
