-- ============================================================================
-- Moodila Scaled Database Seed Script for Real Capacity Load Testing
-- Target: 20,000 users (loadtest_0 .. loadtest_19999)
--         Ring + skewed random extra friendships (up to 200 per user)
--         Exactly 1,363,740 entries across the last 365 days
--         Reactions, comments, notifications, announcements, privacy overrides
--         Realistic Cyrillic/English diary texts for search scan fidelity
--         All indexes and constraints preserved
--         Finishes with VACUUM ANALYZE for query planner calibration
-- Password for all bot accounts: Password123!
-- ============================================================================

\timing on
\set ON_ERROR_STOP on

-- Wrap data generation in transaction
BEGIN;

-- Never seed a development/production database or touch real users.
DO $$ BEGIN
    IF current_database() <> 'moodila_loadtest' THEN
        RAISE EXCEPTION 'seed.sql requires the isolated moodila_loadtest database';
    END IF;
    IF EXISTS (SELECT 1 FROM users WHERE email IS NULL OR email !~ '^loadtest_[0-9]+@moodila[.]test$') THEN
        RAISE EXCEPTION 'Database contains non-loadtest users';
    END IF;
END $$;
CREATE EXTENSION IF NOT EXISTS pg_stat_statements;
DELETE FROM users;
DELETE FROM announcements WHERE title LIKE '[loadtest]%';
DELETE FROM entry_save_counts;
INSERT INTO entry_save_counts (source, count) VALUES ('quick_mood_log', 0), ('full_form', 0);
SELECT setseed(0.42);

-- 1. Create 20,000 Users (loadtest_0 .. loadtest_19999)
-- Precomputed bcrypt hash for 'Password123!' (cost 10):
-- $2a$10$p4AFnmzWFzxZqZW6I0IguOsJdQnw2/lbN/N9SAh7Z6jrojspMedZa
INSERT INTO users (id, email, username, display_name, password_hash, token_version, created_at)
SELECT 
    gen_random_uuid(),
    'loadtest_' || i || '@moodila.test',
    'loadtest_' || i,
    'Load Bot ' || i,
    '$2a$10$p4AFnmzWFzxZqZW6I0IguOsJdQnw2/lbN/N9SAh7Z6jrojspMedZa',
    1,
    now() - INTERVAL '365 days' + ((i % 1000) || ' minutes')::INTERVAL
FROM generate_series(0, 19999) AS i
ON CONFLICT (email) DO UPDATE 
SET password_hash = EXCLUDED.password_hash;

-- Temporary indexed lookup mapping bot_idx (0..19999) to user UUID
CREATE TEMP TABLE tmp_load_users ON COMMIT DROP AS
SELECT 
    id, 
    email, 
    (substring(username from 10))::int AS bot_idx
FROM users
WHERE email ~ '^loadtest_[0-9]+@moodila[.]test$';

CREATE INDEX ON tmp_load_users (bot_idx);
CREATE INDEX ON tmp_load_users (id);

-- 2. Friendships with Power-Law Degree Distribution (30 to 200 friends per user)
-- A. Base ring lattice: connect i to (i + s) % 20000 for s in 1..15
--    This gives exactly 15 outgoing + 15 incoming = 30 friends to EVERY user!
-- B. Extra edges with power-law preferential attachment:
--    Extra counts sampled via random()^3.5 capped to guarantee degree <= 200.
CREATE TEMP TABLE tmp_edges (
    u1_idx int,
    u2_idx int,
    PRIMARY KEY (u1_idx, u2_idx)
) ON COMMIT DROP;

-- Base 30 mutual friends for users 0..19998 (user 19999 has 0 friends for edge case testing)
INSERT INTO tmp_edges (u1_idx, u2_idx)
SELECT 
    LEAST(i, (i + s) % 19999),
    GREATEST(i, (i + s) % 19999)
FROM generate_series(0, 19998) AS i
CROSS JOIN generate_series(1, 15) AS s
ON CONFLICT DO NOTHING;

