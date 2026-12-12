import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { aiReserve, aiSearch, createReservation, fetchPlaces } from './api.js';
import FiskalnaSlip from './components/FiskalnaSlip.jsx';
import MezeMascot from './components/MezeMascot.jsx';
import MezeStage from './components/MezeStage.jsx';
import PartnerPage from './components/PartnerPage.jsx';
import ReservationModal from './components/ReservationModal.jsx';
import SpeechMicButton from './components/SpeechMicButton.jsx';
import { LANGUAGES, getLangMeta, getTranslations } from './i18n.js';

const INITIAL_FILTERS = {
  type: '',
  price_level: '',
  max_price: '',
  people: '',
  max_distance_km: '',
  cuisine: ''
};

function formatSkopjeDateTime(isoStr, lang = 'mk') {
  try {
    const { dateLocale } = getLangMeta(lang);
    return new Intl.DateTimeFormat(dateLocale, {
      timeZone: 'Europe/Skopje',
      dateStyle: 'medium',
      timeStyle: 'short'
    }).format(new Date(isoStr));
  } catch {
    return isoStr;
  }
}

function PlaceImage({ src, alt, type, t }) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className="h-56 w-full flex flex-col items-center justify-center gap-2 text-sm font-medium"
        style={{ backgroundColor: 'var(--surface-2)', color: 'var(--text-2)' }}
      >
        <img
          src="/images/meze-head.png"
          alt="Meze"
          className="h-12 w-12 object-contain opacity-90"
        />
        <span>
          {type === 'theater' ? t.demoTheaterPlaceholder : t.demoRestaurantPlaceholder}
        </span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      onError={() => setFailed(true)}
      className="h-56 w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
    />
  );
}

