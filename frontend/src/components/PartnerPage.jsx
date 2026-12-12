import { useCallback, useEffect, useState } from 'react';
import { fetchPlaces, fetchReservations, updateReservationStatus } from '../api.js';

const STATUS_BADGES = {
  pending: { label: 'На чекање', cls: 'bg-amber-100 text-amber-800 border-amber-200' },
  confirmed: { label: 'Потврдена', cls: 'bg-emerald-100 text-emerald-800 border-emerald-200' },
  rejected: { label: 'Одбиена', cls: 'bg-rose-100 text-rose-800 border-rose-200' }
};

function formatDateTime(iso) {
  try {
    return new Intl.DateTimeFormat('mk-MK', {
      timeZone: 'Europe/Skopje',
      dateStyle: 'medium',
      timeStyle: 'short'
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export default function PartnerPage() {
  const [reservations, setReservations] = useState([]);
  const [places, setPlaces] = useState([]);
  const [selectedPlaceId, setSelectedPlaceId] = useState('');
  const [selectedStatus, setSelectedStatus] = useState('');
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState('');
  const [error, setError] = useState('');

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
    <div className="space-y-5">
      <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-900">
              Портал за ресторани и театри
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
              Преглед на сите пристигнати резервации (без логин). Потврдете или одбијте барање.
            </p>
          </div>
          <button
            type="button"
            onClick={loadData}
            disabled={loading}
            className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 self-start sm:self-auto"
          >
            {loading ? 'Се освежува...' : 'Освежи листа'}
          </button>
        </div>

        <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Филтрирај по место
            </label>
            <select
              value={selectedPlaceId}
              onChange={(e) => setSelectedPlaceId(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            >
              <option value="">Сите места</option>
              {places.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.type === 'theater' ? 'Театар' : 'Ресторан'})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Филтрирај по статус
            </label>
            <select
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
            >
              <option value="">Сите статуси</option>
              <option value="pending">На чекање</option>
              <option value="confirmed">Потврдени</option>
              <option value="rejected">Одбиени</option>
            </select>
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Се вчитуваат резервациите...
        </div>
      ) : reservations.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Нема пронајдени резервации за избраните филтри.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3">
          {reservations.map((r) => {
            const badge = STATUS_BADGES[r.status] || STATUS_BADGES.pending;
            const isBusy = updatingId === r.id;

            return (
              <div
                key={r.id}
                className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-slate-900">
                      {r.places?.name || 'Непознато место'}
                    </span>
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${badge.cls}`}
                    >
                      {badge.label}
                    </span>
                  </div>
                  <p className="text-sm text-slate-700">
                    <strong>{r.name}</strong> · {r.phone} ·{' '}
                    <span className="font-medium">{r.people} лица</span>
                  </p>
                  <p className="text-xs text-slate-500">
                    Термин: {formatDateTime(r.date_time)}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={isBusy || r.status === 'confirmed'}
                    onClick={() => handleStatusChange(r.id, 'confirmed')}
                    className="flex-1 sm:flex-none rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-40 transition"
                  >
                    Потврди
                  </button>
                  <button
                    type="button"
                    disabled={isBusy || r.status === 'rejected'}
                    onClick={() => handleStatusChange(r.id, 'rejected')}
                    className="flex-1 sm:flex-none rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-40 transition"
                  >
                    Одбиј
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
