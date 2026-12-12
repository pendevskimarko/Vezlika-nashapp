import { useState } from 'react';
import { createReservation } from '../api.js';
import { getTranslations } from '../i18n.js';
import MezeMascot from './MezeMascot.jsx';

function getDefaultDateTimeLocal() {
  const d = new Date(Date.now() + 2 * 60 * 60 * 1000);
  d.setMinutes(0, 0, 0);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:00`;
}

export default function ReservationModal({ place, lang = 'mk', onClose, onSuccess }) {
  const [dateTime, setDateTime] = useState(getDefaultDateTimeLocal);
  const [people, setPeople] = useState(2);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  if (!place) return null;

  const t = getTranslations(lang);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      const isoDate = new Date(dateTime).toISOString();
      const res = await createReservation({
        place_id: place.id,
        date_time: isoDate,
        people: Number(people),
        name: name.trim(),
        phone: phone.trim(),
        lang
      });
      onSuccess?.(res.reservation);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4">
      <div className="sredi-card w-full max-w-md rounded-t-2xl sm:rounded-2xl p-5 shadow-2xl max-h-[92vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-3 mb-4">
          <div className="flex items-start gap-2.5">
            <MezeMascot state="head" size={40} className="mt-0.5" />
            <div>
              <span className="sredi-label block mb-0.5">
                {place.type === 'theater' ? t.modalTypeTheater : t.modalTypeRestaurant}
              </span>
              <h3 className="sredi-h2">{t.modalTitle(place.name)}</h3>
              <p className="text-xs mt-0.5" style={{ color: 'var(--text-2)' }}>
                {place.address}
              </p>
            </div>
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

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label className="sredi-label block mb-1.5">{t.dateTime}</label>
            <input
              type="datetime-local"
              required
              value={dateTime}
              onChange={(e) => setDateTime(e.target.value)}
              className="sredi-input w-full rounded-xl px-3 py-2.5"
            />
          </div>

          <div>
            <label className="sredi-label block mb-1.5">
              {t.guestsWithCap(place.capacity)}
            </label>
            <input
              type="number"
              min={1}
              max={place.capacity}
              required
              value={people}
              onChange={(e) => setPeople(e.target.value)}
              className="sredi-input w-full rounded-xl px-3 py-2.5 sredi-mkd"
            />
          </div>

          <div>
            <label className="sredi-label block mb-1.5">{t.guestName}</label>
            <input
              type="text"
              required
              placeholder={t.guestNamePlaceholder}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="sredi-input w-full rounded-xl px-3 py-2.5"
            />
          </div>

          <div>
            <label className="sredi-label block mb-1.5">{t.phone}</label>
            <input
              type="tel"
              required
              placeholder={t.phonePlaceholder}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="sredi-input w-full rounded-xl px-3 py-2.5"
            />
          </div>

          {error && (
            <p className="rounded-lg bg-rose-500/15 border border-rose-500/40 px-3 py-2 text-xs text-rose-500">
              {error}
            </p>
          )}

          <div className="flex gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="sredi-btn-secondary flex-1 rounded-xl py-2.5"
            >
              {t.cancel}
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="sredi-btn-primary flex-1 rounded-xl py-2.5 disabled:opacity-50"
            >
              {submitting ? t.sending : t.submitPending}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