-- Extra power-law edges
CREATE TEMP TABLE tmp_extra_candidates ON COMMIT DROP AS
SELECT 
    LEAST(u.i, target) AS u1,
    GREATEST(u.i, target) AS u2
FROM (
    SELECT 
        i,
        -- Skewed extra count: ~70% get 0-10, ~20% get 10-40, ~10% get 40-80
        floor(power(random(), 3.5) * 85)::int AS extra_count
    FROM generate_series(0, 19998) AS i
) u
CROSS JOIN LATERAL (
    SELECT (u.i + 16 + floor(random() * 19900)::int) % 19999 AS target
    FROM generate_series(1, u.extra_count)
) targets
WHERE u.i <> target;

-- Filter candidate edges to strictly cap maximum extra edges per node <= 85 (guaranteeing max degree <= 200)
INSERT INTO tmp_edges (u1_idx, u2_idx)
SELECT c.u1, c.u2
FROM (
    SELECT u1, u2,
           row_number() OVER (PARTITION BY u1 ORDER BY random()) as rn1,
           row_number() OVER (PARTITION BY u2 ORDER BY random()) as rn2
    FROM (SELECT DISTINCT u1, u2 FROM tmp_extra_candidates) dist_c
) c
WHERE c.rn1 <= 85 AND c.rn2 <= 85
ON CONFLICT DO NOTHING;

-- Insert final friendships into real table
INSERT INTO friendships (id, requester_id, addressee_id, status, created_at, updated_at)
SELECT 
    gen_random_uuid(),
    u1.id,
    u2.id,
    'accepted',
    now() - INTERVAL '300 days',
    now() - INTERVAL '300 days'
FROM tmp_edges e
JOIN tmp_load_users u1 ON u1.bot_idx = e.u1_idx
JOIN tmp_load_users u2 ON u2.bot_idx = e.u2_idx
ON CONFLICT DO NOTHING;

-- 3. Entries (~1,360,000 entries across the last 365 days)
-- 20% active users (bot_idx % 5 = 0): 200-365 entries over the past year (guaranteed unique dates)
INSERT INTO entries (id, user_id, date, mood, tags, text, is_hidden, created_at)
SELECT
    gen_random_uuid(),
    u.id,
    (CURRENT_DATE - (d || ' days')::INTERVAL)::date,
    1 + (floor(random() * 5))::int,
    CASE (floor(random() * 5))::int
        WHEN 0 THEN ARRAY['work', 'productive']
        WHEN 1 THEN ARRAY['rest', 'family']
        WHEN 2 THEN ARRAY['sports', 'energy']
        WHEN 3 THEN ARRAY['creative', 'music']
        ELSE ARRAY['chill', 'reading']
    END,
    CASE ((u.bot_idx * 31 + d) % 20)
        WHEN 0 THEN 'Спокойный рабочий день: закрыл важные задачи, работа шла ровно и без суеты.'
        WHEN 1 THEN 'Тёплый вечер дома с семьёй, приготовили ужин и долго разговаривали.'
        WHEN 2 THEN 'Хорошая тренировка утром, много энергии и бодрости до самого вечера.'
        WHEN 3 THEN 'Немного устал от встреч, но работа над проектом наконец сдвинулась с места.'
        WHEN 4 THEN 'Прогулка в парке после дождя, слушал музыку и никуда не спешил.'
        WHEN 5 THEN 'Вспоминал недавнее путешествие в горы — хочется снова выбраться в дорогу.'
        WHEN 6 THEN 'Читал книгу перед сном, день прошёл тихо и предсказуемо.'
        WHEN 7 THEN 'Сложный созвон днём, работа потребовала полной концентрации и терпения.'
        WHEN 8 THEN 'Встретились с друзьями в кафе, отлично посмеялись и перезагрузились.'
        WHEN 9 THEN 'Тёплый солнечный день, удалось выспаться и навести порядок в мыслях.'
        WHEN 10 THEN 'Фокус на рутине: работа из дома, отчёты и планирование следующей недели.'
        WHEN 11 THEN 'Вечером рисовал и слушал новый альбом, приятное творческое настроение.'
        WHEN 12 THEN 'Лёгкая пробежка и контрастный душ помогли снять напряжение.'
        WHEN 13 THEN 'Домашние дела, уборка и спокойный сериал под пледом.'
        WHEN 14 THEN 'Много мелких поручений, работа затянулась до позднего вечера.'
        WHEN 15 THEN 'Quiet morning coffee, steady progress on personal goals and reading.'
        WHEN 16 THEN 'Долго гулял по городу пешком, замёрз, но голова стала светлее.'
        WHEN 17 THEN 'Разбирал старые заметки и фотографии, тёплый прилив ностальгии.'
        WHEN 18 THEN 'Не самый простой день по эмоциям, решил пораньше лечь спать.'
        ELSE 'Productive afternoon session, feeling balanced and grateful for small wins.'
    END,
    (random() < 0.08), -- 8% globally hidden
    now() - (d || ' days')::INTERVAL
