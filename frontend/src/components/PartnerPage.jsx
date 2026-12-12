import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { fetchPlaces, fetchReservations, updateReservationStatus } from '../api.js';
import { getLangMeta, getTranslations } from '../i18n.js';
import MezeMascot from './MezeMascot.jsx';

const STATUS_STYLE = {
  pending: {
    backgroundColor: 'color-mix(in srgb, var(--brass) 22%, transparent)',
    borderColor: 'var(--brass)',
    color: 'var(--text)'
  },
  confirmed: {
    backgroundColor: 'var(--primary)',
    borderColor: 'var(--primary)',
    color: 'var(--on-primary)'
  },
  rejected: {
    backgroundColor: 'rgba(190, 18, 60, 0.16)',
    borderColor: 'rgba(225, 29, 72, 0.45)',
    color: 'var(--text)'
  }
};

function formatDateTime(iso, lang = 'mk') {
  try {
    const { dateLocale } = getLangMeta(lang);
    return new Intl.DateTimeFormat(dateLocale, {
      timeZone: 'Europe/Skopje',
      dateStyle: 'medium',
      timeStyle: 'short'
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export default function PartnerPage({ lang = 'mk' }) {
  const [reservations, setReservations] = useState([]);
  const [places, setPlaces] = useState([]);
  const [selectedPlaceId, setSelectedPlaceId] = useState('');
  const [selectedStatus, setSelectedStatus] = useState('');
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState('');
  const [error, setError] = useState('');

  const placesLoadedRef = useRef(false);
  const t = getTranslations(lang);

  const statusLabels = {
    pending: t.statusPending,
    confirmed: t.statusConfirmed,
    rejected: t.statusRejected
  };

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [resData, placesData] = await Promise.all([
        fetchReservations({
          place_id: selectedPlaceId || undefined,
          status: selectedStatus || undefined
        }),
        !placesLoadedRef.current ? fetchPlaces() : Promise.resolve(null)
      ]);
      setReservations(resData.reservations || []);
      if (placesData) {
        setPlaces(placesData.places || []);
        placesLoadedRef.current = true;
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [selectedPlaceId, selectedStatus]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const counts = useMemo(() => {
    let pending = 0;
    let confirmed = 0;
    let rejected = 0;
    for (const r of reservations) {
      if (r.status === 'confirmed') confirmed += 1;
      else if (r.status === 'rejected') rejected += 1;
      else pending += 1;
    }
    return { total: reservations.length, pending, confirmed, rejected };
  }, [reservations]);

  const handleStatusChange = async (id, newStatus) => {
    setUpdatingId(id);
    setError('');
    try {
      const { reservation } = await updateReservationStatus(id, newStatus);
      setReservations((prev) =>
        prev.map((item) => (item.id === id ? reservation : item))
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setUpdatingId('');
    }
  };

  return (
    <div className="space-y-6">
      <div className="sredi-atelier rounded-3xl p-5 sm:p-7">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <MezeMascot state="head" size={56} />
            <div>
              <span className="sredi-label block" style={{ color: 'var(--brass)' }}>
                {t.partnerEyebrow}
              </span>
              <h1 className="sredi-h1 mt-0.5">{t.partnerTitle}</h1>
              <p className="text-sm mt-1" style={{ color: 'var(--text-2)' }}>
                {t.partnerSubtitle}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={loadData}
            disabled={loading}
            className="sredi-btn-secondary rounded-xl px-4 py-2.5 self-start sm:self-auto disabled:opacity-50 shrink-0"
          >
            {loading ? t.partnerRefreshing : t.partnerRefresh}
          </button>
        </div>

        {/* Summary metrics */}
        <div
          className="mt-5 pt-5 border-t grid grid-cols-3 gap-3"
          style={{ borderColor: 'var(--border)' }}
        >
          <div className="sredi-surface-2 rounded-2xl px-4 py-3">
            <span className="sredi-label block">{t.statusPendingPlural}</span>
            <span className="sredi-h2 sredi-mkd block mt-0.5" style={{ color: 'var(--brass)' }}>
              {counts.pending}
            </span>
          </div>
          <div className="sredi-surface-2 rounded-2xl px-4 py-3">
            <span className="sredi-label block">{t.statusConfirmedPlural}</span>
            <span className="sredi-h2 sredi-mkd block mt-0.5">{counts.confirmed}</span>
          </div>
          <div className="sredi-surface-2 rounded-2xl px-4 py-3">
            <span className="sredi-label block">{t.statusRejectedPlural}</span>
            <span className="sredi-h2 sredi-mkd block mt-0.5" style={{ color: 'var(--text-2)' }}>
              {counts.rejected}
            </span>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className="sredi-label block mb-1.5">
              {t.partnerFilterPlace}
            </label>
            <select
              value={selectedPlaceId}
              onChange={(e) => setSelectedPlaceId(e.target.value)}
              className="sredi-input w-full rounded-xl px-3.5 py-2.5"
            >
              <option value="">{t.partnerAllPlaces}</option>
              {places.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.type === 'theater' ? t.badgeTheater : t.badgeFood})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="sredi-label block mb-1.5">
              {t.partnerFilterStatus}
            </label>
            <select
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value)}
              className="sredi-input w-full rounded-xl px-3.5 py-2.5"
            >
              <option value="">{t.partnerAllStatuses}</option>
              <option value="pending">{t.statusPendingPlural}</option>
              <option value="confirmed">{t.statusConfirmedPlural}</option>
              <option value="rejected">{t.statusRejectedPlural}</option>
            </select>
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-2xl border border-rose-500/40 bg-rose-500/15 p-4 text-sm text-rose-400">
          {error}
        </div>
      )}

      {loading ? (
        <div className="sredi-card rounded-2xl p-10 text-center text-sm" style={{ color: 'var(--text-2)' }}>
          {t.partnerLoading}
        </div>
      ) : reservations.length === 0 ? (
        <div className="sredi-card rounded-2xl p-10 text-center text-sm flex flex-col items-center gap-3" style={{ color: 'var(--text-2)' }}>
          <MezeMascot state="waving" size={76} />
          <p>{t.partnerEmpty}</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3.5">
          {reservations.map((r) => {
            const badgeStyle = STATUS_STYLE[r.status] || STATUS_STYLE.pending;
            const badgeLabel = statusLabels[r.status] || t.statusPending;
            const isBusy = updatingId === r.id;

            return (
              <div
                key={r.id}
                className="sredi-card sredi-card-hover rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="font-semibold text-lg tracking-tight">
                      {r.places?.name || t.unknownPlace}
                    </span>
                    <span
                      style={badgeStyle}
                      className="rounded-full border px-3 py-0.5 text-xs font-semibold"
                    >
                      {badgeLabel}
                    </span>
                  </div>
                  <p className="text-sm" style={{ color: 'var(--text-2)' }}>
                    <strong style={{ color: 'var(--text)' }}>{r.name}</strong> · {r.phone} ·{' '}
                    <span className="font-medium sredi-mkd" style={{ color: 'var(--text)' }}>
                      {r.people} {t.guestsUnit}
                    </span>
                  </p>
                  <p className="text-xs font-mono" style={{ color: 'var(--brass)' }}>
                    {t.timeLabel} {formatDateTime(r.date_time, lang)}
                  </p>
                </div>

                <div className="flex items-center gap-2.5 shrink-0">
                  <button
                    type="button"
                    disabled={isBusy || r.status === 'confirmed'}
                    onClick={() => handleStatusChange(r.id, 'confirmed')}
                    className="sredi-btn-primary flex-1 sm:flex-none rounded-xl px-5 py-2.5 disabled:opacity-40"
                  >
                    {t.confirmAction}
                  </button>
                  <button
                    type="button"
                    disabled={isBusy || r.status === 'rejected'}
                    onClick={() => handleStatusChange(r.id, 'rejected')}
                    className="sredi-chip flex-1 sm:flex-none rounded-xl bg-rose-700/90 border border-rose-500/40 px-5 py-2.5 text-[#F6F1E7] hover:bg-rose-700 disabled:opacity-40 transition"
                  >
                    {t.declineAction}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
