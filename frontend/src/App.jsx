import { useCallback, useEffect, useRef, useState } from 'react';
import { aiSearch, fetchPlaces } from './api.js';
import AiReserveBox from './components/AiReserveBox.jsx';
import MezeMascot from './components/MezeMascot.jsx';
import PartnerPage from './components/PartnerPage.jsx';
import ReservationModal from './components/ReservationModal.jsx';
import SpeechMicButton from './components/SpeechMicButton.jsx';
import { TRANSLATIONS } from './i18n.js';

function getDefaultDateTimeLocal() {
  const d = new Date();
  d.setSeconds(0, 0);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function toIsoOrUndefined(localDateTime) {
  if (!localDateTime) return undefined;
  const d = new Date(localDateTime);
  return Number.isNaN(d.getTime()) ? undefined : d.toISOString();
}

function getInitialFilters() {
  return {
    type: '',
    price_level: '',
    max_price: '',
    people: '',
    max_distance_km: '',
    cuisine: '',
    date_time: getDefaultDateTimeLocal()
  };
}

function PlaceImage({ src, alt, type, t }) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className="h-44 w-full flex items-center justify-center text-sm font-medium px-4 text-center"
        style={{
          background: 'linear-gradient(135deg, #242424 0%, #35483B 100%)',
          color: '#F6F1E7'
        }}
      >
        {type === 'theater' ? t.placeFallbackTheater : t.placeFallbackFood}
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

function SrediBrandMark() {
  return (
    <span
      className="inline-flex h-9 w-9 items-center justify-center rounded-xl border"
      style={{
        backgroundColor: '#242424',
        borderColor: '#B69A70'
      }}
      aria-hidden="true"
    >
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
        <path
          d="M5 17 L9 7 L12 13 L15 7 L19 17"
          stroke="#B69A70"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="12" cy="5" r="1.6" fill="#B69A70" />
      </svg>
    </span>
  );
}

export default function App() {
  const [page, setPage] = useState(() =>
    window.location.pathname.startsWith('/partner') ? 'partner' : 'explore'
  );

  const [theme, setTheme] = useState(() => {
    try {
      return localStorage.getItem('sredi-theme') === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });

  const [lang, setLang] = useState(() => {
    try {
      return localStorage.getItem('sredi-lang') === 'en' ? 'en' : 'mk';
    } catch {
      return 'mk';
    }
  });

  const t = TRANSLATIONS[lang] || TRANSLATIONS.mk;

  const [places, setPlaces] = useState([]);
  const [loadingPlaces, setLoadingPlaces] = useState(true);
  const [placesError, setPlacesError] = useState('');

  const [filters, setFilters] = useState(getInitialFilters);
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
    document.documentElement.setAttribute('data-theme', theme);
    try {
      localStorage.setItem('sredi-theme', theme);
    } catch {
      // ignore storage errors
    }
  }, [theme]);

  useEffect(() => {
    document.documentElement.setAttribute('lang', lang);
    try {
      localStorage.setItem('sredi-lang', lang);
    } catch {
      // ignore storage errors
    }
  }, [lang]);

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
        date_time: toIsoOrUndefined(activeFilters.date_time),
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
      setGeoStatus('unsupported');
      return;
    }
    setGeoStatus('loading');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const nextCoords = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude
        };
        setCoords(nextCoords);
        setGeoStatus('active');
      },
      () => {
        setGeoStatus('denied');
      },
      { enableHighAccuracy: false, timeout: 8000 }
    );
  };

  const geoStatusText =
    geoStatus === 'unsupported'
      ? t.geoUnsupported
      : geoStatus === 'loading'
      ? t.geoLoading
      : geoStatus === 'active'
      ? t.geoActive
      : geoStatus === 'denied'
      ? t.geoDenied
      : '';

  const handleAiSearchSubmit = async (e) => {
    e.preventDefault();
    if (!aiQuery.trim()) return;

    setAiLoading(true);
    setAiError('');
    setAiMessage('');

    try {
      const data = await aiSearch(aiQuery.trim(), coords, toIsoOrUndefined(filters.date_time));
      const f = data.filters || {};

      skipNextFetchRef.current = true;
      setFilters((prev) => ({
        type: f.type || '',
        price_level: f.price_level || '',
        max_price: f.max_price ? String(f.max_price) : '',
        people: f.people ? String(f.people) : '',
        max_distance_km: f.max_distance_km ? String(f.max_distance_km) : '',
        cuisine: f.cuisine || '',
        date_time: prev.date_time
      }));
      setPlaces(data.places || []);
      setAiMessage(t.aiSearchApplied);
    } catch (err) {
      setAiError(err.message);
    } finally {
      setAiLoading(false);
    }
  };

  const handleResetFilters = () => {
    setFilters(getInitialFilters());
    setAiQuery('');
    setAiMessage('');
    setAiError('');
  };

  const heroMascotState = aiError || placesError ? 'fail' : aiMessage || manualSuccess ? 'win' : 'waving';

  return (
    <div className="min-h-screen flex flex-col">
      {/* Header */}
      <header className="sredi-header sticky top-0 z-30 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <button
            type="button"
            onClick={() => navigateTo('explore')}
            className="text-left"
          >
            <div className="flex items-center gap-2.5">
              <SrediBrandMark />
              <div>
                <div className="flex items-center gap-2">
                  <span
                    className="text-lg font-semibold tracking-tight leading-none"
                    style={{ color: 'var(--text)' }}
                  >
                    {t.brandName}
                  </span>
                  <span
                    className="h-1.5 w-1.5 rounded-full"
                    style={{ backgroundColor: 'var(--brass)' }}
                  />
                </div>
                <p className="text-xs mt-0.5" style={{ color: 'var(--text-2)' }}>
                  {t.brandTagline}
                </p>
              </div>
            </div>
          </button>

          <div className="flex flex-wrap items-center gap-2">
            {/* 1-tap MK | EN toggle */}
            <button
              type="button"
              onClick={() => setLang((prev) => (prev === 'mk' ? 'en' : 'mk'))}
              aria-label="Toggle language MK / EN"
              className="sredi-surface-2 rounded-xl px-2.5 py-1.5 text-xs font-semibold tracking-wider transition"
              style={{ color: 'var(--text)' }}
            >
              <span style={{ color: lang === 'mk' ? 'var(--brass)' : 'var(--text-2)' }}>МК</span>
              <span className="mx-1" style={{ color: 'var(--border)' }}>|</span>
              <span style={{ color: lang === 'en' ? 'var(--brass)' : 'var(--text-2)' }}>EN</span>
            </button>

            {/* Dark / Light theme toggle */}
            <button
              type="button"
              onClick={() => setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))}
              aria-label="Toggle Dark / Light theme"
              className="sredi-surface-2 rounded-xl px-2.5 py-1.5 text-xs font-medium inline-flex items-center gap-1.5 transition"
              style={{ color: 'var(--text)' }}
            >
              <span style={{ color: 'var(--brass)' }}>{theme === 'dark' ? '☀' : '☾'}</span>
              <span className="hidden sm:inline">
                {theme === 'dark' ? t.themeLight : t.themeDark}
              </span>
            </button>

            {/* Navigation */}
            <nav className="sredi-surface-2 flex items-center gap-1 rounded-xl p-1">
              <button
                type="button"
                onClick={() => navigateTo('explore')}
                className={`sredi-chip rounded-lg px-3 py-1.5 text-xs sm:text-sm transition ${
                  page === 'explore' ? 'sredi-chip-active' : 'sredi-chip-idle'
                }`}
              >
                {t.navExplore}
              </button>
              <button
                type="button"
                onClick={() => navigateTo('partner')}
                className={`sredi-chip rounded-lg px-3 py-1.5 text-xs sm:text-sm transition ${
                  page === 'partner' ? 'sredi-chip-active' : 'sredi-chip-idle'
                }`}
              >
                {t.navPartner}
              </button>
            </nav>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 space-y-6">
        {page === 'partner' ? (
          <PartnerPage lang={lang} />
        ) : (
          <>
            {/* Hero Header */}
            <section className="sredi-card rounded-2xl p-5 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-2 max-w-2xl">
                <span className="sredi-label block" style={{ color: 'var(--accent)' }}>
                  {t.heroEyebrow}
                </span>
                <h1 className="sredi-h1">{t.heroTitle}</h1>
                <p className="sredi-body" style={{ color: 'var(--text-2)' }}>
                  {t.heroSubtitle}
                </p>
              </div>
              <div className="flex items-center gap-3 self-start sm:self-center">
                <MezeMascot state={heroMascotState} size={68} />
              </div>
            </section>

            {/* Fiskalna Receipt Card on manual booking success (Always #E9E0D2 paper + #1A1A1A text) */}
            {manualSuccess && (
              <div className="sredi-fiskalna rounded-2xl p-4 sm:p-5 flex items-start justify-between gap-4">
                <div className="space-y-1">
                  <span className="text-[11px] font-medium tracking-[0.12em] uppercase text-[#8B5E3C] block">
                    {t.fiskalnaCreatedTitle} · #{String(manualSuccess.id || '').slice(0, 8).toUpperCase()}
                  </span>
                  <p className="text-sm sm:text-base font-semibold text-[#1A1A1A]">
                    {manualSuccess.places?.name || '—'} · {manualSuccess.people} {t.peopleUnit}
                  </p>
                  <p className="text-xs sm:text-sm text-[#1A1A1A]/80">
                    {t.fiskalnaCreatedMsg}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setManualSuccess(null)}
                  className="text-xs font-semibold underline text-[#1A1A1A] shrink-0"
                >
                  {t.close}
                </button>
              </div>
            )}

            {/* AI Search Box */}
            <section className="sredi-card rounded-2xl p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <span className="sredi-label block mb-1">{t.aiSearchLabel}</span>
                  <h2 className="sredi-h2">{t.aiSearchTitle}</h2>
                  <p className="text-sm mt-1" style={{ color: 'var(--text-2)' }}>
                    {t.aiSearchDesc}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setAiQuery(t.aiSearchSampleText)}
                  className="sredi-btn-secondary rounded-full px-3.5 py-1.5 text-xs transition"
                >
                  {t.aiSearchSampleBtn}
                </button>
              </div>

              <form onSubmit={handleAiSearchSubmit} className="flex flex-col sm:flex-row gap-2.5">
                <div className="flex flex-1 gap-2">
                  <input
                    type="text"
                    value={aiQuery}
                    onChange={(e) => setAiQuery(e.target.value)}
                    placeholder={t.aiSearchPlaceholder}
                    className="sredi-input w-full rounded-xl px-3.5 py-2.5 transition"
                  />
                  <SpeechMicButton
                    onTranscript={(text) => setAiQuery(text)}
                    onError={(msg) => setAiError(msg)}
                    disabled={aiLoading}
                    lang={lang}
                  />
                </div>
                <button
                  type="submit"
                  disabled={aiLoading || !aiQuery.trim()}
                  className="sredi-btn-primary rounded-xl px-5 py-2.5 transition shrink-0 disabled:opacity-50"
                >
                  {aiLoading ? t.aiSearchLoading : t.aiSearchBtn}
                </button>
              </form>

              {aiMessage && (
                <p
                  className="rounded-xl border px-3.5 py-2.5 text-sm"
                  style={{
                    backgroundColor: 'var(--selected-bg)',
                    borderColor: 'var(--primary)',
                    color: 'var(--text)'
                  }}
                >
                  {aiMessage}
                </p>
              )}

              {aiError && (
                <p
                  className="rounded-xl border px-3.5 py-2.5 text-sm"
                  style={{
                    backgroundColor: 'rgba(248, 113, 113, 0.12)',
                    borderColor: 'rgba(248, 113, 113, 0.45)',
                    color: 'var(--text)'
                  }}
                >
                  {aiError}
                </p>
              )}
            </section>

            {/* AI Reservation Box (with Meze mascot & Fiskalna card) */}
            <AiReserveBox
              lang={lang}
              onReservationCreated={() => loadPlaces(filters, coords)}
            />

            {/* Standard Filters */}
            <section className="sredi-card rounded-2xl p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <span className="sredi-label block mb-0.5">{t.filtersLabel}</span>
                  <h2 className="sredi-h2">{t.filtersTitle}</h2>
                </div>
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="text-xs font-semibold underline underline-offset-4"
                  style={{ color: 'var(--brass)' }}
                >
                  {t.filtersClear}
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {/* Type */}
                <div>
                  <label className="sredi-label block mb-1.5">{t.filterType}</label>
                  <div className="sredi-surface-2 grid grid-cols-3 gap-1 rounded-xl p-1">
                    {[
                      { val: '', label: t.filterTypeAll },
                      { val: 'restaurant', label: t.filterTypeFood },
                      { val: 'theater', label: t.filterTypeTheater }
                    ].map((opt) => (
                      <button
                        key={opt.label}
                        type="button"
                        onClick={() => setFilters((f) => ({ ...f, type: opt.val }))}
                        className={`sredi-chip rounded-lg py-1.5 text-xs sm:text-[13px] transition ${
                          filters.type === opt.val ? 'sredi-chip-active' : 'sredi-chip-idle'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Price level */}
                <div>
                  <label className="sredi-label block mb-1.5">{t.filterBudget}</label>
                  <div className="sredi-surface-2 grid grid-cols-4 gap-1 rounded-xl p-1">
                    {['', '€', '€€', '€€€'].map((lvl) => (
                      <button
                        key={lvl || 'all'}
                        type="button"
                        onClick={() => setFilters((f) => ({ ...f, price_level: lvl }))}
                        className={`sredi-chip rounded-lg py-1.5 text-xs sm:text-[13px] transition ${
                          filters.price_level === lvl ? 'sredi-chip-active' : 'sredi-chip-idle'
                        }`}
                      >
                        {lvl || t.filterTypeAll}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Max Price */}
                <div>
                  <label className="sredi-label block mb-1.5">{t.filterMaxPrice}</label>
                  <input
                    type="number"
                    min={0}
                    step={100}
                    placeholder={t.filterMaxPricePh}
                    value={filters.max_price}
                    onChange={(e) => setFilters((f) => ({ ...f, max_price: e.target.value }))}
                    className="sredi-input sredi-mkd w-full rounded-xl px-3.5 py-2"
                  />
                </div>

                {/* People */}
                <div>
                  <label className="sredi-label block mb-1.5">{t.filterPeople}</label>
                  <input
                    type="number"
                    min={1}
                    placeholder={t.filterPeoplePh}
                    value={filters.people}
                    onChange={(e) => setFilters((f) => ({ ...f, people: e.target.value }))}
                    className="sredi-input sredi-mkd w-full rounded-xl px-3.5 py-2"
                  />
                </div>

                {/* Cuisine / Genre */}
                <div>
                  <label className="sredi-label block mb-1.5">{t.filterCuisine}</label>
                  <input
                    type="text"
                    placeholder={t.filterCuisinePh}
                    value={filters.cuisine}
                    onChange={(e) => setFilters((f) => ({ ...f, cuisine: e.target.value }))}
                    className="sredi-input w-full rounded-xl px-3.5 py-2"
                  />
                </div>

                {/* Date & Time for live availability */}
                <div>
                  <label className="sredi-label block mb-1.5">{t.filterDateTime}</label>
                  <input
                    type="datetime-local"
                    value={filters.date_time}
                    onChange={(e) => setFilters((f) => ({ ...f, date_time: e.target.value }))}
                    className="sredi-input sredi-mkd w-full rounded-xl px-3.5 py-2"
                  />
                </div>
              </div>

              {/* Geolocation + Haversine Distance Slider */}
              <div
                className="pt-3 border-t flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                style={{ borderColor: 'var(--border)' }}
              >
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={handleRequestLocation}
                    className="sredi-btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs sm:text-sm"
                  >
                    <span style={{ color: 'var(--accent)' }}>⌖</span>
                    <span>{coords ? t.geoRefresh : t.geoUse}</span>
                  </button>
                  {geoStatusText && (
                    <span className="text-xs" style={{ color: 'var(--text-2)' }}>
                      {geoStatusText}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-3 flex-1 sm:max-w-sm">
                  <label className="sredi-label whitespace-nowrap">
                    {t.distanceLabel}:{' '}
                    <span className="sredi-mkd normal-case tracking-normal font-semibold" style={{ color: 'var(--text)' }}>
                      {filters.max_distance_km
                        ? `${t.distanceUpTo} ${filters.max_distance_km} ${t.distanceKm}`
                        : t.distanceAll}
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
                    className="w-full disabled:opacity-40"
                    style={{ accentColor: 'var(--primary)' }}
                  />
                </div>
              </div>
            </section>

            {/* Places List */}
            <section className="space-y-4">
              <div className="flex items-end justify-between gap-2">
                <div>
                  <span className="sredi-label block mb-0.5">{t.placesLabel}</span>
                  <h2 className="sredi-h2">
                    {t.placesTitle}{' '}
                    <span className="sredi-mkd" style={{ color: 'var(--brass)' }}>
                      ({places.length})
                    </span>
                  </h2>
                </div>
                <span className="sredi-label">{t.placesDemoNote}</span>
              </div>

              {placesError && (
                <div
                  className="rounded-xl border p-4 text-sm"
                  style={{
                    backgroundColor: 'rgba(248, 113, 113, 0.12)',
                    borderColor: 'rgba(248, 113, 113, 0.45)',
                    color: 'var(--text)'
                  }}
                >
                  {placesError}
                </div>
              )}

              {loadingPlaces ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {[1, 2, 3].map((n) => (
                    <div
                      key={n}
                      className="sredi-card h-72 rounded-2xl animate-pulse"
                    />
                  ))}
                </div>
              ) : places.length === 0 ? (
                <div className="sredi-card rounded-2xl p-8 text-center text-sm" style={{ color: 'var(--text-2)' }}>
                  {t.placesEmpty}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                  {places.map((place) => {
                    const freeSeats =
                      typeof place.available_capacity === 'number'
                        ? place.available_capacity
                        : place.capacity;
                    const isFull = Boolean(place.is_full || freeSeats <= 0);

                    return (
                    <article
                      key={place.id}
                      className="sredi-card flex flex-col overflow-hidden rounded-2xl transition hover:-translate-y-0.5"
                    >
                      <div className="relative">
                        <PlaceImage
                          src={place.image_url}
                          alt={place.name}
                          type={place.type}
                          t={t}
                        />
                        <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
                          <span
                            className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold tracking-wider uppercase backdrop-blur"
                            style={{
                              backgroundColor: 'rgba(26, 26, 26, 0.82)',
                              color: '#F6F1E7',
                              border: '1px solid #B69A70'
                            }}
                          >
                            {place.type === 'theater' ? t.placeTypeTheater : t.placeTypeFood}
                          </span>
                          <span
                            className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold tracking-wider uppercase"
                            style={{
                              backgroundColor: '#E9E0D2',
                              color: '#1A1A1A'
                            }}
                          >
                            {t.placeDemoBadge}
                          </span>
                        </div>
                        {typeof place.distance_km === 'number' && (
                          <span
                            className="sredi-mkd absolute bottom-3 right-3 rounded-full px-2.5 py-0.5 text-xs font-semibold shadow"
                            style={{
                              backgroundColor: '#E9E0D2',
                              color: '#1A1A1A',
                              border: '1px solid #B69A70'
                            }}
                          >
                            {place.distance_km} {t.distanceKm}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-1 flex-col justify-between p-4 sm:p-5 space-y-4">
                        <div className="space-y-1.5">
                          <div className="flex items-start justify-between gap-2">
                            <h3 className="text-lg font-semibold leading-snug" style={{ color: 'var(--text)' }}>
                              {place.name}
                            </h3>
                            <span
                              className="sredi-mkd rounded-lg px-2 py-0.5 text-xs font-semibold shrink-0"
                              style={{
                                backgroundColor: 'var(--surface-2)',
                                border: '1px solid var(--brass)',
                                color: 'var(--text)'
                              }}
                            >
                              {place.price_level}
                            </span>
                          </div>
                          <p className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--accent)' }}>
                            {place.cuisine}
                          </p>
                          <p className="text-sm" style={{ color: 'var(--text-2)' }}>
                            {place.address}
                          </p>
                        </div>

                        <div
                          className="pt-3 border-t space-y-3"
                          style={{ borderColor: 'var(--border)' }}
                        >
                          <div className="flex items-center justify-between text-xs sm:text-sm" style={{ color: 'var(--text-2)' }}>
                            <span>
                              {t.placeAvgPrice}:{' '}
                              <strong className="sredi-mkd" style={{ color: 'var(--text)' }}>
                                {place.avg_price} {t.placePerPerson}
                              </strong>
                            </span>
                            {isFull ? (
                              <span
                                className="rounded-full border px-2.5 py-0.5 text-xs font-semibold"
                                style={{
                                  backgroundColor: 'rgba(248, 113, 113, 0.14)',
                                  borderColor: 'rgba(248, 113, 113, 0.5)',
                                  color: 'var(--text)'
                                }}
                              >
                                {t.placeFull} (0/{place.capacity})
                              </span>
                            ) : (
                              <span>
                                {t.placeFreeSeats}:{' '}
                                <strong className="sredi-mkd" style={{ color: 'var(--text)' }}>
                                  {freeSeats} / {place.capacity}
                                </strong>
                              </span>
                            )}
                          </div>
                          <button
                            type="button"
                            disabled={isFull}
                            onClick={() => setSelectedPlace(place)}
                            className="sredi-btn-primary w-full rounded-xl py-2.5 transition disabled:opacity-45 disabled:cursor-not-allowed"
                          >
                            {isFull ? t.placeFull : t.placeBookManual}
                          </button>
                        </div>
                      </div>
                    </article>
                    );
                  })}
                </div>
              )}
            </section>
          </>
        )}
      </main>

      <ReservationModal
        place={selectedPlace}
        initialDateTime={filters.date_time}
        lang={lang}
        onClose={() => setSelectedPlace(null)}
        onSuccess={(reservation) => {
          setManualSuccess(reservation);
          setSelectedPlace(null);
          loadPlaces(filters, coords);
        }}
      />
    </div>
  );
}