FROM tmp_load_users u
CROSS JOIN generate_series(0, 364) AS d
WHERE (u.bot_idx % 5 = 0)
  AND (d <= (200 + ((u.bot_idx * 17) % 165)))
ON CONFLICT (user_id, date) DO NOTHING;

-- 80% regular users (bot_idx % 5 <> 0): 15 entries across the year
INSERT INTO entries (id, user_id, date, mood, tags, text, is_hidden, created_at)
SELECT
    gen_random_uuid(),
    u.id,
    (CURRENT_DATE - ((s * 24 + (u.bot_idx % 23)) || ' days')::INTERVAL)::date,
    1 + (floor(random() * 5))::int,
    CASE (floor(random() * 5))::int
        WHEN 0 THEN ARRAY['work', 'productive']
        WHEN 1 THEN ARRAY['rest', 'family']
        WHEN 2 THEN ARRAY['sports', 'energy']
        WHEN 3 THEN ARRAY['creative', 'music']
        ELSE ARRAY['chill', 'reading']
    END,
    CASE ((u.bot_idx * 31 + s) % 20)
        WHEN 0 THEN 'Обычный будний день: работа, список дел и вечерний отдых дома.'
        WHEN 1 THEN 'Тёплый семейный выходной, никуда не торопились весь день.'
        WHEN 2 THEN 'Сходил в зал после перерыва, приятная усталость в мышцах.'
        WHEN 3 THEN 'Плотный график, работа забрала почти всё внимание сегодня.'
        WHEN 4 THEN 'Тихий вечер с книгой и чаем, отключил уведомления на телефоне.'
        WHEN 5 THEN 'Планировали короткое путешествие на выходные и смотрели маршруты.'
        WHEN 6 THEN 'Немного сонный день из-за пасмурной погоды, хотелось тишины.'
        WHEN 7 THEN 'Удалось спокойно доделать хвосты, работа больше не давит.'
        WHEN 8 THEN 'Душевная встреча со старыми друзьями, зарядился хорошим настроением.'
        WHEN 9 THEN 'Тёплый ветер вечером, прошёлся пешком вместо автобуса.'
        WHEN 10 THEN 'Рабочие задачи закрылись быстрее обычного, освободил вечер.'
        WHEN 11 THEN 'Слушал подкаст на прогулке и записал пару хороших идей.'
        WHEN 12 THEN 'Утренняя зарядка и лёгкий завтрак задали правильный ритм.'
        WHEN 13 THEN 'Домашний уют, готовил пасту и смотрел старое кино.'
        WHEN 14 THEN 'Небольшой аврал днём, но работа в команде выручила.'
        WHEN 15 THEN 'Calm day offline, catching up on rest and journal notes.'
        WHEN 16 THEN 'Прогулка у воды помогла переключиться после долгой недели.'
        WHEN 17 THEN 'Пересматривал архивные фото, тёплый вечер воспоминаний.'
        WHEN 18 THEN 'Настроение скакало, решил не перегружать себя лишними планами.'
        ELSE 'Steady day with good focus and a relaxing walk before sleep.'
    END,
    (random() < 0.08), -- 8% globally hidden
    now() - ((s * 24 + (u.bot_idx % 23)) || ' days')::INTERVAL
