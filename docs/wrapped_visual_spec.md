# Moodila Wrapped — Спецификация внешнего вида, верстки и анимаций (Visual & Motion Spec)

> **Назначение документа:** Подробное визуальное, композиционное и анимационное ТЗ для реализации **Moodila Wrapped**.
> Документ работает строго в паре с [docs/wrapped_plan_IN_PROGRESS.md](wrapped_plan_IN_PROGRESS.md) (данные, категории, API, приватность) и опирается на дизайн-систему [design-reference/DESIGN.md](../design-reference/DESIGN.md) (**Moodila — Soft Editorial**), токены [frontend/tailwind.config.js](../frontend/tailwind.config.js) и CSS-переменные [frontend/src/index.css](../frontend/src/index.css).
>
> **Творческая формула:** Свободное вдохновение композицией, ритмом и анимациями **Spotify Wrapped 2026** (как ориентир, **не копия 1-в-1**) × собственные дневниковые категории **Moodila** из [wrapped_plan_IN_PROGRESS.md](wrapped_plan_IN_PROGRESS.md) × тёплая бумажно-редакционная эстетика **Moodila — Soft Editorial** ([DESIGN.md](../design-reference/DESIGN.md)).

### Иерархия источников истины (приоритет при любых конфликтах)
1. **ЧТО показываем (категории, данные, пороги, этика, приватность):** строго **[docs/wrapped_plan_IN_PROGRESS.md](wrapped_plan_IN_PROGRESS.md)** — только наши 13 дневниковых категорий Moodila.
2. **КАК это выглядит (цвета, поверхности, шрифты, радиусы, тени, все 18 тем):** строго **[design-reference/DESIGN.md](../design-reference/DESIGN.md)** и токены `frontend/tailwind.config.js` / `index.css`.
3. **Скриншоты в `docs/wrapped-references/`:** исключительно **нестрогий визуальный ориентир** по воздуху, ритму, пропорциям и подаче карточек — **НЕ макет для перерисовки 1-в-1**. Если под реальные данные Moodila (длинные русские теги, цитаты, `gentle_tone`) лучше работает более простая и чистая вёрстка — приоритет всегда у удобства Moodila.

---

## 1. Творческое направление: адаптация приёмов Spotify Wrapped 2026 под Moodila

Spotify Wrapped 2026 хорош своим **ритмом сторителлинга, ощущением «воздуха» на слайдах, топографическими контурами и тактильными артефактами**. В Moodila мы **не клонируем Spotify** — мы заимствуем саму механику подачи (сторис + хаб + физические артефакты + плавная кинетика) как нестрогий ориентир, **полностью отказываемся** от кислотного неона, чёрных `#000` фонов и музыкальных категорий Spotify и строим самостоятельный, тёплый дневниковый опыт в стиле `DESIGN.md`.

### Таблица трансляции стиля

| Измерение | Spotify Wrapped 2026 (Референс) | Moodila Wrapped (Реализация по `DESIGN.md`) |
|---|---|---|
| **Главная метафора** | Глобальная топографическая карта, изолинии, овальные контурные порталы | **«Эмоциональная топография года»**: тонкие многослойные SVG-изолинии рельефа в тонах настроения, напоминающие тиснение на бумаге или карту маршрута |
| **Базовый холст** | Матовый чёрный (`#0B0B0B` / `#121212`) с мелким пленочным зерном | **Светлая тема:** тёплый лён `bg-background` (`#F8F7F5`) + мягкие тонированные контейнеры.<br>**Тёмная тема:** тёплый уголь `bg-background` (`#171615`) без чистого `#000000`.<br>Автоматически подстраивается под все **18 тем** Moodila через `rgb(var(--color-*))` |
| **Цветовые акценты** | Кислотные радужные градиенты: лайм, электрик-синий, ультрафиолет, неон-розовый, коралл | **ЗАПРЕЩЕНО переносить неон!** Только приглушённые эмоциональные токены `DESIGN.md`: `mood-rad` (`#357756`), `mood-good` (`#658A42`), `mood-meh` (`#A97C2F`), `mood-bad` (`#BF6A3C`), `mood-awful` (`#B65156`), `primary` (`#8C5C70`), `secondary` (`#61727A`), `tertiary` (`#8A7642`). Размытые акварельные «дышащие» пятна (`blur-3xl`, opacity `14%–24%`) |
| **Текстура и глубина** | Плёночное зерно (film grain) + световая виньетка | Едва заметная бумажная фактура (inline SVG `feTurbulence` data-URI, `opacity: 0.035`, `pointer-events: none`), многослойные поверхности (`surface-container-lowest` → `surface-container-high`), мягкие тени `shadow-card` / `shadow-floating` / `shadow-modal` |
| **Типографика** | Контраст узкого наклонного гротеска (`Spotify Mix Narrow Italic`) и гигантских цифр | Уже подключённая пара шрифтов из `frontend/index.html`:<br>• **Редакционный акцент / заголовки / обложка книги:** `font-display` (`Newsreader`, italic + regular, `-0.03em`)<br>• **Гигантские счётчики и цифры:** `font-sans` (`Plus Jakarta Sans` / `Manrope`, `font-extrabold`, `tabular-nums`, `-0.045em`)<br>• **Метаданные / бейджи / чек:** `overline` (`10px`, uppercase, `tracking-[0.1em]`) и `font-mono` / `tabular-nums` для чека |
| **Формы и границы** | Крупные скруглённые постер-карточки, пилюли, физические предметы | Радиусы `DESIGN.md`: `rounded-xxl` (`32px`) для главных карточек и фрейма, `rounded-lg` (`24px`) для внутренних блоков, `rounded-full` для кнопок и чипов. Границы — только деликатный hairline `border border-outline-variant/20` (light) или `/25` (dark) |
| **Тактильные артефакты** | Trading Cards с фольгой, Listening Receipts (шторка + помесячные pill-бары), Book, 3D-шармы Sound Status | • **Коллекционная карточка друга (5:7)** с 3D-наклоном и мягким перламутровым бликом<br>• **Твёрдый переплёт книги** с корешком, лентой-закладкой и тиснением `Newsreader`<br>• **Архивный бумажный чек + 12-месячные вертикальные pill-бары**<br>• **Плоский/керамический редакционный медальон** (inline SVG без кислотного хрома) для Архетипа и Стиля открытости |
| **Навигация** | Вертикальный свайп + Story-тапы + минимальный верхний хром + нижняя левая кнопка `Next ↓` + центральная пилюля `Share` + кнопка Receipt + Hub | Адаптируем удобную гибридную механику под PWA Moodila: **тап лево/право** + **вертикальный свайп вверх/вниз** + **удержание для паузы** + **верхние сегменты прогресса** + **нижний док с `Next ↓`, `Поделиться` и ярлыком чека** + переключение в **Wrapped Hub (Bento Grid)** |

---

## 1.5. Референсы из Spotify Wrapped 2026: как использовать правильно (Anti-Copy & Anti-Neon Guardrails)

> [!CAUTION]
> **ЖЁСТКИЕ ПРАВИЛА ДЛЯ РЕАЛИЗУЮЩЕЙ НЕЙРОНКИ:**
> Изображения в [docs/wrapped-references/](wrapped-references/) — это настоящие пресс-скрины Spotify Wrapped 2026. Они даны **ТОЛЬКО как нестрогий пример композиции, масштаба, ритма пустого пространства и подачи карточек (`loose layout inspiration`)**.
>
> **1. ЗАПРЕТ НА КОПИРОВАНИЕ 1-в-1 И ЧУЖИЕ КАТЕГОРИИ SPOTIFY:**
> - **НЕ перерисовывай скриншоты пиксель-в-пиксель.** Адаптируй сетку свободно под контент Moodila и читаемость на мобильных (включая iPhone SE `375×667`).
> - **НЕ переноси в Moodila категории, тексты и сущности, нарисованные на самих скринах!** На картинках присутствуют *Top Artists, Top Songs, Top Albums, Top Podcasts, Audio Twin (Barcelona / Star sign), Listening Age, Listening Place (Subway / Empty pool), Sound Status (Married / 3D-вишни), Minutes Listened, Add to Liked Songs, Discover Weekly*. **Ничего из этого в Moodila быть не должно.**
> - Полный и единственный список наших категорий задан в [docs/wrapped_plan_IN_PROGRESS.md](wrapped_plan_IN_PROGRESS.md): **Первая запись года, Год в цифрах (дни/настроение/слова/фото/голос), Серия года, Мини-угадайка, Главы года (сезоны), Топ-5 тегов и Главный ресурс, Архетип дневника, Стиль открытости, Круг поддержки, Твой год как книга, Чек года, Машина времени, Итоговая карточка**.
>
> **2. ЗАПРЕТ НА НЕОН И ЧЁРНЫЕ ФОНЫ (COLOR ISOLATION RULE):**
> - **Кислотно-неоновые и радужные («тепловизорные» / iridescent) переливы** — яркий лайм (`#C8FF00`), электрик-синий, кислотно-зелёный, ультрафиолет, ядовито-розовый, оранжево-красный ореол — **СТРОГО ЗАПРЕЩЕНЫ**.
> - **Чисто-чёрные фоны (`#000000`, `#0A0A0A`)** — запрещены. В Moodila базовый фон в светлой теме — тёплый лён `#F8F7F5` (`bg-background`), в тёмной — тёплый уголь `#171615` (`bg-background`), а инверсные слайды используют `bg-inverse-surface` (`#242321`).
> - **Хроматическая аберрация, 3D-хром/металл с радужными бликами** (как на 3D-шармах в `09-sound-status-reveal.jpg`) — запрещены. Вместо них в Moodila используются спокойные плоские inline SVG-эмблемы (`strokeWidth: 1.75`) и мягкие бумажные тени `DESIGN.md`.
> - **Конденсированный шрифт и фирменные знаки Spotify** — запрещены. Только `Newsreader`, `Plus Jakarta Sans` / `Manrope`, `Material Symbols Outlined` и `AppLogo`.
>
> **Как переводить приёмы со скринов в язык `DESIGN.md`:**
> - *Радужный контурный ореол* (`01`, `02`, `08`, `10`) → **2 мягких акварельных слоя родственных оттенков** из токенов настроения (`mood-rad` + `mood-good`, или `primary` + `tertiary`, `opacity 14%–24%`) + тонкие SVG-линии `outline-variant/40`.
> - *3D-шармы* (`09`) → **редакционный медальон-печать** в двойном тонком круге на `surface-container-lowest` с `shadow-floating`.
> - *Неоновые pill-бары* (`04`) → **скруглённые столбики в цветах `mood-*` / `primary`** (пиковый месяц — `100%`, остальные — `surface-container-highest` или `primary/35`).
> - *Контрастная кнопка `Share`* (`05`, `06`, `09`) → в светлых слайдах `bg-primary text-on-primary` (или `bg-inverse-surface text-inverse-on-surface`), в тёмных/инверсных — `bg-surface-container-lowest text-on-surface`.

