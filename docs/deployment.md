# Production Deployment & Infrastructure

Документ описывает пайплайн развертывания и настройки из репозитория. Схема VPS иллюстративная. Фактические настройки прокси, менеджера процессов и серверного скрипта проверяются на VPS.

---

## 1. Архитектура производственного контура

```
                Internet / Users
                       │
                       ▼
         [ Cloudflare DNS / CDN / SSL ]
                       │
                       ▼ HTTPS (Port 443)
┌────────────────────────────────────────────────────────┐
│                   Production VPS                       │
│             (Linux, 1 vCPU / 1 GB RAM)                 │
│                                                        │
│  ┌──────────────────────────────────────────────────┐  │
│  │             Reverse Proxy (Nginx / Caddy)        │  │
│  │   - SSL Termination (Let's Encrypt)              │  │
│  │   - Static assets (/opt/moodila/frontend/dist)   │  │
│  │   - Proxy pass /api, /auth, etc. ──► :8080       │  │
│  └──────────────────────────┬───────────────────────┘  │
│                             │ HTTP (Port 8080)         │
│                             ▼                          │
│  ┌──────────────────────────────────────────────────┐  │
│  │       Moodila Go API (systemd / Docker)          │  │
│  │       Binary: /opt/moodila/bin/moodila           │  │
│  └──────────────┬─────────────────────────┬─────────┘  │
└─────────────────┼─────────────────────────┼────────────┘
                  │                         │
                  ▼                         ▼
┌─────────────────────────────┐   ┌──────────────────────┐
│     PostgreSQL 15+          │   │ S3 Storage (R2/S3)   │
│ (Managed / Supabase / Local)│   │ (Медиафайлы записей) │
└─────────────────────────────┘   └──────────────────────┘
                  │
                  ▼ (планировщик API при настроенном бэкапе)
┌─────────────────────────────┐
│     Google Drive Backups    │
└─────────────────────────────┘
```

---

## 2. Компоненты инфраструктуры

1. **Сервер:** Linux VPS (целевой профиль — 1 ядро vCPU и 1 GB RAM; актуальные пределы определяются нагрузочным тестом).
2. **Reverse Proxy:**
   - Обрабатывает SSL/TLS сертификаты.
   - Раздает статические файлы клиентского приложения из директории скомпилированного фронтенда.
   - Перенаправляет API-запросы на локальный порт `:8080` бэкенда с обязательной передачей заголовков:
     - `X-Forwarded-Proto https`
     - `X-Real-IP $remote_addr`
     - `Host $host`
3. **Менеджер процессов:**
   - Либо системный демон `systemd` с директивой `Restart=always` для скомпилированного бинарника Go.
   - Либо Docker-контейнер (`backend/Dockerfile`), запускаемый с ограничением памяти.
4. **База данных:** PostgreSQL 15+ (локальная установка или облачный экземпляр, например Supabase). Пул соединений обслуживается `pgxpool` в режиме простого протокола (`SimpleProtocol`).
5. **Файловое хранилище:** S3-совместимое хранилище (AWS S3, Cloudflare R2, MinIO) с настроенным публичным URL (`S3_PUBLIC_BASE_URL`).

---

## 3. Пайплайн CI/CD (`.github/workflows/go.yml`)

В проекте настроен автоматический деплой через GitHub Actions:

- **Триггер:** `push` в ветку `main`.
- **Шаги пайплайна:**
  1. **Checkout:** Получение исходного кода (`actions/checkout@v4`).
  2. **Проверка и сборка Frontend:**
     - Установка Node.js 22 (`actions/setup-node@v4`).
     - `npm ci` в папке `frontend`.
     - `node --test src/utils/*.test.js src/landing-preview/*.test.js`.
     - `npm run build` — генерация продакшен-бандла в `frontend/dist`.
  3. **Проверка и сборка Backend:**
     - Установка Go 1.25 (`actions/setup-go@v5`).
     - Загрузка модулей: `go mod download`.
     - `go test ./...`. Тесты, которым нужен настроенный PostgreSQL, могут пропускаться.
     - Статическая компиляция бинарника для Linux без CGO:
       ```bash
       CGO_ENABLED=0 GOOS=linux GOARCH=amd64 go build -ldflags="-s -w" -o moodila ./cmd/api
       ```
  4. **Доставка артефактов:**
     - Упаковка фронтенда в архив командой `tar -czf frontend.tar.gz -C frontend/dist .`.
     - Установка SSH-ключа из секрета `SSH_KEY` и добавление хоста в `known_hosts`.
     - Копирование скомпилированного бинарника `moodila` по `scp` в `/opt/moodila/incoming/`.
     - Копирование архива `frontend.tar.gz` по `scp` в `/opt/moodila/incoming/`.
  5. **Активация релиза:**
     - Выполнение скрипта развертывания на целевом сервере:
       ```bash
       ssh -p "${{ secrets.PORT || 22 }}" ${{ secrets.USER }}@${{ secrets.HOST }} "/opt/moodila/deploy.sh"
       ```

