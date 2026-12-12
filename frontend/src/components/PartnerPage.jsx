import { useCallback, useEffect, useState } from 'react';
import { fetchPlaces, fetchReservations, updateReservationStatus } from '../api.js';
import { TRANSLATIONS } from '../i18n.js';

const REJECTED_UNDO_WINDOW_MS = 5 * 60 * 1000;

function formatRemainingUndo(rejectedAt, nowMs) {
  if (!rejectedAt) return null;
  const elapsed = nowMs - new Date(rejectedAt).getTime();
  const remainingMs = Math.max(0, REJECTED_UNDO_WINDOW_MS - elapsed);
  const totalSec = Math.ceil(remainingMs / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

function formatDateTime(iso, lang = 'mk') {
  try {
    return new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : 'mk-MK', {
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
  const [nowMs, setNowMs] = useState(() => Date.now());

  const t = TRANSLATIONS[lang] || TRANSLATIONS.mk;

  const statusMeta = {
    pending: {
      label: t.statusPending,
      style: {
        backgroundColor: 'var(--surface-2)',
        borderColor: 'var(--brass)',
        color: 'var(--text)'
      }
    },
    confirmed: {
      label: t.statusConfirmed,
      style: {
        backgroundColor: 'var(--selected-bg)',
        borderColor: 'var(--primary)',
        color: 'var(--text)'
      }
    },
    arrived: {
      label: t.statusArrived,
      style: {
        backgroundColor: 'rgba(34, 197, 94, 0.16)',
        borderColor: 'rgba(34, 197, 94, 0.55)',
        color: 'var(--text)'
      }
    },
    rejected: {
      label: t.statusRejected,
      style: {
        backgroundColor: 'rgba(248, 113, 113, 0.14)',
        borderColor: 'rgba(248, 113, 113, 0.5)',
        color: 'var(--text)'
      }
    }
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
        places.length === 0 ? fetchPlaces() : Promise.resolve({ places })
      ]);
      setReservations(resData.reservations || []);
      if (places.length === 0) {
        setPlaces(placesData.places || []);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [selectedPlaceId, selectedStatus, places.length]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    const hasRejected = reservations.some((r) => r.status === 'rejected');
    const tickMs = hasRejected ? 1000 : 30000;
    const timer = setInterval(() => {
      setNowMs(Date.now());
    }, tickMs);
    return () => clearInterval(timer);
  }, [reservations]);

  useEffect(() => {
    const refreshTimer = setInterval(() => {
      loadData();
    }, 60000);
    return () => clearInterval(refreshTimer);
  }, [loadData]);

  const handleStatusChange = async (id, newStatus) => {
    setUpdatingId(id);
    setError('');
    try {
      const { reservation } = await updateReservationStatus(id, newStatus);
      setReservations((prev) => {
        if (selectedStatus && reservation.status !== selectedStatus) {
          return prev.filter((item) => item.id !== id);
        }
        return prev.map((item) => (item.id === id ? reservation : item));
      });
    } catch (err) {
      setError(err.message);
    } finally {
      setUpdatingId('');
    }
  };

  return (
    <div className="space-y-5">
      <div className="sredi-card rounded-2xl p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <span className="sredi-label block mb-1">{t.partnerLabel}</span>
            <h2 className="sredi-h2">{t.partnerTitle}</h2>
            <p className="text-sm mt-1" style={{ color: 'var(--text-2)' }}>
              {t.partnerSubtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={loadData}
            disabled={loading}
            className="sredi-btn-secondary rounded-xl px-4 py-2 self-start sm:self-auto transition disabled:opacity-50"
          >
            {loading ? t.partnerRefreshing : t.partnerRefresh}
          </button>
        </div>

        <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className="sredi-label block mb-1.5">{t.partnerFilterPlace}</label>
            <select
              value={selectedPlaceId}
              onChange={(e) => setSelectedPlaceId(e.target.value)}
              className="sredi-input w-full rounded-xl px-3.5 py-2.5"
            >
              <option value="">{t.partnerFilterAllPlaces}</option>
              {places.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.type === 'theater' ? t.placeTypeTheater : t.placeTypeFood})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="sredi-label block mb-1.5">{t.partnerFilterStatus}</label>
            <select
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value)}
              className="sredi-input w-full rounded-xl px-3.5 py-2.5"
            >
              <option value="">{t.partnerFilterAllStatuses}</option>
              <option value="pending">{t.statusPending}</option>
              <option value="confirmed">{t.statusConfirmed}</option>
              <option value="arrived">{t.statusArrived}</option>
              <option value="rejected">{t.statusRejected}</option>
            </select>
          </div>
        </div>
      </div>

      {error && (
        <div
          className="rounded-xl border p-3.5 text-sm"
          style={{
            backgroundColor: 'rgba(248, 113, 113, 0.12)',
            borderColor: 'rgba(248, 113, 113, 0.45)',
            color: 'var(--text)'
          }}
        >
          {error}
        </div>
      )}

      {loading ? (
        <div className="sredi-card rounded-2xl p-8 text-center text-sm" style={{ color: 'var(--text-2)' }}>
          {t.partnerLoading}
        </div>
      ) : reservations.length === 0 ? (
        <div className="sredi-card rounded-2xl p-8 text-center text-sm" style={{ color: 'var(--text-2)' }}>
          {t.partnerEmpty}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3">
          {reservations.map((r) => {
            const badge = statusMeta[r.status] || statusMeta.pending;
            const isBusy = updatingId === r.id;
            const undoRemaining =
              r.status === 'rejected'
                ? formatRemainingUndo(r.rejected_at || r.created_at, nowMs)
                : null;

            return (
              <div
                key={r.id}
                className="sredi-card rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="font-semibold text-base" style={{ color: 'var(--text)' }}>
                      {r.places?.name || t.partnerUnknownPlace}
                    </span>
                    <span
                      className="rounded-full border px-2.5 py-0.5 text-xs font-semibold"
                      style={badge.style}
                    >
                      {badge.label}
                    </span>
                    {undoRemaining && (
                      <span className="text-xs sredi-mkd" style={{ color: 'var(--text-2)' }}>
                        ({t.partnerDeleteIn} {undoRemaining})
                      </span>
                    )}
                  </div>
                  <p className="text-sm" style={{ color: 'var(--text)' }}>
                    <strong>{r.name}</strong> · <span className="sredi-mkd">{r.phone}</span> ·{' '}
                    <span className="sredi-mkd font-medium">
                      {r.people} {t.peopleUnit}
                    </span>
                  </p>
                  <p className="text-xs sredi-mkd" style={{ color: 'var(--text-2)' }}>
                    {t.partnerTerm}: {formatDateTime(r.date_time, lang)}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {r.status === 'rejected' ? (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleStatusChange(r.id, 'pending')}
                      className="sredi-btn-secondary flex-1 sm:flex-none rounded-xl px-4 py-2 disabled:opacity-40 transition"
                    >
                      {t.partnerUndo}
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        disabled={isBusy || r.status === 'confirmed' || r.status === 'arrived'}
                        onClick={() => handleStatusChange(r.id, 'confirmed')}
                        className="sredi-btn-primary flex-1 sm:flex-none rounded-xl px-3.5 py-2 disabled:opacity-40 transition"
                      >
                        {t.partnerApprove}
                      </button>
                      <button
                        type="button"
                        disabled={isBusy || r.status === 'arrived'}
                        onClick={() => handleStatusChange(r.id, 'arrived')}
                        className="sredi-btn flex-1 sm:flex-none rounded-xl border px-3.5 py-2 disabled:opacity-40 transition"
                        style={{
                          backgroundColor: 'rgba(34, 197, 94, 0.14)',
                          borderColor: 'rgba(34, 197, 94, 0.5)',
                          color: 'var(--text)'
                        }}
                      >
                        {t.partnerArrive}
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleStatusChange(r.id, 'rejected')}
                        className="sredi-btn flex-1 sm:flex-none rounded-xl border px-3.5 py-2 disabled:opacity-40 transition"
                        style={{
                          backgroundColor: 'rgba(139, 94, 60, 0.14)',
                          borderColor: 'var(--accent)',
                          color: 'var(--text)'
                        }}
                      >
                        {t.partnerReject}
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