### Карта референсов в `docs/wrapped-references/` (нестрогие ориентиры)

| Файл референса | Что изображено на скрине Spotify 2026 | Какую ИДЕЮ композиции берём (и что игнорируем) |
|---|---|---|
| [01-topography-identity.jpg](wrapped-references/01-topography-identity.jpg) | Топографический глобус и органические изолинии | **Берём:** пластику плавных замкнутых контурных линий для фона `WrappedBackdrop`. **Игнорируем:** чёрный фон и кислотно-зелёно-фиолетовый спектр |
| [02-topography-motion.jpg](wrapped-references/02-topography-motion.jpg) | 3 итоговые Share Cards (9:16) | **Берём:** пример баланса 2 зон на карточке (`ShareSlide` / `summary` PNG) — верхний визуальный акцент + нижняя спокойная 2-колоночная типографика и чистый футер. **Игнорируем:** радужный ореол, фото артистов и музыкальные метрики |
| [03-entry-points-hub.jpg](wrapped-references/03-entry-points-hub.jpg) | Точки входа на Home + Wrapped Hub | **Берём:** идею компактного промо-баннера на `Home.jsx` и сочетание мелких 2-колоночных плиток с крупным CTA в `WrappedHub`. **Игнорируем:** тёмный UI Spotify, плейлисты и нижнюю панель |
| [04-receipts-pr.jpg](wrapped-references/04-receipts-pr.jpg) | Listening Receipts 2.0 (5 экранов) | **Берём:** идею шапки с периодом года, ровной таблицы с правым выравниванием цифр и компактного 12-месячного графика вертикальных pill-баров с подписью пикового месяца (`ReceiptSlide`). **Игнорируем:** стримы, плейлисты, обложки и неоновый лайм |
| [05-time-machine-slides.jpg](wrapped-references/05-time-machine-slides.jpg) | Time Machine (5 экранов) | **Берём:** идею интерактивных пилюль переключения лет (`[2024] [2025] [2026]`) в нижней части `TimeMachineSlide` и круглую кнопку `Next ↓` слева внизу. **Игнорируем:** варп-лучи, артистов и неоновые цвета |
| [06-story-slides-layout.jpg](wrapped-references/06-story-slides-layout.jpg) | Слайды Audio Twin (5 экранов) | **Берём ТОЛЬКО:** ощущение «воздуха», минимальную верхнюю шапку и компактную 2×2 сетку фактов (ориентир для `NumbersSlide` / `OpennessSlide`). **Фичу Audio Twin НЕ делаем** (запрещена планом приватности Moodila!) |
| [07-ranked-share-card-4x5.png](wrapped-references/07-ranked-share-card-4x5.png) | 4:5 карточка рейтинга | **Берём:** пример пропорций 4:5 и чистого выравнивания нумерованных списков (`TagsSlide` / 4:5 экспорт). **Игнорируем:** глобальный чарт артистов и цвета |
| [08-title-lockup-2026.jpg](wrapped-references/08-title-lockup-2026.jpg) | Титульный замок `2026 WRAPPED` | **Берём:** идею концентрических колец, расходящихся из-под крупного года на `OpenerSlide`. **Игнорируем:** узкий наклонный шрифт, хроматическую обводку и неон |
| [09-sound-status-reveal.jpg](wrapped-references/09-sound-status-reveal.jpg) | Раскрытие Sound Status (3 шага) | **Берём:** ритм композиции для `ArchetypeSlide` и `OpennessSlide` (надзаголовок → крупное название → центральная эмблема с воздухом → 2–3 строки текста). **Игнорируем:** 3D-хром, вишни и музыкальные статусы |
| [10-portal-and-editorial-cards.jpg](wrapped-references/10-portal-and-editorial-cards.jpg) | Овальный портал + карточки Listening Place | **Берём ТОЛЬКО:** идею мягкого овального контура-портала для `OpenerSlide` и журнальной фото-карточки для `IntroSlide`. **Фичу Listening Place НЕ делаем** (в Moodila свои архетипы дневника!) |

---

## 2. Цветовая система, режимы тем и `gentle_tone`

### 2.1. Адаптивная палитра слайдов (Динамика по настроению года и теме)

Вся визуальная система Wrapped **не хардкодит HEX-цвета** для фонов и текста (кроме Canvas-экспорта, где цвета читаются динамически из `getComputedStyle(document.documentElement)`). Вместо этого каждый слайд получает CSS-переменные `--slide-accent`, `--slide-accent-soft`, `--slide-orb-1`, `--slide-orb-2`, ссылающиеся на существующие RGB-переменные из `frontend/src/index.css`:

```css
/* Маппинг акцентов слайдов на токены Moodila */
--wrapped-mood-5: var(--color-mood-rad);
--wrapped-mood-4: var(--color-mood-good);
--wrapped-mood-3: var(--color-mood-meh);
--wrapped-mood-2: var(--color-mood-bad);
--wrapped-mood-1: var(--color-mood-awful);
```

Чтобы сохранить ритм Spotify Wrapped 2026 (каждый новый слайд ощущается как новая «глава» с лёгкой сменой атмосферы), слайды чередуют 4 тональные формулы поверх текущей темы пользователя:

1. **Formula A — «Editorial Paper» (Светлая/Тёмная база + мягкий акцент настроения)**
   - Фон: `rgb(var(--color-background))`
   - Атмосферное свечение: 2 радиальных градиента `rgb(var(--slide-accent) / 0.16)` (light) или `/ 0.22` (dark)
   - Топографические линии: `rgb(var(--color-outline-variant) / 0.45)` (light) / `0.22` (dark)
   - *Где используется:* Слайд 1 (Intro), Слайд 6 (Tags), Слайд 11 (Receipt), Слайд 13 (Share).

2. **Formula B — «Tinted Sanctuary» (Насыщенный пастельный контейнер)**
   - Фон (light): `rgb(var(--color-primary-container) / 0.55)` поверх `var(--color-background)` (или `mood-*-container` доминирующего настроения)
   - Фон (dark): `color-mix(in srgb, rgb(var(--slide-accent)) 18%, rgb(var(--color-background)))`
   - Топографические линии: `rgb(var(--slide-accent) / 0.22)`
   - *Где используется:* Слайд 2 (Numbers), Слайд 4 (Quiz), Слайд 7 (Archetype), Слайд 10 (Book).

3. **Formula C — «Editorial Inverse» (Глубокая контрастная карточка — аналог чёрных слайдов Spotify 2026)**
   - В **Light-темах**: использует `bg-inverse-surface` (`#242321` в classic) с текстом `text-inverse-on-surface` (`#F6F4F1`) и мягкими золотисто-розовыми/настроенческими контурами (`inverse-primary`, `tertiary`). Создаёт кинематографический контраст ровно на 3 кульминационных слайдах!
   - В **Dark-темах**: использует `bg-surface-dim` (`#111110`) с чуть более ярким топографическим свечением (`opacity 0.28`) и деликатной виньеткой.
   - *Где используется:* Слайд 0 (Title Opener), Слайд 3 (Streak), Слайд 9 (Social Trading Card), Слайд 12 (Time Machine).

4. **Formula D — «Seasonal Strata» (Многослойный градиент 4 сезонов)**
   - Вертикальные мягкие полосы/слои, окрашенные по среднему настроению каждого сезона (`winter → spring → summer → autumn`), плавно переходящие друг в друга.
   - *Где используется:* Слайд 5 (Evolution), Слайд 8 (Openness).

### 2.2. Правила режима `gentle_tone === true` (Этический режим)

Если API вернул `gentle_tone: true` (средний `mood < 2.5` или преобладание сложных тегов):
- **Палитра:** принудительно используем спокойные оттенки `secondary` (сланцево-голубой), `primary` (пыльная роза) и `surface-container` вместо ярких контрастов `Formula C` (допускается мягкий `surface-container-high`).
- **Анимации:** скорость топографического дрейфа замедляется в 1.5× (`28s` вместо `18s`); **отключаются** любые частицы-конфетти, вспышки и пружинистый overshoot (`--wrapped-ease-spring` заменяется на плавный `--wrapped-ease-standard`).
- **Квиз:** при ответе — мягкое подсвечивание без «игровой вспышки».

---

## 3. Архитектура оболочки: Story Player, Жесты и Wrapped Hub

Маршрут `/wrapped/:year` рендерится **вне `AppLayout` / `BottomNav`** (полноэкранный иммерсивный режим), с `document.body.style.overscrollBehavior = 'none'` на время монтирования.

### 3.1. Адаптивный контейнер (Mobile-first + Desktop Stage)

```text
MOBILE (< 768px)                               DESKTOP (>= 768px)
┌─────────────────────────────────┐            ┌──────────────────────────────────────────────────┐
│ [safe-top]                      │            │  Ambient blurred backdrop (цвет текущего слайда) │
│ ═══ ═══ ══▓ ─── ─── ─── ─── ─── │            │                                                  │
│ Moodila · 2026     [⏸] [⊞] [✕] │            │             ┌────────────────────────┐           │
│                                 │            │             │ ═══ ══▓ ─── ─── ───    │           │
│                                 │            │             │ Moodila·2026  [⏸][⊞][✕]│           │
│         SLIDE CONTENT           │            │    ( ← )    │                        │    ( → )  │
│        (flex-1, centered        │            │   48×48px   │     9:16 STAGE CARD    │   48×48px │
│         with safe margins)      │            │             │   w-[400px] max-h-86vh │           │
│                                 │            │             │     rounded-[36px]     │           │
│                                 │            │             │     shadow-modal       │           │
│ (↓)      [ ↗ Поделиться ]  [🧾] │            │             │ (↓)   [ Поделиться ] [🧾]│           │
│ [safe-bottom]                   │            │             └────────────────────────┘           │
└─────────────────────────────────┘            │          [← / →] Слайды · [Space] Пауза · [H] Хаб│
                                               └──────────────────────────────────────────────────┘
```