---

## 4. Конфигурация переменных окружения

### 4.1. Backend (`backend/.env`)
Основные настройки — `internal/config/config.go`; параметры пула и сезонности читаются также в соответствующих подсистемах. Переменные процесса имеют приоритет над `.env`:

| Переменная | Обязательность | Значение по умолчанию | Описание |
|---|---|---|---|
| `PORT` | Нет | `8080` | Локальный порт для прослушивания HTTP |
| `DATABASE_URL` | Для данных | — | Без доступной БД API стартует с ограниченными возможностями |
| `JWT_SECRET` | **Да, во всех средах** | — | Ключ HS256, минимум 32 байта; иначе API завершает запуск |
| `CORS_ORIGIN` | Нет | `http://localhost:5173` | Разрешенные источники (через запятую) |
| `API_PUBLIC_URL` | Нет | `http://localhost:8080` | Публичный URL API для генерации ссылок загрузки |
| `APP_ENV` | Нет | `development` | Режим работы (`production` или `development`) |
| `COOKIE_SECURE` | Нет | `true` (если `APP_ENV=production`) | Флаг Secure для auth-кук |
| `COOKIE_SAMESITE`| Нет | `none` (без Secure применяется `lax`) | Режим SameSite (`lax`, `strict`, `none`) |
| `COOKIE_DOMAIN` | Нет | — | Домен для кук (при использовании поддоменов) |
| `S3_ENDPOINT` | Нет | — | Кастомный endpoint для Cloudflare R2 / MinIO |
| `S3_REGION` | Нет | `us-east-1` | Регион бакета |
| `S3_BUCKET` | Нет | `entry-photos` | Имя бакета S3 |
| `ACCESS_KEY_ID` | Для фото | — | Ключ доступа к S3 |
| `SECRET_ACCESS_KEY`| Для фото | — | Секретный ключ к S3 |
| `S3_PUBLIC_BASE_URL`| Для фото | — | Публичный базовый URL для показа загруженных фото |
| `S3_FORCE_PATH_STYLE`| Нет | `false` | Использовать Path-style адресацию (для MinIO) |
| `RESEND_API_KEY` | Для писем | — | API ключ сервиса Resend |
| `RESEND_FROM_EMAIL`| Нет | `onboarding@resend.dev`| Адрес отправителя |
| `APP_BASE_URL` | Нет | `http://localhost:5173` | URL фронтенда для ссылок сброса пароля |
| `VAPID_PUBLIC_KEY` | Для пушей | — | Публичный ключ VAPID |
| `VAPID_PRIVATE_KEY`| Для пушей | — | Приватный ключ VAPID |
| `VAPID_SUBSCRIBER` | Для пушей | `mailto:admin@moodila.app`| Контакт оператора пушей (RFC 8292) |
| `ENABLE_AUTO_BACKUP`| Нет | `true` | Включение автобэкапов в Google Drive |
| `GDRIVE_REFRESH_TOKEN`| Для бэкапов | — | OAuth2 Refresh Token для Google Drive |
| `GDRIVE_CLIENT_ID` | Для бэкапов | — | OAuth2 Client ID |
| `GDRIVE_CLIENT_SECRET`| Для бэкапов| — | OAuth2 Client Secret |
| `GDRIVE_FOLDER_ID` | Для бэкапов | — | ID целевой папки в Google Drive |
| `BACKUP_INTERVAL_HOURS`| Нет | `3` | Интервал создания резервных копий (часы) |
| `BACKUP_RETENTION_DAYS`| Нет | `7` | Срок хранения бэкапов (дни) |
| `SENTRY_DSN` | Нет | — | DSN проект в Sentry для мониторинга ошибок |
| `SENTRY_ENVIRONMENT`| Нет | Значение `APP_ENV` | Окружение в Sentry (`production`, etc.) |
| `DISABLE_RATE_LIMIT`| Нет | `false` | Отключение Rate Limiting (для нагрузочных тестов) |

