import { useState } from 'react';
import { aiReserve, createReservation } from '../api.js';
import MezeMascot from './MezeMascot.jsx';
import SpeechMicButton from './SpeechMicButton.jsx';

function formatSkopjeDateTime(isoStr, lang = 'mk') {
  try {
    return new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : 'mk-MK', {
      timeZone: 'Europe/Skopje',
      dateStyle: 'medium',
      timeStyle: 'short'
    }).format(new Date(isoStr));
  } catch {
    return isoStr;
  }
}

export default function AiReserveBox({ lang = 'mk', onReservationCreated }) {
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [draft, setDraft] = useState(null);
  const [question, setQuestion] = useState('');
  const [preview, setPreview] = useState(null);
  const [saving, setSaving] = useState(false);
  const [createdInfo, setCreatedInfo] = useState(null);

  const isEn = lang === 'en';
  const mascotState = error ? 'fail' : createdInfo || preview ? 'win' : 'waving';

  const handleAnalyze = async (e) => {
    e.preventDefault();
    if (!input.trim()) return;

    setLoading(true);
    setError('');
    setCreatedInfo(null);

    try {
      const res = await aiReserve(input.trim(), draft);
      if (res.status === 'needs_info') {
        setDraft(res.draft || null);
        setQuestion(
          res.question ||
            (isEn ? 'Please provide the missing details.' : 'Ве молам дополнете ги податоците што недостигаат.')
        );
        setPreview(null);
        setInput('');
      } else if (res.status === 'ready' && res.reservation_preview) {
        setPreview(res.reservation_preview);
        setQuestion('');
        setDraft(null);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmSave = async () => {
    if (!preview) return;
    setSaving(true);
    setError('');
    try {
      const res = await createReservation({
        place_id: preview.place_id,
        date_time: preview.date_time,
        people: preview.people,
        name: preview.name,
        phone: preview.phone
      });
      setCreatedInfo(res.reservation);
      setPreview(null);
      setDraft(null);
      setQuestion('');
      setInput('');
      onReservationCreated?.(res.reservation);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleReset = () => {
    setInput('');
    setDraft(null);
    setQuestion('');
    setPreview(null);
    setError('');
    setCreatedInfo(null);
  };

  return (
    <section className="sredi-card rounded-2xl p-4 sm:p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
        <div className="flex items-center gap-3">
          <MezeMascot state={mascotState} size={48} />
          <div>
            <span className="sredi-label block">
              {isEn ? 'AI Concierge · Meze' : 'AI Консиерж · Мезе'}
            </span>
            <h2 className="sredi-h2">
              {isEn ? 'Fast AI Reservation' : 'Брза AI резервација'}
            </h2>
          </div>
        </div>
        {(draft || preview || createdInfo) && (
          <button
            type="button"
            onClick={handleReset}
            className="text-xs font-medium underline"
            style={{ color: 'var(--brass)' }}
          >
            {isEn ? 'New AI booking' : 'Нова AI резервација'}
          </button>
        )}
      </div>

      <p className="text-xs sm:text-sm mb-3" style={{ color: 'var(--text-2)' }}>
        {isEn
          ? 'Example: "резервирај за 3 во Стара Куќа утре во 20ч на име Марко, 070123456"'
          : 'Пример: „резервирај за 3 во Стара Куќа утре во 20ч на име Марко, 070123456“'}
      </p>

      {/* Fiskalna Receipt Confirmation Card (always --paper #E9E0D2 & #1A1A1A text) */}
      {preview ? (
        <div className="sredi-fiskalna rounded-xl p-4 sm:p-5 shadow-sm space-y-3">
          <div className="flex items-center justify-between border-b border-[#B69A70]/50 pb-2">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#746D63]">
                {isEn ? 'RESERVATION SLIP · FISKALNA' : 'ПОТВРДА ЗА РЕЗЕРВАЦИЈА · ФИСКАЛНА'}
              </p>
              <h3 className="text-base font-bold text-[#1A1A1A]">
                {preview.place_name}
              </h3>
            </div>
            <span className="rounded-full bg-[#4A5F4E] px-2.5 py-0.5 text-xs font-semibold text-[#F6F1E7]">
              pending
            </span>
          </div>

          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-sm font-mono">
            <div>
              <dt className="text-[11px] uppercase tracking-wider text-[#746D63]">
                {isEn ? 'Date & Time' : 'Датум и време'}
              </dt>
              <dd className="font-semibold text-[#1A1A1A]">
                {formatSkopjeDateTime(preview.date_time, lang)}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] uppercase tracking-wider text-[#746D63]">
                {isEn ? 'Guests' : 'Број на луѓе'}
              </dt>
              <dd className="font-semibold text-[#1A1A1A]">
                {preview.people} {isEn ? 'guests' : 'лица'}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] uppercase tracking-wider text-[#746D63]">
                {isEn ? 'Guest Name' : 'Име'}
              </dt>
              <dd className="font-semibold text-[#1A1A1A]">{preview.name}</dd>
            </div>
            <div>
              <dt className="text-[11px] uppercase tracking-wider text-[#746D63]">
                {isEn ? 'Phone' : 'Телефон'}
              </dt>
              <dd className="font-semibold text-[#1A1A1A]">{preview.phone}</dd>
            </div>
          </dl>

          <div className="flex flex-col sm:flex-row gap-2 pt-2 border-t border-[#B69A70]/50">
            <button
              type="button"
              onClick={handleConfirmSave}
              disabled={saving}
              className="sredi-btn-primary flex-1 rounded-xl px-4 py-2.5 transition disabled:opacity-60"
            >
              {saving
                ? isEn ? 'Saving...' : 'Се зачувува...'
                : isEn ? 'Confirm & Save Reservation' : 'Потврди и испрати резервација'}
            </button>
            <button
              type="button"
              onClick={handleReset}
              disabled={saving}
              className="rounded-xl border border-[#514A40]/40 bg-white/70 px-4 py-2.5 text-sm font-medium text-[#1A1A1A] hover:bg-white transition"
            >
              {isEn ? 'Cancel' : 'Откажи'}
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleAnalyze} className="space-y-3">
          {question && (
            <div
              className="rounded-xl p-3 text-sm space-y-2"
              style={{
                backgroundColor: 'var(--surface-2)',
                border: '1px solid var(--brass)'
              }}
            >
              <p className="font-medium">{question}</p>
              {draft && (
                <div className="flex flex-wrap gap-1.5 text-xs">
                  {draft.place_name && (
                    <span className="sredi-card rounded-md px-2 py-0.5">
                      {isEn ? 'Place' : 'Место'}: <strong>{draft.place_name}</strong>
                    </span>
                  )}
                  {draft.people && (
                    <span className="sredi-card rounded-md px-2 py-0.5">
                      {isEn ? 'People' : 'Луѓе'}: <strong>{draft.people}</strong>
                    </span>
                  )}
                  {draft.date_time && (
                    <span className="sredi-card rounded-md px-2 py-0.5">
                      {isEn ? 'Time' : 'Термин'}:{' '}
                      <strong>{formatSkopjeDateTime(draft.date_time, lang)}</strong>
                    </span>
                  )}
                  {draft.name && (
                    <span className="sredi-card rounded-md px-2 py-0.5">
                      {isEn ? 'Name' : 'Име'}: <strong>{draft.name}</strong>
                    </span>
                  )}
                  {draft.phone && (
                    <span className="sredi-card rounded-md px-2 py-0.5">
                      {isEn ? 'Phone' : 'Тел'}: <strong>{draft.phone}</strong>
                    </span>
                  )}
                </div>
              )}
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-2">
            <div className="flex flex-1 gap-2">
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder={
                  question
                    ? isEn ? 'Add missing info...' : 'Дополнете го одговорот овде (пр. 070123456)...'
                    : isEn ? 'Describe your reservation...' : 'Напишете резервација со свои зборови...'
                }
                className="sredi-input w-full rounded-xl px-3.5 py-2.5 text-sm focus:outline-none"
              />
              <SpeechMicButton
                onTranscript={(text) => setInput(text)}
                onError={(msg) => setError(msg)}
                disabled={loading}
              />
            </div>
            <button
              type="submit"
              disabled={loading || !input.trim()}
              className="sredi-btn-primary rounded-xl px-5 py-2.5 transition shrink-0 disabled:opacity-50"
            >
              {loading
                ? isEn ? 'Processing...' : 'Се обработува...'
                : question
                ? isEn ? 'Send Answer' : 'Испрати одговор'
                : isEn ? 'Prepare with AI' : 'Подготви со AI'}
            </button>
          </div>
        </form>
      )}

      {error && (
        <p className="mt-2.5 rounded-lg bg-rose-500/15 border border-rose-500/40 px-3 py-2 text-xs sm:text-sm text-rose-400">
          {error}
        </p>
      )}

      {createdInfo && (
        <div className="sredi-fiskalna mt-3 rounded-xl p-3 text-sm">
          <strong>{isEn ? 'Reservation received!' : 'Резервацијата е примена!'}</strong>{' '}
          {createdInfo.places?.name || '—'} ·{' '}
          <span className="font-semibold">
            {isEn ? 'Status: pending' : 'Статус: На чекање (pending)'}
          </span>
        </div>
      )}
    </section>
  );
}