- **Mobile (`< md`):** `fixed inset-0 h-[100dvh] w-full overflow-hidden`, внутренние отступы: `pt-[max(12px,env(safe-area-inset-top))] pb-[max(16px,env(safe-area-inset-bottom))] px-5`.
- **Small Mobile (iPhone SE `375×667`):** все слайды используют `clamp()` для заголовков/цифр и гибкие отступы (`gap-3 sm:gap-5`), чтобы контент гарантированно помещался в `667px` без обрезания и без вертикального скролла (кроме явно скроллируемых «Чека года» и «Хаба»).
- **Desktop (`>= md`):**
  - Внешний фон — `bg-background` с мягким размытым градиентом активного слайда и статичными топографическими линиями.
  - Центральная сцена: `w-[400px] lg:w-[420px] h-[min(86dvh,800px)] aspect-[9/16] rounded-[36px] overflow-hidden shadow-modal border border-outline-variant/25 relative`.
  - Внешние кнопки `←` и `→`: `w-12 h-12 rounded-full bg-surface-container-lowest/85 backdrop-blur-md border border-outline-variant/20 shadow-floating hover:scale-105 active:scale-95`.
  - Внизу под сценой — деликатная строка клавиатурных подсказок (`text-label-sm text-on-surface-variant/70`).

### 3.2. Верхняя панель управления (Story Chrome)

1. **Прогресс-бар (Spotify 2026 style):**
   - Контейнер: `flex items-center gap-1 px-4 pt-2`.
   - Каждый сегмент: `h-[3px] flex-1 rounded-full bg-current/20 overflow-hidden`.
   - Заливка активного сегмента: `h-full w-full origin-left bg-current` с CSS-анимацией `@keyframes wrappedProgressFill { from { transform: scaleX(0); } to { transform: scaleX(1); } }`, где `animation-duration` равна длительности слайда (от `5.5s` до `10s`; на интерактивном `QuizSlide` и `ShareSlide` прогресс ставится на паузу до действия пользователя).
   - Пройденные сегменты: `scaleX(1)`, будущие: `scaleX(0)`.
   - На `pointerdown` (удержание > 180ms) или ручной паузе: `animation-play-state: paused`.

2. **Хедер под прогресс-баром (`mt-3 px-4 flex items-center justify-between`):**
   - **Слева:** компактный бейдж `AppLogo` (18px) + `Moodila · {year}` + точка + короткое название главы (`text-overline`).
   - **Справа:** 3 круглые кнопки `h-10 w-10` (визуально `36px`, область клика `44×44px` через `relative before:-inset-1`), `rounded-full bg-surface-container-lowest/20 backdrop-blur-md border border-current/10`:
     - `pause` / `play_arrow` (Пауза / Продолжить)
     - `grid_view` (Открыть **Wrapped Hub**)
     - `close` (Закрыть и вернуться через `safeNavigateBack`)

3. **Эффект «Чистый скриншот» (Hold-to-hide Chrome):**
   - При удержании пальца на экране дольше `260ms` (вне интерактивных элементов) верхний и нижний хром плавно исчезают (`opacity-0 transition-opacity duration-200`), позволяя пользователю сделать чистый скриншот слайда — ровно как в Spotify Wrapped / Stories. При отпускании пальца хром мгновенно возвращается.

### 3.3. Нижний док действий (Bottom Dock)

*Референс компоновки (`layout-only`):* [05-time-machine-slides.jpg](wrapped-references/05-time-machine-slides.jpg), [06-story-slides-layout.jpg](wrapped-references/06-story-slides-layout.jpg), [09-sound-status-reveal.jpg](wrapped-references/09-sound-status-reveal.jpg).

Расположен внизу сцены (`px-5 pb-3 pt-2 grid grid-cols-[44px_1fr_44px] items-center gap-2 z-20`):
- **Слева (фирменный контрол Spotify 2026 `Next ↓`):**
  - Круглая деликатная кнопка `h-11 w-11 rounded-full bg-current/10 backdrop-blur-md border border-current/10 flex flex-col items-center justify-center` с иконкой `arrow_downward` (и микро-подписью `Дальше` / `Next` на слайдах 0–1) — дублирует вертикальный свайп для тех, кто привык нажимать кнопку. На последнем слайде (`ShareSlide`) заменяется на `arrow_upward` («В начало»).
- **По центру (главная пилюля действия):**
  - Компактная пилюля **«Поделиться»** (`h-11 px-5 rounded-full font-semibold text-label-lg shadow-subtle`, в светлых слайдах `bg-inverse-surface text-inverse-on-surface` или `bg-primary text-on-primary`, в инверсных/тёмных — `bg-surface-container-lowest text-on-surface`) — открывает `ShareSlide` с предвыбранным соответствующим шаблоном. (На `QuizSlide` до ответа и на `ShareSlide` центральная пилюля скрывается, уступая место контролам слайда.)
- **Справа (контекстный ярлык «Чек»):**
  - На аналитических слайдах (`Numbers`, `Tags`, `Evolution`, `Streak`) — круглая кнопка `h-11 w-11 rounded-full` с иконкой `receipt_long` (`aria-label="Открыть чек года"`) — мгновенный прыжок к `ReceiptSlide` (вдохновлено кнопкой чека в углу экрана Spotify 2026). На остальных слайдах слот остаётся пустым для симметрии.

### 3.4. Навигация и арбитраж жестов (Spotify 2026 Vertical Swipe + Tap)

| Ввод | Действие | Тактильный отклик (`haptics.js`) |
|---|---|---|
| **Тап по левым 28% ширины** | Предыдущий слайд (или сброс текущего, если прошло > 2s — опционально сразу предыдущий для простоты) | `haptics.selection()` |
| **Тап по правым 72% ширины** | Следующий слайд | `haptics.selection()` |
| **Свайп ВВЕРХ (`dy < -56px` или быстрый флик)** | Следующий слайд (как в Spotify Wrapped 2026) | `haptics.selection()` |
| **Свайп ВНИЗ (`dy > 56px`)** | Предыдущий слайд | `haptics.selection()` |
| **Свайп ВЛЕВО / ВПРАВО (`|dx| > 56px`)** | Следующий / предыдущий слайд (привычный fallback для Stories) | `haptics.selection()` |
| **Удержание > 180ms** | Пауза таймера + скрытие хрома после 260ms | `haptics.selection()` (только при входе в паузу) |
| **Клавиатура (Desktop)** | `ArrowRight` / `ArrowDown` → next; `ArrowLeft` / `ArrowUp` → prev; `Space` → pause/play; `H` → Hub; `Escape` → close | — |

**Критичное правило арбитража скролла:**
- На слайдах с внутренним скроллом (`ReceiptSlide` с 12 месяцами и `ShareSlide` на маленьких экранах) скроллируемый контейнер помечается `data-scrollable="true"`.
- Вертикальный свайп переключает слайд **только если** `scrollTop === 0` (при свайпе вниз) или `scrollTop + clientHeight >= scrollHeight - 2` (при свайпе вверх), либо жест начат вне скроллируемой области.
- Все интерактивные контролы (`button`, `input`, `[data-interactive="true"]`) вызывают `e.stopPropagation()` на `pointerdown` / `click`, чтобы не срабатывали зоны тапа и hold-пауза.

### 3.5. Режим Wrapped Hub (Bento Grid — аналог Spotify Hub 2025/2026)

Переключается кнопкой `grid_view` из Story Player или по кнопке «Смотреть все карточки» в конце истории.

```text
┌─────────────────────────────────────┐
│ ← Назад к истории   [ 2026 ▾ ]  [✕] │
├─────────────────────────────────────┤
│  Твои итоги 2026                    │  ← font-display headline-xl
│  184 дня · Архетип «Тихая гавань»   │  ← body-sm text-on-surface-variant
│                                     │
│  ┌─────────────────────────────────┐│
│  │  ▶ Запустить историю заново     ││  ← Full-width Hero CTA pill/card
│  │    13 глав · ~1.5 мин           ││    с мини-топографией на фоне
│  └─────────────────────────────────┘│
│                                     │
│  ┌───────────────┐ ┌───────────────┐│
│  │ 01 · СТАРТ    │ │ 02 · В ЦИФРАХ ││  ← 2-column Bento Grid (mobile)
│  │ 3 января      │ │ 184 дня       ││    3-column Bento Grid (desktop)
│  │ 🌿 Спокойств. │ │ 50% года      ││
│  └───────────────┘ └───────────────┘│
│  ┌───────────────┐ ┌───────────────┐│
│  │ 03 · СЕРИЯ    │ │ 05 · ГЛАВЫ    ││
│  │ 28 дней       │ │ 4 сезона      ││
│  │ подряд        │ │ ~~~ (mini svg)││
│  └───────────────┘ └───────────────┘│
│  ┌─────────────────────────────────┐│
│  │ 07 · ТВОЙ АРХЕТИП (wide 2-col)  ││  ← Выделенная широкая карточка
│  │ [SVG Crest] Тихая гавань        ││    в Formula B
│  │             Роль: Архивариус    ││
│  └─────────────────────────────────┘│
│  ┌───────────────┐ ┌───────────────┐│
│  │ 09 · ПОДДЕРЖКА│ │ 10 · КНИГА    ││
│  │ Trading Card  │ │ Обложка 2026  ││
│  └───────────────┘ └───────────────┘│
│  ┌───────────────┐ ┌───────────────┐│
│  │ 11 · ЧЕК ГОДА │ │ 13 · ПОДЕЛИТЬ ││
│  │ 12 месяцев 🧾 │ │ Экспорт PNG ↗ ││
│  └───────────────┘ └───────────────┘│
└─────────────────────────────────────┘
```

- **Карточки Bento Hub:** `rounded-lg` (`24px`), `p-4`, `border border-outline-variant/20`, `shadow-card`, `active:scale-[0.98] transition-transform duration-fast`.
- Каждая плитка содержит **мини-превью реальной метрики** пользователя (не пустую иконку!) и по тапу мгновенно открывает соответствующий слайд в Story Player (`setMode('story'); setSlideIndex(idx)`).
- В шапке Hub доступен **селектор года** (если `available_years.length > 1`), позволяющий переключать архивные годы прямо внутри Wrapped.

---

## 4. Система анимаций и кинетики (Motion Language)

