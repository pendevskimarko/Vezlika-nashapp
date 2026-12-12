# PLAN.md — Скопје Резервации (AI Ресторани и Театри)

Краток архитектонски план за веб-апликација за пребарување и резервација на ресторани и театри во Скопје.

## 1. Страници (Frontend — React + Vite + Tailwind)

1. **Почетна / Пребарување и Резервација (`/`)**:
   - **AI Пребарување** (текст + Web Speech API микрофон `mk-MK` со приказ на транскрипцијата за корекција).
   - **AI Резервација** (природен јазик -> екран за прашања ако нешто недостига -> екран за потврда -> креирање со статус `pending`).
   - **Обични филтри**: тип (`сите` / `храна` / `театар`), буџет (`€`, `€€`, `€€€` и макс. цена по лице во МКД), растојание од корисникот (Browser Geolocation + Haversine слајдер во км), број на луѓе (капацитет >= број).
   - **Листа на места** (картички со демо ознака, растојание, цена, капацитет) и модал за **Рачна резервација**.
2. **Портал за места (`/partner`)**:
   - Преглед на сите резервации (филтрирање по место/статус) без логин.
   - Копчиња **Потврди** (`confirmed`) и **Одбиј** (`rejected`) за секоја резервација.

## 2. API Рути (Backend — Node.js + Express)

- `GET /health` — проверка на статус на серверот.
- `GET /api/places` — листа на места со филтри (`type`, `price_level`, `max_price`, `people`, `cuisine`, `lat`, `lng`, `max_distance_km`).
- `POST /api/reservations` — креирање на нова резервација (иницијален статус `"pending"`).
- `GET /api/reservations` — листа на резервации (опционално по `place_id` или `status`), вклучувајќи податоци за местото.
- `PATCH /api/reservations/:id` — промена на статус на резервација (`confirmed` или `rejected`).
- `POST /api/ai/search` — парсира македонски текст преку OpenAI-компатибилен LiteLLM proxy во JSON филтри `{type, people, max_price, price_level, max_distance_km, cuisine}` и враќа усогласени места + филтри.
- `POST /api/ai/reserve` — парсира македонски текст за резервација во `{place_name, date_time, people, name, phone}`, го наоѓа местото во базата; враќа прашање ако нешто недостига или подготвена потврда пред зачувување.

## 3. База на податоци (Supabase Postgres)

- **`places`**: `id`, `name`, `type` (`restaurant` | `theater`), `cuisine`, `price_level` (`€` | `€€` | `€€€`), `avg_price` (МКД), `lat`, `lng`, `address`, `capacity`, `image_url`.
- **`reservations`**: `id`, `place_id` (FK -> `places.id`), `date_time`, `people`, `name`, `phone`, `status` (`pending` | `confirmed` | `rejected`), `created_at`.