export default function App() {
  const [page, setPage] = useState(() =>
    window.location.pathname.startsWith('/partner') ? 'partner' : 'explore'
  );
  const [lang, setLang] = useState(() => {
    try {
      const saved = localStorage.getItem('sredi-lang');
      return LANGUAGES.some((l) => l.code === saved) ? saved : 'mk';
    } catch {
      return 'mk';
    }
  });
  const [theme, setTheme] = useState(() => {
    try {
      const saved = localStorage.getItem('sredi-theme');
      return saved === 'light' ? 'light' : 'dark';
    } catch {
      return 'dark';
    }
  });

  const [places, setPlaces] = useState([]);
  const [loadingPlaces, setLoadingPlaces] = useState(true);
  const [placesError, setPlacesError] = useState('');

  const [filters, setFilters] = useState(INITIAL_FILTERS);
  const [coords, setCoords] = useState(null);
  const [geoStatus, setGeoStatus] = useState('');

  // Unified Atelier AI Concierge state ('reserve' | 'search')
  const [atelierMode, setAtelierMode] = useState('reserve');

  // AI Search state
  const [aiQuery, setAiQuery] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiMessage, setAiMessage] = useState('');
  const [aiError, setAiError] = useState('');

  // AI Reserve state
  const [reserveInput, setReserveInput] = useState('');
  const [reserveLoading, setReserveLoading] = useState(false);
  const [reserveError, setReserveError] = useState('');
  const [reserveDraft, setReserveDraft] = useState(null);
  const [reserveQuestion, setReserveQuestion] = useState('');
  const [reservePreview, setReservePreview] = useState(null);
  const [reserveSaving, setReserveSaving] = useState(false);

  // Manual Modal + Latest Created Reservation
  const [selectedPlace, setSelectedPlace] = useState(null);
  const [createdReservation, setCreatedReservation] = useState(null);

  const skipNextFetchRef = useRef(false);
  const t = getTranslations(lang);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    try {
      localStorage.setItem('sredi-theme', theme);
    } catch {
      // ignore storage errors
    }
  }, [theme]);

  useEffect(() => {
    document.documentElement.lang = lang;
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
      setGeoStatus(t.geoUnsupported);
      return;
    }
    setGeoStatus(t.geoLoading);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setGeoStatus(t.geoActive);
      },
      () => setGeoStatus(t.geoDenied),
      { enableHighAccuracy: false, timeout: 8000 }
    );
  };

  const updateManualFilters = (updater) => {
    setAiMessage('');
    setAiError('');
    setFilters(updater);
  };

  const handleAiSearchSubmit = async (e) => {
    e.preventDefault();
    if (!aiQuery.trim()) return;

    setAiLoading(true);
    setAiError('');
    setAiMessage('');

    try {
      const data = await aiSearch(aiQuery.trim(), coords, lang);
      const f = data.filters || {};
      const matched = data.places || [];

      skipNextFetchRef.current = true;
      setFilters({
        type: f.type || '',
        price_level: f.price_level || '',
        max_price: f.max_price ? String(f.max_price) : '',
        people: f.people ? String(f.people) : '',
        max_distance_km: f.max_distance_km ? String(f.max_distance_km) : '',
        cuisine: f.cuisine || ''
      });
      setPlaces(matched);
      if (matched.length > 0) {
        setAiMessage(t.aiSearchApplied);
      } else {
        setAiError(t.aiSearchNoResults);
      }
    } catch (err) {
      setAiError(err.message);
    } finally {
      setAiLoading(false);
    }
  };

  const handleAiReserveSubmit = async (e) => {
    e.preventDefault();
    if (!reserveInput.trim()) return;

    setReserveLoading(true);
    setReserveError('');
    setCreatedReservation(null);

    try {
      const res = await aiReserve(reserveInput.trim(), reserveDraft, lang);
      if (res.status === 'needs_info') {
        setReserveDraft(res.draft || null);
        setReserveQuestion(res.question || t.aiReserveMissingFallback);
        setReservePreview(null);
        setReserveInput('');
      } else if (res.status === 'ready' && res.reservation_preview) {
        setReservePreview(res.reservation_preview);
        setReserveQuestion('');
        setReserveDraft(null);
      }
    } catch (err) {
      setReserveError(err.message);
    } finally {
      setReserveLoading(false);
    }
  };

  const handleConfirmAiSave = async () => {
    if (!reservePreview) return;
    setReserveSaving(true);
    setReserveError('');
    try {
      const res = await createReservation({
        place_id: reservePreview.place_id,
        date_time: reservePreview.date_time,
        people: reservePreview.people,
        name: reservePreview.name,
        phone: reservePreview.phone,
        lang
      });
      setCreatedReservation(res.reservation);
      setReservePreview(null);
      setReserveDraft(null);
      setReserveQuestion('');
      setReserveInput('');
    } catch (err) {
      setReserveError(err.message);
    } finally {
      setReserveSaving(false);
    }
  };

  const handleResetReserve = () => {
    setReserveInput('');
    setReserveDraft(null);
    setReserveQuestion('');
    setReservePreview(null);
    setReserveError('');
    setCreatedReservation(null);
  };

  const handleResetFilters = () => {
    setFilters(INITIAL_FILTERS);
    setAiQuery('');
    setAiMessage('');
    setAiError('');
  };

  const moods = useMemo(
    () => [
      {
        id: 'traditional',
        label: t.moodTraditional,
        apply: { type: 'restaurant', cuisine: 'Македонска', price_level: '' }
      },
      {
        id: 'italian',
        label: t.moodItalian,
        apply: { type: 'restaurant', cuisine: 'Италијанска', price_level: '' }
      },
      {
        id: 'theater',
        label: t.moodTheater,
        apply: { type: 'theater', cuisine: '', price_level: '' }
      },
      {
        id: 'fine',
        label: t.moodFine,
        apply: { type: 'restaurant', cuisine: '', price_level: '€€€' }
      }
    ],
    [t]
  );

  const activeMoodId = moods.find(
    (m) =>
      filters.type === m.apply.type &&
      filters.cuisine === m.apply.cuisine &&
      filters.price_level === m.apply.price_level
  )?.id;

  const toggleMood = (mood) => {
    setAiMessage('');
    setAiError('');
    if (activeMoodId === mood.id) {
      setFilters(INITIAL_FILTERS);
    } else {
      setFilters({
        ...INITIAL_FILTERS,
        ...mood.apply
      });
    }
  };

  const activeError = atelierMode === 'reserve' ? reserveError : aiError;
  const noPlacesFound = !loadingPlaces && places.length === 0;
  const isFail =
    Boolean(activeError) ||
    Boolean(placesError) ||
    (noPlacesFound && !reservePreview && !createdReservation);
  const isWin =
    !isFail &&
    (Boolean(reservePreview) ||
      Boolean(createdReservation) ||
      (atelierMode === 'search' && Boolean(aiMessage) && places.length > 0));

  const mascotState = isFail ? 'fail' : isWin ? 'win' : 'waving';

  const mezeBubble =
    (activeError && activeError !== t.aiSearchNoResults ? activeError : '') ||
    placesError ||
    (noPlacesFound && !reservePreview && !createdReservation ? t.mezeBubbleNoResults : '') ||
    (atelierMode === 'reserve' && reserveQuestion) ||
    (isWin ? t.mezeBubbleWin : t.mezeBubbleIdle);

  const featuredPlace = places[0] || null;

  return (
    <div className="min-h-screen flex flex-col">
      {/* Luxury Minimal Header */}
      <header
        className="sticky top-0 z-30 border-b backdrop-blur-md"
        style={{
          backgroundColor: 'color-mix(in srgb, var(--bg) 88%, transparent)',
          borderColor: 'color-mix(in srgb, var(--brass) 22%, var(--border))'
        }}
      >
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-3.5">
          <button
            type="button"
            onClick={() => navigateTo('explore')}
            className="flex items-center gap-3 text-left group"
          >
            <img
              src={theme === 'dark' ? '/images/sredi-logo-dark.png' : '/images/sredi-logo.png'}
              alt="SREDI"
              className="h-8 sm:h-9 w-auto object-contain transition-opacity group-hover:opacity-90"
            />
            <div
              className="hidden md:block border-l pl-3.5"
              style={{ borderColor: 'color-mix(in srgb, var(--brass) 35%, var(--border))' }}
            >
              <span className="sredi-label block" style={{ color: 'var(--brass)' }}>
                {t.brandSubtitle}
              </span>
              <span className="text-xs" style={{ color: 'var(--text-2)' }}>
                {t.brandTagline}
              </span>
            </div>
          </button>

          <nav className="sredi-tab-group flex items-center gap-1 rounded-full p-1">
            <button
              type="button"
              onClick={() => navigateTo('explore')}
              className={`sredi-chip rounded-full px-4 py-1.5 text-xs sm:text-sm transition ${
                page === 'explore' ? 'sredi-tab-active' : 'sredi-tab-idle'
              }`}
            >
              {t.navExplore}
            </button>
            <button
              type="button"
              onClick={() => navigateTo('partner')}
              className={`sredi-chip rounded-full px-4 py-1.5 text-xs sm:text-sm transition ${
                page === 'partner' ? 'sredi-tab-active' : 'sredi-tab-idle'
              }`}
            >
              {t.navPartner}
            </button>
          </nav>

          <div className="flex items-center gap-2">
            <label className="sr-only" htmlFor="sredi-lang-select">
              {t.langSelectLabel}
            </label>
            <select
              id="sredi-lang-select"
              value={lang}
              onChange={(e) => setLang(e.target.value)}
              aria-label={t.langSelectLabel}
              className="sredi-input sredi-chip rounded-full px-3.5 py-1.5 text-xs sm:text-sm font-semibold cursor-pointer"
            >
              {LANGUAGES.map((item) => (
                <option key={item.code} value={item.code}>
                  {item.short} · {item.label}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))}
              aria-label={theme === 'dark' ? t.themeToLight : t.themeToDark}
              title={theme === 'dark' ? t.themeToLight : t.themeToDark}
              className="sredi-btn-secondary rounded-full h-9 w-9 inline-flex items-center justify-center text-sm"
            >
              {theme === 'dark' ? '☀️' : '🌙'}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 sm:px-6 py-6 sm:py-8 space-y-8">
        {page === 'partner' ? (
          <PartnerPage lang={lang} />
        ) : (
          <>
            {/* Signature 3-Column Editorial Concierge Stage */}
            <section className="sredi-atelier rounded-3xl p-5 sm:p-7 lg:p-8">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-7 items-stretch">
                {/* Left Column: Meze Stage */}
                <div className="lg:col-span-3 flex items-center justify-center">
                  <MezeStage
                    state={mascotState}
                    bubbleText={mezeBubble}
                    eyebrow={t.aiReserveEyebrow}
                  />
                </div>

                {/* Center Column: Editorial Concierge Control */}
                <div className="lg:col-span-5 flex flex-col justify-between gap-5">
                  <div className="space-y-2.5">
                    <span className="sredi-label block" style={{ color: 'var(--brass)' }}>
                      {t.heroEyebrow}
                    </span>
                    <h1 className="sredi-h1">{t.heroTitle}</h1>
                    <p className="text-sm sm:text-base leading-relaxed" style={{ color: 'var(--text-2)' }}>
                      {t.heroSubtitle}
                    </p>
                  </div>

                  {/* Mode Switcher */}
                  <div className="space-y-4">
                    <div className="sredi-tab-group grid grid-cols-2 gap-1 rounded-2xl p-1">
                      <button
                        type="button"
                        onClick={() => {
                          setAtelierMode('reserve');
                          setAiError('');
                        }}
                        className={`rounded-xl py-2 px-3 text-xs sm:text-sm transition ${
                          atelierMode === 'reserve' ? 'sredi-tab-active' : 'sredi-tab-idle'
                        }`}
                      >
                        {t.tabAiReserve}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setAtelierMode('search');
                          setReserveError('');
                        }}
                        className={`rounded-xl py-2 px-3 text-xs sm:text-sm transition ${
                          atelierMode === 'search' ? 'sredi-tab-active' : 'sredi-tab-idle'
                        }`}
                      >
                        {t.tabAiSearch}
                      </button>
                    </div>

                    {/* Quick Curated Moods */}
                    <div className="space-y-2">
                      <span className="sredi-label block">{t.quickMoodLabel}</span>
                      <div className="grid grid-cols-2 gap-2">
                        {moods.map((mood) => {
                          const isActive = activeMoodId === mood.id;
                          return (
                            <button
                              key={mood.id}
                              type="button"
                              onClick={() => toggleMood(mood)}
                              className={`rounded-xl px-3 py-2 text-xs sm:text-[13px] text-left transition border ${
                                isActive ? 'sredi-tab-active' : 'sredi-btn-secondary'
                              }`}
                            >
                              {mood.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Active AI Form (Reserve or Search) */}
                    {atelierMode === 'reserve' ? (
                      <form onSubmit={handleAiReserveSubmit} className="space-y-2.5">
                        {reserveDraft && (
                          <div className="flex flex-wrap gap-1.5 text-xs">
                            {reserveDraft.place_name && (
                              <span className="sredi-surface-2 rounded-lg px-2.5 py-1">
                                {t.draftPlace}: <strong>{reserveDraft.place_name}</strong>
                              </span>
                            )}
                            {reserveDraft.people && (
                              <span className="sredi-surface-2 rounded-lg px-2.5 py-1">
                                {t.draftPeople}: <strong>{reserveDraft.people}</strong>
                              </span>
                            )}
                            {reserveDraft.date_time && (
                              <span className="sredi-surface-2 rounded-lg px-2.5 py-1">
                                {t.draftTime}:{' '}
                                <strong>{formatSkopjeDateTime(reserveDraft.date_time, lang)}</strong>
                              </span>
                            )}
                            {reserveDraft.name && (
                              <span className="sredi-surface-2 rounded-lg px-2.5 py-1">
                                {t.draftName}: <strong>{reserveDraft.name}</strong>
                              </span>
                            )}
                            {reserveDraft.phone && (
                              <span className="sredi-surface-2 rounded-lg px-2.5 py-1">
                                {t.draftPhone}: <strong>{reserveDraft.phone}</strong>
                              </span>
                            )}
                          </div>
                        )}

                        <div className="flex gap-2">
                          <input
                            type="text"
                            value={reserveInput}
                            onChange={(e) => setReserveInput(e.target.value)}
                            placeholder={
                              reserveQuestion
                                ? t.aiReserveAnswerPlaceholder
                                : t.aiReserveInputPlaceholder
                            }
                            className="sredi-input w-full rounded-xl px-3.5 py-3"
                          />
                          <SpeechMicButton
                            lang={lang}
                            onTranscript={(text) => setReserveInput(text)}
                            onError={(msg) => setReserveError(msg)}
                            disabled={reserveLoading}
                          />
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="submit"
                            disabled={reserveLoading || !reserveInput.trim()}
                            className="sredi-btn-primary flex-1 rounded-xl px-5 py-3 disabled:opacity-50"
                          >
                            {reserveLoading
                              ? t.aiReserveLoading
                              : reserveQuestion
                              ? t.aiReserveSendAnswer
                              : t.aiReserveSubmit}
                          </button>
                          {(reserveDraft || reservePreview) && (
                            <button
                              type="button"
                              onClick={handleResetReserve}
                              className="sredi-btn-secondary rounded-xl px-3.5 py-3 text-xs"
                            >
                              {t.cancel}
                            </button>
                          )}
                        </div>
                        <p className="text-xs leading-relaxed" style={{ color: 'var(--hint)' }}>
                          {t.aiReserveExample}
                        </p>
                      </form>
                    ) : (
                      <form onSubmit={handleAiSearchSubmit} className="space-y-2.5">
                        <div className="flex gap-2">
                          <input
                            type="text"
                            value={aiQuery}
                            onChange={(e) => setAiQuery(e.target.value)}
                            placeholder={t.aiSearchPlaceholder}
                            className="sredi-input w-full rounded-xl px-3.5 py-3"
                          />
                          <SpeechMicButton
                            lang={lang}
                            onTranscript={(text) => setAiQuery(text)}
                            onError={(msg) => setAiError(msg)}
                            disabled={aiLoading}
                          />
                        </div>

                        <button
                          type="submit"
                          disabled={aiLoading || !aiQuery.trim()}
                          className="sredi-btn-primary w-full rounded-xl px-5 py-3 disabled:opacity-50"
                        >
                          {aiLoading ? t.aiSearchLoading : t.aiSearchSubmit}
                        </button>
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs leading-relaxed" style={{ color: 'var(--hint)' }}>
                            {t.aiSearchHint}
                          </p>
                          <button
                            type="button"
                            onClick={() => setAiQuery(t.aiSearchExampleQuery)}
                            className="text-xs font-semibold underline shrink-0"
                            style={{ color: 'var(--brass)' }}
                          >
                            {t.aiSearchExampleBtn}
                          </button>
                        </div>
                      </form>
                    )}
                  </div>
                </div>

                {/* Right Column: Live Fiskalna Folio */}
                <div className="lg:col-span-4">
                  <FiskalnaSlip
                    lang={lang}
                    preview={reservePreview}
                    createdReservation={createdReservation}
                    featuredPlace={featuredPlace}
                    loadingPlaces={loadingPlaces}
                    saving={reserveSaving}
                    onConfirmSave={handleConfirmAiSave}
                    onCancelPreview={handleResetReserve}
                    onDismissCreated={() => setCreatedReservation(null)}
                    onBookFeatured={(place) => setSelectedPlace(place)}
                    onResetFilters={handleResetFilters}
                  />
                </div>
              </div>
            </section>

            {/* Vezilka Hairline Divider */}
            <div className="flex items-center gap-4 px-2">
              <div
                className="h-px flex-1"
                style={{ backgroundColor: 'color-mix(in srgb, var(--brass) 30%, var(--border))' }}
              />
              <span className="sredi-label flex items-center gap-2" style={{ color: 'var(--brass)' }}>
                <span className="inline-block h-1.5 w-1.5 rotate-45 border border-current" />
                {t.dividerLabel} · {places.length}
                <span className="inline-block h-1.5 w-1.5 rotate-45 border border-current" />
              </span>
              <div
                className="h-px flex-1"
                style={{ backgroundColor: 'color-mix(in srgb, var(--brass) 30%, var(--border))' }}
              />
            </div>

            {/* Architectural Filter Ribbon */}
            <section className="sredi-card rounded-2xl p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="sredi-h2">{t.filtersTitle}</h2>
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="text-xs font-semibold underline"
                  style={{ color: 'var(--brass)' }}
                >
                  {t.filtersClear}
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
                <div>
                  <label className="sredi-label block mb-1.5">{t.filterType}</label>
                  <div className="sredi-tab-group grid grid-cols-3 gap-1 rounded-xl p-1">
                    {[
                      { val: '', label: t.filterAll },
                      { val: 'restaurant', label: t.filterFood },
                      { val: 'theater', label: t.filterTheater }
                    ].map((opt) => (
                      <button
                        key={opt.val || 'all'}
                        type="button"
                        onClick={() => updateManualFilters((f) => ({ ...f, type: opt.val }))}
                        className={`rounded-lg py-1.5 text-xs font-medium transition ${
                          filters.type === opt.val ? 'sredi-tab-active' : 'sredi-tab-idle'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="sredi-label block mb-1.5">{t.filterBudget}</label>
                  <div className="sredi-tab-group grid grid-cols-4 gap-1 rounded-xl p-1">
                    {['', '€', '€€', '€€€'].map((lvl) => (
                      <button
                        key={lvl || 'all'}
                        type="button"
                        onClick={() => updateManualFilters((f) => ({ ...f, price_level: lvl }))}
                        className={`rounded-lg py-1.5 text-xs font-medium transition ${
                          filters.price_level === lvl ? 'sredi-tab-active' : 'sredi-tab-idle'
                        }`}
                      >
                        {lvl || t.filterAll}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="sredi-label block mb-1.5">{t.filterMaxPrice}</label>
                  <input
                    type="number"
                    min={0}
                    step={100}
                    placeholder={t.filterMaxPricePlaceholder}
                    value={filters.max_price}
                    onChange={(e) => updateManualFilters((f) => ({ ...f, max_price: e.target.value }))}
                    className="sredi-input w-full rounded-xl px-3 py-2 sredi-mkd"
                  />
                </div>

                <div>
                  <label className="sredi-label block mb-1.5">{t.filterGuests}</label>
                  <input
                    type="number"
                    min={1}
                    placeholder={t.filterGuestsPlaceholder}
                    value={filters.people}
                    onChange={(e) => updateManualFilters((f) => ({ ...f, people: e.target.value }))}
                    className="sredi-input w-full rounded-xl px-3 py-2 sredi-mkd"
                  />
                </div>

                <div>
                  <label className="sredi-label block mb-1.5">{t.filterCuisine}</label>
                  <input
                    type="text"
                    placeholder={t.filterCuisinePlaceholder}
                    value={filters.cuisine}
                    onChange={(e) => updateManualFilters((f) => ({ ...f, cuisine: e.target.value }))}
                    className="sredi-input w-full rounded-xl px-3 py-2"
                  />
                </div>
              </div>

              <div
                className="pt-3.5 border-t flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                style={{ borderColor: 'var(--border)' }}
              >
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={handleRequestLocation}
                    className="sredi-btn-secondary inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs"
                  >
                    📍 {coords ? t.geoRefresh : t.geoUse}
                  </button>
                  {geoStatus && (
                    <span className="text-xs" style={{ color: 'var(--text-2)' }}>
                      {geoStatus}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-3 flex-1 sm:max-w-sm">
                  <label className="text-xs font-medium whitespace-nowrap" style={{ color: 'var(--text-2)' }}>
                    {t.distanceLabel}
                    <span className="ml-1 font-bold sredi-mkd" style={{ color: 'var(--text)' }}>
                      {filters.max_distance_km
                        ? t.distanceUpTo(filters.max_distance_km)
                        : t.filterAll}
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
                      updateManualFilters((f) => ({
                        ...f,
                        max_distance_km: val > 0 ? String(val) : ''
                      }));
                    }}
                    style={{ accentColor: 'var(--brass)' }}
                    className="w-full disabled:opacity-40"
                  />
                </div>
              </div>
            </section>

            {/* Editorial Venue Gallery */}
            <section className="space-y-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="sredi-h2">{t.placesTitle(places.length)}</h2>
                <span className="sredi-label">{t.demoVenues}</span>
              </div>

              {placesError && (
                <div className="rounded-2xl border border-rose-500/40 bg-rose-500/15 p-4 text-sm text-rose-400">
                  {placesError}
                </div>
              )}

              {loadingPlaces ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                  {[1, 2, 3].map((n) => (
                    <div
                      key={n}
                      className="sredi-card h-80 rounded-2xl animate-pulse"
                    />
                  ))}
                </div>
              ) : places.length === 0 ? (
                <div
                  className="sredi-card rounded-2xl p-10 text-center text-sm flex flex-col items-center gap-3"
                  style={{ color: 'var(--text-2)' }}
                >
                  <MezeMascot state="fail" size={84} />
                  <p>{t.noPlacesFound}</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                  {places.map((place) => (
                    <article
                      key={place.id}
                      className="group sredi-card sredi-card-hover flex flex-col overflow-hidden rounded-2xl"
                    >
                      <div className="relative overflow-hidden">
                        <PlaceImage
                          src={place.image_url}
                          alt={place.name}
                          type={place.type}
                          t={t}
                        />
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-[#1A1A1A]/85 via-[#1A1A1A]/25 to-transparent"
                        />
                        <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
                          <span className="rounded-full bg-[#1A1A1A]/85 border border-[#B69A70]/45 px-2.5 py-0.5 text-[11px] font-semibold text-[#F6F1E7] backdrop-blur-sm">
                            {place.type === 'theater' ? t.badgeTheater : t.badgeFood}
                          </span>
                          <span className="rounded-full bg-[#E9E0D2]/95 px-2 py-0.5 text-[10px] font-bold tracking-wider text-[#1A1A1A]">
                            {t.badgeDemo}
                          </span>
                        </div>

                        <div className="absolute bottom-3 left-3 right-3 flex items-end justify-between gap-2">
                          <span className="text-xs font-medium text-[#E9E0D2] truncate">
                            {place.cuisine}
                          </span>
                          {typeof place.distance_km === 'number' && (
                            <span className="rounded-full bg-[#1A1A1A]/85 border border-[#B69A70]/50 px-2.5 py-0.5 text-xs font-semibold text-[#F6F1E7] sredi-mkd shrink-0">
                              {place.distance_km} {t.distanceUnit}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-1 flex-col justify-between p-5 space-y-4">
                        <div className="space-y-1.5">
                          <div className="flex items-start justify-between gap-2">
                            <h3 className="text-lg font-semibold tracking-tight leading-snug">
                              {place.name}
                            </h3>
                            <span
                              className="sredi-surface-2 rounded-lg px-2.5 py-0.5 text-xs font-bold shrink-0"
                              style={{ color: 'var(--brass)' }}
                            >
                              {place.price_level}
                            </span>
                          </div>
                          <p className="text-xs leading-relaxed" style={{ color: 'var(--text-2)' }}>
                            {place.address}
                          </p>
                        </div>

                        <div
                          className="pt-3.5 border-t space-y-3.5"
                          style={{ borderColor: 'var(--border)' }}
                        >
                          <div
                            className="flex items-center justify-between text-xs"
                            style={{ color: 'var(--text-2)' }}
                          >
                            <span>
                              {t.avgPrice}{' '}
                              <strong className="sredi-mkd text-sm" style={{ color: 'var(--text)' }}>
                                {place.avg_price} {t.currency}
                              </strong>{' '}
                              / {t.perGuest}
                            </span>
                            <span>
                              {t.capacity}{' '}
                              <strong className="sredi-mkd text-sm" style={{ color: 'var(--text)' }}>
                                {place.capacity}
                              </strong>
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => setSelectedPlace(place)}
                            className="sredi-btn-primary w-full rounded-xl py-2.5"
                          >
                            {t.bookManually}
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
        lang={lang}
        onClose={() => setSelectedPlace(null)}
        onSuccess={(reservation) => {
          setCreatedReservation(reservation);
          setReservePreview(null);
          setSelectedPlace(null);
        }}
      />
    </div>
  );
}