В проекте **не добавляются** тяжёлые сторонние motion-библиотеки (`framer-motion`, `gsap` и т.п. не требуются — сохраняем лёгкий бандл `package.json`). Вся кинетика строится на **GPU-ускоренных CSS-анимациях** (`transform`, `opacity`, `clip-path`), **SVG `stroke-dashoffset`** и **одного лёгкого React-хука `useCountUp`** (`requestAnimationFrame`).

### 4.1. Кривые и тайминги (`frontend/src/components/wrapped/wrapped.css`)

```css
:root {
  --wrapped-ease-standard: cubic-bezier(0.2, 0, 0, 1);      /* из DESIGN.md */
  --wrapped-ease-emphasized: cubic-bezier(0.2, 0.8, 0.2, 1);/* из DESIGN.md */
  --wrapped-ease-fluid: cubic-bezier(0.16, 1, 0.3, 1);      /* мягкое замедление */
  --wrapped-ease-spring: cubic-bezier(0.34, 1.45, 0.64, 1); /* тактильный поп */
}
```

### 4.2. Каталог 9 фирменных анимаций Spotify Wrapped 2026 → Moodila

| # | Название / CSS-класс | Визуальный эффект | Техническая реализация (60fps GPU) |
|---|---|---|---|
| **1** | **Topographic Contour Drift**<br>`.wrapped-topo-layer` | Медленное «дыхание» 5–7 концентрических SVG-изолиний на фоне, словно карта рельефа оживает | `@keyframes wrappedTopoDrift`: `transform: translate3d(0,0,0) scale(1) rotate(0deg)` → `translate3d(10px,-8px,0) scale(1.045) rotate(1.5deg)` за `18s ease-in-out infinite alternate`. Слои имеют разный `animation-delay` (`0s`, `-5s`, `-11s`). **Никаких анимируемых SVG-фильтров `feDisplacementMap`!** |
| **2** | **Orb Ambient Breathe**<br>`.wrapped-orb` | Плавное перетекание 2–3 акварельных цветовых пятен настроения | `@keyframes wrappedOrbFloat`: `transform: translate3d(...) scale(...)` за `12s–16s ease-in-out infinite alternate`, `filter: blur(64px)`, `will-change: transform`. |
| **3** | **Spotlight Curtain Slide**<br>`.wrapped-slide-enter-next` / `.wrapped-slide-enter-prev` | Переход между слайдами как в Wrapped 2026: новый слайд выплывает снизу с лёгким скейлом и расходящимся мягким ореолом | `from { opacity: 0; transform: translate3d(0, 28px, 0) scale(0.975); } to { opacity: 1; transform: translate3d(0, 0, 0) scale(1); }` — `460ms var(--wrapped-ease-fluid)`. При переходе назад `translate3d(0, -24px, 0)`. |
| **4** | **Kinetic Line Mask Reveal**<br>`.wrapped-line-reveal` | Строки заголовков «выезжают» из невидимой маски снизу с каскадом (фирменная типографика Wrapped) | Внешний `span.overflow-hidden.block`, внутренний `span.inline-block`: `from { transform: translateY(108%); opacity: 0; } to { transform: translateY(0); opacity: 1; }`, `520ms var(--wrapped-ease-fluid)`, каскад `--stagger-delay: calc(var(--i) * 75ms)`. |
| **5** | **Eased Odometer Counter**<br>`useCountUp(target, 900ms)` | Плавный набор больших чисел (`0 → 184`, `0.0 → 4.2`) с быстрым стартом и мягкой посадкой | `requestAnimationFrame` с функцией `easeOutQuart`: `1 - Math.pow(1 - t, 4)`. Обязательно `tabular-nums`, чтобы цифры не «прыгали» по ширине. |
| **6** | **SVG Path Draw**<br>`.wrapped-path-draw` | Плавная прорисовка кривой сезонов, кольца настроения и календаря стрика | `stroke-dasharray: var(--path-len); stroke-dashoffset: var(--path-len)` → `0` за `950ms var(--wrapped-ease-fluid)`. |
| **7** | **Trading Card 3D Tilt & Foil**<br>`.wrapped-trading-card` | Коллекционная карточка друга мягко покачивается сама (idle) и наклоняется за пальцем/курсором (`±7deg`) с перламутровым бликом | CSS vars `--rx`, `--ry`, `--glare-x`, `--glare-y`. `transform: perspective(900px) rotateX(var(--rx)) rotateY(var(--ry))`. Блик: `radial-gradient(circle at var(--glare-x) var(--glare-y), rgba(255,255,255,0.28), transparent 60%)` с `mix-blend-mode: soft-light`. |
| **8** | **Thermal Receipt Unroll**<br>`.wrapped-receipt-print` | «Чек года» выезжает из верхней прорези, как настоящий распечатываемый бумажный чек | `from { clip-path: inset(0 0 92% 0); transform: translateY(-18px); opacity: 0.7; } to { clip-path: inset(0 0 0% 0); transform: translateY(0); opacity: 1; }` — `780ms var(--wrapped-ease-fluid)`, затем строки месяцев проявляются каскадом по `35ms`. |
| **9** | **Tactile Card Pop / Stamp**<br>`.wrapped-stamp-in` | Появление медальона архетипа, печати статуса и верного ответа в квизе | `from { opacity: 0; transform: scale(0.82) rotate(-3deg); } to { opacity: 1; transform: scale(1) rotate(0deg); }` — `440ms var(--wrapped-ease-spring)` (при `gentle_tone`: `scale(0.95)`, без `rotate`, `--wrapped-ease-standard`). |

### 4.3. Доступность (`prefers-reduced-motion: reduce`)

Обязательный блок в `wrapped.css`:
- Все `infinite`-анимации (`.wrapped-topo-layer`, `.wrapped-orb`, idle-tilt карточки) получают `animation: none !important`.
- Входные переходы сжимаются до простого `opacity` за `150ms` без `translateY` / `scale` / `clip-path`.
- `useCountUp` проверяет `window.matchMedia('(prefers-reduced-motion: reduce)').matches` и мгновенно возвращает конечное значение.
- Автоперелистывание по таймеру можно оставить активным, но замедлить или сделать ручным — **лучше всего:** при `prefers-reduced-motion` **отключать автоперелистывание** (пользователь листает тапом/кнопками в своём темпе).

---

## 5. Послайдовая визуальная спецификация (Все экраны и состояния)

> **Единое правило для всех слайдов:**
> - Внутренняя безопасная зона контента: между верхним хромом (`~76px` + `safe-top`) и нижним доком (`~64px` + `safe-bottom`).
> - Все пользовательские строки (теги, имена друзей, цитаты) защищены `break-words` / `line-clamp-*` и не ломают сетку при длинных русских словах (например, *«Умиротворение»*, *«Неуверенность»*).

---

### Точка входа A: Промо-баннер в `Home.jsx`

Показывается вверху `Home.jsx` (под приветствием), когда `features.wrapped.promo_active === true` и пользователь не свернул баннер в текущем сезоне (`localStorage` ключ `moodila_wrapped_dismissed_{year}`).

```text
┌───────────────────────────────────────────────────┐
│  [subtle topo contours]                    [ ✕ ]  │
│  ✦ ИТОГИ 2026                                     │  ← overline text-primary
│  Твой год в Moodila готов                         │  ← font-display headline-lg
│  Вспомни главные моменты, теги и ритм года        │  ← body-sm text-on-surface-variant
│                                                   │
│  [ Открыть Wrapped 2026  → ]                      │  ← rounded-full bg-primary text-on-primary
└───────────────────────────────────────────────────┘
```

- **Стиль карточки:** `rounded-xxl` (`32px`), градиентная подложка `bg-gradient-to-br from-primary-container/70 via-surface-container-lowest to-tertiary-container/45` (в dark: `from-primary-container/40 via-surface-container-low to-secondary-container/30`), `border border-primary/20`, `shadow-card`, `overflow-hidden relative`.
- **Декор:** 3 тонкие SVG-изолинии в правом нижнем углу (`stroke-primary/20`, статичные или сверхлёгкий дрейф).
- **Кнопка закрытия `✕`:** `w-9 h-9 rounded-full`, `aria-label`, `haptics.selection()`.

---

### Точка входа B: Секция архива в `Stats.jsx`

Располагается сразу под шапкой / переключателем периода в [Stats.jsx](../frontend/src/pages/Stats.jsx), используя константу `CARD_SURFACE` (`rounded-2xl lg:rounded-xxl bg-surface-container-lowest border border-outline-variant/20 p-md sm:p-lg shadow-card`).

```text
┌───────────────────────────────────────────────────┐
│  ✦ ИТОГИ ГОДА (WRAPPED)                           │
│  Посмотри историю своего настроения по годам      │
│                                                   │
│  [ 2026 · Новый ✦ ]  [ 2025 ]  [ 2024 ]           │  ← горизонтальные пилюли лет
└───────────────────────────────────────────────────┘
```

- Активный/текущий год выделен `bg-primary text-on-primary shadow-subtle`, прошлые годы — `bg-surface-container text-on-surface hover:bg-surface-container-high`.

---

### Состояние 0: Загрузка (`WrappedLoading`) и Мало данных (`InsufficientDataView`)

#### Загрузка (0–800ms)
- Полноэкранный холст с дышащими топографическими контурами в центре и мягкой надписью `font-display text-headline-md`: *«Собираем твой {year}...»* + тонкая линия-индикатор. Без резких скелетонов-прямоугольников.

#### Недостаточно данных (`mode === 'insufficient_data'`, 0–4 записи)
```text
┌─────────────────────────────────────┐
│                             [ ✕ ]   │
│                                     │
│         ╭───────────────╮           │
│         │   3 / 5       │           │  ← SVG-кольцо прогресса (stroke-primary)
│         │   записей     │           │
│         ╰───────────────╯           │
│                                     │
│     Твоя карта года ещё             │  ← font-display headline-xl text-center
│     только рисуется                 │
│                                     │
│     Добавь ещё 2 записи за 2026,    │  ← body-md text-on-surface-variant
│     и откроется мини-версия итогов  │
│                                     │
│     [ Сделать запись сегодня ]      │  ← primary pill CTA -> /home
└─────────────────────────────────────┘
```

---

### Слайд 0 (Opener Curtain): «Твой {year} в Moodila»
*Референс Spotify 2026 (`layout-only`):* [10-portal-and-editorial-cards.jpg](wrapped-references/10-portal-and-editorial-cards.jpg) (овальный стадион-портал по центру) + [08-title-lockup-2026.jpg](wrapped-references/08-title-lockup-2026.jpg) (концентрические контурные кольца). **Без неонового спектра — только мягкие приглушённые линии `DESIGN.md`!**
*Формула фона:* **Formula C (Editorial Inverse)** *(при `gentle_tone`: Formula B)*.
*Длительность автопроигрывания:* `4.5s`.