FROM tmp_load_users u
CROSS JOIN generate_series(0, 14) AS s
WHERE (u.bot_idx % 5 <> 0)
ON CONFLICT (user_id, date) DO NOTHING;

-- 4. Account-level friend visibility default settings (user_friend_visibility)
-- ~10% of friend pairs have hide_by_default enabled
INSERT INTO user_friend_visibility (user_id, friend_id, hide_by_default, created_at, updated_at)
SELECT 
    f.requester_id,
    f.addressee_id,
    true,
    now() - INTERVAL '250 days',
    now() - INTERVAL '250 days'
FROM friendships f
WHERE f.status = 'accepted'
  AND random() < 0.10
LIMIT 50000
ON CONFLICT (user_id, friend_id) DO NOTHING;

-- 5. Entry-level friend overrides (entry_friend_visibility)
-- A. Entries hidden specifically from friends (override default visible -> is_hidden = true)
INSERT INTO entry_friend_visibility (entry_id, friend_id, is_hidden, created_at)
SELECT 
    e.id,
    CASE WHEN f.requester_id = e.user_id THEN f.addressee_id ELSE f.requester_id END,
    true,
    e.created_at
FROM entries e
JOIN friendships f ON (f.requester_id = e.user_id OR f.addressee_id = e.user_id) AND f.status = 'accepted'
WHERE e.is_hidden = false
  AND random() < 0.03
LIMIT 30000
ON CONFLICT (entry_id, friend_id) DO NOTHING;

-- B. Entries revealed specifically to friends whose default is hidden (override hide_by_default=true -> is_hidden = false)
INSERT INTO entry_friend_visibility (entry_id, friend_id, is_hidden, created_at)
SELECT 
    e.id,
    ufv.friend_id,
    false,
    e.created_at
FROM entries e
JOIN user_friend_visibility ufv ON ufv.user_id = e.user_id AND ufv.hide_by_default = true
WHERE e.is_hidden = false
  AND random() < 0.20
LIMIT 20000
ON CONFLICT (entry_id, friend_id) DO UPDATE SET is_hidden = EXCLUDED.is_hidden;

-- 6. Reactions / Likes (~60,000 reactions across visible entries)
INSERT INTO likes (entry_id, user_id, reaction, created_at)
SELECT 
    e.id,
    CASE WHEN f.requester_id = e.user_id THEN f.addressee_id ELSE f.requester_id END AS reactor_id,
    (ARRAY['❤️', '🔥', '👏', '😂', '🎉'])[1 + floor(random() * 5)::int],
    e.created_at + INTERVAL '2 hours'
FROM entries e
JOIN friendships f ON (f.requester_id = e.user_id OR f.addressee_id = e.user_id) AND f.status = 'accepted'
WHERE e.is_hidden = false
  AND random() < 0.15
LIMIT 60000
ON CONFLICT (entry_id, user_id, reaction) DO NOTHING;

-- 7. Comments (~25,000 comments across visible entries)
INSERT INTO comments (id, entry_id, user_id, text, created_at)
SELECT 
    gen_random_uuid(),
    e.id,
    CASE WHEN f.requester_id = e.user_id THEN f.addressee_id ELSE f.requester_id END AS commenter_id,
    (ARRAY[
        'Keep it up!', 
        'Proud of you!', 
        'Nice day!', 
        'Awesome progress 🔥', 
        'Looks fun!'
    ])[1 + floor(random() * 5)::int],
    e.created_at + INTERVAL '3 hours'
FROM entries e
JOIN friendships f ON (f.requester_id = e.user_id OR f.addressee_id = e.user_id) AND f.status = 'accepted'
WHERE e.is_hidden = false
  AND random() < 0.08
