import { useEffect, useState } from 'react';
import { createReservation, fetchPlaces } from '../api.js';
import { TRANSLATIONS } from '../i18n.js';

function getDefaultDateTimeLocal() {
  const d = new Date(Date.now() + 2 * 60 * 60 * 1000);
  d.setMinutes(0, 0, 0);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:00`;
}

export default function ReservationModal({
  place,
  initialDateTime = '',
  onClose,
  onSuccess,
  lang = 'mk'
}) {
  const [dateTime, setDateTime] = useState(initialDateTime || getDefaultDateTimeLocal);
  const [people, setPeople] = useState(2);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [availableSeats, setAvailableSeats] = useState(null);
  const [checkingSeats, setCheckingSeats] = useState(false);

  useEffect(() => {
    if (!place) return;
    setDateTime(initialDateTime || getDefaultDateTimeLocal());
    setError('');
    setAvailableSeats(
      typeof place.available_capacity === 'number' ? place.available_capacity : place.capacity
    );
  }, [place, initialDateTime]);

  useEffect(() => {
    if (!place || !dateTime) return;
    const parsed = new Date(dateTime);
    if (Number.isNaN(parsed.getTime())) return;

    let cancelled = false;
    setCheckingSeats(true);
    fetchPlaces({ date_time: parsed.toISOString() })
      .then((res) => {
        if (cancelled) return;
        const found = (res.places || []).find((p) => p.id === place.id);
        if (found && typeof found.available_capacity === 'number') {
          setAvailableSeats(found.available_capacity);
        }
      })
      .catch(() => {
        // Keep current estimate if network check fails; backend will still enforce on submit
      })
      .finally(() => {
        if (!cancelled) setCheckingSeats(false);
      });

    return () => {
      cancelled = true;
    };
  }, [place, dateTime]);

  if (!place) return null;
  const t = TRANSLATIONS[lang] || TRANSLATIONS.mk;

  const effectiveAvailable =
    typeof availableSeats === 'number' ? availableSeats : place.capacity;
  const isSlotFull = effectiveAvailable <= 0;
  const requestedPeople = Number(people);
  const exceedsAvailable =
    Number.isFinite(requestedPeople) && requestedPeople > effectiveAvailable;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSlotFull || exceedsAvailable) return;
    setError('');
    setSubmitting(true);

    try {
      const isoDate = new Date(dateTime).toISOString();
      const res = await createReservation({
        place_id: place.id,
        date_time: isoDate,
        people: Number(people),
        name: name.trim(),
        phone: phone.trim()
      });
      onSuccess?.(res.reservation);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 backdrop-blur-sm"
      style={{ backgroundColor: 'rgba(26, 26, 26, 0.62)' }}
    >
      <div className="sredi-card w-full max-w-md rounded-t-2xl sm:rounded-2xl p-5 sm:p-6 shadow-2xl max-h-[92vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-3 mb-4 pb-3 border-b" style={{ borderColor: 'var(--border)' }}>
          <div>
            <span
              className="sredi-label inline-block rounded-full px-2.5 py-0.5 mb-1.5"
              style={{
                backgroundColor: 'var(--surface-2)',
                border: '1px solid var(--brass)',
                color: 'var(--text)'
              }}
            >
              {place.type === 'theater' ? t.placeTypeTheater : t.placeTypeFood} · {t.placeDemoBadge}
            </span>
            <h3 className="sredi-h2">
              {t.modalTitlePrefix} {place.name}
            </h3>
            <p className="text-xs mt-0.5" style={{ color: 'var(--text-2)' }}>
              {place.address}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="sredi-btn-secondary rounded-lg px-2.5 py-1 text-sm"
            aria-label={t.close}
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="sredi-label block mb-1.5">{t.modalDateLabel}</label>
            <input
              type="datetime-local"
              required
              value={dateTime}
              onChange={(e) => setDateTime(e.target.value)}
              className="sredi-input sredi-mkd w-full rounded-xl px-3.5 py-2.5"
            />
            <p className="text-xs mt-1.5 sredi-mkd" style={{ color: 'var(--text-2)' }}>
              {checkingSeats
                ? t.modalCheckingSeats
                : isSlotFull
                ? t.placeFull
                : `${t.modalAvailableSeats}: ${effectiveAvailable} / ${place.capacity}`}
            </p>
          </div>

          <div>
            <label className="sredi-label block mb-1.5">
              {t.modalPeopleLabel} <span className="sredi-mkd">{effectiveAvailable}</span>)
            </label>
            <input
              type="number"
              min={1}
              max={Math.max(1, effectiveAvailable)}
              required
              value={people}
              onChange={(e) => setPeople(e.target.value)}
              className="sredi-input sredi-mkd w-full rounded-xl px-3.5 py-2.5"
            />
          </div>

          <div>
            <label className="sredi-label block mb-1.5">{t.modalNameLabel}</label>
            <input
              type="text"
              required
              placeholder={t.modalNamePh}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="sredi-input w-full rounded-xl px-3.5 py-2.5"
            />
          </div>

          <div>
            <label className="sredi-label block mb-1.5">{t.modalPhoneLabel}</label>
            <input
              type="tel"
              required
              placeholder={t.modalPhonePh}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="sredi-input sredi-mkd w-full rounded-xl px-3.5 py-2.5"
            />
          </div>

          {(isSlotFull || exceedsAvailable) && (
            <p
              className="rounded-xl px-3.5 py-2.5 text-sm border"
              style={{
                backgroundColor: 'rgba(248, 113, 113, 0.12)',
                borderColor: 'rgba(248, 113, 113, 0.45)',
                color: 'var(--text)'
              }}
            >
              {isSlotFull ? t.modalFullWarning : t.modalNotEnoughWarning}
            </p>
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

          <div className="flex gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="sredi-btn-secondary flex-1 rounded-xl py-2.5"
            >
              {t.modalCancel}
            </button>
            <button
              type="submit"
              disabled={submitting || isSlotFull || exceedsAvailable}
              className="sredi-btn-primary flex-1 rounded-xl py-2.5 disabled:opacity-50 disabled:cursor-not-allowed transition"
            >
              {submitting ? t.modalSubmitting : isSlotFull ? t.placeFull : t.modalSubmit}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