```text
┌─────────────────────────────────────┐
│ ══▓ ─── ─── ─── ─── ─── ─── ───     │
│                                     │
│       ╭───────────────────╮         │  ← Вытянутый овальный «портал»
│      ╭┤   MOODILA WRAPPED ├╮        │    (rounded-full, 3 концентрических
│     ╭┤│                   │├╮       │     тонких контура в тоне primary/mood,
│     │││       2026        │││       │     мягко расходящихся из центра)
│     │││  Твоя карта года  │││       │  ← font-display italic text-[32px]
│     ╰┤│  из 184 дней      │├╯       │  ← font-sans text-body-md opacity-75
│      ╰┤                   ├╯        │
│       ╰───────────────────╯         │
│                                     │
│  (↓)          [ Свайп вверх ]       │
└─────────────────────────────────────┘
```

- **Анимация:**
  - `0ms`: топографические кольца распускаются из центра (`scale(0.6) → 1`, `700ms var(--wrapped-ease-fluid)`).
  - `180ms`: цифры `2026` выезжают из маски посимвольно (`60ms` stagger).
  - `420ms`: заголовок `font-display italic` + подзаголовок.
  - `500ms`: `haptics.impact()`.

---

### Слайд 1 (`IntroSlide`): «С чего всё началось»
*Референс Spotify 2026:* **Intro Track** — временной портал к первому моменту года, фрейм с «архивной» датой.
*Формула фона:* **Formula A (Editorial Paper)** с акцентом `mood` самой первой записи.
*Длительность:* `7.0s`.

```text
┌─────────────────────────────────────┐
│  01 · ПЕРВАЯ ЗАПИСЬ ГОДА            │  ← overline text-on-surface-variant
│                                     │
│  Всё началось                       │  ← font-display text-[32px] leading-tight
│  3 января                           │  ← font-display italic text-[38px] text-primary
│                                     │
│  ┌───────────────────────────────┐  │
│  │ ┌───────────────────────────┐ │  │  ← Полароид / редакционная карточка
│  │ │ [Фото записи 16:10        │ │  │    (если фото нет — мягкий топо-блок
│  │ │  с мягким rounded-md]     │ │  │     с крупной MoodIcon 56px по центру)
│  │ └───────────────────────────┘ │  │
│  │  (😊) Хорошо   ·  🌿 Спокойств.│  │  ← MoodIcon + до 2 чипов тегов
│  │                               │  │
│  │  «Наконец-то выспался и       │  │  ← font-display italic text-body-md
│  │   вышел на тихую прогулку…»   │  │    line-clamp-3 (если есть text)
│  └───────────────────────────────┘  │
└─────────────────────────────────────┘
```

- **Спецификация карточки:** `rounded-xxl bg-surface-container-lowest p-4 shadow-floating border border-outline-variant/20`, лёгкий редакционный наклон `-1.2deg` при появлении, выравнивается в `0deg` за `650ms`.
- **Edge cases:**
  - Нет фото → верхняя зона (`h-32`) заполняется мягким контейнером настроения (`bg-mood-{x}-container`) с концентрическими кольцами и крупной `MoodIcon` (`text-[52px]`).
  - Нет текста → карточка компактно центрируется вокруг даты, настроения и тегов.

---

### Слайд 2 (`NumbersSlide`): «Год в цифрах»
*Референс Spotify 2026:* **Total Minutes / Big Numbers** — гигантский счётчик в верхней трети + модульный bento-блок деталей внизу.
*Формула фона:* **Formula B (Tinted Sanctuary)** с акцентом доминирующего настроения года.
*Длительность:* `8.0s`.

```text
┌─────────────────────────────────────┐
│  02 · ГОД В ЦИФРАХ                  │
│                                     │
│          184                        │  ← clamp(64px,18vw,88px) font-extrabold tabular-nums
│      дней с собой                   │  ← font-display italic headline-lg
│     [ 50% календарного года ]       │  ← pill badge (bg-surface-container-lowest/75)
│                                     │
│  Распределение настроения           │  ← label-sm text-on-surface-variant
│  ██████████████▓▓▓▓▓▓▓░░░░▒▒▒       │  ← 5-сегментная скруглённая полоса (h-3.5 rounded-full)
│   5: 42%  4: 31%  3: 18%  2: 6% 1:3%│  ← компактная легенда с точками mood-*
│                                     │
│  ┌───────────┐ ┌───────────┐        │  ← адаптивная сетка (1–3 карточки;
│  │ 14 280    │ │ 38        │        │    нулевые метрики не рендерятся!)
│  │ слов      │ │ фото      │        │
│  └───────────┘ └───────────┘        │
│  ┌─────────────────────────┐        │  ← если есть аудио > 0:
│  │ 🎙 46 минут голосовых   │        │    горизонтальная пилюля-карточка
│  └─────────────────────────┘        │
└─────────────────────────────────────┘
```

- **Анимация:**
  - `0ms–900ms`: `useCountUp` разгоняет главное число `0 → 184`.
  - `350ms–1100ms`: 5 сегментов полосы настроения выдвигаются слева направо (`scaleX(0→1)`, stagger `80ms`).
  - `600ms+`: bento-мини-карточки (слова, фото, голос) всплывают каскадом (`translateY(16px) → 0`, `90ms` stagger).
- **Нижний док:** активна кнопка-ярлык `🧾 Чек`.

---

### Слайд 3 (`StreakSlide`): «Серия года»
*Референс Spotify 2026:* **Longest Streak** — контрастный слайд с вибрирующим ритмом и визуальной «лентой дней».
*Формула фона:* **Formula C (Editorial Inverse)** *(при `gentle_tone`: Formula A)*.
*Длительность:* `7.0s`.

```text
┌─────────────────────────────────────┐
│  03 · РИТМ И ПРИВЫЧКА               │
│                                     │
│  Твоя самая длинная серия           │  ← body-md opacity-75
│                                     │
│          28                         │  ← clamp(68px,19vw,92px) font-extrabold
│      дней подряд                    │  ← font-display italic text-[32px]
│                                     │
│  ● ● ● ● ● ● ● ● ● ● ● ● ● ●        │  ← SVG-нить/цепочка точек-дней
│  ───────────────●───────────        │    (макс. 21 визуальная точка + «+N»),
│  4 мая  ──────────────  31 мая      │    прорисовывается линией слева направо
│                                     │
│  ┌───────────────────────────────┐  │
│  │ Самый активный месяц          │  │  ← полупрозрачная карточка
│  │ Май · 31 из 31 дня            │  │    bg-white/10 border-white/15 rounded-lg
│  └───────────────────────────────┘  │
└─────────────────────────────────────┘
```

- **Анимация:**
  - `100ms`: счётчик `0 → 28` (`useCountUp`).
  - `300ms`: SVG-линия соединяет точки (`pathDraw`, `900ms`), точки зажигаются последовательно по `30ms`.
  - `750ms`: нижняя карточка самого активного месяца выплывает вверх.

---

### Слайд 4 (`QuizSlide`): «Мини-угадайка»
*Идея механики (нестрогий ориентир):* игровой квиз-слайд с паузой автоперелистывания до ответа — **категория полностью наша:** угадайка по своим тегам или самому светлому месяцу Moodila.
*Формула фона:* **Formula B (Tinted Sanctuary)**.
*Длительность:* **Пауза автопроигрывания (`autoAdvance: false`) до выбора ответа**, после раскрытия — `4.5s` (или тап «Дальше»).

```text
┌─────────────────────────────────────┐
│  04 · УГАДАЙ СЕБЯ                   │
│                                     │
│  Какой тег чаще всего               │  ← font-display text-[30px] leading-tight
│  описывал твой 2026?                │
│                                     │
│  ┌───────────────────────────────┐  │
│  │ 🌿  Спокойствие               │  │  ← 4 крупные кнопки-пилюли (min-h-[56px])
│  └───────────────────────────────┘  │    data-interactive="true"
│  ┌───────────────────────────────┐  │    bg-surface-container-lowest rounded-md
│  │ ☕  Отдых                     │  │    border border-outline-variant/25
│  └───────────────────────────────┘  │
│  ┌───────────────────────────────┐  │
│  │ ⚡  Мотивация                 │  │
│  └───────────────────────────────┘  │
│  ┌───────────────────────────────┐  │
│  │ 🎯  Фокус                     │  │
│  └───────────────────────────────┘  │
│                                     │
│  [После выбора появляется фидбек:]  │
│  ✓ Точно в цель! 47 дней с этим тегом│ ← плавный reveal снизу
└─────────────────────────────────────┘
```

- **Интерактив и состояния кнопок:**
  - Покой: `bg-surface-container-lowest shadow-subtle active:scale-[0.98]`.
  - После тапа (выбор фиксируется, повторные клики блокируются):
    - **Верный вариант:** плавно расширяется (`scale-[1.02]`), получает фон `bg-mood-rad-container`, рамку `border-mood-rad`, текст `text-on-mood-rad-container`, справа выезжает счётчик `47 дн.` и галочка `check_circle`.
    - **Ошибочный выбор пользователя:** мягкая рамка `border-outline`, текст без агрессивного красного (в Moodila не наказываем пользователя!), подпись *«Близко!»* / *«А вот и фаворит»*.
    - **Остальные неверные:** `opacity-40 scale-[0.98]`.
  - **Haptics:** `haptics.success()` при верном ответе, `haptics.impact()` при промахе.
  - **Кнопка «Пропустить»:** внизу слева маленькая текстовая кнопка `label-sm opacity-60`, если пользователь не хочет нажимать.

---

### Слайд 5 (`EvolutionSlide`): «Главы года (Эволюция настроения)»
*Референс Spotify 2026:* **Music Evolution + Topographic Terrain** — год как маршрут через 3–4 сезонных ландшафта.
*Формула фона:* **Formula D (Seasonal Strata)** — мягкий вертикальный градиент из цветов настроения сезонов.
*Длительность:* `9.0s`.