LIMIT 25000;

-- 8. Notifications (~330,000 rows: reactions, comments, and friend posts; ~20% unread)
INSERT INTO notifications (id, user_id, actor_id, type, entity_id, content, is_read, created_at)
SELECT
    gen_random_uuid(),
    e.user_id,
    l.user_id,
    'like',
    e.id,
    l.reaction,
    (random() < 0.80),
    l.created_at
FROM likes l
JOIN entries e ON e.id = l.entry_id
WHERE e.user_id <> l.user_id
ON CONFLICT (user_id, actor_id, entity_id) WHERE type = 'like' DO NOTHING;

INSERT INTO notifications (id, user_id, actor_id, type, entity_id, content, is_read, created_at)
SELECT
    gen_random_uuid(),
    e.user_id,
    c.user_id,
    'comment',
    e.id,
    c.text,
    (random() < 0.80),
    c.created_at
FROM comments c
JOIN entries e ON e.id = c.entry_id
WHERE e.user_id <> c.user_id;

INSERT INTO notifications (id, user_id, actor_id, type, entity_id, content, is_read, created_at)
SELECT
    gen_random_uuid(),
    CASE WHEN f.requester_id = e.user_id THEN f.addressee_id ELSE f.requester_id END,
    e.user_id,
    'new_post',
    e.id,
    left(e.text, 80),
    (random() < 0.82),
    e.created_at + INTERVAL '5 minutes'
FROM entries e
JOIN friendships f ON (f.requester_id = e.user_id OR f.addressee_id = e.user_id) AND f.status = 'accepted'
WHERE e.is_hidden = false
  AND e.date >= CURRENT_DATE - INTERVAL '30 days'
  AND random() < 0.08
LIMIT 250000;

-- 9. Announcements & per-user read/dismiss state for realistic inbox/prompt queries
WITH inserted_ann AS (
    INSERT INTO announcements (id, title, body, severity, status, kind, display_type, is_pinned, created_at, published_at, updated_at)
    VALUES
        (gen_random_uuid(), '[loadtest] Обновление дневника', 'Добавлены новые фильтры поиска и улучшена лента друзей.', 'info', 'published', 'standard', 'banner', false, now() - INTERVAL '10 days', now() - INTERVAL '10 days', now() - INTERVAL '10 days'),
        (gen_random_uuid(), '[loadtest] Итоги месяца', 'Проверьте статистику настроения и календарь за прошлый месяц.', 'info', 'published', 'standard', 'feed_only', true, now() - INTERVAL '25 days', now() - INTERVAL '25 days', now() - INTERVAL '25 days')
    RETURNING id
)
INSERT INTO announcement_user_state (announcement_id, user_id, dismissed_at, read_at)
SELECT
    a.id,
    u.id,
    CASE WHEN u.bot_idx % 2 = 0 THEN now() - INTERVAL '5 days' ELSE NULL END,
    CASE WHEN u.bot_idx % 3 = 0 THEN now() - INTERVAL '4 days' ELSE NULL END
FROM inserted_ann a
CROSS JOIN tmp_load_users u
WHERE u.bot_idx % 2 = 0 OR u.bot_idx % 3 = 0
ON CONFLICT (announcement_id, user_id) DO NOTHING;

COMMIT;

-- 10. Vacuum Analyze to update PostgreSQL query planner stats and clean up dead tuples
VACUUM ANALYZE users;
VACUUM ANALYZE entries;
VACUUM ANALYZE friendships;
VACUUM ANALYZE likes;
VACUUM ANALYZE comments;
VACUUM ANALYZE notifications;
VACUUM ANALYZE announcements;
VACUUM ANALYZE announcement_user_state;
VACUUM ANALYZE entry_save_counts;
VACUUM ANALYZE user_friend_visibility;
VACUUM ANALYZE entry_friend_visibility;

-- Flush all dirty seed buffers and recycle WAL segments before k6 starts
CHECKPOINT;
