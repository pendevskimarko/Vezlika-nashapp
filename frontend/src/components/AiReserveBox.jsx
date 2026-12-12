import { useState } from 'react';
import { aiReserve, createReservation } from '../api.js';
import { TRANSLATIONS } from '../i18n.js';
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

  const t = TRANSLATIONS[lang] || TRANSLATIONS.mk;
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
        setQuestion(res.question || t.aiReserveMissingFallback);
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
    <section className="sredi-card rounded-2xl p-5 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3.5">
          <MezeMascot state={mascotState} size={56} />
          <div>
            <span className="sredi-label block mb-1">{t.aiReserveLabel}</span>
            <h2 className="sredi-h2">{t.aiReserveTitle}</h2>
            <p className="text-sm mt-1" style={{ color: 'var(--text-2)' }}>
              {t.aiReserveExample}
            </p>
          </div>
        </div>

        {(draft || preview || createdInfo) && (
          <button
            type="button"
            onClick={handleReset}
            className="text-xs font-medium underline underline-offset-4 transition"
            style={{ color: 'var(--brass)' }}
          >
            {t.aiReserveReset}
          </button>
        )}
      </div>

      {/* Fiskalna Receipt Card Preview BEFORE saving (always #E9E0D2 paper & #1A1A1A text) */}
      {preview ? (
        <div className="sredi-fiskalna rounded-xl p-4 sm:p-5 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 sredi-fiskalna-divider border-t-0 border-b border-dashed border-[#8B5E3C]/45">
            <div>
              <span className="text-[12px] font-medium tracking-[0.12em] uppercase text-[#8B5E3C] block">
                {t.fiskalnaTitle}
              </span>
              <span className="text-base font-semibold text-[#1A1A1A]">
                SREDI · {preview.place_name}
              </span>
            </div>
            <span className="rounded-full border border-[#B69A70] bg-[#FFFCF6]/70 px-3 py-0.5 text-xs font-semibold text-[#1A1A1A]">
              {t.fiskalnaStatusWillBe}
            </span>
          </div>

          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
            <div>
              <dt className="text-[11px] font-medium tracking-[0.12em] uppercase text-[#746D63]">
                {t.fieldPlace}
              </dt>
              <dd className="font-semibold text-[#1A1A1A] mt-0.5">{preview.place_name}</dd>
            </div>
            <div>
              <dt className="text-[11px] font-medium tracking-[0.12em] uppercase text-[#746D63]">
                {t.fieldDate}
              </dt>
              <dd className="sredi-mkd font-semibold text-[#1A1A1A] mt-0.5">
                {formatSkopjeDateTime(preview.date_time, lang)}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] font-medium tracking-[0.12em] uppercase text-[#746D63]">
                {t.fieldPeople}
              </dt>
              <dd className="sredi-mkd font-semibold text-[#1A1A1A] mt-0.5">
                {preview.people} {t.peopleUnit}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] font-medium tracking-[0.12em] uppercase text-[#746D63]">
                {t.fieldGuest}
              </dt>
              <dd className="sredi-mkd font-semibold text-[#1A1A1A] mt-0.5">
                {preview.name} · {preview.phone}
              </dd>
            </div>
          </dl>

          <div className="flex flex-col sm:flex-row gap-2.5 pt-3 sredi-fiskalna-divider">
            <button
              type="button"
              onClick={handleConfirmSave}
              disabled={saving}
              className="sredi-btn-primary flex-1 rounded-xl px-4 py-2.5 transition disabled:opacity-60"
            >
              {saving ? t.fiskalnaSavingBtn : t.fiskalnaConfirmBtn}
            </button>
            <button
              type="button"
              onClick={handleReset}
              disabled={saving}
              className="rounded-xl border border-[#514A40]/45 bg-[#FFFCF6]/80 px-4 py-2.5 text-[15px] font-medium text-[#1A1A1A] hover:bg-[#FFFCF6] transition"
            >
              {t.fiskalnaCancelBtn}
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleAnalyze} className="space-y-3">
          {question && (
            <div
              className="rounded-xl p-3.5 text-sm space-y-2"
              style={{
                backgroundColor: 'var(--surface-2)',
                border: '1px solid var(--brass)'
              }}
            >
              <p className="font-medium" style={{ color: 'var(--text)' }}>
                {question}
              </p>
              {draft && (
                <div className="flex flex-wrap gap-1.5 text-xs">
                  {draft.place_name && (
                    <span className="sredi-card rounded-md px-2.5 py-1">
                      {t.fieldName === 'Name' ? 'Place' : 'Место'}: <strong>{draft.place_name}</strong>
                    </span>
                  )}
                  {draft.people && (
                    <span className="sredi-card rounded-md px-2.5 py-1 sredi-mkd">
                      {t.fieldName === 'Name' ? 'Guests' : 'Луѓе'}: <strong>{draft.people}</strong>
                    </span>
                  )}
                  {draft.date_time && (
                    <span className="sredi-card rounded-md px-2.5 py-1 sredi-mkd">
                      {t.partnerTerm}: <strong>{formatSkopjeDateTime(draft.date_time, lang)}</strong>
                    </span>
                  )}
                  {draft.name && (
                    <span className="sredi-card rounded-md px-2.5 py-1">
                      {t.fieldName}: <strong>{draft.name}</strong>
                    </span>
                  )}
                  {draft.phone && (
                    <span className="sredi-card rounded-md px-2.5 py-1 sredi-mkd">
                      {t.fieldPhone}: <strong>{draft.phone}</strong>
                    </span>
                  )}
                </div>
              )}
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="flex flex-1 gap-2">
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder={question ? t.aiReserveFollowupPlaceholder : t.aiReservePlaceholder}
                className="sredi-input w-full rounded-xl px-3.5 py-2.5 transition"
              />
              <SpeechMicButton
                onTranscript={(text) => setInput(text)}
                onError={(msg) => setError(msg)}
                disabled={loading}
                lang={lang}
              />
            </div>
            <button
              type="submit"
              disabled={loading || !input.trim()}
              className="sredi-btn-primary rounded-xl px-5 py-2.5 transition shrink-0 disabled:opacity-50"
            >
              {loading
                ? t.aiReserveLoading
                : question
                ? t.aiReserveAnswerBtn
                : t.aiReserveSubmit}
            </button>
          </div>
        </form>
      )}

      {error && (
        <p
          className="rounded-xl px-3.5 py-2.5 text-sm border"
          style={{
            backgroundColor: 'rgba(248, 113, 113, 0.12)',
            borderColor: 'rgba(248, 113, 113, 0.45)',
            color: 'var(--text)'
          }}
        >
          {error}
        </p>
      )}

      {createdInfo && (
        <div className="sredi-fiskalna rounded-xl p-4 text-sm space-y-1">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium tracking-[0.12em] uppercase text-[#8B5E3C]">
              {t.fiskalnaCreatedTitle}
            </span>
            <span className="sredi-mkd text-xs font-medium text-[#746D63]">
              {t.fiskalnaReceiptNo}: #{String(createdInfo.id || '').slice(0, 8).toUpperCase()}
            </span>
          </div>
          <p className="font-semibold text-[#1A1A1A]">
            {createdInfo.places?.name || '—'} · {t.fiskalnaCreatedMsg}
          </p>
        </div>
      )}
    </section>
  );
}