```text
┌─────────────────────────────────────┐
│  05 · ГЛАВЫ ГОДА                    │
│  Как менялся твой ландшафт          │  ← font-display headline-xl
│                                     │
│  ╭───────────────────────────────╮  │
│  │     ~~~  SVG-кривая года ~~~  │  │  ← Плавная безье-кривая настроения
│  │   ●       ●        ●       ●  │  │    с 3–4 узлами сезонов (pathDraw)
│  ╰───────────────────────────────╯  │
│                                     │
│  ┌───────────────────────────────┐  │  ← 3–4 компактные строки-главы
│  │ ❄️ ЗИМА · 3.6                 │  │    (динамически 2–4 в зависимости
│  │ Тихий фокус         #Спокойств│  │     от доступных сезонов)
│  ├───────────────────────────────┤  │
│  │ 🌱 ВЕСНА · 4.1                │  │
│  │ Время роста         #Мотивация│  │
│  ├───────────────────────────────┤  │
│  │ ☀️ ЛЕТО · 4.5                 │  │
│  │ На полную           #Счастье  │  │
│  ├───────────────────────────────┤  │
│  │ 🍂 ОСЕНЬ · 3.8                │  │
│  │ Перезагрузка        #Отдых    │  │
│  └───────────────────────────────┘  │
└─────────────────────────────────────┘
```

- **Визуальные детали:**
  - Сверху — полноширинный SVG-график (`h-24`) с гладкой кубической кривой Безье, градиентной заливкой под линией (`opacity 0.18 → 0`) и точками-узлами, окрашенными в `mood-*` каждого сезона.
  - Карточка глав ниже — единый сгруппированный контейнер `rounded-lg bg-surface-container-lowest/90 backdrop-blur-sm border border-outline-variant/20 divide-y divide-outline-variant/15`.
  - Каждая строка: слева иконка сезона + название главы (`font-display font-semibold text-headline-sm`), справа чип топ-тега и бейдж среднего `mood` (`tabular-nums`).
- **Анимация:** `0ms–900ms` рисуется SVG-кривая, затем строки сезонов появляются сверху вниз по `120ms`.

---

### Слайд 6 (`TagsSlide`): «Топ-5 тегов и Главный ресурс»
*Референс Spotify 2026:* **Top 5 Genres / Ranked List** — дерзкий ранжированный список с пропорциональными полосами + выделенный «бустер» внизу.
*Формула фона:* **Formula A (Editorial Paper)**.
*Длительность:* `8.5s`.

```text
┌─────────────────────────────────────┐
│  06 · ТВОИ ГЛАВНЫЕ ТЕГИ             │
│  Слова, которыми звучал год         │  ← font-display headline-xl
│                                     │
│  01  🌿 Спокойствие         47 дн.  │  ← #1 крупнее (headline-md),
│      █████████████████████          │    заливка bg-primary
│  02  ☕ Отдых               34 дн.  │
│      ███████████████                │  ← бары пропорциональны #1
│  03  ⚡ Мотивация           29 дн.  │    rounded-full h-2
│      ████████████                   │
│  04  🎯 Фокус               22 дн.  │
│      █████████                      │
│  05  🙏 Благодарность       18 дн.  │
│      ███████                        │
│                                     │
│  ┌──────────────┐ ┌──────────────┐  │  ← 2 акцентные мини-карточки внизу:
│  │ ✦ ЗАРЯЖАЛО   │ │ ✦ ДЕНЬ СИЛЫ  │  │    1) Тег-бустер (highest avg mood)
│  │ Благодарность│ │ Суббота      │  │    2) Лучший день недели
│  │ ср. 4.7 / 5  │ │ ср. 4.4 / 5  │  │    (скрываются, если данных нет)
│  └──────────────┘ └──────────────┘  │
└─────────────────────────────────────┘
```

- **Анимация:**
  - Строки 1–5 выезжают слева (`translateX(-16px) → 0`, stagger `90ms`), бары заполняются `scaleX(0→1)` за `650ms`.
  - Нижние карточки «Заряжало» (`bg-mood-rad-container/70`) и «День силы» (`bg-tertiary-container/70`) всплывают на `650ms`.

---

### Слайд 7 (`ArchetypeSlide`): «Твой клуб / Архетип дневника»
*Идея механики (нестрогий ориентир):* коллекционный герб/медальон по центру + подроль — **категория полностью наша:** 8 архетипов ведения дневника Moodila (без «Listening Place»).
*Формула фона:* **Formula B (Tinted Sanctuary)** с уникальным узором изолиний под архетип.
*Длительность:* `8.5s`.

```text
┌─────────────────────────────────────┐
│  07 · ТВОЙ АРХЕТИП ДНЕВНИКА         │
│                                     │
│           ╭───────────╮             │
│         ╭─┤   [SVG]   ├─╮           │  ← Центральный медальон (128×128px):
│         │ │  Ботан./  │ │           │    уникальный inline SVG-символ
│         ╰─┤  геометр. ├─╯           │    в двойном тонком кольце
│           ╰───────────╯             │    с мягким ореолом
│                                     │
│         Тихая гавань                │  ← font-display italic text-[36px] text-center
│                                     │
│     [ Роль: Архивариус ]            │  ← контрастная пилюля (bg-primary text-on-primary)
│                                     │
│  Твоё настроение шло удивительно    │  ← body-md text-center text-on-surface-variant
│  ровно — ты умеешь находить опору   │    max-w-[290px] mx-auto
│  даже в насыщенные дни.             │
└─────────────────────────────────────┘
```

#### Визуальные эмблемы (Inline SVG `64×64`, stroke `1.75px`, единый редакционный стиль)
Никаких сторонних растровых картинок — каждый из 8 архетипов из `wrapped_plan_IN_PROGRESS.md` получает свой чистый геометрическо-ботанический SVG-герб и оттенок ореола:
1. **Тихая гавань** — стилизованная бухта / 3 спокойные концентрические волны + маяк (`mood-rad`)
2. **Американские горки** — выразительная синусоида с двумя пиками и звёздочкой (`mood-bad`)
3. **Ночной летописец** — полумесяц в кольце созвездия (`secondary`)
4. **Утренний настрой** — восходящее полусолнце над линией горизонта (`tertiary`)
5. **Голос момента** — 5 гармонических вертикальных волн звука в круге (`primary`)
6. **Визуальный архив** — рамка видоискателя / диафрагма камеры (`mood-good`)
7. **Глубокий автор** — стилизованное перо / раскрытые страницы (`primary`)
8. **Стойкий исследователь** — роза ветров / компас (`secondary`)

- **Анимация:** `0ms` ореол и кольцо вращаются медленно (`40s linear infinite`), `150ms` медальон входит через `.wrapped-stamp-in`, `350ms` название `font-display`, `520ms` пилюля роли и описание + `haptics.impact()`.

---

### Слайд 8 (`OpennessSlide`): «Твой стиль открытости»
*Референс Spotify 2026 (`layout-only`):* [09-sound-status-reveal.jpg](wrapped-references/09-sound-status-reveal.jpg) — чистая воздушная композиция: надзаголовок, крупный статус, центральный объект, короткое пояснение в 2–3 строки. *(Никакого 3D-хрома и кислотных бликов со скрина — только спокойные плоские SVG-эмблемы `DESIGN.md`!)*
*Формула фона:* **Formula D** (мягкий градиент `primary-container` → `secondary-container`).
*Длительность:* `7.5s`.

```text
┌─────────────────────────────────────┐
│  08 · ТВОЙ СТИЛЬ ОТКРЫТОСТИ         │
│                                     │
│  В 2026 ты был(а) в статусе         │  ← body-md text-on-surface-variant
│                                     │
│  ┌───────────────────────────────┐  │
│  │         ╭─────────╮           │  │  ← Большая карточка-значок статуса
│  │         │  [SVG]  │           │  │    (rounded-xxl bg-surface-container-lowest
│  │         ╰─────────╯           │  │     p-6 shadow-floating)
│  │                               │  │
│  │      «Открытая книга»         │  │  ← font-display text-[30px] text-center
│  │                               │  │
│  │  84% записей ты разделил(а)   │  │  ← body-sm text-on-surface-variant
│  │  с близкими друзьями          │  │
│  │                               │  │
│  │  ┌───────────┬───────────┐    │  │  ← 2 компактных счётчика-подтверждения:
│  │  │ 84%       │ «Выслушай»│    │  │    доля открытых/скрытых + частый
│  │  │ в ленте   │ частый    │    │  │    support_preference (если задан)
│  │  └───────────┴───────────┘    │  │
│  └───────────────────────────────┘  │
└─────────────────────────────────────┘
```

- **Шармы (Inline SVG):**
  - *Открытая книга* — раскрытая книга с мягкими лучами
  - *Тайный дневник* — изящный замочек/ключик в венке
  - *Просто выслушай* — наушники / две мягкие волны диалога
  - *Сам себе опора* — стилизованная колонна / равновесные камни
  - *Круг доверия* — два переплетённых кольца

---

### Слайд 9 (`SocialSlide`): «Круг поддержки» *(только если `social.available === true`)*
*Референс Spotify 2026:* **Top Artist Trading Cards** — главная коллекционная фишка 2026! Карточка формата `5:7` с 3D-наклоном, «фольгированным» перламутровым бликом и очками поддержки.
*Формула фона:* **Formula C (Editorial Inverse)** *(при `gentle_tone`: Formula A)*.
*Длительность:* `9.0s`.

```text
┌─────────────────────────────────────┐
│  09 · КРУГ ПОДДЕРЖКИ                │
│                                     │
│     ╔═════════════════════════╗     │  ← COLLECTIBLE TRADING CARD (5:7)
│     ║ ✦ ГЛАВНЫЙ ЛУЧИК   #2026 ║     │    rounded-[26px], двойная тонкая
│     ║                         ║     │    «фольгированная» рамка,
│     ║       ╭─────────╮       ║     │    3D-наклон за пальцем/курсором
│     ║       │ Аватар  │       ║     │    + перламутровый блик
│     ║       │  76px   │       ║     │
│     ║       ╰─────────╯       ║     │
│     ║     Алина Смирнова      ║     │  ← font-display text-[22px]
│     ║       @alina            ║     │  ← label-sm opacity-65
│     ║ ─────────────────────── ║     │
│     ║  42 реакции · 14 комм.  ║     │  ← стат-сетка как в Trading Card
│     ║  Сила поддержки: 920    ║     │  ← прогресс-бар «индекса тепла»
│     ╚═════════════════════════╝     │
│                                     │
│  ┌───────────────────────────────┐  │  ← Нижняя полоса собственной щедрости:
│  │ Твой жест года: ❤️ (64 раза)  │  │    ReactionIcon + баланс отдал/получил
│  │ +3 новых друга в 2026         │  │    + новые друзья (если > 0)
│  └───────────────────────────────┘  │
└─────────────────────────────────────┘
```

