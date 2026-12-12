import { useCallback, useEffect, useRef, useState } from 'react';
import { aiSearch, fetchPlaces } from './api.js';
import AiReserveBox from './components/AiReserveBox.jsx';
import PartnerPage from './components/PartnerPage.jsx';
import ReservationModal from './components/ReservationModal.jsx';
import SpeechMicButton from './components/SpeechMicButton.jsx';

const INITIAL_FILTERS = {
  type: '',
  price_level: '',
  max_price: '',
  people: '',
  max_distance_km: '',
  cuisine: ''
};

function PlaceImage({ src, alt, type }) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div className="h-44 w-full bg-gradient-to-br from-slate-800 to-indigo-900 flex items-center justify-center text-white/80 text-sm font-medium">
        {type === 'theater' ? '🎭 Театар во Скопје (Демо)' : '🍽️ Ресторан во Скопје (Демо)'}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      onError={() => setFailed(true)}
      className="h-44 w-full object-cover"
    />
  );
}

export default function App() {
  const [page, setPage] = useState(() =>
    window.location.pathname.startsWith('/partner') ? 'partner' : 'explore'
  );

  const [places, setPlaces] = useState([]);
  const [loadingPlaces, setLoadingPlaces] = useState(true);
  const [placesError, setPlacesError] = useState('');

  const [filters, setFilters] = useState(INITIAL_FILTERS);
  const [coords, setCoords] = useState(null);
  const [geoStatus, setGeoStatus] = useState('');

  // AI Search state
  const [aiQuery, setAiQuery] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiMessage, setAiMessage] = useState('');
  const [aiError, setAiError] = useState('');

  // Manual Reservation Modal state
  const [selectedPlace, setSelectedPlace] = useState(null);
  const [manualSuccess, setManualSuccess] = useState(null);

  const skipNextFetchRef = useRef(false);

  useEffect(() => {
    const onPopState = () => {
      setPage(window.location.pathname.startsWith('/partner') ? 'partner' : 'explore');
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigateTo = (targetPage) => {
    const nextPath = targetPage === 'partner' ? '/partner' : '/';
    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, '', nextPath);
    }
    setPage(targetPage);
  };

  const loadPlaces = useCallback(async (activeFilters, activeCoords) => {
    setLoadingPlaces(true);
    setPlacesError('');
    try {
      const queryParams = {
        ...activeFilters,
        ...(activeCoords ? { lat: activeCoords.lat, lng: activeCoords.lng } : {})
      };
      const data = await fetchPlaces(queryParams);
      setPlaces(data.places || []);
    } catch (err) {
      setPlacesError(err.message);
    } finally {
      setLoadingPlaces(false);
    }
  }, []);

  useEffect(() => {
    if (page !== 'explore') return;
    if (skipNextFetchRef.current) {
      skipNextFetchRef.current = false;
      return;
    }
    loadPlaces(filters, coords);
  }, [page, filters, coords, loadPlaces]);

  const handleRequestLocation = () => {
    if (!navigator.geolocation) {
      setGeoStatus('Вашиот прелистувач не поддржува геолокација.');
      return;
    }
    setGeoStatus('Се презема локацијата...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const nextCoords = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude
        };
        setCoords(nextCoords);
        setGeoStatus('Локацијата е активна');
      },
      () => {
        setGeoStatus('Нема дозвола за локација. Прикажани се сите растојанија.');
      },
      { enableHighAccuracy: false, timeout: 8000 }
    );
  };

  const handleAiSearchSubmit = async (e) => {
    e.preventDefault();
    if (!aiQuery.trim()) return;

    setAiLoading(true);
    setAiError('');
    setAiMessage('');

    try {
      const data = await aiSearch(aiQuery.trim(), coords);
      const f = data.filters || {};

      skipNextFetchRef.current = true;
      setFilters({
        type: f.type || '',
        price_level: f.price_level || '',
        max_price: f.max_price ? String(f.max_price) : '',
        people: f.people ? String(f.people) : '',
        max_distance_km: f.max_distance_km ? String(f.max_distance_km) : '',
        cuisine: f.cuisine || ''
      });
      setPlaces(data.places || []);
      setAiMessage('AI ги пополни филтрите подолу според вашето барање.');
    } catch (err) {
      setAiError(err.message);
    } finally {
      setAiLoading(false);
    }
  };

  const handleResetFilters = () => {
    setFilters(INITIAL_FILTERS);
    setAiQuery('');
    setAiMessage('');
    setAiError('');
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3">
          <button
            type="button"
            onClick={() => navigateTo('explore')}
            className="text-left"
          >
            <div className="flex items-center gap-2">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-slate-900 text-sm font-bold text-white">
                СК
              </span>
              <div>
                <h1 className="text-base sm:text-lg font-extrabold tracking-tight text-slate-900 leading-tight">
                  Скопје Резервации
                </h1>
                <p className="text-[11px] text-slate-500">
                  Ресторани и театри · Демо апликација
                </p>
              </div>
            </div>
          </button>

          <nav className="flex items-center gap-1.5 rounded-xl bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => navigateTo('explore')}
              className={`rounded-lg px-3 py-1.5 text-xs sm:text-sm font-semibold transition ${
                page === 'explore'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Места и AI
            </button>
            <button
              type="button"
              onClick={() => navigateTo('partner')}
              className={`rounded-lg px-3 py-1.5 text-xs sm:text-sm font-semibold transition ${
                page === 'partner'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              За места (Партнери)
            </button>
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-5 space-y-5">
        {page === 'partner' ? (
          <PartnerPage />
        ) : (
          <>
            {manualSuccess && (
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900 flex items-center justify-between gap-3">
                <div>
                  <strong>Успешно испратена резервација!</strong> Место:{' '}
                  {manualSuccess.places?.name || '—'} · Статус:{' '}
                  <span className="font-semibold">На чекање (pending)</span>.
                </div>
                <button
                  type="button"
                  onClick={() => setManualSuccess(null)}
                  className="text-xs font-semibold underline shrink-0"
                >
                  Затвори
                </button>
              </div>
            )}

            {/* AI Search Box */}
            <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-sm space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base sm:text-lg font-bold text-slate-900">
                    AI пребарување на места во Скопје
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-500">
                    Напишете или кажете на македонски — текстот можете да го исправите пред пребарување.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setAiQuery('маса за 4 вечерва до 1500 ден, италијанско')}
                  className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-200 transition"
                >
                  Пробај пример
                </button>
              </div>

              <form onSubmit={handleAiSearchSubmit} className="flex flex-col sm:flex-row gap-2">
                <div className="flex flex-1 gap-2">
                  <input
                    type="text"
                    value={aiQuery}
                    onChange={(e) => setAiQuery(e.target.value)}
                    placeholder="пр. маса за 4 вечерва до 1500 ден, италијанско"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-200"
                  />
                  <SpeechMicButton
                    onTranscript={(text) => setAiQuery(text)}
                    onError={(msg) => setAiError(msg)}
                    disabled={aiLoading}
                  />
                </div>
                <button
                  type="submit"
                  disabled={aiLoading || !aiQuery.trim()}
                  className="rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50 transition shrink-0"
                >
                  {aiLoading ? 'AI анализира...' : 'AI Пребарај'}
                </button>
              </form>

              {aiMessage && (
                <p className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs sm:text-sm text-emerald-800">
                  {aiMessage}
                </p>
              )}

              {aiError && (
                <p className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-xs sm:text-sm text-rose-700">
                  {aiError}
                </p>
              )}
            </section>

            {/* AI Reservation Box */}
            <AiReserveBox />

            {/* Standard Filters */}
            <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-sm space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm sm:text-base font-bold text-slate-900">
                  Филтри
                </h2>
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="text-xs font-medium text-indigo-600 hover:underline"
                >
                  Исчисти ги сите филтри
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
                {/* Type */}
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1.5">
                    Тип на место
                  </label>
                  <div className="grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1">
                    {[
                      { val: '', label: 'Сите' },
                      { val: 'restaurant', label: 'Храна' },
                      { val: 'theater', label: 'Театар' }
                    ].map((opt) => (
                      <button
                        key={opt.label}
                        type="button"
                        onClick={() => setFilters((f) => ({ ...f, type: opt.val }))}
                        className={`rounded-lg py-1.5 text-xs font-semibold transition ${
                          filters.type === opt.val
                            ? 'bg-white text-slate-900 shadow-sm'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Price level */}
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1.5">
                    Буџет
                  </label>
                  <div className="grid grid-cols-4 gap-1 rounded-xl bg-slate-100 p-1">
                    {['', '€', '€€', '€€€'].map((lvl) => (
                      <button
                        key={lvl || 'all'}
                        type="button"
                        onClick={() => setFilters((f) => ({ ...f, price_level: lvl }))}
                        className={`rounded-lg py-1.5 text-xs font-semibold transition ${
                          filters.price_level === lvl
                            ? 'bg-white text-slate-900 shadow-sm'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {lvl || 'Сите'}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Max Price */}
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1.5">
                    Макс. цена по лице (МКД)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={100}
                    placeholder="пр. 1500"
                    value={filters.max_price}
                    onChange={(e) => setFilters((f) => ({ ...f, max_price: e.target.value }))}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                  />
                </div>

                {/* People */}
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1.5">
                    Број на луѓе
                  </label>
                  <input
                    type="number"
                    min={1}
                    placeholder="пр. 4"
                    value={filters.people}
                    onChange={(e) => setFilters((f) => ({ ...f, people: e.target.value }))}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                  />
                </div>

                {/* Cuisine / Genre */}
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1.5">
                    Кујна / жанр
                  </label>
                  <input
                    type="text"
                    placeholder="пр. италијанска"
                    value={filters.cuisine}
                    onChange={(e) => setFilters((f) => ({ ...f, cuisine: e.target.value }))}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                  />
                </div>
              </div>

              {/* Geolocation + Haversine Distance Slider */}
              <div className="pt-2 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={handleRequestLocation}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    📍 {coords ? 'Освежи моја локација' : 'Користи моја локација'}
                  </button>
                  {geoStatus && (
                    <span className="text-xs text-slate-500">{geoStatus}</span>
                  )}
                </div>

                <div className="flex items-center gap-3 flex-1 sm:max-w-sm">
                  <label className="text-xs font-medium text-slate-600 whitespace-nowrap">
                    Растојание:
                    <span className="ml-1 font-bold text-slate-900">
                      {filters.max_distance_km ? `до ${filters.max_distance_km} км` : 'Сите'}
                    </span>
                  </label>
                  <input
                    type="range"
                    min={0}
                    max={15}
                    step={0.5}
                    disabled={!coords}
                    value={filters.max_distance_km || 0}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setFilters((f) => ({
                        ...f,
                        max_distance_km: val > 0 ? String(val) : ''
                      }));
                    }}
                    className="w-full accent-slate-900 disabled:opacity-40"
                  />
                </div>
              </div>
            </section>

            {/* Places List */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base sm:text-lg font-bold text-slate-900">
                  Места во Скопје ({places.length})
                </h2>
                <span className="text-xs text-slate-500">
                  Сите места се демо податоци
                </span>
              </div>

              {placesError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
                  {placesError}
                </div>
              )}

              {loadingPlaces ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {[1, 2, 3].map((n) => (
                    <div
                      key={n}
                      className="h-72 rounded-2xl border border-slate-200 bg-white animate-pulse"
                    />
                  ))}
                </div>
              ) : places.length === 0 ? (
                <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
                  Нема места што одговараат на избраните филтри. Пробајте да ги проширите критериумите.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {places.map((place) => (
                    <article
                      key={place.id}
                      className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm hover:shadow-md transition"
                    >
                      <div className="relative">
                        <PlaceImage
                          src={place.image_url}
                          alt={place.name}
                          type={place.type}
                        />
                        <div className="absolute top-2.5 left-2.5 flex flex-wrap gap-1.5">
                          <span className="rounded-full bg-slate-900/80 px-2.5 py-0.5 text-[11px] font-semibold text-white backdrop-blur">
                            {place.type === 'theater' ? 'Театар' : 'Храна'}
                          </span>
                          <span className="rounded-full bg-amber-400/95 px-2 py-0.5 text-[11px] font-bold text-slate-900">
                            ДЕМО
                          </span>
                        </div>
                        {typeof place.distance_km === 'number' && (
                          <span className="absolute bottom-2.5 right-2.5 rounded-full bg-white/95 px-2.5 py-0.5 text-xs font-semibold text-slate-800 shadow">
                            {place.distance_km} км
                          </span>
                        )}
                      </div>

                      <div className="flex flex-1 flex-col justify-between p-4 space-y-3">
                        <div className="space-y-1">
                          <div className="flex items-start justify-between gap-2">
                            <h3 className="text-base font-bold text-slate-900 leading-snug">
                              {place.name}
                            </h3>
                            <span className="rounded-lg bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-800 shrink-0">
                              {place.price_level}
                            </span>
                          </div>
                          <p className="text-xs font-medium text-indigo-700">
                            {place.cuisine}
                          </p>
                          <p className="text-xs text-slate-500">{place.address}</p>
                        </div>

                        <div className="pt-2 border-t border-slate-100 space-y-3">
                          <div className="flex items-center justify-between text-xs text-slate-600">
                            <span>Просек: <strong>{place.avg_price} ден</strong> / лице</span>
                            <span>Капацитет: <strong>{place.capacity}</strong></span>
                          </div>
                          <button
                            type="button"
                            onClick={() => setSelectedPlace(place)}
                            className="w-full rounded-xl bg-slate-900 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 transition"
                          >
                            Резервирај рачно
                          </button>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </main>

      <ReservationModal
        place={selectedPlace}
        onClose={() => setSelectedPlace(null)}
        onSuccess={(reservation) => {
          setManualSuccess(reservation);
          setSelectedPlace(null);
        }}
      />
    </div>
  );
}
