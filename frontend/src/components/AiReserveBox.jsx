import { useState } from 'react';
import { aiReserve, createReservation } from '../api.js';
import SpeechMicButton from './SpeechMicButton.jsx';

function formatSkopjeDateTime(isoStr) {
  try {
    return new Intl.DateTimeFormat('mk-MK', {
      timeZone: 'Europe/Skopje',
      dateStyle: 'medium',
      timeStyle: 'short'
    }).format(new Date(isoStr));
  } catch {
    return isoStr;
  }
}

export default function AiReserveBox({ onReservationCreated }) {
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [draft, setDraft] = useState(null);
  const [question, setQuestion] = useState('');
  const [preview, setPreview] = useState(null);
  const [saving, setSaving] = useState(false);
  const [createdInfo, setCreatedInfo] = useState(null);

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
        setQuestion(res.question || 'Ве молам дополнете ги податоците што недостигаат.');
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
    <section className="rounded-2xl border border-indigo-200 bg-gradient-to-br from-indigo-50/80 to-white p-4 sm:p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div>
          <h2 className="text-base sm:text-lg font-bold text-slate-900 flex items-center gap-2">
            <span className="inline-flex h-6 w-6 items-center justify-center rounded-lg bg-indigo-600 text-xs font-bold text-white">
              AI
            </span>
            Брза AI резервација
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
            Пример: „резервирај за 3 во Стара Куќа утре во 20ч на име Марко, 070123456“
          </p>
        </div>
        {(draft || preview || createdInfo) && (
          <button
            type="button"
            onClick={handleReset}
            className="text-xs font-medium text-slate-500 hover:text-slate-800 underline"
          >
            Нова AI резервација
          </button>
        )}
      </div>

      {/* Confirmation Screen BEFORE saving */}
      {preview ? (
        <div className="rounded-xl border border-emerald-200 bg-white p-4 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm sm:text-base font-bold text-emerald-900">
              Потврдете ги деталите пред зачувување
            </h3>
            <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-800">
              Ќе се зачува како: На чекање
            </span>
          </div>

          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-sm bg-slate-50 rounded-lg p-3">
            <div>
              <dt className="text-xs text-slate-500">Место</dt>
              <dd className="font-semibold text-slate-900">{preview.place_name}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Датум и време</dt>
              <dd className="font-semibold text-slate-900">{formatSkopjeDateTime(preview.date_time)}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Број на луѓе</dt>
              <dd className="font-semibold text-slate-900">{preview.people} лица</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Име и телефон</dt>
              <dd className="font-semibold text-slate-900">
                {preview.name} · {preview.phone}
              </dd>
            </div>
          </dl>

          <div className="flex flex-col sm:flex-row gap-2 pt-1">
            <button
              type="button"
              onClick={handleConfirmSave}
              disabled={saving}
              className="flex-1 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60 transition"
            >
              {saving ? 'Се зачувува...' : 'Потврди и испрати резервација'}
            </button>
            <button
              type="button"
              onClick={handleReset}
              disabled={saving}
              className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 transition"
            >
              Откажи
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleAnalyze} className="space-y-3">
          {question && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900 space-y-2">
              <p className="font-medium">{question}</p>
              {draft && (
                <div className="flex flex-wrap gap-1.5 text-xs">
                  {draft.place_name && (
                    <span className="rounded-md bg-white px-2 py-0.5 border border-amber-200">
                      Место: <strong>{draft.place_name}</strong>
                    </span>
                  )}
                  {draft.people && (
                    <span className="rounded-md bg-white px-2 py-0.5 border border-amber-200">
                      Луѓе: <strong>{draft.people}</strong>
                    </span>
                  )}
                  {draft.date_time && (
                    <span className="rounded-md bg-white px-2 py-0.5 border border-amber-200">
                      Термин: <strong>{formatSkopjeDateTime(draft.date_time)}</strong>
                    </span>
                  )}
                  {draft.name && (
                    <span className="rounded-md bg-white px-2 py-0.5 border border-amber-200">
                      Име: <strong>{draft.name}</strong>
                    </span>
                  )}
                  {draft.phone && (
                    <span className="rounded-md bg-white px-2 py-0.5 border border-amber-200">
                      Тел: <strong>{draft.phone}</strong>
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
                    ? 'Дополнете го одговорот овде (пр. 070123456)...'
                    : 'Напишете резервација со свои зборови...'
                }
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200"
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
              className="rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 transition shrink-0"
            >
              {loading ? 'Се обработува...' : question ? 'Испрати одговор' : 'Подготви со AI'}
            </button>
          </div>
        </form>
      )}

      {error && (
        <p className="mt-2.5 rounded-lg bg-rose-50 border border-rose-200 px-3 py-2 text-xs sm:text-sm text-rose-700">
          {error}
        </p>
      )}

      {createdInfo && (
        <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">
          <strong>Резервацијата е примена!</strong> Место: {createdInfo.places?.name || '—'}, статус:{' '}
          <span className="font-semibold">На чекање (pending)</span>. Ресторанот/театарот може да ја
          потврди во делот „За места (Партнери)“.
        </div>
      )}
    </section>
  );
}