- **Интерактивность Trading Card (`data-interactive="true"`):**
  - На мобильных: при плавном касании/перемещении пальца по карточке (`onPointerMove`) она наклоняется на `±7deg` и переливается тёплым перламутровым градиентом (`--glare-x`, `--glare-y`).
  - На десктопе: реагирует на движение мыши.
  - **Тап по карточке** (если есть отдельный «Главный собеседник» != «Главный лучик»): 3D-переворот (`rotateY(180deg)`, `600ms var(--wrapped-ease-fluid)`) показывает оборотную сторону с «Главным собеседником» и разбивкой реакций! Под карточкой появляется микро-подсказка `↻ Нажми, чтобы перевернуть`.
- **Edge case:** если у пользователя нет аватара друга — используется стандартный инициалы-кружок в стиле Moodila (`bg-primary-container text-on-primary-container`). Если друг один и тот же и по лайкам, и по комментариям — переворот не нужен, показываем обе цифры сразу на лицевой стороне.

---

### Слайд 10 (`BookSlide`): «Твой год как книга»
*Референс Spotify 2026:* **Your Year as a Book** — предметная обложка книги, идеально подходящая под литературный бренд Moodila.
*Формула фона:* **Formula B (Tinted Sanctuary)**.
*Длительность:* `8.5s`.

```text
┌─────────────────────────────────────┐
│  10 · ТВОЙ ГОД КАК КНИГА            │
│                                     │
│      ┌──┬───────────────────────┐   │  ← РЕАЛИСТИЧНАЯ ОБЛОЖКА КНИГИ
│      │  │ MOODILA PRESS · 2026  │   │    aspect-[3/4], w-[250px]..[275px]
│      │  │ ───────────────────── │   │    rounded-r-[18px] rounded-l-[5px]
│      │к │                       │   │    shadow-modal
│      │о │   184 дня между       │   │  ← левая полоса 16px = рельефный корешок
│      │р │   «Спокойствием»      │   │    (градиент тени + тонкий сгиб)
│      │е │   и «Мотивацией»      │   │  ← font-display text-[24px] leading-snug
│      │ш │                       │   │
│      │о │    ╭────────────╮     │   │  ← минималистичный топографический
│      │к │    │ ~~~topo~~~ │     │   │    медальон на обложке
│      │  │    ╰────────────╯     │   │
│      │  │                       │   │
│      │  │ Издание #1 · 184 стр. │   │  ← overline внизу обложки
│      └──┴───────────────────────┘   │
│                  ▼ (лента-закладка) │  ← декоративный флажок-закладка снизу
│                                     │
│  ~14 280 слов · жанр «Тёплая проза» │  ← подпись под книгой
└─────────────────────────────────────┘
```

- **Материалы обложки (Тканевый переплёт):**
  - Поверхность обложки окрашивается в глубокий благородный тон доминирующего настроения года (в Light и Dark тема книги остаётся богатой и контрастной — напр. глубокий хвойный для `rad`, оливковый для `good`, тёплый янтарь для `meh`, терракота для `bad`, бордово-розовый/сливовый `primary` для `awful` или `gentle_tone`).
  - Текст на обложке — тёплый кремовый (`#F8F5EE`) с лёгким `text-shadow: 0 1px 0 rgba(0,0,0,0.22)` (эффект тиснения).
  - Справа от обложки — имитация блока бумажных страниц (`border-r-[4px] border-double border-surface-container-lowest/70`).
- **Анимация:** книга появляется с лёгким 3D-разворотом (`rotateY(-14deg) scale(0.94) → rotateY(0) scale(1)`, `700ms`), затем по обложке однократно проходит мягкий диагональный световой блик (`bookSheen`, `1.2s`).

---

### Слайд 11 (`ReceiptSlide`): «Чек года»
*Нестрогий ориентир компоновки (`layout-only`):* [04-receipts-pr.jpg](wrapped-references/04-receipts-pr.jpg) — идея шапки с периодом года, компактного **12-месячного графика вертикальных скруглённых пилюль** и ровной таблицы, переосмысленная в эстетике архивного бумажного дневникового чека Moodila.
*Формула фона:* **Formula A (Editorial Paper)** с тёплым затемнением вокруг бумажной ленты для объёма.
*Длительность:* **Пауза автопроигрывания (или `12s` с автопаузой при скролле)**, чтобы пользователь спокойно пролистал все 12 месяцев.

```text
┌─────────────────────────────────────┐
│  11 · ЧЕК ГОДА                      │
│                                     │
│   /\/\/\/\/\/\/\/\/\/\/\/\/\/\/\    │  ← SVG-зубцы верхнего отрыва
│  ┌───────────────────────────────┐  │  ← Бумажная лента (data-scrollable="true")
│  │      MOODILA JOURNAL CO.      │  │    bg-surface-container-lowest (light)
│  │    1 ЯНВАРЯ — 31 ДЕКАБРЯ 2026 │  │    bg-surface-container (dark)
│  │  - - - - - - - - - - - - - -  │  │    max-h-[62dvh] overflow-y-auto
│  │             31                │  │  ← 12-МЕСЯЧНЫЕ PILL-БАРЫ (как в 04-receipts):
│  │         ▄   █     ▄   ▄       │  │    скруглённые вертикальные пилюли (Я–Д),
│  │   ▄ ▄ ▄ █ ▄ █ ▄ ▄ █ ▄ █ ▄     │  │    высота = кол-во дней, цвет = mood месяца,
│  │             МАЙ               │  │    пиковый месяц выделен и подписан
│  │  - - - - - - - - - - - - - -  │  │
│  │  МЕСЯЦ        ДНИ  СР.  ТЕГ   │  │    font-mono / tabular-nums
│  │  ───────────────────────────  │  │
│  │  ЯНВ          14   3.9  Спокой│  │  ← цветная точка mood + 4 колонки
│  │  ФЕВ          12   3.5  Отдых │  │
│  │  МАР          18   4.1  Фокус │  │
│  │  ... (все 12 месяцев;         │  │
│  │   пустые показаны тихим «—»)  │  │
│  │  ДЕК          19   4.3  Уют   │  │
│  │  - - - - - - - - - - - - - -  │  │
│  │  ИТОГО ДНЕЙ              184  │  │  ← bold summary rows
│  │  СРЕДНЕЕ НАСТРОЕНИЕ      4.1  │  │
│  │  ГЛАВНЫЙ АРХЕТИП  ТИХ.ГАВАНЬ  │  │
│  │                               │  │
│  │  ║▌█║▌║█║▌█║║▌█║▌║█║▌█║▌║█║   │  │  ← «Штрих-код настроения»
│  │    СПАСИБО ЗА ЧЕСТНОСТЬ       │  │
│  └───────────────────────────────┘  │
│   \/\/\/\/\/\/\/\/\/\/\/\/\/\/\/    │  ← SVG-зубцы нижнего отрыва
└─────────────────────────────────────┘
```

- **Фирменная деталь Moodila:** штрих-код внизу чека — не случайный декор, а реальная микро-визуализация 12 месяцев года (толщина и цвет/прозрачность линий отражают количество записей и настроение каждого месяца).
- **Анимация:** `.wrapped-receipt-print` (`780ms`, эффект выезда ленты из «принтера» сверху), затем строки месяцев проявляются каскадом по `30ms`.

---

### Слайд 12 (`TimeMachineSlide`): «Машина времени» *(только при наличии ≥ 2 лет)*
*Нестрогий ориентир компоновки (`layout-only`):* [05-time-machine-slides.jpg](wrapped-references/05-time-machine-slides.jpg) — берём только идею **интерактивных пилюль переключения лет (`[2024] [2025] [2026]`)** над нижним доком; сами карточки сравнения строим строго под метрики настроения Moodila.
*Формула фона:* **Formula C (Editorial Inverse)** *(при `gentle_tone`: Formula A)*.
*Длительность:* `8.0s` (ставит паузу, если пользователь нажал на пилюлю другого года).

```text
┌─────────────────────────────────────┐
│  12 · МАШИНА ВРЕМЕНИ                │
│  Как изменился твой ритм            │  ← font-display headline-xl
│                                     │
│  ┌───────────────────────────────┐  │  ← Задний слой (выбранный прошлый год):
│  │  2025                         │  │    слегка смещён вверх/назад,
│  │  112 дней · ср. 3.7 · #Отдых  │  │    scale-[0.95] opacity-75
│  └───────────────────────────────┘  │
│             ↓  +0.4 к настроению    │  ← Контрастная дельта-пилюля
│  ┌───────────────────────────────┐  │  ← Передний слой (текущий год):
│  │  2026  ✦ СЕЙЧАС               │  │    яркая карточка с shadow-floating
│  │  184 дня · ср. 4.1            │  │    и 2 дельта-чипами (+72 дня, +0.4)
│  │  Главный тег: 🌿 Спокойствие  │  │
│  └───────────────────────────────┘  │
│                                     │
│  В этом году ты возвращался(ась)    │  ← тёплая 1-строчная сводка
│  к себе на 64% чаще                 │    (бережная формулировка при спаде!)
│                                     │
│        [ 2024 ]  [ 2025 ]  [ 2026 ] │  ← интерактивные пилюли лет (как в 05)
└─────────────────────────────────────┘    data-interactive="true"
```

- **Этика дельты:** если настроение или число записей в новом году **снизилось**, не используем красный «провал» (`error`) — показываем нейтральный спокойный чип `secondary` с формулировкой вроде *«В 2026 было больше тишины — но ты всё равно сохранил(а) 94 дня»*.
- **Анимация:** обе карточки выходят из единой стопки и плавно раздвигаются по вертикали (`560ms`), дельта-пилюля появляется с `.wrapped-stamp-in`.

---

### Слайд 13 (`ShareSlide`): «Итоговая карточка и Экспорт»
*Референс Spotify 2026:* **Wrapped Share Cards** — живой конструктор карточки с мгновенным превью и экспортом.
*Формула фона:* **Formula A (Editorial Paper)**.
*Длительность:* **Пауза автопроигрывания (`autoAdvance: false`)**.

