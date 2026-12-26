# Предпочтение поддержки и комментарии

Источники: миграции [0024](../../backend/migrations/0024_entry_support_preference.sql) и [0031](../../backend/migrations/0031_entry_support_distract_me.sql), `backend/internal/{models,handlers,repository}/entries.go`, `repository/feed.go`, `frontend/src/pages/{AddEntry,Calendar,Feed}.jsx`.

`entries.support_preference` — строка с ограничением CHECK и значением по умолчанию `''`:

| Значение | Смысл |
|---|---|
| `''` | Предпочтение не указано |
| `listen` | Хочется, чтобы выслушали |
| `advice` | Нужен совет |
| `reach_out` | Просьба связаться |
| `distract_me` | «Отвлеките меня» — просьба написать в Telegram на другую тему |
| `no_discussion` | Без обсуждения, новые комментарии закрыты |

Поле передаётся через `POST /entries` вместе с записью. Отсутствующее поле сохраняет прежнее значение при обновлении; пустая строка явно сбрасывает выбор. Новая запись без поля получает `''`. Недопустимые значения отклоняет HTTP-валидация и ограничение БД.

Предпочтение показывается в календаре и ленте через `SupportPreferenceNote.jsx`, не меняет аудиторию записи и не отправляет отдельный запрос на помощь. При `listen`, `advice`, `reach_out` и `distract_me` комментарии доступны.

При `no_discussion` UI закрывает ввод комментариев. Репозиторий `Feed.AddComment` дополнительно блокирует создание внутри транзакции с `SELECT ... FOR UPDATE`; HTTP-ответ — `403` с `code: "comments_closed"`. Существующие комментарии остаются доступными, реакции сохраняются. Проверку доступа к записи нужно сохранять независимо от предпочтения.

Проверки: `TestValidateSupportPreference` в handlers; `TestSupportPreferenceIntegration` в repository (отдельная БД через `TEST_DATABASE_URL`, тест применяет миграции и удаляет созданных пользователей).