### 4.2. Frontend (`frontend/.env`)
| Переменная | Описание |
|---|---|
| `VITE_API_URL` | Базовый URL API без завершающего `/`. Пустое значение в `client.js` означает `http://localhost:8080`, а не текущий домен; задайте production URL явно |
| `VITE_SENTRY_DSN` | DSN для клиентского мониторинга |
| `VITE_SENTRY_RELEASE` | Версия релиза для связывания клиентских логов в Sentry |
| `SENTRY_AUTH_TOKEN` | Токен авторизации для загрузки Source Maps при сборке Vite |
| `SENTRY_ORG` / `SENTRY_PROJECT` | Организация и проект в Sentry |

---

## 5. Резервное копирование и восстановление

- **Автоматический бэкап.** При включённом `ENABLE_AUTO_BACKUP` планировщику нужны URL базы, учётные данные Google Drive и папка назначения. Бэкап запускается при старте и затем по умолчанию каждые 3 часа. Moodila передаёт в Drive файл `.sql.gz` без отдельного шифрования. После успешной загрузки очистка удаляет полученные из папки файлы старше срока хранения (по умолчанию 7 дней), без фильтра по имени или типу.
- **Ручной запуск:** Для ручного создания и немедленной выгрузки резервной копии используется CLI-команда:
  ```bash
  cd backend && go run ./cmd/backup
  ```


Бэкап использует `pg_dump`, если он доступен. Текущий Dockerfile устанавливает `postgresql-client`. Если `pg_dump` отсутствует или завершается ошибкой, используется встроенный Go-экспорт INSERT-ов. Для восстановления такого экспорта нужна подготовленная схема. Установка `session_replication_role` требует соответствующих прав. Восстановление проверяется в отдельной БД.

## 6. Дополнительные параметры и эксплуатационные границы

| Переменная | По умолчанию | Назначение |
|---|---|---|
| `DATABASE_MAX_CONNS`, `DATABASE_MIN_CONNS` | 15 / 2 | Пул PostgreSQL. Приоритет у переменных окружения, затем у `pool_max_conns` и `pool_min_conns` в DSN. Минимум ограничивается максимумом |
| `TRUSTED_PROXIES` | пусто | Доверенные IP/CIDR прокси через запятую; без значения Gin не доверяет прокси |
| `S3_IS_PRIVATE` | `false` | Подписанные URL чтения для приватного бакета |
| `AWS_SESSION_TOKEN` | пусто | Временные credentials S3 |
| `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` | пусто | Fallback для `ACCESS_KEY_ID`, `SECRET_ACCESS_KEY` |
| `RESET_TOKEN_TTL_MINUTES`, `ACCOUNT_DELETE_TOKEN_TTL_MINUTES` | 30 / 30 | Сроки действия email-токенов |
| `TLS_CERT`, `TLS_KEY` | пусто | Прямой HTTPS API, если заданы оба |
| `GDRIVE_CREDENTIALS_JSON`, `GDRIVE_CREDENTIALS_FILE` | пусто | Альтернатива OAuth credentials для бэкапа |
| `SENTRY_RELEASE` | `moodshare@1.0.0` | Релиз backend |
| `SENTRY_TRACES_SAMPLE_RATE` | 0.1 в production, иначе 0 | Частота трейсинга |
| `SEASONAL_THEMES_OVERRIDE` | пусто | Замена активных сезонных тем списком ID |

Workflow использует SSH-секреты `SSH_KEY`, `KNOWN_HOSTS`, `USER`, `HOST` и опциональный `PORT` (22). Ошибка любого тестового шага останавливает доставку артефактов. Линтинг выполняется отдельно. Конфигурация reverse proxy, systemd и серверный `deploy.sh` находятся вне workflow.

`VITE_API_URL` встраивается при сборке. Клиентский Sentry настраивается в `frontend/src/sentry.js`. Source maps включаются при наличии `SENTRY_AUTH_TOKEN`. Сборка создаёт обе entry: `index.html` и `landing-preview.html`.

## 7. Проверки после деплоя

API продолжает запуск при недоступном PostgreSQL или ошибке миграций. Обработчик `GET /health` отвечает HTTP 200 и возвращает в JSON поле `db` со значением `connected`, `unavailable` или `not_configured`. Поле `connected` подтверждает успешный ping PostgreSQL. Для проверки релиза также нужны журнал старта с результатом миграций и проверка рабочего маршрута API.

Команда проверки подключения на VPS со стандартным локальным портом API и установленным `jq`.

```bash
curl -fsS --max-time 8 http://localhost:8080/health | jq -e '.db == "connected"'
```