```text
┌─────────────────────────────────────┐
│  13 · СОХРАНИ НА ПАМЯТЬ             │
│                                     │
│      ┌───────────────────────┐      │  ← Живой <canvas> или масштабированное
│      │                       │      │    превью выбранного шаблона
│      │   [ Превью карточки ] │      │    (реагирует на переключения мгновенно)
│      │     9:16  или  4:5    │      │    rounded-lg shadow-floating
│      │                       │      │
│      └───────────────────────┘      │
│                                     │
│  [ Итог ]  [ Книга ]  [ Чек ]       │  ← 3 сегментные пилюли шаблонов
│                                     │
│  [9:16 Stories | 4:5 Пост]          │  ← переключатель формата
│  [🔒 Приватный режим: Выкл / Вкл ]  │  ← тумблер скрытия тегов и имён друзей
│                                     │
│  ┌───────────────────────┐ ┌─────┐  │
│  │ ↗ Поделиться карточкой│ │  ⊞  │  │  ← Primary CTA (Web Share / Download)
│  └───────────────────────┘ └─────┘  │    + кнопка перехода в Wrapped Hub
└─────────────────────────────────────┘
```

- Все контролы имеют `data-interactive="true"` и `min-h-[44px]`.
- При переключении «Приватный режим» на превью плавно (fade `180ms`) скрываются конкретные теги и имена друзей — остаются только цифры года, распределение настроения, архетип и градиент.

---

## 6. Спецификация Canvas-экспорта (`frontend/src/utils/wrappedCanvas.js`)

Экспорт выполняется на чистом **HTML5 2D Canvas** без `html2canvas` / `dom-to-image` (исключает баги iOS Safari PWA, CORS с аватарами и мыльные шрифты).

### 6.1. Технические требования рендера
- **Размеры выходного PNG:**
  - `stories`: `1080 × 1920 px` (9:16)
  - `post`: `1080 × 1350 px` (4:5)
- **Шрифты:** перед отрисовкой обязательно `await document.fonts.ready`. Используем загруженные `"Newsreader"` (display), `"Plus Jakarta Sans"` / `"Manrope"` (sans) и `"ui-monospace"` (receipt).
- **Считывание текущей темы:** `readThemePalette()` читает CSS-переменные `getComputedStyle(document.documentElement)` (`--color-background`, `--color-surface-container-lowest`, `--color-on-surface`, `--color-on-surface-variant`, `--color-primary`, `--color-mood-*`), поэтому PNG автоматически соответствует активной теме пользователя (включая тёмную, сакуру, новогоднюю и т.д.).
- **Общие слои каждого шаблона (снизу вверх):**
  1. Базовая заливка `background` + 2 мягких радиальных градиента в цвете доминирующего настроения.
  2. Процедурные **топографические контуры** (6 сглаженных замкнутых кривых `bezierCurveTo` с прозрачностью `0.12–0.18`).
  3. Тонкий процедурный **бумажный шум** (однократно генерируемый offscreen-тайл `128×128`, `globalAlpha = 0.03`, `createPattern`).
  4. Контент шаблона (внутри безопасных отступов `px = 88px`, `py = 120px` для 9:16 и `py = 88px` для 4:5).
  5. Ненавязчивый футер-колофон: `MOODILA · WRAPPED {year}` + домен/метка.

### 6.2. Композиция 3 шаблонов PNG

*Нестрогий ориентир сетки (`layout-only`):* [02-topography-motion.jpg](wrapped-references/02-topography-motion.jpg) (баланс 2 зон в 9:16) и [07-ranked-share-card-4x5.png](wrapped-references/07-ranked-share-card-4x5.png) (ритм 4:5). **Строго наши категории Moodila и цвета активной темы (`DESIGN.md`), без копирования 1-в-1 и без неоновых переливов!**

1. **Шаблон 1: «Итог + Архетип» (`summary`)** *(ориентир 2-зонного баланса из `02-topography-motion.jpg`)*
   - **Верхняя зона (~44% высоты):** мягкий тонированный топографический блок с центральной круглой эмблемой Архетипа (векторно нарисованной на Canvas) + надпись `Твой {year} в Moodila` (`Newsreader`).
   - **Нижняя зона (~56% высоты):** чистая 2-колоночная типографическая сетка на базовом фоне темы (`background`):
     - *Левая колонка:* `Топ тегов` (список `1..5` при `privacyMode === false`, либо 5-сегментная полоса распределения настроения при `privacyMode === true`) + крупная цифра **«Дней в дневнике: 184»**.
     - *Правая колонка:* `Архетип` (**«Тихая гавань»** + подроль) + **«Серия года: 28 дн.»** + **«Среднее настроение: 4.1»**.
   - **Футер:** тонкая строка `Moodila` слева и `MOODILA WRAPPED 2026` справа.
2. **Шаблон 2: «Книга года» (`book`)**
   - По центру холста рисуется крупная твёрдая обложка книги (`680 × 900px` для 9:16, `620 × 800px` для 4:5) с реалистичным корешком слева, тенью, лентой-закладкой, топографическим медальон-узором и многострочным переносом заголовка `Newsreader` (при `privacyMode === true` в заголовке теги заменяются на нейтральный заголовок по настроению и числу дней).
   - Под книгой — число страниц (записей) и объём слов.
3. **Шаблон 3: «Чек по месяцам» (`receipt`)**
   - По центру — бумажный чек шириной `820px` с нарисованными зубцами сверху и снизу (`lineTo` зигзаг), 12 строками месяцев (`ЯНВ–ДЕК`: кол-во дней, точка цвета настроения, средний балл; колонка тегов скрывается при `privacyMode === true`), итоговой секцией и реальным «штрих-кодом настроения» внизу.

---

## 7. Структура файлов и чек-лист для реализации

Согласовано с [docs/wrapped_plan_IN_PROGRESS.md](wrapped_plan_IN_PROGRESS.md) (Шаг 5):

```text
frontend/src/
├── pages/
│   └── Wrapped.jsx                        # Загрузка данных, режим story/hub, клавиатура, safe-area
├── components/wrapped/
│   ├── wrapped.css                        # Токены, 9 @keyframes, topo/receipt/foil утилиты, reduced-motion
│   ├── WrappedStoryPlayer.jsx             # Прогресс-бар, хром, жесты (vertical swipe + tap + hold), BottomDock
│   ├── WrappedHub.jsx                     # Bento Grid всех карточек + селектор года
│   ├── WrappedPromoBanner.jsx             # Баннер-приглашение для Home.jsx
│   ├── WrappedStatsArchive.jsx            # Блок выбора года для Stats.jsx
│   ├── WrappedBackdrop.jsx                # Слой топографических SVG-контуров + дышащие orbs + бумажное зерно
│   ├── WrappedEmblems.jsx                 # Inline SVG-эмблемы для 8 архетипов и 5 статусов открытости
│   ├── useCountUp.js                      # Лёгкий RAF-хук анимированного счётчика (уважает reduced-motion)
│   └── slides/
│       ├── OpenerSlide.jsx                # Слайд 0: 2026 Title Curtain
│       ├── IntroSlide.jsx                 # Слайд 1: С чего всё началось
│       ├── NumbersSlide.jsx               # Слайд 2: Год в цифрах
│       ├── StreakSlide.jsx                # Слайд 3: Серия года
│       ├── QuizSlide.jsx                  # Слайд 4: Мини-угадайка
│       ├── EvolutionSlide.jsx             # Слайд 5: Главы года (сезоны)
│       ├── TagsSlide.jsx                  # Слайд 6: Топ-5 тегов и ресурс
│       ├── ArchetypeSlide.jsx             # Слайд 7: Архетип / Клуб
│       ├── OpennessSlide.jsx              # Слайд 8: Стиль открытости
│       ├── SocialSlide.jsx                # Слайд 9: Trading Card друга + реакции
│       ├── BookSlide.jsx                  # Слайд 10: Твой год как книга
│       ├── ReceiptSlide.jsx               # Слайд 11: Чек года (12 месяцев)
│       ├── TimeMachineSlide.jsx           # Слайд 12: Машина времени
│       ├── ShareSlide.jsx                 # Слайд 13: Конструктор и экспорт PNG
│       └── InsufficientDataView.jsx       # Экран прогресса для 0–4 записей
└── utils/
    ├── wrappedCanvas.js                   # Генератор PNG 1080×1920 и 1080×1350 (3 шаблона)
    └── wrappedCanvas.test.js              # Node-тесты хелперов переноса строк, приватности и маппинга
```

### Жёсткие правила контроля качества (Anti-Slop Guardrails)

0. **Не копировать Spotify 1-в-1 и не заносить его категории:** скриншоты в `docs/wrapped-references/` — это **нестрогое вдохновение по композиции и воздуху**, а не макет для клонирования. Категории берутся **только** из [wrapped_plan_IN_PROGRESS.md](wrapped_plan_IN_PROGRESS.md) (никаких *Audio Twin, Listening Age, Listening Place, Top Artists/Songs/Albums/Podcasts, Minutes Listened*).
1. **Никакого кислотного неона и чистого `#000000`:** все фоны и акценты идут только через CSS-токены `DESIGN.md` / `index.css` — проверять визуально минимум в 4 темах: `light`, `dark`, `new-year-light`, `new-year-dark`.
2. **Высотный бюджет iPhone SE (`375×667`):** ни один слайд Story Player (кроме скроллируемого внутри чека) не должен обрезаться или требовать скролла страницы. Используйте `clamp()` для крупных цифр и компактный режим при `@media (max-height: 700px)`.
3. **Тач-таргеты ≥ 44×44px** на всех кнопках управления, вариантах квиза, переключателях шаблонов и карточках Hub.
4. **Кириллица без поломок:** проверяйте длинные русские теги (*«Умиротворение»*, *«Благодарность»*, *«Неуверенность»*), длинные имена друзей и плюрализацию через `formatPlural` из [frontend/src/utils/moods.js](../frontend/src/utils/moods.js).
5. **Чистая производительность на мобильных:** анимировать только `transform`, `opacity`, `clip-path`, `stroke-dashoffset`. Не добавлять `backdrop-filter` на движущиеся элементы и не анимировать `filter: blur(...)` в `@keyframes`.
6. **Этика превыше эффекта:** при `gentle_tone === true` — спокойные цвета, медленная кинетика, никаких конфетти и агрессивных красных дельт; чувствительные теги из denylist никогда не появляются ни на одном слайде и ни в одном PNG-шаблоне.
7. **Полная поддержка `prefers-reduced-motion`:** статичный фон, мгновенные счётчики, плавные fade-переходы `150ms`, ручное листание без навязанного автотаймера.
