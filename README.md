# Скопје Резервации — Ресторани и Театри (со AI пребарување и AI резервација)

Веб апликација за пребарување и резервација на демо ресторани и театри во Скопје со поддршка за македонски јазик (текст и глас `mk-MK`).

## Структура на проектот

- `backend/` — Node.js + Express API (комуникација со Supabase Postgres и OpenAI-компатибилен LiteLLM proxy).
- `frontend/` — React + Vite + Tailwind CSS (комуницира исклучиво со backend преку `VITE_API_URL`).
- `backend/schema.sql` — Supabase табели (`places`, `reservations`).
- `backend/seed.sql` — 15 демо места во Скопје (10 ресторани и 5 театри, означени како демо).
- `PLAN.md` — краток преглед на страници, API рути и табели.

---

## 1. Поставување на базата (Supabase)

1. Отворете го вашиот проект во Supabase и одете во **SQL Editor**.
2. Прво извршете ја содржината од `backend/schema.sql`.
3. Потоа извршете ја содржината од `backend/seed.sql` за да се внесат 15-те демо места во Скопје.

---

## 2. Локално стартување

### Пред да почнете

Копирајте ги `.env.example` фајловите во `.env` и пополнете ги вашите клучеви (не ги споделувајте `.env` фајловите):

- `backend/.env.example` -> `backend/.env`
- `frontend/.env.example` -> `frontend/.env`

### Backend

```bash
cd backend
npm install
npm run dev
```

Backend-от стандардно слуша на `PORT=3001` (или `process.env.PORT`).

### Frontend

Во нов терминал:

```bash
cd frontend
npm install
npm run dev
```

Отворете го адресираниот локален URL (стандардно `http://localhost:5173`).

---

## 3. Тестирање на AI пребарувањето и AI резервацијата

1. На почетната страница, во делот **AI пребарување**, внесете:
   - `маса за 4 вечерва до 1500 ден, италијанско`
   - Или кликнете **Микрофон** (во Chrome/Edge) и кажете на македонски — текстот се појавува во полето за да можете да го исправите пред притискање **AI Пребарај**.
2. Backend-от го праќа текстот на `POST /api/ai/search`, добива JSON филтри `{type, people, max_price, price_level, max_distance_km, cuisine}`, ги пополнува филтрите на страницата и ги прикажува соодветните места.
3. За **AI резервација**, внесете:
   - `резервирај за 3 во Стара Куќа утре во 20ч на име Марко`
   - Бидејќи недостига телефон, асистентот ќе постави прашање. Откако ќе го внесете телефонот (пр. `070123456`), ќе се прикаже **екран за потврда** пред да се зачува резервацијата со статус `pending`.
4. Можете да тестирате и директно преку `curl` кон backend-от:

```bash
curl -X POST http://localhost:3001/api/ai/search \
  -H "Content-Type: application/json" \
  -d '{"query":"маса за 4 вечерва до 1500 ден, италијанско"}'
```

---

## 4. Deployment на Render

### A. Backend (Render Web Service)

- **Service Type**: Web Service
- **Root Directory**: `backend`
- **Build Command**: `npm install`
- **Start Command**: `npm start`
- **Environment Variables** (во Render Dashboard -> Environment):
  - `SUPABASE_URL` — вашиот Supabase Project URL
  - `SUPABASE_SERVICE_KEY` — вашиот Supabase `service_role` клуч
  - `LLM_BASE_URL` — URL на LiteLLM proxy-то (без `/chat/completions`, пр. `https://your-litellm-proxy/v1`)
  - `LLM_API_KEY` — API клучот за LiteLLM proxy
  - `LLM_MODEL` — име на моделот (стандардно `qwen4-2`)
  - *(Забелешка: `PORT` го поставува Render автоматски.)*

### B. Frontend (Render Static Site)

- **Service Type**: Static Site
- **Root Directory**: `frontend`
- **Build Command**: `npm run build`
- **Publish Directory**: `dist`
- **Environment Variables**:
  - `VITE_API_URL` — јавниот URL на вашиот Render Backend Web Service (пр. `https://skopje-reservations-api.onrender.com`, без коса црта на крај)
- Забелешка: `frontend/public/_redirects` содржи `/* /index.html 200` за директно отворање на `/partner` рутата.
